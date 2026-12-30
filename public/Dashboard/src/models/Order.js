/** Label & warna status pesanan untuk pembeli dan penjual (warna mengikuti StatusChip). */
export const ORDER_STATUS = Object.freeze({
    unpaid: { buyer: "Belum Bayar", seller: "Belum dibayar", tone: "yellow" },
    paid: { buyer: "Menunggu diproses", seller: "Perlu diproses", tone: "yellow" },
    packed: { buyer: "Dikemas", seller: "Dikemas", tone: "teal" },
    shipped: { buyer: "Dikirim", seller: "Dikirim", tone: "teal" },
    completed: { buyer: "Selesai", seller: "Selesai", tone: "green" },
    cancelled: { buyer: "Dibatalkan", seller: "Dibatalkan", tone: "red" },
    return_requested: { buyer: "Pengembalian diajukan", seller: "Pengembalian diajukan", tone: "yellow" },
    returned: { buyer: "Dikembalikan", seller: "Dikembalikan", tone: "gray" },
});

/** Peta StatusChip untuk sisi pembeli / penjual. */
export const orderChipMap = (side) => Object.fromEntries(
    Object.entries(ORDER_STATUS).map(([status, value]) => [status, { label: value[side], tone: value.tone }]),
);

/** Satu pesanan dari tabel orders beserta item, toko, dan pembeli. */
export class Order {
    constructor(fields) {
        Object.assign(this, fields);
        Object.freeze(this);
    }

    static fromRow(row, imageUrls = {}) {
        if (!row || !Number.isInteger(row.id) || typeof row.code !== "string" || !(row.status in ORDER_STATUS)) {
            throw new Error("Data pesanan dari server tidak valid.");
        }
        const items = (Array.isArray(row.order_items) ? row.order_items : []).map((item) => ({
            id: item.id,
            productId: item.product_id,
            name: item.name_snapshot,
            price: item.price_snapshot,
            qty: item.qty,
            imagePath: item.image_snapshot,
            imageUrl: imageUrls[item.image_snapshot] ?? null,
        }));
        const reviewed = new Set((Array.isArray(row.reviews) ? row.reviews : []).map((review) => review.product_id));
        return new Order({
            id: row.id,
            code: row.code,
            status: row.status,
            subtotal: row.subtotal,
            shippingFee: row.shipping_fee,
            buyerFee: row.buyer_fee ?? 0, // 0 untuk pesanan sebelum ada biaya layanan
            adminFee: row.admin_fee ?? 0, // dikunci saat pesanan dibuat; 0 untuk pesanan lama
            adminFeePercent: Number(row.admin_fee_percent ?? 0),
            total: row.total,
            courier: row.courier,
            trackingNumber: row.tracking_number,
            returnReason: row.return_reason,
            payDeadline: row.pay_deadline,
            paidAt: row.paid_at,
            shippedAt: row.shipped_at,
            completedAt: row.completed_at,
            createdAt: row.created_at,
            address: row.address_snapshot ?? {},
            buyerId: row.buyer_id,
            sellerId: row.seller_id,
            shopName: row.seller?.shop_name ?? "Toko LetCycle",
            shopCity: row.seller?.shop_city ?? "",
            buyerName: row.buyer?.full_name ?? "Pembeli",
            items,
            reviewedProductIds: reviewed,
        });
    }

    /** Yang diterima penjual: ongkir dan biaya layanan tidak termasuk. */
    get sellerIncome() {
        return this.subtotal - this.adminFee;
    }

    /** Tenggat memberi nilai: 30 hari setelah selesai. */
    get reviewDeadline() {
        if (!this.completedAt) return null;
        return new Date(new Date(this.completedAt).getTime() + 30 * 24 * 3600 * 1000);
    }

    get canReturn() {
        return this.status === "completed" && this.completedAt &&
            Date.now() - new Date(this.completedAt).getTime() < 7 * 24 * 3600 * 1000;
    }

    get itemSummary() {
        const [first] = this.items;
        if (!first) return "";
        const more = this.items.length > 1 ? ` +${this.items.length - 1} produk lain` : "";
        return `${first.name}, x${first.qty}${more}`;
    }
}
