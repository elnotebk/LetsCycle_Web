import { NotificationService } from "../../../Dashboard/src/services/SellerService.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon } from "../../../shared/utils/dom.js";
import { timeAgo } from "../../../shared/utils/format.js";

/** Notifikasi (dibuat otomatis oleh trigger database saat status pesanan / aksi admin terjadi). */
class NotificationsPage {
    #kit = new PageKit();
    #notifications = new NotificationService();
    #list = el("div", "lc-card overflow-hidden");

    async init() {
        if (!(await this.#kit.start({ access: "auth", mode: "buyer", active: "notifications" }))) return;
        const markAll = button("Tandai semua dibaca", "secondary", { icon: "check" });
        markAll.addEventListener("click", async () => {
            try {
                await this.#notifications.markAllRead();
                toast.show("Semua notifikasi ditandai dibaca.");
                await this.#load();
            } catch (error) {
                await this.#kit.fail(error);
            }
        });
        this.#kit.actions.append(markAll);
        this.#kit.body.append(this.#list);
        await this.#load();
    }

    async #load() {
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const rows = await this.#notifications.list();
            if (!rows.length) {
                this.#list.replaceChildren(el("p", "lc-empty", "Belum ada notifikasi."));
                return;
            }
            this.#list.replaceChildren(...rows.map((row) => this.#item(row)));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #item(row) {
        // Tautan hanya jalur internal (dicek juga oleh CHECK constraint di database).
        const internal = typeof row.link === "string" && /^\/[A-Za-z0-9/_.?=&-]*$/.test(row.link);
        const item = el(internal ? "a" : "div", `flex gap-3.5 border-b border-[#E1E8DC] px-5 py-4 last:border-b-0 ${row.read_at ? "bg-white" : "bg-[#F4F9F0]"} ${internal ? "hover:bg-paper" : ""}`,
            "", internal ? { href: new URL(`../../..${row.link}`, import.meta.url).href } : {});
        const badge = el("span", `grid h-10 w-10 shrink-0 place-items-center rounded-full ${row.read_at ? "bg-paper text-[#5B6661]" : "bg-soft text-[#2F6A38]"}`);
        badge.append(icon("bell", "h-[18px] w-[18px]"));
        const text = el("div", "grid min-w-0 flex-1 gap-0.5");
        const title = el("p", "flex flex-wrap items-center gap-2 text-[14px] font-bold text-ink", row.title);
        if (!row.read_at) title.append(el("span", "h-2 w-2 rounded-full bg-primary", "", { "aria-label": "Belum dibaca" }));
        text.append(title, el("p", "text-[13px] leading-[1.5] text-[#5B6661] [overflow-wrap:anywhere]", row.body), el("p", "text-[12px] text-[#7C8782]", timeAgo(row.created_at)));
        item.append(badge, text);
        return item;
    }
}

new NotificationsPage().init();
