/**
 * Menggambar header situs (sama dengan header Dashboard/Marketplace) ke elemen
 * <header data-site-header>. Diimpor SEBELUM NavbarComponent supaya elemen
 * [data-navbar-auth] sudah ada saat navbar dipasang.
 */
const NAV_LINK = "nav-link relative py-6 text-[15px] font-semibold text-white transition-colors duration-[160ms] aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:bottom-[15px] aria-[current=page]:after:h-px aria-[current=page]:after:rounded-[2px] aria-[current=page]:after:bg-white aria-[current=page]:after:content-[''] mobile:py-[19px] mobile:text-[clamp(9px,2.6vw,12px)] mobile:aria-[current=page]:after:bottom-3";

const MARKETPLACE_URL = new URL("../../Marketplace/index.html", import.meta.url).href;

export function renderSiteHeader(header = document.querySelector("[data-site-header]")) {
    if (!header) return;
    header.className = "site-header sticky top-0 z-20 w-full bg-[linear-gradient(105deg,#174A4A,#3A7D44)] text-white shadow-[0_8px_20px_rgba(23,74,41,0.15)]";
    header.innerHTML = `
        <div class="relative mx-auto grid min-h-[72px] w-[min(100%,1280px)] grid-cols-[1fr_auto_1fr] mobile:grid-cols-[auto_1fr_auto] items-center px-7 mobile:min-h-[60px] mobile:w-full mobile:gap-2.5 mobile:px-[13px] tiny:gap-1.5 tiny:px-3.5">
            <a class="brand inline-flex w-fit items-center gap-2 text-[23px] font-extrabold tracking-[-0.8px] text-white mobile:gap-1.5 mobile:text-[17px] mobile:tracking-[-0.5px] tiny:text-[15px]" aria-label="LetCycle, halaman utama">
                <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path></svg>
                <span>LetCycle</span>
            </a>
            <div class="flex items-center gap-6 mobile:justify-self-center">
                <nav class="main-nav flex items-center gap-[30px] mobile:gap-[clamp(8px,2.8vw,17px)] tiny:gap-[7px]" aria-label="Navigasi utama">
                    <a class="${NAV_LINK}">Home</a>
                    <a class="${NAV_LINK}">Lokasi Penukaran</a>
                    <a class="${NAV_LINK}">Marketplace</a>
                </nav>
                <!-- Cari produk: membuka Marketplace dengan ?q= (desain navbar akun). -->
                <form class="relative w-[230px] xl-down:hidden" action="${MARKETPLACE_URL}" method="get" role="search">
                    <label class="sr-only" for="site-search">Cari produk plastik daur ulang</label>
                    <svg class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6661]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    <input class="min-h-[40px] w-full rounded-[10px] border-0 bg-white pl-10 pr-3 text-[14px] text-ink outline-none placeholder:text-[#7C8782] focus:shadow-[0_0_0_3px_rgba(167,201,87,0.6)]" id="site-search" name="q" type="search" maxlength="60" placeholder="Cari produk plastik daur ulang">
                </form>
            </div>
            <div class="relative flex items-center justify-self-end gap-6 text-[14px] font-bold data-[signed-in]:gap-3 mobile:gap-2 mobile:text-[10px] mobile:data-[signed-in]:gap-0 tiny:gap-1.5 tiny:text-[9px] tiny:data-[signed-in]:gap-1.5" data-navbar-auth></div>
        </div>`;
}

renderSiteHeader();
