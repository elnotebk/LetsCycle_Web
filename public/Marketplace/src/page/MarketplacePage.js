import { AuthService } from "../../../Dashboard/src/services/AuthService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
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
  #wishlistPanel;
  #cards = [];
  /** Semua produk yang pernah dimuat, agar isi keranjang tetap bernama walau sedang difilter. */
  #knownProducts = new Map();
  #signedIn = false;
  /** Id pengguna yang masuk: tombol Edit/Hapus hanya untuk produk miliknya. */
  #userId = null;
  #userPromise = Promise.resolve(null);
  /** Filter katalog; "seller" diisi dari ?toko=<id> (tombol Kunjungi Toko). */
  #filter = {
    category: "all",
    search: (new URLSearchParams(window.location.search).get("q") ?? "").trim().slice(0, 60),
    seller: new URLSearchParams(window.location.search).get("toko") ?? "",
  };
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
    this.#userPromise = this.#authService.getUser().catch((error) => {
      this.#toast.show(error.message, "error");
      return null;
    });
    await Promise.all([this.#loadProducts(), this.#loadSavedProducts()]);
    this.#showShopFilter();
  }

  async #loadSavedProducts() {
    try {
      const user = await this.#userPromise;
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
      const [products, user] = await Promise.all([this.#service.fetchProducts(this.#filter), this.#userPromise]);
      if (requestNumber !== this.#requestNumber) return;
      this.#userId = user?.id ?? null;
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
      ...(product.isOwnedBy(this.#userId) ? {
        editUrl: new URL(`../../../Seller/edit-produk.html?id=${product.id}`, import.meta.url).href,
        onDelete: (card, button) => this.#deleteProduct(card.product, button),
      } : {}),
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
    // Panel favorit hanya dipasang bila tombolnya ada (desain baru: wishlist lewat ikon hati di navbar).
    const wishlistButton = document.querySelector('[data-product-panel="wishlist"]');
    if (!wishlistButton) return;
    this.#wishlistPanel = new ProductPanelComponent(wishlistButton, {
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
    searchInput.value = this.#filter.search; // dari ?q= (pencarian di navbar)
    // Datang dari pencarian: hasil langsung di atas, tanpa banner pembuka.
    if (this.#filter.search) document.querySelector("[data-catalog-hero]").hidden = true;
    this.#showSearchTitle();

    searchInput.addEventListener("input", (event) => {
      window.clearTimeout(this.#searchTimer);
      this.#searchTimer = window.setTimeout(() => {
        const search = event.target.value.trim();
        if (search === this.#filter.search) return;
        this.#filter = { ...this.#filter, search };
        this.#showSearchTitle();
        this.#loadProducts(); // GET /rest/v1/products?name=ilike.*<kata>*
      }, SEARCH_DELAY_MILLISECONDS);
    });
  }

  #showSearchTitle() {
    const { search } = this.#filter;
    document.querySelector("[data-catalog-eyebrow]").textContent = search ? "Hasil pencarian" : "Katalog pilihan";
    document.getElementById("produk-title").textContent = search ? `"${search}"` : "Produk Pilihan";
  }

  /** Hapus produk milik sendiri: modal konfirmasi -> DELETE -> hapus foto -> muat ulang tanpa reload halaman. */
  async #deleteProduct(product, button) {
    const confirmed = await ConfirmDialog.open({
      title: "Hapus produk?",
      message: `"${product.name}" dan semua fotonya akan dihapus permanen dari LetCycle.`,
      confirmLabel: "Ya, hapus",
    });
    if (!confirmed) return;
    button.disabled = true;
    try {
      await this.#service.deleteProduct(product);
      this.#toast.show(`"${product.name}" berhasil dihapus.`);
      await this.#loadProducts();
    } catch (error) {
      this.#toast.show(error.message, "error");
      button.disabled = false;
    }
  }

  /** Menampilkan nama toko saat katalog difilter per toko. */
  #showShopFilter() {
    const notice = document.querySelector("[data-shop-filter]");
    if (!notice || !this.#filter.seller) return;
    const shop = [...this.#knownProducts.values()].find((product) => product.sellerId === this.#filter.seller);
    notice.querySelector("[data-shop-filter-text]").textContent = shop ? `Produk dari ${shop.sellerLabel}${shop.shopCity ? ` · ${shop.shopCity}` : ""}` : "Produk dari toko ini";
    notice.hidden = false;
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
    this.#wishlistPanel?.refresh();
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
