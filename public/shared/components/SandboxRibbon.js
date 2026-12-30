import { el, icon } from "../utils/dom.js";

/** Pita kuning MODE UJI (app_settings.payment_environment = sandbox). */
export function sandboxRibbon(text) {
    const ribbon = el("p", "flex items-center gap-2.5 rounded-[14px] border border-[#F0D9A8] bg-[#FFF8E6] px-4 py-3 text-[13px] font-semibold text-[#7A5A00]", "", { role: "note" });
    ribbon.append(icon("alert", "h-4 w-4"), document.createTextNode(text));
    return ribbon;
}
