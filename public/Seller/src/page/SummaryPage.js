import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { SellerService } from "../../../Dashboard/src/services/SellerService.js";
import { ProductService } from "../../../Marketplace/src/services/ProductService.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el, linkButton } from "../../../shared/utils/dom.js";
import { rupiah } from "../../../shared/utils/format.js";
import { sellerBadges, statCard } from "./SellerShared.js";

/** Ringkasan toko: pesanan per status, pendapatan bulan ini, produk, saldo. */
class SummaryPage {
    #kit = new PageKit();

    async init() {
        if (!(await this.#kit.start({ access: "shop", mode: "seller", active: "summary" }))) return;
        this.#kit.setSubtitle(`Kinerja Toko ${this.#kit.user.shopName} bulan ini.`);
        this.#kit.actions.append(linkButton("Tambah Produk", new URL("../../tambah-produk.html", import.meta.url).href, "primary", { icon: "plus" }));
        const stats = el("div", "grid grid-cols-4 gap-4 lg-down:grid-cols-2 sm-down:grid-cols-1");
        stats.append(PageKit.loading(1));
        this.#kit.body.append(stats);

        try {
            const [counts, products, balance] = await Promise.all([
                sellerBadges(this.#kit),
                new ProductService().countMineByStatus(this.#kit.user.id),
                new SellerService().balance(),
            ]);
            stats.replaceChildren(
                statCard({ label: "Perlu diproses", value: counts?.paid ?? 0, note: "Maksimal 2 hari kerja", iconName: "clipboard", tone: "yellow" }),
                statCard({ label: "Dalam pengiriman", value: counts?.shipped ?? 0, note: `${counts?.packed ?? 0} sedang dikemas`, iconName: "truck", tone: "teal" }),
                statCard({ label: "Selesai bulan ini", value: counts?.completedThisMonth ?? 0, note: "Pesanan diterima pembeli", iconName: "check", tone: "green" }),
                statCard({ label: "Pendapatan bulan ini", value: rupiah(counts?.revenueThisMonth ?? 0), note: "Belum termasuk ongkir", iconName: "wallet", tone: "green" }),
            );

            const more = el("div", "grid grid-cols-2 gap-4 sm-down:grid-cols-1");
            const productCard = el("section", "lc-card lc-card-body grid gap-3");
            productCard.append(el("h2", "lc-section-title", "Produk"), el("p", "text-[14px] text-[#5B6661]",
                `${products.all} produk: ${products.active} aktif, ${products.out_of_stock} stok habis, ${products.draft} draft${products.taken_down ? `, ${products.taken_down} diturunkan admin` : ""}.`),
            linkButton("Kelola Produk Saya", new URL("../../produk.html", import.meta.url).href, "secondary"));
            const balanceCard = el("section", "lc-card lc-card-body grid gap-3");
            balanceCard.append(el("h2", "lc-section-title", "Saldo"), el("p", "text-[14px] text-[#5B6661]",
                `Tersedia ${rupiah(balance?.available ?? 0)} · tertahan ${rupiah(balance?.on_hold ?? 0)}.`),
            linkButton("Saldo dan Penarikan", new URL("../../saldo.html", import.meta.url).href, "secondary"));
            more.append(productCard, balanceCard);
            this.#kit.body.append(more);
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            stats.replaceChildren(PageKit.error(error.message, () => window.location.reload()));
        }
    }
}

new SummaryPage().init();
