import { AdminService } from "../../../Dashboard/src/services/AdminService.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, linkButton } from "../../../shared/utils/dom.js";
import { formatDate } from "../../../shared/utils/format.js";
import { actionGroup, dataTable, searchBox, twoLine } from "./AdminShared.js";

const STATUS = { active: { label: "Aktif", tone: "green" }, suspended: { label: "Ditangguhkan", tone: "red" } };
const ROLE = { admin: { label: "admin", tone: "teal" }, user: { label: "user", tone: "gray" } };

/** Kelola Pengguna: cari, lihat role, tangguhkan / aktifkan (RPC admin_set_user_status, tercatat di log). */
class UsersPage {
    #kit = new PageKit();
    #admin = new AdminService();
    #list = el("div");
    /** ?q= datang dari kotak cari di header admin. */
    #search = (new URLSearchParams(window.location.search).get("q") ?? "").trim().slice(0, 60);
    #request = 0;

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "users" }))) return;
        const tools = el("div", "flex flex-wrap gap-3");
        tools.append(searchBox("Cari nama, username, atau email", (value) => {
            this.#search = value;
            this.#load();
        }, this.#search));
        const headerSearch = document.getElementById("site-search");
        if (headerSearch) headerSearch.value = this.#search;
        this.#kit.body.append(tools, el("p", "lc-hint", "Role diubah lewat SQL (app_metadata.role); halaman ini hanya menampilkannya."), this.#list);
        await this.#load();
    }

    async #load() {
        const request = ++this.#request; // jawaban pencarian lama yang terlambat diabaikan
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const users = await this.#admin.listUsers(this.#search);
            if (request !== this.#request) return;
            if (!users.length) {
                this.#list.replaceChildren(PageKit.empty("Pengguna tidak ditemukan.", "Coba nama, username, atau email lain."));
                return;
            }
            this.#list.replaceChildren(dataTable(["Pengguna", "Role", "Toko", "Status", "Bergabung", "Aksi"], users.map((user) => [
                twoLine(`${user.full_name} (@${user.username ?? "-"})`, user.email),
                StatusChip.create(user.role, ROLE),
                user.shop_active ? twoLine(user.shop_name ?? "-", "Toko aktif") : el("span", "text-[#5B6661]", "Belum buka toko"),
                StatusChip.create(user.status, STATUS),
                formatDate(user.created_at),
                actionGroup(
                    user.shop_active ? linkButton("Lihat Toko", new URL(`../../../Marketplace/index.html?toko=${user.id}`, import.meta.url).href, "secondary", { size: "sm" }) : null,
                    user.id === this.#kit.user.id ? null : this.#toggle(user),
                ),
            ])));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            if (request === this.#request) this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #toggle(user) {
        const suspending = user.status === "active";
        const control = button(suspending ? "Tangguhkan" : "Aktifkan", suspending ? "danger" : "primary", { size: "sm" });
        control.addEventListener("click", async () => {
            const done = await FormDialog.open({
                title: suspending ? `Tangguhkan ${user.full_name}?` : `Aktifkan ${user.full_name}?`,
                description: suspending
                    ? "Akun yang ditangguhkan tidak bisa menambah/mengubah produk atau checkout. Pengguna menerima notifikasi."
                    : "Akun dapat kembali berjualan dan berbelanja.",
                fields: suspending ? [{ name: "reason", label: "Alasan", type: "textarea", required: true, maxlength: 300 }] : [],
                submitLabel: suspending ? "Tangguhkan" : "Aktifkan",
                danger: suspending,
                onSubmit: async (values) => {
                    if (suspending && values.reason.length < 5) throw fieldErrors({ reason: "Alasan minimal 5 karakter." });
                    await this.#admin.setUserStatus(user.id, suspending ? "suspended" : "active", values.reason ?? "");
                },
            });
            if (done) {
                toast.show(suspending ? "Akun ditangguhkan." : "Akun diaktifkan.");
                await this.#load();
            }
        });
        return control;
    }
}

new UsersPage().init();
