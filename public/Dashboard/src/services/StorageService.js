import { ServiceError } from "./ServiceError.js";
import { SupabaseClient } from "./SupabaseClient.js";

/**
 * Akses Supabase Storage (file fisik). Database hanya menyimpan PATH-nya.
 * Padanan Laravel: Storage::disk('public') + asset('storage/' . $path).
 */
export class StorageService {
    #clientProvider;

    constructor(clientProvider = () => SupabaseClient.get()) {
        this.#clientProvider = clientProvider;
    }

    /**
     * URL publik sebuah file, atau null bila path kosong.
     * Padanan asset('storage/' . $program->image).
     */
    async getPublicUrl(bucket, path) {
        if (!path) return null;
        const client = await this.#clientProvider();
        return client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    }

    /** Mengunggah file dan mengembalikan path yang tersimpan (data.path). */
    async upload(bucket, path, file) {
        const client = await this.#clientProvider();
        const { data, error } = await client.storage.from(bucket).upload(path, file, {
            cacheControl: "3600",
            contentType: file.type,
            upsert: false,
        });
        if (error) throw StorageService.#translate(error);
        return data.path;
    }

    /** Menghapus file; dipakai saat penyimpanan ke tabel gagal atau gambar diganti/dihapus. */
    async remove(bucket, paths) {
        const list = paths.filter(Boolean);
        if (list.length === 0) return;
        const client = await this.#clientProvider();
        const { error } = await client.storage.from(bucket).remove(list);
        if (error) throw StorageService.#translate(error);
    }

    /** Path unik per pengguna: "<user_id>/<waktu>-<nama-file-bersih>.jpg". */
    static buildPath(userId, fileName) {
        const dot = fileName.lastIndexOf(".");
        const extension = dot > 0 ? fileName.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "";
        const base = (dot > 0 ? fileName.slice(0, dot) : fileName)
            .normalize("NFKD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 60) || "gambar";
        return `${userId}/${Date.now()}-${base}${extension ? `.${extension}` : ""}`;
    }

    static #translate(error) {
        const status = Number(error?.statusCode ?? error?.status ?? 0);
        if (status === 413 || /exceed|too large/i.test(error?.message ?? "")) {
            return new ServiceError("Ukuran gambar melebihi 2 MB.", { status: 413, cause: error });
        }
        if (status === 415 || /mime/i.test(error?.message ?? "")) {
            return new ServiceError("File harus berupa gambar JPG, PNG, atau WEBP.", { status: 415, cause: error });
        }
        if (status === 401 || status === 403 || /row-level security|unauthorized/i.test(error?.message ?? "")) {
            return new ServiceError("Anda tidak memiliki izin untuk mengelola file ini.", { status: 403, cause: error });
        }
        return new ServiceError("File tidak dapat diproses oleh Storage. Coba lagi.", { status, cause: error });
    }
}
