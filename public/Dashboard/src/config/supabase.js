/**
 * Konfigurasi Supabase untuk seluruh halaman web LetCycle.
 * Padanan Laravel: nilai di file .env + config/services.php.
 *
 * Publishable key (dulu disebut "anon key") MEMANG boleh ada di browser:
 * ia hanya menandai "aplikasi mana" yang memanggil. Yang menjaga data adalah
 * Row Level Security (RLS) di database, bukan kerahasiaan key ini.
 * JANGAN PERNAH menaruh service_role / secret key di frontend.
 */
export const SUPABASE_URL = "https://plnajhhocslogobtsext.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_7M0ksQFuI7ffWeWimGVTKA_agd_uk1p";

/** Paket @supabase/supabase-js versi ES Module dari CDN (tanpa npm/bundler). Nomor versinya dikunci. */
export const SUPABASE_JS_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";

/** Nama bucket Storage (dipakai pada Fase B). */
export const STORAGE_BUCKETS = Object.freeze({
    productImages: "product-images",
    avatars: "avatars",
});
