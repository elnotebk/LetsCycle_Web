import { ServiceError } from "../../../Dashboard/src/services/ServiceError.js";
import { Cart } from "../models/Cart.js";
import { Wishlist } from "../models/Wishlist.js";

const MAX_QUANTITY = 99;

/**
 * Keranjang dan favorit milik akun yang sedang masuk, disimpan di localStorage
 * dengan kunci per id pengguna Supabase (letcycle:v2:cart:<uuid>).
 *
 * Dulu data ini disimpan Laravel berdasarkan sesi cookie. Setelah login pindah ke
 * Supabase Auth, sesi Laravel tidak ada lagi, jadi data disimpan di browser.
 */
export class SavedProductsStore {
    #storage;
    #userId = null;

    constructor(storage = window.localStorage) {
        this.#storage = storage;
    }

    /** Memilih akun pemilik data (id dari Supabase Auth). */
    useAccount(userId) {
        this.#userId = userId;
    }

    getCart() {
        return this.#read("cart", (value) => Cart.fromJSON(value), () => new Cart());
    }

    /** Menambah satu unit produk ke keranjang. */
    addToCart(productId) {
        const items = this.getCart().items;
        const item = items.find((entry) => entry.productId === productId);
        if (item?.quantity >= MAX_QUANTITY) {
            throw new ServiceError(`Jumlah maksimal per produk adalah ${MAX_QUANTITY}.`, { status: 422 });
        }
        const next = item
            ? items.map((entry) => (entry === item ? { productId, quantity: entry.quantity + 1 } : entry))
            : [...items, { productId, quantity: 1 }];
        return this.#writeCart(next);
    }

    /** Menghapus produk dari keranjang. */
    removeFromCart(productId) {
        return this.#writeCart(this.getCart().items.filter((entry) => entry.productId !== productId));
    }

    getWishlist() {
        return this.#read("wishlist", (value) => Wishlist.fromJSON(value), () => new Wishlist());
    }

    /** Menambah atau menghapus produk dari favorit. */
    toggleWishlist(productId) {
        const ids = this.getWishlist().productIds;
        const next = ids.includes(productId) ? ids.filter((id) => id !== productId) : [...ids, productId];
        this.#write("wishlist", { productIds: next });
        return new Wishlist(next);
    }

    #writeCart(items) {
        this.#write("cart", { items });
        return new Cart(items);
    }

    #key(name) {
        if (!this.#userId) {
            throw new ServiceError("Masuk terlebih dahulu untuk menyimpan produk.", { status: 401 });
        }
        return `letcycle:v2:${name}:${this.#userId}`; // v2: id produk Supabase
    }

    /** Membaca data; data rusak/diubah manual dianggap kosong, bukan membuat halaman error. */
    #read(name, parse, empty) {
        try {
            const raw = this.#storage.getItem(this.#key(name));
            return raw === null ? empty() : parse(JSON.parse(raw));
        } catch (error) {
            if (error instanceof ServiceError) throw error;
            return empty();
        }
    }

    #write(name, value) {
        try {
            this.#storage.setItem(this.#key(name), JSON.stringify(value));
        } catch (error) {
            if (error instanceof ServiceError) throw error;
            throw new ServiceError("Penyimpanan browser penuh atau diblokir. Data tidak dapat disimpan.");
        }
    }
}
