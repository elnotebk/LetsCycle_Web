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

    /** Signed URL untuk bucket privat: { path: url }; berlaku selama `seconds`. */
    async signedUrls(bucket, paths, seconds) {
        const list = [...new Set(paths.filter(Boolean))];
        if (list.length === 0) return {};
        const client = await this.#clientProvider();
        const { data, error } = await client.storage.from(bucket).createSignedUrls(list, seconds);
        if (error) throw StorageService.#translate(error);
        return Object.fromEntries(data.filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl]));
    }

    /**
     * Mengunggah file dan mengembalikan path yang tersimpan (data.path).
     * Padanan $request->file('image')->store('programs', 'public').
     */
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

    /** Mengunggah beberapa file berurutan; bila satu gagal, yang sudah terunggah dihapus lagi. */
    async uploadMany(bucket, entries) {
        const uploaded = [];
        try {
            for (const { path, file } of entries) uploaded.push(await this.upload(bucket, path, file));
            return uploaded;
        } catch (error) {
            await this.remove(bucket, uploaded).catch(() => {});
            throw error;
        }
    }

    /** Menghapus file; dipakai saat penyimpanan ke tabel gagal atau gambar diganti/dihapus. */
    async remove(bucket, paths) {
        const list = [...new Set(paths.filter(Boolean))];
        if (list.length === 0) return;
        const client = await this.#clientProvider();
        const { error } = await client.storage.from(bucket).remove(list);
        if (error) throw StorageService.#translate(error);
    }

    /**
     * Path foto produk: "<user_id>/<uuid>.<ext>". Folder pertama = id pengguna,
     * syarat policy storage (storage.foldername(name))[1] = auth.uid().
     * Ekstensi diambil dari tipe MIME, bukan dari nama file kiriman pengguna.
     */
    static buildPath(userId, file) {
        return `${userId}/${StorageService.#uuid()}.${StorageService.extensionOf(file)}`;
    }

    /** Path avatar: "<user_id>/avatar-<timestamp>.<ext>". */
    static buildAvatarPath(userId, file) {
        return `${userId}/avatar-${Date.now()}.${StorageService.extensionOf(file)}`;
    }

    /** Path foto bukti setoran (bucket privat deposit-photos), sama dengan aplikasi mobile. */
    static buildDepositPath(userId, file) {
        return `${userId}/deposit-${StorageService.#uuid()}.${StorageService.extensionOf(file)}`;
    }

    /** Path gambar berita (bucket news-images, hanya admin): "<uuid>.<ext>". */
    static buildNewsPath(file) {
        return `${StorageService.#uuid()}.${StorageService.extensionOf(file)}`;
    }

    static extensionOf(file) {
        return { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file?.type] ?? "bin";
    }

    static #uuid() {
        return globalThis.crypto?.randomUUID?.() ??
            `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
    }

    static #translate(error) {
        const status = Number(error?.statusCode ?? error?.status ?? 0);
        const message = String(error?.message ?? "");
        if (status === 413 || /exceed|too large/i.test(message)) {
            return new ServiceError("Ukuran gambar melebihi 2 MB.", { status: 413, cause: error });
        }
        if (status === 415 || /mime/i.test(message)) {
            return new ServiceError("File harus berupa gambar JPG, PNG, atau WEBP.", { status: 415, cause: error });
        }
        if (status === 401 || status === 403 || /row-level security|unauthorized/i.test(message)) {
            return new ServiceError("Kamu tidak punya akses untuk mengelola file ini.", { status: 403, cause: error });
        }
        if (/failed to fetch|network/i.test(message)) {
            return new ServiceError("Tidak dapat terhubung ke Storage. Periksa koneksi internet.", { status: 0, cause: error });
        }
        return new ServiceError("File tidak dapat diproses oleh Storage. Coba lagi.", { status, cause: error });
    }
}
