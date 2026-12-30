import { AdminFinanceService } from "../../../Dashboard/src/services/AdminFinanceService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el } from "../../../shared/utils/dom.js";
import { number } from "../../../shared/utils/format.js";
import { chipWithNote, dataTable, searchBox, twoLine } from "./AdminShared.js";

const STATUS = {
    active: { label: "Kurir aktif", tone: "green" },
    inactive: { label: "Nonaktif", tone: "gray" },
    none: { label: "Bukan kurir", tone: "gray" },
};

/** Kurir LetCycle: cari pengguna, aktifkan / nonaktifkan (RPC admin_set_courier). Tugasnya dikerjakan di mobile. */
class CouriersPage {
    #kit = new PageKit();
    #finance = new AdminFinanceService();
    #list = el("div");
    #search = "";
    #request = 0;

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "couriers" }))) return;
        this.#kit.body.append(searchBox("Cari nama, username, atau email", (value) => {
            this.#search = value;
            this.#load();
        }), el("p", "lc-hint", "Tanpa pencarian, daftar ini berisi semua kurir. Cari pengguna untuk menambah kurir baru. Mode Kurir utamanya ada di aplikasi mobile; versi web hanya untuk uji coba."), this.#list);
        await this.#load();
    }

    async #load() {
        const request = ++this.#request;
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const rows = await this.#finance.couriers(this.#search);
            if (request !== this.#request) return; // sudah ada pencarian yang lebih baru
            if (!rows.length) {
                this.#list.replaceChildren(this.#search
                    ? PageKit.empty("Pengguna tidak ditemukan.", "Coba nama, username, atau email lain.")
                    : PageKit.empty("Belum ada kurir.", "Cari pengguna di atas, lalu jadikan kurir."));
                return;
            }
            this.#list.replaceChildren(dataTable(["Pengguna", "Status", "Tugas selesai", "Aksi"], rows.map((row) => [
                twoLine(row.name, row.email),
                chipWithNote(StatusChip.create(row.isActive ? "active" : row.isCourier ? "inactive" : "none", STATUS), row.suspended ? "Akun ditangguhkan" : ""),
                number(row.tasksDone),
                this.#toggle(row),
            ])));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            if (request === this.#request) this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #toggle(row) {
        const activate = !row.isActive;
        const control = button(activate ? "Jadikan kurir" : "Nonaktifkan", activate ? "primary" : "danger", { size: "sm" });
        control.addEventListener("click", async () => {
            const confirmed = await ConfirmDialog.open({
                title: activate ? `Jadikan ${row.name} kurir?` : `Nonaktifkan ${row.name}?`,
                message: activate
                    ? "Akun ini akan menerima notifikasi tugas jemput dan bisa membuka Mode Kurir di aplikasi mobile (di web hanya untuk uji coba)."
                    : "Akun ini tidak menerima tugas baru, dan tidak bisa memperbarui tugas yang sedang berjalan.",
                confirmLabel: activate ? "Jadikan kurir" : "Nonaktifkan",
                danger: !activate,
            });
            if (!confirmed) return;
            control.disabled = true;
            try {
                await this.#finance.setCourier(row.id, activate);
                toast.show(activate ? `${row.name} sekarang kurir aktif.` : `${row.name} dinonaktifkan sebagai kurir.`);
                await this.#load();
            } catch (error) {
                await this.#kit.fail(error);
                control.disabled = false;
            }
        });
        return control;
    }
}

new CouriersPage().init();
