import { STORAGE_BUCKETS } from "../config/supabase.js";
import { ApiClient, ApiError } from "../core/ApiClient.js";
import { StorageService } from "./StorageService.js";

/** Produk yang diambil bersama isi keranjang / wishlist (relasi ke toko disebut eksplisit). */
const PRODUCT_EMBED = "products(id,name,price,stock,status,image_path,seller_id,"
    + "profiles!products_seller_id_fkey(shop_name,shop_city))";

const id = (value) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number <= 0) throw new ApiError("ID tidak valid.", { status: 422 });
    return number;
};

/** Mengubah baris products hasil embed menjadi objek ringkas untuk tampilan. */
async function toItem(storage, product) {
    if (!product) return null;
    const imageUrl = await storage.getPublicUrl(STORAGE_BUCKETS.productImages, product.image_path).catch(() => null);
    return {
        id: product.id,
        name: product.name,
        price: product.price,
        stock: product.stock,
        status: product.status,
        sellerId: product.seller_id,
        shopName: product.profiles?.shop_name ?? "Toko LetCycle",
        shopCity: product.profiles?.shop_city ?? "",
        imageUrl,
        available: product.status === "active" && product.stock > 0,
    };
}

/**
 * Keranjang (tabel cart_items) milik pengguna yang masuk.
 * Padanan Laravel: CartController dengan Auth::id(); di Supabase dijaga RLS user_id = auth.uid().
 */
export class CartService {
    #api;
    #storage;

    constructor(api = new ApiClient(), storage = new StorageService()) {
        this.#api = api;
        this.#storage = storage;
    }

    /** Isi keranjang, dikelompokkan per toko. */
    async list() {
        const rows = await this.#api.get("cart_items", { query: { select: `product_id,qty,created_at,${PRODUCT_EMBED}`, order: "created_at.asc" } });
        const items = [];
        for (const row of rows) {
            const product = await toItem(this.#storage, row.products);
            if (product) items.push({ ...product, qty: row.qty });
        }
        return items;
    }

    /** Jumlah unit di keranjang (untuk lencana navbar). */
    async count() {
        const rows = await this.#api.get("cart_items", { query: { select: "qty" } });
        return rows.reduce((total, row) => total + row.qty, 0);
    }

    /** Menambah produk; bila sudah ada, jumlahnya ditambah (maksimal 99). */
    async add(productId, qty = 1) {
        const existing = await this.#api.get("cart_items", { query: { select: "qty", product_id: `eq.${id(productId)}` } });
        if (existing.length) return this.setQty(productId, Math.min(99, existing[0].qty + qty));
        await this.#api.post("cart_items", { product_id: id(productId), qty: Math.min(99, Math.max(1, qty)) });
        return null;
    }

    async setQty(productId, qty) {
        const value = Math.min(99, Math.max(1, Math.trunc(qty)));
        await this.#api.patch("cart_items", { qty: value }, { query: { product_id: `eq.${id(productId)}` } });
        return value;
    }

    async remove(productId) {
        await this.#api.delete("cart_items", { query: { product_id: `eq.${id(productId)}` } });
    }

    async ids() {
        return (await this.#api.get("cart_items", { query: { select: "product_id,qty" } }));
    }
}

/** Wishlist (tabel wishlists) milik pengguna yang masuk. */
export class WishlistService {
    #api;
    #storage;

    constructor(api = new ApiClient(), storage = new StorageService()) {
        this.#api = api;
        this.#storage = storage;
    }

    async list() {
        const rows = await this.#api.get("wishlists", { query: { select: `product_id,created_at,${PRODUCT_EMBED}`, order: "created_at.desc" } });
        const items = [];
        for (const row of rows) {
            const product = await toItem(this.#storage, row.products);
            if (product) items.push(product);
        }
        return items;
    }

    async ids() {
        return (await this.#api.get("wishlists", { query: { select: "product_id" } })).map((row) => row.product_id);
    }

    /** Menambah atau menghapus; mengembalikan true bila sekarang ada di wishlist. */
    async toggle(productId, isSaved) {
        if (isSaved) {
            await this.#api.delete("wishlists", { query: { product_id: `eq.${id(productId)}` } });
            return false;
        }
        await this.#api.post("wishlists", { product_id: id(productId) }, { headers: { Prefer: "resolution=ignore-duplicates" } });
        return true;
    }
}

/** Alamat pengiriman (tabel addresses). */
export class AddressService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    async list() {
        return this.#api.get("addresses", { query: { select: "*", order: "is_default.desc,created_at.asc" } });
    }

    async save(values, addressId = null) {
        const body = {
            label: values.label, recipient: values.recipient, phone: values.phone,
            full_address: values.full_address, city: values.city,
            // Kota dari daftar (dasar ongkir) dan titik lokasi yang boleh kosong.
            city_code: values.city_code, lat: values.pin?.lat ?? null, lng: values.pin?.lng ?? null,
        };
        if (values.is_default) await this.#clearDefault();
        body.is_default = Boolean(values.is_default);
        if (addressId) {
            const rows = await this.#api.patch("addresses", body, { query: { id: `eq.${id(addressId)}` }, headers: { Prefer: "return=representation" } });
            if (!rows.length) throw new ApiError("Alamat tidak ditemukan.", { status: 404 });
            return rows[0];
        }
        const existing = await this.list();
        if (existing.length === 0) body.is_default = true; // alamat pertama otomatis menjadi utama
        const [row] = await this.#api.post("addresses", body, { headers: { Prefer: "return=representation" } });
        return row;
    }

    async setDefault(addressId) {
        await this.#clearDefault();
        await this.#api.patch("addresses", { is_default: true }, { query: { id: `eq.${id(addressId)}` } });
    }

    async remove(addressId) {
        await this.#api.delete("addresses", { query: { id: `eq.${id(addressId)}` } });
    }

    /** Index unik "satu alamat utama per pengguna": lepas dulu yang lama. */
    async #clearDefault() {
        await this.#api.patch("addresses", { is_default: false }, { query: { is_default: "eq.true" } });
    }
}
