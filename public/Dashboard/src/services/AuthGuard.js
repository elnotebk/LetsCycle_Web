import { AuthService } from "./AuthService.js";

const LOGIN_URL = new URL("../page/login.html", import.meta.url).href;

/**
 * Pelindung halaman yang hanya boleh dibuka setelah login.
 * Padanan Laravel: Route::middleware('auth:api') — tanpa token, request ditolak 401.
 * Di web statis, "ditolak" berarti diarahkan ke halaman login. Data tetap dijaga
 * RLS di database, jadi guard ini hanya soal tampilan, bukan satu-satunya pengaman.
 */
export class AuthGuard {
    #authService;
    #loginUrl;

    constructor(authService = new AuthService(), loginUrl = LOGIN_URL) {
        this.#authService = authService;
        this.#loginUrl = loginUrl;
    }

    /** Mengembalikan pengguna yang masuk, atau mengarahkan ke login lalu mengembalikan null. */
    async requireUser() {
        const user = await this.#authService.getUser();
        if (!user) {
            this.redirectToLogin("auth");
            return null;
        }

        // Sesi berakhir di tengah jalan (token dicabut, logout di tab lain) -> kembali ke login.
        await this.#authService.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT" && !AuthService.signingOut) this.redirectToLogin("expired");
        });
        return user;
    }

    /** Mengarahkan ke login sambil mengingat halaman asal agar bisa kembali setelah masuk. */
    redirectToLogin(reason) {
        const url = new URL(this.#loginUrl);
        url.searchParams.set("reason", reason);
        url.searchParams.set("redirect", `${window.location.pathname}${window.location.search}`);
        window.location.replace(url.href);
    }

    /**
     * Mengembalikan URL tujuan hanya bila masih di situs yang sama
     * (mencegah open redirect seperti ?redirect=https://situs-jahat.com).
     */
    static safeRedirect(value, fallback) {
        if (!value) return fallback;
        try {
            const url = new URL(value, window.location.origin);
            return url.origin === window.location.origin ? url.href : fallback;
        } catch {
            return fallback;
        }
    }
}
