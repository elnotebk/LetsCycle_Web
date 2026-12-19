const KEY = "letcycle:flash";

/**
 * Pesan yang dibawa ke halaman berikutnya setelah redirect
 * (padanan redirect()->with('success', ...) / session flash di Laravel).
 */
export class Flash {
    static set(message, type = "success") {
        try {
            window.sessionStorage.setItem(KEY, JSON.stringify({ message, type }));
        } catch {
            // sessionStorage diblokir: pesan dilewati, alur tetap jalan.
        }
    }

    /** Mengambil lalu menghapus pesan; null bila tidak ada. */
    static consume() {
        try {
            const raw = window.sessionStorage.getItem(KEY);
            window.sessionStorage.removeItem(KEY);
            const value = raw ? JSON.parse(raw) : null;
            return typeof value?.message === "string" ? value : null;
        } catch {
            return null;
        }
    }
}
