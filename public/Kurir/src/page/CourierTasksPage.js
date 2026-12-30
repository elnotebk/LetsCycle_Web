import { CityService } from "../../../Dashboard/src/services/CityService.js";
import { CourierService } from "../../../Dashboard/src/services/CourierService.js";
import { SHIPMENT_STATUS } from "../../../Dashboard/src/services/ShipmentService.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon } from "../../../shared/utils/dom.js";
import { formatDateTime } from "../../../shared/utils/format.js";
import { openCourierPage, taskMeta, taskUrl } from "./CourierShared.js";

/**
 * Tugas yang baru diambil kurir lain langsung tersembunyi oleh RLS, sehingga Realtime tidak mengabarkannya.
 * Karena itu daftar juga dimuat ulang berkala selama halaman dilihat.
 */
const REFRESH_MS = 30_000;

/** Daftar tugas kurir (uji): Tersedia dan Tugas Saya. */
class CourierTasksPage {
    #kit = new PageKit();
    #courier = new CourierService();
    #cities = new Map();
    #scope = "available";
    #request = 0;
    #list = el("div", "grid gap-3");
    #reload = button("Muat ulang", "secondary");
    #unsubscribe = null;

    async init() {
        if (!(await openCourierPage(this.#kit, this.#courier))) return;
        this.#reload.addEventListener("click", async () => {
            this.#reload.disabled = true;
            await this.#load();
            this.#reload.disabled = false;
        });
        this.#kit.actions.append(this.#reload);
        this.#kit.body.append(PageKit.tabs([{ key: "available", label: "Tersedia" }, { key: "mine", label: "Tugas Saya" }], this.#scope, (key) => {
            this.#scope = key;
            this.#load();
        }, "Daftar tugas"), this.#list);

        const quiet = () => !document.hidden && this.#load({ quiet: true });
        document.addEventListener("visibilitychange", quiet);
        window.setInterval(quiet, REFRESH_MS);
        window.addEventListener("pagehide", () => this.#unsubscribe?.());
        window.addEventListener("pageshow", (event) => event.persisted && window.location.reload());
        await this.#load();
        try {
            this.#unsubscribe = await this.#courier.subscribe(() => this.#load({ quiet: true }));
        } catch {
            // Realtime tidak tersedia: tetap ada pembaruan berkala dan tombol Muat ulang.
        }
    }

    /** quiet: tampilan lama dipertahankan selama memuat dan bila gagal. */
    async #load({ quiet = false } = {}) {
        const request = ++this.#request;
        if (!quiet) this.#list.replaceChildren(PageKit.loading(3));
        try {
            // Nama kota hanya pelengkap; kegagalannya tidak menghalangi daftar tugas.
            const [tasks, cities] = await Promise.all([this.#courier.tasks(this.#scope), new CityService().list().catch(() => [])]);
            if (request !== this.#request) return;
            this.#cities = new Map(cities.map((city) => [city.code, city.name]));
            this.#render(tasks);
        } catch (error) {
            if (request !== this.#request || await this.#kit.guard.handleApiError(error)) return;
            if (quiet && !this.#list.querySelector("[aria-busy]")) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #render(tasks) {
        if (!tasks.length) {
            this.#list.replaceChildren(this.#scope === "available"
                ? PageKit.empty("Belum ada paket yang siap dijemput.", "Daftar ini bertambah otomatis saat penjual menandai paket siap.")
                : PageKit.empty("Kamu belum mengambil tugas.", "Pilih paket di tab Tersedia."));
            return;
        }
        const focused = this.#list.contains(document.activeElement) ? document.activeElement.getAttribute("href") : null;
        this.#list.replaceChildren(...tasks.map((task) => this.#card(task)));
        if (focused) this.#list.querySelector(`a[href="${CSS.escape(focused)}"]`)?.focus();
    }

    #card(task) {
        const card = el("a", "lc-card grid gap-2.5 p-5 hover:bg-[#F5F7F2]", "", { href: taskUrl(task.id) });
        const head = el("div", "flex flex-wrap items-center justify-between gap-2");
        head.append(el("strong", "font-mono text-[15px] text-ink [overflow-wrap:anywhere]", task.trackingNumber), StatusChip.create(task.status, SHIPMENT_STATUS));
        const route = el("p", "flex items-start gap-2 text-[14px] font-semibold text-ink");
        route.append(icon("truck", "mt-0.5 h-4 w-4 text-[#2F6A38]"),
            el("span", "min-w-0", `${this.#cities.get(task.originCode) ?? "?"} → ${this.#cities.get(task.destinationCode) ?? "?"}`));
        card.append(head, route, el("p", "text-[13px] text-[#5B6661]", `${taskMeta(task)} · siap ${formatDateTime(task.readyAt)}`));
        return card;
    }
}

new CourierTasksPage().init();
