const KEY = "letcycle_pending_confirmation";
const PAGE_URL = new URL("konfirmasi.html", import.meta.url).href;

/**
 * Email yang menunggu konfirmasi: { email, next, sentAt }. Disimpan di sessionStorage (hanya tab ini),
 * bukan di alamat halaman, supaya email tidak ikut tercatat di riwayat browser atau log server.
 */
export class PendingConfirmation {
    static read() {
        try {
            const value = JSON.parse(window.sessionStorage.getItem(KEY));
            return typeof value?.email === "string" && value.email ? value : null;
        } catch {
            return null;
        }
    }

    static save(value) {
        window.sessionStorage.setItem(KEY, JSON.stringify(value));
        return value;
    }

    static clear() {
        window.sessionStorage.removeItem(KEY);
    }

    /** sentAt kosong = halaman konfirmasi langsung mengirim kode baru. */
    static open({ email, next = null, sentAt = null }) {
        PendingConfirmation.save({ email, next, sentAt });
        window.location.assign(PAGE_URL);
    }
}
