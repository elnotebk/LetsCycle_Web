import { AuthGuard } from "../../Dashboard/src/services/AuthGuard.js";
import { AdminFinanceService } from "../../Dashboard/src/services/AdminFinanceService.js";
import { toast } from "../components/ToastComponent.js";
import { el, revealPage, showGuardError } from "../utils/dom.js";
import { AccountSidebar } from "./AccountSidebar.js";
import { AdminSidebar } from "./AdminSidebar.js";

/**
 * Kerangka bersama halaman Akun / Toko / Admin:
 *   guard (login / toko aktif / admin) -> sidebar -> tampilkan isi.
 * Halaman cukup menulis isi di [data-page-body] dan tombol di [data-page-actions].
 */
export class PageKit {
    guard = new AuthGuard();
    user = null;
    #sidebar;
    #badges = {};

    /**
     * @param {{ access: "auth"|"shop"|"admin", section?: "account"|"shop", active: string }} options
     * @returns {Promise<boolean>} false bila halaman sedang dialihkan atau gagal dimuat
     */
    async start({ access, section = "account", active }) {
        try {
            if (access === "admin") this.user = await this.guard.requireRole("admin");
            else if (access === "shop") this.user = await this.guard.requireActiveShop();
            else this.user = await this.guard.requireAuth();
            if (!this.user) return false;

            this.#sidebar = { access, section, active };
            if (access === "admin") {
                await this.refreshAdminCounts();
            } else {
                await this.refreshSidebar();
            }
        } catch (error) {
            if (await this.guard.handleApiError(error)) return false;
            showGuardError(error.message);
            return false;
        }
        revealPage();
        return true;
    }

    /** Menggambar ulang sidebar (mis. setelah badge atau menu aktif berubah). */
    async refreshSidebar(badges = {}, menu = {}) {
        this.#sidebar = { ...this.#sidebar, ...menu };
        this.#badges = { ...this.#badges, ...badges };
        const { access, section, active } = this.#sidebar;
        if (access === "admin") new AdminSidebar().render(this.user, { active, badges: this.#badges });
        else await new AccountSidebar().render(this.user, { section, active, badges: this.#badges });
    }

    /** Jumlah penarikan dan sengketa yang menunggu, sama di semua halaman admin; yang gagal dibaca tidak ditampilkan. */
    async refreshAdminCounts() {
        const finance = new AdminFinanceService();
        const [withdrawals, orders] = await Promise.all([finance.waitingWithdrawals().catch(() => 0), finance.waitingReturns().catch(() => 0)]);
        await this.refreshSidebar({ withdrawals, orders });
    }

    get body() {
        return document.querySelector("[data-page-body]");
    }

    get actions() {
        return document.querySelector("[data-page-actions]");
    }

    setSubtitle(text) {
        const subtitle = document.querySelector("[data-page-subtitle]");
        if (subtitle) subtitle.textContent = text;
    }

    /** Galat dari aksi: 401 -> login (sesi berakhir); lainnya -> toast merah. */
    async fail(error) {
        if (await this.guard.handleApiError(error)) return;
        toast.show(error?.message ?? "Terjadi kesalahan.", "error");
    }

    /** Satu bagian halaman yang dimuat sendiri: kerangka, lalu isi, atau galat + Coba lagi. */
    async section(box, load, render) {
        box.replaceChildren(PageKit.loading(1));
        try {
            const content = render(await load());
            box.replaceChildren(...[content].flat().filter(Boolean));
        } catch (error) {
            if (await this.guard.handleApiError(error)) return;
            box.replaceChildren(PageKit.error(error.message, () => this.section(box, load, render)));
        }
    }

    /** Kotak status untuk daftar: memuat (kerangka), kosong, atau galat + Coba lagi. */
    static loading(rows = 3) {
        const wrapper = el("div", "grid gap-3", "", { "aria-busy": "true", "aria-label": "Memuat data" });
        for (let index = 0; index < rows; index++) {
            const card = el("div", "lc-card grid gap-3 p-5");
            card.append(el("div", "h-4 w-1/3 animate-pulse rounded bg-[#ECEFEA]"), el("div", "h-4 w-2/3 animate-pulse rounded bg-[#ECEFEA]"));
            wrapper.append(card);
        }
        return wrapper;
    }

    static empty(title, text = "", action = null) {
        const box = el("div", "lc-card lc-empty grid justify-items-center gap-2");
        box.append(el("p", "text-[16px] font-bold text-ink", title));
        if (text) box.append(el("p", "max-w-[420px] text-[13px] text-[#5B6661]", text));
        if (action) box.append(action);
        return box;
    }

    static error(message, onRetry) {
        const box = el("div", "lc-card lc-empty grid justify-items-center gap-3", "", { role: "alert" });
        box.append(el("p", "text-[15px] font-semibold text-[#8F342F]", message));
        const retry = el("button", "lc-btn-secondary", "Coba lagi", { type: "button" });
        retry.addEventListener("click", onRetry);
        box.append(retry);
        return box;
    }

    /** Tab bergaya desain; onSelect(key) dipanggil saat tab dipilih. */
    static tabs(items, selected, onSelect, label = "Filter") {
        const bar = el("div", "lc-tabs", "", { role: "tablist", "aria-label": label });
        const buttons = items.map(({ key, label: text }) => {
            const tab = el("button", "lc-tab", text, { type: "button", role: "tab", "aria-selected": String(key === selected), dataset: { key } });
            tab.addEventListener("click", () => {
                buttons.forEach((other) => other.setAttribute("aria-selected", String(other === tab)));
                onSelect(key);
            });
            return tab;
        });
        bar.append(...buttons);
        return bar;
    }
}
