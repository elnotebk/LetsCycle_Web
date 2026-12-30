import { el, icon } from "../../../shared/utils/dom.js";
import { ProductService } from "../services/ProductService.js";

const CATALOG_URL = new URL("../../index.html", import.meta.url).href;
const PRODUCT_URL = new URL("../../produk.html", import.meta.url).href;
const DELAY_MS = 250;
const MAX_ROWS = 5;

/**
 * Pencarian produk di navbar: ikon cari memanjang menjadi kolom di dalam pil (gayanya di .nav-search).
 * Hasil muncul di bawah kolom saat mengetik; Enter atau "Lihat semua hasil" membuka katalog (?q=).
 */
export class ProductSearch {
    #service;
    #header;
    #trigger;
    #form;
    #input;
    #panel = el("div", "nav-pop thin-scrollbar absolute inset-x-0 top-[calc(100%+14px)] max-h-[calc(100dvh-110px)] overflow-y-auto rounded-[22px] border border-[#E1E8DC] bg-white p-2.5 shadow-[0_24px_60px_rgba(23,74,74,0.22)]");
    #results = el("div", "grid gap-1 empty:hidden");
    #status = el("p", "px-3 py-2 text-[13px] text-[#5B6661] empty:hidden", "", { role: "status" });
    #timer = null;
    #request = 0;

    constructor(header, trigger, service = new ProductService()) {
        this.#header = header;
        this.#trigger = trigger;
        this.#service = service;

        this.#form = el("form", "nav-search", "", { action: CATALOG_URL, method: "get", role: "search" });
        this.#input = el("input", "h-full min-w-0 flex-1 rounded-full bg-transparent pl-5 text-[14px] text-ink outline-none placeholder:text-[#5B6661] [&::-webkit-search-cancel-button]:hidden", "", {
            id: "product-search-input", name: "q", type: "search", maxlength: 60, autocomplete: "off", placeholder: "Cari tas, lampu, kursi...", "aria-label": "Cari produk daur ulang",
        });
        const close = el("button", "grid h-full w-[42px] shrink-0 cursor-pointer place-items-center rounded-full text-[#5B6661] hover:text-teal", "", { type: "button", "aria-label": "Tutup pencarian" });
        close.append(icon("close", "h-4 w-4"));
        close.addEventListener("click", () => this.close());
        this.#panel.hidden = true;
        this.#panel.append(this.#status, this.#results);
        this.#form.append(this.#input, close, this.#panel);
        trigger.after(this.#form);

        this.#form.addEventListener("submit", (event) => {
            if (!this.#input.value.trim()) event.preventDefault();
        });
        this.#input.addEventListener("input", () => {
            window.clearTimeout(this.#timer);
            this.#request++; // jawaban untuk kata sebelumnya tidak dipakai lagi
            if (!this.#input.value.trim()) this.#panel.hidden = true;
            else this.#timer = window.setTimeout(() => this.#search(), DELAY_MS);
        });
        this.#form.addEventListener("keydown", (event) => this.#onKey(event));
        // Klik di luar menyusutkan kolom. Memakai click (bukan focusout) supaya menu tidak bergeser sebelum kliknya selesai.
        document.addEventListener("click", ({ target }) => this.#isOpen && !this.#form.contains(target) && !trigger.contains(target) && this.close({ refocus: false }));
    }

    get #isOpen() {
        return this.#header.classList.contains("is-searching");
    }

    open() {
        this.#form.getBoundingClientRect(); // ukuran awal dihitung dulu supaya pembukaan pertama ikut beranimasi
        this.#header.classList.add("is-searching");
        this.#trigger.setAttribute("aria-expanded", "true");
        this.#input.focus({ preventScroll: true });
        if (this.#input.value.trim()) this.#search();
    }

    close({ refocus = true } = {}) {
        if (!this.#isOpen) return;
        window.clearTimeout(this.#timer);
        this.#request++;
        this.#panel.hidden = true;
        this.#header.classList.remove("is-searching");
        this.#trigger.setAttribute("aria-expanded", "false");
        if (refocus) this.#trigger.focus({ preventScroll: true });
    }

    async #search() {
        const term = this.#input.value.trim();
        if (!term) return;
        const request = ++this.#request;
        this.#status.textContent = "Mencari...";
        this.#panel.hidden = false;
        try {
            const products = await this.#service.list({ search: term, limit: MAX_ROWS + 1 });
            if (request !== this.#request) return;
            this.#status.textContent = products.length ? "" : `Tidak ada produk yang cocok dengan "${term}".`;
            this.#results.replaceChildren(...products.slice(0, MAX_ROWS).map((product) => this.#row(product)));
            if (products.length) {
                const all = el("a", "mt-1 flex min-h-[44px] items-center justify-center rounded-[14px] bg-[#E8F0E2] px-3 text-[14px] font-bold text-[#2F6A38] hover:bg-[#DCE9D4]", `Lihat semua hasil "${term}"`, { href: `${CATALOG_URL}?q=${encodeURIComponent(term)}` });
                this.#results.append(all);
            }
        } catch (error) {
            if (request !== this.#request) return;
            this.#results.replaceChildren();
            this.#status.textContent = error.message;
        }
    }

    #row(product) {
        const row = el("a", "flex min-w-0 items-center gap-3 rounded-[14px] p-2 hover:bg-[#F5F7F2]", "", { href: `${PRODUCT_URL}?id=${product.id}` });
        const image = product.imageUrl
            ? el("img", "h-12 w-12 shrink-0 rounded-[10px] bg-[#E8F0E2] object-cover", "", { src: product.imageUrl, alt: "" })
            : el("span", "h-12 w-12 shrink-0 rounded-[10px] bg-[#E8F0E2]", "", { "aria-hidden": "true" });
        const text = el("span", "grid min-w-0 flex-1");
        text.append(el("strong", "truncate text-[14px] text-ink", product.name), el("span", "truncate text-[12px] text-[#5B6661]", product.sellerLabel));
        row.append(image, text, el("span", "shrink-0 text-[14px] font-bold text-teal", product.formattedPrice));
        return row;
    }

    /** Panah atas/bawah berpindah antara kolom cari dan hasil; Esc atau Tab keluar menutup. */
    #onKey(event) {
        if (event.key === "Escape") {
            event.stopPropagation();
            this.close();
        } else if (event.key === "Tab") {
            window.setTimeout(() => !this.#form.contains(document.activeElement) && this.close({ refocus: false }));
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            const stops = [this.#input, ...this.#results.querySelectorAll("a")];
            const next = stops.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1);
            if (!stops.includes(document.activeElement)) return;
            event.preventDefault();
            stops[Math.min(Math.max(next, 0), stops.length - 1)].focus();
        }
    }
}
