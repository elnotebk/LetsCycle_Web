import { ApiClient } from "../core/ApiClient.js";

/** Angka dampak di Beranda dari RPC home_impact_stats, sama dengan Beranda aplikasi mobile (hanya total, tanpa data pribadi). */
export class HomeStatsService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    async impact() {
        const data = await this.#api.post("rpc/home_impact_stats", {});
        const row = Array.isArray(data) ? data[0] : data;
        return {
            waste: Number(row.completed_kg),
            value: Number(row.completed_value),
            products: row.active_products,
            dropPoints: row.active_tps,
        };
    }
}
