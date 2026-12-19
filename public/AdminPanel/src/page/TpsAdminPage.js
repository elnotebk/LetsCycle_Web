import { TpsService } from "../../../Dashboard/src/services/ContentService.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { FormDialog, fieldErrors } from "../../../shared/components/FormDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el } from "../../../shared/utils/dom.js";
import { actionGroup, dataTable, searchBox, twoLine } from "./AdminShared.js";

const TYPES = { tps: { label: "TPS", tone: "teal" }, bank_sampah: { label: "Bank sampah", tone: "green" } };
const ACTIVE = { true: { label: "Aktif", tone: "green" }, false: { label: "Nonaktif", tone: "gray" } };

/** Lokasi TPS / Bank Sampah: CRUD titik penukaran yang tampil di Maps. */
class TpsAdminPage {
    #kit = new PageKit();
    #tps = new TpsService();
    #search = "";
    #list = el("div");

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "tps" }))) return;
        const add = button("Tambah Lokasi", "primary", { icon: "plus" });
        add.addEventListener("click", () => this.#edit());
        this.#kit.actions.append(add);
        this.#kit.body.append(searchBox("Cari nama atau alamat", (value) => {
            this.#search = value;
            this.#load();
        }), this.#list);
        await this.#load();
    }

    async #load() {
        this.#list.replaceChildren(PageKit.loading(2));
        try {
            const rows = await this.#tps.list({ search: this.#search, includeInactive: true });
            this.#list.replaceChildren(dataTable(["Lokasi", "Tipe", "Jam buka", "Jenis sampah", "Status", "Aksi"], rows.map((location) => {
                const edit = button("Edit", "secondary", { size: "sm", icon: "pen" });
                edit.addEventListener("click", () => this.#edit(location));
                const remove = button("Hapus", "danger", { size: "sm", icon: "trash" });
                remove.addEventListener("click", () => this.#remove(location));
                return [
                    twoLine(location.name, `${location.address}, ${location.city} (${Number(location.lat).toFixed(4)}, ${Number(location.lng).toFixed(4)})`),
                    StatusChip.create(location.type, TYPES),
                    location.open_hours || "-",
                    (location.accepted_waste ?? []).join(", ") || "-",
                    StatusChip.create(String(location.is_active), ACTIVE),
                    actionGroup(edit, remove),
                ];
            }), { minWidth: "min-w-[860px]" }));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    async #edit(location = null) {
        const saved = await FormDialog.open({
            title: location ? "Edit lokasi" : "Tambah lokasi",
            fields: [
                { name: "name", label: "Nama", value: location?.name ?? "", required: true, maxlength: 120 },
                { name: "type", label: "Tipe", type: "select", value: location?.type ?? "tps", options: [{ value: "tps", label: "TPS" }, { value: "bank_sampah", label: "Bank sampah" }] },
                { name: "address", label: "Alamat", value: location?.address ?? "", required: true, maxlength: 300 },
                { name: "city", label: "Kota", value: location?.city ?? "Malang", required: true, maxlength: 60 },
                { name: "phone", label: "Telepon", type: "tel", value: location?.phone ?? "", maxlength: 20, placeholder: "0812-3456-7890" },
                { name: "lat", label: "Latitude", value: location?.lat ?? "", required: true, placeholder: "-7.966600", hint: "Salin dari Google Maps (klik kanan pada peta)." },
                { name: "lng", label: "Longitude", value: location?.lng ?? "", required: true, placeholder: "112.632600" },
                { name: "open_hours", label: "Jam buka", value: location?.open_hours ?? "", maxlength: 100, placeholder: "Senin–Sabtu 07.00–16.00" },
                { name: "accepted_waste", label: "Jenis sampah diterima", value: (location?.accepted_waste ?? []).join(", "), hint: "Pisahkan dengan koma, mis. Plastik PET, Kertas." },
                { name: "is_active", label: "Tampilkan di Maps", type: "checkbox", value: location?.is_active ?? true },
            ],
            onSubmit: async (values) => {
                const lat = Number(values.lat);
                const lng = Number(values.lng);
                const errors = {};
                if (values.name.length < 3) errors.name = "Nama minimal 3 karakter.";
                if (values.address.length < 5) errors.address = "Alamat minimal 5 karakter.";
                if (!Number.isFinite(lat) || lat < -90 || lat > 90) errors.lat = "Latitude harus angka -90 sampai 90.";
                if (!Number.isFinite(lng) || lng < -180 || lng > 180) errors.lng = "Longitude harus angka -180 sampai 180.";
                if (values.phone && !/^\+?[0-9 -]{8,20}$/.test(values.phone)) errors.phone = "Telepon hanya angka, spasi, atau tanda minus (8–20 karakter).";
                if (Object.keys(errors).length) throw fieldErrors(errors);
                return this.#tps.save({
                    name: values.name, type: values.type, address: values.address, city: values.city, phone: values.phone || null, lat, lng,
                    open_hours: values.open_hours,
                    accepted_waste: values.accepted_waste.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 12),
                    is_active: values.is_active,
                }, location?.id ?? null);
            },
        });
        if (saved) {
            toast.show("Lokasi tersimpan.");
            await this.#load();
        }
    }

    async #remove(location) {
        if (!(await ConfirmDialog.open({ title: "Hapus lokasi?", message: `${location.name} akan dihapus dari Maps.` }))) return;
        try {
            await this.#tps.remove(location.id);
            toast.show("Lokasi dihapus.");
            await this.#load();
        } catch (error) {
            await this.#kit.fail(error);
        }
    }
}

new TpsAdminPage().init();
