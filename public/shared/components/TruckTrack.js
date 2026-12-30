import { SHIPMENT_STATUS, TRUCK_PROGRESS } from "../../Dashboard/src/services/ShipmentService.js";
import { el, icon } from "../utils/dom.js";

const THEMES = {
    light: { base: "bg-[#E1E8DC]", fill: "bg-primary", truck: "bg-primary text-white shadow-[0_0_0_7px_rgba(58,125,68,0.14)]", warnFill: "bg-[#D99A1C]", warnTruck: "bg-[#8A5A00] text-white shadow-[0_0_0_7px_rgba(217,154,28,0.2)]" },
    dark: { base: "bg-white/25", fill: "bg-lime", truck: "bg-lime text-teal shadow-[0_0_0_7px_rgba(167,201,87,0.3)]", warnFill: "bg-[#F2B84B]", warnTruck: "bg-[#F2B84B] text-teal shadow-[0_0_0_7px_rgba(242,184,75,0.3)]" },
};

/**
 * Garis perjalanan dengan truk. Posisi mengikuti tahap pengiriman, bukan lokasi GPS.
 * from = status yang tampil sebelumnya: truk bergerak dari sana, bukan dari awal lagi.
 */
export function truckTrack(status, { theme = "light", from = null } = {}) {
    const progress = `${TRUCK_PROGRESS[status] ?? 0}%`;
    const start = `${TRUCK_PROGRESS[from] ?? 0}%`;
    const colors = THEMES[theme];
    const warning = status === "failed";
    const track = el("div", "relative mx-5 h-10", "", { role: "img", "aria-label": `Tahap pengiriman: ${SHIPMENT_STATUS[status]?.label ?? status}`, dataset: { status } });
    const fill = el("span", `lc-grow absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full ${warning ? colors.warnFill : colors.fill}`);
    fill.style.width = progress;
    const truck = el("span", `lc-truck absolute top-0 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full ${warning ? colors.warnTruck : colors.truck}`);
    truck.style.left = progress;
    for (const part of [fill, truck]) part.style.setProperty("--from", start);
    truck.append(icon("truck", "h-[18px] w-[18px]"));
    track.append(el("span", `absolute -inset-x-2 top-1/2 h-1.5 -translate-y-1/2 rounded-full ${colors.base}`), fill, truck);
    return track;
}
