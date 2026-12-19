import { AuthGuard } from "../services/AuthGuard.js";
import { AuthService } from "../services/AuthService.js";
import { FormValidator } from "../validators/FormValidator.js";
import { AuthFormPage } from "./AuthFormPage.js";

const SUCCESS_MESSAGE_MILLISECONDS = 1200;

/** Pesan yang ditampilkan saat halaman login dibuka dengan ?reason=... */
const REASON_MESSAGES = {
    // Padanan respons 401 "Unauthenticated." dari middleware auth:api.
    auth: "Silakan masuk terlebih dahulu untuk membuka halaman tersebut.",
    // Padanan 401 "Token has expired." / "Token is invalid.".
    expired: "Sesi Anda sudah berakhir. Silakan masuk lagi.",
};

/** Mengendalikan form login LetCycle (Supabase Auth). */
export class LoginPage extends AuthFormPage {
    #params = new URLSearchParams(window.location.search);

    constructor(form, authService = new AuthService()) {
        super(form, authService);
    }

    get submitLabel() {
        return "Masuk";
    }

    /** Memasang form lalu menampilkan pesan dari halaman sebelumnya. */
    init() {
        super.init();
        this.#showIncomingMessage();
    }

    validate(formData) {
        return FormValidator.validateLogin(formData);
    }

    submit(values) {
        return this.authService.login(values);
    }

    /**
     * Menyapa pengguna lalu mengarahkan sesuai role dari token (app_metadata.role):
     * admin -> panel /Admin, user -> halaman asal (?next=) atau Dashboard.
     */
    async onSuccess(user) {
        this.setStatus(`Berhasil masuk. Selamat datang, ${user.nama}!`, "success");
        await new Promise((resolve) => window.setTimeout(resolve, SUCCESS_MESSAGE_MILLISECONDS));
        window.location.assign(AuthGuard.destinationFor(user, this.#params.get("next") ?? this.#params.get("redirect")));
    }

    async #showIncomingMessage() {
        // Tautan konfirmasi yang kedaluwarsa/rusak dikirim Supabase lewat hash URL.
        const hash = new URLSearchParams(window.location.hash.slice(1));
        if (hash.get("error")) {
            this.setStatus("Tautan konfirmasi tidak valid atau sudah kedaluwarsa. Coba daftar atau masuk lagi.", "error");
            return;
        }

        if (this.#params.get("confirmed") === "1") {
            await this.#finishEmailConfirmation();
            return;
        }
        if (this.#params.get("registered") === "1") {
            this.setStatus(
                this.#params.get("confirm") === "1"
                    ? "Pendaftaran berhasil. Buka email Anda dan klik tautan konfirmasi, lalu masuk."
                    : "Pendaftaran berhasil, silakan masuk.",
                "success",
            );
            return;
        }
        const reason = REASON_MESSAGES[this.#params.get("reason")];
        if (reason) this.setStatus(reason, "error");
    }

    /** Setelah tautan konfirmasi diklik, supabase-js langsung membuat session dari URL. */
    async #finishEmailConfirmation() {
        try {
            const user = await this.authService.getUser();
            if (user) {
                await this.onSuccess(user);
                return;
            }
        } catch (error) {
            this.setStatus(error.message, "error");
            return;
        }
        this.setStatus("Email berhasil dikonfirmasi. Silakan masuk.", "success");
    }
}

const loginForm = document.querySelector("#login-form");
if (loginForm) new LoginPage(loginForm).init();
