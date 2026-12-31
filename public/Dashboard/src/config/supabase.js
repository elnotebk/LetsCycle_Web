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

/** Paket @supabase/supabase-js 2.121.0 (ES Module) yang disimpan lokal, tanpa CDN. Lisensi ada di folder yang sama. */
export const SUPABASE_JS_CDN = new URL("../../../assets/vendor/supabase/supabase-js.js", import.meta.url).href;

/** Nama bucket Storage (dipakai pada Fase B). */
export const STORAGE_BUCKETS = Object.freeze({
    productImages: "product-images",
    avatars: "avatars",
});
