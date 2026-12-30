import { AdminService, downloadCsv } from "../../../Dashboard/src/services/AdminService.js";
import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { ShipmentService } from "../../../Dashboard/src/services/ShipmentService.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon } from "../../../shared/utils/dom.js";

const today = () => new Date().toISOString().slice(0, 10);

/** Laporan: ekspor CSV pesanan & produk (dibuat di browser dari data yang boleh dibaca admin). */
class ReportsPage {
    #kit = new PageKit();
    #admin = new AdminService();
    #orders = new OrderService();

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "reports" }))) return;
        const grid = el("div", "grid grid-cols-2 gap-5 md-down:grid-cols-1");
        grid.append(
            this.#card("Pesanan", "Kode, status, pembeli, toko, kota, subtotal, ongkir, biaya layanan, biaya admin, total, kurir, resi, nomor pelacakan, tanggal (maks. 1.000 terbaru).", "file", () => this.#exportOrders()),
            this.#card("Produk", "Nama, toko, kategori, harga, stok, status, alasan takedown (maks. 200 terbaru).", "box", () => this.#exportProducts()),
        );
        this.#kit.body.append(grid, el("p", "lc-hint", "File CSV memakai UTF-8 dan bisa dibuka di Excel atau Google Sheets."));
    }

    #card(title, text, iconName, action) {
        const card = el("section", "lc-card lc-card-body grid gap-3");
        const head = el("div", "flex items-center gap-3");
        const badge = el("span", "lc-stat-icon bg-soft text-[#2F6A38]");
        badge.append(icon(iconName, "h-5 w-5"));
        head.append(badge, el("h2", "lc-section-title", title));
        const download = button(`Unduh CSV ${title}`, "primary", { icon: "file" });
        download.addEventListener("click", async () => {
            download.disabled = true;
            try {
                await action();
                toast.show(`CSV ${title.toLowerCase()} diunduh.`);
            } catch (error) {
                await this.#kit.fail(error);
            } finally {
                download.disabled = false;
            }
        });
        card.append(head, el("p", "text-[14px] text-[#5B6661]", text), download);
        return card;
    }

    async #exportOrders() {
        const [orders, tracking] = await Promise.all([this.#orders.listAll({ limit: 1000 }), new ShipmentService().trackingNumbers()]);
        downloadCsv(`letcycle-pesanan-${today()}.csv`, [
            ["Kode", "Status", "Pembeli", "Toko", "Kota", "Subtotal", "Ongkir", "Biaya layanan", "Biaya admin", "Total", "Kurir", "Resi", "Nomor pelacakan", "Dibuat"],
            ...orders.map((order) => [order.code, order.status, order.buyerName, order.shopName, order.address.city ?? "",
                order.subtotal, order.shippingFee, order.buyerFee, order.adminFee, order.total, order.courier ?? "", order.trackingNumber ?? "", tracking.get(order.id) ?? "", order.createdAt]),
        ]);
    }

    async #exportProducts() {
        const products = await this.#admin.listProducts();
        downloadCsv(`letcycle-produk-${today()}.csv`, [
            ["ID", "Nama", "Toko", "Kategori", "Harga", "Stok", "Status", "Alasan takedown", "Dibuat"],
            ...products.map((product) => [product.id, product.name, product.profiles?.shop_name ?? "", product.product_categories?.name ?? "",
                product.price, product.stock, product.status, product.takedown_reason ?? "", product.created_at]),
        ]);
    }
}

new ReportsPage().init();
