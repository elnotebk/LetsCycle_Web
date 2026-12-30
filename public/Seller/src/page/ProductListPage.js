import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";
import { CategoryService } from "../../../Marketplace/src/services/CategoryService.js";
import { ProductPublishService } from "../../../Marketplace/src/services/ProductPublishService.js";
import { ProductService } from "../../../Marketplace/src/services/ProductService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { AccountSidebar } from "../../../shared/layout/AccountSidebar.js";

const PAGE_SIZE = 10;
const SEARCH_DELAY = 300;
const PLACEHOLDER = new URL("../../../assets/img/product-placeholder.svg", import.meta.url).href;
const TAB_LABELS = { all: "Semua", active: "Aktif", out_of_stock: "Stok Habis", draft: "Draft", taken_down: "Diturunkan" };

/**
 * Produk Saya (Week 13: READ + DELETE dari UI).
 * GET /rest/v1/products?seller_id=eq.<uid> dengan filter status/kategori/pencarian dan paginasi.
 */
export class ProductListPage {
    #guard;
    #products;
    #categories;
    #publisher;
    #user = null;
    #filter = { status: "all", categoryId: null, search: "", page: 1 };
    #request = 0;
    #searchTimer = null;

    constructor(guard = new AuthGuard(), products = new ProductService(), categories = new CategoryService(),
        publisher = new ProductPublishService(products)) {
        this.#guard = guard;
        this.#products = products;
        this.#categories = categories;
        this.#publisher = publisher;
    }

    async init() {
        const guardStatus = document.querySelector("[data-guard-status]");
        try {
            this.#user = await this.#guard.requireActiveShop();
            if (!this.#user) return;
            await new AccountSidebar().render(this.#user, { section: "shop", active: "products" });
            await this.#fillCategories();
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            guardStatus.textContent = error.message;
            return;
        }
        guardStatus.remove();
        document.querySelector("[data-protected-content]").hidden = false;
        this.#readStatus();
        this.#bindEvents();
        await this.#load();
    }

    async #fillCategories() {
        const select = document.querySelector("[data-category-filter]");
        for (const category of await this.#categories.list()) select.append(new Option(category.name, String(category.id)));
    }

    /** Filter dari tautan, mis. produk.html?status=draft. */
    #readStatus() {
        const status = new URLSearchParams(window.location.search).get("status");
        const tabs = [...document.querySelectorAll("[data-status-tabs] [data-status]")];
        if (!tabs.some((tab) => tab.dataset.status === status)) return;
        this.#filter.status = status;
        tabs.forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.status === status)));
    }

    #bindEvents() {
        document.querySelectorAll("[data-status-tabs] [data-status]").forEach((tab) => {
            tab.addEventListener("click", () => {
                document.querySelectorAll("[data-status-tabs] [data-status]").forEach((other) => other.setAttribute("aria-selected", "false"));
                tab.setAttribute("aria-selected", "true");
                this.#setFilter({ status: tab.dataset.status });
            });
        });
        document.querySelector("[data-category-filter]").addEventListener("change", (event) => {
            this.#setFilter({ categoryId: event.target.value ? Number(event.target.value) : null });
        });
        document.querySelector("[data-search]").addEventListener("input", (event) => {
            window.clearTimeout(this.#searchTimer);
            this.#searchTimer = window.setTimeout(() => this.#setFilter({ search: event.target.value.trim() }), SEARCH_DELAY);
        });
        document.querySelector("[data-prev]").addEventListener("click", () => this.#setFilter({ page: this.#filter.page - 1 }, false));
        document.querySelector("[data-next]").addEventListener("click", () => this.#setFilter({ page: this.#filter.page + 1 }, false));
        document.querySelector("[data-retry]").addEventListener("click", () => this.#load());
    }

    #setFilter(changes, resetPage = true) {
        this.#filter = { ...this.#filter, ...changes, ...(resetPage ? { page: 1 } : {}) };
        this.#load();
    }

    /** Memuat daftar + jumlah per tab; jawaban lama yang datang terlambat diabaikan. */
    async #load() {
        const request = ++this.#request;
        this.#showState("loading");
        try {
            const [{ items, total }, counts] = await Promise.all([
                this.#products.listMine(this.#user.id, { ...this.#filter, pageSize: PAGE_SIZE }),
                this.#products.countMineByStatus(this.#user.id),
            ]);
            if (request !== this.#request) return;
            if (items.length === 0 && total > 0 && this.#filter.page > 1) {
                this.#filter.page -= 1; // halaman terakhir kosong setelah menghapus
                await this.#load();
                return;
            }
            this.#renderTabs(counts);
            this.#renderRows(items);
            this.#renderPaging(items.length, total);
            this.#showState(items.length ? "ready" : "empty");
        } catch (error) {
            if (request !== this.#request) return;
            if (await this.#guard.handleApiError(error)) return; // 401: sesi berakhir -> login
            document.querySelector("[data-error-message]").textContent = error.message;
            this.#showState("error");
        }
    }

    #renderTabs(counts) {
        document.querySelectorAll("[data-status-tabs] [data-status]").forEach((tab) => {
            tab.textContent = `${TAB_LABELS[tab.dataset.status]} (${counts[tab.dataset.status] ?? 0})`;
        });
        document.querySelector("[data-summary]").textContent =
            `${counts.all} produk, ${counts.active} di antaranya tampil di Marketplace.`;
    }

    #renderRows(items) {
        document.querySelector("[data-rows]").replaceChildren(...items.map((product) => this.#row(product)));
    }

    #row(product) {
        const row = this.#el("tr", "border-t border-[#E1E8DC] align-middle");

        const productCell = this.#el("td", "min-w-[240px] px-4 py-3");
        const wrap = this.#el("div", "flex items-center gap-3");
        const image = this.#el("img", "h-12 w-12 shrink-0 rounded-[12px] bg-[#E8F0E2] object-cover");
        image.src = product.imageUrl ?? PLACEHOLDER;
        image.alt = "";
        image.addEventListener("error", () => { image.src = PLACEHOLDER; }, { once: true });
        const text = this.#el("div", "min-w-0");
        text.append(
            this.#el("strong", "block max-w-[280px] text-[14px] leading-[1.35] text-ink [overflow-wrap:anywhere]", product.name),
            this.#el("span", "text-[12px] text-[#5B6661]", product.sku ? `SKU ${product.sku}` : "Tanpa SKU"),
        );
        wrap.append(image, text);
        productCell.append(wrap);

        const statusCell = this.#el("td", "px-4 py-3");
        statusCell.append(StatusChip.create(product.status));
        if (product.takedownReason) statusCell.title = `Alasan: ${product.takedownReason}`;

        const actions = this.#el("td", "px-4 py-3");
        const group = this.#el("div", "flex justify-end gap-2");
        const edit = this.#el("a", "lc-btn-secondary lc-btn-sm", "Edit");
        edit.href = `edit-produk.html?id=${product.id}`;
        edit.setAttribute("aria-label", `Edit ${product.name}`);
        const remove = this.#el("button", "lc-btn-danger lc-btn-sm", "Hapus");
        remove.type = "button";
        remove.setAttribute("aria-label", `Hapus ${product.name}`);
        remove.addEventListener("click", () => this.#delete(product, remove));
        group.append(edit, remove);
        actions.append(group);

        row.append(
            productCell,
            this.#el("td", "px-4 py-3 text-[#5B6661]", product.categoryLabel),
            this.#el("td", "whitespace-nowrap px-4 py-3 font-bold", product.formattedPrice),
            this.#el("td", "px-4 py-3 text-right", String(product.stock)),
            statusCell,
            actions,
        );
        return row;
    }

    /** Konfirmasi lewat modal buatan sendiri -> DELETE produk -> hapus fotonya di Storage -> muat ulang daftar. */
    async #delete(product, button) {
        const confirmed = await ConfirmDialog.open({
            title: "Hapus produk?",
            message: `"${product.name}" dan semua fotonya akan dihapus permanen dari LetCycle.`,
            confirmLabel: "Ya, hapus",
        });
        if (!confirmed) return;
        button.disabled = true;
        try {
            await this.#publisher.remove(product);
            toast.show(`"${product.name}" berhasil dihapus.`);
            await this.#load();
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            toast.show(error.message, "error");
            button.disabled = false;
        }
    }

    #renderPaging(shown, total) {
        const start = total === 0 ? 0 : (this.#filter.page - 1) * PAGE_SIZE + 1;
        const end = start === 0 ? 0 : start + shown - 1;
        document.querySelector("[data-page-info]").textContent = total ? `Menampilkan ${start} sampai ${end} dari ${total} produk` : "";
        document.querySelector("[data-prev]").disabled = this.#filter.page <= 1;
        document.querySelector("[data-next]").disabled = end >= total;
    }

    /** loading (baris kerangka) | ready | empty | error */
    #showState(state) {
        const rows = document.querySelector("[data-rows]");
        if (state === "loading") rows.replaceChildren(...Array.from({ length: 4 }, () => this.#skeletonRow()));
        if (state === "error") rows.replaceChildren();

        const filtered = this.#filter.status !== "all" || this.#filter.categoryId || this.#filter.search;
        document.querySelector("[data-empty-title]").textContent = filtered ? "Tidak ada produk yang cocok." : "Belum ada produk.";
        document.querySelector("[data-empty-text]").textContent = filtered
            ? "Coba ubah tab, kategori, atau kata kunci pencarian."
            : "Tambahkan produk daur ulang pertamamu agar tampil di Marketplace.";
        document.querySelector("[data-empty]").hidden = state !== "empty";
        document.querySelector("[data-error]").hidden = state !== "error";
    }

    #skeletonRow() {
        const row = this.#el("tr", "border-t border-[#E1E8DC]");
        row.setAttribute("aria-hidden", "true");
        for (const width of ["w-56", "w-20", "w-20", "w-8", "w-16", "w-32"]) {
            const cell = this.#el("td", "px-4 py-4");
            cell.append(this.#el("div", `h-4 ${width} animate-pulse rounded bg-[#ECEFEA]`));
            row.append(cell);
        }
        return row;
    }

    #el(tag, className, text = "") {
        const element = document.createElement(tag);
        element.className = className;
        if (text) element.textContent = text;
        return element;
    }
}

new ProductListPage().init();
