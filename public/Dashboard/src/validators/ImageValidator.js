/** Aturan sama dengan bucket Supabase (file_size_limit & allowed_mime_types). */
export const IMAGE_RULES = Object.freeze({
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 2 * 1024 * 1024,
    maxFiles: 5,
});

const SIZE_FORMAT = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

/**
 * Validasi file gambar di browser SEBELUM diunggah.
 * Padanan Laravel: 'image' => 'required|image|mimes:jpeg,png,webp|max:2048'.
 * Bucket Supabase tetap memeriksa ulang di server.
 */
export class ImageValidator {
    /** Pesan galat untuk satu file, atau null bila lolos. */
    static validate(file) {
        if (!file) return "Foto wajib diunggah.";                                        // required
        if (!IMAGE_RULES.types.includes(file.type)) return "File harus gambar JPG, PNG, atau WEBP."; // image|mimes
        if (file.size > IMAGE_RULES.maxBytes) {
            return `${ImageValidator.formatSize(file.size)}, melebihi 2 MB.`;             // max:2048
        }
        return null;
    }

    /** Ukuran yang mudah dibaca, mis. "1,4 MB" atau "820 KB". */
    static formatSize(bytes) {
        if (bytes >= 1024 * 1024) return `${SIZE_FORMAT.format(bytes / (1024 * 1024))} MB`;
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
}
