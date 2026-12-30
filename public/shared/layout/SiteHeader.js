/**
 * Navbar pil melayang (redesign) yang digambar ke <header data-site-header>.
 * Diimpor SEBELUM NavbarComponent supaya [data-navbar-auth] sudah ada saat navbar dipasang.
 *
 * Atribut opsional pada <header>:
 *   data-variant="admin"  -> logo + badge "Panel Admin" + cari admin (Panel Admin)
 *   data-sell-button      -> tampilkan pill "+ Jual Produk" untuk pemilik toko aktif (Marketplace)
 *
 * Semua halaman selain Panel Admin memakai navbar yang sama: logo di kiri, menu tepat di tengah, aksi di kanan.
 * Pil menyusut sedikit saat halaman digulir. Halaman Marketplace mendapat ikon cari yang memanjang menjadi kolom di dalam pil.
 */
const page = (path) => new URL(path, import.meta.url).href;
const ADMIN_USERS_URL = page("../../AdminPanel/pengguna.html");

const LEAF = '<svg class="h-5 w-5 shrink-0 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path></svg>';
const SEARCH_ICON = '<svg class="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6661]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';
const NAV_LINK = "nav-link inline-flex min-h-[40px] items-center whitespace-nowrap rounded-full px-4 text-[14px] font-medium text-[#3F4A46] transition-colors duration-200 hover:bg-[#174A4A]/5 hover:text-teal aria-[current=page]:bg-[#E3EEDD] aria-[current=page]:font-semibold aria-[current=page]:text-teal";
const SEARCH_INPUT = "h-11 w-full rounded-full border border-[#E1E8DC] bg-[#F5F7F2] pl-11 pr-4 text-[14px] text-ink outline-none placeholder:text-[#5B6661] focus:border-[#3A7D44] focus:bg-white";

function navLinks() {
    return `<a class="${NAV_LINK}">Home</a><a class="${NAV_LINK}">Lokasi Penukaran</a><a class="${NAV_LINK}">Marketplace</a>`;
}

/** Pencarian pengguna di Panel Admin. */
function adminSearch() {
    const label = "Cari pengguna, produk, atau pesanan";
    return `<form class="relative w-full" action="${ADMIN_USERS_URL}" method="get" role="search">
            <label class="sr-only" for="site-search">${label}</label>${SEARCH_ICON}
            <input class="${SEARCH_INPUT}" id="site-search" name="q" type="search" maxlength="60" placeholder="${label}">
        </form>`;
}

/** Ikon yang memanjang menjadi kolom cari (ProductSearch), dimuat hanya saat pertama kali dipakai. */
function searchButton() {
    return `<div class="relative flex min-w-0 flex-1 justify-end tablet:static"><button class="nav-search-trigger grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full text-teal hover:bg-[#E8F0E2]" type="button" aria-label="Cari produk" aria-expanded="false" data-catalog-search>
                <svg class="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            </button></div>`;
}

/** Jarak gulir untuk menyusut dan kembali dibedakan supaya pil tidak berkedip di sekitar batas. */
const SHRINK_AT = 56;
const EXPAND_AT = 16;

function shrinkOnScroll(header) {
    let compact = false;
    const sync = () => {
        const next = window.scrollY > (compact ? EXPAND_AT : SHRINK_AT);
        if (next === compact) return;
        compact = next;
        header.classList.toggle("is-compact", compact);
    };
    window.addEventListener("scroll", sync, { passive: true });
    sync();
}

function adminHeader() {
    return `
        <div class="mx-auto flex h-[66px] max-w-[1360px] items-center gap-5 rounded-full border border-[#E1E8DC] bg-white/95 pl-6 pr-3 shadow-[0_12px_32px_rgba(23,74,74,0.10)] backdrop-blur lg-down:gap-3 mobile:h-[58px] mobile:pl-4 mobile:pr-2">
            ${brand()}
            <span class="shrink-0 rounded-full bg-[#ECEBFA] phone:hidden px-3 py-1 text-[12px] font-bold text-[#3F3A8C]">Panel Admin</span>
            <div class="ml-auto w-[min(100%,380px)] tablet:hidden">${adminSearch()}</div>
            <div class="relative ml-auto flex shrink-0 items-center gap-2" data-navbar-auth></div>
        </div>`;
}

/** compact: di HP hanya daun, supaya ikon cari muat di halaman Marketplace. */
function brand(compact = false) {
    return `<a class="brand inline-flex shrink-0 items-center gap-2 text-[21px] font-extrabold tracking-[-0.5px] text-teal mobile:text-[19px]" href="${page("../../Dashboard/index.html")}" aria-label="LetCycle, halaman utama">
                ${LEAF}<span class="${compact ? "phone:sr-only" : "tiny:sr-only"}">Let<span class="text-primary">Cycle</span></span>
            </a>`;
}

function siteHeader(marketplace) {
    return `
        <div class="site-pill">
            <div class="nav-start flex">${brand(marketplace)}</div>
            <nav class="main-nav flex shrink-0 items-center gap-1 lg-down:hidden" aria-label="Navigasi utama">${navLinks()}</nav>
            <div class="flex min-w-0 flex-1 items-center justify-end gap-1">
                ${marketplace ? searchButton() : ""}
                <div class="relative flex shrink-0 items-center gap-1" data-navbar-auth></div>
                <button class="hidden h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full text-teal transition-colors duration-200 hover:bg-[#E8F0E2] aria-expanded:bg-[#E8F0E2] lg-down:grid" type="button" aria-label="Buka menu" aria-expanded="false" aria-controls="site-drawer" data-drawer-toggle>
                    <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"></line><line x1="4" y1="12" x2="20" y2="12"></line><line x1="4" y1="17" x2="20" y2="17"></line></svg>
                </button>
            </div>
        </div>
        <div class="nav-pop mx-auto mt-2 max-w-[1312px] rounded-[24px] border border-[#E1E8DC] bg-white p-3 shadow-[0_18px_40px_rgba(23,74,74,0.16)]" id="site-drawer" hidden>
            <nav class="main-nav grid gap-1 [&_.nav-link]:min-h-[46px]" aria-label="Navigasi utama (menu)">${navLinks()}</nav>
        </div>`;
}

export function renderSiteHeader(header = document.querySelector("[data-site-header]")) {
    if (!header) return;
    if (header.dataset.variant === "admin") {
        header.classList.add("site-header", "sticky", "top-0", "z-30", "px-4", "pt-4", "mobile:px-3", "mobile:pt-3");
        header.innerHTML = adminHeader();
        return;
    }
    header.classList.add("site-header", "float-header", "sticky", "top-0", "z-30");
    header.innerHTML = siteHeader(window.location.pathname.toLowerCase().includes("/marketplace/"));
    shrinkOnScroll(header);

    const toggle = header.querySelector("[data-drawer-toggle]");
    const drawer = header.querySelector("#site-drawer");
    const setDrawer = (open) => {
        drawer.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
    };
    toggle.addEventListener("click", () => setDrawer(drawer.hidden));
    document.addEventListener("click", (event) => !drawer.hidden && !header.contains(event.target) && setDrawer(false));
    let search = null;
    const searchTrigger = header.querySelector("[data-catalog-search]");
    searchTrigger?.addEventListener("click", async () => {
        setDrawer(false);
        search ??= import("../../Marketplace/src/component/ProductSearch.js").then(({ ProductSearch }) => new ProductSearch(header, searchTrigger));
        try {
            (await search).open();
        } catch {
            search = null; // gagal dimuat (mis. offline): boleh dicoba lagi
        }
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !drawer.hidden) {
            setDrawer(false);
            toggle.focus();
        }
    });
}

renderSiteHeader();
