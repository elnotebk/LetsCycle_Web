import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { el, icon } from "../../../shared/utils/dom.js";

/** Badge "Pesanan Masuk" di sidebar = pesanan yang sudah dibayar dan perlu diproses. */
export async function sellerBadges(kit, orders = new OrderService()) {
    try {
        const counts = await orders.sellerCounts(kit.user.id);
        await kit.refreshSidebar({ incoming: counts.paid });
        return counts;
    } catch {
        return null;
    }
}

/** Kartu statistik (desain: label + ikon pastel di kanan, angka serif besar, keterangan kecil). */
export function statCard({ label, value, note = "", iconName, tone = "green", highlight = false, href = null, noteAccent = false }) {
    const tones = {
        green: "bg-[#E8F0E2] text-[#2F6A38]",
        yellow: "bg-[#FBEFD9] text-[#8A5A00]",
        teal: "bg-[#E3EEF0] text-teal",
        red: "bg-[#FBE3E1] text-[#C0392B]",
        purple: "bg-[#ECEBFA] text-[#3F3A8C]",
    };
    const card = el(href ? "a" : "div", highlight
        ? "relative grid content-start gap-2 overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#174A4A,#2F6A38)] p-5 text-white"
        : `lc-stat ${href ? "transition-[border-color,box-shadow] hover:border-[#C9D8C2] hover:shadow-[0_10px_24px_rgba(23,74,74,0.08)]" : ""}`, "", { href });
    const head = el("div", "flex items-start justify-between gap-3");
    head.append(el("p", `text-[13px] font-semibold ${highlight ? "text-white/85" : "text-[#5B6661]"}`, label));
    if (iconName && !highlight) {
        const badge = el("span", `lc-stat-icon h-9 w-9 ${tones[tone]}`);
        badge.append(icon(iconName, "h-[18px] w-[18px]"));
        head.append(badge);
    }
    card.append(head, el("p", `font-serif text-[clamp(32px,3vw,44px)] leading-none [overflow-wrap:anywhere] ${highlight ? "text-white" : "text-teal"}`, value, { dataset: { statValue: "" } }));
    if (note) card.append(el("p", `text-[12px] ${highlight ? "text-white/80" : noteAccent ? "font-semibold text-[#2F6A38]" : "text-[#5B6661]"}`, note));
    return card;
}
