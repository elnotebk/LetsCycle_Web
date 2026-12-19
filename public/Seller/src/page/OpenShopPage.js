import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";
import { ShopService } from "../../../Dashboard/src/services/ShopService.js";
import { FormValidator } from "../../../Dashboard/src/validators/FormValidator.js";
import { Flash } from "../../../shared/components/Flash.js";
import { AccountSidebar } from "../../../shared/layout/AccountSidebar.js";

const PRODUCTS_URL = new URL("../../produk.html", import.meta.url).href;

/** Buka Toko (sekali): mengisi shop_name, shop_city, shop_description lalu shop_active = true. */
export class OpenShopPage {
    #guard;
    #shops;
    #user = null;
    #form = document.getElementById("shop-form");

    constructor(guard = new AuthGuard(), shops = new ShopService()) {
        this.#guard = guard;
        this.#shops = shops;
    }

    async init() {
        const guardStatus = document.querySelector("[data-guard-status]");
        try {
            this.#user = await this.#guard.requireAuth();
            if (!this.#user) return;
            if (this.#user.shopActive) {
                window.location.replace(this.#next);
                return;
            }
            if (this.#user.isSuspended) {
                guardStatus.textContent = "Akun Anda sedang ditangguhkan admin, sehingga belum bisa membuka toko.";
                return;
            }
            await new AccountSidebar().render(this.#user, { mode: "buyer", active: "" });
        } catch (error) {
            guardStatus.textContent = error.message;
            return;
        }
        this.#form.elements.shopCity.value = this.#user.shopCity ?? "";
        this.#form.addEventListener("submit", (event) => this.#submit(event));
        guardStatus.remove();
        document.querySelector("[data-protected-content]").hidden = false;
    }

    get #next() {
        return AuthGuard.safeRedirect(new URLSearchParams(window.location.search).get("next"), PRODUCTS_URL);
    }

    async #submit(event) {
        event.preventDefault();
        const data = new FormData(this.#form);
        const values = {
            shopName: String(data.get("shopName") ?? "").trim().replace(/\s+/g, " "),
            shopCity: String(data.get("shopCity") ?? "").trim(),
            shopDescription: String(data.get("shopDescription") ?? "").trim(),
        };
        const errors = {};
        if (values.shopName.length < 3 || values.shopName.length > 60) errors.shopName = "Nama toko harus 3–60 karakter.";
        if (values.shopCity.length < 2 || values.shopCity.length > 60) errors.shopCity = "Kota wajib diisi (2–60 karakter).";
        if (values.shopDescription.length > 500) errors.shopDescription = "Deskripsi maksimal 500 karakter.";
        FormValidator.renderErrors(this.#form, errors);
        if (Object.keys(errors).length) return;

        const button = this.#form.querySelector('[type="submit"]');
        const status = document.querySelector("[data-form-status]");
        button.disabled = true;
        button.textContent = "Membuka toko...";
        status.textContent = "";
        try {
            await this.#shops.openShop(this.#user.id, values);
            Flash.set(`Toko "${values.shopName}" sudah aktif. Yuk tambahkan produk pertamamu!`);
            window.location.assign(this.#next);
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            if (error.status === 409) FormValidator.renderErrors(this.#form, { shopName: error.message });
            else status.textContent = error.message;
            button.disabled = false;
            button.textContent = "Buka Toko";
        }
    }
}

new OpenShopPage().init();
