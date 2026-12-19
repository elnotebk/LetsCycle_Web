import { AddressService } from "../../../Dashboard/src/services/ShoppingService.js";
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
    if (values.city.length < 2) errors.city = "Kota wajib diisi.";
    if (values.label.length > 30) errors.label = "Label maksimal 30 karakter.";
    if (Object.keys(errors).length) throw fieldErrors(errors);
}

/** Membuka form alamat (dipakai juga di halaman Checkout). */
export function openAddressForm(service, address = null) {
    return FormDialog.open({
        title: address ? "Ubah alamat" : "Tambah alamat",
        fields: [
            { name: "label", label: "Label", value: address?.label ?? "Rumah", placeholder: "Rumah / Kantor", maxlength: 30 },
            { name: "recipient", label: "Nama penerima", value: address?.recipient ?? "", required: true, maxlength: 100 },
            { name: "phone", label: "Nomor HP", type: "tel", value: address?.phone ?? "", required: true, maxlength: 20, placeholder: "0812-3456-7890" },
            { name: "full_address", label: "Alamat lengkap", type: "textarea", value: address?.full_address ?? "", required: true, maxlength: 300, placeholder: "Jalan, nomor rumah, RT/RW, kelurahan, kecamatan" },
            { name: "city", label: "Kota", value: address?.city ?? "", required: true, maxlength: 60 },
            { name: "is_default", label: "Jadikan alamat utama", type: "checkbox", value: address?.is_default ?? false },
        ],
        onSubmit: async (values) => {
            validateAddress(values);
            return service.save({ ...values, label: values.label || "Rumah" }, address?.id ?? null);
        },
    });
}

/** Alamat Saya (tabel addresses, hanya pemilik menurut RLS). */
class AddressPage {
    #kit = new PageKit();
    #addresses = new AddressService();
    #list = el("div", "grid gap-4");

    async init() {
        if (!(await this.#kit.start({ access: "auth", mode: "buyer", active: "addresses" }))) return;
        const add = button("Tambah Alamat", "primary", { icon: "plus" });
        add.addEventListener("click", async () => {
            if (await openAddressForm(this.#addresses)) {
                toast.show("Alamat tersimpan.");
                await this.#load();
            }
        });
        this.#kit.actions.append(add);
        this.#kit.body.append(this.#list);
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
        const card = el("article", "lc-card flex flex-wrap items-start justify-between gap-4 p-5");
        const info = el("div", "grid min-w-0 gap-1 text-[14px]");
        const title = el("p", "flex flex-wrap items-center gap-2 font-bold text-ink");
        title.append(icon("pin", "h-4 w-4 text-[#2F6A38]"), document.createTextNode(`${address.recipient} · ${address.phone}`));
        if (address.is_default) title.append(el("span", "rounded-[999px] bg-soft px-2 py-0.5 text-[11px] font-bold text-[#2F6A38]", "Utama"));
        title.append(el("span", "rounded-[999px] border border-[#E1E8DC] px-2 py-0.5 text-[11px] font-semibold text-[#5B6661]", address.label));
        info.append(title, el("p", "text-[#5B6661] [overflow-wrap:anywhere]", `${address.full_address}, ${address.city}`));

        const actions = el("div", "flex flex-wrap gap-2");
        const edit = button("Ubah", "secondary", { size: "sm", icon: "pen" });
        edit.addEventListener("click", async () => {
            if (await openAddressForm(this.#addresses, address)) {
                toast.show("Alamat diperbarui.");
                await this.#load();
            }
        });
        actions.append(edit);
        if (!address.is_default) {
            const primary = button("Jadikan Utama", "secondary", { size: "sm" });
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
        actions.append(remove);
        card.append(info, actions);
        return card;
    }
}

if (document.querySelector("[data-account-sidebar]") && window.location.pathname.toLowerCase().endsWith("/alamat.html")) {
    new AddressPage().init();
}
