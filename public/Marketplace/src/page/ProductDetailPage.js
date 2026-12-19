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

/** Detail produk (publik). Tambah ke keranjang / wishlist butuh login. */
class ProductDetailPage {
    #products = new ProductService();
    #cart = new CartService();
    #wishlist = new WishlistService();
    #api = new ApiClient();
    #user = null;
    #product = null;
    #saved = false;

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
        if (this.#user) this.#saved = (await this.#wishlist.ids().catch(() => [])).includes(this.#product.id);

        document.title = `${this.#product.name} | LetCycle`;
        document.querySelector("[data-page-header]").remove();
        document.querySelector("[data-page-body]").append(this.#layout(), await this.#reviews());
        revealPage();
    }

    #layout() {
        const product = this.#product;
        const wrapper = el("section", "lc-card grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-8 p-6 md-down:grid-cols-1 mobile:p-4");

        // Galeri
        const gallery = el("div", "grid content-start gap-3");
        const photos = product.images.length ? product.images : [{ url: product.imageUrl }];
        const main = el("img", "aspect-square w-full rounded-[12px] bg-soft object-cover", "", { src: photos[0]?.url ?? PLACEHOLDER, alt: product.name });
        main.addEventListener("error", () => { main.src = PLACEHOLDER; });
        gallery.append(main);
        if (photos.length > 1) {
            const thumbs = el("div", "grid grid-cols-5 gap-2");
            photos.forEach((photo, index) => {
                const thumb = el("button", "overflow-hidden rounded-[10px] border-2 border-transparent hover:border-primary aria-pressed:border-primary", "", { type: "button", "aria-label": `Foto ${index + 1}`, "aria-pressed": String(index === 0) });
                thumb.append(el("img", "aspect-square w-full object-cover", "", { src: photo.url ?? PLACEHOLDER, alt: "" }));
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
        info.append(
            el("span", "w-fit rounded-[999px] bg-soft px-3 py-1 text-[12px] font-bold text-teal", product.categoryLabel),
            el("h1", "text-[26px] font-extrabold leading-tight tracking-[-0.5px] text-ink mobile:text-[22px]", product.name),
            el("p", "text-[28px] font-extrabold text-[#2F6A38]", rupiah(product.price)),
        );
        const facts = el("dl", "grid grid-cols-[120px_1fr] gap-x-3 gap-y-2 text-[14px]");
        const fact = (label, value) => facts.append(el("dt", "text-[#5B6661]", label), el("dd", "font-semibold text-ink", value));
        fact("Stok", product.stock > 0 ? `${number(product.stock)} tersedia` : "Habis");
        if (product.weightGram) fact("Berat", `${number(product.weightGram)} gram`);
        if (product.sku) fact("SKU", product.sku);
        fact("Ditambahkan", formatDate(product.createdAt));
        info.append(facts);

        const shop = el("a", "flex items-center gap-3 rounded-[12px] border border-[#E1E8DC] p-3.5 hover:bg-paper", "", {
            href: new URL(`../../index.html?toko=${encodeURIComponent(product.sellerId)}`, import.meta.url).href,
        });
        const shopIcon = el("span", "grid h-11 w-11 place-items-center rounded-[10px] bg-teal text-white");
        shopIcon.append(icon("shop", "h-5 w-5"));
        const shopText = el("div", "grid");
        shopText.append(el("strong", "text-[14px] text-ink", product.sellerLabel), el("span", "text-[12px] text-[#5B6661]", product.shopCity ? `${product.shopCity} · Kunjungi toko` : "Kunjungi toko"));
        shop.append(shopIcon, shopText);
        info.append(shop);

        info.append(el("p", "whitespace-pre-line text-[14px] leading-[1.7] text-ink", product.description));
        info.append(this.#buyControls());
        wrapper.append(gallery, info);
        return wrapper;
    }

    #buyControls() {
        const product = this.#product;
        const group = el("div", "flex flex-wrap items-end gap-3 border-t border-[#E1E8DC] pt-4");
        if (product.isOwnedBy(this.#user?.id)) {
            group.append(linkButton("Edit Produk", new URL(`../../../Seller/edit-produk.html?id=${product.id}`, import.meta.url).href, "primary", { icon: "pen" }),
                el("p", "text-[13px] text-[#5B6661]", "Ini produk tokomu."));
            return group;
        }
        const field = el("label", "grid gap-1.5 text-[13px] font-bold text-ink");
        field.append(document.createTextNode("Jumlah"));
        const qty = el("input", "lc-input w-24 text-center", "", { type: "number", min: 1, max: Math.max(1, Math.min(99, product.stock)), value: 1, inputmode: "numeric" });
        field.append(qty);
        const add = button("Tambah ke Keranjang", "primary", { icon: "cart", disabled: product.stock < 1 });
        add.addEventListener("click", () => this.#addToCart(add, Number(qty.value)));
        const wish = button(this.#saved ? "Tersimpan" : "Wishlist", "secondary", { icon: "heart", "aria-pressed": String(this.#saved) });
        wish.addEventListener("click", () => this.#toggleWishlist(wish));
        group.append(field, add, wish);
        if (product.stock < 1) group.append(el("p", "w-full text-[13px] font-semibold text-[#8F342F]", "Stok habis."));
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
        } catch (error) {
            toast.show(error.message, "error");
        } finally {
            control.disabled = false;
        }
    }

    async #reviews() {
        const section = el("section", "lc-card lc-card-body grid gap-4", "", { "aria-labelledby": "reviews-title" });
        section.append(el("h2", "lc-section-title", "Ulasan pembeli", { id: "reviews-title" }));
        let rows = [];
        try {
            rows = await this.#api.get("reviews", {
                query: { select: "rating,comment,created_at,profiles!reviews_buyer_id_fkey(full_name)", product_id: `eq.${this.#product.id}`, order: "created_at.desc", limit: 20 },
            });
        } catch {
            rows = [];
        }
        if (!rows.length) {
            section.append(el("p", "text-[14px] text-[#5B6661]", "Belum ada ulasan untuk produk ini."));
            return section;
        }
        const average = rows.reduce((sum, row) => sum + row.rating, 0) / rows.length;
        section.append(el("p", "text-[14px] text-ink", `Rata-rata ${average.toFixed(1)} dari 5 (${rows.length} ulasan)`));
        for (const row of rows) {
            const item = el("div", "grid gap-1 border-t border-[#E1E8DC] pt-3");
            const head = el("p", "flex flex-wrap items-center gap-2 text-[13px] font-bold text-ink");
            head.append(document.createTextNode(row.profiles?.full_name ?? "Pembeli"), el("span", "text-[#B7791F]", "★".repeat(row.rating) + "☆".repeat(5 - row.rating), { "aria-label": `${row.rating} dari 5 bintang` }), el("span", "font-normal text-[#7C8782]", formatDate(row.created_at)));
            item.append(head);
            if (row.comment) item.append(el("p", "text-[14px] leading-[1.6] text-ink", row.comment));
            section.append(item);
        }
        return section;
    }
}

new ProductDetailPage().init();
