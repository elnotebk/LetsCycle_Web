import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";
import { CartService } from "../../../Dashboard/src/services/ShoppingService.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon, linkButton, revealPage, showGuardError } from "../../../shared/utils/dom.js";
import { rupiah } from "../../../shared/utils/format.js";

const PLACEHOLDER = new URL("../../../assets/img/product-placeholder.svg", import.meta.url).href;
const SHIPPING_PER_SHOP = 9000; // sama dengan fungsi checkout() di database (ongkir flat simulasi)

/** Keranjang (tabel cart_items), dikelompokkan per toko. */
class CartPage {
    #guard = new AuthGuard();
    #cart = new CartService();
    #layout = el("div", "grid grid-cols-[minmax(0,1fr)_320px] items-start gap-6 lg-down:grid-cols-1");

    async init() {
        try {
            if (!(await this.#guard.requireAuth())) return;
        } catch (error) {
            showGuardError(error.message);
            return;
        }
        document.querySelector("[data-page-body]").append(this.#layout);
        revealPage();
        await this.#load();
    }

    async #load() {
        this.#layout.replaceChildren(PageKit.loading(2));
        try {
            this.#render(await this.#cart.list());
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            this.#layout.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #render(items) {
        if (!items.length) {
            const empty = PageKit.empty("Keranjang masih kosong.", "Temukan produk daur ulang yang kamu suka di Marketplace.",
                linkButton("Belanja Sekarang", new URL("../../index.html", import.meta.url).href, "primary"));
            empty.classList.add("col-span-full");
            this.#layout.replaceChildren(empty);
            return;
        }
        const groups = new Map();
        for (const item of items) {
            if (!groups.has(item.sellerId)) groups.set(item.sellerId, { shop: item.shopName, city: item.shopCity, items: [] });
            groups.get(item.sellerId).items.push(item);
        }

        const list = el("div", "grid gap-4");
        const unavailable = items.some((item) => !item.available || item.qty > item.stock);
        for (const group of groups.values()) {
            const card = el("section", "lc-card overflow-hidden");
            const head = el("div", "flex items-center gap-2 border-b border-[#E1E8DC] px-5 py-3.5 text-[14px] font-bold text-ink");
            head.append(icon("shop", "h-4 w-4 text-[#2F6A38]"), document.createTextNode(group.shop), el("span", "font-normal text-[#5B6661]", group.city ? `· ${group.city}` : ""));
            card.append(head, ...group.items.map((item) => this.#row(item)));
            list.append(card);
        }

        if (unavailable) {
            const banner = el("p", "flex items-center gap-2.5 rounded-[14px] border border-[#F0D9A8] bg-[#FFF8E6] px-4 py-3 text-[13px] font-semibold text-[#7A5A00]", "", { role: "alert" });
            banner.append(icon("alert", "h-4 w-4"), document.createTextNode("Hapus atau kurangi produk yang tidak tersedia sebelum checkout."));
            list.append(banner);
        }
        const available = items.filter((item) => item.available && item.qty <= item.stock);
        const subtotal = available.reduce((sum, item) => sum + item.price * item.qty, 0);
        const shops = new Set(available.map((item) => item.sellerId)).size;
        const summary = el("aside", "lc-card lc-card-body sticky top-[92px] grid gap-3 lg-down:static", "", { "aria-label": "Ringkasan belanja" });
        summary.append(el("h2", "lc-section-title", "Ringkasan belanja"));
        const line = (label, value, strong = false) => {
            const row = el("p", `flex items-end justify-between gap-3 text-[14px] ${strong ? "border-t border-[#E1E8DC] pt-4 font-bold text-ink" : "text-[#5B6661]"}`);
            row.append(el("span", "", label), el("span", strong ? "font-serif text-[34px] font-normal leading-none text-teal" : "", value));
            summary.append(row);
        };
        line(`Subtotal (${available.reduce((sum, item) => sum + item.qty, 0)} barang)`, rupiah(subtotal));
        line(`Ongkir (${shops} toko × ${rupiah(SHIPPING_PER_SHOP)})`, rupiah(shops * SHIPPING_PER_SHOP));
        line("Total", rupiah(subtotal + shops * SHIPPING_PER_SHOP), true);
        const checkout = linkButton("Lanjut ke Checkout", new URL("../../checkout.html", import.meta.url).href, "primary");
        if (available.length !== items.length) {
            checkout.classList.add("pointer-events-none", "opacity-60");
            checkout.setAttribute("aria-disabled", "true");
        }
        summary.append(checkout);
        this.#layout.replaceChildren(list, summary);
    }

    #row(item) {
        const off = !item.available || item.qty > item.stock;
        const row = el("div", `flex flex-wrap items-center gap-4 border-b border-[#E1E8DC] px-5 py-4 last:border-b-0 ${off ? "bg-[#FAFBF8]" : ""}`);
        const image = el("img", `h-20 w-20 shrink-0 rounded-[16px] bg-[#E8F0E2] object-cover ${off ? "opacity-50" : ""}`, "", { src: item.imageUrl ?? PLACEHOLDER, alt: "" });
        image.addEventListener("error", () => { image.src = PLACEHOLDER; }, { once: true });
        const text = el("div", "min-w-[160px] flex-1");
        text.append(
            el("a", "text-[15px] font-bold text-ink hover:text-primary [overflow-wrap:anywhere]", item.name, { href: new URL(`../../produk.html?id=${item.id}`, import.meta.url).href }),
            el("p", `font-serif text-[24px] leading-none ${off ? "text-[#5B6661]" : "text-teal"}`, rupiah(item.price)),
        );
        if (!item.available) text.append(el("span", "lc-chip mt-1 w-fit bg-[#FBE3E1] text-[#C0392B]", "Produk tidak tersedia"));
        else if (item.qty > item.stock) text.append(el("span", "lc-chip mt-1 w-fit bg-[#FBE3E1] text-[#C0392B]", `Stok tersisa ${item.stock}`));

        const stepper = el("div", "flex items-center rounded-full border border-[#E1E8DC] bg-white", "", { role: "group", "aria-label": `Jumlah ${item.name}` });
        const minus = el("button", "grid h-11 w-11 cursor-pointer place-items-center rounded-full text-[18px] text-teal hover:bg-[#F5F7F2] disabled:opacity-40", "−", { type: "button", "aria-label": "Kurangi" });
        const value = el("span", "min-w-10 text-center text-[14px] font-bold", String(item.qty), { "aria-live": "polite" });
        const plus = el("button", "grid h-11 w-11 cursor-pointer place-items-center rounded-full text-[18px] text-teal hover:bg-[#F5F7F2] disabled:opacity-40", "+", { type: "button", "aria-label": "Tambah" });
        minus.disabled = item.qty <= 1;
        plus.disabled = item.qty >= Math.min(99, item.stock);
        minus.addEventListener("click", () => this.#setQty(item, item.qty - 1));
        plus.addEventListener("click", () => this.#setQty(item, item.qty + 1));
        stepper.append(minus, value, plus);

        const remove = el("button", "grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border border-[#EBC4BF] bg-white text-[#C0392B] hover:bg-[#FDF1EF]", "", { type: "button", "aria-label": `Hapus ${item.name}` });
        remove.append(icon("trash", "h-4 w-4"));
        remove.addEventListener("click", async () => {
            try {
                await this.#cart.remove(item.id);
                toast.show("Produk dihapus dari keranjang.");
                window.dispatchEvent(new CustomEvent("letcycle:cart-updated"));
                await this.#load();
            } catch (error) {
                toast.show(error.message, "error");
            }
        });
        row.append(image, text, stepper, el("strong", "w-28 text-right text-[14px] text-ink", rupiah(item.price * item.qty)), remove);
        return row;
    }

    async #setQty(item, qty) {
        try {
            await this.#cart.setQty(item.id, qty);
            window.dispatchEvent(new CustomEvent("letcycle:cart-updated"));
            await this.#load();
        } catch (error) {
            toast.show(error.message, "error");
        }
    }
}

new CartPage().init();
