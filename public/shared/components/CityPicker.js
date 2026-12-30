import { CityService } from "../../Dashboard/src/services/CityService.js";
import { el } from "../utils/dom.js";

/** "Kota Malang" dan "Kabupaten Malang" sama-sama cocok saat mengetik "malang". */
const withoutPrefix = (name) => name.toLowerCase().replace(/^(kota administrasi|kabupaten administrasi|kota|kabupaten)\s+/, "");

/**
 * Pilih kabupaten/kota dari daftar (tabel cities), dikelompokkan per provinsi.
 * Mengikuti pola combobox ARIA: ketik untuk mencari, panah atas/bawah, Enter memilih, Esc menutup.
 */
export class CityPicker {
    #cities = [];
    #selected = null;
    #options = [];
    #active = -1;
    #onChange;
    #service;
    #loading = null;
    #id;
    #input;
    #list;
    #hint;
    #defaultHint;

    constructor({ id, label = "Kota/kabupaten (wajib)", name = "city_code", hint = "", onChange = () => {}, service = new CityService() }) {
        this.#id = id;
        this.#onChange = onChange;
        this.#service = service;
        this.#defaultHint = hint;
        this.#input = el("input", "lc-input", "", {
            id, name, type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", placeholder: "Cari, mis. Malang atau Jawa Timur",
            "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": `${id}-list`, "aria-describedby": `${id}-hint ${id}-error`,
        });
        this.#list = el("div", "thin-scrollbar max-h-[240px] overflow-y-auto rounded-[12px] border border-[#E1E8DC] bg-white p-1.5", "", { id: `${id}-list`, role: "listbox", "aria-label": "Daftar kabupaten/kota" });
        this.#list.hidden = true;
        this.#hint = el("span", "lc-hint empty:hidden", hint, { id: `${id}-hint` });

        this.element = el("div", "lc-field content-start");
        this.element.append(
            el("label", "lc-label", label, { for: id }), this.#input, this.#list, this.#hint,
            el("span", "lc-field-error", "", { id: `${id}-error`, "data-field-error": name }),
        );

        this.#input.addEventListener("focus", () => this.#input.select());
        this.#input.addEventListener("click", () => this.#open(""));
        this.#input.addEventListener("input", () => this.#open(this.#input.value));
        this.#input.addEventListener("keydown", (event) => this.#onKey(event));
        this.#input.addEventListener("blur", () => this.#commitTyped());
        this.#list.addEventListener("mousedown", (event) => event.preventDefault()); // fokus tetap di kolom cari
    }

    /** Kota terpilih { code, name, province, lat, lng } atau null. */
    get value() {
        return this.#selected;
    }

    /** Mengisi dari data tersimpan. Teks kota lama tanpa kode hanya ditampilkan sebagai petunjuk. */
    async set(code, legacyText = "") {
        this.#show(null);
        this.#hint.textContent = !code && legacyText ? `Sebelumnya tertulis "${legacyText}". Pilih ulang dari daftar.` : this.#defaultHint;
        if (!code) return null;
        const city = await this.#service.byCode(code);
        this.#show(city);
        return city;
    }

    focus() {
        this.#input.focus();
    }

    #show(city) {
        this.#selected = city;
        this.#input.value = city?.name ?? "";
        if (city) this.#hint.textContent = city.province;
    }

    #select(city) {
        const changed = city.code !== this.#selected?.code;
        this.#show(city);
        this.#close();
        this.element.querySelector("[data-field-error]").textContent = "";
        this.#input.setAttribute("aria-invalid", "false");
        if (changed) this.#onChange(city);
    }

    /** Meninggalkan kolom: teks yang persis nama kota dianggap dipilih, selain itu kembali ke pilihan terakhir. */
    #commitTyped() {
        if (this.#list.hidden) return;
        const typed = this.#input.value.trim().toLowerCase();
        const exact = this.#cities.find((city) => city.name.toLowerCase() === typed);
        if (exact) this.#select(exact);
        else {
            this.#input.value = this.#selected?.name ?? "";
            this.#close();
        }
    }

    async #open(query) {
        this.#list.hidden = false;
        this.#input.setAttribute("aria-expanded", "true");
        if (!this.#cities.length) {
            this.#message("Memuat daftar kota...");
            if (this.#loading) return; // permintaan yang sedang berjalan akan menggambar daftar
            try {
                this.#loading = this.#service.list();
                this.#cities = await this.#loading;
            } catch (error) {
                this.#message(error.message, true);
                return;
            } finally {
                this.#loading = null;
            }
            if (this.#list.hidden) return;
            query = this.#input.value === (this.#selected?.name ?? "") ? "" : this.#input.value;
        }
        this.#render(query);
    }

    #render(query) {
        const typed = query.trim().toLowerCase();
        const needle = withoutPrefix(typed);
        const matches = this.#cities.filter((city) => !typed || city.name.toLowerCase().includes(typed)
            || withoutPrefix(city.name).includes(needle) || city.province.toLowerCase().includes(typed));
        this.#options = [];
        this.#setActive(-1);
        if (!matches.length) {
            this.#message("Kota tidak ditemukan. LetCycle saat ini melayani Pulau Jawa.");
            return;
        }
        const groups = new Map();
        for (const city of matches) {
            if (!groups.has(city.province)) {
                const group = el("div", "", "", { role: "group", "aria-label": city.province });
                group.append(el("p", "px-3 pb-1 pt-2 text-[12px] font-bold text-[#5B6661]", city.province, { "aria-hidden": "true" }));
                groups.set(city.province, group);
            }
            const option = el("div", "flex min-h-[44px] cursor-pointer items-center rounded-[8px] px-3 text-[14px] text-ink hover:bg-[#F5F7F2] aria-selected:font-bold aria-selected:text-[#2F6A38] data-[active]:bg-[#E8F0E2]", city.name, {
                id: `${this.#id}-${city.code.replace(".", "-")}`, role: "option", "aria-selected": String(city.code === this.#selected?.code),
            });
            option.addEventListener("click", () => this.#select(city));
            groups.get(city.province).append(option);
            this.#options.push({ element: option, city });
        }
        this.#list.replaceChildren(...groups.values());
        this.#list.scrollTop = 0;
        if (typed) { // "malang" + Enter = Kabupaten Malang, bukan Kabupaten Pemalang
            const starts = (nameOf, text) => this.#options.findIndex(({ city }) => nameOf(city.name).startsWith(text));
            const full = starts((name) => name.toLowerCase(), typed); // "kota malang" = Kota Malang
            this.#setActive(Math.max(0, full >= 0 ? full : starts(withoutPrefix, needle)));
        }
        else {
            const current = this.#options.findIndex(({ city }) => city.code === this.#selected?.code);
            if (current >= 0) this.#setActive(current);
        }
    }

    #message(text, retry = false) {
        this.#options = [];
        const box = el("div", "grid justify-items-start gap-2 px-3 py-3");
        box.append(el("p", "text-[13px] text-[#5B6661]", text, { role: "status" }));
        if (retry) {
            const again = el("button", "lc-btn-secondary lc-btn-sm", "Coba lagi", { type: "button" });
            again.addEventListener("click", () => this.#open(this.#input.value));
            box.append(again);
        }
        this.#list.replaceChildren(box);
    }

    #setActive(index) {
        delete this.#options[this.#active]?.element.dataset.active;
        this.#active = index;
        const option = this.#options[index]?.element;
        if (!option) {
            this.#input.removeAttribute("aria-activedescendant");
            return;
        }
        option.dataset.active = "";
        this.#input.setAttribute("aria-activedescendant", option.id);
        option.scrollIntoView({ block: "nearest" });
    }

    #close() {
        this.#list.hidden = true;
        this.#setActive(-1);
        this.#input.setAttribute("aria-expanded", "false");
    }

    #onKey(event) {
        const open = !this.#list.hidden;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
                this.#open("");
                return;
            }
            const last = this.#options.length - 1;
            const step = event.key === "ArrowDown" ? 1 : -1;
            const next = this.#active + step;
            this.#setActive(next < 0 ? last : next > last ? 0 : next);
        } else if (event.key === "Enter" && open) {
            event.preventDefault(); // Enter memilih kota, bukan mengirim form
            const option = this.#options[this.#active];
            if (option) this.#select(option.city);
        } else if (event.key === "Escape" && open) {
            event.preventDefault(); // hanya menutup daftar, bukan dialog di belakangnya
            event.stopPropagation();
            this.#input.value = this.#selected?.name ?? "";
            this.#close();
        }
    }
}
