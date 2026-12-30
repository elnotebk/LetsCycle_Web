import { AdminFinanceService } from "../../../Dashboard/src/services/AdminFinanceService.js";
import { AdminService } from "../../../Dashboard/src/services/AdminService.js";
import { statCard } from "../../../Seller/src/page/SellerShared.js";
import { sandboxRibbon } from "../../../shared/components/SandboxRibbon.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el, linkButton } from "../../../shared/utils/dom.js";
import { formatDateTime, number, rupiah, timeAgo } from "../../../shared/utils/format.js";
import { countUp, rise } from "../../../shared/utils/motion.js";
import { logSentence } from "./AdminShared.js";

const TASK_LIMIT = 5;
const LOG_LIMIT = 5;
const TASK = { withdrawal: { label: "Penarikan", tone: "green" }, return: { label: "Sengketa", tone: "red" } };
const url = (file) => new URL(`../../${file}.html`, import.meta.url).href;

/** Beranda admin. Padanan Laravel: Route::middleware(['auth:api', 'role:admin']). Tiap bagian dimuat sendiri. */
class AdminHomePage {
    #kit = new PageKit();
    #admin = new AdminService();
    #finance = new AdminFinanceService();

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "home" }))) return;
        this.#kit.setSubtitle("Ringkasan LetCycle bulan ini.");
        this.#kit.actions.append(linkButton("Unduh laporan", url("laporan"), "secondary", { icon: "file" }));
        const [ribbon, tasks, stats, revenue, logs] = [el("div", "empty:hidden"), el("div", "min-w-0"), el("div", "min-w-0"), el("div", "grid min-w-0"), el("div", "grid min-w-0")];
        const row = el("div", "grid grid-cols-2 gap-5 lg-down:grid-cols-1");
        row.append(revenue, logs);
        this.#kit.body.append(ribbon, tasks, stats, row);
        rise(tasks, revenue, logs);

        // Jumlah seluruhnya; daftar di bawah hanya memuat yang terlama.
        const waiting = async () => {
            const [withdrawals, returns] = await Promise.all([this.#finance.waitingWithdrawals(), this.#finance.waitingReturns()]);
            return { withdrawals, returns };
        };
        this.#kit.section(tasks, async () => ({ items: await this.#finance.waitingTasks(TASK_LIMIT), ...(await waiting()) }), (data) => this.#tasks(data));
        this.#kit.section(stats, async () => ({ ...(await this.#admin.stats()), ...(await waiting()) }), (data) => this.#stats(data));
        this.#kit.section(revenue, () => this.#finance.revenue(), (rows) => {
            const month = rows.find((item) => item.period === "month");
            ribbon.replaceChildren(...(month?.sandbox ? [sandboxRibbon("MODE UJI — angka berasal dari pembayaran simulasi, bukan uang sungguhan.")] : []));
            return this.#revenue(month);
        });
        this.#kit.section(logs, () => this.#admin.logs(LOG_LIMIT), (rows) => this.#logs(rows));
    }

    #tasks({ items, withdrawals, returns }) {
        const total = withdrawals + returns;
        this.#kit.setSubtitle(total ? `${number(total)} hal perlu kamu tangani.` : "Tidak ada yang menunggu.");
        const card = el("section", "lc-card lc-card-body grid", "", { "aria-labelledby": "tasks-title" });
        card.append(el("h2", "lc-section-title pb-4", "Perlu ditangani", { id: "tasks-title" }));
        if (!items.length) {
            card.append(el("p", "border-t border-[#E1E8DC] py-6 text-[14px] text-[#5B6661]", "Semua sudah beres"));
            return card;
        }
        const list = el("ul", "grid");
        for (const item of items) {
            const isReturn = item.type === "return";
            const row = el("li", "grid grid-cols-[96px_minmax(0,1fr)_auto] items-center gap-4 border-t border-[#E1E8DC] py-3 sm-down:grid-cols-[minmax(0,1fr)_auto]");
            const chip = el("div", "sm-down:col-span-full");
            chip.append(StatusChip.create(item.type, TASK));
            const text = el("div", "min-w-0");
            text.append(
                el("p", "text-[14px] font-bold text-ink [overflow-wrap:anywhere]", isReturn ? `Pesanan ${item.code} · ${item.reason ?? "tanpa alasan"}` : `${item.shopName} · ${rupiah(item.amount)}`),
                el("p", "text-[13px] text-[#5B6661]", `${isReturn ? "Pembeli mengajukan pengembalian" : "Menunggu transfer sejak"} ${timeAgo(item.since)}`),
            );
            const action = linkButton(isReturn ? "Tinjau" : "Proses", url(isReturn ? "pesanan" : "penarikan"), "secondary", { size: "sm" });
            action.setAttribute("aria-label", isReturn ? `Tinjau sengketa ${item.code}` : `Proses penarikan ${item.shopName}`);
            row.append(chip, text, action);
            list.append(row);
        }
        card.append(list);
        if (total > items.length) {
            const more = el("p", "border-t border-[#E1E8DC] pt-3 text-[13px] text-[#5B6661]", `Menampilkan ${items.length} yang terlama dari ${number(total)}. `);
            more.append(el("a", "font-bold text-[#2F6A38] hover:underline", "Semua penarikan", { href: url("penarikan") }), document.createTextNode(" · "),
                el("a", "font-bold text-[#2F6A38] hover:underline", "Semua sengketa", { href: url("pesanan") }));
            card.append(more);
        }
        return card;
    }

    #stats(data) {
        const cards = [
            { label: "Pengguna", value: data.users, note: `${number(data.suspended)} ditangguhkan`, href: url("pengguna") },
            { label: "Toko aktif", value: data.activeShops, note: `${number(data.activeProducts)} produk aktif`, href: url("produk") },
            { label: "Pesanan bulan ini", value: data.ordersThisMonth, note: `${number(data.returns)} sengketa menunggu`, href: url("pesanan") },
            { label: "Nilai transaksi bulan ini", value: data.gmvThisMonth, note: "Pesanan yang sudah dibayar", format: rupiah, href: url("laporan") },
        ].map(({ value, format = number, ...card }) => {
            const element = statCard({ ...card, value: "" });
            countUp(element.querySelector("[data-stat-value]"), value, format);
            return element;
        });
        rise(...cards);
        const grid = el("div", "grid grid-cols-4 gap-4 xl-down:grid-cols-2 phone:grid-cols-1");
        grid.append(...cards);
        return grid;
    }

    /** Pendapatan = biaya admin penjual + biaya layanan pembeli; ongkir tidak ikut dijumlahkan. */
    #revenue(month) {
        const { sellerFee = 0, buyerFee = 0, shippingCollected = 0 } = month ?? {};
        const total = sellerFee + buyerFee;
        const card = el("section", "grid content-start gap-4 rounded-[20px] bg-[linear-gradient(135deg,#174A4A,#2F6A38)] p-6 text-white mobile:p-[18px]", "", { "aria-labelledby": "revenue-title" });
        const amount = el("p", "font-serif text-[clamp(40px,4vw,56px)] leading-none [overflow-wrap:anywhere]");
        countUp(amount, total, rupiah);
        card.append(el("h2", "text-[14px] font-semibold text-white/85", "Pendapatan LetCycle bulan ini", { id: "revenue-title" }), amount);
        const parts = [{ label: "Biaya admin penjual", value: sellerFee, color: "bg-lime" }, { label: "Biaya layanan pembeli", value: buyerFee, color: "bg-white/50" }];
        if (total) {
            const bar = el("div", "lc-grow flex h-2.5 w-full gap-[3px] overflow-hidden rounded-full", "", { "aria-hidden": "true" });
            for (const part of parts.filter((item) => item.value > 0)) {
                const segment = el("span", `h-full min-w-[4px] ${part.color}`);
                segment.style.width = `${(part.value / total) * 100}%`;
                bar.append(segment);
            }
            card.append(bar);
        }
        const list = el("dl", "flex flex-wrap gap-x-8 gap-y-3");
        for (const part of parts) {
            const group = el("div");
            const term = el("dt", "flex items-center gap-1.5 text-[12px] text-white/85");
            term.append(el("span", `h-2 w-2 rounded-full ${part.color}`, "", { "aria-hidden": "true" }), document.createTextNode(part.label));
            group.append(term, el("dd", "text-[17px] font-bold", rupiah(part.value)));
            list.append(group);
        }
        card.append(list, el("p", "text-[13px] text-white/85", `Ongkir ${rupiah(shippingCollected)} dicatat terpisah, bukan keuntungan.`),
            el("a", "inline-flex min-h-[44px] w-fit items-center rounded-full bg-white px-5 text-[14px] font-bold text-teal hover:bg-[#F5F7F2]", "Rincian pendapatan →", { href: url("pendapatan") }));
        return card;
    }

    #logs(rows) {
        const card = el("section", "lc-card lc-card-body grid content-start", "", { "aria-labelledby": "logs-title" });
        const head = el("div", "flex items-center justify-between gap-3 pb-2");
        head.append(el("h2", "lc-section-title", "Aktivitas admin", { id: "logs-title" }),
            el("a", "inline-flex min-h-[44px] items-center text-[14px] font-bold text-[#2F6A38] hover:underline", "Semua log", { href: url("log") }));
        card.append(head);
        if (!rows.length) {
            card.append(el("p", "border-t border-[#E1E8DC] py-6 text-[14px] text-[#5B6661]", "Belum ada aktivitas."));
            return card;
        }
        const list = el("ul", "grid");
        for (const log of rows) {
            const row = el("li", "flex items-start justify-between gap-4 border-t border-[#E1E8DC] py-2.5");
            const text = el("div", "min-w-0");
            text.append(el("p", "text-[14px] text-ink [overflow-wrap:anywhere]", logSentence(log)), el("p", "text-[12px] text-[#5B6661] [overflow-wrap:anywhere]", log.profiles?.full_name ?? "Admin"));
            row.append(text, el("time", "shrink-0 text-[12px] leading-[1.9] text-[#5B6661]", timeAgo(log.created_at), { datetime: log.created_at, title: formatDateTime(log.created_at) }));
            list.append(row);
        }
        card.append(list);
        return card;
    }
}

new AdminHomePage().init();
