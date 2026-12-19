const FALLBACK_NAME = "Pengguna LetCycle";
const ROLES = ["admin", "user"];

/** Pengguna yang sedang masuk: gabungan akun Supabase Auth dan baris tabel profiles. */
export class User {
    constructor({
        id, nama, email, role = "user", username = null, avatarPath = null, status = "active",
        shopName = null, shopCity = null, shopDescription = "", shopActive = false, createdAt = null,
    }) {
        Object.assign(this, {
            id, nama, email, role, username, avatarPath, status,
            shopName, shopCity, shopDescription, shopActive, createdAt,
        });
        Object.freeze(this);
    }

    /**
     * Membangun User dari data Supabase.
     * Role dibaca dari app_metadata (diisi server, tidak bisa diubah pengguna),
     * BUKAN dari user_metadata. Padanan Laravel: auth()->user()->role.
     */
    static fromSupabase(authUser, profile = null) {
        if (!authUser || typeof authUser.id !== "string" || typeof authUser.email !== "string") {
            throw new Error("Data pengguna dari server tidak valid.");
        }
        const text = (value) => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);
        const role = authUser.app_metadata?.role;

        return new User({
            id: authUser.id,
            nama: text(profile?.full_name) ?? text(authUser.user_metadata?.full_name) ?? FALLBACK_NAME,
            email: authUser.email,
            role: ROLES.includes(role) ? role : "user",
            username: text(profile?.username),
            avatarPath: text(profile?.avatar_path),
            status: profile?.status === "suspended" ? "suspended" : "active",
            shopName: text(profile?.shop_name),
            shopCity: text(profile?.shop_city),
            shopDescription: text(profile?.shop_description) ?? "",
            shopActive: profile?.shop_active === true,
            createdAt: profile?.created_at ?? authUser.created_at ?? null,
        });
    }

    get isAdmin() {
        return this.role === "admin";
    }

    get isSuspended() {
        return this.status === "suspended";
    }

    /** Nama yang tampil di navbar: username bila ada, selain itu nama lengkap. */
    get displayName() {
        return this.username ?? this.nama;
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
