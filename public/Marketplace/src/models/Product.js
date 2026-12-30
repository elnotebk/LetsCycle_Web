const PRICE_FORMAT = new Intl.NumberFormat("id-ID");

/** Status produk (sama dengan CHECK constraint di supabase/setup.sql). */
export const PRODUCT_STATUSES = Object.freeze(["active", "draft", "out_of_stock", "taken_down"]);

/** Satu produk dari tabel products (Supabase), beserta kategori, toko, dan fotonya. */
export class Product {
    constructor(fields) {
        Object.assign(this, fields);
        Object.freeze(this);
    }

    /**
     * Membangun produk dari satu baris JSON PostgREST (data dari luar, jadi diperiksa dulu).
     * Padanan Laravel: ProductResource::toArray().
     * @param {object} row baris products dengan embed product_categories, profiles, product_images
     * @param {(path: string|null) => Promise<string|null>|string|null} imageUrls URL publik per path
     */
    static fromRow(row, imageUrls = {}) {
        const isText = (value) => typeof value === "string";
        if (!row || typeof row !== "object" || !Number.isInteger(row.id) || !isText(row.name) ||
            !Number.isInteger(row.price) || !(row.image_path === null || row.image_path === undefined || isText(row.image_path)) ||
            !isText(row.seller_id)) {
            throw new Error("Data produk dari server tidak valid.");
        }
        const category = row.product_categories ?? null;
        const shop = row.profiles ?? null;
        const images = (Array.isArray(row.product_images) ? row.product_images : [])
            .filter((image) => isText(image?.path))
            .sort((a, b) => a.position - b.position)
            .map((image) => ({ path: image.path, url: imageUrls[image.path] ?? null }));

        return new Product({
            id: row.id,
            name: row.name,
            sku: isText(row.sku) ? row.sku : null,
            description: isText(row.description) ? row.description : "",
            price: row.price,
            stock: Number.isInteger(row.stock) ? row.stock : 0,
            weightGram: Number.isInteger(row.weight_gram) ? row.weight_gram : null,
            /** [panjang, lebar, tinggi] cm, atau null bila belum diisi. */
            dimensions: Number.isInteger(row.length_cm) ? [row.length_cm, row.width_cm, row.height_cm] : null,
            status: PRODUCT_STATUSES.includes(row.status) ? row.status : "active",
            takedownReason: isText(row.takedown_reason) ? row.takedown_reason : null,
            imagePath: row.image_path ?? null,
            imageUrl: imageUrls[row.image_path] ?? null,
            images,
            categoryId: Number.isInteger(row.category_id) ? row.category_id : category?.id ?? null,
            category: category && isText(category.name) ? { id: category.id, name: category.name, slug: category.slug } : null,
            sellerId: row.seller_id,
            shopName: isText(shop?.shop_name) && shop.shop_name.trim() ? shop.shop_name.trim() : null,
            sellerName: isText(shop?.full_name) && shop.full_name.trim() ? shop.full_name.trim() : null,
            shopCity: isText(shop?.shop_city) ? shop.shop_city : null,
            createdAt: row.created_at ?? null,
        });
    }

    /** Semua path foto (utama + galeri), untuk dihapus dari Storage. */
    get allImagePaths() {
        return [...new Set([this.imagePath, ...this.images.map((image) => image.path)].filter(Boolean))];
    }

    /** Harga format Rupiah, mis. "Rp 45.000". */
    get formattedPrice() {
        return `Rp ${PRICE_FORMAT.format(this.price)}`;
    }

    get categoryLabel() {
        return this.category?.name ?? "Lainnya";
    }

    /** Nama toko penjual (atau nama pemiliknya bila toko belum bernama). */
    get sellerLabel() {
        return this.shopName ?? this.sellerName ?? "Penjual LetCycle";
    }

    /** True bila produk ini milik pengguna tertentu (untuk tombol Edit/Hapus). */
    isOwnedBy(userId) {
        return Boolean(userId) && this.sellerId === userId;
    }
}
