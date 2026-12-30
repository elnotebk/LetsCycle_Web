import { ApiClient, ApiError } from "../../../Dashboard/src/core/ApiClient.js";
import { STORAGE_BUCKETS } from "../../../Dashboard/src/config/supabase.js";
import { StorageService } from "../../../Dashboard/src/services/StorageService.js";
import { PRODUCT_STATUSES, Product } from "../models/Product.js";

/** Kolom produk + kategori + toko penjual + foto galeri (relasi lewat foreign key). */
const PRODUCT_SELECT = "id,name,sku,description,price,stock,weight_gram,length_cm,width_cm,height_cm,status,takedown_reason,image_path,seller_id,category_id,created_at,"
    + "product_categories!inner(id,name,slug),"
    // Nama relasi wajib disebut: products juga terhubung ke profiles lewat cart_items (pembeli),
    // tanpa petunjuk ini Supabase membalas 300 PGRST201 "more than one relationship".
    + "profiles!products_seller_id_fkey(full_name,shop_name,shop_city),product_images(path,position)";
const RETURN_ROWS = { Prefer: "return=representation" };
const MAX_SEARCH_LENGTH = 60;
const WRITABLE = ["category_id", "name", "sku", "description", "price", "stock", "weight_gram", "length_cm", "width_cm", "height_cm", "status", "image_path"];

/**
 * CRUD produk lewat REST API Supabase (PostgREST) memakai ApiClient, bukan supabase.from().
 *
 * | Laravel API                      | Supabase REST                                             |
 * | GET    /api/programs           | GET    /rest/v1/products?select=...&order=created_at.desc |
 * | GET    /api/programs/{id}      | GET    /rest/v1/products?id=eq.{id}                       |
 * | POST   /api/programs           | POST   /rest/v1/products  (Prefer: return=representation) |
 * | PUT    /api/programs/{id}      | PATCH  /rest/v1/products?id=eq.{id}                       |
 * | DELETE /api/programs/{id}      | DELETE /rest/v1/products?id=eq.{id}                       |
 */
export class ProductService {
    #api;
    #storage;

    constructor(api = new ApiClient(), storage = new StorageService()) {
        this.#api = api;
        this.#storage = storage;
    }

    /**
     * Katalog Marketplace: hanya produk aktif, filter kategori (slug) dan nama di server.
     * Padanan: Product::where('status','active')->whereHas('category', ...)->where('name','ilike',...)->latest()->get().
     */
    async list({ category = "all", search = "", seller = "", limit = null } = {}) {
        const query = { select: PRODUCT_SELECT, status: "eq.active", order: "created_at.desc", limit };
        if (category !== "all") {
            if (!/^[a-z0-9-]{2,50}$/.test(category)) throw new ApiError("Kategori tidak dikenal.", { status: 422 });
            query["product_categories.slug"] = `eq.${category}`; // filter lewat tabel relasi
        }
        const term = ProductService.searchTerm(search);
        if (term) query.name = `ilike.*${term}*`; // ?name=ilike.*botol* (tidak peka huruf besar/kecil)
        if (seller && /^[0-9a-f-]{36}$/i.test(seller)) query.seller_id = `eq.${seller}`; // halaman toko

        return this.#toProducts(await this.#api.get("products", { query }));
    }

    /**
     * Produk milik penjual dengan filter status/kategori/pencarian dan paginasi.
     * Total dihitung server lewat header "Prefer: count=exact" -> Content-Range "0-9/12".
     */
    async listMine(sellerId, { status = "all", categoryId = null, search = "", page = 1, pageSize = 10 } = {}) {
        const query = {
            select: PRODUCT_SELECT,
            seller_id: `eq.${sellerId}`,
            order: "created_at.desc",
            limit: pageSize,
            offset: (Math.max(1, page) - 1) * pageSize,
        };
        if (status !== "all") {
            if (!PRODUCT_STATUSES.includes(status)) throw new ApiError("Status tidak dikenal.", { status: 422 });
            query.status = `eq.${status}`;
        }
        if (categoryId) query.category_id = `eq.${ProductService.#id(categoryId)}`;
        const term = ProductService.searchTerm(search);
        if (term) query.or = `(name.ilike.*${term}*,sku.ilike.*${term}*)`;

        const response = await this.#api.request("GET", "products", { query, headers: { Prefer: "count=exact" } });
        const total = Number(response.headers.get("content-range")?.split("/")[1]);
        const items = await this.#toProducts(response.data);
        return { items, total: Number.isFinite(total) ? total : items.length };
    }

    /** Jumlah produk milik penjual per status (untuk label tab). */
    async countMineByStatus(sellerId) {
        const rows = await this.#api.get("products", { query: { select: "status", seller_id: `eq.${sellerId}` } });
        const counts = { all: rows.length, active: 0, out_of_stock: 0, draft: 0, taken_down: 0 };
        for (const { status } of rows) if (status in counts) counts[status] += 1;
        return counts;
    }

    /** Satu produk berdasarkan id, atau null (tidak ada / tidak boleh dilihat menurut RLS). */
    async get(id) {
        const rows = await this.#api.get("products", { query: { select: PRODUCT_SELECT, id: `eq.${ProductService.#id(id)}` } });
        const [product = null] = await this.#toProducts(rows);
        return product;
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
        const rows = await this.#api.patch("products", ProductService.#payload(changes), {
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
            query: { id: `eq.${ProductService.#id(id)}`, select: "id,image_path" },
            headers: RETURN_ROWS,
        });
        return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    }

    /** Mengganti daftar foto galeri (maks 5) sesuai urutan; foto pertama = foto utama. */
    async replaceImages(productId, paths) {
        const id = ProductService.#id(productId);
        await this.#api.delete("product_images", { query: { product_id: `eq.${id}` } });
        if (paths.length === 0) return;
        await this.#api.post("product_images", paths.map((path, position) => ({ product_id: id, path, position })));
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
        const paths = new Set();
        for (const row of rows) {
            if (row?.image_path) paths.add(row.image_path);
            for (const image of Array.isArray(row?.product_images) ? row.product_images : []) paths.add(image?.path);
        }
        const urls = {};
        await Promise.all([...paths].filter(Boolean).map(async (path) => {
            try {
                urls[path] = await this.#storage.getPublicUrl(STORAGE_BUCKETS.productImages, path);
            } catch {
                urls[path] = null; // Storage gagal dimuat: kartu memakai placeholder
            }
        }));
        return rows.map((row) => Product.fromRow(row, urls));
    }

    static #payload(values) {
        return Object.fromEntries(Object.entries(values ?? {}).filter(([key]) => WRITABLE.includes(key)));
    }

    static #id(id) {
        const number = Number(id);
        if (!Number.isInteger(number) || number <= 0) throw new ApiError("ID tidak valid.", { status: 422 });
        return number;
    }
}
