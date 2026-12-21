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

    /** Kartu kategori sampah memakai kartu statis sebagai templat agar desainnya sama. */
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
            card.querySelector("[data-waste-price]").textContent = `Rp ${PRICE.format(row.price_per_kg)}`;
            return card;
        }));
    }

    async #renderNews() {
        const section = document.querySelector("[data-news-section]");
        const grid = document.querySelector("[data-news-grid]");
        if (!section || !grid) return;
        const items = await this.#news.list({ limit: 3 });
        if (!items.length) return;
        const tints = ["bg-[#E8F0E2]", "bg-[#E3EEF0]", "bg-[#EEF4DF]"];
        grid.replaceChildren(...items.map((item, index) => {
            const card = document.createElement("a");
            card.href = NEWS_DETAIL(item.slug);
            card.className = "lc-card group flex flex-col overflow-hidden transition-shadow hover:shadow-[0_16px_36px_rgba(23,74,74,0.12)]";
            const cover = document.createElement("div");
            cover.className = `aspect-[16/9] w-full ${tints[index % tints.length]}`;
            if (item.coverUrl) {
                const image = document.createElement("img");
                image.src = item.coverUrl;
                image.alt = "";
                image.loading = "lazy";
                image.className = "h-full w-full object-cover";
                cover.append(image);
            }
            const body = document.createElement("div");
            body.className = "grid flex-1 content-start gap-2 p-5";
            const meta = document.createElement("p");
            meta.className = "text-[11px] font-bold uppercase tracking-[0.14em] text-[#2F6A38]";
            meta.textContent = `Berita · ${item.published_at ? DATE.format(new Date(item.published_at)) : ""}`;
            const title = document.createElement("h3");
            title.className = "text-[18px] font-bold leading-[1.35] text-ink group-hover:text-teal";
            title.textContent = item.title;
            const excerpt = document.createElement("p");
            excerpt.className = "text-[14px] leading-[1.6] text-[#5B6661]";
            excerpt.textContent = item.excerpt;
            const more = document.createElement("span");
            more.className = "mt-1 text-[14px] font-bold text-[#2F6A38]";
            more.textContent = "Baca selengkapnya →";
            body.append(meta, title, excerpt, more);
            card.append(cover, body);
            return card;
        }));
        section.hidden = false;
    }
}

new DashboardContent().init();
