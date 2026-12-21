import { CatalogService } from "../../../Dashboard/src/services/ContentService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el } from "../../../shared/utils/dom.js";
import { rupiah, slugify } from "../../../shared/utils/format.js";
import { actionGroup, dataTable } from "./AdminShared.js";

const ACTIVE = { true: { label: "Aktif", tone: "green" }, false: { label: "Nonaktif", tone: "gray" } };

/** Kategori produk & kategori/harga sampah per kg. */
class CategoriesPage {
    #kit = new PageKit();
    #catalog = new CatalogService();
    #products = el("div");
    #waste = el("div");

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "categories" }))) return;
        const section = (title, onAdd, container) => {
            const head = el("div", "flex flex-wrap items-center justify-between gap-3");
            const add = button("Tambah", "primary", { size: "sm", icon: "plus" });
            add.addEventListener("click", onAdd);
            head.append(el("h2", "lc-section-title", title), add);
            const box = el("section", "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3");
            box.append(head, container);
            return box;
        };
        this.#kit.body.append(
            section("Kategori produk", () => this.#editProduct(), this.#products),
            section("Kategori & harga sampah", () => this.#editWaste(), this.#waste),
        );
        await this.#load();
    }

    async #load() {
        try {
            const [products, waste] = await Promise.all([this.#catalog.productCategories(), this.#catalog.wasteCategories(true)]);
            this.#products.replaceChildren(dataTable(["Nama", "Slug", "Aksi"], products.map((row) => [
                row.name, el("code", "text-[13px]", row.slug), this.#actions(() => this.#editProduct(row), () => this.#remove("product_categories", row)),
            ]), { minWidth: "min-w-[520px]" }));
            this.#waste.replaceChildren(dataTable(["Jenis sampah", "Harga per kg", "Status", "Aksi"], waste.map((row) => [
                row.name, rupiah(row.price_per_kg), StatusChip.create(String(row.is_active), ACTIVE),
                this.#actions(() => this.#editWaste(row), () => this.#remove("waste_categories", row)),
            ]), { minWidth: "min-w-[560px]" }));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#products.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #actions(onEdit, onRemove) {
        const edit = button("Edit", "secondary", { size: "sm", icon: "pen" });
        edit.addEventListener("click", onEdit);
        const remove = button("Hapus", "danger", { size: "sm", icon: "trash" });
        remove.addEventListener("click", onRemove);
        return actionGroup(edit, remove);
    }

    async #editProduct(row = null) {
        const saved = await FormDialog.open({
            title: row ? "Edit kategori produk" : "Tambah kategori produk",
            fields: [
                { name: "name", label: "Nama", value: row?.name ?? "", required: true, maxlength: 50 },
                { name: "slug", label: "Slug", value: row?.slug ?? "", maxlength: 50, hint: "Dipakai filter Marketplace. Kosongkan agar dibuat dari nama." },
            ],
            onSubmit: (values) => {
                const slug = slugify(values.slug || values.name).slice(0, 50);
                if (values.name.length < 2) throw fieldErrors({ name: "Nama minimal 2 karakter." });
                if (slug.length < 2) throw fieldErrors({ slug: "Slug minimal 2 karakter." });
                return this.#catalog.save("product_categories", { name: values.name, slug }, row?.id ?? null);
            },
        });
        if (saved) {
            toast.show("Kategori tersimpan.");
            await this.#load();
        }
    }

    async #editWaste(row = null) {
        const saved = await FormDialog.open({
            title: row ? "Edit kategori sampah" : "Tambah kategori sampah",
            fields: [
                { name: "name", label: "Jenis sampah", value: row?.name ?? "", required: true, maxlength: 60 },
                { name: "price_per_kg", label: "Harga per kg (Rp)", type: "number", value: row?.price_per_kg ?? "", required: true, min: 0, step: 100 },
                { name: "description", label: "Keterangan", type: "textarea", value: row?.description ?? "", maxlength: 300 },
                { name: "is_active", label: "Tampilkan ke pengguna", type: "checkbox", value: row?.is_active ?? true },
            ],
            onSubmit: (values) => {
                const price = Number(values.price_per_kg);
                if (!Number.isInteger(price) || price < 0) throw fieldErrors({ price_per_kg: "Harga harus angka bulat 0 atau lebih." });
                return this.#catalog.save("waste_categories", { name: values.name, price_per_kg: price, description: values.description, is_active: values.is_active }, row?.id ?? null);
            },
        });
        if (saved) {
            toast.show("Kategori sampah tersimpan.");
            await this.#load();
        }
    }

    async #remove(table, row) {
        if (!(await ConfirmDialog.open({ title: "Hapus kategori?", message: `"${row.name}" akan dihapus.` }))) return;
        try {
            await this.#catalog.remove(table, row.id);
            toast.show("Kategori dihapus.");
            await this.#load();
        } catch (error) {
            await this.#kit.fail(error);
        }
    }
}

new CategoriesPage().init();
