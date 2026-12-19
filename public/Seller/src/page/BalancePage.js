import { SellerService } from "../../../Dashboard/src/services/SellerService.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el } from "../../../shared/utils/dom.js";
import { formatDateTime, rupiah } from "../../../shared/utils/format.js";
import { sellerBadges, statCard } from "./SellerShared.js";

/** Saldo dan Penarikan (simulasi): RPC seller_balance() & request_withdrawal(). */
class BalancePage {
    #kit = new PageKit();
    #seller = new SellerService();
    #balance = null;
    #stats = el("div", "grid grid-cols-3 gap-4 md-down:grid-cols-1");
    #history = el("div", "lc-card overflow-x-auto");

    async init() {
        if (!(await this.#kit.start({ access: "shop", mode: "seller", active: "balance" }))) return;
        const withdraw = button("Tarik Saldo", "primary", { icon: "wallet" });
        withdraw.addEventListener("click", () => this.#withdraw());
        this.#kit.actions.append(withdraw);
        const historyTitle = el("h2", "lc-section-title", "Riwayat penarikan");
        this.#kit.body.append(this.#stats, historyTitle, this.#history);
        sellerBadges(this.#kit);
        await this.#load();
    }

    async #load() {
        this.#stats.replaceChildren(PageKit.loading(1));
        this.#history.replaceChildren();
        try {
            const [balance, withdrawals] = await Promise.all([this.#seller.balance(), this.#seller.withdrawals()]);
            this.#balance = balance;
            this.#stats.replaceChildren(
                statCard({ label: "Saldo tersedia", value: rupiah(balance.available), note: "Dari pesanan selesai", iconName: "wallet", tone: "green" }),
                statCard({ label: "Saldo tertahan", value: rupiah(balance.on_hold), note: "Pesanan belum selesai", iconName: "truck", tone: "yellow" }),
                statCard({ label: "Total ditarik", value: rupiah(balance.withdrawn), iconName: "check", tone: "teal" }),
            );
            if (!withdrawals.length) {
                this.#history.replaceChildren(el("p", "lc-empty", "Belum ada penarikan."));
                return;
            }
            const table = el("table", "lc-table min-w-[560px]");
            const head = el("tr");
            for (const label of ["Tanggal", "Bank", "Rekening", "Jumlah", "Status"]) head.append(el("th", "", label, { scope: "col" }));
            const thead = el("thead");
            thead.append(head);
            const tbody = el("tbody");
            for (const row of withdrawals) {
                const tr = el("tr");
                tr.append(el("td", "", formatDateTime(row.created_at)), el("td", "", row.bank_name), el("td", "font-mono", row.account_masked),
                    el("td", "font-bold", rupiah(row.amount)), el("td", "text-[#2F6A38] font-semibold", "Diproses (simulasi)"));
                tbody.append(tr);
            }
            table.append(thead, tbody);
            this.#history.replaceChildren(table);
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#stats.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    async #withdraw() {
        const available = this.#balance?.available ?? 0;
        const saved = await FormDialog.open({
            title: "Tarik saldo",
            description: `Saldo tersedia ${rupiah(available)}. Minimal Rp10.000. Penarikan disimulasikan, tidak ada transfer sungguhan.`,
            fields: [
                { name: "amount", label: "Jumlah (Rp)", type: "number", required: true, min: 10000, step: 1000, placeholder: "50000" },
                { name: "bank", label: "Bank", type: "select", value: "BCA", options: ["BCA", "BNI", "BRI", "Mandiri", "BSI", "DANA", "OVO", "GoPay"].map((value) => ({ value, label: value })) },
                { name: "account", label: "Nomor rekening / e-wallet", required: true, maxlength: 20, hint: "Hanya 4 digit terakhir yang disimpan." },
            ],
            submitLabel: "Tarik",
            onSubmit: async (values) => {
                const amount = Number(values.amount);
                const errors = {};
                if (!Number.isInteger(amount) || amount < 10000) errors.amount = "Jumlah minimal Rp10.000 (angka bulat).";
                else if (amount > available) errors.amount = "Melebihi saldo tersedia.";
                if (!/^[0-9 -]{6,24}$/.test(values.account)) errors.account = "Nomor rekening 6–20 digit.";
                if (Object.keys(errors).length) throw fieldErrors(errors);
                await this.#seller.requestWithdrawal(amount, values.bank, values.account);
            },
        });
        if (saved) {
            toast.show("Penarikan diproses (simulasi).");
            await this.#load();
        }
    }
}

new BalancePage().init();
