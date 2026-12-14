import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";

/**
 * Halaman "Jual Produk": hanya untuk pengguna yang sudah masuk.
 * Padanan Laravel: Route::middleware('auth:api')->post('/products', ...).
 */
export class SellProductPage {
    #guard;

    constructor(guard = new AuthGuard()) {
        this.#guard = guard;
    }

    async init() {
        const status = document.querySelector("[data-guard-status]");
        let user;
        try {
            user = await this.#guard.requireUser();
        } catch (error) {
            status.textContent = error.message;
            return;
        }
        if (!user) return; // sedang diarahkan ke halaman login

        document.querySelector("[data-user-name]").textContent = user.nama;
        status.remove();
        document.querySelector("[data-protected-content]").hidden = false;
    }
}

new SellProductPage().init();
