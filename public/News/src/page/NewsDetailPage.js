import { NewsService } from "../../../Dashboard/src/services/ContentService.js";
import { el, icon, revealPage, showGuardError } from "../../../shared/utils/dom.js";
import { formatDate } from "../../../shared/utils/format.js";

/** Detail berita (publik). Isi ditampilkan sebagai teks biasa (textContent), bukan HTML. */
class NewsDetailPage {
    async init() {
        const slug = new URLSearchParams(window.location.search).get("slug") ?? "";
        let item = null;
        try {
            item = /^[a-z0-9-]{3,160}$/.test(slug) ? await new NewsService().getBySlug(slug) : null;
        } catch (error) {
            showGuardError(error.message);
            return;
        }
        if (!item) {
            showGuardError("Berita tidak ditemukan.");
            return;
        }
        document.title = `${item.title} | LetCycle`;
        document.querySelector("[data-page-title]").textContent = item.title;
        document.querySelector("[data-page-subtitle]").textContent = `Diterbitkan ${formatDate(item.published_at)}`;

        const back = el("a", "inline-flex items-center gap-1.5 text-[14px] font-bold text-[#2F6A38] hover:underline", "", { href: new URL("../../index.html", import.meta.url).href });
        back.append(icon("arrowLeft", "h-4 w-4"), document.createTextNode("Semua berita"));
        document.querySelector("[data-page-header]").prepend(back);
        document.querySelector("[data-page-header]").classList.add("flex-col", "!items-start");

        const article = el("article", "lc-card mx-auto grid w-full max-w-[820px] overflow-hidden");
        if (item.coverUrl) article.append(el("img", "aspect-[16/8] w-full object-cover", "", { src: item.coverUrl, alt: "" }));
        const body = el("div", "grid gap-4 p-8 mobile:p-5");
        if (item.excerpt) body.append(el("p", "text-[17px] font-semibold leading-[1.6] text-teal", item.excerpt));
        body.append(el("div", "whitespace-pre-line text-[15px] leading-[1.8] text-ink", item.content));
        article.append(body);
        document.querySelector("[data-page-body]").append(article);
        revealPage();
    }
}

new NewsDetailPage().init();
