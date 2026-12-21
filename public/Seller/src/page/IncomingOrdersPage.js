import { orderChipMap } from "../../../Dashboard/src/models/Order.js";
import { OrderService, SELLER_TABS } from "../../../Dashboard/src/services/OrderService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon } from "../../../shared/utils/dom.js";
import { formatDateTime, rupiah } from "../../../shared/utils/format.js";
import { sellerBadges, statCard } from "./SellerShared.js";

const CHIPS = orderChipMap("seller");
const COURIERS = ["JNE", "J&T", "SiCepat", "AnterAja", "Pos Indonesia", "Kurir Toko"];

/** Pesanan Masuk: proses (paid -> packed), input resi (packed -> shipped), lacak, detail. */
class IncomingOrdersPage {
    #kit = new PageKit();
    #orders = new OrderService();
    #tab = "paid";
    #search = "";
    #tabs = null;
    #stats = el("div", "grid grid-cols-4 gap-4 lg-down:grid-cols-2 sm-down:grid-cols-1");
    #table = el("div", "lc-card overflow-x-auto");
    #items = [];

    async init() {
        if (!(await this.#kit.start({ access: "shop", section: "shop", active: "incoming" }))) return;
        this.#kit.setSubtitle(`Proses pesanan pembeli untuk produk daur ulang milik Toko ${this.#kit.user.shopName}.`);

        const search = el("label", "relative block");
        search.append(icon("search", "pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#5B6661]"));
        const input = el("input", "lc-input min-h-[48px] pl-11", "", { type: "search", placeholder: "Cari nomor pesanan, nama pembeli, atau produk", "aria-label": "Cari pesanan" });
        input.addEventListener("input", () => {
            this.#search = input.value.trim().toLowerCase();
            this.#render();
        });
        search.append(input);
        this.#tabs = el("div");
        this.#kit.body.append(this.#stats, this.#tabs, search, this.#table);
        await this.#load();
    }

    async #load() {
        this.#table.replaceChildren(PageKit.loading(2));
        try {
            const [counts, items] = await Promise.all([
                sellerBadges(this.#kit, this.#orders),
                this.#orders.list({ role: "seller", userId: this.#kit.user.id, statuses: SELLER_TABS[this.#tab] }),
            ]);
            this.#items = items;
            this.#renderStats(counts);
            this.#tabs.replaceChildren(PageKit.tabs([
                { key: "paid", label: `Perlu Diproses (${counts?.paid ?? 0})` },
                { key: "packed", label: `Dikemas (${counts?.packed ?? 0})` },
                { key: "shipped", label: `Dikirim (${counts?.shipped ?? 0})` },
                { key: "completed", label: "Selesai" },
                { key: "cancelled", label: "Dibatalkan" },
                { key: "returns", label: `Pengembalian (${counts?.returns ?? 0})` },
            ], this.#tab, (key) => {
                this.#tab = key;
                this.#load();
            }, "Status pesanan"));
            this.#render();
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#table.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #renderStats(counts) {
        this.#stats.replaceChildren(
            statCard({ label: "Perlu diproses", value: counts?.paid ?? 0, note: "Maksimal 2 hari kerja", iconName: "clipboard", tone: "yellow" }),
            statCard({ label: "Dalam pengiriman", value: counts?.shipped ?? 0, note: `${counts?.packed ?? 0} siap dikirim`, iconName: "truck", tone: "teal" }),
            statCard({ label: "Selesai bulan ini", value: counts?.completedThisMonth ?? 0, iconName: "check", tone: "green" }),
            statCard({ label: "Pendapatan bulan ini", value: rupiah(counts?.revenueThisMonth ?? 0), note: "Belum termasuk ongkir", iconName: "wallet", tone: "green" }),
        );
    }

    #render() {
        const rows = this.#items.filter((order) => !this.#search || [order.code, order.buyerName, ...order.items.map((item) => item.name)]
            .some((text) => String(text).toLowerCase().includes(this.#search)));
        if (!rows.length) {
            this.#table.replaceChildren(el("p", "lc-empty", this.#search ? "Pesanan tidak ditemukan." : "Belum ada pesanan di tab ini."));
            return;
        }
        const table = el("table", "lc-table");
        const head = el("tr");
        for (const label of ["Pesanan", "Pembeli", "Total", "Status", "Kurir dan resi", "Aksi"]) head.append(el("th", label === "Aksi" ? "text-right" : "", label, { scope: "col" }));
        const thead = el("thead");
        thead.append(head);
        const tbody = el("tbody");
        for (const order of rows) tbody.append(this.#row(order));
        table.append(thead, tbody);
        this.#table.replaceChildren(table);
    }

    #row(order) {
        const row = el("tr");
        const info = el("td", "min-w-[200px]");
        info.append(el("p", "font-bold text-ink", order.code), el("p", "max-w-[260px] text-[12px] text-[#5B6661]", order.itemSummary));
        const status = el("td");
        status.append(StatusChip.create(order.status, CHIPS));
        const courier = el("td");
        if (order.courier) courier.append(el("p", "font-bold text-ink", order.courier), el("p", "text-[12px] text-[#5B6661]", order.trackingNumber ?? ""));
        else courier.append(el("span", "text-[#5B6661]", "Belum ada"));
        const actions = el("td", "text-right");
        actions.append(this.#action(order));
        row.append(info, el("td", "", order.buyerName), el("td", "whitespace-nowrap font-bold", rupiah(order.total)), status, courier, actions);
        return row;
    }

    #action(order) {
        if (order.status === "paid") {
            const control = button("Proses Pesanan", "primary", { size: "sm" });
            control.addEventListener("click", () => this.#process(order, control));
            return control;
        }
        if (order.status === "packed") {
            const control = button("Input Resi", "secondary", { size: "sm", icon: "truck" });
            control.addEventListener("click", () => this.#ship(order));
            return control;
        }
        const control = button(order.status === "shipped" ? "Lacak" : "Detail", "secondary", { size: "sm", icon: order.status === "shipped" ? "truck" : null });
        control.addEventListener("click", () => this.#detail(order));
        return control;
    }

    async #process(order, control) {
        if (!(await ConfirmDialog.open({ title: "Proses pesanan?", message: `${order.code}: ${order.itemSummary}. Status berubah menjadi Dikemas.`, confirmLabel: "Proses", danger: false }))) return;
        control.disabled = true;
        try {
            await this.#orders.process(order.id);
            toast.show(`${order.code} dipindahkan ke Dikemas.`);
            await this.#load();
        } catch (error) {
            await this.#kit.fail(error);
            control.disabled = false;
        }
    }

    async #ship(order) {
        const saved = await FormDialog.open({
            title: `Input resi ${order.code}`,
            description: `Kirim ke ${order.address.recipient ?? "-"}, ${order.address.full_address ?? ""}, ${order.address.city ?? ""} (${order.address.phone ?? "-"}).`,
            fields: [
                { name: "courier", label: "Kurir", type: "select", value: "JNE", options: COURIERS.map((value) => ({ value, label: value })) },
                { name: "tracking", label: "Nomor resi", required: true, maxlength: 40, placeholder: "Contoh: JN0098123" },
            ],
            submitLabel: "Kirim Pesanan",
            onSubmit: async (values) => {
                if (!/^[A-Za-z0-9-]{4,40}$/.test(values.tracking)) throw fieldErrors({ tracking: "Resi 4–40 karakter: huruf, angka, atau tanda minus." });
                await this.#orders.ship(order.id, values.courier, values.tracking);
            },
        });
        if (saved) {
            toast.show(`${order.code} dikirim. Pembeli mendapat notifikasi.`);
            await this.#load();
        }
    }

    async #detail(order) {
        const lines = order.items.map((item) => `${item.name} × ${item.qty} = ${rupiah(item.price * item.qty)}`).join("\n");
        await FormDialog.open({
            title: order.code,
            description: `${lines}\nOngkir ${rupiah(order.shippingFee)} · Total ${rupiah(order.total)}\n`
                + `Pembeli: ${order.buyerName} · ${order.address.city ?? ""}\n`
                + (order.courier ? `Kurir ${order.courier}, resi ${order.trackingNumber} (dikirim ${formatDateTime(order.shippedAt)})` : `Dipesan ${formatDateTime(order.createdAt)}`)
                + (order.returnReason ? `\nAlasan pengembalian: ${order.returnReason}` : ""),
            fields: [],
            submitLabel: "Tutup",
            onSubmit: () => true,
        });
    }
}

new IncomingOrdersPage().init();
