import { AuthGuard } from "../services/AuthGuard.js";
import { ProfileService } from "../services/ProfileService.js";
import { FormValidator } from "../validators/FormValidator.js";

/** Nama event yang memberi tahu navbar bahwa profil baru saja diubah. */
export const PROFILE_UPDATED_EVENT = "letcycle:profile-updated";

const DATE_FORMAT = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });

/**
 * Halaman Profil: hanya untuk pengguna yang sudah masuk.
 * Padanan Laravel: GET /api/v1/auth/me + PUT profil di balik middleware auth:api.
 */
export class ProfilePage {
    #guard;
    #profileService;
    #user = null;
    #form = document.getElementById("profile-form");
    #status = document.querySelector("[data-form-status]");
    #submitButton = this.#form.querySelector('[type="submit"]');

    constructor(guard = new AuthGuard(), profileService = new ProfileService()) {
        this.#guard = guard;
        this.#profileService = profileService;
    }

    async init() {
        const guardStatus = document.querySelector("[data-guard-status]");
        try {
            this.#user = await this.#guard.requireUser();
        } catch (error) {
            guardStatus.textContent = error.message;
            return;
        }
        if (!this.#user) return; // sedang diarahkan ke halaman login

        this.#showProfile(this.#user.nama);
        this.#form.elements.nama.value = this.#user.nama;
        this.#form.addEventListener("submit", (event) => this.#save(event));
        guardStatus.remove();
        document.querySelector("[data-protected-content]").hidden = false;
    }

    #showProfile(nama) {
        const initials = nama.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
        document.querySelector("[data-profile-initials]").textContent = initials || "LC";
        document.querySelector("[data-profile-name]").textContent = nama;
        document.querySelector("[data-profile-email]").textContent = this.#user.email;

        const joined = this.#user.createdAt ? new Date(this.#user.createdAt) : null;
        document.querySelector("[data-profile-joined]").textContent =
            joined && !Number.isNaN(joined.getTime()) ? `Bergabung sejak ${DATE_FORMAT.format(joined)}` : "";
    }

    async #save(event) {
        event.preventDefault();
        this.#setStatus("");
        const { values, errors } = FormValidator.validateProfile(new FormData(this.#form));
        FormValidator.renderErrors(this.#form, errors);
        if (Object.keys(errors).length) return;

        this.#submitButton.disabled = true;
        this.#submitButton.textContent = "Menyimpan...";
        try {
            const profile = await this.#profileService.updateFullName(this.#user.id, values.nama);
            this.#showProfile(profile.full_name);
            this.#form.elements.nama.value = profile.full_name;
            this.#setStatus("Profil berhasil disimpan.", "success");
            window.dispatchEvent(new CustomEvent(PROFILE_UPDATED_EVENT));
        } catch (error) {
            this.#setStatus(error.message, "error");
        } finally {
            this.#submitButton.disabled = false;
            this.#submitButton.textContent = "Simpan Profil";
        }
    }

    #setStatus(message, state = "") {
        this.#status.textContent = message;
        this.#status.dataset.state = state;
    }
}

new ProfilePage().init();
