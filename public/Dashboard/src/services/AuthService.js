import { User } from "../models/User.js";
import { ProfileService } from "./ProfileService.js";
import { ServiceError, translateAuthError } from "./ServiceError.js";
import { SupabaseClient } from "./SupabaseClient.js";

/** Tujuan tautan konfirmasi email (wajib didaftarkan di Supabase > Auth > URL Configuration). */
const EMAIL_CONFIRMED_URL = new URL("../page/login.html?confirmed=1", import.meta.url).href;

/**
 * Semua alur akun lewat Supabase Auth.
 *
 * Pemetaan dari materi Week 11 (JWT di Laravel):
 * | Laravel (tymon/php-open-source-saver jwt-auth) | Supabase                                  |
 * | POST /api/v1/auth/register                     | auth.signUp()                             |
 * | POST /api/v1/auth/login  -> access_token (JWT) | auth.signInWithPassword() -> session      |
 * | GET  /api/v1/auth/me                           | auth.getUser() (JWT diverifikasi server)  |
 * | POST /api/v1/auth/logout (blacklist token)     | auth.signOut() (refresh token dicabut)    |
 * | POST /api/v1/auth/refresh                      | otomatis oleh supabase-js                 |
 */
export class AuthService {
    /** True saat pengguna sendiri menekan "Keluar" (agar guard tidak menampilkan "sesi berakhir"). */
    static signingOut = false;

    #clientProvider;
    #profileService;

    constructor({ clientProvider = () => SupabaseClient.get(), profileService = new ProfileService(clientProvider) } = {}) {
        this.#clientProvider = clientProvider;
        this.#profileService = profileService;
    }

    /**
     * Mendaftarkan akun; nama lengkap disimpan sebagai metadata lalu trigger
     * database menyalinnya ke tabel profiles.
     * @returns {{ user: User, needsEmailConfirmation: boolean }}
     */
    async register({ nama, email, password }) {
        const client = await this.#client();
        const { data, error } = await client.auth.signUp({
            email,
            password,
            options: { data: { full_name: nama }, emailRedirectTo: EMAIL_CONFIRMED_URL },
        });
        if (error) throw translateAuthError(error);

        // Saat konfirmasi email aktif, email yang sudah terdaftar dibalas user palsu tanpa identities.
        if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
            throw new ServiceError("Email sudah terdaftar. Silakan masuk.", { status: 409, code: "user_already_exists" });
        }
        return { user: User.fromSupabase(data.user), needsEmailConfirmation: data.session === null };
    }

    /**
     * Konfirmasi pendaftaran dengan kode di email. type "email" sama dengan aplikasi mobile.
     * Berhasil -> supabase-js langsung menyimpan session.
     */
    async verifySignupCode(email, code) {
        const client = await this.#client();
        const { data, error } = await client.auth.verifyOtp({ email, token: code, type: "email" });
        if (error) throw translateAuthError(error);
        if (!data.user) throw new ServiceError("Kode belum bisa diperiksa. Coba lagi.", { status: 500 });
        return this.#withProfile(data.user);
    }

    /** Mengirim ulang email konfirmasi (kode dan tautan cadangan). */
    async resendSignupCode(email) {
        const client = await this.#client();
        const { error } = await client.auth.resend({ type: "signup", email, options: { emailRedirectTo: EMAIL_CONFIRMED_URL } });
        if (error) throw translateAuthError(error);
    }

    /** Masuk dengan email dan password; supabase-js menyimpan JWT-nya otomatis. */
    async login({ email, password }) {
        const client = await this.#client();
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw translateAuthError(error);
        return this.#withProfile(data.user);
    }

    /** Keluar dari perangkat ini: refresh token dicabut dan session lokal dihapus. */
    async logout() {
        const client = await this.#client();
        const { error } = await client.auth.signOut({ scope: "local" });
        // Session yang memang sudah tidak berlaku tetap dianggap berhasil keluar.
        if (error && error.status !== 401 && error.status !== 403) throw translateAuthError(error);
    }

    /** Session tersimpan di browser (berisi access_token JWT), tanpa request ke server. */
    async getSession() {
        const client = await this.#client();
        const { data, error } = await client.auth.getSession();
        if (error) throw translateAuthError(error);
        return data.session;
    }

    /**
     * Pengguna yang sedang masuk, atau null.
     * Padanan GET /api/v1/auth/me: token diverifikasi oleh server Supabase,
     * bukan sekadar dibaca dari localStorage.
     */
    async getUser() {
        if (!(await this.getSession())) return null;

        const client = await this.#client();
        const { data, error } = await client.auth.getUser();
        if (error) {
            // Token ditolak server (setara 401 dari middleware auth:api): bersihkan session lokal.
            if (error.status === 401 || error.status === 403) {
                await client.auth.signOut({ scope: "local" }).catch(() => {});
                return null;
            }
            throw translateAuthError(error);
        }
        return this.#withProfile(data.user);
    }

    /** Alias lama yang dipakai Marketplace. */
    getCurrentUser() {
        return this.getUser();
    }

    /**
     * Mendengarkan perubahan status login (SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, ...),
     * termasuk dari tab lain. Mengembalikan fungsi untuk berhenti mendengarkan.
     */
    async onAuthStateChange(callback) {
        const client = await this.#client();
        const { data } = client.auth.onAuthStateChange((event, session) => {
            // Callback dijalankan di luar lock auth supaya boleh memanggil method lain di sini.
            window.setTimeout(() => callback(event, session), 0);
        });
        return () => data.subscription.unsubscribe();
    }

    async #withProfile(authUser) {
        let profile = null;
        try {
            profile = await this.#profileService.getProfile(authUser.id);
        } catch (error) {
            // Navbar tetap jalan memakai metadata walau tabel profiles belum dibuat.
            console.warn("Profil LetCycle belum bisa dimuat:", error.message);
        }
        return User.fromSupabase(authUser, profile);
    }

    async #client() {
        return this.#clientProvider();
    }
}
