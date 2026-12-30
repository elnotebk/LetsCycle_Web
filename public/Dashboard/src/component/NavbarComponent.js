import { Flash } from "../../../shared/components/Flash.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { closeMenuInside, dropdown } from "../../../shared/layout/navMenus.js";
import { el, icon } from "../../../shared/utils/dom.js";
import { timeAgo } from "../../../shared/utils/format.js";
import { notificationLink } from "../../../shared/utils/notificationLink.js";
import { STORAGE_BUCKETS } from "../config/supabase.js";
import { AdminFinanceService } from "../services/AdminFinanceService.js";
import { AuthService } from "../services/AuthService.js";
import { CourierService } from "../services/CourierService.js";
import { OrderService } from "../services/OrderService.js";
import { NOTIFICATIONS_READ, NotificationService } from "../services/SellerService.js";
import { CartService, WishlistService } from "../services/ShoppingService.js";
import { StorageService } from "../services/StorageService.js";

const page = (path) => new URL(path, import.meta.url).href;

const URLS = {
    dashboard: page("../../index.html"),
    location: page("../../../Lokasi/index.html"),
    marketplace: page("../../../Marketplace/index.html"),
    login: page("../page/login.html"),
    register: page("../page/register.html"),
    account: page("../../../Account/akun.html"),
    orders: page("../../../Account/pesanan.html"),
    deposits: page("../../../Account/setoran.html"),
    notifications: page("../../../Account/notifikasi.html"),
    wishlist: page("../../../Account/wishlist.html"),
    cart: page("../../../Marketplace/keranjang.html"),
    shopHome: page("../../../Seller/ringkasan.html"),
    openShop: page("../../../Seller/buka-toko.html"),
    admin: page("../../../AdminPanel/index.html"),
};
const LATEST_NOTIFICATIONS = 3;
const PANEL = "nav-pop absolute right-0 top-[calc(100%+20px)] z-40 overflow-hidden rounded-[20px] border border-[#E1E8DC] bg-white text-ink shadow-[0_18px_40px_rgba(23,74,74,0.16)] mobile:top-[calc(100%+8px)]";
const CLOCK = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" });

/** Jam untuk kabar hari ini ("14.20"), selain itu "2 hari lalu". */
function shortTime(value) {
    const date = new Date(value);
    return date.toDateString() === new Date().toDateString() ? CLOCK.format(date) : timeAgo(value);
}

/** Navbar bersama: tamu (Masuk/Daftar) atau pengguna (wishlist, keranjang, lonceng, dan menu profil). */
export class NavbarComponent {
    #root;
    #header;
    #authService;
    #storage;
    #notifications = new NotificationService();
    #bell = null;
    #listening = false;

    constructor(root, authService = new AuthService(), storage = new StorageService()) {
        this.#root = root;
        this.#header = root.closest("[data-site-header]") ?? document;
        this.#authService = authService;
        this.#storage = storage;
    }

    async init() {
        this.#configureNavigation();
        const flash = Flash.consume();
        if (flash) toast.show(flash.message, flash.type);
        await this.#render();

        if (!this.#listening) {
            this.#listening = true;
            window.addEventListener("letcycle:profile-updated", () => this.#render());
            window.addEventListener("letcycle:cart-updated", () => this.#render());
            window.addEventListener(NOTIFICATIONS_READ, () => this.#bell && this.#showUnread(0));
            try {
                await this.#authService.onAuthStateChange((event) => {
                    if (["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) this.#render();
                });
            } catch {
                // Layanan akun gagal dimuat; navbar tamu sudah cukup.
            }
        }
    }

    async #render() {
        let user = null;
        try {
            user = await this.#authService.getUser();
        } catch (error) {
            console.error("Tidak dapat memuat sesi LetCycle:", error);
        }
        const admin = this.#header.dataset?.variant === "admin";
        const items = [];
        if (admin) items.push(this.#siteLink());
        if (user) {
            const [wishlistCount, cartCount, unread, avatarUrl] = await Promise.all([
                admin ? 0 : new WishlistService().ids().then((ids) => ids.length).catch(() => 0),
                admin ? 0 : new CartService().count().catch(() => 0),
                this.#notifications.unread().catch(() => ({ count: 0, latestId: 0 })),
                this.#storage.getPublicUrl(STORAGE_BUCKETS.avatars, user.avatarPath).catch(() => null),
            ]);
            if (!admin) {
                items.push(this.#iconLink(URLS.wishlist, "heart", "Wishlist", wishlistCount), this.#iconLink(URLS.cart, "cart", "Keranjang", cartCount));
            }
            items.push(...this.#notificationMenu(user, unread),
                el("span", "mx-1.5 h-7 w-px shrink-0 bg-[#E1E8DC] mobile:hidden", "", { "aria-hidden": "true" }),
                ...this.#profileMenu(user, avatarUrl));
            this.#root.dataset.signedIn = "true";
        } else {
            this.#bell = null;
            delete this.#root.dataset.signedIn;
            items.push(
                el("a", "inline-flex min-h-[44px] items-center px-3 text-[14px] font-bold text-teal hover:underline mobile:px-2", "Masuk", { href: URLS.login }),
                el("a", "lc-btn-primary lc-btn-sm", "Daftar", { href: URLS.register }),
            );
        }
        closeMenuInside(this.#root);
        this.#root.replaceChildren(...items);
    }

    #configureNavigation() {
        const destinations = [URLS.dashboard, URLS.location, URLS.marketplace];
        const path = window.location.pathname.toLowerCase();
        const active = path.includes("/lokasi/") ? 1 : path.includes("/marketplace/") ? 2
            : (path.endsWith("/dashboard/index.html") || path === "/" || path.endsWith("/dashboard/")) ? 0 : -1;
        this.#header.querySelectorAll?.(".main-nav")?.forEach((nav) => {
            nav.querySelectorAll(".nav-link").forEach((link, index) => {
                if (!destinations[index]) return;
                link.href = destinations[index];
                if (index === active) link.setAttribute("aria-current", "page");
                else link.removeAttribute("aria-current");
            });
        });
        const brand = this.#header.querySelector?.(".brand");
        if (brand) brand.href = URLS.dashboard;
    }

    // ----- Lonceng -----

    #notificationMenu(user, { count, latestId }) {
        const trigger = el("button", "nav-icon aria-expanded:bg-[#E8F0E2]", "", { type: "button", "aria-controls": "nav-notifications" });
        this.#bell = { trigger, badge: el("span", "lc-badge absolute -right-0.5 -top-0.5 bg-[#C0392B] ring-2 ring-white", "", { "aria-hidden": "true" }), markAll: null };
        const bellIcon = icon("bell");
        trigger.append(bellIcon, this.#bell.badge);

        const panel = el("div", `${PANEL} w-[min(340px,calc(100vw-32px))]`, "", { id: "nav-notifications", role: "region", "aria-label": "Notifikasi terbaru" });
        const head = el("div", "flex min-h-[56px] items-center justify-between gap-3 border-b border-[#E1E8DC] px-4");
        const markAll = el("button", "min-h-[44px] cursor-pointer text-[13px] font-bold text-[#2F6A38] hover:underline disabled:cursor-default disabled:text-[#5B6661] disabled:no-underline", "Tandai semua dibaca", { type: "button" });
        this.#bell.markAll = markAll;
        head.append(el("h2", "text-[15px] font-bold text-ink", "Notifikasi"), markAll);
        const list = el("div", "", "", { "aria-live": "polite" });
        panel.append(head, list, el("a", "flex min-h-[46px] items-center justify-center text-[14px] font-bold text-[#2F6A38] hover:bg-[#F5F7F2]", "Lihat semua notifikasi", { href: URLS.notifications }));

        markAll.addEventListener("click", async () => {
            markAll.disabled = true;
            try {
                await this.#notifications.markAllRead(); // mengabarkan NOTIFICATIONS_READ: lonceng dan menu samping ikut kosong
                await this.#loadLatest(list);
            } catch (error) {
                markAll.disabled = false;
                toast.show(error.message, "error");
            }
        });
        dropdown(trigger, panel, () => this.#loadLatest(list));
        this.#showUnread(count);
        if (this.#isNew(user, latestId)) bellIcon.classList.add("bell-ring");
        return [trigger, panel];
    }

    #showUnread(count) {
        const { trigger, badge, markAll } = this.#bell;
        badge.textContent = count > 99 ? "99+" : String(count);
        badge.hidden = !count;
        markAll.disabled = !count;
        trigger.setAttribute("aria-label", count ? `Notifikasi, ${count} belum dibaca` : "Notifikasi");
    }

    /** True sekali saja untuk setiap kabar baru; id terakhir yang sudah dilihat diingat per akun di browser ini. */
    #isNew(user, latestId) {
        const key = `letcycle:last-notification:${user.id}`;
        try {
            const seen = window.localStorage.getItem(key);
            if (latestId > Number(seen ?? 0) || seen === null) window.localStorage.setItem(key, String(latestId));
            return seen !== null && latestId > Number(seen);
        } catch {
            return false; // penyimpanan browser diblokir: tanpa goyangan
        }
    }

    async #loadLatest(list) {
        const message = (text) => el("p", "px-4 py-6 text-center text-[13px] text-[#5B6661]", text);
        if (!list.childElementCount) list.replaceChildren(message("Memuat notifikasi..."));
        try {
            const [rows, access] = await Promise.all([
                this.#notifications.list(LATEST_NOTIFICATIONS),
                new CourierService().access().catch(() => ({ allowed: false })),
            ]);
            list.replaceChildren(...(rows.length ? rows.map((row) => this.#notification(row, access.allowed)) : [message("Belum ada notifikasi.")]));
        } catch (error) {
            list.replaceChildren(message(error.message));
        }
    }

    #notification(row, courier) {
        const target = notificationLink(row, { courier });
        const item = el(target ? "a" : "div", `grid grid-cols-[8px_minmax(0,1fr)_auto] items-start gap-x-3 border-b border-[#E1E8DC] px-4 py-3 ${target ? "hover:bg-[#F5F7F2]" : ""}`, "", target ? { href: page(`../../..${target}`) } : {});
        const dot = el("span", `mt-1.5 h-2 w-2 rounded-full ${row.read_at ? "" : "bg-primary"}`, "", row.read_at ? { "aria-hidden": "true" } : { role: "img", "aria-label": "Belum dibaca" });
        const text = el("span", "grid min-w-0 gap-0.5");
        text.append(el("strong", "text-[14px] leading-[1.35] text-ink [overflow-wrap:anywhere]", row.title), el("span", "line-clamp-2 text-[13px] leading-[1.45] text-[#5B6661] [overflow-wrap:anywhere]", row.body));
        item.append(dot, text, el("time", "whitespace-nowrap text-[12px] text-[#5B6661]", shortTime(row.created_at), { datetime: row.created_at }));
        return item;
    }

    // ----- Profil -----

    #profileMenu(user, avatarUrl) {
        const inAccount = /\/(account|seller|kurir)\//.test(window.location.pathname.toLowerCase());
        const trigger = el("button", `inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 rounded-full border p-[3px] pr-3 text-teal transition-colors duration-200 hover:bg-[#E8F0E2] aria-expanded:bg-[#E8F0E2] xl-down:gap-1 xl-down:pr-2 mobile:border-transparent mobile:pr-[3px] ${inAccount ? "border-[#C9D8C2] bg-[#E8F0E2] mobile:bg-transparent" : "border-transparent"}`, "", { type: "button", "aria-controls": "nav-profile" });
        trigger.append(this.#avatar(user, avatarUrl), el("span", "max-w-[110px] truncate text-[14px] font-bold xl-down:sr-only", user.nama),
            el("span", "sr-only", ", menu profil"), icon("chevron", "h-4 w-4 mobile:hidden"));

        const panel = el("div", `${PANEL} w-[min(280px,calc(100vw-32px))]`, "", { id: "nav-profile" });
        const head = el("div", "grid gap-0.5 border-b border-[#E1E8DC] px-4 py-3.5");
        head.append(el("strong", "truncate text-[15px] text-ink", user.nama), el("span", "truncate text-[12px] text-[#5B6661]", user.email));

        const shipped = el("span", "text-[12px] font-bold text-[#2F6A38]");
        const waiting = el("span", "text-[12px] font-bold");
        const menu = el("nav", "grid py-1.5", "", { "aria-label": "Menu profil" });
        if (user.isAdmin) {
            const link = el("a", "mx-2 mb-1 flex min-h-[46px] items-center gap-3 rounded-[12px] bg-[#ECEBFA] px-2 text-[14px] font-bold text-[#3F3A8C] hover:bg-[#E0DEF7]", "", { href: URLS.admin });
            link.append(icon("shield"), el("span", "flex-1", "Panel Admin"), waiting);
            menu.append(link);
        }
        menu.append(
            this.#menuItem(URLS.account, "Akun Saya", "user"),
            this.#menuItem(URLS.orders, "Pesanan Saya", "clipboard", shipped),
            this.#menuItem(URLS.deposits, "Setoran Saya", "leaf"),
            user.shopActive
                ? this.#menuItem(URLS.shopHome, "Toko Saya", "shop")
                : this.#menuItem(URLS.openShop, "Toko Saya", "shop", el("span", "rounded-full bg-[#E8F0E2] px-2 py-0.5 text-[11px] font-bold text-[#2F6A38]", "Daftar")),
        );

        const foot = el("div", "border-t border-[#E1E8DC] py-1.5");
        const message = el("p", "px-4 text-[12px] text-[#C0392B] empty:hidden", "", { "aria-live": "polite" });
        const logout = el("button", "flex min-h-[44px] w-full cursor-pointer items-center gap-3 px-4 text-left text-[14px] font-semibold text-[#C0392B] hover:bg-[#FDF1EF] disabled:cursor-wait", "", { type: "button" });
        logout.append(icon("logout"), el("span", "", "Keluar"));
        logout.addEventListener("click", () => this.#logout(logout, message));
        foot.append(message, logout);
        panel.append(head, menu, foot);
        dropdown(trigger, panel, () => this.#loadCounts(user, shipped, waiting));
        return [trigger, panel];
    }

    /** Keterangan di menu profil diambil saat menunya dibuka; gagal = tanpa keterangan. */
    #loadCounts(user, shipped, waiting) {
        new OrderService().shippedCount(user.id).then((count) => { shipped.textContent = count ? `${count} dikirim` : ""; }).catch(() => {});
        if (!user.isAdmin) return;
        const finance = new AdminFinanceService();
        Promise.all([finance.waitingWithdrawals(), finance.waitingReturns()])
            .then(([withdrawals, returns]) => { waiting.textContent = withdrawals + returns ? `${withdrawals + returns} menunggu` : ""; })
            .catch(() => {});
    }

    async #logout(button, message) {
        button.disabled = true;
        message.textContent = "";
        AuthService.signingOut = true;
        try {
            await this.#authService.logout();
            Flash.set("Kamu sudah keluar.");
            window.location.assign(URLS.dashboard);
        } catch (error) {
            AuthService.signingOut = false;
            button.disabled = false;
            message.textContent = error.message;
        }
    }

    #avatar(user, url) {
        const base = "grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full text-[13px] font-bold";
        const initials = () => el("span", `${base} text-white ${user.isAdmin ? "bg-[#3F3A8C]" : "bg-teal"}`, user.initials, { "aria-hidden": "true" });
        if (!url) return initials();
        const image = el("img", `${base} object-cover`, "", { src: url, alt: "" });
        image.addEventListener("error", () => image.replaceWith(initials()), { once: true });
        return image;
    }

    /** Ikon wishlist/keranjang dengan badge angka. */
    #iconLink(href, iconName, label, count) {
        const link = el("a", "nav-icon", "", { href, "aria-label": count ? `${label}, ${count}` : label });
        link.append(icon(iconName));
        if (count) link.append(el("span", "lc-badge absolute -right-0.5 -top-0.5 bg-primary ring-2 ring-white", String(Math.min(count, 99))));
        return link;
    }

    #siteLink() {
        const link = el("a", "lc-btn-secondary lc-btn-sm mobile:min-w-[44px] mobile:px-0", "", { href: URLS.dashboard });
        link.append(icon("eye", "h-4 w-4"), el("span", "mobile:sr-only", "Ke tampilan pengguna"));
        return link;
    }

    #menuItem(href, label, iconName, note = null) {
        const link = el("a", "flex min-h-[44px] items-center gap-3 px-4 text-[14px] font-semibold text-ink hover:bg-[#F5F7F2]", "", { href });
        link.append(icon(iconName, "h-[18px] w-[18px] text-[#5B6661]"), el("span", "flex-1", label));
        if (note) link.append(note);
        return link;
    }
}

const navbarRoot = document.querySelector("[data-navbar-auth]");
if (navbarRoot) new NavbarComponent(navbarRoot).init();
