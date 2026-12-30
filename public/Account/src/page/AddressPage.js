import { AddressService } from "../../../Dashboard/src/services/ShoppingService.js";
import { CityPinFields } from "../../../shared/components/CityPinFields.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon } from "../../../shared/utils/dom.js";

/** Validasi alamat (sama dengan CHECK constraint tabel addresses). */
export function validateAddress(values) {
    const errors = {};
    if (values.recipient.length < 2) errors.recipient = "Nama penerima minimal 2 karakter.";
    if (!/^\+?[0-9 -]{8,20}$/.test(values.phone)) errors.phone = "Nomor HP hanya angka, spasi, atau tanda minus (8–20 karakter).";
    if (values.full_address.length < 10) errors.full_address = "Alamat lengkap minimal 10 karakter.";
    if (!values.city_code) errors.city_code = "Pilih kota/kabupaten dari daftar.";
    if (values.label.length > 30) errors.label = "Label maksimal 30 karakter.";
    if (Object.keys(errors).length) throw fieldErrors(errors);
}

const PIN_HINT = "Pin harus berada di wilayah kota yang dipilih.";

/** Data alamat tersimpan -> isi CityPinFields. */
const savedLocation = (address) => ({
    cityCode: address?.city_code ?? null,
    legacyCity: address?.city ?? "",
    pin: address?.lat == null || address?.lng == null ? null : { lat: Number(address.lat), lng: Number(address.lng) },
});

/** Membuka form alamat (dipakai juga di halaman Checkout). */
export function openAddressForm(service, address = null) {
    const location = new CityPinFields({ id: "dialog-city", pinHint: PIN_HINT });
    if (address) location.set(savedLocation(address)).catch((error) => toast.show(error.message, "error"));
    return FormDialog.open({
        title: address ? "Ubah alamat" : "Tambah alamat",
        fields: [
            { name: "label", label: "Label", value: address?.label ?? "Rumah", placeholder: "Rumah / Kantor", maxlength: 30 },
            { name: "recipient", label: "Nama penerima", value: address?.recipient ?? "", required: true, maxlength: 100 },
            { name: "phone", label: "Nomor HP", type: "tel", value: address?.phone ?? "", required: true, maxlength: 20, placeholder: "0812-3456-7890" },
            { name: "full_address", label: "Alamat lengkap", type: "textarea", value: address?.full_address ?? "", required: true, maxlength: 300, placeholder: "Jalan, nomor rumah, RT/RW, kelurahan, kecamatan" },
            { name: "location", control: location },
            { name: "is_default", label: "Jadikan alamat utama", type: "checkbox", value: address?.is_default ?? false },
        ],
        onSubmit: async ({ location: place, ...fields }) => {
            const values = { ...fields, ...place };
            validateAddress(values);
            return service.save({ ...values, label: values.label || "Rumah" }, address?.id ?? null);
        },
    });
}

/** Alamat Saya (tabel addresses, hanya pemilik menurut RLS). Form tambah/ubah tampil langsung di halaman. */
class AddressPage {
    #kit = new PageKit();
    #addresses = new AddressService();
    #list = el("div", "grid gap-4");
    #form = null;
    #location = new CityPinFields({ id: "address-city", pinHint: PIN_HINT });
    #editing = null;

    async init() {
        if (!(await this.#kit.start({ access: "auth", section: "account", active: "addresses" }))) return;
        const add = button("Tambah Alamat", "primary", { icon: "plus" });
        add.addEventListener("click", () => this.#edit(null));
        this.#kit.actions.append(add);
        this.#form = this.#buildForm();
        this.#kit.body.append(this.#list, this.#form);
        await this.#load();
    }

    async #load() {
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const rows = await this.#addresses.list();
            this.#list.replaceChildren(...(rows.length
                ? rows.map((address) => this.#card(address))
                : [PageKit.empty("Belum ada alamat.", "Tambahkan alamat pengiriman agar bisa checkout.")]));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #card(address) {
        const card = el("article", `lc-card flex flex-wrap items-start gap-4 p-5 ${address.is_default ? "border-primary" : ""}`);
        const badge = el("span", "lc-stat-icon bg-[#E8F0E2] text-[#2F6A38]");
        badge.append(icon("pin", "h-[18px] w-[18px]"));
        const info = el("div", "grid min-w-0 flex-1 gap-1 text-[14px]");
        const title = el("p", "flex flex-wrap items-center gap-2 text-[16px] font-bold text-ink");
        title.append(document.createTextNode(address.label));
        if (address.is_default) title.append(el("span", "lc-chip bg-[#E8F0E2] text-[#2F6A38]", "Utama"));
        if (!address.city_code) title.append(el("span", "lc-chip bg-[#FBEFC9] text-[#7A5A00]", "Lengkapi kota"));
        info.append(title, el("p", "text-ink", `${address.recipient} · ${address.phone}`),
            el("p", "text-[13px] text-[#5B6661] [overflow-wrap:anywhere]", `${address.full_address}, ${address.city}`));
        if (!address.city_code) info.append(el("p", "text-[13px] font-semibold text-[#7A5A00]", "Pilih kota dari daftar agar ongkir bisa dihitung."));

        const actions = el("div", "flex flex-wrap gap-2");
        if (!address.city_code) {
            const fix = button("Lengkapi kota", "primary", { size: "sm", icon: "pin" });
            fix.addEventListener("click", () => this.#edit(address).then(() => this.#location.focus()));
            actions.append(fix);
        }
        if (!address.is_default) {
            const primary = el("button", "inline-flex min-h-[40px] cursor-pointer items-center rounded-full bg-[#E8F0E2] px-4 text-[13px] font-bold text-[#2F6A38] hover:bg-[#DCE9D4]", "Jadikan Utama", { type: "button" });
            primary.addEventListener("click", async () => {
                try {
                    await this.#addresses.setDefault(address.id);
                    await this.#load();
                } catch (error) {
                    await this.#kit.fail(error);
                }
            });
            actions.append(primary);
        }
        const edit = button("Ubah", "secondary", { size: "sm", icon: "pen" });
        edit.addEventListener("click", () => this.#edit(address));
        const remove = button("Hapus", "danger", { size: "sm", icon: "trash" });
        remove.addEventListener("click", async () => {
            if (!(await ConfirmDialog.open({ title: "Hapus alamat?", message: `${address.label}: ${address.full_address}` }))) return;
            try {
                await this.#addresses.remove(address.id);
                toast.show("Alamat dihapus.");
                await this.#load();
            } catch (error) {
                await this.#kit.fail(error);
            }
        });
        actions.append(edit, remove);
        card.append(badge, info, actions);
        return card;
    }

    /** Kartu form "Tambah alamat" (desain) — validasi sama dengan dialog di Checkout. */
    #buildForm() {
        const form = el("form", "lc-card lc-card-body grid grid-cols-2 gap-4 sm-down:grid-cols-1", "", { novalidate: true, "aria-labelledby": "address-form-title" });
        form.append(el("h2", "lc-section-title col-span-full", "Tambah alamat", { id: "address-form-title" }));
        const field = (name, label, { type = "text", placeholder = "", maxlength = null, full = false } = {}) => {
            const wrapper = el("div", `lc-field${full ? " col-span-full" : ""}`);
            wrapper.append(el("label", "lc-label", label, { for: `address-${name}` }));
            const input = type === "textarea"
                ? el("textarea", "lc-input", "", { id: `address-${name}`, name, placeholder, maxlength })
                : el("input", "lc-input", "", { id: `address-${name}`, name, type, placeholder, maxlength });
            wrapper.append(input, el("span", "lc-field-error", "", { "data-field-error": name }));
            return wrapper;
        };
        const check = el("label", "col-span-full flex min-h-[44px] w-fit cursor-pointer items-center gap-3 text-[14px] font-semibold text-ink", "", { for: "address-is_default" });
        check.append(el("input", "h-5 w-5 accent-[#3A7D44]", "", { id: "address-is_default", name: "is_default", type: "checkbox" }), document.createTextNode("Jadikan alamat utama"));
        const status = el("p", "col-span-full rounded-[12px] bg-[#FDF1EF] px-4 py-3 text-[13px] font-semibold text-[#C0392B] empty:hidden", "", { role: "alert" });
        const footer = el("div", "col-span-full flex justify-end gap-2.5");
        const cancel = el("button", "lc-btn-secondary", "Batal", { type: "button" });
        const save = el("button", "lc-btn-primary", "Simpan", { type: "submit" });
        footer.append(cancel, save);
        const [city, pin] = this.#location.elements;
        pin.classList.add("col-span-full");
        form.append(
            field("label", "Label", { placeholder: "Rumah / Kantor", maxlength: 30 }),
            field("recipient", "Nama penerima", { maxlength: 100 }),
            field("phone", "Nomor HP", { type: "tel", maxlength: 20, placeholder: "0812-3456-7890" }),
            city,
            field("full_address", "Alamat lengkap", { type: "textarea", maxlength: 300, placeholder: "Jalan, nomor rumah, RT/RW, kelurahan, kecamatan", full: true }),
            pin, check, status, footer,
        );
        cancel.addEventListener("click", () => this.#edit(null, false));
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            status.textContent = "";
            const data = new FormData(form);
            const values = Object.fromEntries(["label", "recipient", "phone", "full_address"].map((key) => [key, String(data.get(key) ?? "").trim()]));
            Object.assign(values, this.#location.value);
            values.is_default = form.elements.is_default.checked;
            const showErrors = (errors) => form.querySelectorAll("[data-field-error]").forEach((node) => {
                node.textContent = errors[node.dataset.fieldError] ?? "";
                form.elements[node.dataset.fieldError]?.setAttribute("aria-invalid", String(Boolean(errors[node.dataset.fieldError])));
            });
            try {
                validateAddress(values);
                showErrors({});
            } catch (error) {
                showErrors(error.fieldErrors ?? {});
                return;
            }
            save.disabled = true;
            try {
                await this.#addresses.save({ ...values, label: values.label || "Rumah" }, this.#editing?.id ?? null);
                toast.show(this.#editing ? "Alamat diperbarui." : "Alamat tersimpan.");
                this.#edit(null, false);
                await this.#load();
            } catch (error) {
                if (await this.#kit.guard.handleApiError(error)) return;
                status.textContent = error.message;
            } finally {
                save.disabled = false;
            }
        });
        return form;
    }

    /** Mengisi form untuk ubah (address) atau mengosongkannya untuk tambah (null). */
    async #edit(address, focus = true) {
        this.#editing = address;
        const form = this.#form;
        form.reset();
        form.querySelectorAll("[data-field-error]").forEach((node) => { node.textContent = ""; });
        form.querySelector("#address-form-title").textContent = address ? "Ubah alamat" : "Tambah alamat";
        if (address) {
            for (const key of ["label", "recipient", "phone", "full_address"]) form.elements[key].value = address[key] ?? "";
            form.elements.is_default.checked = Boolean(address.is_default);
        }
        if (focus) {
            form.scrollIntoView({ behavior: "smooth", block: "center" });
            form.elements.label.focus({ preventScroll: true });
        }
        await this.#location.set(address ? savedLocation(address) : {}).catch((error) => this.#kit.fail(error));
    }
}

if (document.querySelector("[data-account-sidebar]") && window.location.pathname.toLowerCase().endsWith("/alamat.html")) {
    new AddressPage().init();
}
