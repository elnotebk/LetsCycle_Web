import { Flash } from "../../../shared/components/Flash.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { STORAGE_BUCKETS } from "../config/supabase.js";
import { AuthService } from "../services/AuthService.js";
import { NotificationService } from "../services/SellerService.js";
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
    notifications: page("../../../Account/notifikasi.html"),
    wishlist: page("../../../Account/wishlist.html"),
    cart: page("../../../Marketplace/keranjang.html"),
    shopHome: page("../../../Seller/ringkasan.html"),
    openShop: page("../../../Seller/buka-toko.html"),
    addProduct: page("../../../Seller/tambah-produk.html"),
    admin: page("../../../AdminPanel/index.html"),
};

const ICONS = {
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle>',
    clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1"></rect>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path>',
    shop: '<path d="M3 9l1.5-5h15L21 9"></path><path d="M4 9v11h16V9"></path><path d="M9 20v-6h6v6"></path>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line>',
    heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>',
    cart: '<circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>',
    chevron: '<polyline points="6 9 12 15 18 9"></polyline>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>',
};

/** Navbar bersama: tamu (Masuk/Daftar) atau pengguna (wishlist, keranjang, avatar + menu akun). */
export class NavbarComponent {
    #root;
    #header;
    #authService;
    #storage;
    #closeOnOutsideClick = null;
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
        if (this.#closeOnOutsideClick) {
            document.removeEventListener("click", this.#closeOnOutsideClick);
            this.#closeOnOutsideClick = null;
        }

        const items = [];
        if (this.#header.dataset?.variant === "admin") {
            items.push(this.#pillLink(URLS.dashboard, "Lihat situs", ICONS.eye, "secondary"));
        } else if (this.#header.dataset && "sellButton" in this.#header.dataset) {
            // Hanya penjual dengan toko aktif. Yang belum punya toko mendaftar lewat menu akun > Toko Saya.
            const canSell = Boolean(user?.shopActive && !user.isSuspended);
            if (canSell) {
                const sell = this.#pillLink(URLS.addProduct, "Jual Produk", ICONS.plus, "soft");
                // Di layar HP header tidak muat: pill jual dipindah ke laci menu.
                sell.classList.add("phone:hidden");
                items.push(sell);
            }
            this.#syncDrawerSell(canSell ? URLS.addProduct : null);
        }
        if (user) {
            const [wishlistCount, cartCount] = await Promise.all([
                new WishlistService().ids().then((ids) => ids.length).catch(() => 0),
                new CartService().count().catch(() => 0),
            ]);
            if (this.#header.dataset?.variant !== "admin") {
                items.push(this.#iconLink(URLS.wishlist, ICONS.heart, "Wishlist", wishlistCount));
                items.push(this.#iconLink(URLS.cart, ICONS.cart, "Keranjang", cartCount));
            }
            items.push(...(await this.#account(user)));
            this.#root.dataset.signedIn = "true";
        } else {
            delete this.#root.dataset.signedIn;
            items.push(
                this.#link(URLS.login, "Masuk", "inline-flex min-h-[44px] items-center px-3 text-[14px] font-bold text-teal hover:underline mobile:px-2"),
                this.#link(URLS.register, "Daftar", "lc-btn-primary lc-btn-sm"),
            );
        }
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

    async #account(user) {
        const avatarUrl = await this.#storage.getPublicUrl(STORAGE_BUCKETS.avatars, user.avatarPath).catch(() => null);
        const unread = await new NotificationService().unreadCount().catch(() => 0);

        const wrapper = this.#element("div", "relative");
        const trigger = this.#element("button", "inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full p-1 pr-2.5 text-teal transition-colors duration-200 hover:bg-[#E8F0E2] aria-expanded:bg-[#E8F0E2] mobile:pr-1");
        trigger.type = "button";
        trigger.setAttribute("aria-expanded", "false");
        trigger.setAttribute("aria-haspopup", "true");
        const avatar = this.#avatar(user, avatarUrl);
        avatar.setAttribute("aria-hidden", "true");
        trigger.append(avatar, this.#element("span", "profile-name sr-only", user.displayName), this.#element("span", "sr-only", ", menu akun"),
            this.#icon(ICONS.chevron, "h-4 w-4 text-[#5B6661] mobile:hidden"));

        const dropdown = this.#element("div", "nav-pop absolute right-0 top-[calc(100%+14px)] z-40 w-[min(270px,calc(100vw-32px))] overflow-hidden rounded-[20px] border border-[#E1E8DC] bg-white text-ink shadow-[0_18px_40px_rgba(23,74,74,0.16)]");
        dropdown.hidden = true;
        const head = this.#element("div", "grid gap-0.5 border-b border-[#E1E8DC] px-4 py-3.5");
        head.append(this.#element("strong", "truncate text-[14px] text-ink", user.displayName), this.#element("span", "truncate text-[12px] text-[#5B6661]", user.email));

        const menu = this.#element("nav", "grid py-1.5");
        menu.setAttribute("aria-label", "Menu akun");
        menu.append(
            this.#menuItem(URLS.account, "Akun Saya", ICONS.user),
            this.#menuItem(URLS.orders, "Pesanan Saya", ICONS.clipboard),
            this.#menuItem(URLS.notifications, "Notifikasi", ICONS.bell, unread ? String(unread) : "", "count"),
            user.shopActive
                ? this.#menuItem(URLS.shopHome, "Toko Saya", ICONS.shop)
                : this.#menuItem(URLS.openShop, "Toko Saya", ICONS.shop, "Daftar", "label"),
        );
        if (user.isAdmin) menu.append(this.#menuItem(URLS.admin, "Panel Admin", ICONS.shield));

        const foot = this.#element("div", "border-t border-[#E1E8DC] py-1.5");
        const message = this.#element("p", "px-4 text-[12px] text-[#C0392B] empty:hidden");
        message.setAttribute("aria-live", "polite");
        const logout = this.#element("button", "flex min-h-[44px] w-full cursor-pointer items-center gap-3 px-4 text-left text-[14px] font-semibold text-[#C0392B] hover:bg-[#FDF1EF] disabled:cursor-wait");
        logout.type = "button";
        logout.append(this.#icon(ICONS.logout, "h-[18px] w-[18px]"), this.#element("span", "", "Log Out"));
        logout.addEventListener("click", () => this.#logout(logout, message));
        foot.append(message, logout);
        dropdown.append(head, menu, foot);

        trigger.addEventListener("click", () => {
            dropdown.hidden = !dropdown.hidden;
            trigger.setAttribute("aria-expanded", String(!dropdown.hidden));
        });
        this.#closeOnOutsideClick = (event) => {
            if (!wrapper.contains(event.target)) {
                dropdown.hidden = true;
                trigger.setAttribute("aria-expanded", "false");
            }
        };
        document.addEventListener("click", this.#closeOnOutsideClick);
        wrapper.append(trigger, dropdown);
        return [wrapper];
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
        if (url) {
            const image = this.#element("img", `${base} object-cover`);
            image.src = url;
            image.alt = "";
            image.addEventListener("error", () => image.replaceWith(this.#initials(user, base)), { once: true });
            return image;
        }
        return this.#initials(user, base);
    }

    #initials(user, base) {
        const span = this.#element("span", `${base} bg-teal text-white`, user.initials);
        span.setAttribute("aria-hidden", "true");
        return span;
    }

    /** Ikon bulat (wishlist/keranjang) dengan badge angka. */
    #iconLink(href, paths, label, count) {
        const link = this.#link(href, "", "relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-teal transition-colors duration-200 hover:bg-[#E8F0E2]");
        link.setAttribute("aria-label", count ? `${label}, ${count}` : label);
        link.append(this.#icon(paths, "h-[18px] w-[18px]"));
        if (count) link.append(this.#element("span", "lc-badge absolute right-0 top-0 bg-primary ring-2 ring-white", String(Math.min(count, 99))));
        return link;
    }

    #pillLink(href, label, paths, tone) {
        const className = tone === "soft"
            ? "mr-1 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#3A7D44]/40 px-4 text-[13px] font-bold text-[#2F6A38] transition-colors duration-200 hover:border-[#3A7D44] hover:bg-[#E8F0E2] xl-down:min-w-[44px] xl-down:justify-center xl-down:px-0"
            : "lc-btn-secondary lc-btn-sm mobile:min-w-[44px] mobile:px-0";
        const link = this.#link(href, "", className);
        link.append(this.#icon(paths, "h-4 w-4"), this.#element("span", tone === "soft" ? "xl-down:sr-only" : "mobile:sr-only", label));
        return link;
    }

    /** Tautan "Jual Produk" di laci menu (hanya tampil di layar HP, tempat pill header disembunyikan). */
    #syncDrawerSell(href) {
        const nav = this.#header.querySelector("#site-drawer .main-nav");
        if (!nav) return;
        let link = nav.querySelector("[data-drawer-sell]");
        if (!href) {
            link?.remove();
            return;
        }
        if (!link) {
            link = this.#link(href, "", "hidden min-h-[44px] items-center gap-2 rounded-full bg-[#E8F0E2] px-4 text-[14px] font-bold text-[#2F6A38] phone:flex");
            link.dataset.drawerSell = "";
            link.append(this.#icon(ICONS.plus, "h-4 w-4"), this.#element("span", "", "Jual Produk"));
            nav.append(link);
        }
        link.href = href;
    }

    #menuItem(href, label, paths, badge = "", kind = "label") {
        const link = this.#link(href, "", "flex min-h-[44px] items-center gap-3 px-4 text-[14px] font-semibold text-ink hover:bg-[#F5F7F2]");
        link.append(this.#icon(paths, "h-[18px] w-[18px] text-[#5B6661]"), this.#element("span", "flex-1", label));
        if (badge) {
            link.append(kind === "count"
                ? this.#element("span", "lc-badge bg-[#C0392B]", badge)
                : this.#element("span", "rounded-full bg-[#E8F0E2] px-2 py-0.5 text-[11px] font-bold text-[#2F6A38]", badge));
        }
        return link;
    }

    #icon(paths, className) {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", `shrink-0 ${className}`);
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "2");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");
        svg.innerHTML = paths; // ikon statis dari konstanta di atas
        return svg;
    }

    #link(href, label, className) {
        const link = this.#element("a", className, label);
        link.href = href;
        return link;
    }

    #element(tagName, className, text = "") {
        const element = document.createElement(tagName);
        element.className = className;
        element.textContent = text;
        return element;
    }
}

const navbarRoot = document.querySelector("[data-navbar-auth]");
if (navbarRoot) new NavbarComponent(navbarRoot).init();
