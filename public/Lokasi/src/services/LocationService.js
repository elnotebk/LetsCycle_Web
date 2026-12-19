import { TpsService } from "../../../Dashboard/src/services/ContentService.js";
import { Location } from "../models/Location.js";

/**
 * Lokasi penukaran sampah dari tabel tps_locations (Supabase), dikelola admin di panel /AdminPanel.
 * Antarmuka method sama dengan versi Laravel lama (/api/locations), sehingga komponen peta tidak berubah.
 */
export class LocationService {
    #tps;

    constructor(tps = new TpsService()) {
        this.#tps = tps;
    }

    /** Lokasi aktif yang cocok dengan kata kunci (nama/alamat) dan kota. */
    async fetchAll({ q = "", kota = "" } = {}) {
        const rows = await this.#tps.list({ search: q, city: kota });
        return rows.map((row) => Location.fromJSON({
            id: row.id,
            nama: row.name,
            alamat: [row.address, row.open_hours].filter(Boolean).join(" · "),
            telepon: row.phone ?? "",
            kota: row.city,
            lat: Number(row.lat),
            lng: Number(row.lng),
        }));
    }

    /** Daftar kota unik untuk filter. */
    async fetchCities() {
        const rows = await this.#tps.list();
        return [...new Set(rows.map((row) => row.city))].sort((a, b) => a.localeCompare(b, "id"));
    }
}
