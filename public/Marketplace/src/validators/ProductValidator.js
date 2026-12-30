/** Batas yang sama dengan CHECK constraint tabel products di supabase/setup.sql. */
export const PRODUCT_LIMITS = Object.freeze({
    nameMax: 100,
    descriptionMin: 10,
    descriptionMax: 2000,
    priceMax: 100_000_000,
    stockMax: 100_000,
    weightMax: 100_000,
    sizeMax: 300,
});

/**
 * Validasi form produk di browser.
 * Padanan Laravel StoreProductRequest: 'name' => 'required|max:100', 'price' => 'required|integer|min:1', ...
 * Database tetap memeriksa ulang lewat CHECK constraint.
 */
export class ProductValidator {
    /**
     * @param {{ requireWeight?: boolean }} options berat wajib untuk produk baru; produk lama boleh tetap kosong
     * @returns {{ values: object, errors: Record<string,string> }}
     */
    static validate(formData, { requireWeight = false } = {}) {
        const text = (name) => String(formData.get(name) ?? "").trim();
        const errors = {};

        const name = text("name").replace(/\s+/g, " ");
        if (!name) errors.name = "Nama produk wajib diisi.";
        else if (name.length < 3) errors.name = "Nama produk minimal 3 karakter.";
        else if (name.length > PRODUCT_LIMITS.nameMax) errors.name = `Nama produk maksimal ${PRODUCT_LIMITS.nameMax} karakter.`;

        const categoryId = Number(text("category_id"));
        if (!Number.isInteger(categoryId) || categoryId <= 0) errors.category_id = "Kategori wajib dipilih.";

        const price = ProductValidator.#integer(text("price"));
        if (text("price") === "") errors.price = "Harga wajib diisi dan harus berupa angka.";
        else if (price === null) errors.price = "Harga harus berupa angka bulat tanpa titik atau koma.";
        else if (price < 1) errors.price = "Harga harus lebih dari 0.";
        else if (price > PRODUCT_LIMITS.priceMax) errors.price = "Harga terlalu besar.";

        const stock = ProductValidator.#integer(text("stock"));
        if (text("stock") === "") errors.stock = "Stok wajib diisi.";
        else if (stock === null || stock < 0) errors.stock = "Stok harus angka bulat 0 atau lebih.";
        else if (stock > PRODUCT_LIMITS.stockMax) errors.stock = "Stok terlalu besar.";

        const weightText = text("weight_gram");
        const weight = weightText === "" ? null : ProductValidator.#integer(weightText);
        if (weightText !== "" && (weight === null || weight < 1 || weight > PRODUCT_LIMITS.weightMax)) {
            errors.weight_gram = "Berat harus angka bulat antara 1 dan 100.000 gram.";
        }

        if (weightText === "" && requireWeight) errors.weight_gram = "Isi berat produk supaya ongkir bisa dihitung.";

        // Ukuran kemasan: isi ketiganya atau kosongkan semua (sama dengan CHECK constraint).
        const sizes = ["length_cm", "width_cm", "height_cm"].map(text);
        const [length, width, height] = sizes.map((value) => ProductValidator.#integer(value));
        if (sizes.some(Boolean)) {
            if (!sizes.every(Boolean)) errors.length_cm = "Isi panjang, lebar, dan tinggi sekaligus, atau kosongkan ketiganya.";
            else if ([length, width, height].some((size) => size === null || size < 1 || size > PRODUCT_LIMITS.sizeMax)) {
                errors.length_cm = "Panjang, lebar, dan tinggi harus angka bulat 1–300 cm.";
            }
        }

        const sku = text("sku").toUpperCase();
        if (sku && !/^[A-Z0-9-]{1,30}$/.test(sku)) errors.sku = "SKU hanya huruf, angka, dan tanda minus (maks. 30).";

        const description = text("description");
        if (!description) errors.description = "Deskripsi wajib diisi.";
        else if (description.length < PRODUCT_LIMITS.descriptionMin) errors.description = "Deskripsi minimal 10 karakter.";
        else if (description.length > PRODUCT_LIMITS.descriptionMax) errors.description = "Deskripsi maksimal 2.000 karakter.";

        return {
            values: {
                name,
                category_id: categoryId,
                price,
                stock,
                weight_gram: weight,
                length_cm: length,
                width_cm: width,
                height_cm: height,
                sku: sku || null,
                description,
            },
            errors,
        };
    }

    static #integer(value) {
        return /^\d+$/.test(value) ? Number(value) : null;
    }
}
