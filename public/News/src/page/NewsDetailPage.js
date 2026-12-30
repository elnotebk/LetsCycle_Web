import { NewsService } from "../../../Dashboard/src/services/ContentService.js";
import { el, icon, revealPage, showGuardError } from "../../../shared/utils/dom.js";
import { formatDate } from "../../../shared/utils/format.js";

/** Detail berita (publik). Isi ditampilkan sebagai teks biasa (textContent), bukan HTML. */
class NewsDetailPage {
    async init() {
        const params = new URLSearchParams(window.location.search);
        const slug = params.get("slug") ?? "";
        const newsId = params.get("id") ?? "";
        let item = null;
        try {
            const news = new NewsService();
            if (/^[a-z0-9-]{3,160}$/.test(slug)) item = await news.getBySlug(slug);
            else if (/^[1-9]\d{0,15}$/.test(newsId)) item = await news.getById(newsId);
        } catch (error) {
            showGuardError(error.message);
            return;
        }
        if (!item) {
            showGuardError("Berita tidak ditemukan.");
            return;
        }
        document.title = `${item.title} | LetCycle`;
        // Tata letak baca (±720px): kembali, meta, judul serif, ringkasan, sampul, isi.
        document.querySelector("[data-page-header]").remove();
        const article = el("article", "mx-auto grid w-full max-w-[760px] gap-5");
        const back = el("a", "inline-flex w-fit items-center gap-1.5 text-[14px] font-bold text-[#2F6A38] hover:underline", "", { href: new URL("../../index.html", import.meta.url).href });
        back.append(icon("arrowLeft", "h-4 w-4"), document.createTextNode("Kembali ke Berita"));
        article.append(
            back,
            el("p", "text-[12px] font-bold uppercase tracking-[0.14em] text-[#2F6A38]", `Berita · ${formatDate(item.published_at)}`),
            el("h1", "font-serif text-[clamp(38px,5vw,60px)] font-normal leading-[1.02] text-teal", item.title),
        );
        if (item.excerpt) article.append(el("p", "text-[18px] leading-[1.6] text-[#3F4A46]", item.excerpt));
        if (item.coverUrl) article.append(el("img", "aspect-[16/9] w-full rounded-[24px] object-cover", "", { src: item.coverUrl, alt: "" }));
        article.append(el("div", "whitespace-pre-line text-[16px] leading-[1.85] text-ink", item.content));
        document.querySelector("[data-page-body]").append(article);
        revealPage();
    }
}

new NewsDetailPage().init();
