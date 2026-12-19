import { ApiClient } from "../core/ApiClient.js";

/**
 * Aksi panel admin. Setiap fungsi RPC memeriksa is_admin() di database dan menulis admin_logs,
 * jadi tombol di halaman hanyalah tampilan; keamanan ada di server.
 */
export class AdminService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    /** Daftar pengguna + email + role (RPC admin_list_users). */
    listUsers(search = "") {
        return this.#api.post("rpc/admin_list_users", { p_search: String(search).trim().slice(0, 60) });
    }

    setUserStatus(userId, status, reason = "") {
        return this.#api.post("rpc/admin_set_user_status", { p_user_id: userId, p_status: status, p_reason: reason });
    }

    setProductStatus(productId, status, reason = "") {
        return this.#api.post("rpc/admin_set_product_status", { p_product_id: Number(productId), p_status: status, p_reason: reason });
    }

    /** Semua produk (admin melihat semua status) dengan nama toko. */
    listProducts({ status = "all", search = "" } = {}) {
        const query = {
            select: "id,name,price,stock,status,takedown_reason,created_at,seller_id,product_categories(name),profiles!products_seller_id_fkey(shop_name,full_name)",
            order: "created_at.desc",
            limit: 200,
        };
        if (status !== "all") query.status = `eq.${status}`;
        const term = String(search).replace(/[*%,()\\"]/g, " ").trim().slice(0, 60);
        if (term) query.name = `ilike.*${term}*`;
        return this.#api.get("products", { query });
    }

    logs(limit = 100) {
        return this.#api.get("admin_logs", {
            query: { select: "*,profiles(full_name,username)", order: "created_at.desc", limit },
        });
    }

    /** Ringkasan platform untuk beranda admin. */
    async stats() {
        const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
        const [users, activeProducts, orders] = await Promise.all([
            this.listUsers(""),
            this.#api.get("products", { query: { select: "id", status: "eq.active" } }),
            this.#api.get("orders", { query: { select: "status,total,created_at", created_at: `gte.${monthStart}` } }),
        ]);
        const valid = orders.filter((order) => !["unpaid", "cancelled"].includes(order.status));
        return {
            users: users.length,
            suspended: users.filter((user) => user.status === "suspended").length,
            activeShops: users.filter((user) => user.shop_active).length,
            activeProducts: activeProducts.length,
            ordersThisMonth: orders.length,
            gmvThisMonth: valid.reduce((sum, order) => sum + order.total, 0),
            pendingReturns: orders.filter((order) => order.status === "return_requested").length,
        };
    }
}

/** Ekspor CSV di browser (Laporan). Nilai diberi tanda kutip agar koma/enter tidak merusak kolom. */
export function downloadCsv(filename, rows) {
    const escape = (value) => {
        const text = value === null || value === undefined ? "" : String(value);
        // Cegah formula injection di Excel/Sheets.
        const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
        return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = rows.map((row) => row.map(escape).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}
