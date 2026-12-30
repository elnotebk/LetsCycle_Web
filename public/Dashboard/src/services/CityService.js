import { ApiClient } from "../core/ApiClient.js";

let cache = null;

/** Kabupaten/kota se-Jawa (tabel cities, 119 baris). Daftarnya tetap, jadi cukup diambil sekali per halaman. */
export class CityService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    /** @returns {Promise<{code: string, name: string, province: string, lat: number, lng: number}[]>} */
    list() {
        cache ??= this.#api
            .get("cities", { query: { select: "code,name,province,lat,lng", order: "province.asc,name.asc" } })
            .then((rows) => rows.map((row) => ({ ...row, lat: Number(row.lat), lng: Number(row.lng) })))
            .catch((error) => {
                cache = null; // gagal (mis. offline): boleh dicoba lagi
                throw error;
            });
        return cache;
    }

    async byCode(code) {
        if (!code) return null;
        return (await this.list()).find((city) => city.code === code) ?? null;
    }
}
