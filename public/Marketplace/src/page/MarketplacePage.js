import { AuthService } from "../../../Dashboard/src/services/AuthService.js";
import { ProductCardComponent } from "../component/ProductCardComponent.js";
import { ProductPanelComponent } from "../component/ProductPanelComponent.js";
import { ToastComponent } from "../component/ToastComponent.js";
import { Cart } from "../models/Cart.js";
import { Wishlist } from "../models/Wishlist.js";
import { MarketplaceService } from "../services/MarketplaceService.js";

const SIGN_IN_MESSAGE = "Masuk terlebih dahulu untuk menyimpan produk.";
const SEARCH_DELAY_MILLISECONDS = 300;

/**
 * Halaman Marketplace:
 * - katalog dari GET /rest/v1/products (Supabase) dengan state memuat / kosong / galat,
 * - filter kategori dan pencarian nama dikirim ke server sebagai query PostgREST,
 * - keranjang dan favorit milik akun yang sedang masuk.
 */
export class MarketplacePage {
  #service;
  #authService;
  #cart = new Cart();
  #wishlist = new Wishlist();
  #toast = new ToastComponent();
  #cartPanel;
  #wishlistPanel;
  #cards = [];
  /** Semua produk yang pernah dimuat, agar isi keranjang tetap bernama walau sedang difilter. */
  #knownProducts = new Map();
  #signedIn = false;
  #filter = { category: "all", search: "" };
  #requestNumber = 0;
  #searchTimer = null;

  constructor(service = new MarketplaceService(), authService = new AuthService()) {
    this.#service = service;
    this.#authService = authService;
    this.#initCategoryFilters();
    this.#initSearch();
    this.#initPanels();
    document.querySelector("[data-product-retry]")?.addEventListener("click", () => this.#loadProducts());
  }

  /** Memuat katalog, lalu keranjang & favorit akun yang sedang masuk. */
  async init() {
    await Promise.all([this.#loadProducts(), this.#loadSavedProducts()]);
  }

  async #loadSavedProducts() {
    try {
      const user = await this.#authService.getUser();
      this.#signedIn = user !== null;
      if (!this.#signedIn) return;
      this.#service.useAccount(user.id);
      [this.#cart, this.#wishlist] = await Promise.all([
        this.#service.fetchCart(),
        this.#service.fetchWishlist(),
      ]);
      this.#showSavedState();
    } catch (error) {
      this.#toast.show(error.message);
    }
  }

  /** Mengambil produk sesuai filter; jawaban lama yang datang terlambat diabaikan. */
  async #loadProducts() {
    const requestNumber = ++this.#requestNumber;
    this.#showState("loading");
    try {
      const products = await this.#service.fetchProducts(this.#filter);
      if (requestNumber !== this.#requestNumber) return;
      this.#renderProducts(products);
    } catch (error) {
      if (requestNumber !== this.#requestNumber) return;
      this.#renderProducts([]);
      this.#showState("error", `Gagal memuat produk: ${error.message}`);
    }
  }

  #renderProducts(products) {
    const template = document.getElementById("product-card-template");
    products.forEach((product) => this.#knownProducts.set(product.id, product));
    this.#cards = products.map((product) => new ProductCardComponent(template, product, {
      onAdd: (card) => this.#addToCart(card),
      onToggleWishlist: (card) => this.#toggleWishlist(card.product, card),
    }));
    document.querySelector("[data-product-grid]").replaceChildren(...this.#cards.map((card) => card.element));

    const filtered = this.#filter.category !== "all" || this.#filter.search !== "";
    if (products.length > 0) this.#showState("ready");
    else this.#showState(filtered ? "no-match" : "empty");
    this.#showSavedState();
  }

  /** Menampilkan satu state: loading | ready | empty | no-match | error. */
  #showState(state, message = "") {
    const status = document.querySelector("[data-product-status]");
    status.hidden = state !== "loading";
    document.querySelector("[data-product-empty]").hidden = state !== "empty";
    document.getElementById("no-products-notice").hidden = state !== "no-match";

    const errorBox = document.querySelector("[data-product-error]");
    errorBox.hidden = state !== "error";
    if (state === "error") errorBox.querySelector("[data-product-error-message]").textContent = message;
  }

  #initPanels() {
    this.#cartPanel = new ProductPanelComponent(document.querySelector('[data-product-panel="cart"]'), {
      title: "Keranjang",
      getEmptyText: () => (this.#signedIn ? "Keranjang masih kosong." : SIGN_IN_MESSAGE),
      getRows: () => this.#cart.items.flatMap(({ productId, quantity }) => {
        const product = this.#knownProducts.get(productId);
        return product ? [{
          label: `${product.name} × ${quantity}`,
          onRemove: () => this.#removeFromCart(productId),
        }] : [];
      }),
    });
    this.#wishlistPanel = new ProductPanelComponent(document.querySelector('[data-product-panel="wishlist"]'), {
      title: "Favorit",
      getEmptyText: () => (this.#signedIn ? "Belum ada produk favorit." : SIGN_IN_MESSAGE),
      getRows: () => this.#wishlist.productIds.flatMap((productId) => {
        const product = this.#knownProducts.get(productId);
        return product ? [{ label: product.name, onRemove: () => this.#toggleWishlist(product) }] : [];
      }),
    });
  }

  #initCategoryFilters() {
    const pills = document.querySelectorAll(".category-pill");
    pills.forEach((pill) => {
      pill.addEventListener("click", () => {
        pills.forEach((p) => p.setAttribute("aria-pressed", "false"));
        pill.setAttribute("aria-pressed", "true");
        this.#filter = { ...this.#filter, category: pill.dataset.category || "all" };
        this.#loadProducts(); // GET /rest/v1/products?category=eq.<kategori>
      });
    });
  }

  #initSearch() {
    const searchInput = document.getElementById("marketplace-search-input");
    if (!searchInput) return;

    searchInput.addEventListener("input", (event) => {
      window.clearTimeout(this.#searchTimer);
      this.#searchTimer = window.setTimeout(() => {
        const search = event.target.value.trim();
        if (search === this.#filter.search) return;
        this.#filter = { ...this.#filter, search };
        this.#loadProducts(); // GET /rest/v1/products?name=ilike.*<kata>*
      }, SEARCH_DELAY_MILLISECONDS);
    });
  }

  #findCard(productId) {
    return this.#cards.find((card) => card.product.id === productId);
  }

  async #addToCart(card) {
    if (!this.#signedIn) {
      this.#toast.show(SIGN_IN_MESSAGE);
      return;
    }
    card.setBusy(true);
    try {
      this.#cart = await this.#service.addToCart(card.product.id);
      this.#showSavedState();
      this.#toast.show(`"${card.product.name}" ditambahkan ke keranjang belanja!`);
    } catch (error) {
      this.#toast.show(error.message);
    } finally {
      card.setBusy(false);
    }
  }

  async #removeFromCart(productId) {
    try {
      this.#cart = await this.#service.removeFromCart(productId);
      this.#showSavedState();
    } catch (error) {
      this.#toast.show(error.message);
    }
  }

  async #toggleWishlist(product, card = this.#findCard(product.id)) {
    if (!this.#signedIn) {
      this.#toast.show(SIGN_IN_MESSAGE);
      return;
    }
    card?.setBusy(true);
    try {
      this.#wishlist = await this.#service.toggleWishlist(product.id);
      this.#showSavedState();
      this.#toast.show(this.#wishlist.has(product.id)
        ? `"${product.name}" ditambahkan ke favorit!`
        : `"${product.name}" dihapus dari favorit.`);
    } catch (error) {
      this.#toast.show(error.message);
    } finally {
      card?.setBusy(false);
    }
  }

  #showSavedState() {
    this.#setBadge("cart-badge", this.#cart.count);
    this.#setBadge("wishlist-badge", this.#wishlist.count);
    this.#cards.forEach((card) => card.setWishlisted(this.#wishlist.has(card.product.id)));
    this.#cartPanel.refresh();
    this.#wishlistPanel.refresh();
  }

  #setBadge(id, count) {
    const badge = document.getElementById(id);
    if (badge) badge.textContent = count;
  }
}

// Auto-initialize when document is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => new MarketplacePage().init());
} else {
  new MarketplacePage().init();
}
