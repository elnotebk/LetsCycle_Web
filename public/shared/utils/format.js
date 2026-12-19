const NUMBER = new Intl.NumberFormat("id-ID");
const DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" });
const DATE_TIME = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** "Rp35.000" (format desain). */
export const rupiah = (value) => `Rp${NUMBER.format(Number(value) || 0)}`;

export const number = (value) => NUMBER.format(Number(value) || 0);

/** "19 Des 2026"; kosong bila tanggal tidak valid. */
export function formatDate(value) {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? DATE.format(date) : "";
}

/** "19 Des 2026, 23.59". */
export function formatDateTime(value) {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? DATE_TIME.format(date) : "";
}

/** "5 menit lalu", "2 hari lalu". */
export function timeAgo(value) {
    const date = new Date(value);
    const seconds = Math.round((Date.now() - date.getTime()) / 1000);
    if (!Number.isFinite(seconds)) return "";
    if (seconds < 60) return "baru saja";
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} menit lalu`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} jam lalu`;
    const days = Math.round(hours / 24);
    return days < 30 ? `${days} hari lalu` : formatDate(value);
}

/** Slug URL dari judul, mis. "Memilah Sampah" -> "memilah-sampah". */
export function slugify(text) {
    return String(text ?? "")
        .normalize("NFKD")
        .replace(/[^\w\s-]/g, "")
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 150);
}
