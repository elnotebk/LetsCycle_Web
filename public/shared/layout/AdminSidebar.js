import { AuthService } from "../../Dashboard/src/services/AuthService.js";
import { Flash } from "../components/Flash.js";
import { el, icon } from "../utils/dom.js";

const page = (path) => new URL(path, import.meta.url).href;

/** Menu panel admin per kelompok. */
export const ADMIN_MENU = [
    { group: "Pemantauan", items: [
        { key: "home", label: "Statistik", href: page("../../AdminPanel/index.html"), icon: "chart" },
        { key: "reports", label: "Laporan", href: page("../../AdminPanel/laporan.html"), icon: "file" },
        { key: "logs", label: "Log Aktivitas", href: page("../../AdminPanel/log.html"), icon: "list" },
    ] },
    { group: "Moderasi", items: [
        { key: "users", label: "Kelola Pengguna", href: page("../../AdminPanel/pengguna.html"), icon: "users" },
        { key: "products", label: "Moderasi Produk", href: page("../../AdminPanel/produk.html"), icon: "box" },
        { key: "orders", label: "Pesanan & Sengketa", href: page("../../AdminPanel/pesanan.html"), icon: "clipboard" },
    ] },
    { group: "Keuangan & Pengiriman", items: [
        { key: "withdrawals", label: "Penarikan", href: page("../../AdminPanel/penarikan.html"), icon: "wallet" },
        { key: "revenue", label: "Pendapatan", href: page("../../AdminPanel/pendapatan.html"), icon: "chart" },
        { key: "fees", label: "Tarif & Biaya", href: page("../../AdminPanel/tarif.html"), icon: "tag" },
        { key: "couriers", label: "Kurir", href: page("../../AdminPanel/kurir.html"), icon: "truck" },
    ] },
    { group: "Konten", items: [
        { key: "news", label: "Berita Lingkungan", href: page("../../AdminPanel/berita.html"), icon: "news" },
        { key: "tps", label: "Lokasi TPS", href: page("../../AdminPanel/tps.html"), icon: "pin" },
        { key: "categories", label: "Kategori & Harga", href: page("../../AdminPanel/kategori.html"), icon: "tag" },
    ] },
];

export class AdminSidebar {
    #root;

    constructor(root = document.querySelector("[data-account-sidebar]")) {
        this.#root = root;
    }

    render(user, { active, badges = {} }) {
        if (!this.#root) return;
        const card = el("div", "lc-card grid gap-4 p-4");
        const head = el("div", "flex items-center gap-3");
        const badge = el("span", "grid h-12 w-12 shrink-0 place-items-center rounded-[12px] bg-[#3F3A8C] text-white");
        badge.append(icon("shield", "h-6 w-6"));
        const text = el("div", "min-w-0");
        text.append(el("strong", "block truncate text-[15px] text-ink", user.displayName), el("span", "text-[12px] font-semibold text-[#3F3A8C]", "Admin LetCycle"));
        head.append(badge, text);
        card.append(head);

        for (const { group, items } of ADMIN_MENU) {
            const section = el("nav", "grid gap-1 tablet:flex tablet:overflow-x-auto tablet:pb-1", "", { "aria-label": group });
            section.append(el("p", "px-3 pb-1 pt-1 tablet:hidden text-[11px] font-bold uppercase tracking-[0.14em] text-[#5B6661]", group));
            for (const item of items) {
                const isActive = item.key === active;
                const link = el("a", `flex min-h-[42px] items-center gap-3 rounded-[12px] border-l-[3px] px-3 text-[14px] font-semibold tablet:shrink-0 tablet:whitespace-nowrap tablet:rounded-full tablet:border tablet:px-4 ${isActive ? "border-primary bg-[#E8F0E2] text-[#2F6A38] tablet:border-[#C9D8C2]" : "border-transparent text-ink hover:bg-[#F5F7F2] tablet:border-[#E1E8DC] tablet:bg-white"}`, "", { href: item.href, "aria-current": isActive ? "page" : null });
                link.append(icon(item.icon), el("span", "flex-1", item.label));
                if (badges[item.key]) link.append(el("span", "grid h-6 min-w-6 place-items-center rounded-[999px] bg-[#C0392B] px-1.5 text-[12px] font-bold text-white", String(badges[item.key]), { "aria-label": `${badges[item.key]} menunggu` }));
                section.append(link);
            }
            card.append(section);
        }
        const logout = el("button", "lc-btn-danger w-full", "", { type: "button" });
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
        this.#root.replaceChildren(card, logout);
    }
}
