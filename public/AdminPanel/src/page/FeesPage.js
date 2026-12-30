import { AdminFinanceService } from "../../../Dashboard/src/services/AdminFinanceService.js";
import { ShippingService } from "../../../Dashboard/src/services/ShippingService.js";
import { FormValidator } from "../../../Dashboard/src/validators/FormValidator.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el } from "../../../shared/utils/dom.js";
import { rupiah } from "../../../shared/utils/format.js";

const RATES = [["sameCity", "Sesama kota/kabupaten"], ["sameProvince", "Sesama provinsi"], ["otherProvince", "Beda provinsi"]];
const PERCENTS = [
    ["adminPercent", "Biaya admin penjual", "Dipotong dari bagian penjual."],
    ["buyerPercent", "Biaya layanan pembeli", "Ditambahkan ke tagihan pembeli."],
];
const EXAMPLE = { price: 50_000, weight: 2 };
const percentText = (value) => value.toLocaleString("id-ID", { maximumFractionDigits: 2 });

/** Tarif & biaya (RPC admin_update_fees). Batasnya sama dengan database; berlaku untuk pesanan baru. */
class FeesPage {
    #kit = new PageKit();
    #finance = new AdminFinanceService();
    #shipping = new ShippingService();
    #form = null;
    #example = null;
    #save = null;

    async init() {
        if (!(await this.#kit.start({ access: "admin", active: "fees" }))) return;
        await this.#load();
    }

    async #load() {
        this.#kit.body.replaceChildren(PageKit.loading(2));
        try {
            this.#render(await this.#shipping.settings());
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#kit.body.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #render(settings) {
        if (settings.adminFeePercent === null) throw new Error("Pengaturan belum bisa dibaca.");
        const current = {
            sameCity: settings.rates.sameCity, sameProvince: settings.rates.sameProvince, otherProvince: settings.rates.otherProvince,
            adminPercent: settings.adminFeePercent, buyerPercent: settings.buyerFeePercent,
        };
        this.#form = el("form", "lc-card lc-card-body grid content-start gap-5", "", { novalidate: true });
        this.#form.append(
            el("h2", "lc-section-title", "Tarif ongkir per kg"),
            ...RATES.map(([name, label]) => this.#field(name, `${label} (Rp per kg)`, String(current[name]), "numeric", 7)),
            el("h2", "lc-section-title border-t border-[#E1E8DC] pt-5", "Biaya LetCycle"),
            ...PERCENTS.map(([name, label, hint]) => this.#field(name, `${label} (% harga produk)`, percentText(current[name]), "decimal", 5, hint)),
        );
        this.#save = button("Simpan", "primary");
        this.#save.type = "submit";
        this.#form.append(this.#save);
        this.#form.addEventListener("input", () => this.#refresh());
        this.#form.addEventListener("submit", (event) => this.#submit(event, current));

        this.#example = el("section", "lc-card lc-card-body grid content-start gap-3", "", { "aria-live": "polite" });
        const grid = el("div", "grid grid-cols-2 items-start gap-5 md-down:grid-cols-1");
        grid.append(this.#form, this.#example);
        this.#kit.body.replaceChildren(grid);
        this.#refresh();
    }

    #field(name, label, value, inputmode, maxlength, hint = "") {
        const field = el("div", "lc-field");
        const input = el("input", "lc-input", "", { id: `fee-${name}`, name, type: "text", inputmode, maxlength, autocomplete: "off" });
        input.value = value;
        field.append(el("label", "lc-label", label, { for: input.id }), input);
        if (hint) field.append(el("span", "lc-hint", hint));
        field.append(el("span", "lc-field-error", "", { "data-field-error": name, id: `fee-${name}-error` }));
        return field;
    }

    #read() {
        const values = {};
        const errors = {};
        for (const [name] of RATES) {
            const text = this.#form.elements[name].value.trim();
            values[name] = /^\d{1,7}$/.test(text) ? Number(text) : Number.NaN;
            if (!(values[name] >= 500 && values[name] <= 1_000_000)) errors[name] = "Isi Rp500 sampai Rp1.000.000, angka saja tanpa titik.";
        }
        for (const [name] of PERCENTS) {
            const text = this.#form.elements[name].value.trim().replace(",", ".");
            values[name] = /^\d{1,2}(\.\d{1,2})?$/.test(text) ? Number(text) : Number.NaN;
            if (!(values[name] >= 0 && values[name] <= 30)) errors[name] = "Isi 0 sampai 30, paling banyak dua angka di belakang koma.";
        }
        return { values, errors };
    }

    #refresh() {
        const { values, errors } = this.#read();
        FormValidator.renderErrors(this.#form, errors);
        const { price, weight } = EXAMPLE;
        const nodes = [el("h2", "lc-section-title", "Contoh perhitungan"),
            el("p", "text-[13px] text-[#5B6661]", `Produk ${rupiah(price)}, berat ${weight} kg, sesama provinsi.`)];
        if (Object.keys(errors).length) {
            nodes.push(el("p", "text-[14px] text-[#5B6661]", "Perbaiki isian dulu untuk melihat contohnya."));
        } else {
            const shipping = weight * values.sameProvince;
            const adminFee = Math.round((price * values.adminPercent) / 100);
            const buyerFee = Math.round((price * values.buyerPercent) / 100);
            const list = el("dl", "grid gap-2 text-[14px]");
            for (const [label, amount, strong] of [
                ["Harga produk", price], [`Ongkir (${weight} kg)`, shipping],
                [`Biaya layanan pembeli ${percentText(values.buyerPercent)}%`, buyerFee], ["Pembeli bayar", price + shipping + buyerFee, true],
                [`Biaya admin penjual ${percentText(values.adminPercent)}%`, adminFee], ["Penjual terima", price - adminFee, true],
                ["Pendapatan LetCycle", adminFee + buyerFee, true],
            ]) {
                const row = el("div", `flex justify-between gap-4 ${strong ? "border-t border-[#E1E8DC] pt-2 font-bold text-ink" : "text-[#5B6661]"}`);
                row.append(el("dt", "", label), el("dd", "shrink-0", rupiah(amount)));
                list.append(row);
            }
            nodes.push(list);
        }
        nodes.push(el("p", "lc-hint", "Hanya contoh. Angka pesanan dihitung database saat checkout."));
        this.#example.replaceChildren(...nodes);
    }

    async #submit(event, current) {
        event.preventDefault();
        const { values, errors } = this.#read();
        FormValidator.renderErrors(this.#form, errors);
        if (Object.keys(errors).length) {
            this.#form.querySelector('[aria-invalid="true"]')?.focus();
            return;
        }
        if (Object.keys(values).every((name) => values[name] === current[name])) {
            toast.show("Belum ada yang diubah.");
            return;
        }
        const confirmed = await ConfirmDialog.open({
            title: "Simpan tarif & biaya?",
            message: `${RATES.map(([name, label]) => `${label} ${rupiah(values[name])}/kg`).join(", ")}. `
                + `${PERCENTS.map(([name, label]) => `${label} ${percentText(values[name])}%`).join(", ")}. `
                + "Berlaku untuk pesanan baru di web dan mobile. Pesanan yang sudah ada tidak berubah.",
            confirmLabel: "Simpan",
            danger: false,
        });
        if (!confirmed) return;
        this.#save.disabled = true;
        try {
            await this.#finance.updateFees(values);
            toast.show("Tarif & biaya disimpan. Berlaku untuk pesanan berikutnya.");
            await this.#load(); // tampilkan nilai yang benar-benar tersimpan
        } catch (error) {
            await this.#kit.fail(error);
            this.#save.disabled = false;
        }
    }
}

new FeesPage().init();
