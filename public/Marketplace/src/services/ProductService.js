import { ApiClient, ApiError } from "../../../Dashboard/src/core/ApiClient.js";
import { STORAGE_BUCKETS } from "../../../Dashboard/src/config/supabase.js";
import { StorageService } from "../../../Dashboard/src/services/StorageService.js";
import { PRODUCT_CATEGORIES, Product } from "../models/Product.js";

/** Kolom yang diambil + nama penjual lewat relasi products.seller_id -> profiles.id. */
const PRODUCT_SELECT = "id,name,description,category,price,image_path,seller_id,created_at,profiles(full_name)";
const RETURN_ROWS = { Prefer: "return=representation" };
const MAX_SEARCH_LENGTH = 60;

/**
 * CRUD produk lewat REST API Supabase (PostgREST) memakai ApiClient, bukan supabase.from().
 *
 * | Laravel API (Week 13)          | Supabase REST                                          |
 * | GET    /api/programs           | GET    /rest/v1/products?select=...&order=created_at.desc |
 * | POST   /api/programs           | POST   /rest/v1/products  (Prefer: return=representation) |
 * | PUT    /api/programs/{id}      | PATCH  /rest/v1/products?id=eq.{id}                     |
 * | DELETE /api/programs/{id}      | DELETE /rest/v1/products?id=eq.{id}                     |
 */
export class ProductService {
    #api;
    #storage;

    constructor(api = new ApiClient(), storage = new StorageService()) {
        this.#api = api;
        this.#storage = storage;
    }

    /**
     * Daftar produk terbaru, bisa difilter di server.
     * Padanan: Product::query()->where('category', $x)->where('name', 'ilike', "%kata%")->latest()->get().
     */
    async list({ category = "all", search = "" } = {}) {
        const query = { select: PRODUCT_SELECT, order: "created_at.desc" };
        if (category !== "all") {
            if (!Object.hasOwn(PRODUCT_CATEGORIES, category)) {
                throw new ApiError("Kategori tidak dikenal.", { status: 422 });
            }
            query.category = `eq.${category}`; // ?category=eq.rumah
        }
        const term = ProductService.searchTerm(search);
        if (term) query.name = `ilike.*${term}*`; // ?name=ilike.*botol* (tidak peka huruf besar/kecil)

        return this.#toProducts(await this.#api.get("products", { query }));
    }

    /** POST produk baru; seller_id diisi server dari token (default auth.uid()). */
    async create(values, options = {}) {
        const rows = await this.#api.post("products", ProductService.#payload(values), {
            ...options,
            query: { select: PRODUCT_SELECT },
            headers: RETURN_ROWS,
        });
        const [product] = await this.#toProducts(rows);
        return product;
    }

    /**
     * PATCH produk; mengembalikan produk yang berubah, atau null bila tidak ada baris yang berubah
     * (RLS menyaring produk milik orang lain sehingga hasilnya array kosong, bukan galat).
     */
    async update(id, changes, options = {}) {
        const rows = await this.#api.patch("products", ProductService.#payload(changes, { partial: true }), {
            ...options,
            query: { id: `eq.${ProductService.#id(id)}`, select: PRODUCT_SELECT },
            headers: RETURN_ROWS,
        });
        const [product = null] = await this.#toProducts(rows);
        return product;
    }

    /** DELETE produk; mengembalikan produk yang terhapus, atau null bila tidak ada yang terhapus. */
    async remove(id, options = {}) {
        const rows = await this.#api.delete("products", {
            ...options,
            query: { id: `eq.${ProductService.#id(id)}`, select: PRODUCT_SELECT },
            headers: RETURN_ROWS,
        });
        const [product = null] = await this.#toProducts(rows);
        return product;
    }

    /** Membersihkan kata kunci agar tidak mengubah arti filter PostgREST (* , ( ) % \ dibuang). */
    static searchTerm(text) {
        return String(text ?? "")
            .replace(/[*%,()\\"]/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, MAX_SEARCH_LENGTH);
    }

    async #toProducts(rows) {
        // PostgREST mengirim array langsung, bukan { data: [...] } seperti Laravel.
        if (!Array.isArray(rows)) throw new ApiError("Server API mengirim daftar produk yang tidak valid.", { status: 500 });
        return Promise.all(rows.map(async (row) => {
            let imageUrl = null;
            try {
                imageUrl = await this.#storage.getPublicUrl(STORAGE_BUCKETS.productImages, row?.image_path);
            } catch {
                // Storage gagal dimuat: kartu tetap tampil dengan gambar placeholder.
            }
            return Product.fromRow(row, imageUrl);
        }));
    }

    static #payload(values, { partial = false } = {}) {
        const allowed = ["name", "description", "category", "price", "image_path"];
        const body = Object.fromEntries(Object.entries(values ?? {}).filter(([key]) => allowed.includes(key)));
        if (!partial && (!body.name || !body.category || body.price === undefined)) {
            throw new ApiError("Nama, kategori, dan harga wajib diisi.", { status: 422 });
        }
        return body;
    }

    static #id(id) {
        if (!Number.isInteger(id) || id <= 0) throw new ApiError("ID produk tidak valid.", { status: 422 });
        return id;
    }
}
