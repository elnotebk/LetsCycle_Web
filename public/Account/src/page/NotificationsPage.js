import { CourierService } from "../../../Dashboard/src/services/CourierService.js";
import { NOTIFICATIONS_READ, NotificationService } from "../../../Dashboard/src/services/SellerService.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon } from "../../../shared/utils/dom.js";
import { timeAgo } from "../../../shared/utils/format.js";
import { notificationLink } from "../../../shared/utils/notificationLink.js";

/** Notifikasi (dibuat otomatis oleh trigger database saat status pesanan / aksi admin terjadi). */
class NotificationsPage {
    #kit = new PageKit();
    #notifications = new NotificationService();
    #list = el("div", "lc-card overflow-hidden");
    #rows = [];
    #filter = "all";
    #courier = false; // boleh membuka Mode Kurir (uji) di web

    async init() {
        if (!(await this.#kit.start({ access: "auth", section: "account", active: "notifications" }))) return;
        const markAll = button("Tandai semua dibaca", "secondary", { icon: "check" });
        markAll.addEventListener("click", async () => {
            try {
                await this.#notifications.markAllRead();
                toast.show("Semua notifikasi ditandai dibaca.");
            } catch (error) {
                await this.#kit.fail(error);
            }
        });
        window.addEventListener(NOTIFICATIONS_READ, () => this.#load()); // dari tombol ini atau dari lonceng
        this.#kit.actions.append(markAll);
        this.#kit.body.append(PageKit.tabs([{ key: "all", label: "Semua" }, { key: "unread", label: "Belum dibaca" }], "all", (key) => {
            this.#filter = key;
            this.#render();
        }, "Filter notifikasi"), this.#list);
        await this.#load();
    }

    async #load() {
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const access = new CourierService().access().catch(() => ({ allowed: false }));
            this.#rows = await this.#notifications.list();
            this.#courier = (await access).allowed;
            this.#render();
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #render() {
        const rows = this.#filter === "unread" ? this.#rows.filter((row) => !row.read_at) : this.#rows;
        if (!rows.length) {
            this.#list.replaceChildren(el("p", "lc-empty", this.#filter === "unread" ? "Tidak ada notifikasi yang belum dibaca." : "Belum ada notifikasi."));
            return;
        }
        this.#list.replaceChildren(...rows.map((row) => this.#item(row)));
    }

    /** Ikon & warna sesuai jenis kabar (pengiriman, pembayaran, penilaian, berita). */
    static #kind(title) {
        const text = String(title).toLowerCase();
        if (text.includes("setoran")) return ["leaf", "bg-[#E8F0E2] text-[#2F6A38]"];
        if (["dikirim", "dikemas", "paket", "kurir", "pengantaran"].some((word) => text.includes(word))) return ["truck", "bg-[#E3EEF0] text-teal"];
        if (text.includes("bayar") || text.includes("penarikan") || text.includes("dana")) return ["wallet", "bg-[#E8F0E2] text-[#2F6A38]"];
        if (text.includes("nilai") || text.includes("ulasan")) return ["star", "bg-[#FBEFD9] text-[#8A5A00]"];
        if (text.includes("berita")) return ["news", "bg-[#ECEFEA] text-[#5B6661]"];
        if (text.includes("batal") || text.includes("ditangguhkan") || text.includes("diturunkan")) return ["alert", "bg-[#FBE3E1] text-[#C0392B]"];
        return ["bell", "bg-[#E8F0E2] text-[#2F6A38]"];
    }

    #item(row) {
        const target = notificationLink(row, { courier: this.#courier });
        const item = el(target ? "a" : "div", `relative flex gap-3.5 border-b border-[#E1E8DC] px-5 py-4 last:border-b-0 ${row.read_at ? "bg-white" : "bg-[#F5F9F2]"} ${target ? "hover:bg-[#F5F7F2]" : ""}`,
            "", target ? { href: new URL(`../../..${target}`, import.meta.url).href } : {});
        const [iconName, tone] = NotificationsPage.#kind(row.title);
        const badge = el("span", `grid h-10 w-10 shrink-0 place-items-center rounded-[12px] ${tone}`);
        badge.append(icon(iconName, "h-[18px] w-[18px]"));
        const text = el("div", "grid min-w-0 flex-1 gap-0.5");
        const title = el("p", "flex flex-wrap items-center gap-2 text-[14px] font-bold text-ink", row.title);
        if (!row.read_at) item.append(el("span", "absolute right-5 top-5 h-2.5 w-2.5 rounded-full bg-primary", "", { role: "img", "aria-label": "Belum dibaca" }));
        text.append(title, el("p", "text-[13px] leading-[1.5] text-[#5B6661] [overflow-wrap:anywhere]", row.body), el("p", "text-[12px] text-[#5B6661]", timeAgo(row.created_at)));
        item.append(badge, text);
        return item;
    }
}

new NotificationsPage().init();
