import { STORAGE_BUCKETS } from "../../../Dashboard/src/config/supabase.js";
import { ServiceError } from "../../../Dashboard/src/services/ServiceError.js";
import { StorageService } from "../../../Dashboard/src/services/StorageService.js";
import { ProductService } from "./ProductService.js";

const BUCKET = STORAGE_BUCKETS.productImages;

/**
 * Menyimpan produk beserta fotonya dengan urutan yang aman (Week 12):
 *   1. unggah file ke Storage          (padanan $request->file('image')->store(...))
 *   2. simpan PATH-nya ke tabel         (padanan Program::create([... 'image' => $path]))
 *   3. bila langkah 2 gagal, file yang sudah terunggah DIHAPUS lagi (rollback, tidak ada file "yatim").
 */
export class ProductPublishService {
    #products;
    #storage;

    constructor(products = new ProductService(), storage = new StorageService()) {
        this.#products = products;
        this.#storage = storage;
    }

    /** Membuat produk baru; files berurutan, file pertama menjadi foto utama. */
    async create(sellerId, values, files, { onProgress } = {}) {
        onProgress?.("upload");
        const paths = await this.#upload(sellerId, files);

        onProgress?.("save");
        let product = null;
        try {
            product = await this.#products.create({ ...values, image_path: paths[0] ?? null });
            await this.#products.replaceImages(product.id, paths);
            return product;
        } catch (error) {
            if (product) await this.#products.remove(product.id).catch(() => {});
            await this.#storage.remove(BUCKET, paths).catch(() => {});
            throw error;
        }
    }

    /**
     * Mengubah produk. keepPaths = foto lama yang dipertahankan (urutannya dipakai),
     * newFiles = foto baru. Foto lama yang dibuang baru dihapus dari Storage SETELAH database berhasil.
     */
    async update(product, values, { keepPaths = [], newFiles = [] } = {}, { onProgress } = {}) {
        onProgress?.("upload");
        const newPaths = await this.#upload(product.sellerId, newFiles);
        const finalPaths = [...keepPaths, ...newPaths];

        onProgress?.("save");
        let updated;
        try {
            updated = await this.#products.update(product.id, { ...values, image_path: finalPaths[0] ?? null });
            if (!updated) {
                throw new ServiceError("Produk tidak ditemukan atau kamu tidak berhak mengubahnya.", { status: 403 });
            }
            await this.#products.replaceImages(product.id, finalPaths);
        } catch (error) {
            await this.#storage.remove(BUCKET, newPaths).catch(() => {});
            throw error;
        }

        const removed = product.allImagePaths.filter((path) => !finalPaths.includes(path));
        await this.#storage.remove(BUCKET, removed).catch((error) => console.warn("Foto lama tidak terhapus:", error.message));
        return updated;
    }

    /** DELETE produk, lalu hapus semua fotonya dari Storage. */
    async remove(product) {
        const deleted = await this.#products.remove(product.id);
        if (!deleted) {
            // RLS menyaring produk orang lain: DELETE berhasil tapi 0 baris.
            throw new ServiceError("Produk tidak ditemukan atau kamu tidak berhak menghapusnya.", { status: 403 });
        }
        await this.#storage.remove(BUCKET, product.allImagePaths).catch((error) => console.warn("Foto tidak terhapus:", error.message));
    }

    async #upload(sellerId, files) {
        return this.#storage.uploadMany(BUCKET, files.map((file) => ({ path: StorageService.buildPath(sellerId, file), file })));
    }
}
