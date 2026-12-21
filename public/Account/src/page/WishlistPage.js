import { CartService, WishlistService } from "../../../Dashboard/src/services/ShoppingService.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, linkButton } from "../../../shared/utils/dom.js";
import { rupiah } from "../../../shared/utils/format.js";

const PLACEHOLDER = new URL("../../../assets/img/product-placeholder.svg", import.meta.url).href;
const DETAIL_URL = (id) => new URL(`../../../Marketplace/produk.html?id=${id}`, import.meta.url).href;

/** Wishlist (tabel wishlists). */
class WishlistPage {
    #kit = new PageKit();
    #wishlist = new WishlistService();
    #cart = new CartService();
    #grid = el("div", "grid grid-cols-3 gap-5 lg-down:grid-cols-2 sm-down:grid-cols-1");

    async init() {
        if (!(await this.#kit.start({ access: "auth", section: "account", active: "wishlist" }))) return;
        this.#kit.body.append(this.#grid);
        await this.#load();
    }

    async #load() {
        this.#grid.replaceChildren(PageKit.loading(2));
        try {
            const items = await this.#wishlist.list();
            if (!items.length) {
                this.#grid.replaceChildren(PageKit.empty("Wishlist masih kosong.", "Tekan ikon hati di Marketplace untuk menyimpan produk.",
                    linkButton("Jelajahi Marketplace", new URL("../../../Marketplace/index.html", import.meta.url).href, "primary")));
                this.#grid.firstChild.classList.add("col-span-full");
                return;
            }
            this.#grid.replaceChildren(...items.map((item) => this.#card(item)));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#grid.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #card(item) {
        const card = el("article", `lc-card flex flex-col overflow-hidden ${item.available ? "" : "bg-[#FAFBF8]"}`);
        const link = el("a", "block", "", { href: DETAIL_URL(item.id) });
        const image = el("img", `aspect-[4/3] w-full bg-[#E8F0E2] object-cover ${item.available ? "" : "opacity-50 grayscale"}`, "", { src: item.imageUrl ?? PLACEHOLDER, alt: item.name, loading: "lazy" });
        image.addEventListener("error", () => { image.src = PLACEHOLDER; }, { once: true });
        link.append(image);
        const body = el("div", "flex flex-1 flex-col gap-1.5 p-4");
        body.append(
            el("a", `text-[15px] font-bold leading-[1.35] hover:text-teal ${item.available ? "text-ink" : "text-[#5B6661]"}`, item.name, { href: DETAIL_URL(item.id) }),
            el("p", `font-serif text-[28px] leading-none ${item.available ? "text-teal" : "text-[#5B6661]"}`, rupiah(item.price)),
            el("p", "text-[12px] text-[#5B6661]", [item.shopName, item.shopCity].filter(Boolean).join(" · ")),
        );
        if (!item.available) body.append(el("span", "lc-chip w-fit bg-[#FBE3E1] text-[#C0392B]", "Sedang tidak tersedia"));
        const actions = el("div", "mt-auto flex gap-2 pt-3");
        const add = button("+ Keranjang", "primary", { size: "sm", disabled: !item.available });
        add.hidden = !item.available;
        add.addEventListener("click", async () => {
            add.disabled = true;
            try {
                await this.#cart.add(item.id);
                toast.show(`"${item.name}" masuk ke keranjang.`);
            } catch (error) {
                await this.#kit.fail(error);
            } finally {
                add.disabled = !item.available;
            }
        });
        const remove = button("Hapus", "danger", { size: "sm", "aria-label": `Hapus ${item.name} dari wishlist` });
        remove.addEventListener("click", async () => {
            remove.disabled = true;
            try {
                await this.#wishlist.toggle(item.id, true);
                toast.show("Dihapus dari wishlist.");
                await this.#load();
            } catch (error) {
                await this.#kit.fail(error);
                remove.disabled = false;
            }
        });
        actions.append(add, remove);
        body.append(actions);
        card.append(link, body);
        return card;
    }
}

new WishlistPage().init();
