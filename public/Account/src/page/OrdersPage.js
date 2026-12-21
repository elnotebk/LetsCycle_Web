import { orderChipMap } from "../../../Dashboard/src/models/Order.js";
import { BUYER_TABS, OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { CartService } from "../../../Dashboard/src/services/ShoppingService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon, linkButton } from "../../../shared/utils/dom.js";
import { formatDate, formatDateTime, rupiah } from "../../../shared/utils/format.js";

const TABS = [
    { key: "all", label: "Semua" }, { key: "unpaid", label: "Belum Bayar" }, { key: "packed", label: "Dikemas" },
    { key: "shipped", label: "Dikirim" }, { key: "completed", label: "Selesai" }, { key: "cancelled", label: "Dibatalkan" },
    { key: "returns", label: "Pengembalian" },
];
const PLACEHOLDER = new URL("../../../assets/img/product-placeholder.svg", import.meta.url).href;
const SHOP_URL = (sellerId) => new URL(`../../../Marketplace/index.html?toko=${encodeURIComponent(sellerId)}`, import.meta.url).href;
const CART_URL = new URL("../../../Marketplace/keranjang.html", import.meta.url).href;
const CHIPS = orderChipMap("buyer");

/** Pesanan Saya. Alur status diubah lewat RPC: bayar, batal, terima, retur. */
class OrdersPage {
    #kit = new PageKit();
    #orders = new OrderService();
    #cart = new CartService();
    #tab = new URLSearchParams(window.location.search).get("tab") ?? "all";
    #search = "";
    #list = el("div", "grid gap-4");
    #items = [];

    async init() {
        if (!(await this.#kit.start({ access: "auth", section: "account", active: "orders" }))) return;
        if (!(this.#tab in BUYER_TABS)) this.#tab = "all";

        const search = el("label", "relative block");
        search.append(icon("search", "pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#5B6661]"));
        const input = el("input", "lc-input min-h-[48px] pl-11", "", { type: "search", placeholder: "Cari berdasarkan nama toko, nomor pesanan, atau nama produk", "aria-label": "Cari pesanan" });
        input.addEventListener("input", () => {
            this.#search = input.value.trim().toLowerCase();
            this.#render();
        });
        search.append(input);

        this.#kit.body.append(PageKit.tabs(TABS, this.#tab, (key) => {
            this.#tab = key;
            this.#load();
        }, "Status pesanan"), search, this.#list);
        await this.#load();
    }

    async #load() {
        this.#list.replaceChildren(PageKit.loading());
        try {
            this.#items = await this.#orders.list({ role: "buyer", userId: this.#kit.user.id, statuses: BUYER_TABS[this.#tab] });
            this.#render();
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #render() {
        const items = this.#items.filter((order) => !this.#search || [order.code, order.shopName, ...order.items.map((item) => item.name)]
            .some((text) => String(text).toLowerCase().includes(this.#search)));
        if (items.length === 0) {
            this.#list.replaceChildren(PageKit.empty(
                this.#search ? "Pesanan tidak ditemukan." : "Belum ada pesanan di sini.",
                this.#search ? "Coba kata kunci lain." : "Yuk cari produk daur ulang di Marketplace.",
                this.#search ? null : linkButton("Belanja di Marketplace", new URL("../../../Marketplace/index.html", import.meta.url).href, "primary"),
            ));
            return;
        }
        this.#list.replaceChildren(...items.map((order) => this.#card(order)));
    }

    #card(order) {
        const card = el("article", "lc-card overflow-hidden");

        // Kepala: toko + status
        const head = el("div", "flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E8DC] px-5 py-3.5");
        const shop = el("div", "flex flex-wrap items-center gap-2.5");
        const name = el("span", "inline-flex items-center gap-2 text-[14px] font-bold text-ink");
        name.append(icon("shop", "h-4 w-4 text-[#2F6A38]"), document.createTextNode(order.shopName));
        shop.append(name, linkButton("Kunjungi Toko", SHOP_URL(order.sellerId), "secondary", { size: "sm" }));
        const status = el("div", "flex items-center gap-2.5 text-[13px] text-[#5B6661]");
        status.append(el("span", "font-mono text-[12px]", order.code), StatusChip.create(order.status, CHIPS));
        head.append(shop, status);

        // Item
        const items = el("ul", "grid");
        for (const item of order.items) {
            const row = el("li", "flex items-center gap-4 border-b border-[#E1E8DC] px-5 py-4 last:border-b-0");
            const image = el("img", "h-16 w-16 shrink-0 rounded-[10px] bg-soft object-cover", "", { src: item.imageUrl ?? PLACEHOLDER, alt: "" });
            image.addEventListener("error", () => { image.src = PLACEHOLDER; }, { once: true });
            const text = el("div", "min-w-0 flex-1");
            text.append(el("p", "text-[15px] font-bold text-ink [overflow-wrap:anywhere]", item.name), el("p", "text-[13px] text-[#5B6661]", `x${item.qty}`));
            row.append(image, text, el("span", "shrink-0 text-[14px] font-semibold text-ink", rupiah(item.price)));
            items.append(row);
        }

        // Kaki: catatan + total + tombol
        const foot = el("div", "grid gap-4 bg-[#FAFBF8] px-5 py-4 md-down:grid-cols-1 grid-cols-[minmax(0,1fr)_auto] items-end");
        foot.append(this.#note(order));
        const right = el("div", "grid justify-items-end gap-3 md-down:justify-items-start");
        const total = el("p", "flex items-baseline gap-2 text-[14px] text-ink");
        total.append(document.createTextNode("Total Pesanan:"), el("strong", "font-serif text-[30px] font-normal leading-none text-teal", rupiah(order.total)));
        right.append(total, this.#actions(order));
        foot.append(right);

        card.append(head, items, foot);
        return card;
    }

    #note(order) {
        const note = el("div", "grid gap-1 text-[13px] leading-[1.5] text-[#5B6661]");
        if (order.status === "unpaid") {
            note.append(el("p", "", `Bayar sebelum ${formatDateTime(order.payDeadline)}.`), el("p", "", "Pesanan dibatalkan otomatis jika melewati batas waktu."));
        } else if (order.status === "shipped") {
            note.append(el("p", "", `Kurir ${order.courier ?? "-"} · Resi ${order.trackingNumber ?? "-"}.`), el("p", "", "Konfirmasi pesanan diterima agar dana diteruskan ke penjual."));
        } else if (order.status === "completed") {
            const pending = order.items.filter((item) => item.productId && !order.reviewedProductIds.has(item.productId));
            if (pending.length) {
                note.append(el("p", "", `Beri penilaian sebelum ${formatDate(order.reviewDeadline)}.`), el("p", "font-semibold text-[#2F6A38]", "Nilai sekarang dan bantu pembeli lain memilih."));
            } else {
                note.append(el("p", "", "Terima kasih, semua produk sudah kamu nilai."));
            }
        } else if (order.status === "paid" || order.status === "packed") {
            note.append(el("p", "", order.status === "paid" ? "Pembayaran diterima. Menunggu penjual memproses pesanan." : "Penjual sedang mengemas pesananmu."));
        } else if (order.status === "return_requested") {
            note.append(el("p", "", `Alasan: ${order.returnReason ?? "-"}. Menunggu keputusan admin.`));
        } else {
            note.append(el("p", "", `Dipesan ${formatDate(order.createdAt)}.`));
        }
        return note;
    }

    #actions(order) {
        const group = el("div", "flex flex-wrap justify-end gap-2 md-down:justify-start");
        const add = (label, variant, handler, iconName = null) => {
            const control = button(label, variant, { icon: iconName });
            control.addEventListener("click", () => this.#run(control, () => handler(order)));
            group.append(control);
        };
        switch (order.status) {
            case "unpaid":
                add("Bayar Sekarang", "primary", (o) => this.#pay(o), "wallet");
                add("Batalkan Pesanan", "danger", (o) => this.#cancel(o));
                break;
            case "shipped":
                add("Lacak Pesanan", "primary", (o) => this.#track(o), "truck");
                add("Pesanan Diterima", "secondary", (o) => this.#complete(o));
                break;
            case "completed":
                if (order.items.some((item) => item.productId && !order.reviewedProductIds.has(item.productId))) add("Nilai", "primary", (o) => this.#review(o), "star");
                add("Beli Lagi", "secondary", (o) => this.#buyAgain(o));
                if (order.canReturn) add("Ajukan Pengembalian", "secondary", (o) => this.#requestReturn(o));
                break;
            default:
                add("Beli Lagi", "secondary", (o) => this.#buyAgain(o));
        }
        return group;
    }

    async #run(control, action) {
        control.disabled = true;
        try {
            if ((await action()) !== false) await this.#load();
        } catch (error) {
            await this.#kit.fail(error);
        } finally {
            control.disabled = false;
        }
    }

    async #pay(order) {
        const ok = await ConfirmDialog.open({ title: "Bayar pesanan?", message: `Pembayaran ${rupiah(order.total)} untuk ${order.code} disimulasikan (tanpa uang sungguhan).`, confirmLabel: "Bayar Sekarang", danger: false });
        if (!ok) return false;
        const result = await this.#orders.pay(order.id);
        if (result?.status === "cancelled") toast.show("Batas waktu pembayaran sudah lewat, pesanan dibatalkan.", "error");
        else toast.show("Pembayaran berhasil. Penjual akan segera memproses pesananmu.");
        return true;
    }

    async #cancel(order) {
        const ok = await ConfirmDialog.open({ title: "Batalkan pesanan?", message: `Pesanan ${order.code} dibatalkan dan stok produk dikembalikan.`, confirmLabel: "Ya, batalkan" });
        if (!ok) return false;
        await this.#orders.cancel(order.id);
        toast.show("Pesanan dibatalkan.");
        return true;
    }

    async #track(order) {
        await FormDialog.open({
            title: `Lacak ${order.code}`,
            description: `Kurir ${order.courier ?? "-"}, nomor resi ${order.trackingNumber ?? "-"}. Dikirim ${formatDateTime(order.shippedAt)}. Pelacakan kurir disimulasikan.`,
            fields: [],
            submitLabel: "Tutup",
            onSubmit: () => true,
        });
        return false;
    }

    async #complete(order) {
        const ok = await ConfirmDialog.open({ title: "Pesanan sudah diterima?", message: "Dana akan diteruskan ke penjual. Pastikan barang sudah kamu terima dengan baik.", confirmLabel: "Ya, sudah diterima", danger: false });
        if (!ok) return false;
        await this.#orders.complete(order.id);
        toast.show("Terima kasih! Jangan lupa beri penilaian.");
        return true;
    }

    async #review(order) {
        const pending = order.items.filter((item) => item.productId && !order.reviewedProductIds.has(item.productId));
        const saved = await FormDialog.open({
            title: "Beri penilaian",
            fields: [
                { name: "product", label: "Produk", type: "select", options: pending.map((item) => ({ value: item.productId, label: item.name })) },
                { name: "rating", label: "Bintang", type: "select", value: "5", options: [5, 4, 3, 2, 1].map((value) => ({ value, label: `${value} bintang` })) },
                { name: "comment", label: "Ulasan", type: "textarea", placeholder: "Ceritakan kualitas produk daur ulang ini.", maxlength: 1000 },
            ],
            submitLabel: "Kirim Penilaian",
            onSubmit: async (values) => {
                if (values.comment.length > 1000) throw fieldErrors({ comment: "Ulasan maksimal 1.000 karakter." });
                await this.#orders.review(order, Number(values.product), Number(values.rating), values.comment);
            },
        });
        if (saved) toast.show("Penilaian terkirim. Terima kasih!");
        return Boolean(saved);
    }

    async #buyAgain(order) {
        const available = order.items.filter((item) => item.productId);
        for (const item of available) await this.#cart.add(item.productId, item.qty);
        toast.show("Produk dimasukkan ke keranjang.");
        window.location.assign(CART_URL);
        return false;
    }

    async #requestReturn(order) {
        const saved = await FormDialog.open({
            title: "Ajukan pengembalian",
            description: "Admin akan meninjau pengajuanmu. Batas pengajuan 7 hari setelah pesanan selesai.",
            fields: [{ name: "reason", label: "Alasan", type: "textarea", required: true, placeholder: "Contoh: pot retak saat diterima.", maxlength: 500 }],
            submitLabel: "Ajukan",
            onSubmit: async (values) => {
                if (values.reason.length < 10) throw fieldErrors({ reason: "Alasan minimal 10 karakter." });
                await this.#orders.requestReturn(order.id, values.reason);
            },
        });
        if (saved) toast.show("Pengajuan pengembalian terkirim.");
        return Boolean(saved);
    }
}

new OrdersPage().init();
