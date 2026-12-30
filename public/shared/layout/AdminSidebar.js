import { AuthService } from "../../Dashboard/src/services/AuthService.js";
import { Flash } from "../components/Flash.js";
import { el, icon } from "../utils/dom.js";
import { NARROW, foldable, menuLink, redraw } from "./sideMenu.js";

const page = (path) => new URL(path, import.meta.url).href;

const admin = (file) => page(`../../AdminPanel/${file}.html`);

const HOME = { key: "home", label: "Beranda admin", href: admin("index"), icon: "grid" };
/** Menu panel admin per kelompok (13 halaman bersama Beranda admin). */
const GROUPS = [
    { key: "finance", group: "Keuangan & Pengiriman", items: [
        { key: "withdrawals", label: "Penarikan", href: admin("penarikan"), icon: "wallet" },
        { key: "revenue", label: "Pendapatan", href: admin("pendapatan"), icon: "chart" },
        { key: "fees", label: "Tarif & Biaya", href: admin("tarif"), icon: "tag" },
        { key: "couriers", label: "Kurir", href: admin("kurir"), icon: "truck" },
    ] },
    { key: "moderation", group: "Moderasi", items: [
        { key: "users", label: "Kelola Pengguna", href: admin("pengguna"), icon: "users" },
        { key: "products", label: "Moderasi Produk", href: admin("produk"), icon: "box" },
        { key: "orders", label: "Pesanan & Sengketa", href: admin("pesanan"), icon: "clipboard" },
    ] },
    { key: "content", group: "Konten", items: [
        { key: "news", label: "Berita Lingkungan", href: admin("berita"), icon: "news" },
        { key: "tps", label: "Lokasi TPS", href: admin("tps"), icon: "pin" },
        { key: "categories", label: "Kategori & Harga", href: admin("kategori"), icon: "tag" },
    ] },
    { key: "reports", group: "Laporan & Log", items: [
        { key: "reports", label: "Laporan", href: admin("laporan"), icon: "file" },
        { key: "logs", label: "Log Aktivitas", href: admin("log"), icon: "list" },
    ] },
];

/** Pilihan buka/tutup bertahan walau menu digambar ulang (mis. saat angkanya berubah). */
const state = { open: null, draw: () => {} };
NARROW.addEventListener("change", () => state.draw());

/**
 * Menu samping admin. Kelompok halaman yang dibuka otomatis terbuka; di Beranda admin,
 * kelompok yang punya antrean kerja (keuangan dan moderasi) yang terbuka.
 * Di layar <=900px menjadi baris pil yang bisa digeser.
 */
export class AdminSidebar {
    #root;

    constructor(root = document.querySelector("[data-account-sidebar]")) {
        this.#root = root;
    }

    render(user, { active, badges = {} }) {
        if (!this.#root) return;
        state.open ??= active === "home"
            ? { finance: true, moderation: true }
            : { [GROUPS.find(({ items }) => items.some((item) => item.key === active))?.key]: true };
        state.draw = () => this.#draw(user, active, badges);
        state.draw();
    }

    #draw(user, active, badges) {
        const card = el("div", "lc-card min-w-0 p-3 tablet:grid tablet:grid-cols-[minmax(0,1fr)] tablet:gap-2 tablet:p-4");
        const head = el("div", "flex min-w-0 items-center gap-3 p-1.5 tablet:p-0");
        const badge = el("span", "grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#3F3A8C] text-white");
        badge.append(icon("shield", "h-[22px] w-[22px]"));
        const text = el("div", "min-w-0 leading-[1.35]");
        text.append(el("strong", "block truncate text-[15px] text-ink", user.nama), el("span", "text-[12px] font-semibold text-[#3F3A8C]", "Admin"));
        head.append(badge, text);
        card.append(head);

        const link = (item) => menuLink(item, { active, count: badges[item.key], word: "menunggu" });
        if (!NARROW.matches) {
            const home = el("nav", "pb-2 pt-2", "", { id: "menu-admin-home", "aria-label": "Beranda" });
            home.append(link(HOME));
            card.append(home);
        }
        GROUPS.forEach(({ key, group, items }, index) => {
            const nav = el("nav", "grid gap-1 pb-2 tablet:flex tablet:overflow-x-auto tablet:pb-1", "", { id: `menu-admin-${key}`, "aria-label": group });
            nav.append(...items.map(link));
            if (NARROW.matches) {
                if (index === 0) nav.prepend(link(HOME));
                card.append(nav);
                return;
            }
            const section = el("div", "border-t border-[#E1E8DC] py-1");
            section.append(...foldable({
                key, open: state.open, nav, word: "menunggu", className: "min-h-[44px] px-3",
                heading: [el("span", "min-w-0 flex-1 text-[13px] font-bold text-[#5B6661]", group)],
                total: items.reduce((sum, item) => sum + (badges[item.key] || 0), 0),
            }));
            card.append(section);
        });
        redraw(this.#root, [card, this.#logout()]);
    }

    #logout() {
        const logout = el("button", "lc-btn-danger w-full", "", { type: "button", dataset: { menuKey: "logout" } });
        logout.append(icon("logout", "h-4 w-4"), document.createTextNode("Keluar"));
        logout.addEventListener("click", async () => {
            logout.disabled = true;
            AuthService.signingOut = true;
            try {
                await new AuthService().logout();
                Flash.set("Kamu sudah keluar.");
                window.location.assign(page("../../Dashboard/index.html"));
            } catch {
                AuthService.signingOut = false;
                logout.disabled = false;
            }
        });
        return logout;
    }
}
