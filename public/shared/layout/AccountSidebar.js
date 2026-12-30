import { STORAGE_BUCKETS } from "../../Dashboard/src/config/supabase.js";
import { CourierService } from "../../Dashboard/src/services/CourierService.js";
import { StorageService } from "../../Dashboard/src/services/StorageService.js";
import { el, icon } from "../utils/dom.js";

const page = (path) => new URL(path, import.meta.url).href;

/** Menu akun (setiap pengguna) dan menu toko (hanya bila toko sudah didaftarkan). */
export const MENUS = {
    account: [
        { key: "account", label: "Akun Saya", href: page("../../Account/akun.html"), icon: "user" },
        { key: "orders", label: "Pesanan Saya", href: page("../../Account/pesanan.html"), icon: "clipboard" },
        { key: "deposits", label: "Setoran Saya", href: page("../../Account/setoran.html"), icon: "leaf" },
        { key: "wishlist", label: "Wishlist", href: page("../../Account/wishlist.html"), icon: "heart" },
        { key: "addresses", label: "Alamat Saya", href: page("../../Account/alamat.html"), icon: "pin" },
        { key: "notifications", label: "Notifikasi", href: page("../../Account/notifikasi.html"), icon: "bell" },
    ],
    shop: [
        { key: "summary", label: "Ringkasan", href: page("../../Seller/ringkasan.html"), icon: "grid" },
        { key: "incoming", label: "Pesanan Masuk", href: page("../../Seller/pesanan-masuk.html"), icon: "clipboard" },
        { key: "products", label: "Produk Saya", href: page("../../Seller/produk.html"), icon: "box" },
        { key: "add-product", label: "Tambah Produk", href: page("../../Seller/tambah-produk.html"), icon: "plus" },
        { key: "balance", label: "Saldo dan Penarikan", href: page("../../Seller/saldo.html"), icon: "wallet" },
        { key: "reviews", label: "Ulasan Pembeli", href: page("../../Seller/ulasan.html"), icon: "star" },
        { key: "settings", label: "Pengaturan Toko", href: page("../../Seller/pengaturan.html"), icon: "settings" },
    ],
};
/** Hanya untuk kurir aktif selama pembayaran masih mode uji (lihat CourierService.access). */
const COURIER_ITEM = { key: "courier", label: "Mode Kurir (Uji)", href: page("../../Kurir/index.html"), icon: "truck" };
const OPEN_SHOP_URL = page("../../Seller/buka-toko.html");

/**
 * Sidebar halaman akun (280px). Tidak ada "mode": setiap pengguna punya kartu Akun;
 * kartu "Toko Saya" hanya muncul setelah toko didaftarkan (profiles.shop_active = true),
 * selain itu tampil kartu promo "Buka Toko".
 * Di layar <=900px sidebar pindah ke atas dan menunya menjadi pill yang bisa digeser.
 */
export class AccountSidebar {
    #root;
    #storage;

    constructor(root = document.querySelector("[data-account-sidebar]"), storage = new StorageService()) {
        this.#root = root;
        this.#storage = storage;
    }

    /**
     * @param {{ section?: "account"|"shop", active?: string, badges?: Record<string, number> }} options
     * badges memakai kunci menu, mis. { incoming: 4, notifications: 2 }.
     */
    async render(user, { section = "account", active = "", badges = {} } = {}) {
        if (!this.#root) return;
        const avatarUrl = await this.#storage.getPublicUrl(STORAGE_BUCKETS.avatars, user.avatarPath).catch(() => null);

        const accountCard = el("div", "lc-card grid gap-3 p-4");
        const accountActive = section === "account" ? active : "";
        const accountMenu = this.#menu(MENUS.account, accountActive, badges, "Menu akun");
        accountCard.append(this.#accountIdentity(user, avatarUrl), this.#label("Akun Saya"), accountMenu);
        const cards = [accountCard];

        if (user.shopActive) {
            const shopCard = el("div", "lc-card grid gap-3 p-4");
            shopCard.append(this.#shopIdentity(user), this.#label("Kelola Toko"),
                this.#menu(MENUS.shop, section === "shop" ? active : "", badges, "Menu toko"));
            cards.push(shopCard);
        } else {
            cards.push(this.#openShopPromo());
        }
        this.#root.replaceChildren(...cards);
        // Menyusul tanpa menahan halaman; gagal diperiksa = menu tidak ditampilkan.
        new CourierService().access()
            .then(({ allowed }) => allowed && accountMenu.append(this.#link(COURIER_ITEM, accountActive, badges)))
            .catch(() => {});
    }

    #accountIdentity(user, avatarUrl) {
        const wrapper = el("div", "flex items-center gap-3");
        const avatar = avatarUrl
            ? el("img", "h-12 w-12 shrink-0 rounded-full object-cover", "", { src: avatarUrl, alt: "" })
            : el("span", "grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E8F0E2] text-[15px] font-bold text-teal", user.initials, { "aria-hidden": "true" });
        const text = el("div", "min-w-0");
        const edit = el("a", "inline-flex min-h-[28px] items-center gap-1 text-[12px] font-semibold text-[#5B6661] hover:text-[#2F6A38]", "", { href: MENUS.account[0].href });
        edit.append(icon("pen", "h-3.5 w-3.5"), document.createTextNode("Ubah Profil"));
        text.append(el("strong", "block truncate text-[15px] text-ink", user.displayName), edit);
        wrapper.append(avatar, text);
        return wrapper;
    }

    #shopIdentity(user) {
        const wrapper = el("div", "flex items-center gap-3");
        const badge = el("span", "grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-teal text-white");
        badge.append(icon("shop", "h-6 w-6"));
        const text = el("div", "min-w-0");
        const status = el("span", "inline-flex items-center gap-1 text-[12px] font-semibold text-[#2F6A38]");
        status.append(icon("check", "h-3.5 w-3.5"), document.createTextNode("Toko aktif"));
        text.append(el("strong", "block truncate text-[15px] text-ink", user.shopName ?? "Toko Saya"), status);
        wrapper.append(badge, text);
        return wrapper;
    }

    #label(text) {
        return el("p", "px-1 pt-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5B6661] tablet:hidden", text);
    }

    #menu(items, active, badges, label) {
        const nav = el("nav", "grid gap-1 tablet:-mx-1 tablet:flex tablet:overflow-x-auto tablet:px-1 tablet:pb-1", "", { "aria-label": label });
        nav.append(...items.map((item) => this.#link(item, active, badges)));
        return nav;
    }

    #link(item, active, badges) {
        const isActive = item.key === active;
        const link = el("a", `flex min-h-[44px] items-center gap-3 rounded-[12px] border-l-[3px] px-3 text-[14px] font-semibold tablet:shrink-0 tablet:whitespace-nowrap tablet:rounded-full tablet:border tablet:px-4 ${isActive
            ? "border-primary bg-[#E8F0E2] text-[#2F6A38] tablet:border-[#C9D8C2]"
            : "border-transparent text-ink hover:bg-[#F5F7F2] tablet:border-[#E1E8DC] tablet:bg-white"}`, "", { href: item.href, "aria-current": isActive ? "page" : null });
        link.append(icon(item.icon), el("span", "flex-1", item.label));
        if (badges[item.key]) link.append(el("span", "lc-badge bg-[#C0392B]", String(badges[item.key]), { "aria-label": `${badges[item.key]} baru` }));
        return link;
    }

    #openShopPromo() {
        const box = el("div", "relative grid gap-3 overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#174A4A,#2F6A38)] p-5 text-white");
        box.append(
            el("span", "pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-white/15", "", { "aria-hidden": "true" }),
            el("strong", "font-serif text-[24px] font-normal leading-[1.1]", "Punya produk daur ulang?"),
            el("p", "text-[13px] leading-[1.55] text-white/85", "Daftarkan toko dengan akun yang sama untuk mulai berjualan."),
            el("a", "relative inline-flex min-h-[44px] items-center justify-center rounded-full bg-lime px-4 text-[14px] font-extrabold text-teal hover:brightness-105", "Buka Toko", { href: OPEN_SHOP_URL }),
        );
        return box;
    }
}
