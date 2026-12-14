/** Kategori yang diizinkan (sama dengan CHECK constraint di supabase/setup.sql). */
export const PRODUCT_CATEGORIES = Object.freeze({
    fashion: "Fashion",
    rumah: "Rumah",
    furniture: "Furniture",
    hiasan: "Hiasan",
    aksesoris: "Aksesoris",
});

const PRICE_FORMAT = new Intl.NumberFormat("id-ID");

/** Satu produk Marketplace dari tabel products (Supabase). */
export class Product {
    constructor({ id, name, description, category, price, imagePath, imageUrl, sellerId, sellerName, createdAt }) {
        Object.assign(this, { id, name, description, category, price, imagePath, imageUrl, sellerId, sellerName, createdAt });
        Object.freeze(this);
    }

    /**
     * Membangun produk dari satu baris JSON PostgREST (data dari luar, jadi diperiksa dulu).
     * Padanan Laravel: ProductResource::toArray().
     * @param {object} row baris products, boleh berisi embed profiles(full_name)
     * @param {string|null} imageUrl URL publik dari StorageService.getPublicUrl()
     */
    static fromRow(row, imageUrl = null) {
        const isText = (value) => typeof value === "string";
        if (!row || typeof row !== "object" || !Number.isInteger(row.id) || !isText(row.name) || !isText(row.category) ||
            !Number.isInteger(row.price) || !(row.image_path === null || isText(row.image_path)) ||
            !(row.seller_id === null || isText(row.seller_id))) {
            throw new Error("Data produk dari server tidak valid.");
        }
        const sellerName = row.profiles?.full_name;
        return new Product({
            id: row.id,
            name: row.name,
            description: isText(row.description) ? row.description : "",
            category: row.category,
            price: row.price,
            imagePath: row.image_path,
            imageUrl,
            sellerId: row.seller_id,
            sellerName: isText(sellerName) && sellerName.trim() ? sellerName.trim() : null,
            createdAt: row.created_at ?? null,
        });
    }

    /** Harga format Rupiah, mis. "Rp 45.000". */
    get formattedPrice() {
        return `Rp ${PRICE_FORMAT.format(this.price)}`;
    }

    get categoryLabel() {
        return PRODUCT_CATEGORIES[this.category] ?? this.category;
    }

    /** Nama penjual; produk contoh (seller_id NULL) ditampilkan sebagai milik LetCycle. */
    get sellerLabel() {
        if (this.sellerId === null) return "LetCycle";
        return this.sellerName ?? "Penjual LetCycle";
    }

    /** True bila produk ini milik pengguna tertentu (untuk tombol Edit/Hapus di Task 03). */
    isOwnedBy(userId) {
        return Boolean(userId) && this.sellerId === userId;
    }
}
