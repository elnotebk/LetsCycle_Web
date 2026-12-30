import { CityPinFields } from "../../../shared/components/CityPinFields.js";
import { el } from "../../../shared/utils/dom.js";

/** Isian lokasi toko (tabel shop_locations) untuk Buka Toko dan Pengaturan Toko. */
export class ShopLocationFields {
    #place = new CityPinFields({
        id: "shop-city",
        cityLabel: "Kota asal pengiriman (wajib)",
        cityHint: "Dipakai untuk menghitung ongkir pembeli.",
        pinLabel: "Titik penjemputan (tidak wajib)",
        pinHint: "Pin harus berada di wilayah kota yang dipilih. Pembeli hanya melihat nama kota.",
    });
    #address = el("textarea", "lc-input", "", { id: "shop-pickup", name: "pickupAddress", maxlength: 300, placeholder: "Jalan, nomor, RT/RW, kelurahan, kecamatan" });

    constructor() {
        const [city, pin] = this.#place.elements;
        const address = el("div", "lc-field col-span-full");
        address.append(
            el("label", "lc-label", "Alamat penjemputan (tidak wajib)", { for: "shop-pickup" }), this.#address,
            el("span", "lc-hint", "Untuk penjemputan paket. Tidak ditampilkan ke pembeli."),
            el("span", "lc-field-error", "", { "data-field-error": "pickupAddress" }),
        );
        pin.classList.add("col-span-full");
        this.elements = [city, pin, address];
    }

    /** @param {{cityCode: string, pin: object|null, address: string}|null} saved lokasi tersimpan, atau null untuk toko lama */
    async set(saved, legacyCity = "") {
        this.#address.value = saved?.address ?? "";
        await this.#place.set({ cityCode: saved?.cityCode ?? null, legacyCity, pin: saved?.pin ?? null });
    }

    get city() {
        return this.#place.value.city;
    }

    get value() {
        const { city_code: cityCode, pin } = this.#place.value;
        return { cityCode, pin, address: this.#address.value.trim() };
    }

    errors() {
        const { cityCode, address } = this.value;
        const errors = {};
        if (!cityCode) errors.city_code = "Pilih kota/kabupaten dari daftar.";
        if (address && address.length < 5) errors.pickupAddress = "Alamat penjemputan minimal 5 karakter, atau kosongkan.";
        return errors;
    }

    focus() {
        this.#place.focus();
    }
}
