import { CityService } from "../../../Dashboard/src/services/CityService.js";
import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { SellerService } from "../../../Dashboard/src/services/SellerService.js";
import { SHIPMENT_STATUS, ShipmentService } from "../../../Dashboard/src/services/ShipmentService.js";
import { ShippingService } from "../../../Dashboard/src/services/ShippingService.js";
import { ShopLocationService } from "../../../Dashboard/src/services/ShopLocationService.js";
import { ProductService } from "../../../Marketplace/src/services/ProductService.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { truckTrack } from "../../../shared/components/TruckTrack.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el, linkButton } from "../../../shared/utils/dom.js";
import { formatDate, number, rupiah } from "../../../shared/utils/format.js";
import { countUp, rise } from "../../../shared/utils/motion.js";
import { statCard } from "./SellerShared.js";

const PLACEHOLDER = new URL("../../../assets/img/product-placeholder.svg", import.meta.url).href;
const LOW_STOCK = 5;
const STOCK_ROWS = 6;
const url = (path) => new URL(path, import.meta.url).href;

/** Ringkasan toko: pesanan, saldo, paket di jalan, dan stok. Tiap bagian dimuat sendiri-sendiri. */
class SummaryPage {
    #kit = new PageKit();

    async init() {
        if (!(await this.#kit.start({ access: "shop", section: "shop", active: "summary" }))) return;
        this.#kit.actions.append(
            linkButton("Kelola Produk", url("../../produk.html"), "secondary", { icon: "box" }),
            linkButton("Tambah Produk", url("../../tambah-produk.html"), "primary", { icon: "plus" }),
        );
        const stats = el("div");
        const row = el("div", "grid grid-cols-2 gap-5 lg-down:grid-cols-1");
        const [balance, shipment, stock] = [el("div", "grid min-w-0"), el("div", "grid min-w-0"), el("div", "min-w-0")];
        row.append(balance, shipment);
        this.#kit.body.append(stats, row, stock);
        rise(balance, shipment, stock);
        this.#remindCity();

        const userId = this.#kit.user.id;
        this.#kit.section(stats, () => this.#loadCounts(userId), (counts) => this.#stats(counts));
        this.#kit.section(balance, () => this.#loadBalance(userId), (data) => this.#balance(data));
        this.#kit.section(shipment, () => this.#loadShipment(userId), (data) => this.#shipment(data));
        this.#kit.section(stock, () => new ProductService().listMine(userId, { pageSize: STOCK_ROWS }), ({ items }) => this.#stock(items));
    }

    // ----- Empat angka -----
    async #loadCounts(userId) {
        const counts = await new OrderService().sellerCounts(userId);
        await this.#kit.refreshSidebar({ incoming: counts.paid });
        return counts;
    }

    #stats(counts) {
        const cards = [
            { value: counts.paid, label: "Perlu diproses", note: counts.paid ? "Maksimal 2 hari kerja" : "Semua pesanan sudah diurus", noteAccent: !counts.paid, href: url("../../pesanan-masuk.html?tab=paid") },
            { value: counts.shipped, label: "Dalam pengiriman", note: counts.shipped ? "Lihat paketnya →" : "Tidak ada paket yang dikirim", noteAccent: counts.shipped > 0, href: url("../../pesanan-masuk.html?tab=shipped") },
            { value: counts.completedThisMonth, label: "Selesai bulan ini", note: "Pesanan diterima pembeli", href: url("../../pesanan-masuk.html?tab=completed") },
            { value: counts.revenueThisMonth, label: "Pendapatan bulan ini", note: "Setelah biaya admin, tanpa ongkir", href: url("../../saldo.html"), format: rupiah },
        ].map(({ value, format = number, ...card }) => {
            const element = statCard({ ...card, value: "" });
            countUp(element.querySelector("[data-stat-value]"), value, format);
            return element;
        });
        rise(...cards);
        const grid = el("div", "grid grid-cols-4 gap-4 xl-down:grid-cols-2 phone:grid-cols-1");
        grid.append(...cards);
        return grid;
    }

    // ----- Saldo -----
    async #loadBalance(userId) {
        const seller = new SellerService();
        const [balance, waiting] = await Promise.all([
            seller.balance(),
            new ShippingService().settings().then(({ sandbox }) => seller.waitingTransfer(userId, sandbox)),
        ]);
        return { ...balance, waiting };
    }

    #balance({ available, on_hold: onHold, withdrawn, waiting }) {
        const card = el("section", "relative grid content-start gap-4 overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#174A4A,#2F6A38)] p-6 text-white mobile:p-[18px]", "", { "aria-labelledby": "balance-title" });
        const amount = el("p", "font-serif text-[clamp(40px,4vw,56px)] leading-none [overflow-wrap:anywhere]");
        countUp(amount, available, rupiah);
        card.append(
            el("span", "pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-white/15", "", { "aria-hidden": "true" }),
            el("h2", "text-[14px] font-semibold text-white/85", "Saldo bisa ditarik", { id: "balance-title" }),
            amount,
        );

        const parts = [
            { label: "Bisa ditarik", value: available, color: "bg-lime" },
            { label: "Tertahan", value: onHold, color: "bg-[#F2D58A]" },
            { label: "Menunggu transfer", value: waiting, color: "bg-white" },
            { label: "Sudah ditarik", value: withdrawn, color: "bg-white/40" },
        ];
        const filled = parts.filter((part) => part.value > 0);
        const total = filled.reduce((sum, part) => sum + part.value, 0);
        if (total) {
            const bar = el("div", "lc-grow flex h-2.5 w-full gap-[3px] overflow-hidden rounded-full", "", { "aria-hidden": "true" });
            for (const part of filled) {
                const segment = el("span", `h-full min-w-[4px] ${part.color}`);
                segment.style.width = `${(part.value / total) * 100}%`;
                bar.append(segment);
            }
            card.append(bar);
        }

        const list = el("dl", "grid grid-cols-3 gap-3 text-[12px] phone:grid-cols-1 phone:gap-1.5");
        for (const part of parts.slice(1)) {
            const group = el("div", "min-w-0 phone:flex phone:items-center phone:justify-between phone:gap-3");
            const term = el("dt", "flex items-center gap-1.5 text-white/85");
            term.append(el("span", `h-2 w-2 shrink-0 rounded-full ${part.color}`, "", { "aria-hidden": "true" }), document.createTextNode(part.label));
            group.append(term, el("dd", "text-[15px] font-bold [overflow-wrap:anywhere]", rupiah(part.value)));
            list.append(group);
        }
        card.append(list);
        if (onHold > 0) card.append(el("p", "text-[13px] leading-[1.5] text-white/85", `${rupiah(onHold)} cair setelah pembeli menekan "Pesanan Diterima".`));
        card.append(el("a", "relative inline-flex min-h-[44px] w-fit items-center gap-2 self-end rounded-full bg-white px-5 text-[14px] font-bold text-teal hover:bg-[#F5F7F2]", "Saldo dan Penarikan →", { href: url("../../saldo.html") }));
        return card;
    }

    // ----- Paket di jalan -----
    async #loadShipment(userId) {
        const shipment = await new ShipmentService().latestForSeller(userId);
        if (!shipment) return null;
        const cities = await new CityService().list().catch(() => []); // nama kota hanya pelengkap
        const city = (code) => cities.find((item) => item.code === code)?.name ?? "";
        return { ...shipment, origin: city(shipment.originCode), destination: city(shipment.destinationCode), current: city(shipment.currentCode) };
    }

    #shipment(shipment) {
        const card = el("section", "lc-card lc-card-body grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4", "", { "aria-labelledby": "shipment-title" });
        const head = el("div", "flex flex-wrap items-center justify-between gap-2");
        head.append(el("h2", "lc-section-title", "Paket di jalan", { id: "shipment-title" }));
        card.append(head);
        if (!shipment) {
            card.append(el("p", "py-6 text-[14px] text-[#5B6661]", "Belum ada paket di jalan"));
            return card;
        }
        head.append(StatusChip.create(shipment.chip, SHIPMENT_STATUS));

        const [first] = shipment.items;
        const more = shipment.items.length > 1 ? ` +${shipment.items.length - 1} produk lain` : "";
        if (first) card.append(el("p", "text-[14px] font-semibold text-ink [overflow-wrap:anywhere]", `${first.name} · ${number(first.qty)} barang${more}`));

        if (shipment.external) {
            card.append(el("p", "text-[13px] text-[#5B6661] [overflow-wrap:anywhere]", `${shipment.courier ?? "Ekspedisi"} · Resi ${shipment.trackingNumber}`));
        } else {
            const cities = el("div", "flex justify-between gap-4 text-[12px]");
            for (const [label, name, align] of [["Asal", shipment.origin, ""], ["Tujuan", shipment.destination, "text-right"]]) {
                const place = el("p", `min-w-0 ${align}`);
                place.append(el("span", "block text-[#5B6661]", label), el("strong", "block text-[13px] text-ink", name || "-"));
                cities.append(place);
            }
            const details = [
                shipment.current && `Posisi terakhir: ${shipment.current}`,
                shipment.estimatedArrival && `Perkiraan tiba ${formatDate(`${String(shipment.estimatedArrival).slice(0, 10)}T00:00:00`)}`,
            ].filter(Boolean).join(" · ");
            card.append(truckTrack(shipment.status), cities);
            if (details) card.append(el("p", "text-[13px] text-[#5B6661]", details));
        }
        const track = linkButton("Lacak paket", url(`../../../Account/lacak.html?id=${shipment.orderId}`), "secondary", { icon: "truck" });
        track.classList.add("w-fit");
        card.append(track);
        return card;
    }

    // ----- Stok -----
    #stock(products) {
        const card = el("section", "lc-card lc-card-body grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4", "", { "aria-labelledby": "stock-title" });
        const head = el("div", "flex items-center justify-between gap-3");
        head.append(el("h2", "lc-section-title", "Stok produk", { id: "stock-title" }),
            el("a", "inline-flex min-h-[44px] items-center text-[14px] font-bold text-[#2F6A38] hover:underline", "Lihat semua", { href: url("../../produk.html") }));
        card.append(head);
        if (!products.length) {
            card.append(el("p", "pb-4 text-[14px] text-[#5B6661]", "Belum ada produk. Tambahkan produk pertamamu."));
            return card;
        }
        const highest = Math.max(1, ...products.map((product) => product.stock));
        const list = el("ul", "grid grid-cols-2 gap-x-10 lg-down:gap-x-6 md-down:grid-cols-1");
        for (const product of products) {
            const low = product.stock <= LOW_STOCK;
            const row = el("li", "min-w-0 border-t border-[#E1E8DC] py-1.5");
            const link = el("a", "flex items-center gap-3 rounded-[14px] p-2 hover:bg-[#F5F7F2]", "", { href: url(`../../edit-produk.html?id=${product.id}`) });
            const image = el("img", "h-12 w-12 shrink-0 rounded-[12px] bg-[#E8F0E2] object-cover", "", { src: product.imageUrl ?? PLACEHOLDER, alt: "" });
            image.addEventListener("error", () => { image.src = PLACEHOLDER; }, { once: true });
            const text = el("div", "grid min-w-0 flex-1 gap-1");
            const level = el("div", "grid w-[88px] shrink-0 gap-1.5 text-right phone:w-[60px]");
            const bar = el("span", "block h-1.5 overflow-hidden rounded-full bg-[#ECEFEA]", "", { "aria-hidden": "true" });
            const fill = el("span", `lc-grow block h-full rounded-full ${low ? "bg-[#D99A1C]" : "bg-primary"}`);
            fill.style.width = `${(product.stock / highest) * 100}%`;
            bar.append(fill);
            level.append(el("span", "text-[13px] text-[#5B6661]", `Stok ${number(product.stock)}`), bar);
            text.append(el("span", "truncate text-[14px] font-bold text-ink", product.name));
            const chips = el("div", "flex flex-wrap gap-1.5 empty:hidden");
            if (product.status !== "active") chips.append(StatusChip.create(product.status));
            // Stok 0 sudah dijelaskan chip "Stok habis".
            if (low && product.status !== "out_of_stock") chips.append(StatusChip.create("low", { low: { label: "Stok menipis", tone: "yellow" } }));
            text.append(chips);
            link.append(image, text, level);
            row.append(link);
            list.append(row);
        }
        card.append(list);
        return card;
    }

    /** Toko lama tanpa kota asal dari daftar: ingatkan, karena ongkirnya belum tentu bisa dihitung. */
    async #remindCity() {
        const location = await new ShopLocationService().get(this.#kit.user.id).catch(() => undefined);
        if (location !== null) return; // sudah lengkap, atau gagal dibaca (halaman Pengaturan akan menampilkannya)
        const notice = el("div", "flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#F0D9A8] bg-[#FFF8E6] px-4 py-3");
        notice.append(
            el("p", "min-w-0 flex-1 text-[13px] font-semibold text-[#7A5A00]", "Kota asal tokomu belum dipilih dari daftar, sehingga ongkir bisa gagal dihitung."),
            linkButton("Lengkapi kota", url("../../pengaturan.html"), "primary", { icon: "pin", size: "sm" }),
        );
        this.#kit.body.prepend(notice);
    }
}

new SummaryPage().init();
