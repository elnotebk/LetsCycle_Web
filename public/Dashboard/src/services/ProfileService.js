import { STORAGE_BUCKETS } from "../config/supabase.js";
import { ServiceError, translateDatabaseError } from "./ServiceError.js";
import { StorageService } from "./StorageService.js";
import { SupabaseClient } from "./SupabaseClient.js";

/** Kolom publik profil (nomor HP sengaja tidak ada: hanya pemilik yang boleh melihatnya). */
export const PROFILE_COLUMNS =
    "id, full_name, username, avatar_path, status, shop_name, shop_description, shop_city, shop_active, created_at";
const EDITABLE = ["full_name", "username", "phone"];

/**
 * Akses tabel public.profiles.
 * Padanan Laravel: Model Profile + Eloquent query. Aturan "hanya pemilik yang
 * boleh mengubah" dijaga RLS di database (setara Policy/Gate di Laravel).
 */
export class ProfileService {
    #clientProvider;
    #storage;

    constructor(clientProvider = () => SupabaseClient.get(), storage = new StorageService(clientProvider)) {
        this.#clientProvider = clientProvider;
        this.#storage = storage;
    }

    /** Profil publik berdasarkan id pengguna, atau null bila belum ada. */
    async getProfile(userId) {
        const client = await this.#clientProvider();
        const { data, error } = await client.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
        if (error) throw translateDatabaseError(error);
        return data;
    }

    /** Profil lengkap milik sendiri, termasuk nomor HP (RPC get_my_profile). */
    async getMyProfile() {
        const client = await this.#clientProvider();
        const { data, error } = await client.rpc("get_my_profile");
        if (error) throw translateDatabaseError(error);
        return Array.isArray(data) ? data[0] ?? null : data;
    }

    /** Mengubah data akun (nama lengkap, username, nomor HP) milik sendiri. */
    async updateProfile(userId, changes) {
        const values = Object.fromEntries(Object.entries(changes).filter(([key]) => EDITABLE.includes(key)));
        return this.#update(userId, values);
    }

    /** Dipertahankan untuk halaman lama: mengubah nama lengkap saja. */
    async updateFullName(userId, fullName) {
        return this.#update(userId, { full_name: fullName });
    }

    /**
     * Mengganti avatar: unggah file baru -> simpan path di profiles.avatar_path -> hapus file lama.
     * Bila penyimpanan ke tabel gagal, file baru dihapus lagi agar tidak jadi file "yatim".
     */
    async changeAvatar(user, file) {
        const path = await this.#storage.upload(STORAGE_BUCKETS.avatars, StorageService.buildAvatarPath(user.id, file), file);
        let profile;
        try {
            profile = await this.#update(user.id, { avatar_path: path });
        } catch (error) {
            await this.#storage.remove(STORAGE_BUCKETS.avatars, [path]).catch(() => {});
            throw error;
        }
        if (user.avatarPath && user.avatarPath !== path) {
            await this.#storage.remove(STORAGE_BUCKETS.avatars, [user.avatarPath]).catch((error) => {
                console.warn("Avatar lama tidak terhapus:", error.message);
            });
        }
        return profile;
    }

    async #update(userId, values) {
        const client = await this.#clientProvider();
        const { data, error } = await client
            .from("profiles")
            .update(values)
            .eq("id", userId)
            .select(PROFILE_COLUMNS)
            .maybeSingle();
        if (error) {
            if (error.code === "23505") {
                throw new ServiceError("Username sudah dipakai pengguna lain.", { status: 409, code: error.code, cause: error });
            }
            throw translateDatabaseError(error);
        }
        // RLS tidak melempar galat untuk UPDATE yang ditolak; barisnya saja yang tidak tersentuh.
        if (!data) {
            throw new ServiceError("Profil tidak ditemukan atau Anda tidak berhak mengubahnya.", { status: 403 });
        }
        return data;
    }
}
