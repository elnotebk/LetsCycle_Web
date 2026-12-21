/**
 * Navbar pil melayang (redesign) yang digambar ke <header data-site-header>.
 * Diimpor SEBELUM NavbarComponent supaya [data-navbar-auth] sudah ada saat navbar dipasang.
 *
 * Atribut opsional pada <header>:
 *   data-variant="admin"  -> logo + badge "Panel Admin" + cari admin (Panel Admin)
 *   data-sell-button      -> tampilkan pill "+ Jual Produk" (Marketplace)
 */
const page = (path) => new URL(path, import.meta.url).href;
const MARKETPLACE_URL = page("../../Marketplace/index.html");
const ADMIN_USERS_URL = page("../../AdminPanel/pengguna.html");

const LEAF = '<svg class="h-5 w-5 shrink-0 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path></svg>';
const SEARCH_ICON = '<svg class="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6661]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';
const NAV_LINK = "nav-link relative whitespace-nowrap py-2 text-[14px] font-medium text-[#3F4A46] transition-colors hover:text-teal aria-[current=page]:font-semibold aria-[current=page]:text-teal aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:-bottom-0.5 aria-[current=page]:after:h-[2px] aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-teal aria-[current=page]:after:content-['']";
const SEARCH_INPUT = "h-11 w-full rounded-full border border-[#E1E8DC] bg-[#F5F7F2] pl-11 pr-4 text-[14px] text-ink outline-none placeholder:text-[#5B6661] focus:border-[#3A7D44] focus:bg-white";

function navLinks() {
    return `<a class="${NAV_LINK}">Home</a><a class="${NAV_LINK}">Lokasi Penukaran</a><a class="${NAV_LINK}">Marketplace</a>`;
}

function searchForm(id, admin) {
    const action = admin ? ADMIN_USERS_URL : MARKETPLACE_URL;
    const label = admin ? "Cari pengguna, produk, atau pesanan" : "Cari produk plastik daur ulang";
    return `<form class="relative w-full" action="${action}" method="get" role="search">
            <label class="sr-only" for="${id}">${label}</label>${SEARCH_ICON}
            <input class="${SEARCH_INPUT}" id="${id}" name="q" type="search" maxlength="60" placeholder="${label}">
        </form>`;
}

export function renderSiteHeader(header = document.querySelector("[data-site-header]")) {
    if (!header) return;
    const admin = header.dataset.variant === "admin";
    header.classList.add("site-header", "sticky", "top-0", "z-30", "px-4", "pt-4", "mobile:px-3", "mobile:pt-3");
    header.innerHTML = `
        <div class="mx-auto flex h-[66px] max-w-[1360px] items-center gap-5 rounded-full border border-[#E1E8DC] bg-white/95 pl-6 pr-3 shadow-[0_12px_32px_rgba(23,74,74,0.10)] backdrop-blur lg-down:gap-3 mobile:h-[58px] mobile:pl-4 mobile:pr-2">
            <a class="brand inline-flex shrink-0 items-center gap-2 text-[21px] font-extrabold tracking-[-0.5px] text-teal mobile:text-[19px]" href="${page("../../Dashboard/index.html")}" aria-label="LetCycle, halaman utama">
                ${LEAF}<span class="tiny:sr-only">Let<span class="text-primary">Cycle</span></span>
            </a>
            ${admin
                ? '<span class="shrink-0 rounded-full bg-[#ECEBFA] phone:hidden px-3 py-1 text-[12px] font-bold text-[#3F3A8C]">Panel Admin</span>'
                : `<nav class="main-nav flex items-center gap-6 lg-down:hidden" aria-label="Navigasi utama">${navLinks()}</nav>`}
            <div class="${admin ? "ml-auto w-[min(100%,380px)]" : "min-w-0 flex-1"} tablet:hidden">${searchForm("site-search", admin)}</div>
            <div class="relative ml-auto flex shrink-0 items-center gap-2" data-navbar-auth></div>
            ${admin ? "" : `<button class="hidden h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border border-[#E1E8DC] bg-white text-teal hover:bg-[#F5F7F2] lg-down:grid" type="button" aria-label="Buka menu" aria-expanded="false" aria-controls="site-drawer" data-drawer-toggle>
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"></line><line x1="4" y1="12" x2="20" y2="12"></line><line x1="4" y1="17" x2="20" y2="17"></line></svg>
            </button>`}
        </div>
        ${admin ? "" : `<div class="mx-auto mt-2 max-w-[1360px] rounded-[24px] border border-[#E1E8DC] bg-white p-4 shadow-[0_12px_32px_rgba(23,74,74,0.12)]" id="site-drawer" hidden>
            <div class="hidden tablet:block">${searchForm("site-search-mobile", false)}</div>
            <nav class="main-nav mt-2 grid gap-1 [&_.nav-link]:min-h-[44px] [&_.nav-link]:rounded-[12px] [&_.nav-link]:px-3 [&_.nav-link]:py-3 [&_.nav-link]:after:hidden [&_.nav-link[aria-current=page]]:bg-[#E8F0E2]" aria-label="Navigasi utama (menu)">${navLinks()}</nav>
        </div>`}`;

    const toggle = header.querySelector("[data-drawer-toggle]");
    const drawer = header.querySelector("#site-drawer");
    toggle?.addEventListener("click", () => {
        drawer.hidden = !drawer.hidden;
        toggle.setAttribute("aria-expanded", String(!drawer.hidden));
        toggle.setAttribute("aria-label", drawer.hidden ? "Buka menu" : "Tutup menu");
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && drawer && !drawer.hidden) {
            drawer.hidden = true;
            toggle.setAttribute("aria-expanded", "false");
            toggle.focus();
        }
    });
}

renderSiteHeader();
