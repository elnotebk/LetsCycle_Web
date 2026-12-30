import { AdminFinanceService } from "../../../Dashboard/src/services/AdminFinanceService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { copyText } from "../../../shared/utils/clipboard.js";
import { button, el } from "../../../shared/utils/dom.js";
import { formatDateTime, rupiah } from "../../../shared/utils/format.js";
import { actionGroup, chipWithNote, dataTable, twoLine } from "./AdminShared.js";

const STATUS = {
    paid: { label: "Sudah ditransfer", tone: "green" },
    rejected: { label: "Ditolak", tone: "red" },
    old: { label: "Simulasi lama", tone: "gray" },
};

/** Penarikan: admin mentransfer SENDIRI di luar aplikasi, lalu mencatat referensinya di sini, atau menolak. */
class WithdrawalsAdminPage {
    #kit = new PageKit();
    #finance = new AdminFinanceService();
    #tab = "requested";
    #list = el("div");

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "withdrawals" }))) return;
        this.#kit.body.append(PageKit.tabs([{ key: "requested", label: "Menunggu" }, { key: "done", label: "Selesai" }], this.#tab, (key) => {
            this.#tab = key;
            this.#load();
        }, "Status penarikan"), this.#list);
        await this.#load();
    }

    async #load() {
        const tab = this.#tab;
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const rows = await this.#finance.withdrawals(tab);
            if (tab !== this.#tab) return; // tab sudah diganti selagi memuat
            if (tab === "requested") await this.#kit.refreshSidebar({ withdrawals: rows.length });
            if (!rows.length) {
                this.#list.replaceChildren(tab === "requested"
                    ? PageKit.empty("Tidak ada penarikan yang menunggu.", "Permintaan baru dari penjual akan muncul di sini.")
                    : PageKit.empty("Belum ada penarikan yang selesai."));
                return;
            }
            this.#list.replaceChildren(tab === "requested" ? this.#waiting(rows) : this.#done(rows));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            if (tab === this.#tab) this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #waiting(rows) {
        return dataTable(["Penjual", "Jumlah", "Rekening tujuan", "Diajukan", "Aksi"], rows.map((row) => [
            twoLine(row.shopName, `${row.sellerName} · ${row.email}`),
            twoLine(rupiah(row.amount), row.sandbox ? "MODE UJI, jangan transfer uang asli" : ""),
            this.#account(row),
            formatDateTime(row.createdAt),
            actionGroup(this.#action("Sudah Ditransfer", "primary", () => this.#pay(row)), this.#action("Tolak", "danger", () => this.#reject(row))),
        ]), { minWidth: "min-w-[860px]" });
    }

    #done(rows) {
        return dataTable(["Penjual", "Jumlah", "Rekening tujuan", "Status", "Diproses"], rows.map((row) => [
            twoLine(row.shopName, `${row.sellerName} · ${row.email}`),
            rupiah(row.amount),
            twoLine(`${row.bank} ${row.accountMasked}`, row.accountHolder ? `a.n. ${row.accountHolder}` : ""),
            row.status === "rejected"
                ? chipWithNote(StatusChip.create("rejected", STATUS), `Alasan: ${row.rejectReason ?? "-"}`)
                : this.#paidStatus(row),
            formatDateTime(row.processedAt ?? row.createdAt),
        ]), { minWidth: "min-w-[760px]" });
    }

    #paidStatus(row) {
        const box = el("div", "grid justify-items-start gap-1");
        box.append(StatusChip.create(row.status, STATUS));
        if (row.reference) box.append(el("span", "text-[12px] text-[#5B6661] [overflow-wrap:anywhere]", `Referensi: ${row.reference}`));
        return box;
    }

    #account(row) {
        const box = el("div", "grid justify-items-start gap-1.5");
        box.append(twoLine(`${row.bank} ${row.accountNumber ?? row.accountMasked}`, row.accountHolder ? `a.n. ${row.accountHolder}` : "Nama pemilik tidak diisi"));
        if (row.accountNumber) {
            const copy = button("Salin nomor", "secondary", { size: "sm" });
            copy.addEventListener("click", async () => {
                try {
                    await copyText(row.accountNumber);
                    toast.show("Nomor rekening disalin.");
                } catch (error) {
                    toast.show(error.message, "error");
                }
            });
            box.append(copy);
        }
        return box;
    }

    #action(label, variant, handler) {
        const control = button(label, variant, { size: "sm" });
        control.addEventListener("click", handler);
        return control;
    }

    #pay(row) {
        const target = `${row.bank} ${row.accountNumber ?? row.accountMasked}`;
        return this.#process({
            title: "Catat transfer",
            description: `${rupiah(row.amount)} ke ${target}${row.accountHolder ? ` a.n. ${row.accountHolder}` : ""}.\nTransfer dulu lewat bank atau e-wallet, lalu isi nomor referensinya.`,
            field: { name: "reference", label: "Nomor referensi transfer", required: true, maxlength: 60 },
            minimum: [3, "Nomor referensi minimal 3 karakter."],
            submitLabel: "Sudah Ditransfer",
            confirm: { title: "Uangnya sudah ditransfer?", message: `Pastikan ${rupiah(row.amount)} sudah kamu transfer ke ${target}. Ini tidak bisa dibatalkan.`, confirmLabel: "Ya, sudah", danger: false },
            send: (value) => this.#finance.markPaid(row.id, value),
            success: "Penarikan dicatat sudah ditransfer. Penjual diberi tahu.",
        });
    }

    #reject(row) {
        return this.#process({
            title: "Tolak penarikan",
            description: `${rupiah(row.amount)} dari ${row.shopName}. Saldonya dikembalikan ke penjual.`,
            field: { name: "reason", label: "Alasan penolakan", type: "textarea", required: true, maxlength: 300, hint: "Dikirim ke penjual." },
            minimum: [5, "Alasan minimal 5 karakter."],
            submitLabel: "Tolak",
            danger: true,
            confirm: { title: "Tolak penarikan ini?", message: `Saldo ${rupiah(row.amount)} dikembalikan ke ${row.shopName}. Ini tidak bisa dibatalkan.`, confirmLabel: "Ya, tolak" },
            send: (value) => this.#finance.reject(row.id, value),
            success: "Penarikan ditolak. Saldo penjual dikembalikan.",
        });
    }

    /** Isian wajib -> konfirmasi -> RPC. Bila konfirmasi dibatalkan, isian tetap terbuka. */
    async #process({ title, description, field, minimum: [length, message], submitLabel, danger = false, confirm, send, success }) {
        const done = await FormDialog.open({
            title, description, fields: [field], submitLabel, danger,
            onSubmit: async (values) => {
                const value = values[field.name];
                if (value.length < length) throw fieldErrors({ [field.name]: message });
                if (!(await ConfirmDialog.open(confirm))) throw new Error("Belum diproses.");
                await send(value);
            },
        });
        if (done) toast.show(success);
        await this.#load(); // juga setelah batal/gagal: mungkin sudah diproses admin lain
    }
}

new WithdrawalsAdminPage().init();
