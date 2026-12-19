import { ApiClient } from "../../../Dashboard/src/core/ApiClient.js";

/** Kategori produk (tabel product_categories, dikelola admin). */
export class CategoryService {
    #api;
    #cache = null;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    /** Daftar kategori urut nama; disimpan sementara agar tidak diminta berulang. */
    async list() {
        this.#cache ??= this.#api
            .get("product_categories", { query: { select: "id,name,slug", order: "name.asc" } })
            .catch((error) => {
                this.#cache = null;
                throw error;
            });
        return this.#cache;
    }
}
