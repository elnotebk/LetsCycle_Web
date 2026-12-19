import { Flash } from "../../../shared/components/Flash.js";
import { AuthService } from "./AuthService.js";

const LOGIN_URL = new URL("../page/login.html", import.meta.url).href;
const DASHBOARD_URL = new URL("../../index.html", import.meta.url).href;
const OPEN_SHOP_URL = new URL("../../../Seller/buka-toko.html", import.meta.url).href;
export const ADMIN_HOME_URL = new URL("../../../AdminPanel/index.html", import.meta.url).href;

/**
 * Pelindung halaman.
 * Padanan Laravel:
 * - requireAuth()        -> Route::middleware('auth:api')        (tanpa login -> halaman login)
 * - requireRole('admin') -> middleware role:admin / Gate          (bukan admin -> beranda)
 * - requireActiveShop()  -> middleware khusus penjual             (belum buka toko -> Buka Toko)
 * Ini hanya untuk TAMPILAN. Keamanan data tetap dijaga RLS di database.
 */
export class AuthGuard {
    #authService;
    #loginUrl;
    #watching = false;

    constructor(authService = new AuthService(), loginUrl = LOGIN_URL) {
        this.#authService = authService;
        this.#loginUrl = loginUrl;
    }

    /** Pengguna yang masuk, atau mengarahkan ke login lalu mengembalikan null. */
    async requireAuth() {
        const user = await this.#authService.getUser();
        if (!user) {
            this.redirectToLogin("auth");
            return null;
        }
        await this.#watchSession();
        return user;
    }

    /** Nama lama (Fase A). */
    requireUser() {
        return this.requireAuth();
    }

    /** Hanya role tertentu; selain itu kembali ke beranda dengan pesan "Tidak punya akses". */
    async requireRole(role) {
        const user = await this.requireAuth();
        if (!user) return null;
        if (user.role !== role) {
            Flash.set("Tidak punya akses ke halaman tersebut.", "error");
            window.location.replace(DASHBOARD_URL);
            return null;
        }
        return user;
    }

    /** Halaman penjual: akun aktif dan toko sudah dibuka. */
    async requireActiveShop() {
        const user = await this.requireAuth();
        if (!user) return null;
        if (user.isSuspended) {
            Flash.set("Akun Anda sedang ditangguhkan admin, jadi fitur toko tidak tersedia.", "error");
            window.location.replace(DASHBOARD_URL);
            return null;
        }
        if (!user.shopActive) {
            const url = new URL(OPEN_SHOP_URL);
            url.searchParams.set("next", AuthGuard.#currentPath());
            window.location.replace(url.href);
            return null;
        }
        return user;
    }

    /**
     * Dipanggil halaman saat API membalas 401 (token kedaluwarsa dan refresh gagal):
     * keluar lalu ke login dengan pesan "Sesi berakhir". Mengembalikan true bila sudah ditangani.
     */
    async handleApiError(error) {
        if (error?.status !== 401) return false;
        AuthService.signingOut = true;
        await this.#authService.logout().catch(() => {});
        this.redirectToLogin("expired");
        return true;
    }

    /** Mengarahkan ke login sambil mengingat halaman asal (?next=) agar bisa kembali setelah masuk. */
    redirectToLogin(reason) {
        const url = new URL(this.#loginUrl);
        url.searchParams.set("reason", reason);
        url.searchParams.set("next", AuthGuard.#currentPath());
        window.location.replace(url.href);
    }

    /** Tujuan setelah login: admin ke panel admin, pengguna ke halaman asal atau beranda. */
    static destinationFor(user, next) {
        if (user?.isAdmin) return ADMIN_HOME_URL;
        return AuthGuard.safeRedirect(next, DASHBOARD_URL);
    }

    /**
     * Mengembalikan URL tujuan hanya bila masih di situs yang sama
     * (mencegah open redirect seperti ?next=https://situs-jahat.com).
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

    /** Sesi berakhir di tengah jalan (refresh token gagal, logout di tab lain) -> ke login. */
    async #watchSession() {
        if (this.#watching) return;
        this.#watching = true;
        await this.#authService.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT" && !AuthService.signingOut) this.redirectToLogin("expired");
        });
    }

    static #currentPath() {
        return `${window.location.pathname}${window.location.search}`;
    }
}
