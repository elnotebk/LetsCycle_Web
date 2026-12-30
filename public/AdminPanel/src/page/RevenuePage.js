import { AdminFinanceService } from "../../../Dashboard/src/services/AdminFinanceService.js";
import { sandboxRibbon } from "../../../shared/components/SandboxRibbon.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el } from "../../../shared/utils/dom.js";
import { number, rupiah } from "../../../shared/utils/format.js";

const PERIODS = { today: "Hari ini", "7_days": "7 hari terakhir", month: "Bulan ini", all: "Semua" };

/** Pendapatan LetCycle dari pesanan selesai (RPC admin_revenue_split). Ongkir dipisah karena bukan keuntungan. */
class RevenuePage {
    #kit = new PageKit();
    #content = el("div", "grid gap-5");

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "revenue" }))) return;
        this.#kit.body.append(this.#content);
        await this.#load();
    }

    async #load() {
        this.#content.replaceChildren(PageKit.loading(2));
        try {
            const rows = await new AdminFinanceService().revenue();
            if (!rows.length) {
                this.#content.replaceChildren(PageKit.empty("Belum ada data pendapatan."));
                return;
            }
            const grid = el("div", "grid grid-cols-2 gap-5 md-down:grid-cols-1");
            grid.append(...rows.map((row) => this.#card(row)));
            this.#content.replaceChildren(
                ...(rows[0].sandbox ? [sandboxRibbon("MODE UJI — angka berasal dari pembayaran simulasi, bukan uang sungguhan.")] : []),
                grid,
                el("p", "lc-hint", "Hanya pesanan yang sudah diterima pembeli. Pesanan batal atau dikembalikan tidak menghasilkan pendapatan."),
            );
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#content.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #card(row) {
        const card = el("section", "lc-card lc-card-body grid content-start gap-4", "", { "data-period": row.period });
        const head = el("div", "grid gap-1");
        head.append(el("h2", "lc-section-title", PERIODS[row.period] ?? row.period),
            el("p", "font-serif text-[clamp(32px,3vw,44px)] leading-none text-teal [overflow-wrap:anywhere]", rupiah(row.sellerFee + row.buyerFee)),
            el("p", "text-[12px] text-[#5B6661]", "Total pendapatan LetCycle"));
        const list = el("dl", "grid gap-2 border-t border-[#E1E8DC] pt-4 text-[14px]");
        for (const [label, value] of [
            ["Biaya admin penjual", rupiah(row.sellerFee)],
            ["Biaya layanan pembeli", rupiah(row.buyerFee)],
            ["Pesanan selesai", number(row.completedOrders)],
        ]) list.append(this.#row(label, value));
        const shipping = el("div", "grid gap-1 rounded-[14px] bg-paper p-4 text-[14px]");
        const amount = el("dl");
        amount.append(this.#row("Ongkir terkumpul", rupiah(row.shippingCollected)));
        shipping.append(amount, el("p", "text-[12px] text-[#5B6661]", "Untuk biaya pengiriman, bukan keuntungan."));
        card.append(head, list, shipping);
        return card;
    }

    #row(label, value) {
        const row = el("div", "flex justify-between gap-4");
        row.append(el("dt", "text-[#5B6661]", label), el("dd", "shrink-0 font-bold text-ink", value));
        return row;
    }
}

new RevenuePage().init();
