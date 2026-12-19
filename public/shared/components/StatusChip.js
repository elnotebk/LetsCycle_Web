/** Warna chip mengikuti desain: hijau (aktif/selesai), teal (proses), kuning (menunggu), merah (masalah), abu (draft). */
const TONES = {
    green: "bg-[#E3F0DC] text-[#2F6A38]",
    teal: "bg-[#DDEDEE] text-teal",
    yellow: "bg-[#FBEFC9] text-[#7A5A00]",
    red: "bg-[#FBE3E1] text-[#8F342F]",
    gray: "bg-[#ECEFEA] text-[#5B6661]",
};

/** Label & warna status produk. */
export const PRODUCT_STATUS = Object.freeze({
    active: { label: "Aktif", tone: "green" },
    out_of_stock: { label: "Stok habis", tone: "red" },
    draft: { label: "Draft", tone: "gray" },
    taken_down: { label: "Diturunkan admin", tone: "red" },
});

export class StatusChip {
    /** Membuat elemen chip; status tak dikenal ditampilkan apa adanya berwarna abu. */
    static create(status, map = PRODUCT_STATUS) {
        const { label, tone } = map[status] ?? { label: status, tone: "gray" };
        const chip = document.createElement("span");
        chip.className = `inline-flex items-center whitespace-nowrap rounded-[999px] px-2.5 py-1 text-[12px] font-bold ${TONES[tone]}`;
        chip.textContent = label;
        return chip;
    }
}
