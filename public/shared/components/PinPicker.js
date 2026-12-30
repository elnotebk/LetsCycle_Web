import { el } from "../utils/dom.js";

const round = (value) => Math.round(value * 1e6) / 1e6;

/**
 * Titik lokasi (tidak wajib) di peta Leaflet + OpenStreetMap. Klik peta atau geser pin untuk menandai;
 * tombol "Tandai di tengah peta" untuk pengguna keyboard. Halaman harus memuat Leaflet (assets/vendor/leaflet).
 */
export class PinPicker {
    #city = null;
    #pin = null;
    #map = null;
    #marker = null;
    #canvas;
    #status;
    #place;
    #clear;

    constructor({ label = "Titik lokasi (tidak wajib)", hint = "" } = {}) {
        this.element = el("div", "lc-field", "", { role: "group", "aria-label": label });
        this.#canvas = el("div", "isolate h-[240px] w-full overflow-hidden rounded-[12px] border border-[#E1E8DC] bg-soft");
        this.#canvas.hidden = true;
        this.#status = el("p", "lc-hint", "", { role: "status", "aria-live": "polite" });
        this.#place = el("button", "lc-btn-secondary lc-btn-sm", "Tandai di tengah peta", { type: "button" });
        this.#clear = el("button", "lc-btn-secondary lc-btn-sm", "Hapus pin", { type: "button" });
        this.#place.addEventListener("click", () => this.#setPin(this.#map.getCenter()));
        this.#clear.addEventListener("click", () => this.#setPin(null));
        const actions = el("div", "flex flex-wrap gap-2");
        actions.append(this.#place, this.#clear);
        this.element.append(el("span", "lc-label", label), this.#canvas, this.#status, actions);
        if (hint) this.element.append(el("span", "lc-hint", hint));
        this.#render();
    }

    /** { lat, lng } atau null. */
    get value() {
        return this.#pin;
    }

    /** Memindahkan peta ke kota; pin lama hanya dipakai bila diberikan (kota berganti = pin tidak berlaku). */
    set(city, pin = null) {
        this.#city = city;
        this.#pin = pin;
        this.#canvas.hidden = !city || !window.L;
        if (city && window.L) {
            this.#createMap();
            this.#map.setView(pin ? [pin.lat, pin.lng] : [city.lat, city.lng], pin ? 16 : 12);
        }
        this.#render();
    }

    #createMap() {
        if (this.#map) return;
        this.#map = window.L.map(this.#canvas, { scrollWheelZoom: false });
        window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(this.#map);
        this.#map.on("click", (event) => this.#setPin(event.latlng));
        // Peta dibuat saat wadahnya baru tampil (atau di dalam dialog): ukurannya harus dihitung ulang.
        new ResizeObserver(() => this.#map.invalidateSize()).observe(this.#canvas);
    }

    #setPin(point) {
        this.#pin = point ? { lat: round(point.lat), lng: round(point.lng) } : null;
        this.#render();
    }

    #render() {
        const ready = Boolean(this.#city && this.#map);
        this.#place.hidden = !ready || Boolean(this.#pin);
        this.#clear.hidden = !ready || !this.#pin;
        if (!window.L) this.#status.textContent = "Peta tidak dapat dimuat. Kamu tetap bisa menyimpan tanpa titik lokasi.";
        else if (!this.#city) this.#status.textContent = "Pilih kota dulu untuk membuka peta.";
        else if (this.#pin) this.#status.textContent = `Pin: ${this.#pin.lat.toFixed(5)}, ${this.#pin.lng.toFixed(5)}. Geser pin untuk memperbaiki posisinya.`;
        else this.#status.textContent = "Klik peta untuk menandai lokasi. Membantu kurir menemukan alamatmu.";

        if (!this.#map) return;
        if (!this.#pin) {
            this.#marker?.remove();
            this.#marker = null;
        } else if (this.#marker) {
            this.#marker.setLatLng([this.#pin.lat, this.#pin.lng]);
        } else {
            this.#marker = window.L.marker([this.#pin.lat, this.#pin.lng], {
                draggable: true,
                title: "Pin lokasi, geser untuk memindahkan",
                icon: window.L.divIcon({ className: "location-marker", html: '<span aria-hidden="true"></span>', iconSize: [26, 34], iconAnchor: [13, 32] }),
            }).addTo(this.#map);
            this.#marker.on("dragend", () => this.#setPin(this.#marker.getLatLng()));
        }
    }
}
