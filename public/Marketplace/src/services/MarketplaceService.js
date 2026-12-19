import { CartService, WishlistService } from "../../../Dashboard/src/services/ShoppingService.js";
import { Cart } from "../models/Cart.js";
import { Wishlist } from "../models/Wishlist.js";
import { ProductPublishService } from "./ProductPublishService.js";
import { ProductService } from "./ProductService.js";

/**
 * Katalog (Supabase REST) + keranjang & favorit milik akun yang masuk.
 * Keranjang/favorit kini disimpan di tabel cart_items & wishlists (dijaga RLS user_id = auth.uid()),
 * sehingga sama di web dan aplikasi mobile.
 */
export class MarketplaceService {
    #products;
    #cart;
    #wishlist;
    #publisher;

    constructor(products = new ProductService(), cart = new CartService(), wishlist = new WishlistService(),
        publisher = new ProductPublishService(products)) {
        this.#products = products;
        this.#cart = cart;
        this.#wishlist = wishlist;
        this.#publisher = publisher;
    }

    /** Mengambil produk dari GET /rest/v1/products dengan filter kategori, nama, dan toko di server. */
    async fetchProducts(filter = {}) {
        return this.#products.list(filter);
    }

    /** Menghapus produk milik sendiri beserta fotonya di Storage. */
    async deleteProduct(product) {
        return this.#publisher.remove(product);
    }

    /** Dipertahankan agar MarketplacePage tidak berubah; akun ditentukan oleh token. */
    useAccount() {}

    async fetchCart() {
        const rows = await this.#cart.ids();
        return new Cart(rows.map((row) => ({ productId: row.product_id, quantity: row.qty })));
    }

    async addToCart(productId) {
        await this.#cart.add(productId, 1);
        window.dispatchEvent(new CustomEvent("letcycle:cart-updated"));
        return this.fetchCart();
    }

    async removeFromCart(productId) {
        await this.#cart.remove(productId);
        window.dispatchEvent(new CustomEvent("letcycle:cart-updated"));
        return this.fetchCart();
    }

    async fetchWishlist() {
        return new Wishlist(await this.#wishlist.ids());
    }

    async toggleWishlist(productId) {
        const saved = (await this.#wishlist.ids()).includes(productId);
        await this.#wishlist.toggle(productId, saved);
        return this.fetchWishlist();
    }
}
