import { CatalogService, TpsService } from "../../../Dashboard/src/services/ContentService.js";
import { DEPOSIT_LIMITS, DepositService } from "../../../Dashboard/src/services/DepositService.js";
import { ImageValidator } from "../../../Dashboard/src/validators/ImageValidator.js";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { StatusChip } from "../../../shared/components/StatusChip.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon, withBusy } from "../../../shared/utils/dom.js";
import { formatDate, rupiah } from "../../../shared/utils/format.js";
import { statCard } from "../../../Seller/src/page/SellerShared.js";

const PAGE_SIZE = 10;
/** Label sama dengan aplikasi mobile. */
const STATUS = {
    scheduled: { label: "Menunggu ditimbang", tone: "yellow" },
    completed: { label: "Selesai", tone: "green" },
    cancelled: { label: "Dibatalkan", tone: "gray" },
};
const TABS = [{ key: "all", label: "Semua" }, ...Object.entries(STATUS).map(([key, { label }]) => ({ key, label }))];
const kg = (value) => `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })} kg`;
/** Menerima koma ala Indonesia (2,5) maupun titik; dibulatkan 0,01 kg sesuai kolom database. */
const parseWeight = (text) => (/^\d+([.,]\d+)?$/.test(text) ? Math.round(Number(text.replace(",", ".")) * 100) / 100 : NaN);

/** Setoran Saya: catat setoran, ringkasan, dan riwayat (tabel deposits, sama dengan aplikasi mobile). */
class DepositsPage {
    #kit = new PageKit();
    #deposits = new DepositService();
    #params = new URLSearchParams(window.location.search);
    #categories = [];
    #filter = "all";
    #limit = PAGE_SIZE;
    #run = 0;
    #previewUrl = null;
    #stats = el("div", "grid grid-cols-3 gap-4 md-down:grid-cols-1");
    #formBox = el("section", "min-w-0", "", { "aria-labelledby": "deposit-form-title" });
    #list = el("div", "grid gap-3");

    async init() {
        if (!(await this.#kit.start({ access: "auth", section: "account", active: "deposits" }))) return;
        const history = el("section", "grid min-w-0 gap-3", "", { "aria-labelledby": "history-title" });
        history.append(el("h2", "lc-section-title", "Riwayat setoran", { id: "history-title" }), PageKit.tabs(TABS, "all", (key) => {
            this.#filter = key;
            this.#limit = PAGE_SIZE;
            this.#loadList(true);
        }, "Status setoran"), this.#list);
        const row = el("div", "grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-start gap-5 lg-down:grid-cols-1");
        row.append(this.#formBox, history);
        this.#kit.body.append(this.#stats, row);
        await Promise.all([this.#loadForm(), this.#loadSummary(), this.#loadList(true)]);
    }

    async #loadSummary() {
        if (!this.#stats.childElementCount) this.#stats.replaceChildren(PageKit.loading(1));
        try {
            const { kg: weight, count, value } = await this.#deposits.summary(this.#kit.user.id);
            this.#stats.replaceChildren(
                statCard({ label: "Total sampah", value: kg(weight), note: "Dari setoran selesai", highlight: true }),
                statCard({ label: "Setoran selesai", value: count.toLocaleString("id-ID"), iconName: "check", tone: "green" }),
                statCard({ label: "Perkiraan nilai", value: rupiah(value), note: "Dari setoran selesai", iconName: "wallet", tone: "green" }),
            );
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#stats.replaceChildren(PageKit.error(error.message, () => this.#loadSummary()));
        }
    }

    // ----- Form -----
    async #loadForm() {
        this.#formBox.replaceChildren(PageKit.loading(2));
        try {
            const [categories, places] = await Promise.all([new CatalogService().wasteCategories(), new TpsService().list()]);
            this.#categories = categories;
            this.#formBox.replaceChildren(categories.length ? this.#form(places)
                : PageKit.empty("Belum ada jenis sampah.", "Admin belum membuka kategori setoran. Coba lagi nanti."));
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#formBox.replaceChildren(PageKit.error(error.message, () => this.#loadForm()));
            return;
        }
        if (this.#params.has("catat")) { // dari Beranda atau Lokasi: langsung ke form
            this.#formBox.scrollIntoView({ block: "start" });
            this.#formBox.querySelector("#deposit-weight")?.focus({ preventScroll: true });
        }
    }

    #form(places) {
        const form = el("form", "lc-card lc-card-body grid scroll-mt-[104px] gap-4", "", { novalidate: true });
        const field = (label, control, hint = "") => {
            const wrapper = el("div", "lc-field");
            wrapper.append(el("label", "lc-label", label, { for: control.id }), control);
            if (hint) wrapper.append(el("span", "lc-hint", hint));
            wrapper.append(el("span", "lc-field-error", "", { "data-field-error": control.name }));
            return wrapper;
        };
        const category = el("select", "lc-input", "", { id: "deposit-category", name: "category" });
        for (const row of this.#categories) category.append(new Option(`${row.name} · ${rupiah(row.price_per_kg)}/kg`, row.id));
        const weight = el("input", "lc-input", "", { id: "deposit-weight", name: "weight", type: "text", inputmode: "decimal", maxlength: 6, autocomplete: "off", placeholder: "Contoh: 2,5" });
        const place = el("select", "lc-input", "", { id: "deposit-place", name: "place" });
        place.append(new Option("Belum ditentukan", ""));
        for (const row of places) place.append(new Option(`${row.name} · ${row.city}`, row.id));
        const wanted = this.#params.get("tps");
        if (places.some((row) => String(row.id) === wanted)) place.value = wanted;
        const note = el("textarea", "lc-input", "", { id: "deposit-note", name: "note", maxlength: DEPOSIT_LIMITS.noteMax, placeholder: "Contoh: botol sudah dicuci" });
        const photo = el("input", "lc-input py-2.5 file:mr-3 file:rounded-[8px] file:border-0 file:bg-soft file:px-3 file:py-1.5 file:font-bold file:text-[#2F6A38]", "", { id: "deposit-photo", name: "photo", type: "file", accept: "image/jpeg,image/png,image/webp" });
        const preview = el("img", "h-24 w-24 rounded-[12px] border border-[#E1E8DC] object-cover", "", { alt: "Pratinjau foto bukti" });
        preview.hidden = true;
        const estimate = el("p", "rounded-[12px] bg-[#E8F0E2] px-4 py-3 text-[14px] font-bold text-[#2F6A38]", "", { role: "status" });
        const status = el("p", "rounded-[12px] bg-[#FDF1EF] px-4 py-3 text-[13px] font-semibold text-[#C0392B] empty:hidden", "", { role: "alert" });
        const submit = button("Catat Setoran", "primary", { type: "submit", icon: "plus" });
        const photoField = field("Foto bukti (tidak wajib)", photo, "JPG, PNG, atau WebP. Maksimal 2 MB. Hanya kamu dan admin yang bisa melihatnya.");
        photoField.append(preview);

        form.append(
            el("h2", "lc-section-title", "Catat setoran baru", { id: "deposit-form-title" }),
            field("Jenis sampah", category),
            field("Berat (kg)", weight, "0,1 sampai 500 kg."),
            field("TPS atau bank sampah (tidak wajib)", place),
            field("Catatan (tidak wajib)", note, `Maksimal ${DEPOSIT_LIMITS.noteMax} karakter.`),
            photoField, estimate, status, submit,
        );

        /** Perkiraan sebelum disimpan; nilai akhirnya dihitung database. */
        const showEstimate = () => {
            const { price_per_kg: price } = this.#categories.find((row) => String(row.id) === category.value);
            const value = parseWeight(weight.value.trim());
            estimate.textContent = value > 0 ? `Perkiraan nilai: ${rupiah(Math.round(value * price))}` : `Harga ${rupiah(price)} per kg`;
        };
        const showPhoto = () => {
            if (this.#previewUrl) URL.revokeObjectURL(this.#previewUrl);
            const file = photo.files[0];
            const error = file ? ImageValidator.validate(file) : null;
            this.#previewUrl = file && !error ? URL.createObjectURL(file) : null;
            preview.hidden = !this.#previewUrl;
            if (this.#previewUrl) preview.src = this.#previewUrl;
            photoField.querySelector("[data-field-error]").textContent = error ?? "";
        };
        category.addEventListener("change", showEstimate);
        weight.addEventListener("input", showEstimate);
        photo.addEventListener("change", showPhoto);
        showEstimate();

        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            if (submit.disabled) return;
            status.textContent = "";
            const values = {
                categoryId: Number(category.value), weightKg: parseWeight(weight.value.trim()),
                tpsId: place.value ? Number(place.value) : null, note: note.value.trim(),
            };
            const file = photo.files[0] ?? null;
            const errors = {};
            if (!(values.weightKg >= DEPOSIT_LIMITS.minKg && values.weightKg <= DEPOSIT_LIMITS.maxKg)) errors.weight = "Berat harus antara 0,1 dan 500 kg.";
            if (values.note.length > DEPOSIT_LIMITS.noteMax) errors.note = `Catatan maksimal ${DEPOSIT_LIMITS.noteMax} karakter.`;
            const photoError = file ? ImageValidator.validate(file) : null;
            if (photoError) errors.photo = photoError;
            form.querySelectorAll("[data-field-error]").forEach((node) => {
                node.textContent = errors[node.dataset.fieldError] ?? "";
                form.elements[node.dataset.fieldError].setAttribute("aria-invalid", String(node.dataset.fieldError in errors));
            });
            const [first] = Object.keys(errors);
            if (first) {
                form.elements[first].focus();
                return;
            }
            await withBusy(submit, async () => {
                try {
                    const saved = await this.#deposits.create(this.#kit.user.id, values, file);
                    toast.show(`Setoran ${kg(saved.weightKg)} dicatat. Perkiraan nilai ${rupiah(saved.value)}.`);
                    for (const input of [weight, note, photo]) input.value = "";
                    showPhoto();
                    showEstimate();
                    await this.#loadList();
                } catch (error) {
                    if (await this.#kit.guard.handleApiError(error)) return;
                    status.textContent = error.message;
                }
            }, "Menyimpan...");
        });
        return form;
    }

    // ----- Riwayat -----
    async #loadList(showLoading = false) {
        const run = ++this.#run;
        if (showLoading) this.#list.replaceChildren(PageKit.loading());
        try {
            const { items, hasMore } = await this.#deposits.list(this.#kit.user.id, { status: this.#filter === "all" ? null : this.#filter, limit: this.#limit });
            if (run !== this.#run) return; // filter sudah berganti
            if (!items.length) {
                this.#list.replaceChildren(this.#filter === "all"
                    ? PageKit.empty("Belum ada setoran.", "Catat setoran pertamamu lewat form di halaman ini.")
                    : PageKit.empty("Tidak ada setoran di sini.", "Pilih status lain untuk melihat riwayatmu."));
                return;
            }
            this.#list.replaceChildren(...items.map((item) => this.#card(item)));
            if (hasMore) {
                const more = button("Muat lebih banyak", "secondary");
                more.addEventListener("click", () => withBusy(more, () => {
                    this.#limit += PAGE_SIZE;
                    return this.#loadList();
                }, "Memuat..."));
                this.#list.append(more);
            }
        } catch (error) {
            if (run !== this.#run || await this.#kit.guard.handleApiError(error)) return;
            this.#list.replaceChildren(PageKit.error(error.message, () => this.#loadList(true)));
        }
    }

    #card(item) {
        const card = el("article", "lc-card grid gap-3 p-5");
        const head = el("div", "flex flex-wrap items-start justify-between gap-2");
        const title = el("div", "grid min-w-0 gap-0.5");
        title.append(el("h3", "text-[15px] font-bold text-ink [overflow-wrap:anywhere]", item.category),
            el("p", "text-[13px] text-[#5B6661] [overflow-wrap:anywhere]", [kg(item.weightKg), formatDate(item.createdAt), item.tps].filter(Boolean).join(" · ")));
        head.append(title, StatusChip.create(item.status, STATUS));
        card.append(head);

        if (item.note) card.append(el("p", "text-[13px] leading-[1.5] text-ink [overflow-wrap:anywhere]", item.note));
        if (item.photoUrl) {
            const link = el("a", "w-fit rounded-[12px]", "", { href: item.photoUrl, target: "_blank", rel: "noopener noreferrer", "aria-label": `Buka foto bukti ${item.category} (tab baru)` });
            link.append(el("img", "h-20 w-20 rounded-[12px] border border-[#E1E8DC] object-cover", "", { src: item.photoUrl, alt: "", loading: "lazy" }));
            card.append(link);
        } else if (item.hasPhoto) {
            card.append(el("p", "text-[12px] text-[#5B6661]", "Foto bukti belum bisa dimuat."));
        }

        const foot = el("div", "flex flex-wrap items-center justify-between gap-3 border-t border-[#E1E8DC] pt-3");
        const value = el("p", "text-[13px] text-[#5B6661]", "Perkiraan nilai ");
        value.append(el("strong", "text-[15px] text-ink", rupiah(item.value)));
        const actions = el("div", "flex flex-wrap gap-2");
        const add = (label, variant, status, iconName = null) => {
            const control = button(label, variant, { size: "sm", icon: iconName });
            control.addEventListener("click", () => this.#setStatus(item, status, control));
            actions.append(control);
        };
        if (item.status === "scheduled") {
            add("Tandai Selesai", "primary", "completed", "check");
            add("Batalkan", "danger", "cancelled");
        } else if (item.status === "completed") {
            add("Kembalikan ke Menunggu", "secondary", "scheduled");
        }
        foot.append(value, actions);
        card.append(foot);
        return card;
    }

    async #setStatus(item, status, control) {
        if (status === "cancelled" && !(await ConfirmDialog.open({
            title: "Batalkan setoran?", message: `${item.category}, ${kg(item.weightKg)}. Setoran yang dibatalkan tidak bisa diaktifkan lagi.`, confirmLabel: "Ya, batalkan", cancelLabel: "Kembali",
        }))) return;
        control.disabled = true;
        try {
            await this.#deposits.setStatus(item.id, status);
            toast.show({ completed: "Setoran selesai.", cancelled: "Setoran dibatalkan.", scheduled: "Setoran kembali menunggu ditimbang." }[status]);
            await Promise.all([this.#loadList(), this.#loadSummary()]);
        } catch (error) {
            control.disabled = false;
            await this.#kit.fail(error);
        }
    }
}

new DepositsPage().init();
