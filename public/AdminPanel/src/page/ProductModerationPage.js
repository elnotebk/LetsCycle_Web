import { AdminService } from "../../../Dashboard/src/services/AdminService.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, linkButton } from "../../../shared/utils/dom.js";
import { rupiah } from "../../../shared/utils/format.js";
import { actionGroup, chipWithNote, dataTable, searchBox, twoLine } from "./AdminShared.js";

/** Moderasi Produk: turunkan (takedown) dengan alasan atau pulihkan; penjual mendapat notifikasi. */
class ProductModerationPage {
    #kit = new PageKit();
    #admin = new AdminService();
    #filter = { status: "all", search: "" };
    #list = el("div");

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "products" }))) return;
        const tabs = PageKit.tabs([
            { key: "all", label: "Semua" }, { key: "active", label: "Aktif" }, { key: "taken_down", label: "Diturunkan" },
            { key: "draft", label: "Draft" }, { key: "out_of_stock", label: "Stok Habis" },
        ], "all", (key) => {
            this.#filter.status = key;
            this.#load();
        }, "Status produk");
        this.#kit.body.append(tabs, searchBox("Cari nama produk", (value) => {
            this.#filter.search = value;
            this.#load();
        }), this.#list);
        await this.#load();
    }

    async #load() {
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const rows = await this.#admin.listProducts(this.#filter);
            this.#list.replaceChildren(dataTable(["Produk", "Toko", "Harga", "Stok", "Status", "Aksi"], rows.map((product) => [
                twoLine(product.name, product.product_categories?.name ?? ""),
                product.profiles?.shop_name ?? product.profiles?.full_name ?? "-",
                rupiah(product.price),
                String(product.stock),
                chipWithNote(StatusChip.create(product.status), product.takedown_reason),
                actionGroup(
                    linkButton("Lihat", new URL(`../../../Marketplace/produk.html?id=${product.id}`, import.meta.url).href, "secondary", { size: "sm" }),
                    this.#control(product),
                ),
            ])));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #control(product) {
        const takingDown = product.status !== "taken_down";
        const control = button(takingDown ? "Turunkan" : "Pulihkan", takingDown ? "danger" : "primary", { size: "sm" });
        control.addEventListener("click", async () => {
            const done = await FormDialog.open({
                title: takingDown ? `Turunkan "${product.name}"?` : `Pulihkan "${product.name}"?`,
                description: takingDown ? "Produk disembunyikan dari Marketplace dan penjual tidak bisa menampilkannya lagi sampai dipulihkan." : "Produk kembali tampil bila stoknya tersedia.",
                fields: takingDown ? [{ name: "reason", label: "Alasan penurunan", type: "textarea", required: true, maxlength: 300 }] : [],
                submitLabel: takingDown ? "Turunkan" : "Pulihkan",
                danger: takingDown,
                onSubmit: async (values) => {
                    if (takingDown && values.reason.length < 5) throw fieldErrors({ reason: "Alasan minimal 5 karakter." });
                    await this.#admin.setProductStatus(product.id, takingDown ? "taken_down" : "active", values.reason ?? "");
                },
            });
            if (done) {
                toast.show(takingDown ? "Produk diturunkan." : "Produk dipulihkan.");
                await this.#load();
            }
        });
        return control;
    }
}

new ProductModerationPage().init();
