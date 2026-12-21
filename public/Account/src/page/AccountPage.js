import { STORAGE_BUCKETS } from "../../../Dashboard/src/config/supabase.js";
import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";
import { ProfileService } from "../../../Dashboard/src/services/ProfileService.js";
import { StorageService } from "../../../Dashboard/src/services/StorageService.js";
import { FormValidator } from "../../../Dashboard/src/validators/FormValidator.js";
import { ImageValidator } from "../../../Dashboard/src/validators/ImageValidator.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { AccountSidebar } from "../../../shared/layout/AccountSidebar.js";

const PROFILE_UPDATED = "letcycle:profile-updated";

/** Akun Saya: data akun + foto profil (Week 12 upload avatar). */
export class AccountPage {
    #guard;
    #profiles;
    #storage;
    #user = null;
    #avatarFile = null;
    #previewUrl = null;
    #avatarForm = document.getElementById("avatar-form");
    #profileForm = document.getElementById("profile-form");

    constructor(guard = new AuthGuard(), profiles = new ProfileService(), storage = new StorageService()) {
        this.#guard = guard;
        this.#profiles = profiles;
        this.#storage = storage;
    }

    async init() {
        const guardStatus = document.querySelector("[data-guard-status]");
        let profile;
        try {
            this.#user = await this.#guard.requireAuth();
            if (!this.#user) return;
            [profile] = await Promise.all([
                this.#profiles.getMyProfile(), // termasuk nomor HP (hanya untuk pemilik)
                new AccountSidebar().render(this.#user, { section: "account", active: "account" }),
            ]);
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            guardStatus.textContent = error.message;
            return;
        }

        const fields = this.#profileForm.elements;
        fields.full_name.value = profile?.full_name ?? this.#user.nama;
        fields.username.value = profile?.username ?? "";
        fields.phone.value = profile?.phone ?? "";
        document.querySelector("[data-email]").textContent = this.#user.email;
        await this.#showAvatar(await this.#storage.getPublicUrl(STORAGE_BUCKETS.avatars, this.#user.avatarPath).catch(() => null));

        this.#avatarForm.elements.image.addEventListener("change", (event) => this.#pickAvatar(event.target.files[0]));
        this.#avatarForm.addEventListener("submit", (event) => this.#uploadAvatar(event));
        this.#profileForm.addEventListener("submit", (event) => this.#saveProfile(event));
        guardStatus.remove();
        document.querySelector("[data-protected-content]").hidden = false;
    }

    /** Validasi di browser (required|image|max:2048) lalu tampilkan pratinjau sebelum dikirim. */
    #pickAvatar(file) {
        const error = ImageValidator.validate(file);
        FormValidator.renderErrors(this.#avatarForm, error ? { image: error } : {});
        const submit = this.#avatarForm.querySelector('[type="submit"]');
        if (error) {
            this.#avatarFile = null;
            submit.disabled = true;
            return;
        }
        this.#avatarFile = file;
        if (this.#previewUrl) URL.revokeObjectURL(this.#previewUrl);
        this.#previewUrl = URL.createObjectURL(file);
        this.#showAvatar(this.#previewUrl);
        submit.disabled = false;
    }

    async #uploadAvatar(event) {
        event.preventDefault();
        const error = ImageValidator.validate(this.#avatarFile);
        FormValidator.renderErrors(this.#avatarForm, error ? { image: error } : {});
        if (error) return;

        const submit = this.#avatarForm.querySelector('[type="submit"]');
        submit.disabled = true;
        submit.textContent = "Mengunggah...";
        try {
            await this.#profiles.changeAvatar(this.#user, this.#avatarFile);
            this.#avatarFile = null;
            this.#avatarForm.reset();
            toast.show("Foto profil berhasil diperbarui.");
            window.dispatchEvent(new CustomEvent(PROFILE_UPDATED));
            await new AccountSidebar().render(await this.#refreshUser(), { section: "account", active: "account" });
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            FormValidator.renderErrors(this.#avatarForm, { image: error.message });
            submit.disabled = false;
        } finally {
            submit.textContent = "Unggah foto";
        }
    }

    async #saveProfile(event) {
        event.preventDefault();
        const data = new FormData(this.#profileForm);
        const values = {
            full_name: String(data.get("full_name") ?? "").trim().replace(/\s+/g, " "),
            username: String(data.get("username") ?? "").trim().toLowerCase(),
            phone: String(data.get("phone") ?? "").trim() || null,
        };
        const errors = {};
        if (values.full_name.length < 2 || values.full_name.length > 100) errors.full_name = "Nama lengkap harus 2–100 karakter.";
        if (!/^[a-z0-9_]{3,30}$/.test(values.username)) errors.username = "Username hanya huruf kecil, angka, dan garis bawah (3–30 karakter).";
        if (values.phone && !/^\+?[0-9 -]{8,20}$/.test(values.phone)) errors.phone = "Nomor HP hanya angka, spasi, atau tanda minus (8–20 karakter).";
        FormValidator.renderErrors(this.#profileForm, errors);
        if (Object.keys(errors).length) return;

        const submit = this.#profileForm.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
            await this.#profiles.updateProfile(this.#user.id, values);
            toast.show("Data akun berhasil disimpan.");
            window.dispatchEvent(new CustomEvent(PROFILE_UPDATED));
            await new AccountSidebar().render(await this.#refreshUser(), { section: "account", active: "account" });
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            if (error.status === 409) FormValidator.renderErrors(this.#profileForm, { username: error.message });
            else toast.show(error.message, "error");
        } finally {
            submit.disabled = false;
        }
    }

    async #refreshUser() {
        this.#user = (await this.#guard.requireAuth()) ?? this.#user;
        return this.#user;
    }

    async #showAvatar(url) {
        const preview = document.querySelector("[data-avatar-preview]");
        if (url) {
            const image = document.createElement("img");
            image.className = "h-full w-full object-cover";
            image.src = url;
            image.alt = "";
            preview.replaceChildren(image);
        } else {
            preview.textContent = this.#user.initials;
        }
    }
}

new AccountPage().init();
