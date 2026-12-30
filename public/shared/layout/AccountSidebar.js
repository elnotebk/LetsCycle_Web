import { STORAGE_BUCKETS } from "../../Dashboard/src/config/supabase.js";
import { CourierService } from "../../Dashboard/src/services/CourierService.js";
import { OrderService } from "../../Dashboard/src/services/OrderService.js";
import { NOTIFICATIONS_READ, NotificationService } from "../../Dashboard/src/services/SellerService.js";
import { StorageService } from "../../Dashboard/src/services/StorageService.js";
import { el } from "../utils/dom.js";
import { NARROW, foldable, menuLink, redraw } from "./sideMenu.js";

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
        { key: "balance", label: "Saldo dan Penarikan", href: page("../../Seller/saldo.html"), icon: "wallet" },
        { key: "reviews", label: "Ulasan Pembeli", href: page("../../Seller/ulasan.html"), icon: "star" },
        { key: "settings", label: "Pengaturan Toko", href: page("../../Seller/pengaturan.html"), icon: "sliders" },
    ],
};
/** Hanya untuk kurir aktif selama pembayaran masih mode uji (lihat CourierService.access). */
const COURIER_ITEM = { key: "courier", label: "Mode Kurir (Uji)", href: page("../../Kurir/index.html"), icon: "truck" };
const OPEN_SHOP_URL = page("../../Seller/buka-toko.html");

/** Satu halaman = satu menu samping, walau digambar ulang oleh beberapa pemanggil. */
const state = { user: null, avatarUrl: null, section: null, active: "", open: {}, badges: {}, courier: false, extras: null, draw: () => {} };
NARROW.addEventListener("change", () => state.draw());
window.addEventListener(NOTIFICATIONS_READ, () => {
    state.badges.notifications = 0;
    state.draw();
});

/**
 * Sidebar halaman akun (280px). Tidak ada "mode": setiap pengguna punya kartu Akun;
 * kartu toko hanya muncul setelah toko didaftarkan (profiles.shop_active = true),
 * selain itu tampil kartu promo "Buka Toko".
 * Kedua kartu bisa dilipat sendiri-sendiri; kelompok halaman yang sedang dibuka otomatis terbuka.
 * Di layar <=900px sidebar pindah ke atas dan menunya menjadi pil yang bisa digeser.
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
     * badges memakai kunci menu, mis. { incoming: 4 }. Yang tidak diberikan diambil sendiri.
     */
    async render(user, { section = "account", active = "", badges = {} } = {}) {
        if (!this.#root) return;
        const avatarUrl = await this.#storage.getPublicUrl(STORAGE_BUCKETS.avatars, user.avatarPath).catch(() => null);
        if (state.section !== section) state.open[section] = true;
        Object.assign(state, { user, avatarUrl, section, active, draw: () => this.#draw() });
        Object.assign(state.badges, badges);
        this.#draw();
        state.extras ??= this.#loadExtras(user);
    }

    /** Angka dan menu kurir menyusul tanpa menahan halaman; yang gagal dimuat tidak ditampilkan. */
    async #loadExtras(user) {
        const [unread, incoming, courier] = await Promise.allSettled([
            new NotificationService().unreadCount(),
            user.shopActive ? new OrderService().incomingCount(user.id) : 0,
            new CourierService().access(),
        ]);
        state.badges.notifications ??= unread.value;
        state.badges.incoming ??= incoming.value; // angka dari halaman (lebih baru) tidak ditimpa
        state.courier = courier.value?.allowed === true;
        state.draw();
    }

    #draw() {
        const { user, avatarUrl, section, active } = state;
        const avatar = avatarUrl
            ? el("img", "h-11 w-11 shrink-0 rounded-full object-cover", "", { src: avatarUrl, alt: "" })
            : el("span", "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-teal text-[14px] font-bold text-white", user.initials, { "aria-hidden": "true" });
        const cards = [this.#card({
            key: "account", name: user.nama, subtitle: "Akun Saya", label: "Menu akun", picture: avatar,
            items: state.courier ? [...MENUS.account, COURIER_ITEM] : MENUS.account, active: section === "account" ? active : "",
        })];
        if (user.shopActive) {
            const initials = (user.shopName ?? "Toko").trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join("").toUpperCase();
            const badge = el("span", "grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-teal text-[14px] font-bold text-white", initials, { "aria-hidden": "true" });
            cards.push(this.#card({
                key: "shop", name: user.shopName ?? "Toko Saya", subtitle: "Kelola Toko", label: "Menu toko", picture: badge,
                items: MENUS.shop, active: section === "shop" ? active : "",
            }));
        } else {
            cards.push(this.#openShopPromo());
        }
        redraw(this.#root, cards);
    }

    #card({ key, name, subtitle, label, picture, items, active }) {
        const card = el("div", "lc-card min-w-0 p-3 tablet:p-4");
        const navId = `menu-${key}`;
        const text = el("span", "min-w-0 flex-1 leading-[1.35]");
        text.append(el("strong", "block truncate text-[15px] text-ink", name), el("span", "block text-[12px] font-semibold text-[#2F6A38]", subtitle));

        const nav = el("nav", "grid gap-1 pt-3 tablet:-mx-1 tablet:flex tablet:overflow-x-auto tablet:px-1 tablet:pb-1", "", { id: navId, "aria-label": label });
        nav.append(...items.map((item) => menuLink(item, { active, count: state.badges[item.key] })));

        if (NARROW.matches) {
            const head = el("div", "flex min-w-0 items-center gap-3");
            head.append(picture, text);
            card.append(head, nav);
            return card;
        }

        const total = items.reduce((sum, item) => sum + (state.badges[item.key] || 0), 0);
        card.append(...foldable({ key, open: state.open, heading: [picture, text], nav, total, className: "p-1.5" }));
        return card;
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
