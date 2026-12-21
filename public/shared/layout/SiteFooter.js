/**
 * Footer bersama (redesign) yang digambar ke <footer data-site-footer>.
 * data-variant="full" (Beranda: sosial, Jelajahi, Bantuan) atau ringkas (default: satu baris).
 */
const page = (path) => new URL(path, import.meta.url).href;
const HOME = page("../../Dashboard/index.html");
const LINKS = [
    ["Home", HOME],
    ["Lokasi Penukaran", page("../../Lokasi/index.html")],
    ["Marketplace", page("../../Marketplace/index.html")],
];
const LEAF = '<svg class="h-5 w-5 text-lime" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path></svg>';
const LOGO = `<a class="inline-flex items-center gap-2 text-[21px] font-extrabold tracking-[-0.5px] text-white" href="${HOME}">${LEAF}<span>Let<span class="text-lime">Cycle</span></span></a>`;
const COPYRIGHT = "© 2025 LetCycle. Bersama menjaga bumi tetap lestari.";
const LINK = "text-[14px] text-[#DCEBDD] hover:text-white hover:underline";

export function renderSiteFooter(footer = document.querySelector("[data-site-footer]")) {
    if (!footer) return;
    footer.className = "mt-auto bg-teal text-[#DCEBDD]";
    if (footer.dataset.variant === "full") {
        const social = [["ig", "Instagram"], ["f", "Facebook"], ["♪", "TikTok"]]
            .map(([text, label]) => `<a class="grid h-11 w-11 place-items-center rounded-full border border-white/25 text-[13px] font-bold text-white hover:bg-white/10" href="#kontak"><span aria-hidden="true">${text}</span><span class="sr-only">${label} LetCycle</span></a>`).join("");
        footer.innerHTML = `
            <div class="lc-container grid grid-cols-[minmax(0,1.3fr)_auto_auto] gap-x-20 gap-y-8 py-14 tablet:grid-cols-2 mobile:grid-cols-1 mobile:py-10">
                <div class="grid content-start gap-4 tablet:col-span-2 mobile:col-span-1">
                    ${LOGO}
                    <p class="max-w-[340px] text-[14px] leading-[1.6]">Menghubungkan kebiasaan baik dengan masa depan yang lebih hijau. Pilah, setor, dan tumbuh bersama LetCycle.</p>
                    <div class="flex gap-2">${social}</div>
                </div>
                <nav class="grid content-start gap-2" aria-label="Jelajahi">
                    <h2 class="mb-1 text-[14px] font-bold text-white">Jelajahi</h2>
                    ${LINKS.map(([text, href]) => `<a class="${LINK}" href="${href}">${text}</a>`).join("")}
                </nav>
                <nav class="grid content-start gap-2" aria-label="Bantuan">
                    <h2 class="mb-1 text-[14px] font-bold text-white">Bantuan</h2>
                    <a class="${LINK}" href="#cara-kerja">Cara kerja</a>
                    <a class="${LINK}" href="#tentang">Tentang kami</a>
                    <a class="${LINK}" href="#kontak">Hubungi kami</a>
                </nav>
            </div>
            <div class="lc-container flex flex-wrap justify-between gap-3 border-t border-white/15 py-5 text-[13px]">
                <p>${COPYRIGHT}</p><p>Dibuat dengan kepedulian untuk bumi ♡</p>
            </div>`;
        return;
    }
    footer.innerHTML = `
        <div class="lc-container flex flex-wrap items-center justify-between gap-x-10 gap-y-4 py-7 tablet:justify-center tablet:text-center">
            ${LOGO}
            <nav class="flex flex-wrap justify-center gap-x-6 gap-y-2" aria-label="Tautan footer">
                ${LINKS.map(([text, href]) => `<a class="${LINK}" href="${href}">${text}</a>`).join("")}
                <a class="${LINK}" href="${HOME}#kontak">Hubungi kami</a>
            </nav>
            <p class="text-[13px]">${COPYRIGHT}</p>
        </div>`;
}

renderSiteFooter();
