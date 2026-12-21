import { NewsService } from "../../../Dashboard/src/services/ContentService.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el, revealPage, showGuardError } from "../../../shared/utils/dom.js";
import { formatDate } from "../../../shared/utils/format.js";

/** Daftar berita lingkungan (publik, hanya yang terbit). */
class NewsListPage {
    async init() {
        let items;
        try {
            items = await new NewsService().list({ limit: 30 });
        } catch (error) {
            showGuardError(error.message);
            return;
        }
        const body = document.querySelector("[data-page-body]");
        if (!items.length) {
            body.append(PageKit.empty("Belum ada berita.", "Berita lingkungan dari admin LetCycle akan tampil di sini."));
        } else {
            const grid = el("div", "grid grid-cols-3 gap-5 lg-down:grid-cols-2 sm-down:grid-cols-1");
            const tints = ["bg-[#E8F0E2]", "bg-[#E3EEF0]", "bg-[#EEF4DF]", "bg-[#F3E9DF]", "bg-[#ECEFEA]"];
            grid.append(...items.map((item, index) => {
                const featured = index === 0;
                const card = el("a", `lc-card group flex flex-col overflow-hidden transition-shadow hover:shadow-[0_16px_36px_rgba(23,74,74,0.12)] ${featured ? "col-span-2 sm-down:col-span-1" : ""}`, "", { href: new URL(`../../detail.html?slug=${encodeURIComponent(item.slug)}`, import.meta.url).href });
                const cover = el("div", `${featured ? "aspect-[16/7]" : "aspect-[16/10]"} w-full ${tints[index % tints.length]}`);
                if (item.coverUrl) cover.append(el("img", "h-full w-full object-cover", "", { src: item.coverUrl, alt: "", loading: "lazy" }));
                const text = el("div", "grid flex-1 content-start gap-2 p-5");
                text.append(
                    el("p", "text-[11px] font-bold uppercase tracking-[0.14em] text-[#2F6A38]", `Berita · ${formatDate(item.published_at)}`),
                    el("h2", featured ? "font-serif text-[clamp(28px,3vw,38px)] font-normal leading-[1.1] text-teal" : "text-[18px] font-bold leading-[1.35] text-ink group-hover:text-teal", item.title),
                    el("p", "text-[14px] leading-[1.6] text-[#5B6661]", item.excerpt),
                    el("span", "mt-1 text-[14px] font-bold text-[#2F6A38]", "Baca selengkapnya →"),
                );
                card.append(cover, text);
                return card;
            }));
            body.append(grid);
        }
        revealPage();
    }
}

new NewsListPage().init();
