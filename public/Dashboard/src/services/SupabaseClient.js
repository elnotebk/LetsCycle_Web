import { SUPABASE_JS_CDN, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "../config/supabase.js";
import { ServiceError } from "./ServiceError.js";

/**
 * Membuat SATU client Supabase untuk seluruh halaman (singleton).
 * Padanan Laravel: service container yang memberi instance JWTAuth yang sama.
 *
 * supabase-js otomatis:
 * - menyimpan session (access_token JWT + refresh_token) di localStorage,
 * - mengirim header "Authorization: Bearer <access_token>" ke setiap request,
 * - memperbarui token sebelum kedaluwarsa (setara POST /api/v1/auth/refresh).
 */
export class SupabaseClient {
    static #clientPromise = null;

    /** Mengembalikan client yang sama setiap kali dipanggil. */
    static get() {
        SupabaseClient.#clientPromise ??= SupabaseClient.#create();
        return SupabaseClient.#clientPromise;
    }

    static async #create() {
        let createClient;
        try {
            ({ createClient } = await import(SUPABASE_JS_CDN));
        } catch {
            SupabaseClient.#clientPromise = null; // coba lagi pada pemanggilan berikutnya
            throw new ServiceError("Tidak dapat memuat layanan akun. Periksa koneksi internet Anda lalu muat ulang halaman.");
        }

        return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true, // membaca token dari tautan konfirmasi email
            },
        });
    }
}
