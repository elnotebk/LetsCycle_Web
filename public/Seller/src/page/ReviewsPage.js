import { SellerService } from "../../../Dashboard/src/services/SellerService.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el } from "../../../shared/utils/dom.js";
import { formatDate } from "../../../shared/utils/format.js";
import { sellerBadges, statCard } from "./SellerShared.js";

/** Ulasan Pembeli untuk produk toko ini. */
class ReviewsPage {
    #kit = new PageKit();

    async init() {
        if (!(await this.#kit.start({ access: "shop", section: "shop", active: "reviews" }))) return;
        sellerBadges(this.#kit);
        const list = el("div", "grid gap-3");
        list.append(PageKit.loading(2));
        this.#kit.body.append(list);
        try {
            const rows = await new SellerService().reviews(this.#kit.user.id);
            if (!rows.length) {
                list.replaceChildren(PageKit.empty("Belum ada ulasan.", "Ulasan muncul setelah pembeli menyelesaikan pesanan dan memberi nilai."));
                return;
            }
            const average = rows.reduce((sum, row) => sum + row.rating, 0) / rows.length;
            const summary = el("div", "grid grid-cols-2 gap-4 sm-down:grid-cols-1");
            summary.append(
                statCard({ label: "Rata-rata nilai", value: `${average.toFixed(1)} / 5`, iconName: "star", tone: "yellow" }),
                statCard({ label: "Jumlah ulasan", value: rows.length, iconName: "clipboard", tone: "teal" }),
            );
            list.replaceChildren(summary, ...rows.map((row) => {
                const card = el("article", "lc-card grid gap-2 p-5");
                const name = row.profiles?.full_name ?? "Pembeli";
                const who = el("div", "flex items-center gap-3");
                const whoText = el("div", "grid");
                whoText.append(el("strong", "text-[14px] text-ink", name), el("span", "text-[12px] text-[#5B6661]", row.products?.name ?? "Produk"));
                who.append(el("span", "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E8F0E2] text-[13px] font-bold text-teal", name.charAt(0).toUpperCase(), { "aria-hidden": "true" }), whoText);
                const head = el("p", "flex flex-wrap items-center gap-2 text-[14px]");
                head.append(
                    el("span", "text-[#B7791F]", "★".repeat(row.rating) + "☆".repeat(5 - row.rating), { "aria-label": `${row.rating} dari 5 bintang` }),
                    el("span", "text-[12px] font-normal text-[#5B6661]", formatDate(row.created_at)));
                card.append(who, head);
                if (row.comment) card.append(el("p", "text-[14px] leading-[1.6] text-ink", row.comment));
                return card;
            }));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            list.replaceChildren(PageKit.error(error.message, () => window.location.reload()));
        }
    }
}

new ReviewsPage().init();
