import { ApiClient, ApiError } from "../core/ApiClient.js";
import { ShopLocationService } from "./ShopLocationService.js";

/**
 * Toko milik pengguna (kolom shop_* di tabel profiles).
 * Satu akun bisa menjadi pembeli sekaligus penjual: membuka toko cukup sekali.
 */
export class ShopService {
    #api;
    #locations;

    constructor(api = new ApiClient(), locations = new ShopLocationService(api)) {
        this.#api = api;
        this.#locations = locations;
    }

    /**
     * Membuka toko: isi nama, kota, deskripsi, lalu shop_active = true (PATCH /rest/v1/profiles?id=eq.<uid>).
     * Lokasi disimpan lebih dulu supaya toko tidak pernah aktif tanpa kota asal pengiriman.
     */
    async openShop(userId, { shopName, shopCity, shopDescription, location }) {
        await this.#locations.save(userId, location);
        return this.#update(userId, {
            shop_name: shopName,
            shop_city: shopCity,
            shop_description: shopDescription,
            shop_active: true,
        });
    }

    /** Mengubah info toko (Pengaturan Toko). */
    async updateShop(userId, { shopName, shopCity, shopDescription, location }) {
        await this.#locations.save(userId, location);
        return this.#update(userId, { shop_name: shopName, shop_city: shopCity, shop_description: shopDescription });
    }

    async #update(userId, values) {
        let rows;
        try {
            rows = await this.#api.patch("profiles", values, {
                query: { id: `eq.${userId}`, select: "id,shop_name,shop_city,shop_description,shop_active" },
                headers: { Prefer: "return=representation" },
            });
        } catch (error) {
            if (error.code === "23505") throw new ApiError("Nama toko sudah dipakai. Coba nama lain.", { status: 409, code: error.code });
            throw error;
        }
        if (!Array.isArray(rows) || rows.length === 0) {
            throw new ApiError("Profil tidak ditemukan atau kamu tidak berhak mengubahnya.", { status: 403 });
        }
        return rows[0];
    }
}
