import { AuthGuard } from "../services/AuthGuard.js";
import { AuthService } from "../services/AuthService.js";
import { FormValidator } from "../validators/FormValidator.js";
import { AuthFormPage } from "./AuthFormPage.js";
import { PendingConfirmation } from "./PendingConfirmation.js";

/** Sama dengan aplikasi mobile (verify.tsx): kode 6 digit, 6–10 digit tetap diterima, jeda kirim ulang 60 detik. */
const CODE_LENGTH = 6;
const CODE_PATTERN = /^\d{6,10}$/;
const RESEND_COOLDOWN_SECONDS = 60;
const HOME_URL = new URL("../../index.html", import.meta.url).href;

/** Kode konfirmasi email: dibuka setelah daftar, atau saat masuk dengan email yang belum dikonfirmasi. */
export class ConfirmEmailPage extends AuthFormPage {
    #pending = PendingConfirmation.read();
    #resend = document.querySelector("[data-resend]");
    #sending = false;
    #finished = false;

    constructor(form, authService = new AuthService()) {
        super(form, authService);
    }

    get submitLabel() {
        return "Konfirmasi akun";
    }

    init() {
        if (!this.#pending) {
            document.querySelector("[data-missing-email]").hidden = false;
            return;
        }
        document.querySelector("[data-confirm-content]").hidden = false;
        document.querySelector("[data-confirm-email]").textContent = this.#pending.email;
        super.init();

        const input = this.form.elements.kode;
        input.addEventListener("input", () => {
            const digits = input.value.replace(/\D/g, "").slice(0, 10); // kode tempelan boleh berisi spasi
            if (digits !== input.value) input.value = digits;
            FormValidator.renderErrors(this.form, {});
            this.setStatus("");
            if (digits.length === CODE_LENGTH) this.form.requestSubmit();
        });
        this.#resend.addEventListener("click", () => this.#sendAgain());
        window.setInterval(() => this.#renderCooldown(), 1000);
        this.#renderCooldown();
        input.focus();
        if (!this.#pending.sentAt) this.#sendAgain(); // dari halaman Masuk: kode lama mungkin sudah kedaluwarsa

        // Tautan di email dibuka di tab lain: halaman ini ikut melanjutkan.
        this.authService.onAuthStateChange((event, session) => {
            if (event === "SIGNED_IN" && session?.user?.email?.toLowerCase() === this.#pending.email.toLowerCase()) this.#continue();
        }).catch(() => {});
    }

    validate(formData) {
        const kode = String(formData.get("kode") ?? "").trim();
        return { values: { kode }, errors: CODE_PATTERN.test(kode) ? {} : { kode: `Isi ${CODE_LENGTH} digit kode dari email.` } };
    }

    submit({ kode }) {
        return this.authService.verifySignupCode(this.#pending.email, kode);
    }

    onSuccess(user) {
        return this.#continue(user);
    }

    async #continue(user = null) {
        if (this.#finished) return;
        this.#finished = true;
        this.setStatus("Email berhasil dikonfirmasi. Mengalihkan...", "success");
        const account = user ?? await this.authService.getUser().catch(() => null);
        PendingConfirmation.clear();
        window.location.assign(account ? AuthGuard.destinationFor(account, this.#pending.next) : HOME_URL);
    }

    async #sendAgain() {
        if (this.#sending || this.#secondsLeft() > 0) return;
        this.#sending = true;
        this.#renderCooldown();
        this.setStatus("");
        try {
            await this.authService.resendSignupCode(this.#pending.email);
            this.form.elements.kode.value = "";
            this.setStatus("Kode baru sudah dikirim. Periksa juga folder spam.", "success");
        } catch (error) {
            this.setStatus(error.message, "error");
        } finally {
            // Jeda juga berlaku setelah gagal, supaya batas pengiriman email tidak cepat habis.
            this.#pending = PendingConfirmation.save({ ...this.#pending, sentAt: Date.now() });
            this.#sending = false;
            this.#renderCooldown();
        }
    }

    #secondsLeft() {
        return Math.max(0, Math.ceil(RESEND_COOLDOWN_SECONDS - (Date.now() - (this.#pending.sentAt ?? 0)) / 1000));
    }

    #renderCooldown() {
        const seconds = this.#secondsLeft();
        this.#resend.disabled = this.#sending || seconds > 0;
        this.#resend.textContent = this.#sending ? "Mengirim..." : seconds > 0 ? `Kirim ulang kode (${seconds} detik)` : "Kirim ulang kode";
    }
}

const confirmForm = document.querySelector("#confirm-form");
if (confirmForm) new ConfirmEmailPage(confirmForm).init();
