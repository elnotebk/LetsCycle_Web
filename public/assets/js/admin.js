// Halaman Kelola Produk: minta konfirmasi sebelum form bertanda data-confirm dikirim.
// Berupa berkas terpisah karena kebijakan keamanan situs (CSP) melarang script inline.
document.addEventListener("submit", (event) => {
    const message = event.target instanceof HTMLFormElement ? event.target.dataset.confirm : undefined;
    if (message && !window.confirm(message)) {
        event.preventDefault();
    }
});
