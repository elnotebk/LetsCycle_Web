import { AuthService } from "../services/AuthService.js";
import { FormValidator } from "../validators/FormValidator.js";
import { AuthFormPage } from "./AuthFormPage.js";
import { PendingConfirmation } from "./PendingConfirmation.js";

const EMAIL_TAKEN_STATUS = 409;
const DASHBOARD_URL = new URL("../../index.html", import.meta.url).href;

/** Mengendalikan form daftar LetCycle (Supabase Auth). */
export class RegisterPage extends AuthFormPage {
    constructor(form, authService = new AuthService()) {
        super(form, authService);
    }

    get submitLabel() {
        return "Daftar";
    }

    /** Memasang form dan memvalidasi kolom yang sudah disentuh pengguna. */
    init() {
        super.init();
        const edited = new Set();
        this.form.querySelectorAll("[name]").forEach((field) => {
            field.addEventListener("input", () => {
                edited.add(field.name);
                const { errors } = this.validate(new FormData(this.form));
                const visibleErrors = Object.entries(errors).filter(([name]) => edited.has(name));
                FormValidator.renderErrors(this.form, Object.fromEntries(visibleErrors));
            });
        });
    }

    validate(formData) {
        return FormValidator.validateRegistration(formData);
    }

    submit(values) {
        return this.authService.register(values);
    }

    /** Konfirmasi email aktif -> minta kode dari email; tidak aktif -> langsung ke Dashboard. */
    onSuccess({ user, needsEmailConfirmation }) {
        if (!needsEmailConfirmation) {
            window.location.assign(DASHBOARD_URL);
            return;
        }
        PendingConfirmation.open({ email: user.email, sentAt: Date.now() });
    }

    /** Mengarahkan pesan "email sudah terdaftar" ke kolom email. */
    onError(error) {
        if (error.status === EMAIL_TAKEN_STATUS) {
            FormValidator.renderErrors(this.form, { email: error.message });
            return;
        }
        super.onError(error);
    }
}

const registerForm = document.querySelector("#register-form");
if (registerForm) new RegisterPage(registerForm).init();
