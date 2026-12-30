import { el, icon } from "../utils/dom.js";

/** Potongan bersama menu samping akun, toko, dan admin. */

/** Layar kecil: menu berupa pil yang bisa digeser, tidak dilipat. */
export const NARROW = window.matchMedia("(max-width: 900px)");

/** Lingkaran merah berisi angka; word dibacakan pembaca layar, mis. "3 baru". */
export function countBadge(count, word = "baru") {
    const badge = el("span", "lc-badge relative shrink-0 bg-[#C0392B]");
    badge.append(el("span", "", count > 99 ? "99+" : String(count), { "aria-hidden": "true" }), el("span", "sr-only", `${count} ${word}`));
    return badge;
}

export function menuLink(item, { active, count = 0, word = "baru" }) {
    const isActive = item.key === active;
    const link = el("a", `flex min-h-[44px] items-center gap-3 rounded-[12px] border-l-[3px] px-3 text-[14px] font-semibold focus-visible:-outline-offset-2 tablet:shrink-0 tablet:whitespace-nowrap tablet:rounded-full tablet:border tablet:px-4 ${isActive
        ? "border-primary bg-[#E8F0E2] text-[#2F6A38] tablet:border-[#C9D8C2]"
        : "border-transparent text-ink hover:bg-[#F5F7F2] tablet:border-[#E1E8DC] tablet:bg-white"}`, "",
    { href: item.href, "aria-current": isActive ? "page" : null, dataset: { menuKey: item.key } });
    link.append(icon(item.icon), el("span", "flex-1", item.label));
    if (count) link.append(countBadge(count, word));
    return link;
}

/**
 * Judul yang bisa diklik + menu yang melipat. Angka hanya tampil di judul saat menunya tertutup.
 * open = objek { [key]: boolean } milik pemanggil, supaya pilihan bertahan saat menu digambar ulang.
 */
export function foldable({ key, open, heading, nav, total = 0, word = "baru", className = "" }) {
    const toggle = el("button", `flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-[14px] text-left hover:bg-[#F5F7F2] focus-visible:-outline-offset-2 ${className}`, "",
        { type: "button", "aria-controls": nav.id, dataset: { menuKey: `toggle-${key}` } });
    const badge = countBadge(total, word);
    const arrow = icon("chevron", "h-[18px] w-[18px] text-[#5B6661] transition-transform duration-[260ms]");
    toggle.append(...heading, badge, arrow);
    const fold = el("div", "lc-fold");
    const inner = el("div");
    inner.append(nav);
    fold.append(inner);
    const show = () => {
        const isOpen = Boolean(open[key]);
        toggle.setAttribute("aria-expanded", String(isOpen));
        fold.classList.toggle("is-open", isOpen);
        arrow.classList.toggle("rotate-180", isOpen);
        badge.hidden = isOpen || total === 0;
    };
    toggle.addEventListener("click", () => {
        open[key] = !open[key];
        show();
    });
    show();
    return [toggle, fold];
}

/** Mengganti isi menu samping tanpa kehilangan fokus keyboard dan posisi geser pil. */
export function redraw(root, nodes) {
    const focused = root.contains(document.activeElement) ? document.activeElement.dataset.menuKey : null;
    const scrolled = Object.fromEntries([...root.querySelectorAll("nav")].map((nav) => [nav.id, nav.scrollLeft]));
    root.replaceChildren(...nodes);
    root.querySelectorAll("nav").forEach((nav) => { nav.scrollLeft = scrolled[nav.id] ?? 0; });
    if (focused) root.querySelector(`[data-menu-key="${focused}"]`)?.focus({ preventScroll: true });
}
