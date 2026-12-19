import { ApiDemoService } from "../services/ApiDemoService.js";

const MAX_BODY_CHARACTERS = 1800;

/**
 * Halaman demo api-test.html (Week 13): menunjukkan origin, CORS, dan JWT.
 * Hanya memanggil ApiDemoService; semua data ditulis lewat textContent (aman dari XSS).
 */
export class ApiTestPage {
    #service;
    #results = document.querySelector("[data-results]");

    constructor(service = new ApiDemoService()) {
        this.#service = service;
    }

    async init() {
        this.#showOrigins();
        await this.#showLoginState();

        const actions = {
            "get-products": () => this.#service.getProducts(),
            "cors-failure": () => this.#service.corsFailureExample(),
            "post-without-token": () => this.#service.postWithoutToken(),
            "post-with-token": () => this.#service.postWithToken(),
            "post-fake-token": () => this.#service.postWithFakeToken(),
            "patch-others": () => this.#service.patchOthersProduct(),
            "delete-others": () => this.#service.deleteOthersProduct(),
            "delete-test-product": () => this.#service.deleteLastTestProduct(),
            "admin-as-user": () => this.#service.adminDataAsUser(),
        };
        document.querySelectorAll("[data-action]").forEach((button) => {
            button.addEventListener("click", () => this.#run(button, actions[button.dataset.action]));
        });
        document.querySelector("[data-clear-results]").addEventListener("click", () => this.#results.replaceChildren());
    }

    #showOrigins() {
        const { frontend, api, sameOrigin, isFileProtocol } = this.#service.origins();
        this.#text("[data-origin-frontend]", frontend);
        this.#text("[data-origin-api]", api);
        this.#text("[data-origin-verdict]", sameOrigin
            ? "Same-origin: skema, host, dan port sama, jadi aturan CORS tidak dipakai."
            : "Cross-origin: skema, host, atau port berbeda, jadi browser hanya menyerahkan respons ke JavaScript bila server API mengizinkan origin ini lewat header Access-Control-Allow-Origin.");
        document.querySelector("[data-file-warning]").hidden = !isFileProtocol;
    }

    async #showLoginState() {
        const user = await this.#service.currentUser();
        this.#text("[data-login-state]", user
            ? `Masuk sebagai ${user.nama} (${user.email}). Request akan membawa Authorization: Bearer <access_token>.`
            : "Belum masuk. Request dikirim tanpa Authorization, jadi Supabase memperlakukan kita sebagai tamu (role anon).");
    }

    async #run(button, action) {
        const label = button.textContent;
        button.disabled = true;
        button.textContent = "Memproses...";
        try {
            this.#results.prepend(this.#renderResult(await action()));
        } finally {
            button.disabled = false;
            button.textContent = label;
        }
    }

    #renderResult(result) {
        const card = this.#element("article", "grid gap-3 rounded-[16px] border border-line bg-white p-5 shadow-[0_8px_20px_rgba(38,50,56,0.06)]");

        const header = this.#element("div", "flex flex-wrap items-center justify-between gap-2");
        header.append(this.#element("h3", "text-[15px] font-extrabold text-ink", result.title));
        const statusClass = result.ok ? "bg-soft text-teal" : "bg-[#FBEDEC] text-[#8F342F]";
        header.append(this.#element("span", `rounded-[999px] px-3 py-1 text-[12px] font-bold ${statusClass}`,
            result.status === null ? "tidak ada status" : `HTTP ${result.status}`));
        card.append(header);

        if (result.method) {
            card.append(this.#element("p", "break-all font-mono text-[12px] text-muted", `${result.method} ${decodeURIComponent(result.url)}`));
        }
        if (result.message) card.append(this.#element("p", "text-[13px] font-semibold text-[#8F342F]", result.message));
        if (result.explanation) card.append(this.#element("p", "rounded-[10px] bg-paper px-3 py-2.5 text-[13px] leading-[1.55] text-ink", result.explanation));

        if (Object.keys(result.requestHeaders).length) card.append(this.#block("Request header", result.requestHeaders));
        if (Object.keys(result.responseHeaders).length) {
            const headers = { ...result.responseHeaders };
            if (headers["access-control-allow-origin"] === null) {
                headers["access-control-allow-origin"] = "(tidak bisa dibaca JavaScript karena tidak ada di Access-Control-Expose-Headers; lihat tab Network)";
            }
            card.append(this.#block("Response header yang bisa dibaca JavaScript", headers));
        }
        if (result.body !== null && result.body !== undefined) card.append(this.#block("Response body (JSON)", result.body));
        return card;
    }

    #block(title, value) {
        const wrapper = this.#element("div", "grid gap-1");
        wrapper.append(this.#element("p", "text-[11px] font-extrabold uppercase tracking-[1px] text-teal", title));
        let text = JSON.stringify(value, null, 2);
        if (text.length > MAX_BODY_CHARACTERS) text = `${text.slice(0, MAX_BODY_CHARACTERS)}\n…(dipotong)`;
        wrapper.append(this.#element("pre", "max-h-[280px] overflow-auto rounded-[10px] bg-ink p-3 font-mono text-[12px] leading-[1.5] text-[#E8F0E2]", text));
        return wrapper;
    }

    #element(tagName, className, text = "") {
        const element = document.createElement(tagName);
        element.className = className;
        element.textContent = text;
        return element;
    }

    #text(selector, text) {
        document.querySelector(selector).textContent = text;
    }
}

new ApiTestPage().init();
