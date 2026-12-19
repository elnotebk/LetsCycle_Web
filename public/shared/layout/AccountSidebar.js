import { STORAGE_BUCKETS } from "../../Dashboard/src/config/supabase.js";
import { StorageService } from "../../Dashboard/src/services/StorageService.js";
import { el, icon } from "../utils/dom.js";

const page = (path) => new URL(path, import.meta.url).href;

/** Menu per mode (desain "Akun Pembeli dan Penjual"). */
export const MENUS = {
    buyer: [
        { key: "account", label: "Akun Saya", href: page("../../Account/akun.html"), icon: "user" },
        { key: "orders", label: "Pesanan Saya", href: page("../../Account/pesanan.html"), icon: "clipboard" },
        { key: "wishlist", label: "Wishlist", href: page("../../Account/wishlist.html"), icon: "heart" },
        { key: "addresses", label: "Alamat Saya", href: page("../../Account/alamat.html"), icon: "pin" },
        { key: "notifications", label: "Notifikasi", href: page("../../Account/notifikasi.html"), icon: "bell" },
    ],
    seller: [
        { key: "summary", label: "Ringkasan", href: page("../../Seller/ringkasan.html"), icon: "grid" },
        { key: "incoming", label: "Pesanan Masuk", href: page("../../Seller/pesanan-masuk.html"), icon: "clipboard" },
        { key: "products", label: "Produk Saya", href: page("../../Seller/produk.html"), icon: "box" },
        { key: "add-product", label: "Tambah Produk", href: page("../../Seller/tambah-produk.html"), icon: "plus" },
        { key: "balance", label: "Saldo dan Penarikan", href: page("../../Seller/saldo.html"), icon: "wallet" },
        { key: "reviews", label: "Ulasan Pembeli", href: page("../../Seller/ulasan.html"), icon: "star" },
        { key: "settings", label: "Pengaturan Toko", href: page("../../Seller/pengaturan.html"), icon: "settings" },
    ],
};
const OPEN_SHOP_URL = page("../../Seller/buka-toko.html");

/**
 * Sidebar halaman akun (250px): kartu profil/toko, sakelar Pembeli | Penjual, menu, dan promo Buka Toko.
 * Di layar sempit sidebar turun ke atas konten (kelas lc-shell / lc-sidebar).
 */
export class AccountSidebar {
    #root;
    #storage;

    constructor(root = document.querySelector("[data-account-sidebar]"), storage = new StorageService()) {
        this.#root = root;
        this.#storage = storage;
    }

    /** @param {"buyer"|"seller"} mode  @param {string} active  @param {Record<string, number>} badges */
    async render(user, { mode, active, badges = {} }) {
        if (!this.#root) return;
        const avatarUrl = await this.#storage.getPublicUrl(STORAGE_BUCKETS.avatars, user.avatarPath).catch(() => null);

        const card = el("div", "lc-card grid gap-4 p-5");
        card.append(this.#identity(user, mode, avatarUrl), this.#modeSwitch(user, mode), this.#menu(mode, active, badges));
        this.#root.replaceChildren(card);
        if (mode === "buyer" && !user.shopActive) this.#root.append(this.#openShopPromo());
    }

    #identity(user, mode, avatarUrl) {
        const wrapper = el("div", "flex items-center gap-3");
        const text = el("div", "min-w-0");
        if (mode === "seller") {
            const badge = el("span", "grid h-12 w-12 shrink-0 place-items-center rounded-[12px] bg-teal text-white");
            badge.append(icon("shop", "h-6 w-6"));
            const status = el("span", "inline-flex items-center gap-1 text-[12px] font-semibold text-[#2F6A38]");
            status.append(icon("check", "h-3.5 w-3.5"), document.createTextNode("Toko aktif"));
            text.append(el("strong", "block truncate text-[15px] text-ink", user.shopName ?? "Toko Saya"), status);
            wrapper.append(badge, text);
            return wrapper;
        }
        let avatar;
        if (avatarUrl) {
            avatar = el("img", "h-12 w-12 shrink-0 rounded-full object-cover", "", { src: avatarUrl, alt: "" });
        } else {
            avatar = el("span", "grid h-12 w-12 shrink-0 place-items-center rounded-full bg-soft text-[15px] font-extrabold text-teal", user.initials, { "aria-hidden": "true" });
        }
        const edit = el("a", "inline-flex items-center gap-1 text-[12px] font-semibold text-[#5B6661] hover:text-primary", "", { href: MENUS.buyer[0].href });
        edit.append(icon("pen", "h-3.5 w-3.5"), document.createTextNode("Ubah Profil"));
        text.append(el("strong", "block truncate text-[15px] text-ink", user.displayName), edit);
        wrapper.append(avatar, text);
        return wrapper;
    }

    #modeSwitch(user, mode) {
        const group = el("div", "grid grid-cols-2 overflow-hidden rounded-[10px] border border-[#E1E8DC]", "", { role: "group", "aria-label": "Mode akun" });
        const items = [
            ["buyer", "Pembeli", MENUS.buyer[0].href, "cart"],
            ["seller", "Penjual", user.shopActive ? MENUS.seller[0].href : OPEN_SHOP_URL, "shop"],
        ];
        for (const [key, label, href, iconName] of items) {
            const active = key === mode;
            const link = el("a", `inline-flex min-h-[44px] items-center justify-center gap-1.5 text-[13px] font-bold ${active ? "bg-primary text-white" : "bg-white text-ink hover:bg-soft"}`, "", { href, "aria-current": active ? "page" : null });
            link.append(icon(iconName, "h-4 w-4"), document.createTextNode(label));
            group.append(link);
        }
        return group;
    }

    #menu(mode, active, badges) {
        const nav = el("nav", "grid gap-1 tablet:-mx-1 tablet:flex tablet:overflow-x-auto tablet:px-1 tablet:pb-1", "", { "aria-label": mode === "seller" ? "Menu toko" : "Menu akun" });
        for (const item of MENUS[mode]) {
            const isActive = item.key === active;
            const link = el("a", `flex min-h-[44px] items-center gap-3 rounded-[8px] border-l-[3px] px-3 text-[14px] font-semibold tablet:shrink-0 tablet:whitespace-nowrap tablet:rounded-[999px] tablet:border tablet:border-[#E1E8DC] ${isActive ? "border-primary bg-soft text-[#2F6A38]" : "border-transparent text-ink hover:bg-paper"}`, "", { href: item.href, "aria-current": isActive ? "page" : null });
            link.append(icon(item.icon), el("span", "flex-1", item.label));
            if (badges[item.key]) link.append(el("span", "grid h-6 min-w-6 place-items-center rounded-[999px] bg-[#C0392B] px-1.5 text-[12px] font-bold text-white", String(badges[item.key]), { "aria-label": `${badges[item.key]} baru` }));
            nav.append(link);
        }
        return nav;
    }

    #openShopPromo() {
        const box = el("div", "grid gap-2.5 rounded-[12px] bg-teal p-5 text-white");
        box.append(
            el("strong", "text-[15px]", "Punya produk daur ulang?"),
            el("p", "text-[13px] leading-[1.5] text-white/85", "Buka Toko Saya dengan akun yang sama. Tanpa daftar ulang."),
            el("a", "inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-lime px-4 text-[14px] font-extrabold text-teal hover:opacity-90", "Buka Toko Saya", { href: OPEN_SHOP_URL }),
        );
        return box;
    }
}
