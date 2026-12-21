import { SellerService } from "../../../Dashboard/src/services/SellerService.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el } from "../../../shared/utils/dom.js";
import { formatDateTime, rupiah } from "../../../shared/utils/format.js";
import { sellerBadges, statCard } from "./SellerShared.js";

const BANKS = ["BCA", "BNI", "BRI", "Mandiri", "BSI", "DANA", "OVO", "GoPay"];

/** Saldo dan Penarikan (simulasi): RPC seller_balance() & request_withdrawal(). */
class BalancePage {
    #kit = new PageKit();
    #seller = new SellerService();
    #balance = null;
    #stats = el("div", "grid grid-cols-3 gap-4 md-down:grid-cols-1");
    #history = el("div", "lc-card overflow-x-auto");

    async init() {
        if (!(await this.#kit.start({ access: "shop", section: "shop", active: "balance" }))) return;
        const row = el("div", "grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-start gap-5 lg-down:grid-cols-1");
        const historyColumn = el("section", "grid gap-3", "", { "aria-labelledby": "history-title" });
        historyColumn.append(el("h2", "lc-section-title", "Riwayat penarikan", { id: "history-title" }), this.#history);
        row.append(this.#form(), historyColumn);
        this.#kit.body.append(this.#stats, row);
        sellerBadges(this.#kit);
        await this.#load();
    }

    /** Form "Tarik saldo" (desain: langsung di halaman, bukan dialog). Validasi sama seperti sebelumnya. */
    #form() {
        const form = el("form", "lc-card lc-card-body grid gap-4", "", { novalidate: true, "aria-labelledby": "withdraw-title" });
        form.append(el("h2", "lc-section-title", "Tarik saldo", { id: "withdraw-title" }));
        const field = (id, label, control, hint = "") => {
            const wrapper = el("div", "lc-field");
            wrapper.append(el("label", "lc-label", label, { for: id }), control);
            if (hint) wrapper.append(el("span", "lc-hint", hint));
            wrapper.append(el("span", "lc-field-error", "", { "data-field-error": control.name ?? control.querySelector("input")?.name }));
            return wrapper;
        };
        const amountGroup = el("div", "flex");
        amountGroup.append(
            el("span", "grid place-items-center rounded-l-[12px] border border-r-0 border-[#E1E8DC] bg-white px-3.5 text-[13px] font-bold text-[#5B6661]", "Rp", { "aria-hidden": "true" }),
            el("input", "lc-input rounded-l-none", "", { id: "withdraw-amount", name: "amount", type: "number", min: 10000, step: 1000, inputmode: "numeric", placeholder: "50000", required: true }),
        );
        amountGroup.name = "amount";
        const bank = el("select", "lc-input", "", { id: "withdraw-bank", name: "bank" });
        for (const name of BANKS) bank.append(new Option(name === "BCA" ? "Bank BCA" : name, name));
        const account = el("input", "lc-input", "", { id: "withdraw-account", name: "account", maxlength: 20, inputmode: "numeric", required: true });
        form.append(
            field("withdraw-amount", "Jumlah (Rp)", amountGroup, "Jumlah minimal Rp10.000 (angka bulat)."),
            field("withdraw-bank", "Rekening", bank),
            field("withdraw-account", "Nomor rekening / e-wallet", account, "Hanya 4 digit terakhir yang disimpan."),
        );
        const status = el("p", "rounded-[12px] bg-[#FDF1EF] px-4 py-3 text-[13px] font-semibold text-[#C0392B] empty:hidden", "", { role: "alert" });
        const submit = el("button", "lc-btn-primary w-full", "Tarik Saldo", { type: "submit" });
        form.append(status, submit);

        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            status.textContent = "";
            const amount = Number(form.elements.amount.value);
            const accountValue = String(form.elements.account.value).trim();
            const available = this.#balance?.available ?? 0;
            const errors = {};
            if (!Number.isInteger(amount) || amount < 10000) errors.amount = "Jumlah minimal Rp10.000 (angka bulat).";
            else if (amount > available) errors.amount = "Melebihi saldo tersedia.";
            if (!/^[0-9 -]{6,24}$/.test(accountValue)) errors.account = "Nomor rekening 6–20 digit.";
            form.querySelectorAll("[data-field-error]").forEach((node) => {
                node.textContent = errors[node.dataset.fieldError] ?? "";
                const input = form.elements[node.dataset.fieldError];
                input?.setAttribute?.("aria-invalid", String(Boolean(errors[node.dataset.fieldError])));
            });
            if (Object.keys(errors).length) return;
            submit.disabled = true;
            submit.textContent = "Memproses...";
            try {
                await this.#seller.requestWithdrawal(amount, form.elements.bank.value, accountValue);
                toast.show("Penarikan diproses (simulasi).");
                form.reset();
                await this.#load();
            } catch (error) {
                if (await this.#kit.guard.handleApiError(error)) return;
                status.textContent = error.message;
            } finally {
                submit.disabled = false;
                submit.textContent = "Tarik Saldo";
            }
        });
        return form;
    }

    async #load() {
        this.#stats.replaceChildren(PageKit.loading(1));
        this.#history.replaceChildren();
        try {
            const [balance, withdrawals] = await Promise.all([this.#seller.balance(), this.#seller.withdrawals()]);
            this.#balance = balance;
            this.#stats.replaceChildren(
                statCard({ label: "Saldo tersedia", value: rupiah(balance.available), note: "Dari pesanan selesai", highlight: true }),
                statCard({ label: "Saldo tertahan", value: rupiah(balance.on_hold), note: "Pesanan belum selesai", iconName: "truck", tone: "yellow" }),
                statCard({ label: "Total ditarik", value: rupiah(balance.withdrawn), note: "Sejak toko dibuka", iconName: "wallet", tone: "green" }),
            );
            if (!withdrawals.length) {
                this.#history.replaceChildren(el("p", "lc-empty", "Belum ada penarikan."));
                return;
            }
            const table = el("table", "lc-table min-w-[520px]");
            const head = el("tr");
            for (const label of ["Tanggal", "Rekening", "Jumlah", "Status"]) head.append(el("th", "", label, { scope: "col" }));
            const thead = el("thead");
            thead.append(head);
            const tbody = el("tbody");
            for (const row of withdrawals) {
                const tr = el("tr");
                const statusCell = el("td");
                statusCell.append(el("span", "lc-chip bg-[#E3EEF0] text-teal", "Diproses (simulasi)"));
                tr.append(el("td", "", formatDateTime(row.created_at)), el("td", "", `${row.bank_name} ${row.account_masked.replace(/\*/g, "•")}`),
                    el("td", "font-bold", rupiah(row.amount)), statusCell);
                tbody.append(tr);
            }
            table.append(thead, tbody);
            this.#history.replaceChildren(table);
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#stats.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }
}

new BalancePage().init();
