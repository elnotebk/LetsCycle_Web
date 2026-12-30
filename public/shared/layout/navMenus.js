/**
 * Pengatur menu di navbar (notifikasi, profil, menu HP, kolom cari): hanya satu yang terbuka.
 * Klik di luar, Escape, atau Tab keluar menutup menu yang sedang terbuka.
 * Sebuah menu: { contains(node), close({ refocus }) }.
 */
let current = null;

/** Dipanggil saat sebuah menu dibuka; menu lain ditutup lebih dulu. */
export function menuOpened(menu) {
    if (current && current !== menu) current.close({ refocus: false });
    current = menu;
}

export function menuClosed(menu) {
    if (current === menu) current = null;
}

/** Menutup menu yang akan hilang karena navbar digambar ulang. */
export function closeMenuInside(root) {
    if (current && root.contains(current.trigger)) current.close({ refocus: false });
}

/** Kotak yang dibuka tombol: aria-expanded, buka/tutup, dan fokus kembali ke tombolnya. */
export function dropdown(trigger, panel, onOpen = () => {}) {
    const menu = {
        trigger,
        contains: (node) => trigger.contains(node) || panel.contains(node),
        close({ refocus = true } = {}) {
            if (panel.hidden) return;
            panel.hidden = true;
            trigger.setAttribute("aria-expanded", "false");
            menuClosed(menu);
            if (refocus) trigger.focus({ preventScroll: true });
        },
    };
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("click", () => {
        if (!panel.hidden) {
            menu.close();
            return;
        }
        menuOpened(menu);
        panel.hidden = false;
        trigger.setAttribute("aria-expanded", "true");
        onOpen();
    });
    return menu;
}

document.addEventListener("click", ({ target }) => {
    if (!current || current.contains(target)) return;
    // Fokus kembali ke tombol, kecuali pengguna memang mengeklik kolom atau tombol lain.
    current.close({ refocus: document.activeElement === document.body || current.contains(document.activeElement) });
});
document.addEventListener("keydown", (event) => {
    if (!current) return;
    if (event.key === "Escape") {
        event.preventDefault();
        current.close();
    } else if (event.key === "Tab") {
        window.setTimeout(() => current && !current.contains(document.activeElement) && current.close({ refocus: false }));
    }
});
