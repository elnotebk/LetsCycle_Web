import { AdminService } from "../../../Dashboard/src/services/AdminService.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el } from "../../../shared/utils/dom.js";
import { formatDateTime } from "../../../shared/utils/format.js";
import { dataTable, twoLine } from "./AdminShared.js";

const ACTIONS = {
    insert: "Menambah", update: "Mengubah", delete: "Menghapus",
    suspend_user: "Menangguhkan akun", activate_user: "Mengaktifkan akun",
    takedown_product: "Menurunkan produk", restore_product: "Memulihkan produk",
    approve_return: "Menyetujui pengembalian", reject_return: "Menolak pengembalian",
    withdrawal_paid: "Mencatat transfer penarikan", withdrawal_rejected: "Menolak penarikan", update_fees: "Mengubah tarif & biaya",
    activate_courier: "Mengaktifkan kurir", deactivate_courier: "Menonaktifkan kurir",
};

/** Log Aktivitas admin (tabel admin_logs, diisi trigger & fungsi RPC; hanya admin yang bisa membaca). */
class LogsPage {
    #kit = new PageKit();

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "logs" }))) return;
        const list = el("div");
        list.append(PageKit.loading(2));
        this.#kit.body.append(list);
        try {
            const logs = await new AdminService().logs(200);
            list.replaceChildren(dataTable(["Waktu", "Admin", "Aksi", "Target", "Detail"], logs.map((log) => [
                formatDateTime(log.created_at),
                log.profiles?.full_name ?? "Admin",
                ACTIONS[log.action] ?? log.action,
                twoLine(log.target_table, log.target_id ? `#${log.target_id}` : ""),
                el("span", "text-[12px] text-[#5B6661] [overflow-wrap:anywhere]", Object.entries(log.detail ?? {}).filter(([, value]) => value).map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : value}`).join(" · ") || "-"),
            ]), { minWidth: "min-w-[760px]" }));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            list.replaceChildren(PageKit.error(error.message, () => window.location.reload()));
        }
    }
}

new LogsPage().init();
