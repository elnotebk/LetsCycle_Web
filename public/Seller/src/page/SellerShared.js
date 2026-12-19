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

/** Kartu statistik (desain: ikon berwarna, angka besar, keterangan kecil). */
export function statCard({ label, value, note = "", iconName, tone = "green" }) {
    const tones = {
        green: "bg-[#E3F0DC] text-[#2F6A38]",
        yellow: "bg-[#FBEFC9] text-[#7A5A00]",
        teal: "bg-[#DDEDEE] text-teal",
        red: "bg-[#FBE3E1] text-[#8F342F]",
        purple: "bg-[#ECEBFA] text-[#3F3A8C]",
    };
    const card = el("div", "lc-stat");
    const badge = el("span", `lc-stat-icon ${tones[tone]}`);
    badge.append(icon(iconName, "h-5 w-5"));
    const text = el("div", "grid min-w-0 gap-0.5");
    text.append(el("p", "text-[13px] font-semibold text-[#5B6661]", label), el("p", "text-[26px] font-extrabold leading-tight text-ink [overflow-wrap:anywhere]", value));
    if (note) text.append(el("p", "text-[12px] text-[#5B6661]", note));
    card.append(badge, text);
    return card;
}
