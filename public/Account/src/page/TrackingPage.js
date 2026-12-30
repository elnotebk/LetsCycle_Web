import { CityService } from "../../../Dashboard/src/services/CityService.js";
import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { SHIPMENT_STATUS, ShipmentService } from "../../../Dashboard/src/services/ShipmentService.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { truckTrack } from "../../../shared/components/TruckTrack.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { copyText } from "../../../shared/utils/clipboard.js";
import { button, el, linkButton } from "../../../shared/utils/dom.js";
import { formatDateTime, number, rupiah } from "../../../shared/utils/format.js";
import { rise } from "../../../shared/utils/motion.js";
import { canReceive, receiveOrder } from "./receiveOrder.js";

const BUYER_URL = new URL("../../pesanan.html", import.meta.url).href;
const SELLER_URL = new URL("../../../Seller/pesanan-masuk.html", import.meta.url).href;
const LONG_DATE = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
/** "2026-12-31" dari database -> tanggal lokal, tanpa bergeser karena zona waktu. */
const localDate = (value) => {
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return date.toDateString() === new Date().toDateString() ? "hari ini" : LONG_DATE.format(date);
};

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
    /** Status yang terakhir digambar: truk bergerak dari sana saat kurir memperbarui. */
    #shownStatus = null;
    #rendered = false;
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
        const partner = this.#isSeller ? this.#order.buyerName : this.#order.shopName;
        this.#kit.setSubtitle(`Pesanan ${this.#order.code} · ${partner}. Halaman ini berubah sendiri saat status diperbarui.`);
        const back = linkButton(this.#isSeller ? "Kembali ke Pesanan Masuk" : "Kembali ke Pesanan Saya", this.#isSeller ? SELLER_URL : BUYER_URL);
        back.classList.add("w-fit");
        const top = this.#shipment ? this.#status() : this.#noShipment();
        const row = el("div", "grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] items-start gap-5 lg-down:grid-cols-1");
        const cards = this.#shipment ? [this.#timeline(), this.#details()] : [this.#details()];
        row.append(...cards);
        if (!this.#rendered) rise(top, ...cards);
        this.#rendered = true;
        this.#shownStatus = this.#shipment?.status ?? null;
        this.#content.replaceChildren(top, row, back);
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

    /** Kartu hijau: status sekarang, perkiraan tiba, truk di garis perjalanan, dan kota asal-tujuan. */
    #status() {
        const shipment = this.#shipment;
        const delivered = shipment.status === "delivered";
        const card = el("section", "grid gap-5 rounded-[20px] bg-[linear-gradient(135deg,#174A4A,#2F6A38)] p-7 text-white mobile:p-[18px]", "", { "aria-label": "Status pengiriman" });

        const top = el("div", "flex flex-wrap items-end justify-between gap-x-6 gap-y-3", "", { role: "status" });
        const now = el("div", "grid min-w-0 justify-items-start gap-2");
        const label = el("div", "flex flex-wrap items-center gap-2.5");
        label.append(el("span", "text-[14px] font-semibold text-white/85", "Status sekarang"), StatusChip.create(shipment.chip, SHIPMENT_STATUS));
        now.append(label, el("p", "font-serif text-[clamp(30px,3.4vw,44px)] leading-[1.1] [overflow-wrap:anywhere]", this.#events[0]?.title ?? SHIPMENT_STATUS[shipment.chip]?.label ?? shipment.status));
        top.append(now);
        if (delivered && shipment.deliveredAt) {
            top.append(el("p", "text-[14px] font-semibold", `Tiba ${LONG_DATE.format(new Date(shipment.deliveredAt))}`));
        } else if (!delivered && shipment.estimatedArrival) {
            const arrival = el("div", "text-right sm-down:text-left");
            arrival.append(el("p", "text-[14px] font-semibold", `Perkiraan tiba ${localDate(shipment.estimatedArrival)}`), el("p", "text-[12px] text-white/85", "Perkiraan, bukan janji waktu tiba."));
            top.append(arrival);
        }
        card.append(top);
        if (!shipment.external) card.append(truckTrack(shipment.status, { theme: "dark", from: this.#shownStatus }));

        const [origin, destination, current] = [shipment.originCode, shipment.destinationCode, shipment.currentCode].map((code) => this.#city(code));
        if (origin || destination) {
            const cities = el("div", "flex justify-between gap-4");
            for (const [name, city, align] of [["Dari", origin, ""], ["Tujuan", destination, "text-right"]]) {
                const place = el("p", `min-w-0 ${align}`);
                place.append(el("span", "block text-[12px] text-white/85", name), el("strong", "block text-[15px]", city || "-"));
                cities.append(place);
            }
            card.append(cities);
        }
        const note = shipment.external
            ? `Dikirim lewat ${shipment.courier ?? "ekspedisi"} · Resi ${shipment.trackingNumber}. Pelacakan rinci tersedia di situs ekspedisi.`
            : [current && !delivered && `Posisi terakhir: ${current}.`, "Truk menggambarkan tahap pengiriman, bukan lokasi GPS."].filter(Boolean).join(" ");
        card.append(el("p", "text-[12px] text-white/85 [overflow-wrap:anywhere]", note));
        return card;
    }

    #timeline() {
        const card = el("section", "lc-card lc-card-body grid gap-5", "", { "aria-labelledby": "timeline-title" });
        card.append(el("h2", "lc-section-title", "Perjalanan paket", { id: "timeline-title" }));
        if (!this.#events.length) {
            card.append(el("p", "text-[14px] text-[#5B6661]", "Belum ada riwayat perjalanan."));
            return card;
        }
        const list = el("ol", "grid");
        this.#events.forEach((event, index) => {
            const latest = index === 0;
            const item = el("li", "group grid grid-cols-[18px_minmax(0,1fr)] gap-3.5");
            const rail = el("div", "grid grid-rows-[20px_minmax(0,1fr)] justify-items-center", "", { "aria-hidden": "true" });
            rail.append(el("span", `mt-1 h-3.5 w-3.5 rounded-full ${latest ? "bg-primary" : "border-[3px] border-primary bg-white"}`), el("span", "mt-1 w-0.5 bg-[#C9D8C2] group-last:hidden"));
            const body = el("div", "flex flex-wrap items-start justify-between gap-x-4 pb-6 group-last:pb-0");
            const text = el("div", "min-w-0 flex-1 basis-[200px]");
            text.append(el("p", "text-[15px] font-bold leading-[1.45] text-ink [overflow-wrap:anywhere]", event.title));
            const city = this.#city(event.city_code);
            if (city) text.append(el("p", "text-[13px] text-[#5B6661]", city));
            if (event.description) text.append(el("p", "text-[13px] leading-[1.5] text-[#5B6661] [overflow-wrap:anywhere]", event.description));
            body.append(text, el("time", "text-[13px] leading-[1.7] text-[#5B6661]", formatDateTime(event.created_at), { datetime: event.created_at }));
            item.append(rail, body);
            list.append(item);
        });
        card.append(list);
        return card;
    }

    /** Nomor pelacakan, barang, dan biaya dari data pesanan; tombol terima hanya untuk pembeli. */
    #details() {
        const order = this.#order;
        const shipment = this.#shipment;
        const card = el("section", "lc-card lc-card-body grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4", "", { "aria-labelledby": "details-title" });
        card.append(el("h2", "lc-section-title", "Rincian", { id: "details-title" }));

        const tracking = shipment?.trackingNumber ?? order.trackingNumber;
        if (tracking) {
            const row = el("div", "flex items-center justify-between gap-3 border-b border-[#E1E8DC] pb-4");
            const text = el("div", "min-w-0");
            const courier = shipment ? shipment.courier : order.courier;
            text.append(
                el("p", "text-[12px] text-[#5B6661]", shipment && !shipment.external ? "Nomor pelacakan" : "Nomor resi"),
                el("strong", "block text-[15px] text-ink [overflow-wrap:anywhere]", tracking),
                el("p", "text-[12px] text-[#5B6661] [overflow-wrap:anywhere]", courier ? `Kurir: ${courier}` : "Belum ada kurir yang mengambil"),
            );
            const copy = button("Salin", "secondary", { size: "sm", "aria-label": "Salin nomor" });
            copy.classList.add("shrink-0");
            copy.addEventListener("click", () => copyText(tracking)
                .then(() => toast.show("Nomor disalin."))
                .catch(() => toast.show("Nomor belum bisa disalin.", "error")));
            row.append(text, copy);
            card.append(row);
        }

        const costs = el("dl", "grid gap-2.5 text-[14px]");
        const line = (label, value, style = "text-[#5B6661]") => {
            const row = el("div", `flex items-baseline justify-between gap-4 ${style}`);
            row.append(el("dt", "min-w-0 [overflow-wrap:anywhere]", label), el("dd", "shrink-0 text-ink", rupiah(value)));
            costs.append(row);
        };
        for (const item of order.items) line(`${item.name} × ${number(item.qty)}`, item.price * item.qty);
        line("Ongkir", order.shippingFee);
        line("Biaya layanan", order.buyerFee);
        line("Total", order.total, "font-bold text-ink");
        card.append(costs);

        if (!this.#isSeller) card.append(...this.#receive());
        return card;
    }

    #receive() {
        const order = this.#order;
        if (order.buyerId !== this.#kit.user.id) return []; // mis. admin
        if (order.status === "completed") return [el("p", "rounded-[12px] bg-[#E3F0DC] px-4 py-3 text-[13px] font-semibold text-[#2F6A38]", "Pesanan sudah kamu terima. Terima kasih!")];
        if (!canReceive(order) && !["unpaid", "paid", "packed"].includes(order.status)) return [];
        const control = button("Pesanan Diterima", "primary");
        control.classList.add("w-full");
        control.disabled = !canReceive(order);
        control.addEventListener("click", async () => {
            control.disabled = true;
            try {
                if (await receiveOrder(this.#orders, order)) await this.#refresh();
            } catch (error) {
                await this.#kit.fail(error);
                await this.#refresh();
            } finally {
                control.disabled = false;
            }
        });
        const hint = control.disabled ? "Tombol aktif setelah paket dikirim." : "Tekan hanya setelah barang kamu terima. Dana diteruskan ke penjual.";
        return [control, el("p", "text-[12px] text-[#5B6661]", hint)];
    }
}

new TrackingPage().init();
