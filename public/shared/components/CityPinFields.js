import { CityPicker } from "./CityPicker.js";
import { PinPicker } from "./PinPicker.js";

/** CityPicker + PinPicker yang saling terhubung, dipakai di form alamat dan form toko. */
export class CityPinFields {
    #city;
    #pin;

    constructor({ id, cityLabel, cityHint, pinLabel, pinHint } = {}) {
        this.#pin = new PinPicker({ label: pinLabel, hint: pinHint });
        this.#city = new CityPicker({ id, label: cityLabel, hint: cityHint, onChange: (city) => this.#pin.set(city) });
        this.elements = [this.#city.element, this.#pin.element];
    }

    /** { city_code, city, pin }; city_code null bila kota belum dipilih dari daftar. */
    get value() {
        const city = this.#city.value;
        return { city_code: city?.code ?? null, city: city?.name ?? "", pin: city ? this.#pin.value : null };
    }

    /** Mengisi dari data tersimpan; melempar galat bila daftar kota gagal dimuat. */
    async set({ cityCode = null, legacyCity = "", pin = null } = {}) {
        this.#pin.set(null);
        const city = await this.#city.set(cityCode, legacyCity);
        this.#pin.set(city, pin);
    }

    focus() {
        this.#city.focus();
    }
}
