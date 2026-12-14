import { ProductService } from "./ProductService.js";
import { SavedProductsStore } from "./SavedProductsStore.js";

/** Mengambil katalog produk (Supabase REST) dan mengelola keranjang/favorit akun yang sedang masuk. */
export class MarketplaceService {
    #products;
    #savedProducts;

    constructor(products = new ProductService(), savedProducts = new SavedProductsStore()) {
        this.#products = products;
        this.#savedProducts = savedProducts;
    }

    /** Mengambil produk dari GET /rest/v1/products dengan filter kategori & nama di server. */
    async fetchProducts(filter = {}) {
        return this.#products.list(filter);
    }

    /** Memilih akun (id Supabase) pemilik keranjang dan favorit. */
    useAccount(userId) {
        this.#savedProducts.useAccount(userId);
    }

    async fetchCart() {
        return this.#savedProducts.getCart();
    }

    async addToCart(productId) {
        return this.#savedProducts.addToCart(productId);
    }

    async removeFromCart(productId) {
        return this.#savedProducts.removeFromCart(productId);
    }

    async fetchWishlist() {
        return this.#savedProducts.getWishlist();
    }

    async toggleWishlist(productId) {
        return this.#savedProducts.toggleWishlist(productId);
    }
}
