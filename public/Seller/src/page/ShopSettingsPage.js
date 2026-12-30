import { ShopLocationService } from "../../../Dashboard/src/services/ShopLocationService.js";
import { ShopService } from "../../../Dashboard/src/services/ShopService.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon } from "../../../shared/utils/dom.js";
import { sellerBadges } from "./SellerShared.js";
import { ShopLocationFields } from "./ShopLocationFields.js";

/** Pengaturan Toko: ubah nama, kota asal, titik penjemputan, dan deskripsi. */
class ShopSettingsPage {
    #kit = new PageKit();
    #shops = new ShopService();

    async init() {
        if (!(await this.#kit.start({ access: "shop", section: "shop", active: "settings" }))) return;
        sellerBadges(this.#kit);
        await this.#load();
    }

    /** Form baru ditampilkan setelah lokasi tersimpan terbaca, supaya tidak pernah tertimpa nilai kosong. */
    async #load() {
        this.#kit.body.replaceChildren(PageKit.loading(2));
        try {
            const location = new ShopLocationFields();
            const saved = await new ShopLocationService().get(this.#kit.user.id);
            await location.set(saved, this.#kit.user.shopCity ?? "");
            this.#render(location, !saved);
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#kit.body.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #render(location, needsCity) {
        const user = this.#kit.user;
        const form = el("form", "lc-card lc-card-body grid grid-cols-2 gap-5 sm-down:grid-cols-1", "", { novalidate: true });
        const field = (name, label, value, { textarea = false, maxlength, hint = "" } = {}) => {
            const wrapper = el("div", textarea ? "lc-field col-span-full" : "lc-field");
            wrapper.append(el("label", "lc-label", label, { for: `shop-${name}` }));
            const input = el(textarea ? "textarea" : "input", "lc-input", "", { id: `shop-${name}`, name, maxlength, type: textarea ? null : "text" });
            input.value = value ?? "";
            wrapper.append(input);
            if (hint) wrapper.append(el("span", "lc-hint", hint));
            wrapper.append(el("span", "lc-field-error", "", { "data-field-error": name }));
            return wrapper;
        };
        const identity = el("div", "col-span-full flex items-center gap-3 border-b border-[#E1E8DC] pb-4");
        const badge = el("span", "grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-teal text-white");
        badge.append(icon("shop", "h-6 w-6"));
        const identityText = el("div", "grid gap-1");
        identityText.append(el("strong", "text-[16px] text-ink", user.shopName ?? "Toko Saya"), el("span", "lc-chip w-fit bg-[#E8F0E2] text-[#2F6A38]", "Toko aktif"));
        identity.append(badge, identityText);
        form.append(identity);
        if (needsCity) form.append(this.#cityNotice(location));
        form.append(
            field("shopName", "Nama toko (wajib)", user.shopName, { maxlength: 60, hint: "3–60 karakter, harus unik." }),
            ...location.elements,
            field("shopDescription", "Deskripsi toko", user.shopDescription, { textarea: true, maxlength: 500 }),
        );
        const submit = el("button", "lc-btn-primary col-span-full w-fit justify-self-end sm-down:w-full", "Simpan Perubahan", { type: "submit" });
        form.append(submit);
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            const data = new FormData(form);
            const values = {
                shopName: String(data.get("shopName")).trim().replace(/\s+/g, " "),
                shopCity: location.city,
                shopDescription: String(data.get("shopDescription")).trim(),
                location: location.value,
            };
            const errors = location.errors();
            if (values.shopName.length < 3 || values.shopName.length > 60) errors.shopName = "Nama toko harus 3–60 karakter.";
            form.querySelectorAll("[data-field-error]").forEach((node) => { node.textContent = errors[node.dataset.fieldError] ?? ""; });
            if (Object.keys(errors).length) return;
            submit.disabled = true;
            try {
                await this.#shops.updateShop(user.id, values);
                toast.show("Pengaturan toko tersimpan.");
                form.querySelector("[data-city-notice]")?.remove();
                this.#kit.user = (await this.#kit.guard.requireAuth()) ?? this.#kit.user;
                await sellerBadges(this.#kit);
            } catch (error) {
                if (error.status === 409) form.querySelector('[data-field-error="shopName"]').textContent = error.message;
                else await this.#kit.fail(error);
            } finally {
                submit.disabled = false;
            }
        });
        this.#kit.body.replaceChildren(form);
    }

    /** Toko lama tanpa kode kota: ongkir dari toko ini belum tentu bisa dihitung. */
    #cityNotice(location) {
        const notice = el("div", "col-span-full flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#F0D9A8] bg-[#FFF8E6] px-4 py-3", "", { "data-city-notice": true });
        const text = el("div", "grid min-w-0 flex-1 gap-1");
        text.append(el("span", "lc-chip w-fit bg-[#FBEFC9] text-[#7A5A00]", "Lengkapi kota"), el("p", "text-[13px] font-semibold text-[#7A5A00]", "Pilih kota asal dari daftar agar pembeli bisa checkout dari tokomu."));
        const fix = button("Lengkapi kota", "primary", { size: "sm", icon: "pin" });
        fix.addEventListener("click", () => location.focus());
        notice.append(text, fix);
        return notice;
    }
}

new ShopSettingsPage().init();
