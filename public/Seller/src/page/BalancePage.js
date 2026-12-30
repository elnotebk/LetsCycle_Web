import { SellerService } from "../../../Dashboard/src/services/SellerService.js";
import { ShippingService } from "../../../Dashboard/src/services/ShippingService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { sandboxRibbon } from "../../../shared/components/SandboxRibbon.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el } from "../../../shared/utils/dom.js";
import { formatDateTime, rupiah } from "../../../shared/utils/format.js";
import { sellerBadges, statCard } from "./SellerShared.js";

const BANKS = ["BCA", "BNI", "BRI", "Mandiri", "BSI", "DANA", "OVO", "GoPay"];

const SANDBOX_TEXT = "MODE UJI, tidak ada uang yang ditransfer";
const STATUS = {
    requested: { label: "Menunggu transfer", tone: "yellow" },
    paid: { label: "Sudah ditransfer", tone: "green" },
    rejected: { label: "Ditolak", tone: "red" },
    old: { label: "Simulasi lama", tone: "gray" },
};
/** Data sebelum ada transfer sungguhan: status 'processed' atau lingkungan 'dummy'. */
const statusOf = (row) => (row.status === "processed" || row.payment_environment === "dummy" ? "old" : row.status);

/** Saldo dan Penarikan: RPC seller_balance() & request_withdrawal(); admin mentransfer secara manual. */
class BalancePage {
    #kit = new PageKit();
    #seller = new SellerService();
    #balance = null;
    #sandbox = false;
    #ribbon = el("div", "grid empty:hidden");
    #stats = el("div", "grid grid-cols-3 gap-4 md-down:grid-cols-1");
    #history = el("div", "lc-card overflow-x-auto", "", { role: "region", tabindex: "0", "aria-labelledby": "history-title" });

    async init() {
        if (!(await this.#kit.start({ access: "shop", section: "shop", active: "balance" }))) return;
        const row = el("div", "grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-start gap-5 lg-down:grid-cols-1");
        const historyColumn = el("section", "grid gap-3", "", { "aria-labelledby": "history-title" });
        historyColumn.append(el("h2", "lc-section-title", "Riwayat penarikan", { id: "history-title" }), this.#history);
        row.append(this.#form(), historyColumn);
        this.#kit.body.append(this.#ribbon, this.#stats, row);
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
        const holder = el("input", "lc-input", "", { id: "withdraw-holder", name: "holder", maxlength: 80, autocomplete: "name" });
        form.append(
            field("withdraw-amount", "Jumlah (Rp)", amountGroup, "Jumlah minimal Rp10.000 (angka bulat)."),
            field("withdraw-bank", "Rekening", bank),
            field("withdraw-account", "Nomor rekening / e-wallet", account, "Nomor lengkap hanya bisa dibaca admin untuk mentransfer."),
            field("withdraw-holder", "Nama pemilik rekening (tidak wajib)", holder, "Sesuai buku tabungan, agar admin bisa mencocokkan."),
        );
        const status = el("p", "rounded-[12px] bg-[#FDF1EF] px-4 py-3 text-[13px] font-semibold text-[#C0392B] empty:hidden", "", { role: "alert" });
        const submit = el("button", "lc-btn-primary w-full", "Tarik Saldo", { type: "submit" });
        form.append(status, submit);

        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            status.textContent = "";
            const amount = Number(form.elements.amount.value);
            const accountValue = String(form.elements.account.value).trim();
            const holderValue = String(form.elements.holder.value).trim();
            const available = this.#balance?.available ?? 0;
            const errors = {};
            if (!Number.isInteger(amount) || amount < 10000) errors.amount = "Jumlah minimal Rp10.000 (angka bulat).";
            else if (amount > available) errors.amount = "Melebihi saldo tersedia.";
            const digits = accountValue.replace(/\D/g, "");
            if (!/^[0-9 -]+$/.test(accountValue) || digits.length < 6 || digits.length > 20) errors.account = "Nomor rekening 6–20 digit.";
            if (holderValue && holderValue.length < 2) errors.holder = "Nama pemilik minimal 2 karakter, atau kosongkan.";
            form.querySelectorAll("[data-field-error]").forEach((node) => {
                node.textContent = errors[node.dataset.fieldError] ?? "";
                const input = form.elements[node.dataset.fieldError];
                input?.setAttribute?.("aria-invalid", String(Boolean(errors[node.dataset.fieldError])));
            });
            if (Object.keys(errors).length) return;
            const bankName = form.elements.bank.value;
            const ok = await ConfirmDialog.open({
                title: "Ajukan penarikan?",
                message: `${rupiah(amount)} ke ${bankName} ****${digits.slice(-4)}. Saldo langsung dicadangkan, lalu admin LetCycle mentransfer secara manual.${this.#sandbox ? ` ${SANDBOX_TEXT}.` : ""}`,
                confirmLabel: "Ajukan",
                danger: false,
            });
            if (!ok) return;
            submit.disabled = true;
            submit.textContent = "Memproses...";
            try {
                await this.#seller.requestWithdrawal({ amount, bank: bankName, account: digits, holder: holderValue });
                toast.show("Penarikan diajukan. Menunggu transfer oleh admin.");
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
            const [balance, withdrawals, settings] = await Promise.all([this.#seller.balance(), this.#seller.withdrawals(), new ShippingService().settings()]);
            this.#balance = balance;
            this.#sandbox = settings.sandbox;
            this.#ribbon.replaceChildren(...(settings.sandbox ? [sandboxRibbon(SANDBOX_TEXT)] : []));
            this.#stats.replaceChildren(
                statCard({ label: "Saldo tersedia", value: rupiah(balance.available), note: "Pesanan selesai, setelah biaya admin", highlight: true }),
                statCard({ label: "Saldo tertahan", value: rupiah(balance.on_hold), note: "Pesanan belum selesai, setelah biaya admin", iconName: "truck", tone: "yellow" }),
                statCard({ label: "Total ditarik", value: rupiah(balance.withdrawn), note: "Sudah ditransfer admin", iconName: "wallet", tone: "green" }),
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
                const status = statusOf(row);
                const statusCell = el("td", "min-w-[180px]");
                statusCell.append(StatusChip.create(status, STATUS));
                const detail = status === "paid" && row.reference ? `Referensi: ${row.reference}`
                    : status === "rejected" && row.reject_reason ? `Alasan: ${row.reject_reason}` : "";
                if (detail) statusCell.append(el("p", "mt-1 text-[12px] text-[#5B6661] [overflow-wrap:anywhere]", detail));
                tr.append(el("td", "", formatDateTime(row.created_at)), el("td", "", `${row.bank_name} ${row.account_masked.replace(/\*/g, "•")}`),
                    el("td", `font-bold ${status === "rejected" ? "text-[#5B6661] line-through" : ""}`, rupiah(row.amount)), statusCell);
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
