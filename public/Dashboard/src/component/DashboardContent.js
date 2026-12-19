import { CatalogService, NewsService } from "../services/ContentService.js";

const PRICE = new Intl.NumberFormat("id-ID");
const DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });
const NEWS_DETAIL = (slug) => new URL(`../../../News/detail.html?slug=${encodeURIComponent(slug)}`, import.meta.url).href;

/**
 * Isi Dashboard dari Supabase: harga sampah per kg (waste_categories) dan berita terbaru (news).
 * Bila data gagal dimuat, tampilan statis bawaan tetap dipakai (tidak ada halaman kosong).
 */
export class DashboardContent {
    #catalog;
    #news;

    constructor(catalog = new CatalogService(), news = new NewsService()) {
        this.#catalog = catalog;
        this.#news = news;
    }

    async init() {
        await Promise.allSettled([this.#renderWaste(), this.#renderNews()]);
    }

    /** Kartu kategori sampah memakai kartu statis pertama sebagai templat agar desainnya sama. */
    async #renderWaste() {
        const grid = document.querySelector("[data-waste-grid]");
        if (!grid) return;
        const rows = await this.#catalog.wasteCategories();
        if (!rows.length) return;
        const templates = [...grid.querySelectorAll("article")];
        grid.replaceChildren(...rows.map((row, index) => {
            const card = templates[index % templates.length].cloneNode(true);
            card.querySelector("h3").textContent = row.name;
            card.querySelector("p").textContent = row.description || "Pilah, bersihkan, lalu setor ke lokasi terdekat.";
            const price = card.querySelector("strong");
            const label = price.querySelector("span");
            label.textContent = "Harga";
            const unit = document.createElement("span");
            unit.className = price.lastElementChild?.className ?? "";
            unit.textContent = "/kg";
            price.replaceChildren(label, document.createTextNode(`Rp ${PRICE.format(row.price_per_kg)}`), unit);
            return card;
        }));
    }

    async #renderNews() {
        const section = document.querySelector("[data-news-section]");
        const grid = document.querySelector("[data-news-grid]");
        if (!section || !grid) return;
        const items = await this.#news.list({ limit: 3 });
        if (!items.length) return;
        grid.replaceChildren(...items.map((item) => {
            const card = document.createElement("a");
            card.href = NEWS_DETAIL(item.slug);
            card.className = "group flex flex-col overflow-hidden rounded-[15px] border border-line bg-white shadow-[0_5px_16px_rgba(38,50,56,0.045)] transition-[transform,box-shadow] duration-[180ms] hover:-translate-y-1 hover:shadow-[0_13px_28px_rgba(38,50,56,0.11)]";
            const cover = document.createElement("div");
            cover.className = "aspect-[16/9] w-full bg-[linear-gradient(135deg,#E8F0E2,#A7C957)]";
            if (item.coverUrl) {
                const image = document.createElement("img");
                image.src = item.coverUrl;
                image.alt = "";
                image.loading = "lazy";
                image.className = "h-full w-full object-cover";
                cover.append(image);
            }
            const body = document.createElement("div");
            body.className = "grid gap-2 p-5";
            const date = document.createElement("p");
            date.className = "text-[12px] font-semibold text-teal";
            date.textContent = item.published_at ? DATE.format(new Date(item.published_at)) : "";
            const title = document.createElement("h3");
            title.className = "text-[17px] font-bold leading-[1.35] text-ink group-hover:text-primary";
            title.textContent = item.title;
            const excerpt = document.createElement("p");
            excerpt.className = "text-[13px] leading-[1.6] text-muted";
            excerpt.textContent = item.excerpt;
            body.append(date, title, excerpt);
            card.append(cover, body);
            return card;
        }));
        section.hidden = false;
    }
}

new DashboardContent().init();
