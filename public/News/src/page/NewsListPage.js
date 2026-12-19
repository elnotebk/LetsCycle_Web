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
            grid.append(...items.map((item) => {
                const card = el("a", "lc-card group flex flex-col overflow-hidden hover:shadow-[0_13px_28px_rgba(38,50,56,0.11)]", "", { href: new URL(`../../detail.html?slug=${encodeURIComponent(item.slug)}`, import.meta.url).href });
                const cover = el("div", "aspect-[16/9] w-full bg-[linear-gradient(135deg,#E8F0E2,#A7C957)]");
                if (item.coverUrl) cover.append(el("img", "h-full w-full object-cover", "", { src: item.coverUrl, alt: "", loading: "lazy" }));
                const text = el("div", "grid gap-2 p-5");
                text.append(
                    el("p", "text-[12px] font-semibold text-teal", formatDate(item.published_at)),
                    el("h2", "text-[17px] font-bold leading-[1.35] text-ink group-hover:text-primary", item.title),
                    el("p", "text-[13px] leading-[1.6] text-[#5B6661]", item.excerpt),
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
