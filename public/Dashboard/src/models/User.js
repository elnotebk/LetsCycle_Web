const FALLBACK_NAME = "Pengguna LetCycle";

/** Pengguna yang sedang masuk: gabungan akun Supabase Auth dan baris tabel profiles. */
export class User {
    constructor({ id, nama, email, avatarPath = null, createdAt = null }) {
        this.id = id;
        this.nama = nama;
        this.email = email;
        this.avatarPath = avatarPath;
        this.createdAt = createdAt;
        Object.freeze(this);
    }

    /**
     * Membangun User dari data Supabase.
     * Padanan Laravel: auth()->user() yang di-load dari tabel users.
     */
    static fromSupabase(authUser, profile = null) {
        if (!authUser || typeof authUser.id !== "string" || typeof authUser.email !== "string") {
            throw new Error("Data pengguna dari server tidak valid.");
        }
        const nama = [profile?.full_name, authUser.user_metadata?.full_name]
            .find((value) => typeof value === "string" && value.trim() !== "");

        return new User({
            id: authUser.id,
            nama: nama?.trim() ?? FALLBACK_NAME,
            email: authUser.email,
            avatarPath: typeof profile?.avatar_path === "string" ? profile.avatar_path : null,
            createdAt: profile?.created_at ?? authUser.created_at ?? null,
        });
    }

    /** Mengembalikan maksimal dua huruf inisial, atau "LC" bila nama kosong. */
    get initials() {
        const initials = this.nama
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part.charAt(0))
            .join("")
            .toUpperCase();
        return initials || "LC";
    }
}
