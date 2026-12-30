import { orderChipMap } from "../../../Dashboard/src/models/Order.js";
import { OrderService, SELLER_TABS } from "../../../Dashboard/src/services/OrderService.js";
import { ShipmentService } from "../../../Dashboard/src/services/ShipmentService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon, linkButton } from "../../../shared/utils/dom.js";
import { formatDateTime, rupiah } from "../../../shared/utils/format.js";
import { sellerBadges, statCard } from "./SellerShared.js";

const CHIPS = orderChipMap("seller");
const TRACK_URL = (orderId) => new URL(`../../../Account/lacak.html?id=${encodeURIComponent(orderId)}`, import.meta.url).href;
const COURIERS = ["JNE", "J&T", "SiCepat", "AnterAja", "Pos Indonesia", "Kurir Toko"];

/** Pesanan Masuk: proses (paid -> packed), jemput Kurir LetCycle atau resi ekspedisi lain, lacak, detail. */
class IncomingOrdersPage {
    #kit = new PageKit();
    #orders = new OrderService();
    #shipments = new ShipmentService();
    #tab = new URLSearchParams(window.location.search).get("tab");
    #search = "";
    #tabs = null;
    #stats = el("div", "grid grid-cols-4 gap-4 lg-down:grid-cols-2 sm-down:grid-cols-1");
    #table = el("div", "lc-card overflow-x-auto");
    #items = [];

    async init() {
        if (!(await this.#kit.start({ access: "shop", section: "shop", active: "incoming" }))) return;
        if (!Object.hasOwn(SELLER_TABS, this.#tab ?? "")) this.#tab = "paid";
        this.#kit.setSubtitle(`Proses pesanan pembeli untuk produk daur ulang milik ${this.#kit.user.shopName}.`);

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
            statCard({ label: "Pendapatan bulan ini", value: rupiah(counts?.revenueThisMonth ?? 0), note: "Setelah biaya admin, tanpa ongkir", iconName: "wallet", tone: "green" }),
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
        const awaiting = order.status === "packed" && order.trackingNumber; // nomor sudah dibuat, belum dijemput
        if (order.courier) courier.append(el("p", "font-bold text-ink", order.courier), el("p", "text-[12px] text-[#5B6661]", order.trackingNumber ?? ""));
        else courier.append(el("span", "text-[#5B6661]", "Belum ada"));
        if (awaiting) courier.append(el("p", "mt-1 text-[12px] font-semibold text-[#7A5A00]", "Menunggu dijemput"));
        const actions = el("td", "text-right");
        actions.append(this.#action(order));
        row.append(info, el("td", "", order.buyerName), el("td", "whitespace-nowrap font-bold", rupiah(order.total)), status, courier, actions);
        return row;
    }

    #action(order) {
        const group = el("div", "flex flex-wrap justify-end gap-2");
        const add = (label, variant, handler, iconName = null) => {
            const control = button(label, variant, { size: "sm", icon: iconName });
            control.addEventListener("click", () => handler(control));
            group.append(control);
        };
        if (order.status === "paid") {
            add("Proses Pesanan", "primary", (control) => this.#process(order, control));
        } else if (order.status === "packed" && !order.trackingNumber) {
            add("Siap Dijemput Kurir LetCycle", "primary", (control) => this.#ready(order, control), "truck");
            add("Pakai ekspedisi lain", "secondary", () => this.#ship(order));
        } else if (["packed", "shipped"].includes(order.status)) {
            group.append(linkButton("Lacak", TRACK_URL(order.id), "secondary", { size: "sm", icon: "truck" }));
        }
        add("Detail", "secondary", () => this.#detail(order));
        return group;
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

    async #ready(order, control) {
        if (!(await ConfirmDialog.open({ title: "Paket siap dijemput?", message: `Pastikan paket ${order.code} sudah dikemas rapi. Kurir LetCycle yang aktif akan diberi tahu untuk menjemput. Setelah ini pesanan tidak bisa dipindah ke ekspedisi lain.`, confirmLabel: "Siap Dijemput", danger: false }))) return;
        control.disabled = true;
        try {
            const trackingNumber = await this.#shipments.markReady(order.id);
            toast.show(`Kurir LetCycle sudah diberi tahu. Nomor pelacakan ${trackingNumber}.`);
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
        await FormDialog.open({
            title: order.code,
            description: `Pembeli: ${order.buyerName}${order.address.city ? ` · ${order.address.city}` : ""}\n`
                + (order.shippedAt ? `${order.courier ?? "Kurir -"}, resi ${order.trackingNumber ?? "-"} (dikirim ${formatDateTime(order.shippedAt)})` : `Dipesan ${formatDateTime(order.createdAt)}`)
                + (order.returnReason ? `\nAlasan pengembalian: ${order.returnReason}` : ""),
            fields: [{ name: "detail", control: { elements: this.#breakdown(order), value: null } }],
            submitLabel: "Tutup",
            onSubmit: () => true,
        });
    }

    /** Barang, lalu uang untuk penjual (Subtotal - Biaya admin = Kamu terima), lalu yang dibayar pembeli. */
    #breakdown(order) {
        const list = (rows) => {
            const box = el("dl", "grid gap-2 text-[14px]");
            for (const [label, value, strong] of rows) {
                const row = el("div", `flex justify-between gap-4 ${strong ? "border-t border-[#E1E8DC] pt-2 font-bold text-ink" : "text-[#5B6661]"}`);
                row.append(el("dt", "min-w-0 [overflow-wrap:anywhere]", label), el("dd", "shrink-0", value));
                box.append(row);
            }
            return box;
        };
        const percent = order.adminFeePercent ? ` ${order.adminFeePercent.toLocaleString("id-ID")}%` : "";
        const cancelled = ["cancelled", "returned"].includes(order.status);
        const income = list([
            ...order.items.map((item) => [`${item.name} × ${item.qty}`, rupiah(item.price * item.qty)]),
            ["Subtotal", rupiah(order.subtotal), true],
            [`Biaya admin${percent}`, `${order.adminFee ? "−" : ""}${rupiah(order.adminFee)}`],
            ["Kamu terima", rupiah(cancelled ? 0 : order.sellerIncome), true],
        ]);
        const note = cancelled ? "Pesanan dibatalkan atau dikembalikan, jadi tidak ada dana yang masuk ke saldo."
            : "Masuk ke saldo setelah pembeli menerima pesanan. Ongkir tidak dipotong biaya admin.";
        const paid = el("section", "grid gap-2 rounded-[14px] bg-paper p-4");
        paid.append(el("h3", "text-[13px] font-bold text-ink", "Dibayar pembeli"), list([
            ["Subtotal", rupiah(order.subtotal)], ["Ongkir", rupiah(order.shippingFee)], ["Biaya layanan", rupiah(order.buyerFee)], ["Total", rupiah(order.total), true],
        ]));
        return [income, el("p", "text-[12px] text-[#5B6661]", note), paid];
    }
}

new IncomingOrdersPage().init();
