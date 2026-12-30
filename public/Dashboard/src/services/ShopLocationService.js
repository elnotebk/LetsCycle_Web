import { ApiClient } from "../core/ApiClient.js";

/**
 * Lokasi toko (tabel shop_locations): hanya pemilik dan admin yang bisa membaca, karena bisa jadi alamat rumah.
 * Pembeli hanya melihat nama kota (profiles.shop_city, disinkronkan trigger database).
 */
export class ShopLocationService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    /** @returns {Promise<{cityCode: string, pin: {lat: number, lng: number}|null, address: string}|null>} */
    async get(userId) {
        const [row] = await this.#api.get("shop_locations", { query: { select: "city_code,lat,lng,address", user_id: `eq.${userId}` } });
        if (!row) return null;
        return {
            cityCode: row.city_code,
            pin: row.lat === null || row.lng === null ? null : { lat: Number(row.lat), lng: Number(row.lng) },
            address: row.address ?? "",
        };
    }

    /**
     * Update dulu, insert bila belum ada. Upsert tidak dipakai: ON CONFLICT DO UPDATE ikut menulis user_id,
     * sedangkan hak update kolom itu sengaja tidak diberikan.
     */
    async save(userId, { cityCode, pin, address }) {
        const values = { city_code: cityCode, lat: pin?.lat ?? null, lng: pin?.lng ?? null, address: address || null };
        const updated = await this.#api.patch("shop_locations", values, {
            query: { user_id: `eq.${userId}`, select: "user_id" },
            headers: { Prefer: "return=representation" },
        });
        if (updated.length) return;
        await this.#api.post("shop_locations", { user_id: userId, ...values });
    }
}
