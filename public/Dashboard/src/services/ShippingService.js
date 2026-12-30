import { ApiClient } from "../core/ApiClient.js";

export const SHIPPING_ZONE_LABEL = Object.freeze({
    same_city: "sesama kota",
    same_province: "sesama provinsi",
    other_province: "antarprovinsi",
});

/**
 * Ongkir dan biaya layanan. Semua angka dihitung DATABASE dengan rumus yang sama dengan checkout(),
 * jadi yang tampil = yang tersimpan di pesanan. Halaman web hanya menampilkan.
 */
export class ShippingService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    /** Pengaturan umum (app_settings): dipakai untuk penjelasan, perkiraan, dan pita MODE UJI, bukan untuk menghitung tagihan. */
    async settings() {
        const [row] = await this.#api.get("app_settings", { query: { select: "*", id: "eq.1" } });
        return {
            volumetricDivisor: Number(row?.volumetric_divisor) || null,
            adminFeePercent: row ? Number(row.admin_fee_percent) : null,
            buyerFeePercent: row ? Number(row.buyer_fee_percent) : null,
            rates: { sameCity: row?.rate_same_city, sameProvince: row?.rate_same_province, otherProvince: row?.rate_other_province },
            sandbox: row?.payment_environment !== "production",
        };
    }

    /** Rincian per toko untuk isi keranjang saat ini. */
    async quote(addressId) {
        const body = { p_address_id: Number(addressId) };
        const [rows, fees] = await Promise.all([
            this.#api.post("rpc/shipping_quote", body),
            this.#api.post("rpc/buyer_fee_quote", body),
        ]);
        const feeBySeller = new Map(fees.map((fee) => [fee.seller_id, fee]));
        return rows.map((row) => {
            const fee = feeBySeller.get(row.seller_id);
            // Tanpa biaya layanan totalnya akan salah: lebih baik gagal daripada menampilkan angka yang keliru.
            if (!fee) throw new Error("Biaya layanan belum bisa dihitung. Coba lagi.");
            return {
                sellerId: row.seller_id,
                originCity: row.origin_city_name,
                destinationCity: row.destination_city_name,
                zone: row.zone,
                actualWeightKg: Number(row.actual_weight_kg),
                volumeWeightKg: Number(row.volume_weight_kg),
                billableWeightKg: row.billable_weight_kg,
                ratePerKg: row.rate_per_kg,
                shippingFee: row.shipping_fee,
                subtotal: row.subtotal,
                buyerFee: fee.buyer_fee,
                buyerFeePercent: Number(fee.buyer_fee_percent),
            };
        });
    }
}
