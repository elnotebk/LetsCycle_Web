// Skrip BIASA (bukan type="module") supaya tetap berjalan saat halaman dibuka sebagai file://.
// Dari file:// origin halaman bernilai "null" dan browser memblokir ES Modules (aturan CORS),
// sehingga ApiTestPage.js tidak akan pernah jalan. Skrip ini hanya memunculkan peringatannya.
document.addEventListener("DOMContentLoaded", function () {
    if (window.location.protocol !== "file:") return;
    var warning = document.querySelector("[data-file-warning]");
    if (warning) warning.hidden = false;
});
