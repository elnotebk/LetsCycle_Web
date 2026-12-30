import { ShopLocationService } from "../../../Dashboard/src/services/ShopLocationService.js";
import { SellerService } from "../../../Dashboard/src/services/SellerService.js";
import { ProductService } from "../../../Marketplace/src/services/ProductService.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el, linkButton } from "../../../shared/utils/dom.js";
import { rupiah } from "../../../shared/utils/format.js";
import { sellerBadges, statCard } from "./SellerShared.js";

const PLACEHOLDER = new URL("../../../assets/img/product-placeholder.svg", import.meta.url).href;
const url = (path) => new URL(path, import.meta.url).href;

/** Ringkasan toko: pesanan per status, pendapatan bulan ini, saldo, dan produk terbaru. */
class SummaryPage {
    #kit = new PageKit();

    async init() {
        if (!(await this.#kit.start({ access: "shop", section: "shop", active: "summary" }))) return;
        this.#kit.setSubtitle("Kinerja tokomu bulan ini.");
        this.#kit.actions.append(
            linkButton("Kelola Produk Saya", url("../../produk.html"), "secondary", { icon: "box" }),
            linkButton("Tambah Produk", url("../../tambah-produk.html"), "primary", { icon: "plus" }),
        );
        const stats = el("div", "grid grid-cols-4 gap-4 lg-down:grid-cols-2 phone:grid-cols-1");
        stats.append(PageKit.loading(1));
        this.#kit.body.append(stats);
        this.#remindCity();

        try {
            const products = new ProductService();
            const [counts, latest, balance] = await Promise.all([
                sellerBadges(this.#kit),
                products.listMine(this.#kit.user.id, { pageSize: 4 }),
                new SellerService().balance(),
            ]);
            stats.replaceChildren(
                statCard({ label: "Perlu diproses", value: String(counts?.paid ?? 0), note: "Maksimal 2 hari kerja", iconName: "clipboard", tone: "yellow" }),
                statCard({ label: "Dalam pengiriman", value: String(counts?.shipped ?? 0), note: "Pesanan dikirim", iconName: "truck", tone: "teal" }),
                statCard({ label: "Selesai bulan ini", value: String(counts?.completedThisMonth ?? 0), note: "Pesanan diterima pembeli", iconName: "check", tone: "green" }),
                statCard({ label: "Pendapatan bulan ini", value: rupiah(counts?.revenueThisMonth ?? 0), note: "Setelah biaya admin, tanpa ongkir", iconName: "wallet", tone: "green" }),
            );

            const row = el("div", "grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-4 lg-down:grid-cols-1");
            const saldo = el("section", "relative grid content-start gap-3 overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#174A4A,#2F6A38)] p-6 text-white");
            saldo.append(
                el("span", "pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-white/15", "", { "aria-hidden": "true" }),
                el("h2", "text-[14px] font-semibold text-white/85", "Saldo"),
                el("p", "font-serif text-[clamp(40px,4vw,56px)] leading-none", rupiah(balance?.available ?? 0)),
                el("p", "text-[13px] text-white/80", `Setelah biaya admin · tertahan ${rupiah(balance?.on_hold ?? 0)}`),
            );
            const toBalance = el("a", "relative mt-2 inline-flex min-h-[44px] w-fit items-center gap-2 rounded-full bg-white px-5 text-[14px] font-bold text-teal hover:bg-[#F5F7F2]", "Saldo dan Penarikan →", { href: url("../../saldo.html") });
            saldo.append(toBalance);

            const list = el("section", "lc-card lc-card-body grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3");
            const head = el("div", "flex items-center justify-between gap-3");
            head.append(el("h2", "lc-section-title", "Produk"), el("a", "text-[14px] font-bold text-[#2F6A38] hover:underline", "Lihat semua", { href: url("../../produk.html") }));
            list.append(head);
            if (!latest.items.length) {
                list.append(el("p", "text-[14px] text-[#5B6661]", "Belum ada produk. Tambahkan produk pertamamu."));
            }
            for (const product of latest.items) {
                const item = el("a", "flex items-center gap-3 border-t border-[#E1E8DC] pt-3 hover:opacity-90", "", { href: url(`../../edit-produk.html?id=${product.id}`) });
                const image = el("img", "h-11 w-11 shrink-0 rounded-[12px] bg-[#E8F0E2] object-cover", "", { src: product.imageUrl ?? PLACEHOLDER, alt: "" });
                const text = el("div", "min-w-0 flex-1");
                text.append(el("p", "truncate text-[14px] font-bold text-ink", product.name), el("p", "text-[12px] text-[#5B6661]", product.status === "draft" ? "Belum ditampilkan" : `Stok ${product.stock}`));
                item.append(image, text, StatusChip.create(product.status));
                list.append(item);
            }
            row.append(saldo, list);
            this.#kit.body.append(row);
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            stats.replaceChildren(PageKit.error(error.message, () => window.location.reload()));
        }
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
