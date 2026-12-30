import { CityService } from "../../../Dashboard/src/services/CityService.js";
import { CourierService } from "../../../Dashboard/src/services/CourierService.js";
import { SHIPMENT_STATUS } from "../../../Dashboard/src/services/ShipmentService.js";
import { CityPicker } from "../../../shared/components/CityPicker.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { copyText } from "../../../shared/utils/clipboard.js";
import { button, el, linkButton } from "../../../shared/utils/dom.js";
import { TASKS_URL, openCourierPage, taskMeta } from "./CourierShared.js";

const NOTE_MAX = 300; // batas yang sama di courier_update
const LONG_DATE = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Detail tugas kurir (uji). Tombol mengikuti status; urutan status tetap dijaga database. */
class CourierTaskPage {
    #kit = new PageKit();
    #courier = new CourierService();
    #id = Number(new URLSearchParams(window.location.search).get("id"));
    #task = null;
    #cities = new Map();
    #shown = "";
    #request = 0;
    #busy = false;
    #content = el("div", "grid gap-5");
    #city = new CityPicker({ id: "transit-city", label: "Kota yang baru dicapai (wajib)" });
    #unsubscribe = null;

    async init() {
        if (!(await openCourierPage(this.#kit, this.#courier))) return;
        const back = linkButton("Kembali ke daftar tugas", TASKS_URL);
        back.classList.add("w-fit");
        this.#kit.body.append(this.#content, back);
        if (!Number.isInteger(this.#id) || this.#id <= 0) {
            this.#content.replaceChildren(PageKit.empty("Tugas tidak ditemukan.", "Buka tugas dari daftar tugas."));
            return;
        }
        document.addEventListener("visibilitychange", () => !document.hidden && this.#refresh());
        window.addEventListener("pagehide", () => this.#unsubscribe?.());
        window.addEventListener("pageshow", (event) => event.persisted && window.location.reload());
        await this.#load();
        try {
            this.#unsubscribe = await this.#courier.subscribe(() => this.#refresh());
        } catch {
            // Realtime tidak tersedia: tetap diperbarui setelah setiap langkah dan saat halaman dibuka kembali.
        }
    }

    async #load() {
        this.#shown = "";
        this.#content.replaceChildren(PageKit.loading(2));
        await this.#fetch();
    }

    /** Perubahan dari luar; selama langkah berjalan diabaikan karena sesudahnya selalu dimuat ulang. */
    #refresh() {
        return this.#busy ? null : this.#fetch({ quiet: true });
    }

    async #fetch({ quiet = false } = {}) {
        const request = ++this.#request;
        try {
            const [task, cities] = await Promise.all([this.#courier.task(this.#id), new CityService().list().catch(() => [])]);
            if (request !== this.#request) return;
            this.#task = task;
            this.#cities = new Map(cities.map((city) => [city.code, city.name]));
            // Tidak digambar ulang bila sama, supaya kota yang sedang diketik tidak terganggu.
            const next = JSON.stringify([task, cities.length]);
            if (next === this.#shown) return;
            this.#shown = next;
            this.#render();
        } catch (error) {
            if (request !== this.#request || await this.#kit.guard.handleApiError(error)) return;
            // Pembaruan otomatis yang gagal karena jaringan tidak menghapus tampilan; penolakan database tetap ditampilkan.
            if (quiet && this.#shown && !["P0001", "42501"].includes(error.code)) return;
            this.#shown = "";
            this.#content.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #render() {
        const task = this.#task;
        this.#kit.setSubtitle(`Pesanan ${task.orderCode}`);
        const parts = [this.#summary()];
        if (task.mine) {
            if (task.pickup) parts.push(this.#stop("Titik jemput", task.pickup));
            if (task.dropoff) parts.push(this.#stop("Titik antar", task.dropoff));
            if (task.items.length) parts.push(this.#items());
        }
        const actions = this.#actions();
        if (actions) parts.push(actions);
        this.#content.replaceChildren(...parts);
    }

    #cityName(code) {
        return this.#cities.get(code) ?? "?";
    }

    #summary() {
        const task = this.#task;
        const card = el("section", "lc-card lc-card-body grid gap-4", "", { "aria-label": "Ringkasan tugas" });
        const status = el("div", "", "", { role: "status" });
        status.append(StatusChip.create(task.status, SHIPMENT_STATUS));

        const number = el("div", "flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-paper px-4 py-3");
        const label = el("div", "grid min-w-0 gap-0.5");
        label.append(el("span", "text-[12px] text-[#5B6661]", "Nomor pelacakan"), el("strong", "font-mono text-[15px] text-ink [overflow-wrap:anywhere]", task.trackingNumber));
        const copy = button("Salin", "secondary", { size: "sm" });
        copy.addEventListener("click", () => copyText(task.trackingNumber)
            .then(() => toast.show("Nomor disalin."))
            .catch(() => toast.show("Nomor belum bisa disalin.", "error")));
        number.append(label, copy);

        const text = el("div", "grid gap-1 text-[14px] text-[#5B6661]");
        text.append(el("p", "text-[16px] font-bold text-ink", `${this.#cityName(task.originCode)} → ${this.#cityName(task.destinationCode)}`), el("p", "", taskMeta(task)));
        if (task.mine && task.currentCode && task.status !== "delivered") text.append(el("p", "", `Posisi terakhir: ${this.#cityName(task.currentCode)}`));
        if (task.estimatedArrival && task.status !== "delivered") {
            text.append(el("p", "", `Perkiraan tiba: ${LONG_DATE.format(new Date(`${String(task.estimatedArrival).slice(0, 10)}T00:00:00`))}`));
        }
        card.append(status, number, text);
        if (!task.mine) card.append(el("p", "text-[14px] font-semibold text-ink", "Alamat lengkap muncul setelah tugas diambil"));
        return card;
    }

    #stop(title, stop) {
        const card = el("section", "lc-card lc-card-body grid gap-3", "", { "aria-label": title });
        const text = el("div", "grid gap-1 [overflow-wrap:anywhere]");
        text.append(el("h2", "lc-section-title", title), el("p", "text-[14px] font-bold text-ink", stop.name),
            el("p", "text-[14px] leading-[1.6] text-[#5B6661]", [stop.address, stop.city].filter(Boolean).join(", ") || "Alamat belum diisi."));
        if (!stop.exact) text.append(el("p", "text-[13px] font-semibold text-[#7A5A00]", "Perkiraan lokasi: pusat kota"));

        const links = el("div", "flex flex-wrap gap-2.5");
        const phone = String(stop.phone ?? "").replace(/[^0-9+]/g, "");
        if (phone) {
            const call = linkButton("Telepon", `tel:${phone}`);
            call.setAttribute("aria-label", `Telepon ${stop.name}`);
            links.append(call);
        } else {
            links.append(el("p", "self-center text-[13px] text-[#5B6661]", "Nomor telepon belum diisi."));
        }
        if (Number.isFinite(stop.lat) && Number.isFinite(stop.lng)) {
            const route = linkButton("Buka Rute", `https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}&travelmode=driving`, "secondary", { icon: "pin" });
            route.setAttribute("target", "_blank");
            route.setAttribute("rel", "noopener noreferrer");
            route.setAttribute("aria-label", `Buka Rute ke ${stop.name} di Google Maps (tab baru)`);
            links.append(route);
        }
        card.append(text, links);
        return card;
    }

    #items() {
        const card = el("section", "lc-card lc-card-body grid gap-3", "", { "aria-label": "Daftar barang" });
        const list = el("ul", "grid gap-1.5 text-[14px] text-ink [overflow-wrap:anywhere]");
        list.append(...this.#task.items.map((item) => el("li", "", `${item.qty} × ${item.name}`)));
        card.append(el("h2", "lc-section-title", "Daftar barang"), list);
        return card;
    }

    /** Hanya tombol yang sesuai status saat ini; null bila tidak ada langkah lagi. */
    #actions() {
        const { status, mine } = this.#task;
        const row = el("div", "flex flex-wrap gap-2.5");
        const add = (label, variant, action) => {
            const control = button(label, variant);
            control.addEventListener("click", () => this.#run(control, action));
            row.append(control);
            return control;
        };
        const step = (next, message, options) => async () => {
            await this.#courier.update(this.#id, next, options);
            return message;
        };
        const card = el("section", "lc-card lc-card-body grid gap-4", "", { "aria-label": "Langkah berikutnya", "data-task-actions": "" });
        card.append(el("h2", "lc-section-title", "Langkah berikutnya"));

        if (!mine) {
            if (status !== "ready") return null;
            add("Ambil Tugas", "primary", async () => {
                await this.#courier.claim(this.#id);
                return "Tugas jadi milikmu. Jemput paket di penjual.";
            });
        } else if (status === "assigned") {
            add("Paket Sudah Dijemput", "primary", step("picked_up", "Paket dijemput. Pembeli diberi tahu."));
            add("Lepas Tugas", "secondary", () => this.#release());
        } else if (status === "picked_up" || status === "in_transit") {
            const transit = el("div", "grid gap-3");
            const arrive = button("Tiba di Kota Transit", "secondary");
            arrive.classList.add("w-fit");
            arrive.addEventListener("click", () => this.#run(arrive, () => this.#arrive()));
            transit.append(this.#city.element, arrive);
            card.append(transit);
            add("Mulai Antar", "primary", step("out_for_delivery", "Status: sedang diantar."));
        } else if (status === "out_for_delivery") {
            add("Paket Terkirim", "primary", () => this.#deliver());
            add("Gagal Diantar", "danger", () => this.#failDelivery());
        } else if (status === "failed") {
            add("Antar Ulang", "primary", step("out_for_delivery", "Status: diantar ulang."));
        } else {
            return null;
        }
        card.append(row);
        return card;
    }

    /**
     * Menjalankan satu langkah. Semua tombol langkah terkunci sejak klik pertama (termasuk selama dialog konfirmasi).
     * action mengembalikan pesan berhasil, atau null bila dibatalkan.
     */
    async #run(control, action) {
        if (this.#busy) return;
        this.#busy = true;
        const label = control.textContent;
        const controls = [...this.#content.querySelectorAll("[data-task-actions] button")];
        controls.forEach((item) => { item.disabled = true; });
        control.textContent = "Memproses...";
        try {
            const message = await action();
            if (message) toast.show(message);
        } catch (error) {
            await this.#kit.fail(error);
        } finally {
            await this.#fetch({ quiet: true });
            this.#busy = false;
            controls.forEach((item) => { item.disabled = false; });
            control.textContent = label;
        }
    }

    async #release() {
        const confirmed = await ConfirmDialog.open({ title: "Lepas tugas?", message: "Tugas kembali tersedia untuk kurir lain.", confirmLabel: "Lepas Tugas" });
        if (!confirmed) return null;
        await this.#courier.release(this.#id);
        return "Tugas dilepas.";
    }

    async #arrive() {
        const city = this.#city.value;
        if (!city) {
            this.#city.element.querySelector("[data-field-error]").textContent = "Pilih kota transit.";
            this.#city.element.querySelector("input").setAttribute("aria-invalid", "true");
            return null;
        }
        await this.#courier.update(this.#id, "in_transit", { cityCode: city.code });
        await this.#city.set(null);
        return `Tercatat tiba di ${city.name}.`;
    }

    async #deliver() {
        const confirmed = await ConfirmDialog.open({ title: "Paket terkirim?", message: "Pastikan paket sudah diserahkan di alamat tujuan.", confirmLabel: "Paket Terkirim", danger: false });
        if (!confirmed) return null;
        await this.#courier.update(this.#id, "delivered");
        return "Paket terkirim. Terima kasih!";
    }

    async #failDelivery() {
        const saved = await FormDialog.open({
            title: "Gagal diantar?",
            description: "Pembeli akan melihat alasan ini. Paket bisa diantar ulang setelahnya.",
            fields: [{ name: "note", label: "Alasan", type: "textarea", required: true, maxlength: NOTE_MAX, placeholder: "mis. Rumah kosong, penerima tidak bisa dihubungi", hint: `Maksimal ${NOTE_MAX} karakter.` }],
            submitLabel: "Catat Gagal",
            danger: true,
            onSubmit: async ({ note }) => {
                if (note.length < 3) throw fieldErrors({ note: "Tulis alasan minimal 3 karakter." });
                await this.#courier.update(this.#id, "failed", { note });
            },
        });
        return saved ? "Pengantaran gagal dicatat. Pembeli diberi tahu." : null;
    }
}

new CourierTaskPage().init();
