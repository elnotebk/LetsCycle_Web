import { CityService } from "../../../Dashboard/src/services/CityService.js";
import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { SHIPMENT_STATUS, ShipmentService } from "../../../Dashboard/src/services/ShipmentService.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { copyText } from "../../../shared/utils/clipboard.js";
import { button, el, icon, linkButton } from "../../../shared/utils/dom.js";
import { formatDateTime } from "../../../shared/utils/format.js";

const BUYER_URL = new URL("../../pesanan.html", import.meta.url).href;
const SELLER_URL = new URL("../../../Seller/pesanan-masuk.html", import.meta.url).href;
const LONG_DATE = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
/** "2026-12-31" dari database -> tanggal lokal, tanpa bergeser karena zona waktu. */
const localDate = (value) => LONG_DATE.format(new Date(`${String(value).slice(0, 10)}T00:00:00`));

/** Lacak paket untuk pembeli dan penjual. Status ditulis dari Mode Kurir; halaman ini hanya membaca. */
class TrackingPage {
    #kit = new PageKit();
    #orders = new OrderService();
    #shipments = new ShipmentService();
    #id = Number(new URLSearchParams(window.location.search).get("id"));
    #order = null;
    #shipment = null;
    #events = [];
    #cities = new Map();
    #loading = false;
    #stale = false;
    #channelFor = undefined;
    #unsubscribe = null;
    #content = el("div", "grid gap-5");

    async init() {
        if (!(await this.#kit.start({ access: "auth", section: "account", active: "orders" }))) return;
        this.#kit.body.append(this.#content);
        window.addEventListener("pagehide", () => this.#unsubscribe?.());
        window.addEventListener("pageshow", (event) => event.persisted && window.location.reload());
        // Cadangan bila Realtime terputus: muat ulang saat halaman dilihat lagi.
        document.addEventListener("visibilitychange", () => !document.hidden && this.#order && this.#refresh());
        await this.#load();
    }

    get #isSeller() {
        return this.#order?.sellerId === this.#kit.user.id;
    }

    async #load() {
        this.#content.replaceChildren(PageKit.loading(2));
        try {
            const valid = Number.isInteger(this.#id) && this.#id > 0;
            // Nama kota hanya pelengkap; kegagalannya tidak menghalangi pelacakan.
            const [found, cities] = await Promise.all([valid ? this.#fetch() : false, new CityService().list().catch(() => [])]);
            this.#cities = new Map(cities.map((city) => [city.code, city.name]));
            if (!found) {
                this.#content.replaceChildren(PageKit.empty("Pesanan tidak ditemukan.", "Periksa kembali tautannya, atau buka dari Pesanan Saya.", linkButton("Pesanan Saya", BUYER_URL, "primary")));
                return;
            }
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#content.replaceChildren(PageKit.error(error.message, () => this.#load()));
            return;
        }
        if (this.#isSeller) await this.#kit.refreshSidebar({}, { section: "shop", active: "incoming" });
        this.#render();
        this.#listen();
    }

    /** Membaca pesanan, pengiriman, dan riwayat; false bila pesanan tidak ada atau bukan milik pengguna (RLS). */
    async #fetch() {
        const [order, shipment] = await Promise.all([this.#orders.find(this.#id), this.#shipments.forOrder(this.#id)]);
        if (!order) return false;
        const events = shipment ? await this.#shipments.events(shipment.id) : [];
        [this.#order, this.#shipment, this.#events] = [order, shipment, events];
        return true;
    }

    /** Perubahan yang datang saat masih memuat tidak hilang: dimuat sekali lagi sesudahnya. */
    async #refresh() {
        if (this.#loading) {
            this.#stale = true;
            return;
        }
        this.#loading = true;
        try {
            do {
                this.#stale = false;
                if (await this.#fetch()) this.#render();
            } while (this.#stale);
            this.#listen(); // pengiriman baru dibuat: ikut dengarkan riwayatnya
        } catch {
            // Tampilan terakhir dipertahankan; dicoba lagi pada perubahan berikutnya.
        } finally {
            this.#loading = false;
        }
    }

    async #listen() {
        const shipmentId = this.#shipment?.id ?? null;
        if (this.#channelFor === shipmentId) return;
        this.#channelFor = shipmentId;
        this.#unsubscribe?.();
        this.#unsubscribe = null;
        try {
            const stop = await this.#shipments.subscribe(this.#id, shipmentId, () => this.#refresh());
            if (this.#channelFor === shipmentId) this.#unsubscribe = stop;
            else stop();
        } catch {
            // Realtime tidak tersedia: tetap diperbarui saat halaman dibuka kembali.
        }
    }

    #city(code) {
        return this.#cities.get(code) ?? "";
    }

    #render() {
        this.#kit.setSubtitle(`Pesanan ${this.#order.code} · ${this.#isSeller ? this.#order.buyerName : this.#order.shopName}`);
        const back = linkButton(this.#isSeller ? "Kembali ke Pesanan Masuk" : "Kembali ke Pesanan Saya", this.#isSeller ? SELLER_URL : BUYER_URL);
        back.classList.add("w-fit");
        this.#content.replaceChildren(...(this.#shipment ? [this.#status(), this.#timeline()] : [this.#noShipment()]), back);
    }

    /** Belum disiapkan penjual, atau pesanan lama yang dikirim sebelum ada pelacakan. */
    #noShipment() {
        const { status, courier, trackingNumber } = this.#order;
        if (["unpaid", "paid", "packed"].includes(status)) {
            return PageKit.empty("Paket belum dikirim.", "Pelacakan muncul setelah penjual menyerahkan paket ke kurir. Halaman ini diperbarui otomatis.");
        }
        if (trackingNumber) {
            return PageKit.empty(`${courier ?? "Kurir"} · ${trackingNumber}`, "Riwayat perjalanan tidak tersedia untuk pesanan ini. Lacak nomor resi di situs ekspedisi.");
        }
        return PageKit.empty("Tidak ada pengiriman untuk pesanan ini.");
    }

    #status() {
        const shipment = this.#shipment;
        const delivered = shipment.status === "delivered";
        const card = el("section", "lc-card lc-card-body grid gap-4", "", { "aria-label": "Status pengiriman" });

        const top = el("div", "grid justify-items-start gap-2", "", { role: "status" });
        top.append(StatusChip.create(shipment.chip, SHIPMENT_STATUS));
        if (delivered && shipment.deliveredAt) {
            top.append(el("p", "text-[16px] font-bold text-ink", `Tiba ${LONG_DATE.format(new Date(shipment.deliveredAt))}`));
        } else if (!delivered && shipment.estimatedArrival) {
            top.append(el("p", "text-[16px] font-bold text-ink", `Perkiraan tiba: ${localDate(shipment.estimatedArrival)}`),
                el("p", "text-[13px] text-[#5B6661]", "Perkiraan dari zona pengiriman, bukan janji waktu tiba."));
        }

        const number = el("div", "flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-paper px-4 py-3");
        const label = el("div", "grid min-w-0 gap-0.5");
        label.append(el("span", "text-[12px] text-[#5B6661]", shipment.external ? "Nomor resi" : "Nomor pelacakan"), el("strong", "font-mono text-[15px] text-ink [overflow-wrap:anywhere]", shipment.trackingNumber));
        const copy = button("Salin", "secondary", { size: "sm" });
        copy.addEventListener("click", () => copyText(shipment.trackingNumber)
            .then(() => toast.show("Nomor disalin."))
            .catch(() => toast.show("Nomor belum bisa disalin.", "error")));
        number.append(label, copy);

        const facts = el("dl", "grid grid-cols-2 gap-4 text-[14px] sm-down:grid-cols-1");
        const fact = (name, value) => {
            const box = el("div", "grid gap-0.5");
            box.append(el("dt", "text-[12px] text-[#5B6661]", name), el("dd", "font-semibold text-ink [overflow-wrap:anywhere]", value));
            facts.append(box);
        };
        fact("Kurir", shipment.courier || "Belum ada kurir yang mengambil");
        const [origin, destination, current] = [shipment.originCode, shipment.destinationCode, shipment.currentCode].map((code) => this.#city(code));
        if (origin || destination) fact("Rute", `${origin || "?"} → ${destination || "?"}`);
        if (current && !delivered && !shipment.external) fact("Posisi terakhir", current);

        card.append(top, number, facts);
        if (shipment.external) card.append(el("p", "text-[13px] text-[#5B6661]", "Pelacakan rinci tersedia di situs ekspedisi."));
        return card;
    }

    #timeline() {
        const card = el("section", "lc-card lc-card-body grid gap-4", "", { "aria-labelledby": "timeline-title" });
        const head = el("div", "flex flex-wrap items-center justify-between gap-2");
        head.append(el("h2", "lc-section-title", "Riwayat perjalanan", { id: "timeline-title" }), el("span", "text-[12px] text-[#5B6661]", "Diperbarui otomatis"));
        card.append(head);
        if (!this.#events.length) {
            card.append(el("p", "text-[14px] text-[#5B6661]", "Belum ada riwayat perjalanan."));
            return card;
        }
        const list = el("ol", "grid");
        this.#events.forEach((event, index) => {
            const latest = index === 0;
            const item = el("li", "group grid grid-cols-[24px_minmax(0,1fr)] gap-3");
            const rail = el("div", "grid grid-rows-[24px_minmax(0,1fr)] justify-items-center", "", { "aria-hidden": "true" });
            const mark = el("span", `grid h-6 w-6 place-items-center rounded-full ${latest ? "bg-primary text-white" : "bg-[#E8F0E2] text-[#2F6A38]"}`);
            mark.append(event.is_major ? icon("check", "h-3.5 w-3.5") : el("span", "h-2 w-2 rounded-full bg-current"));
            rail.append(mark, el("span", "w-px bg-[#E1E8DC] group-last:hidden"));
            const text = el("div", "grid content-start gap-0.5 pb-5 group-last:pb-0");
            text.append(el("p", `text-[14px] font-bold [overflow-wrap:anywhere] ${latest ? "text-[#2F6A38]" : "text-ink"}`, event.title));
            if (event.description) text.append(el("p", "text-[13px] leading-[1.5] text-[#5B6661] [overflow-wrap:anywhere]", event.description));
            text.append(el("p", "text-[12px] text-[#5B6661]", [formatDateTime(event.created_at), this.#city(event.city_code)].filter(Boolean).join(" · ")));
            item.append(rail, text);
            list.append(item);
        });
        card.append(list);
        return card;
    }
}

new TrackingPage().init();
