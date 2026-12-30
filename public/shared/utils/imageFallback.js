/**
 * Gambar yang gagal dimuat diganti gambar cadangan lokal, bukan ikon pecah. Berlaku untuk semua <img>,
 * termasuk yang dibuat JavaScript. Penangan "error" milik halaman (mis. inisial avatar, pesan QR) didahulukan.
 */
const FALLBACK = new URL("../../assets/img/product-placeholder.svg", import.meta.url).href;

const isBroken = (image) => image.isConnected && image.complete && image.naturalWidth === 0 && Boolean(image.getAttribute("src"));

function replaceIfBroken(image) {
    // Ubin peta diurus Leaflet sendiri.
    if (image.src === FALLBACK || image.classList.contains("leaflet-tile") || !isBroken(image)) return;
    image.removeAttribute("srcset");
    image.src = FALLBACK;
}

// Fase capture, karena "error" pada gambar tidak menggelembung. Ditunda agar penangan halaman jalan lebih dulu.
document.addEventListener("error", ({ target }) => {
    if (target instanceof HTMLImageElement) setTimeout(() => replaceIfBroken(target));
}, true);

// Gambar di HTML bisa sudah gagal sebelum modul ini berjalan.
document.querySelectorAll("img").forEach(replaceIfBroken);
