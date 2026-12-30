import { STORAGE_BUCKETS } from "../config/supabase.js";
import { ApiClient, ApiError } from "../core/ApiClient.js";
import { Order } from "../models/Order.js";
import { StorageService } from "./StorageService.js";

/** orders punya dua relasi ke profiles (pembeli & penjual), jadi nama relasinya disebut eksplisit. */
const ORDER_SELECT = "id,code,status,subtotal,shipping_fee,buyer_fee,admin_fee,admin_fee_percent,total,courier,tracking_number,return_reason,pay_deadline,"
    + "paid_at,shipped_at,completed_at,created_at,address_snapshot,buyer_id,seller_id,"
    + "seller:profiles!orders_seller_id_fkey(shop_name,shop_city),buyer:profiles!orders_buyer_id_fkey(full_name),"
    + "order_items(id,product_id,name_snapshot,price_snapshot,image_snapshot,qty),reviews(product_id)";

/** Kelompok status per tab (pembeli & penjual). */
export const BUYER_TABS = {
    all: null,
    unpaid: ["unpaid"],
    packed: ["paid", "packed"],
    shipped: ["shipped"],
    completed: ["completed"],
    cancelled: ["cancelled"],
    returns: ["return_requested", "returned"],
};
export const SELLER_TABS = {
    paid: ["paid"],
    packed: ["packed"],
    shipped: ["shipped"],
    completed: ["completed"],
    cancelled: ["cancelled"],
    returns: ["return_requested", "returned"],
};

const orderId = (value) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number <= 0) throw new ApiError("ID pesanan tidak valid.", { status: 422 });
    return number;
};

/**
 * Pesanan. Membaca lewat REST (RLS: pembeli/penjual/admin), mengubah status HANYA lewat
 * fungsi RPC (POST /rest/v1/rpc/...) sehingga alur status tidak bisa dilompati.
 * Padanan Laravel: OrderController + method khusus (cancel, ship, complete) di balik auth:api.
 */
export class OrderService {
    #api;
    #storage;

    constructor(api = new ApiClient(), storage = new StorageService()) {
        this.#api = api;
        this.#storage = storage;
    }

    /** Pesanan sebagai pembeli atau penjual, dengan filter status dan pencarian. */
    async list({ role, userId, statuses = null, search = "", since = null, limit = 50 }) {
        const query = { select: ORDER_SELECT, order: "created_at.desc", limit };
        query[role === "seller" ? "seller_id" : "buyer_id"] = `eq.${userId}`;
        if (statuses) query.status = `in.(${statuses.join(",")})`;
        if (since) query.created_at = `gte.${since}`;
        const term = String(search).replace(/[*%,()\\"]/g, " ").trim().slice(0, 40);
        if (term) query.code = `ilike.*${term}*`;
        return this.#toOrders(await this.#api.get("orders", { query }));
    }

    /** Jumlah pesanan pembeli ini yang sedang dikirim (keterangan di menu profil). */
    async shippedCount(userId) {
        const rows = await this.#api.get("orders", { query: { select: "id", buyer_id: `eq.${userId}`, status: "eq.shipped" } });
        return rows.length;
    }

    /** Jumlah pesanan toko yang sudah dibayar dan perlu diproses (angka di menu samping). */
    async incomingCount(sellerId) {
        const rows = await this.#api.get("orders", { query: { select: "id", seller_id: `eq.${sellerId}`, status: `in.(${SELLER_TABS.paid.join(",")})` } });
        return rows.length;
    }

    /** Jumlah per tab Pesanan Saya, ditambah review = pesanan selesai yang masih punya produk belum dinilai. */
    async buyerCounts(userId) {
        const rows = await this.#api.get("orders", {
            query: { select: "status,order_items(product_id),reviews(product_id)", buyer_id: `eq.${userId}`, status: "neq.cancelled" },
        });
        const counts = {};
        for (const [tab, statuses] of Object.entries(BUYER_TABS)) {
            if (statuses) counts[tab] = rows.filter((row) => statuses.includes(row.status)).length;
        }
        counts.review = rows.filter((row) => {
            const reviewed = new Set((row.reviews ?? []).map((review) => review.product_id));
            return row.status === "completed" && (row.order_items ?? []).some((item) => item.product_id && !reviewed.has(item.product_id));
        }).length;
        return counts;
    }

    /** Satu pesanan milik pembeli ini, atau null bila tidak ada / bukan miliknya. */
    async findForBuyer(id, userId) {
        const rows = await this.#api.get("orders", { query: { select: ORDER_SELECT, id: `eq.${orderId(id)}`, buyer_id: `eq.${userId}` } });
        return (await this.#toOrders(rows))[0] ?? null;
    }

    /** Satu pesanan sebagai pembeli atau penjual (dibatasi RLS), atau null. */
    async find(id) {
        const rows = await this.#api.get("orders", { query: { select: ORDER_SELECT, id: `eq.${orderId(id)}` } });
        return (await this.#toOrders(rows))[0] ?? null;
    }

    /** Semua pesanan (khusus admin; RLS mengizinkan admin membaca semuanya). */
    async listAll({ statuses = null, search = "", limit = 100 } = {}) {
        const query = { select: ORDER_SELECT, order: "created_at.desc", limit };
        if (statuses) query.status = `in.(${statuses.join(",")})`;
        const term = String(search).replace(/[*%,()\\"]/g, " ").trim().slice(0, 40);
        if (term) query.code = `ilike.*${term}*`;
        return this.#toOrders(await this.#api.get("orders", { query }));
    }

    /** Jumlah pesanan penjual per status (untuk tab & badge). */
    async sellerCounts(sellerId) {
        const rows = await this.#api.get("orders", { query: { select: "status,subtotal,admin_fee,completed_at", seller_id: `eq.${sellerId}` } });
        const counts = Object.fromEntries(Object.keys(SELLER_TABS).map((tab) => [tab, 0]));
        for (const [tab, statuses] of Object.entries(SELLER_TABS)) {
            counts[tab] = rows.filter((row) => statuses.includes(row.status)).length;
        }
        const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        const completedThisMonth = rows.filter((row) => row.status === "completed" && new Date(row.completed_at) >= monthStart);
        return {
            ...counts,
            completedThisMonth: completedThisMonth.length,
            revenueThisMonth: completedThisMonth.reduce((sum, row) => sum + row.subtotal - (row.admin_fee ?? 0), 0),
        };
    }

    // ----- Aksi (RPC) -----
    async checkout(addressId) {
        return this.#rpc("checkout", { p_address_id: Number(addressId) });
    }
    async cancel(id) {
        return this.#rpc("cancel_order", { p_order_id: orderId(id) });
    }
    async process(id) {
        return this.#rpc("process_order", { p_order_id: orderId(id) });
    }
    async ship(id, courier, trackingNumber) {
        return this.#rpc("ship_order", { p_order_id: orderId(id), p_courier: courier, p_tracking_number: trackingNumber });
    }
    async complete(id) {
        return this.#rpc("complete_order", { p_order_id: orderId(id) });
    }
    async requestReturn(id, reason) {
        return this.#rpc("request_return", { p_order_id: orderId(id), p_reason: reason });
    }
    async resolveReturn(id, approve, note = "") {
        return this.#rpc("admin_resolve_return", { p_order_id: orderId(id), p_approve: approve, p_note: note });
    }

    /** Ulasan pembeli untuk produk di pesanan yang sudah selesai. */
    async review(order, productId, rating, comment) {
        await this.#api.post("reviews", { order_id: order.id, product_id: productId, rating, comment });
    }

    async #rpc(name, body) {
        return this.#api.post(`rpc/${name}`, body);
    }

    async #toOrders(rows) {
        const paths = [...new Set(rows.flatMap((row) => (row.order_items ?? []).map((item) => item.image_snapshot)).filter(Boolean))];
        const urls = {};
        await Promise.all(paths.map(async (path) => {
            urls[path] = await this.#storage.getPublicUrl(STORAGE_BUCKETS.productImages, path).catch(() => null);
        }));
        return rows.map((row) => Order.fromRow(row, urls));
    }
}
