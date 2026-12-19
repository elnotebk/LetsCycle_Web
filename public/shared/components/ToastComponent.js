const DISPLAY_MILLISECONDS = 3200;

const ICONS = {
    success: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>',
    error: '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>',
};

/** Pesan singkat di pojok layar (sukses / gagal). Dipakai semua halaman. */
export class ToastComponent {
    #element = null;
    #hideTimeout;

    /** Menampilkan pesan; type "success" atau "error". */
    show(message, type = "success") {
        const element = this.#element ??= this.#create();
        element.dataset.type = type === "error" ? "error" : "success";
        element.querySelector("svg").innerHTML = ICONS[element.dataset.type];
        element.querySelector("span").textContent = message;
        element.dataset.visible = "true";

        window.clearTimeout(this.#hideTimeout);
        this.#hideTimeout = window.setTimeout(() => {
            delete element.dataset.visible;
        }, DISPLAY_MILLISECONDS);
    }

    #create() {
        const element = document.createElement("div");
        element.className = "pointer-events-none fixed bottom-6 right-6 z-[1000] flex max-w-[min(420px,calc(100vw-48px))] translate-y-5 items-center gap-2.5 rounded-[12px] bg-ink px-[22px] py-3.5 text-[13.5px] font-semibold text-white opacity-0 shadow-[0_12px_30px_rgba(0,0,0,0.2)] transition-[opacity,transform] duration-300 data-[visible]:translate-y-0 data-[visible]:opacity-100 data-[type=error]:bg-[#7A2E29]";
        element.setAttribute("role", "status");
        element.setAttribute("aria-live", "polite");
        const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        icon.setAttribute("class", "h-5 w-5 shrink-0 text-lime");
        icon.setAttribute("viewBox", "0 0 24 24");
        icon.setAttribute("fill", "none");
        icon.setAttribute("stroke", "currentColor");
        icon.setAttribute("stroke-width", "2.5");
        icon.setAttribute("stroke-linecap", "round");
        icon.setAttribute("stroke-linejoin", "round");
        icon.setAttribute("aria-hidden", "true");
        element.append(icon, document.createElement("span"));
        document.body.appendChild(element);
        return element;
    }
}

/** Satu toast bersama untuk seluruh halaman. */
export const toast = new ToastComponent();
