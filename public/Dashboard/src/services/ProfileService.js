import { ServiceError, translateDatabaseError } from "./ServiceError.js";
import { SupabaseClient } from "./SupabaseClient.js";

const PROFILE_COLUMNS = "id, full_name, avatar_path, created_at";

/**
 * Akses tabel public.profiles.
 * Padanan Laravel: Model Profile + Eloquent query. Aturan "hanya pemilik yang
 * boleh mengubah" dijaga RLS di database (setara Policy/Gate di Laravel).
 */
export class ProfileService {
    #clientProvider;

    constructor(clientProvider = () => SupabaseClient.get()) {
        this.#clientProvider = clientProvider;
    }

    /** Mengambil profil berdasarkan id pengguna, atau null bila belum ada. */
    async getProfile(userId) {
        const client = await this.#clientProvider();
        const { data, error } = await client.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
        if (error) throw translateDatabaseError(error);
        return data;
    }

    /** Mengubah nama lengkap milik pengguna yang sedang masuk. */
    async updateFullName(userId, fullName) {
        const client = await this.#clientProvider();
        const { data, error } = await client
            .from("profiles")
            .update({ full_name: fullName })
            .eq("id", userId)
            .select(PROFILE_COLUMNS)
            .maybeSingle();
        if (error) throw translateDatabaseError(error);
        // RLS tidak melempar galat untuk UPDATE yang ditolak; barisnya saja yang tidak tersentuh.
        if (!data) {
            throw new ServiceError("Profil tidak ditemukan atau Anda tidak berhak mengubahnya.", { status: 403 });
        }
        return data;
    }
}
