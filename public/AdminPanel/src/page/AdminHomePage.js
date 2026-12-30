import { AdminFinanceService } from "../../../Dashboard/src/services/AdminFinanceService.js";
import { AdminService } from "../../../Dashboard/src/services/AdminService.js";
import { statCard } from "../../../Seller/src/page/SellerShared.js";
import { ADMIN_MENU } from "../../../shared/layout/AdminSidebar.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el, icon, linkButton } from "../../../shared/utils/dom.js";
import { formatDateTime, number, rupiah } from "../../../shared/utils/format.js";

/** Statistik platform (beranda admin). Padanan Laravel: Route::middleware(['auth:api', 'role:admin']). */
class AdminHomePage {
    #kit = new PageKit();
    #admin = new AdminService();

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "home" }))) return;
        this.#kit.actions.append(linkButton("Unduh laporan", new URL("../../laporan.html", import.meta.url).href, "primary", { icon: "file" }));
        const stats = el("div", "grid grid-cols-3 gap-4 lg-down:grid-cols-2 sm-down:grid-cols-1");
        stats.append(PageKit.loading(1));
        this.#kit.body.append(stats);
        try {
            const [data, logs, waiting] = await Promise.all([this.#admin.stats(), this.#admin.logs(6), new AdminFinanceService().waitingWithdrawals().catch(() => 0)]);
            await this.#kit.refreshSidebar({ orders: data.pendingReturns });
            stats.replaceChildren(
                statCard({ label: "Pengguna terdaftar", value: number(data.users), note: `${data.suspended} ditangguhkan`, iconName: "users", tone: "teal" }),
                statCard({ label: "Toko aktif", value: number(data.activeShops), iconName: "shop", tone: "green" }),
                statCard({ label: "Produk aktif", value: number(data.activeProducts), note: "Tampil di Marketplace", iconName: "box", tone: "green" }),
                statCard({ label: "Pesanan bulan ini", value: number(data.ordersThisMonth), iconName: "clipboard", tone: "purple" }),
                statCard({ label: "GMV bulan ini", value: rupiah(data.gmvThisMonth), note: "Pesanan dibayar, belum dibatalkan", iconName: "chart", tone: "green" }),
                statCard({ label: "Sengketa menunggu", value: number(data.pendingReturns), note: "Pengajuan pengembalian", iconName: "alert", tone: data.pendingReturns ? "red" : "yellow" }),
            );

            this.#kit.body.append(manageGrid(data, waiting));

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

const DESCRIPTIONS = {
    home: ["Ringkasan pengguna, toko, produk, pesanan, GMV, dan sengketa.", "Halaman ini"],
    reports: ["Ekspor data pesanan dan produk ke CSV.", "Buka laporan"],
    logs: ["Jejak audit setiap tindakan admin: siapa, apa, dan kapan.", "Lihat log"],
    users: ["Cari pengguna, lihat role, tangguhkan atau aktifkan kembali akun.", "Kelola"],
    products: ["Turunkan produk yang melanggar beserta alasannya, atau pulihkan.", "Moderasi"],
    orders: ["Pantau semua pesanan, putuskan retur, dan beri catatan admin.", "Lihat pesanan"],
    withdrawals: ["Transfer saldo penjual, catat referensinya, atau tolak dengan alasan.", "Proses penarikan"],
    revenue: ["Biaya admin dan biaya layanan per periode, terpisah dari ongkir.", "Lihat pendapatan"],
    fees: ["Ubah tarif ongkir per kg, biaya admin, dan biaya layanan.", "Atur tarif"],
    couriers: ["Cari pengguna, lalu aktifkan atau nonaktifkan sebagai kurir.", "Kelola kurir"],
    news: ["Tulis, simpan draft, dan terbitkan berita yang tampil di Beranda.", "Tulis berita"],
    tps: ["Tambah TPS dan bank sampah: alamat, koordinat, jam buka, jenis sampah.", "Kelola lokasi"],
    categories: ["Atur jenis sampah, harga per kg, dan kategori produk Marketplace.", "Atur harga"],
};

/** "Yang bisa kamu kelola": pintasan ke semua menu admin, dikelompokkan seperti sidebar. */
function manageGrid(data, waiting) {
    const section = el("section", "lc-card lc-card-body grid gap-5", "", { "aria-labelledby": "manage-title" });
    section.append(el("h2", "font-serif text-[clamp(28px,3vw,36px)] font-normal leading-none text-teal", "Yang bisa kamu kelola", { id: "manage-title" }));
    for (const { group, items } of ADMIN_MENU) {
        const block = el("div", "grid gap-3");
        block.append(el("p", "text-[11px] font-bold uppercase tracking-[0.14em] text-[#5B6661]", group));
        const grid = el("div", "grid grid-cols-3 gap-3 lg-down:grid-cols-2 phone:grid-cols-1");
        for (const item of items) {
            const [text, cta] = DESCRIPTIONS[item.key] ?? ["", "Buka"];
            const card = el("a", "flex gap-3 rounded-[16px] border border-[#E1E8DC] bg-white p-4 transition-colors hover:border-[#C9D8C2] hover:bg-[#FAFBF8]", "", { href: item.href });
            const badge = el("span", "lc-stat-icon h-10 w-10 bg-[#E8F0E2] text-[#2F6A38]");
            badge.append(icon(item.icon, "h-[18px] w-[18px]"));
            const body = el("span", "grid gap-1");
            const label = item.key === "orders" && data.pendingReturns ? `${data.pendingReturns} sengketa`
                : item.key === "withdrawals" && waiting ? `${waiting} menunggu` : cta;
            body.append(el("strong", "text-[15px] text-ink", item.label), el("span", "text-[13px] leading-[1.5] text-[#5B6661]", text), el("span", "text-[13px] font-bold text-[#2F6A38]", `${label} →`));
            card.append(badge, body);
            grid.append(card);
        }
        block.append(grid);
        section.append(block);
    }
    return section;
}

new AdminHomePage().init();
