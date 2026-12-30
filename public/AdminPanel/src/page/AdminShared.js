import { el, icon } from "../../../shared/utils/dom.js";

/** Label tindakan di admin_logs. */
const ACTIONS = {
    insert: "Menambah", update: "Mengubah", delete: "Menghapus",
    suspend_user: "Menangguhkan akun", activate_user: "Mengaktifkan akun",
    takedown_product: "Menurunkan produk", restore_product: "Memulihkan produk",
    approve_return: "Menyetujui pengembalian", reject_return: "Menolak pengembalian",
    withdrawal_paid: "Mencatat transfer penarikan", withdrawal_rejected: "Menolak penarikan", update_fees: "Mengubah tarif & biaya",
    activate_courier: "Mengaktifkan kurir", deactivate_courier: "Menonaktifkan kurir",
};
const CONTENT = { news: "berita", tps_locations: "lokasi TPS", waste_categories: "jenis sampah", product_categories: "kategori produk" };

export const logAction = (log) => ACTIONS[log.action] ?? log.action;
/** Kalimat ringkas, mis. "Menambah berita"; tindakan umum disertai nama datanya. */
export const logSentence = (log) => (["insert", "update", "delete"].includes(log.action)
    ? `${logAction(log)} ${CONTENT[log.target_table] ?? log.target_table}` : logAction(log));

/** Tabel sederhana bergaya lc-table. cells: string atau Node. */
export function dataTable(headers, rows, { minWidth = "" } = {}) {
    const wrapper = el("div", "lc-card overflow-x-auto", "", { tabindex: "0", role: "region", "aria-label": "Tabel data" }); // bisa digeser dengan keyboard
    if (!rows.length) {
        wrapper.append(el("p", "lc-empty", "Belum ada data."));
        return wrapper;
    }
    const table = el("table", `lc-table ${minWidth}`);
    const thead = el("thead");
    const head = el("tr");
    headers.forEach((label, index) => head.append(el("th", index === headers.length - 1 && label === "Aksi" ? "text-right" : "", label, { scope: "col" })));
    thead.append(head);
    const tbody = el("tbody");
    for (const cells of rows) {
        const tr = el("tr");
        cells.forEach((cell, index) => {
            const td = el("td", index === cells.length - 1 && headers.at(-1) === "Aksi" ? "text-right" : "");
            if (cell instanceof Node) td.append(cell);
            else td.textContent = cell ?? "";
            tr.append(td);
        });
        tbody.append(tr);
    }
    table.append(thead, tbody);
    wrapper.append(table);
    return wrapper;
}

/** Baris pencarian dengan ikon; value = isi awal. */
export function searchBox(placeholder, onSearch, value = "") {
    const label = el("label", "relative block min-w-[240px] flex-1");
    label.append(icon("search", "pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#5B6661]"));
    const input = el("input", "lc-input min-h-[48px] pl-11", "", { type: "search", placeholder, "aria-label": placeholder });
    input.value = value;
    let timer = null;
    input.addEventListener("input", () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => onSearch(input.value.trim()), 300);
    });
    label.append(input);
    return label;
}

/** Dua baris teks dalam satu sel (judul tebal + keterangan kecil). */
export function twoLine(title, note = "") {
    const box = el("div", "grid min-w-0");
    box.append(el("span", "font-bold text-ink [overflow-wrap:anywhere]", title));
    if (note) box.append(el("span", "text-[12px] text-[#5B6661] [overflow-wrap:anywhere]", note));
    return box;
}

export function actionGroup(...buttons) {
    const group = el("div", "flex flex-wrap justify-end gap-2");
    group.append(...buttons.filter(Boolean));
    return group;
}

/** Chip status dengan catatan kecil di bawahnya (mis. alasan takedown / retur). */
export function chipWithNote(chip, note) {
    if (!note) return chip;
    const box = el("div", "grid justify-items-start gap-1");
    box.append(chip, el("span", "max-w-[240px] text-[12px] text-[#8F342F] [overflow-wrap:anywhere]", note));
    return box;
}
