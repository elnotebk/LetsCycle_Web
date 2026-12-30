import { ApiClient } from "../core/ApiClient.js";

/**
 * Panel admin "Keuangan & Pengiriman": penarikan, pendapatan, tarif, dan kurir.
 * Semua RPC memeriksa require_admin() di database dan perubahan tercatat di admin_logs.
 */
export class AdminFinanceService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    /** @param {"requested"|"done"} scope */
    async withdrawals(scope) {
        const rows = await this.#api.post("rpc/admin_list_withdrawals", { p_status: scope });
        return rows.map((row) => ({
            id: row.id,
            shopName: row.shop_name ?? row.seller_name ?? "Penjual",
            sellerName: row.seller_name ?? "-",
            email: row.email ?? "-",
            amount: row.amount,
            bank: row.bank_name,
            accountNumber: row.account_number, // null untuk data simulasi lama
            accountMasked: row.account_masked,
            accountHolder: row.account_holder,
            status: row.status === "processed" || row.payment_environment === "dummy" ? "old" : row.status,
            reference: row.reference,
            rejectReason: row.reject_reason,
            sandbox: row.payment_environment === "sandbox",
            createdAt: row.created_at,
            processedAt: row.processed_at,
        }));
    }

    /** Jumlah yang menunggu, untuk badge sidebar (tanpa mengambil nomor rekening). */
    async waitingWithdrawals() {
        const rows = await this.#api.get("withdrawals", { query: { select: "id", status: "eq.requested" } });
        return rows.length;
    }

    /** Jumlah pengajuan pengembalian (sengketa) yang belum diputuskan. */
    async waitingReturns() {
        const rows = await this.#api.get("orders", { query: { select: "id", status: "eq.return_requested" } });
        return rows.length;
    }

    /** Penarikan dan sengketa yang menunggu keputusan, yang terlama lebih dulu (tanpa nomor rekening). */
    async waitingTasks(limit) {
        const [withdrawals, returns] = await Promise.all([
            this.#api.get("withdrawals", {
                query: { select: "id,amount,created_at,seller:profiles!withdrawals_seller_id_fkey(shop_name,full_name)", status: "eq.requested", order: "created_at.asc", limit },
            }),
            // updated_at = saat pembeli mengajukan: pesanan tidak berubah lagi sampai admin memutuskan.
            this.#api.get("orders", { query: { select: "id,code,return_reason,updated_at", status: "eq.return_requested", order: "updated_at.asc", limit } }),
        ]);
        return [
            ...withdrawals.map((row) => ({ type: "withdrawal", shopName: row.seller?.shop_name ?? row.seller?.full_name ?? "Penjual", amount: row.amount, since: row.created_at })),
            ...returns.map((row) => ({ type: "return", code: row.code, reason: row.return_reason, since: row.updated_at })),
        ].sort((a, b) => new Date(a.since) - new Date(b.since)).slice(0, limit);
    }

    markPaid(id, reference) {
        return this.#api.post("rpc/admin_mark_withdrawal_paid", { p_withdrawal_id: Number(id), p_reference: reference });
    }

    reject(id, reason) {
        return this.#api.post("rpc/admin_reject_withdrawal", { p_withdrawal_id: Number(id), p_reason: reason });
    }

    /** Pendapatan per periode dari pesanan selesai di lingkungan pembayaran yang aktif. */
    async revenue() {
        const rows = await this.#api.post("rpc/admin_revenue_split", {});
        return rows.map((row) => ({
            period: row.period,
            sellerFee: Number(row.seller_fee),
            buyerFee: Number(row.buyer_fee),
            completedOrders: Number(row.completed_orders),
            shippingCollected: Number(row.shipping_collected),
            sandbox: row.environment !== "production",
        }));
    }

    updateFees({ sameCity, sameProvince, otherProvince, adminPercent, buyerPercent }) {
        return this.#api.post("rpc/admin_update_fees", {
            p_rate_same_city: sameCity,
            p_rate_same_province: sameProvince,
            p_rate_other_province: otherProvince,
            p_admin_fee_percent: adminPercent,
            p_buyer_fee_percent: buyerPercent,
        });
    }

    /** Tanpa kata kunci: semua kurir. Dengan kata kunci: pengguna yang cocok. */
    async couriers(search = "") {
        const rows = await this.#api.post("rpc/admin_list_couriers", { p_search: String(search).trim().slice(0, 60) });
        return rows.map((row) => ({
            id: row.id,
            name: row.full_name,
            email: row.email,
            suspended: row.status === "suspended",
            isCourier: row.is_courier,
            isActive: row.is_active,
            tasksDone: Number(row.tasks_done),
        }));
    }

    setCourier(userId, active) {
        return this.#api.post("rpc/admin_set_courier", { p_user_id: userId, p_active: active });
    }
}
