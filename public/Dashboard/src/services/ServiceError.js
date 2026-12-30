/**
 * Galat yang pesannya aman ditampilkan ke pengguna (Bahasa Indonesia).
 * `status` mengikuti kode HTTP agar mudah dibandingkan dengan materi Laravel
 * (401 belum login, 403 dilarang, 409 duplikat, 422 validasi, 429 terlalu sering).
 */
export class ServiceError extends Error {
    constructor(message, { status = 0, code = "", cause } = {}) {
        super(message, { cause });
        this.name = "ServiceError";
        this.status = status;
        this.code = code;
    }

    /** Galat 401: belum login atau sesi sudah berakhir. */
    get isUnauthenticated() {
        return this.status === 401;
    }
}

/** Pesan untuk kode galat Supabase Auth (error.code dari supabase-js v2). */
const AUTH_MESSAGES = {
    invalid_credentials: [401, "Email atau password salah."],
    email_not_confirmed: [401, "Email belum dikonfirmasi. Masukkan kode yang dikirim ke email Anda."],
    // Supabase memakai otp_expired untuk kode yang salah maupun yang sudah kedaluwarsa.
    otp_expired: [422, "Kode salah atau sudah kedaluwarsa. Periksa lagi, atau kirim ulang kode."],
    otp_disabled: [403, "Konfirmasi dengan kode sedang dinonaktifkan. Gunakan tautan di email Anda."],
    user_already_exists: [409, "Email sudah terdaftar. Silakan masuk."],
    email_exists: [409, "Email sudah terdaftar. Silakan masuk."],
    weak_password: [422, "Password terlalu lemah. Gunakan minimal 8 karakter yang sulit ditebak."],
    email_address_invalid: [422, "Alamat email tidak dapat digunakan."],
    validation_failed: [422, "Data yang dikirim tidak valid."],
    signup_disabled: [403, "Pendaftaran akun baru sedang ditutup."],
    over_request_rate_limit: [429, "Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi."],
    over_email_send_rate_limit: [429, "Terlalu banyak email terkirim. Tunggu beberapa menit lalu coba lagi."],
    session_not_found: [401, "Sesi Anda sudah berakhir. Silakan masuk lagi."],
    refresh_token_not_found: [401, "Sesi Anda sudah berakhir. Silakan masuk lagi."],
    bad_jwt: [401, "Sesi Anda tidak valid. Silakan masuk lagi."],
};

/** Mengubah galat Supabase Auth menjadi ServiceError berbahasa Indonesia. */
export function translateAuthError(error) {
    if (error instanceof ServiceError) return error;
    if (isNetworkError(error)) return networkError(error);

    const [status, message] = AUTH_MESSAGES[error?.code] ?? [];
    if (message) return new ServiceError(message, { status, code: error.code, cause: error });
    if (error?.status === 429) {
        return new ServiceError(AUTH_MESSAGES.over_request_rate_limit[1], { status: 429, cause: error });
    }
    return new ServiceError("Permintaan akun tidak dapat diproses. Coba lagi beberapa saat lagi.", {
        status: error?.status ?? 0,
        code: error?.code ?? "",
        cause: error,
    });
}

/** Mengubah galat database (PostgREST) menjadi ServiceError berbahasa Indonesia. */
export function translateDatabaseError(error) {
    if (error instanceof ServiceError) return error;
    if (isNetworkError(error)) return networkError(error);

    switch (error?.code) {
        case "42501": // ditolak Row Level Security (setara 403 dari middleware/policy Laravel)
            return new ServiceError("Anda tidak memiliki izin untuk melakukan aksi ini.", { status: 403, code: error.code, cause: error });
        case "23505":
            return new ServiceError("Data yang sama sudah ada.", { status: 409, code: error.code, cause: error });
        case "23514":
        case "22001":
            return new ServiceError("Data tidak memenuhi aturan yang berlaku.", { status: 422, code: error.code, cause: error });
        case "PGRST205":
        case "42P01":
            return new ServiceError("Tabel database belum dibuat. Jalankan supabase/setup.sql di SQL Editor Supabase.", {
                status: 500,
                code: error.code,
                cause: error,
            });
        case "PGRST301":
        case "PGRST303":
            return new ServiceError("Sesi Anda sudah berakhir. Silakan masuk lagi.", { status: 401, code: error.code, cause: error });
        default:
            return new ServiceError("Data tidak dapat diproses. Coba lagi beberapa saat lagi.", {
                status: 500,
                code: error?.code ?? "",
                cause: error,
            });
    }
}

function isNetworkError(error) {
    return error?.name === "AuthRetryableFetchError" ||
        /failed to fetch|networkerror|load failed/i.test(String(error?.message ?? ""));
}

function networkError(error) {
    return new ServiceError("Tidak dapat terhubung ke server. Periksa koneksi internet Anda.", { status: 0, cause: error });
}
