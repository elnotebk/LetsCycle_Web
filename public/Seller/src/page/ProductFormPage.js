import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";
import { ShippingService } from "../../../Dashboard/src/services/ShippingService.js";
import { FormValidator } from "../../../Dashboard/src/validators/FormValidator.js";
import { IMAGE_RULES, ImageValidator } from "../../../Dashboard/src/validators/ImageValidator.js";
import { CategoryService } from "../../../Marketplace/src/services/CategoryService.js";
import { ProductPublishService } from "../../../Marketplace/src/services/ProductPublishService.js";
import { ProductService } from "../../../Marketplace/src/services/ProductService.js";
import { ProductValidator, PRODUCT_LIMITS } from "../../../Marketplace/src/validators/ProductValidator.js";
import { Flash } from "../../../shared/components/Flash.js";
import { AccountSidebar } from "../../../shared/layout/AccountSidebar.js";
import { rupiah } from "../../../shared/utils/format.js";
import { PACKAGE_PRESETS, chargeableWeight, presetFor } from "../../../shared/utils/shipping.js";

const PRODUCTS_URL = new URL("../../produk.html", import.meta.url).href;
const PLACEHOLDER = new URL("../../../assets/img/product-placeholder.svg", import.meta.url).href;
const PRICE_FORMAT = new Intl.NumberFormat("id-ID");
const SIZE_FIELDS = ["length_cm", "width_cm", "height_cm"];
const kg = (value) => `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })} kg`;

/**
 * Halaman Tambah / Ubah Produk (Week 12: File Upload & Storage).
 * Alur simpan: validasi -> unggah foto ke bucket product-images -> simpan path ke tabel
 * products & product_images -> bila gagal, foto yang terunggah dihapus lagi.
 */
export class ProductFormPage {
    #mode = document.body.dataset.formMode === "edit" ? "edit" : "create";
    #guard;
    #categories;
    #products;
    #publisher;
    #user = null;
    #product = null;
    /** @type {{ file: File|null, path: string|null, url: string, error: string|null }[]} */
    #photos = [];
    #form = document.getElementById("product-form");
    #status = document.querySelector("[data-form-status]");
    #busy = false;
    /** Persen biaya admin dan pembagi volume dari app_settings; null = belum terbaca, penjelasannya disembunyikan. */
    #settings = null;

    constructor(guard = new AuthGuard(), categories = new CategoryService(), products = new ProductService(),
        publisher = new ProductPublishService(products)) {
        this.#guard = guard;
        this.#categories = categories;
        this.#products = products;
        this.#publisher = publisher;
    }

    async init() {
        const guardStatus = document.querySelector("[data-guard-status]");
        try {
            this.#user = await this.#guard.requireActiveShop(); // hanya penjual dengan toko aktif
            if (!this.#user) return;
            await new AccountSidebar().render(this.#user, { section: "shop", active: this.#mode === "edit" ? "products" : "add-product" });
            await this.#fillCategories();
            if (this.#mode === "edit" && !(await this.#loadProduct())) return;
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            guardStatus.textContent = error.message;
            return;
        }

        this.#bindEvents();
        this.#refresh();
        new ShippingService().settings().then((settings) => {
            this.#settings = settings;
            this.#refresh();
        }).catch(() => {}); // form tetap bisa dipakai tanpa penjelasan biaya
        guardStatus.remove();
        document.querySelector("[data-protected-content]").hidden = false;
    }

    async #fillCategories() {
        const select = this.#form.elements.category_id;
        for (const category of await this.#categories.list()) {
            select.append(new Option(category.name, String(category.id)));
        }
    }

    /** Mode ubah: muat produk milik sendiri lalu isi form dengan data lama. */
    async #loadProduct() {
        const id = Number(new URLSearchParams(window.location.search).get("id"));
        const product = Number.isInteger(id) && id > 0 ? await this.#products.get(id) : null;
        if (!product || !product.isOwnedBy(this.#user.id)) {
            Flash.set("Produk tidak ditemukan atau bukan milik tokomu.", "error");
            window.location.replace(PRODUCTS_URL);
            return false;
        }
        this.#product = product;

        const fields = this.#form.elements;
        fields.name.value = product.name;
        fields.category_id.value = String(product.categoryId);
        fields.price.value = String(product.price);
        fields.stock.value = String(product.stock);
        fields.weight_gram.value = product.weightGram ?? "";
        SIZE_FIELDS.forEach((name, index) => { fields[name].value = product.dimensions?.[index] ?? ""; });
        fields.package.value = product.dimensions ? presetFor(product.dimensions) : "custom";
        fields.sku.value = product.sku ?? "";
        fields.description.value = product.description;

        const images = product.images.length ? product.images : (product.imagePath ? [{ path: product.imagePath, url: product.imageUrl }] : []);
        this.#photos = images.map(({ path, url }) => ({ file: null, path, url: url ?? PLACEHOLDER, error: null }));

        const takedown = document.querySelector("[data-takedown-notice]");
        if (product.status === "taken_down") {
            takedown.textContent = `Produk ini diturunkan admin${product.takedownReason ? `: ${product.takedownReason}` : ""}. Kamu masih bisa mengubah datanya, tetapi produk tidak tampil di Marketplace sampai dipulihkan admin.`;
            takedown.hidden = false;
            this.#form.querySelector('[data-submit="active"]').textContent = "Simpan Perubahan";
            this.#form.querySelector('[data-submit="draft"]').hidden = true;
        } else {
            this.#form.querySelector('[data-submit="active"]').textContent = "Simpan & Tampilkan";
        }
        return true;
    }

    #bindEvents() {
        const input = this.#form.elements.image;
        input.addEventListener("change", () => {
            this.#addFiles(input.files);
            input.value = ""; // agar file yang sama bisa dipilih lagi
        });

        const dropzone = document.querySelector("[data-dropzone]");
        dropzone.addEventListener("dragover", (event) => {
            event.preventDefault();
            dropzone.dataset.dragging = "true";
        });
        dropzone.addEventListener("dragleave", () => delete dropzone.dataset.dragging);
        dropzone.addEventListener("drop", (event) => {
            event.preventDefault();
            delete dropzone.dataset.dragging;
            this.#addFiles(event.dataTransfer?.files ?? []);
        });

        for (const radio of this.#form.elements.package) {
            radio.addEventListener("change", () => { // sebelum "change" pada form, yang menggambar ulang
                const preset = PACKAGE_PRESETS[radio.value];
                if (preset) SIZE_FIELDS.forEach((name, index) => { this.#form.elements[name].value = preset[index]; });
                FormValidator.renderErrors(this.#form, {}); // pesan ukuran lama tidak berlaku lagi
            });
        }

        this.#form.addEventListener("input", () => this.#refresh());
        this.#form.addEventListener("change", () => this.#refresh());
        this.#form.addEventListener("submit", (event) => this.#submit(event));
    }

    /** Menambah file pilihan pengguna; setiap file divalidasi sendiri-sendiri (required|image|max:2048). */
    #addFiles(fileList) {
        const files = [...fileList];
        const room = IMAGE_RULES.maxFiles - this.#photos.length;
        if (files.length > room) {
            this.#setStatus(`Maksimal ${IMAGE_RULES.maxFiles} foto per produk. ${files.length - Math.max(room, 0)} foto tidak ditambahkan.`, "error");
        } else {
            this.#setStatus("");
        }
        for (const file of files.slice(0, Math.max(room, 0))) {
            this.#photos.push({ file, path: null, url: URL.createObjectURL(file), error: ImageValidator.validate(file) });
        }
        FormValidator.renderErrors(this.#form, {});
        this.#refresh();
    }

    #removePhoto(index) {
        const [photo] = this.#photos.splice(index, 1);
        if (photo?.file) URL.revokeObjectURL(photo.url);
        this.#refresh();
    }

    /** Menggambar ulang daftar foto, pratinjau kartu, penghitung karakter, dan checklist. */
    #refresh() {
        this.#renderPhotos();
        const formData = new FormData(this.#form);
        const { values, errors } = this.#validate(formData);
        this.#renderHints(values, errors);
        const name = String(formData.get("name") ?? "").trim();

        document.querySelector("[data-name-counter]").textContent = `${name.length} dari ${PRODUCT_LIMITS.nameMax} karakter`;

        const mainPhoto = this.#validPhotos()[0];
        const preview = document.querySelector("[data-preview-image]");
        if (preview.src !== (mainPhoto?.url ?? PLACEHOLDER)) preview.src = mainPhoto?.url ?? PLACEHOLDER;
        document.querySelector("[data-preview-name]").textContent = name || "Nama produk";
        document.querySelector("[data-preview-price]").textContent = errors.price ? "Rp -" : `Rp${PRICE_FORMAT.format(values.price)}`;
        document.querySelector("[data-preview-shop]").textContent = [this.#user.shopName, this.#user.shopCity].filter(Boolean).join(" · ");

        const invalidCount = this.#photos.filter((photo) => photo.error).length;
        this.#renderChecklist([
            [!errors.name && !errors.category_id, "Nama dan kategori sudah diisi", "Nama dan kategori belum lengkap"],
            [Boolean(mainPhoto), "Foto utama sudah diunggah", "Foto utama belum dipilih"],
            [!errors.weight_gram && !errors.length_cm, "Berat dan kemasan sudah sesuai", "Berat atau ukuran kemasan belum benar"],
            [!errors.price, "Harga sudah diisi", "Harga belum diisi"],
            [!errors.stock && !errors.description, "Stok dan deskripsi sudah diisi", "Stok atau deskripsi belum lengkap"],
            ...(invalidCount ? [[false, "", `${invalidCount} foto tidak memenuhi syarat (jenis atau ukuran)`]] : []),
        ]);
    }

    #validate(formData) {
        return ProductValidator.validate(formData, { requireWeight: this.#mode === "create" });
    }

    /** Perkiraan biaya admin dan berat terhitung; angka yang ditagih tetap dihitung database. */
    #renderHints(values, errors) {
        document.querySelector("[data-custom-size]").hidden = this.#form.elements.package.value !== "custom";
        const { adminFeePercent: percent = null, volumetricDivisor: divisor = null } = this.#settings ?? {};

        const fee = Math.round((values.price * percent) / 100);
        document.querySelector("[data-fee-hint]").textContent = percent === null || errors.price ? ""
            : `Biaya admin ${percent.toLocaleString("id-ID")}% ${rupiah(fee)} · kamu terima ${rupiah(values.price - fee)}`;

        const box = document.querySelector("[data-charge-hint]");
        const sizes = SIZE_FIELDS.map((name) => values[name]);
        const weight = values.weight_gram;
        box.hidden = !divisor || Boolean(errors.length_cm) || (weight !== null && Boolean(errors.weight_gram));
        if (box.hidden) return;
        const hasSize = sizes.every(Boolean);
        const { actualKg, volumeKg, billableKg } = chargeableWeight(weight, hasSize ? sizes : null, divisor);
        const volume = `berat volume ${kg(volumeKg)} (${sizes.join("×")} ÷ ${PRICE_FORMAT.format(divisor)})`;
        let reason = `Dari timbangan ${kg(actualKg)}, dibulatkan ke atas, minimal 1 kg. Isi kemasan agar perkiraannya lebih tepat.`;
        if (weight === null && !hasSize) reason = "Isi berat dan kemasan. Tanpa keduanya ongkir dihitung minimal 1 kg.";
        else if (hasSize && volumeKg > actualKg) reason = `Kemasannya besar: ${volume} lebih berat dari timbangan ${kg(actualKg)}. Dibulatkan ke atas, minimal 1 kg.`;
        else if (hasSize) reason = `Timbangan ${kg(actualKg)} tidak lebih ringan dari ${volume}. Dibulatkan ke atas, minimal 1 kg.`;
        document.querySelector("[data-charge-title]").textContent = `Dihitung ${billableKg} kg per barang`;
        document.querySelector("[data-charge-reason]").textContent = reason;
    }

    #renderPhotos() {
        const list = document.querySelector("[data-photo-list]");
        list.replaceChildren(...this.#photos.map((photo, index) => {
            const item = this.#el("li", "grid gap-1.5");
            const frame = this.#el("div", `relative aspect-square overflow-hidden rounded-[10px] border ${photo.error ? "border-[#E5B8B0] bg-[#FBE3E1]" : "border-[#E1E8DC] bg-soft"}`);
            if (!photo.error) {
                const image = this.#el("img", "h-full w-full object-cover");
                image.src = photo.url;
                image.alt = `Foto ${index + 1}`;
                frame.append(image);
            }
            if (index === 0 && !photo.error) {
                frame.append(this.#el("span", "absolute left-2 top-2 rounded-[999px] bg-[#2F6A38] px-2 py-0.5 text-[11px] font-bold text-white", "Foto utama"));
            }
            const remove = this.#el("button", "absolute right-1.5 top-1.5 grid h-7 w-7 cursor-pointer place-items-center rounded-full bg-white/95 text-[#8F342F] shadow hover:bg-white", "×");
            remove.type = "button";
            remove.setAttribute("aria-label", `Hapus foto ${index + 1}`);
            remove.addEventListener("click", () => this.#removePhoto(index));
            frame.append(remove);

            const name = this.#el("span", "truncate text-[12px] font-semibold text-ink", photo.file?.name ?? "Foto tersimpan");
            const info = photo.error
                ? this.#el("span", "text-[11px] font-semibold leading-[1.35] text-[#A94442]", photo.error)
                : this.#el("span", "text-[11px] font-semibold text-[#2F6A38]", photo.file ? ImageValidator.formatSize(photo.file.size) : "Sudah terunggah");
            item.append(frame, name, info);
            return item;
        }));
    }

    #renderChecklist(items) {
        const list = document.querySelector("[data-checklist]");
        list.replaceChildren(...items.map(([ok, okText, failText]) => {
            const item = this.#el("li", `flex items-start gap-2 ${ok ? "text-ink" : "text-[#8F342F]"}`);
            item.append(this.#el("span", `mt-[3px] inline-block h-2.5 w-2.5 shrink-0 rounded-full ${ok ? "bg-primary" : "border-2 border-[#C35A54]"}`), document.createTextNode(ok ? okText : failText));
            return item;
        }));
    }

    async #submit(event) {
        event.preventDefault();
        if (this.#busy) return;
        const wantsDraft = event.submitter?.dataset.submit === "draft";
        const { values, errors } = this.#validate(new FormData(this.#form));

        // Validasi foto (padanan 'image' => 'required|image|max:2048').
        if (this.#photos.some((photo) => photo.error)) {
            errors.image = "Hapus foto yang tidak memenuhi syarat sebelum menyimpan.";
        } else if (!wantsDraft && this.#validPhotos().length === 0) {
            errors.image = "Foto produk wajib diunggah minimal 1.";
        }
        FormValidator.renderErrors(this.#form, errors);
        if (Object.keys(errors).length) {
            this.#setStatus("Periksa kembali kolom yang ditandai merah.", "error");
            this.#form.querySelector('[aria-invalid="true"]')?.focus();
            return;
        }

        const isTakenDown = this.#product?.status === "taken_down";
        const payload = isTakenDown ? values : { ...values, status: wantsDraft ? "draft" : "active" };
        const newFiles = this.#photos.filter((photo) => photo.file).map((photo) => photo.file);
        const keepPaths = this.#photos.filter((photo) => photo.path).map((photo) => photo.path);

        this.#setBusy(true);
        try {
            const onProgress = (step) => this.#setStatus(step === "upload" && newFiles.length
                ? `Mengunggah ${newFiles.length} foto...` : "Menyimpan produk...", "info");
            if (this.#mode === "create") {
                await this.#publisher.create(this.#user.id, payload, newFiles, { onProgress });
                Flash.set(wantsDraft ? "Produk disimpan sebagai draft." : "Produk berhasil ditambahkan dan tampil di Marketplace.");
            } else {
                await this.#publisher.update(this.#product, payload, { keepPaths, newFiles }, { onProgress });
                Flash.set("Perubahan produk berhasil disimpan.");
            }
            window.location.assign(PRODUCTS_URL);
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            this.#setStatus(error.message, "error");
            this.#setBusy(false);
        }
    }

    #validPhotos() {
        return this.#photos.filter((photo) => !photo.error);
    }

    #setBusy(busy) {
        this.#busy = busy;
        this.#form.querySelectorAll("button, input, select, textarea").forEach((control) => {
            control.disabled = busy;
        });
    }

    #setStatus(message, state = "") {
        this.#status.textContent = message;
        this.#status.dataset.state = state;
    }

    #el(tag, className, text = "") {
        const element = document.createElement(tag);
        element.className = className;
        if (text) element.textContent = text;
        return element;
    }
}

new ProductFormPage().init();
