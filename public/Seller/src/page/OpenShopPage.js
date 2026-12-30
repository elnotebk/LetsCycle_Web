import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";
import { ShopService } from "../../../Dashboard/src/services/ShopService.js";
import { FormValidator } from "../../../Dashboard/src/validators/FormValidator.js";
import { Flash } from "../../../shared/components/Flash.js";
import { AccountSidebar } from "../../../shared/layout/AccountSidebar.js";
import { ShopLocationFields } from "./ShopLocationFields.js";

const SUMMARY_URL = new URL("../../ringkasan.html", import.meta.url).href;

/**
 * Pendaftaran toko (sekali): mengisi lokasi toko, nama, kota, deskripsi, lalu shop_active = true.
 * Setelah toko terdaftar, kartu Toko Saya muncul di sidebar akun.
 */
export class OpenShopPage {
    #guard;
    #shops;
    #user = null;
    #form = document.getElementById("shop-form");
    #location = new ShopLocationFields();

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
                window.location.replace(SUMMARY_URL); // sudah punya toko -> kelola toko
                return;
            }
            if (this.#user.isSuspended) {
                guardStatus.textContent = "Akun Anda sedang ditangguhkan admin, sehingga belum bisa membuka toko.";
                return;
            }
            await new AccountSidebar().render(this.#user, { section: "account", active: "" });
        } catch (error) {
            guardStatus.textContent = error.message;
            return;
        }
        document.querySelector("[data-shop-location]").replaceChildren(...this.#location.elements);
        await this.#location.set(null, this.#user.shopCity ?? "");
        this.#form.addEventListener("submit", (event) => this.#submit(event));
        guardStatus.remove();
        document.querySelector("[data-protected-content]").hidden = false;
    }

    get #next() {
        return AuthGuard.safeRedirect(new URLSearchParams(window.location.search).get("next"), SUMMARY_URL);
    }

    async #submit(event) {
        event.preventDefault();
        const data = new FormData(this.#form);
        const values = {
            shopName: String(data.get("shopName") ?? "").trim().replace(/\s+/g, " "),
            shopCity: this.#location.city,
            shopDescription: String(data.get("shopDescription") ?? "").trim(),
            location: this.#location.value,
        };
        const errors = this.#location.errors();
        if (values.shopName.length < 3 || values.shopName.length > 60) errors.shopName = "Nama toko harus 3–60 karakter.";
        if (values.shopDescription.length > 500) errors.shopDescription = "Deskripsi maksimal 500 karakter.";
        FormValidator.renderErrors(this.#form, errors);
        if (Object.keys(errors).length) return;

        const button = this.#form.querySelector('[type="submit"]');
        const status = document.querySelector("[data-form-status]");
        button.disabled = true;
        button.querySelector("span").textContent = "Membuka toko...";
        status.textContent = "";
        try {
            await this.#shops.openShop(this.#user.id, values);
            Flash.set("Toko berhasil dibuka.");
            window.location.assign(this.#next);
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            if (error.status === 409) FormValidator.renderErrors(this.#form, { shopName: error.message });
            else status.textContent = error.message;
            button.disabled = false;
            button.querySelector("span").textContent = "Buka Toko";
        }
    }
}

new OpenShopPage().init();
