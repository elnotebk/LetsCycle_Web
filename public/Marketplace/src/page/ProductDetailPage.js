import { ApiClient } from "../../../Dashboard/src/core/ApiClient.js";
import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";
import { AuthService } from "../../../Dashboard/src/services/AuthService.js";
import { CartService, WishlistService } from "../../../Dashboard/src/services/ShoppingService.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { button, el, icon, linkButton, revealPage, showGuardError } from "../../../shared/utils/dom.js";
import { formatDate, number, rupiah } from "../../../shared/utils/format.js";
import { ProductService } from "../services/ProductService.js";

const PLACEHOLDER = new URL("../../../assets/img/product-placeholder.svg", import.meta.url).href;
const LOGIN_URL = new URL("../../../Dashboard/src/page/login.html", import.meta.url);
const MARKETPLACE_URL = new URL("../../index.html", import.meta.url).href;
const stars = (rating) => "★".repeat(Math.round(rating)) + "☆".repeat(5 - Math.round(rating));

/** Detail produk (publik). Tambah ke keranjang / wishlist butuh login. */
class ProductDetailPage {
    #products = new ProductService();
    #cart = new CartService();
    #wishlist = new WishlistService();
    #api = new ApiClient();
    #user = null;
    #product = null;
    #saved = false;
    #reviews = [];

    async init() {
        const id = Number(new URLSearchParams(window.location.search).get("id"));
        try {
            [this.#product, this.#user] = await Promise.all([
                Number.isInteger(id) && id > 0 ? this.#products.get(id) : null,
                new AuthService().getUser().catch(() => null),
            ]);
        } catch (error) {
            showGuardError(error.message);
            return;
        }
        if (!this.#product || (this.#product.status !== "active" && !this.#product.isOwnedBy(this.#user?.id))) {
            showGuardError("Produk tidak ditemukan atau sedang tidak dijual.");
            return;
        }
        const [saved, reviews] = await Promise.all([
            this.#user ? this.#wishlist.ids().then((ids) => ids.includes(this.#product.id)).catch(() => false) : false,
            this.#api.get("reviews", {
                query: { select: "rating,comment,created_at,profiles!reviews_buyer_id_fkey(full_name)", product_id: `eq.${this.#product.id}`, order: "created_at.desc", limit: 20 },
            }).catch(() => []),
        ]);
        this.#saved = saved;
        this.#reviews = reviews;

        document.title = `${this.#product.name} | LetCycle`;
        document.querySelector("[data-page-header]").replaceChildren(this.#breadcrumb());
        document.querySelector("[data-page-body]").append(this.#layout(), this.#reviewsCard());
        revealPage();
    }

    #breadcrumb() {
        const nav = el("nav", "flex flex-wrap items-center gap-1.5 text-[14px] text-[#5B6661]", "", { "aria-label": "Breadcrumb" });
        nav.append(
            el("a", "font-semibold text-[#2F6A38] hover:underline", "Marketplace", { href: MARKETPLACE_URL }),
            el("span", "", "/", { "aria-hidden": "true" }),
            el("span", "", this.#product.categoryLabel),
            el("span", "", "/", { "aria-hidden": "true" }),
            el("span", "font-semibold text-ink", this.#product.name, { "aria-current": "page" }),
        );
        return nav;
    }

    #layout() {
        const product = this.#product;
        const wrapper = el("section", "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-8 md-down:grid-cols-1", "", { "aria-labelledby": "product-title" });

        // Galeri: foto utama + thumbnail
        const gallery = el("div", "grid content-start gap-3");
        const photos = product.images.length ? product.images : [{ url: product.imageUrl }];
        const main = el("img", "aspect-square w-full rounded-[24px] bg-[#E8F0E2] object-cover", "", { src: photos[0]?.url ?? PLACEHOLDER, alt: product.name });
        main.addEventListener("error", () => { main.src = PLACEHOLDER; });
        gallery.append(main);
        if (photos.length > 1) {
            const thumbs = el("div", "flex flex-wrap gap-3");
            photos.forEach((photo, index) => {
                const thumb = el("button", "h-[76px] w-[76px] cursor-pointer overflow-hidden rounded-[16px] border-2 border-transparent hover:border-[#C9D8C2] aria-pressed:border-primary", "", { type: "button", "aria-label": `Foto ${index + 1}`, "aria-pressed": String(index === 0) });
                thumb.append(el("img", "h-full w-full object-cover", "", { src: photo.url ?? PLACEHOLDER, alt: "" }));
                thumb.addEventListener("click", () => {
                    main.src = photo.url ?? PLACEHOLDER;
                    thumbs.querySelectorAll("button").forEach((other) => other.setAttribute("aria-pressed", String(other === thumb)));
                });
                thumbs.append(thumb);
            });
            gallery.append(thumbs);
        }

        // Info
        const info = el("div", "grid content-start gap-4");
        const average = this.#reviews.length ? this.#reviews.reduce((sum, row) => sum + row.rating, 0) / this.#reviews.length : 0;
        const rating = el("p", "flex flex-wrap items-center gap-2 text-[14px] text-[#5B6661]");
        rating.append(
            el("span", "text-[#B7791F]", stars(average), { "aria-hidden": "true" }),
            document.createTextNode(this.#reviews.length ? `${average.toFixed(1)} · ${this.#reviews.length} ulasan` : "Belum ada ulasan"),
        );
        info.append(
            el("span", "lc-chip w-fit bg-[#E8F0E2] text-[#2F6A38]", product.categoryLabel),
            el("h1", "font-serif text-[clamp(36px,4.4vw,56px)] font-normal leading-[1.02] text-teal", product.name, { id: "product-title" }),
            rating,
            el("p", "font-serif text-[clamp(36px,4vw,48px)] leading-none text-primary", rupiah(product.price)),
        );
        const facts = el("dl", "grid grid-cols-2 gap-3");
        const fact = (label, value) => {
            const box = el("div", "lc-card grid gap-0.5 px-4 py-3");
            box.append(el("dt", "text-[12px] text-[#5B6661]", label), el("dd", "text-[17px] font-bold text-ink", value));
            facts.append(box);
        };
        fact("Stok", product.stock > 0 ? number(product.stock) : "Habis");
        fact("Berat", product.weightGram ? `${number(product.weightGram)} g` : "-");
        info.append(facts);
        if (product.sku) info.append(el("p", "text-[12px] text-[#5B6661]", `SKU ${product.sku} · Ditambahkan ${formatDate(product.createdAt)}`));
        info.append(this.#buyControls(), this.#shopCard());

        const description = el("div", "grid gap-2");
        description.append(el("h2", "text-[16px] font-bold text-ink", "Deskripsi"), el("p", "whitespace-pre-line text-[15px] leading-[1.7] text-ink", product.description));
        info.append(description);
        wrapper.append(gallery, info);
        return wrapper;
    }

    #shopCard() {
        const product = this.#product;
        const card = el("div", "lc-card flex flex-wrap items-center gap-3 p-4");
        const badge = el("span", "grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-teal text-white");
        badge.append(icon("shop", "h-5 w-5"));
        const text = el("div", "grid min-w-0 flex-1");
        text.append(el("strong", "truncate text-[15px] text-ink", product.sellerLabel), el("span", "text-[13px] text-[#5B6661]", product.shopCity || "Toko LetCycle"));
        card.append(badge, text, linkButton("Kunjungi toko", new URL(`../../index.html?toko=${encodeURIComponent(product.sellerId)}`, import.meta.url).href, "secondary", { size: "sm" }));
        return card;
    }

    #buyControls() {
        const product = this.#product;
        const group = el("div", "grid gap-4");
        if (product.isOwnedBy(this.#user?.id)) {
            const row = el("div", "flex flex-wrap items-center gap-3");
            row.append(linkButton("Edit Produk", new URL(`../../../Seller/edit-produk.html?id=${product.id}`, import.meta.url).href, "primary", { icon: "pen" }),
                el("p", "text-[13px] text-[#5B6661]", "Ini produk tokomu."));
            group.append(row);
            return group;
        }
        const max = Math.max(1, Math.min(99, product.stock));
        let qty = 1;
        const stepperRow = el("div", "flex items-center gap-3");
        stepperRow.append(el("span", "text-[14px] font-bold text-ink", "Jumlah", { id: "qty-label" }));
        const stepper = el("div", "flex items-center rounded-full border border-[#E1E8DC] bg-white", "", { role: "group", "aria-labelledby": "qty-label" });
        const minus = el("button", "grid h-11 w-11 cursor-pointer place-items-center rounded-full text-[18px] text-teal hover:bg-[#F5F7F2] disabled:opacity-40", "−", { type: "button", "aria-label": "Kurangi jumlah" });
        const value = el("span", "min-w-8 text-center text-[15px] font-bold", "1", { "aria-live": "polite" });
        const plus = el("button", "grid h-11 w-11 cursor-pointer place-items-center rounded-full text-[18px] text-teal hover:bg-[#F5F7F2] disabled:opacity-40", "+", { type: "button", "aria-label": "Tambah jumlah" });
        const sync = () => {
            value.textContent = String(qty);
            minus.disabled = qty <= 1;
            plus.disabled = qty >= max;
        };
        minus.addEventListener("click", () => { qty = Math.max(1, qty - 1); sync(); });
        plus.addEventListener("click", () => { qty = Math.min(max, qty + 1); sync(); });
        sync();
        stepper.append(minus, value, plus);
        stepperRow.append(stepper);

        const actions = el("div", "flex flex-wrap gap-3");
        const add = button("Tambah ke Keranjang", "primary", { icon: "cart", disabled: product.stock < 1 });
        add.classList.add("min-h-[50px]", "px-6");
        add.addEventListener("click", () => this.#addToCart(add, qty));
        const wish = button(this.#saved ? "Tersimpan" : "Wishlist", "secondary", { icon: "heart", "aria-pressed": String(this.#saved) });
        wish.classList.add("min-h-[50px]", "px-6");
        wish.addEventListener("click", () => this.#toggleWishlist(wish));
        actions.append(add, wish);
        group.append(stepperRow, actions);
        if (product.stock < 1) group.append(el("p", "text-[13px] font-semibold text-[#C0392B]", "Stok habis."));
        return group;
    }

    #requireLogin() {
        if (this.#user) return true;
        LOGIN_URL.searchParams.set("reason", "auth");
        LOGIN_URL.searchParams.set("next", `${window.location.pathname}${window.location.search}`);
        window.location.assign(LOGIN_URL.href);
        return false;
    }

    async #addToCart(control, qty) {
        if (!this.#requireLogin()) return;
        const value = Math.min(Math.max(1, Math.trunc(qty) || 1), this.#product.stock, 99);
        control.disabled = true;
        try {
            await this.#cart.add(this.#product.id, value);
            toast.show(`${value} × "${this.#product.name}" masuk ke keranjang.`);
            window.dispatchEvent(new CustomEvent("letcycle:cart-updated"));
        } catch (error) {
            if (await new AuthGuard().handleApiError(error)) return;
            toast.show(error.message, "error");
        } finally {
            control.disabled = false;
        }
    }

    async #toggleWishlist(control) {
        if (!this.#requireLogin()) return;
        control.disabled = true;
        try {
            this.#saved = await this.#wishlist.toggle(this.#product.id, this.#saved);
            control.lastChild.textContent = this.#saved ? "Tersimpan" : "Wishlist";
            control.setAttribute("aria-pressed", String(this.#saved));
            toast.show(this.#saved ? "Disimpan ke wishlist." : "Dihapus dari wishlist.");
            window.dispatchEvent(new CustomEvent("letcycle:cart-updated"));
        } catch (error) {
            toast.show(error.message, "error");
        } finally {
            control.disabled = false;
        }
    }

    #reviewsCard() {
        const section = el("section", "lc-card lc-card-body grid gap-4", "", { "aria-labelledby": "reviews-title" });
        section.append(el("h2", "lc-section-title", "Ulasan pembeli", { id: "reviews-title" }));
        if (!this.#reviews.length) {
            section.append(el("p", "text-[14px] text-[#5B6661]", "Belum ada ulasan untuk produk ini."));
            return section;
        }
        for (const row of this.#reviews) {
            const item = el("div", "grid gap-1.5 border-t border-[#E1E8DC] pt-4");
            const head = el("div", "flex flex-wrap items-center justify-between gap-2");
            head.append(el("strong", "text-[14px] text-ink", row.profiles?.full_name ?? "Pembeli"), el("span", "text-[12px] text-[#5B6661]", formatDate(row.created_at)));
            item.append(head, el("span", "text-[#B7791F]", stars(row.rating), { "aria-label": `${row.rating} dari 5 bintang` }));
            if (row.comment) item.append(el("p", "text-[14px] leading-[1.6] text-ink", row.comment));
            section.append(item);
        }
        return section;
    }
}

new ProductDetailPage().init();
