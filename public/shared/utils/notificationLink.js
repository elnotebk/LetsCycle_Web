/**
 * Tujuan web untuk sebuah notifikasi. Notifikasi baru membawa data.url berisi alamat LAYAR MOBILE
 * (lihat src/shared/notificationRoutes.ts di repo mobile); yang lama hanya punya link web.
 * Hanya pola yang dikenal yang diterima; selain itu hasilnya null (tanpa tautan).
 * Alamat kurir hanya ditautkan bila pengguna boleh membuka Mode Kurir di web (courier = true).
 */
const ROUTES = [
    [/^\/orders\/pay\/(\d+)$/, (id) => `/Account/bayar.html?id=${id}`],
    [/^\/orders\/(\d+)\/tracking$/, (id) => `/Account/lacak.html?id=${id}`],
    // Alamat mobile sama untuk pembeli dan penjual; link web membedakan keduanya.
    [/^\/orders(?:\/\d+)?$/, (_, link) => (link === "/Seller/pesanan-masuk.html" ? link : "/Account/pesanan.html")],
    [/^\/shop\/orders$/, () => "/Seller/pesanan-masuk.html"],
    [/^\/shop\/balance$/, () => "/Seller/saldo.html"],
    [/^\/shop\/products$/, () => "/Seller/produk.html"],
    [/^\/deposits$/, () => "/Account/setoran.html"],
    [/^\/news\/(\d+)$/, (id) => `/News/detail.html?id=${id}`],
    [/^\/admin\/withdrawals$/, () => "/AdminPanel/penarikan.html"],
    [/^\/news$/, () => "/News/index.html"],
];
const COURIER_ROUTE = /^\/courier(?:\/(\d+))?$/;
const WEB_LINK = /^\/(?:Account|Seller|AdminPanel|Marketplace|News|Lokasi)\/[A-Za-z0-9-]+\.html(?:\?[A-Za-z0-9_.=&-]*)?$/;

/** @returns {string|null} jalur relatif terhadap folder public, mis. "/Account/lacak.html?id=12" */
export function notificationLink({ link, data }, { courier = false } = {}) {
    const webLink = typeof link === "string" && WEB_LINK.test(link) ? link : null;
    const url = typeof data?.url === "string" ? data.url : "";
    const task = url.match(COURIER_ROUTE);
    if (task) {
        if (!courier) return null;
        return task[1] ? `/Kurir/tugas.html?id=${task[1]}` : "/Kurir/index.html";
    }
    for (const [pattern, target] of ROUTES) {
        const match = url.match(pattern);
        if (match) return target(match[1], webLink);
    }
    return webLink;
}
