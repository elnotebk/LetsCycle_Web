import { AdminService } from "../../../Dashboard/src/services/AdminService.js";
import { statCard } from "../../../Seller/src/page/SellerShared.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el, linkButton } from "../../../shared/utils/dom.js";
import { formatDateTime, number, rupiah } from "../../../shared/utils/format.js";

/** Statistik platform (beranda admin). Padanan Laravel: Route::middleware(['auth:api', 'role:admin']). */
class AdminHomePage {
    #kit = new PageKit();
    #admin = new AdminService();

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "home" }))) return;
        const stats = el("div", "grid grid-cols-3 gap-4 lg-down:grid-cols-2 sm-down:grid-cols-1");
        stats.append(PageKit.loading(1));
        this.#kit.body.append(stats);
        try {
            const [data, logs] = await Promise.all([this.#admin.stats(), this.#admin.logs(6)]);
            await this.#kit.refreshSidebar({ orders: data.pendingReturns });
            stats.replaceChildren(
                statCard({ label: "Pengguna terdaftar", value: number(data.users), note: `${data.suspended} ditangguhkan`, iconName: "users", tone: "teal" }),
                statCard({ label: "Toko aktif", value: number(data.activeShops), iconName: "shop", tone: "green" }),
                statCard({ label: "Produk aktif", value: number(data.activeProducts), note: "Tampil di Marketplace", iconName: "box", tone: "green" }),
                statCard({ label: "Pesanan bulan ini", value: number(data.ordersThisMonth), iconName: "clipboard", tone: "purple" }),
                statCard({ label: "GMV bulan ini", value: rupiah(data.gmvThisMonth), note: "Pesanan dibayar, belum dibatalkan", iconName: "chart", tone: "green" }),
                statCard({ label: "Sengketa menunggu", value: number(data.pendingReturns), note: "Pengajuan pengembalian", iconName: "alert", tone: data.pendingReturns ? "red" : "yellow" }),
            );

            const recent = el("section", "lc-card lc-card-body grid gap-3");
            const head = el("div", "flex flex-wrap items-center justify-between gap-3");
            head.append(el("h2", "lc-section-title", "Aktivitas admin terbaru"), linkButton("Lihat semua log", new URL("../../log.html", import.meta.url).href, "secondary", { size: "sm" }));
            recent.append(head);
            if (!logs.length) recent.append(el("p", "text-[14px] text-[#5B6661]", "Belum ada aktivitas."));
            for (const log of logs) {
                const row = el("p", "flex flex-wrap justify-between gap-2 border-t border-[#E1E8DC] pt-2.5 text-[14px]");
                row.append(el("span", "text-ink", `${log.profiles?.full_name ?? "Admin"} · ${log.action} · ${log.target_table} #${log.target_id ?? "-"}`), el("span", "text-[12px] text-[#5B6661]", formatDateTime(log.created_at)));
                recent.append(row);
            }
            this.#kit.body.append(recent);
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            stats.replaceChildren(PageKit.error(error.message, () => window.location.reload()));
        }
    }
}

new AdminHomePage().init();
