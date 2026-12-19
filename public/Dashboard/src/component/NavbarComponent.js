import { Flash } from "../../../shared/components/Flash.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { STORAGE_BUCKETS } from "../config/supabase.js";
import { AuthService } from "../services/AuthService.js";
import { NotificationService } from "../services/SellerService.js";
import { CartService } from "../services/ShoppingService.js";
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
    cart: page("../../../Marketplace/keranjang.html"),
    sellerProducts: page("../../../Seller/produk.html"),
    openShop: page("../../../Seller/buka-toko.html"),
    admin: page("../../../AdminPanel/index.html"),
};

const ICONS = {
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle>',
    shop: '<path d="M3 9l1.5-5h15L21 9"></path><path d="M4 9v11h16V9"></path><path d="M9 20v-6h6v6"></path>',
    clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1"></rect>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path>',
    cart: '<circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line>',
};

/** Navbar bersama: keadaan tamu (Masuk/Daftar) dan keadaan masuk (avatar + menu akun). */
export class NavbarComponent {
    #root;
    #authService;
    #storage;
    #closeOnOutsideClick = null;
    #cartListener = null;

    constructor(root, authService = new AuthService(), storage = new StorageService()) {
        this.#root = root;
        this.#authService = authService;
        this.#storage = storage;
    }

    /** Memuat session Supabase lalu menampilkan navbar tamu atau navbar pengguna. */
    async init() {
        this.#configureNavigation();
        const flash = Flash.consume();
        if (flash) toast.show(flash.message, flash.type);

        await this.#render();
        // Halaman Akun mengirim event ini setelah nama/avatar diubah.
        window.addEventListener("letcycle:profile-updated", () => this.#render());

        // Navbar ikut berubah saat login/logout terjadi, termasuk dari tab lain.
        try {
            await this.#authService.onAuthStateChange((event) => {
                if (["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) this.#render();
            });
        } catch {
            // Layanan akun gagal dimuat; navbar tamu dari #render() sudah cukup.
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
        this.#root.replaceChildren();
        if (user) {
            await this.#renderSignedIn(user);
        } else {
            this.#renderGuest();
        }
    }

    #configureNavigation() {
        const brand = document.querySelector(".site-header .brand");
        if (brand) brand.href = URLS.dashboard;

        const links = document.querySelectorAll(".site-header .main-nav .nav-link");
        const destinations = [
            { label: "Home", href: URLS.dashboard },
            { label: "Lokasi Penukaran", href: URLS.location },
            { label: "Marketplace", href: URLS.marketplace },
        ];
        const currentPath = window.location.pathname.toLowerCase();
        let activeIndex = -1;
        if (currentPath.includes("/lokasi/")) {
            activeIndex = 1;
        } else if (currentPath.includes("/marketplace/")) {
            activeIndex = 2;
        } else if (currentPath.endsWith("/dashboard/index.html") || currentPath === "/") {
            activeIndex = 0;
        }

        links.forEach((link, index) => {
            const destination = destinations[index];
            if (!destination) return;
            link.href = destination.href;
            link.textContent = destination.label;
            if (index === activeIndex) {
                link.setAttribute("aria-current", "page");
            } else {
                link.removeAttribute("aria-current");
            }
        });
    }

    #renderGuest() {
        delete this.#root.dataset.signedIn;
        this.#root.append(
            this.#link(URLS.login, "Masuk", "login-link text-white hover:opacity-[0.84]"),
            this.#link(
                URLS.register,
                "Daftar",
                "inline-flex min-h-10 items-center justify-center rounded-[999px] bg-white px-[21px] text-deep hover:opacity-[0.84] mobile:min-h-8 mobile:px-[11px] tiny:min-h-[29px] tiny:px-2",
            ),
        );
    }

    async #renderSignedIn(user) {
        this.#root.dataset.signedIn = "true";
        const avatarUrl = await this.#storage.getPublicUrl(STORAGE_BUCKETS.avatars, user.avatarPath).catch(() => null);

        const trigger = this.#element("button", "inline-flex cursor-pointer items-center gap-2.5 rounded-[999px] p-0 text-white hover:opacity-90");
        trigger.type = "button";
        trigger.setAttribute("aria-label", `Menu akun ${user.displayName}`);
        trigger.setAttribute("aria-expanded", "false");
        trigger.setAttribute("aria-haspopup", "true");
        trigger.append(
            this.#avatar(user, avatarUrl, "h-10 w-10 text-[13px] mobile:h-[34px] mobile:w-[34px] mobile:text-[11px]"),
            this.#element("span", "profile-name max-w-[150px] truncate text-[14px] font-bold mobile:hidden", user.displayName),
        );

        const dropdown = this.#element(
            "div",
            "absolute right-0 top-[calc(100%+12px)] z-30 w-[min(260px,calc(100vw-32px))] overflow-hidden rounded-[12px] border border-[#E1E8DC] bg-white text-ink shadow-[0_16px_36px_rgba(38,50,56,0.18)] [&[hidden]]:hidden",
        );
        dropdown.hidden = true;

        const header = this.#element("div", "grid gap-0.5 border-b border-[#E1E8DC] px-4 py-3.5");
        header.append(
            this.#element("strong", "truncate text-[14px] text-ink", user.displayName),
            this.#element("span", "text-[12px] font-medium text-[#5B6661]", user.isAdmin ? "Admin LetCycle" : "Pembeli dan Penjual"),
        );

        const menu = this.#element("nav", "grid py-1.5");
        menu.setAttribute("aria-label", "Menu akun");
        const unread = await new NotificationService().unreadCount().catch(() => 0);
        menu.append(this.#menuItem(URLS.account, "Akun Saya", ICONS.user));
        menu.append(this.#menuItem(URLS.orders, "Pesanan Saya", ICONS.clipboard));
        menu.append(this.#menuItem(URLS.notifications, "Notifikasi", ICONS.bell, unread ? String(unread) : ""));
        menu.append(this.#menuItem(
            user.shopActive ? URLS.sellerProducts : URLS.openShop,
            "Toko Saya",
            ICONS.shop,
            user.shopActive ? "Penjual" : "Buka",
        ));
        if (user.isAdmin) menu.append(this.#menuItem(URLS.admin, "Panel Admin", ICONS.shield));

        const footer = this.#element("div", "border-t border-[#E1E8DC] py-1.5");
        const message = this.#element("p", "px-4 text-[11px] text-[#A94442] empty:hidden");
        message.setAttribute("aria-live", "polite");
        const logout = this.#element("button", "flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[14px] font-semibold text-ink hover:bg-soft disabled:cursor-wait");
        logout.type = "button";
        logout.append(this.#icon(ICONS.logout), this.#element("span", "", "Log Out"));
        logout.addEventListener("click", () => this.#logout(logout, message));
        footer.append(message, logout);

        dropdown.append(header, menu, footer);
        trigger.addEventListener("click", () => {
            dropdown.hidden = !dropdown.hidden;
            trigger.setAttribute("aria-expanded", String(!dropdown.hidden));
        });
        this.#closeOnOutsideClick = (event) => {
            if (!this.#root.contains(event.target)) {
                dropdown.hidden = true;
                trigger.setAttribute("aria-expanded", "false");
            }
        };
        document.addEventListener("click", this.#closeOnOutsideClick);

        this.#root.append(this.#modePill(user), await this.#cartLink(), trigger, dropdown);
    }

    /** Logout: signOut() lalu kembali ke beranda sebagai tamu. */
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

    /** Pill "Mode Pembeli / Mode Penjual" (desain): menunjukkan mode halaman sekarang, klik untuk berganti. */
    #modePill(user) {
        const path = window.location.pathname.toLowerCase();
        const admin = path.includes("/adminpanel/");
        const seller = path.includes("/seller/");
        const target = admin ? URLS.dashboard : seller ? URLS.account : (user.shopActive ? URLS.sellerProducts : URLS.openShop);
        const label = admin ? "Panel Admin" : seller ? "Mode Penjual" : "Mode Pembeli";
        const pill = this.#link(target, "", "inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[999px] bg-white/15 px-3 text-[12px] font-bold text-white hover:bg-white/25 lg-down:hidden");
        pill.title = admin ? "Kembali ke beranda" : seller ? "Pindah ke mode pembeli" : "Pindah ke mode penjual";
        pill.append(this.#icon(admin ? ICONS.shield : seller ? ICONS.shop : ICONS.cart), this.#element("span", "", label));
        pill.querySelector("svg").setAttribute("class", "h-4 w-4 shrink-0 text-white");
        return pill;
    }

    /** Ikon keranjang + jumlah barang (tabel cart_items); diperbarui saat event letcycle:cart-updated. */
    async #cartLink() {
        const link = this.#link(URLS.cart, "", "relative grid h-10 w-10 place-items-center rounded-full text-white hover:bg-white/15");
        link.setAttribute("aria-label", "Keranjang");
        const cartIcon = this.#icon(ICONS.cart);
        cartIcon.setAttribute("class", "h-[22px] w-[22px] text-white");
        const badge = this.#element("span", "absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#E08E5A] px-1 text-[11px] font-bold text-white empty:hidden");
        link.append(cartIcon, badge);
        const refresh = async () => {
            const count = await new CartService().count().catch(() => 0);
            badge.textContent = count ? String(Math.min(count, 99)) : "";
            link.setAttribute("aria-label", count ? `Keranjang, ${count} barang` : "Keranjang");
        };
        await refresh();
        if (!this.#cartListener) {
            this.#cartListener = () => this.#render();
            window.addEventListener("letcycle:cart-updated", this.#cartListener);
        }
        return link;
    }

    #avatar(user, url, sizeClass) {
        const base = `grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-white/90 font-extrabold shadow-[0_3px_10px_rgba(38,50,56,0.18)] ${sizeClass}`;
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
        const span = this.#element("span", `${base} bg-[#E8F0E2] text-teal`, user.initials);
        span.setAttribute("aria-hidden", "true");
        return span;
    }

    #menuItem(href, label, icon, badge = "") {
        const link = this.#link(href, "", "flex items-center gap-3 px-4 py-2.5 text-[14px] font-semibold text-ink hover:bg-soft");
        link.append(this.#icon(icon), this.#element("span", "flex-1", label));
        if (badge) link.append(this.#element("span", "rounded-[999px] bg-soft px-2 py-0.5 text-[11px] font-bold text-[#2F6A38]", badge));
        return link;
    }

    #icon(paths) {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", "h-[18px] w-[18px] shrink-0 text-[#5B6661]");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "2");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");
        svg.innerHTML = paths; // ikon statis dari konstanta di atas, bukan data pengguna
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
