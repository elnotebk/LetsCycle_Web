import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "../config/supabase.js";
import { ServiceError } from "../services/ServiceError.js";
import { SupabaseClient } from "../services/SupabaseClient.js";

/** Base URL REST API Supabase (PostgREST). Padanan Laravel: http://localhost:8000/api */
export const REST_BASE_URL = `${SUPABASE_URL}/rest/v1`;

/** Galat dari API, membawa status HTTP dan kode PostgREST untuk ditampilkan/diuji. */
export class ApiError extends ServiceError {
    constructor(message, { status, code = "", details = null, cause } = {}) {
        super(message, { status, code, cause });
        this.name = "ApiError";
        this.details = details;
    }
}

/** Respons mentah yang sudah dibaca: dipakai halaman demo untuk menampilkan status & header. */
export class ApiResponse {
    constructor({ method, url, status, headers, data, requestHeaders }) {
        Object.assign(this, { method, url, status, headers, data, requestHeaders });
        Object.freeze(this);
    }
}

/** Mengambil access_token (JWT) dari session Supabase Auth, atau null bila belum login. */
async function sessionAccessToken() {
    try {
        const client = await SupabaseClient.get();
        const { data } = await client.auth.getSession();
        return data.session?.access_token ?? null;
    } catch {
        return null; // layanan auth gagal dimuat: lanjut sebagai tamu
    }
}

/**
 * Pembungkus fetch() untuk REST API Supabase.
 *
 * Padanan materi Week 13 (Laravel API + fetch di frontend):
 * - baseUrl                         -> http://localhost:8000/api
 * - header "apikey"                 -> identitas aplikasi (wajib di Supabase, tidak ada di Laravel)
 * - header "Authorization: Bearer"  -> token JWT hasil login (sama seperti JWT Laravel Week 11)
 * - CORS                            -> diatur server Supabase (di Laravel: config/cors.php)
 *
 * Catatan: PostgREST mengembalikan array JSON langsung, bukan { data: [...] } seperti Laravel.
 */
export class ApiClient {
    #baseUrl;
    #apiKey;
    #getAccessToken;
    #fetch;
    #logger;

    constructor({
        baseUrl = REST_BASE_URL,
        apiKey = SUPABASE_PUBLISHABLE_KEY,
        getAccessToken = sessionAccessToken,
        fetchFn = (...args) => globalThis.fetch(...args),
        logger = console,
    } = {}) {
        this.#baseUrl = baseUrl.replace(/\/$/, "");
        this.#apiKey = apiKey;
        this.#getAccessToken = getAccessToken;
        this.#fetch = fetchFn;
        this.#logger = logger;
    }

    get baseUrl() {
        return this.#baseUrl;
    }

    /** GET: mengembalikan JSON yang sudah di-parse (array untuk daftar). */
    async get(path, options = {}) {
        return (await this.request("GET", path, options)).data;
    }

    /** POST: dengan "Prefer: return=representation" server mengembalikan baris yang dibuat (201). */
    async post(path, body, options = {}) {
        return (await this.request("POST", path, { ...options, body })).data;
    }

    /** PATCH: padanan PUT /api/programs/{id}; filter id diberikan lewat query (id=eq.5). */
    async patch(path, body, options = {}) {
        return (await this.request("PATCH", path, { ...options, body })).data;
    }

    /** DELETE: padanan DELETE /api/programs/{id}. */
    async delete(path, options = {}) {
        return (await this.request("DELETE", path, options)).data;
    }

    /**
     * Mengirim request dan mengembalikan ApiResponse; status bukan 2xx dilempar sebagai ApiError.
     * @param {object} options
     * @param {Record<string,string>} [options.query]   parameter PostgREST, mis. { category: "eq.rumah" }
     * @param {unknown} [options.body]                  dikirim sebagai JSON
     * @param {Record<string,string>} [options.headers] header tambahan, mis. { Prefer: "return=representation" }
     * @param {string|null} [options.token]             paksa token tertentu (demo token palsu); null = tanpa token
     */
    async request(method, path, { query, body, headers = {}, token } = {}) {
        const url = this.#url(path, query);
        const accessToken = token === undefined ? await this.#getAccessToken() : token;

        const requestHeaders = {
            Accept: "application/json",
            apikey: this.#apiKey,
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
            // Setara middleware auth:api: tanpa header ini Supabase memperlakukan kita sebagai tamu (role anon).
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            ...headers,
        };

        const started = performance.now();
        let response;
        try {
            response = await this.#fetch(url, {
                method,
                headers: requestHeaders,
                body: body === undefined ? undefined : JSON.stringify(body),
            });
        } catch (error) {
            this.#log(method, url, "GAGAL", started);
            // fetch() tidak membedakan jaringan putus dan CORS ditolak: keduanya TypeError dari browser.
            const failure = new ApiError("Tidak dapat terhubung ke API. Periksa koneksi internet, atau request ditolak CORS oleh browser.", {
                status: 0,
                cause: error,
            });
            failure.request = { method, url, headers: ApiClient.#maskToken(requestHeaders) };
            throw failure;
        }
        this.#log(method, url, response.status, started);

        const data = await this.#readJson(response);
        if (!response.ok) {
            const error = ApiClient.toError(response.status, data);
            error.request = { method, url, headers: ApiClient.#maskToken(requestHeaders) };
            throw error;
        }

        return new ApiResponse({
            method,
            url,
            status: response.status,
            headers: response.headers,
            data,
            requestHeaders: ApiClient.#maskToken(requestHeaders),
        });
    }

    /** Mengubah status HTTP + isi galat PostgREST menjadi pesan Bahasa Indonesia. */
    static toError(status, body) {
        const code = typeof body?.code === "string" ? body.code : "";
        const details = body ?? null;
        const make = (message) => new ApiError(message, { status, code, details });

        // Pesan dari fungsi/trigger LetCycle (raise exception ... errcode 'P0001') sudah berbahasa Indonesia.
        if (code === "P0001" && typeof body?.message === "string" && body.message) {
            return make(body.message);
        }
        if (code === "PGRST301" || code === "PGRST303") {
            return make("Token tidak valid atau sudah kedaluwarsa. Silakan masuk lagi."); // padanan "Token is invalid."
        }
        if (code === "PGRST201" || status === 300) {
            // Kesalahan penulisan query (bukan kesalahan pengguna): relasi embed ambigu.
            return make("Query API ambigu: sebutkan nama relasinya, mis. profiles!products_seller_id_fkey(...).");
        }
        if (code === "PGRST205" || code === "42P01") {
            return make("Tabel belum dibuat di Supabase. Jalankan supabase/setup.sql di SQL Editor.");
        }
        if (code === "23514" || code === "22001" || code === "22P02" || code === "23502") {
            return make("Data tidak memenuhi aturan (cek nama, kategori, harga, atau gambar).");
        }

        switch (status) {
            case 400: return make("Permintaan tidak valid. Periksa data yang dikirim.");
            case 401: return make("Anda belum masuk atau sesi sudah berakhir. Silakan masuk terlebih dahulu."); // padanan 401 Unauthenticated
            case 403: return make("Kamu tidak punya akses ke data ini (ditolak Row Level Security).");
            case 404: return make("Data atau alamat API tidak ditemukan.");
            case 409: return make("Data bentrok dengan data lain (duplikat atau masih dipakai).");
            case 413: return make("Data yang dikirim terlalu besar.");
            case 422: return make("Data tidak valid.");
            case 429: return make("Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.");
            default:
                return status >= 500
                    ? make("Terjadi kesalahan di server API. Coba lagi beberapa saat lagi.")
                    : make(`Permintaan gagal (status ${status}).`);
        }
    }

    #url(path, query) {
        const url = new URL(`${this.#baseUrl}/${String(path).replace(/^\//, "")}`);
        for (const [key, value] of Object.entries(query ?? {})) {
            if (value !== undefined && value !== null && value !== "") url.searchParams.append(key, String(value));
        }
        return url.href;
    }

    async #readJson(response) {
        const text = await response.text();
        if (text === "") return null; // 204 No Content (mis. DELETE tanpa return=representation)
        try {
            return JSON.parse(text);
        } catch {
            throw new ApiError("Server API mengirim respons yang bukan JSON.", { status: response.status });
        }
    }

    /** Log ringkas untuk demo; token TIDAK pernah ditulis ke console. */
    #log(method, url, status, started) {
        const { pathname, search } = new URL(url);
        const ms = Math.round(performance.now() - started);
        this.#logger.info?.(`[API] ${method} ${decodeURIComponent(pathname + search)} -> ${status} (${ms} ms)`);
    }

    static #maskToken(headers) {
        const masked = { ...headers };
        if (masked.Authorization) masked.Authorization = `Bearer ${masked.Authorization.slice(7, 27)}…(disamarkan)`;
        return masked;
    }
}
