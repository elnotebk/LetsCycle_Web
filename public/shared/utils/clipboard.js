/** Menyalin teks; navigator.clipboard hanya ada di https/localhost, jadi ada cadangan untuk http biasa (Laragon). */
export async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.className = "fixed left-0 top-0 opacity-0";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (!copied) throw new Error("Teks belum bisa disalin.");
}
