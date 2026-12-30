import { ApiClient } from "../core/ApiClient.js";

/** Saldo, penarikan (ditransfer manual oleh admin), dan ulasan untuk toko milik pengguna. */
export class SellerService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    /** { available, on_hold, withdrawn } dari RPC seller_balance(). */
    async balance() {
        const rows = await this.#api.post("rpc/seller_balance", {});
        return Array.isArray(rows) ? rows[0] : rows;
    }

    async withdrawals() {
        return this.#api.get("withdrawals", { query: { select: "*", order: "created_at.desc" } });
    }

    /** Saldo langsung dicadangkan; admin mentransfer lalu mencatat nomor referensi. */
    requestWithdrawal({ amount, bank, account, holder }) {
        return this.#api.post("rpc/request_withdrawal", { p_amount: amount, p_bank: bank, p_account: account, p_holder: holder || null });
    }

    /** Ulasan pembeli untuk produk toko ini. */
    async reviews(sellerId) {
        return this.#api.get("reviews", {
            query: {
                select: "id,rating,comment,created_at,products!inner(id,name,seller_id),profiles!reviews_buyer_id_fkey(full_name)",
                "products.seller_id": `eq.${sellerId}`,
                order: "created_at.desc",
            },
        });
    }
}

/** Notifikasi pengguna (dibuat otomatis oleh trigger database). */
export class NotificationService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    async list(limit = 50) {
        return this.#api.get("notifications", { query: { select: "*", order: "created_at.desc", limit } });
    }

    async unreadCount() {
        const rows = await this.#api.get("notifications", { query: { select: "id", read_at: "is.null" } });
        return rows.length;
    }

    async markAllRead() {
        await this.#api.patch("notifications", { read_at: new Date().toISOString() }, { query: { read_at: "is.null" } });
    }
}
