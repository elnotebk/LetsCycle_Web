const detailClasses = "flex min-w-0 items-start gap-1.5 text-[13px] leading-[1.5] text-[#5B6661]";

/** Renders location cards and the list's loading, empty, and error states. */
export class LocationListComponent {
    #root;
    #onSelect;
    #onReset;
    #onRetry;

    /** Creates a list with callbacks for selection and recovery actions. */
    constructor(root, { onSelect, onReset, onRetry }) {
        this.#root = root;
        this.#onSelect = onSelect;
        this.#onReset = onReset;
        this.#onRetry = onRetry;
    }

    /** Renders locations or the supplied request state. */
    render({ locations = [], selectedId = null, status = "ready", error = "" } = {}) {
        if (status === "loading") {
            this.#root.replaceChildren(this.#message("Memuat lokasi...", "loading"));
            return;
        }
        if (status === "error") {
            const message = this.#message(`Gagal memuat lokasi: ${error}`, "error");
            message.append(this.#actionButton("Coba lagi", this.#onRetry));
            this.#root.replaceChildren(message);
            return;
        }
        if (!locations.length) {
            const message = this.#message("Lokasi tidak ditemukan", "empty");
            message.append(this.#actionButton("Reset pencarian", this.#onReset));
            this.#root.replaceChildren(message);
            return;
        }

        const fragment = document.createDocumentFragment();
        locations.forEach((location) => fragment.append(this.#createLocation(location, selectedId)));
        this.#root.replaceChildren(fragment);
    }

    /** Scrolls a visible location card into view. */
    scrollToLocation(id) {
        const item = [...this.#root.querySelectorAll("[data-location-id]")]
            .find((candidate) => candidate.dataset.locationId === String(id));
        item?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    #createLocation(location, selectedId) {
        const item = document.createElement("article");
        const selected = location.id === selectedId;
        // Kartu bisa diklik dengan mouse; untuk keyboard/pembaca layar, tombol di judul yang dipakai
        // (agar tidak ada elemen interaktif bersarang di dalam role=button).
        item.className = `relative grid min-h-[96px] cursor-pointer content-center gap-1 rounded-[18px] border py-4 pl-[72px] pr-[84px] transition-colors [counter-increment:lokasi] before:absolute before:left-4 before:top-4 before:grid before:h-10 before:w-10 before:place-items-center before:rounded-[12px] before:bg-teal before:text-[15px] before:font-bold before:text-white before:content-[counter(lokasi)] hover:border-[#C9D8C2] mobile:pr-4 mobile:pb-12 ${selected ? "border-primary bg-[#E8F0E2]" : "border-[#E1E8DC] bg-white"}`;
        item.dataset.locationId = String(location.id);
        item.addEventListener("click", (event) => {
            if (!event.target.closest("a, button")) this.#onSelect(location.id);
        });

        const title = document.createElement("h3");
        title.className = "min-w-0 text-[15px] font-bold leading-[1.4] text-ink";
        const select = document.createElement("button");
        select.type = "button";
        select.className = "block w-full cursor-pointer truncate rounded-[6px] text-left";
        select.setAttribute("aria-pressed", String(selected));
        select.textContent = location.nama;
        select.addEventListener("click", () => this.#onSelect(location.id));
        title.append(select);

        const directions = document.createElement("a");
        directions.className = "absolute right-4 top-3 inline-flex min-h-[44px] items-center gap-1 rounded-full px-2 text-[13px] font-bold text-[#2F6A38] hover:bg-[#F5F7F2] hover:underline mobile:bottom-3 mobile:top-auto";
        directions.href = location.directionsUrl;
        directions.target = "_blank";
        directions.rel = "noopener noreferrer";
        const routeHint = document.createElement("span");
        routeHint.className = "sr-only";
        routeHint.textContent = ` ke ${location.nama} (Google Maps, tab baru)`;
        const arrow = document.createElement("span");
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = " ➤";
        directions.append(document.createTextNode("Rute"), routeHint, arrow);

        const address = document.createElement("p");
        address.className = detailClasses;
        address.append(this.#icon("▦"), document.createTextNode(location.alamat));

        const phone = document.createElement("a");
        phone.className = `${detailClasses} w-fit hover:text-primary hover:underline`;
        phone.href = `tel:${location.telepon.replace(/[^\d+]/g, "")}`;
        phone.addEventListener("click", (event) => event.stopPropagation());
        phone.append(this.#icon("☎"), document.createTextNode(location.telepon));

        const deposit = document.createElement("a");
        deposit.className = "inline-flex min-h-[44px] w-fit items-center text-[13px] font-bold text-[#2F6A38] hover:underline";
        deposit.href = location.depositUrl;
        deposit.textContent = "Catat setoran di sini";
        const depositHint = document.createElement("span");
        depositHint.className = "sr-only";
        depositHint.textContent = `: ${location.nama}`;
        deposit.append(depositHint);

        item.append(title, directions, address);
        if (location.telepon) item.append(phone);
        item.append(deposit);
        return item;
    }

    #icon(symbol) {
        const icon = document.createElement("span");
        icon.className = "w-[14px] flex-[0_0_14px] text-center text-[12px] leading-[1.5] text-[#5B6661]";
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = symbol;
        return icon;
    }

    #message(text, state) {
        const message = document.createElement("div");
        message.className = "flex min-h-full flex-col items-center justify-center gap-3 p-6 text-center text-[13px] text-muted data-[state=error]:text-[#8F342F]";
        message.dataset.state = state;
        message.setAttribute("role", state === "error" ? "alert" : "status");
        message.textContent = text;
        return message;
    }

    #actionButton(label, action) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "lc-btn-primary lc-btn-sm";
        button.textContent = label;
        button.addEventListener("click", action);
        return button;
    }
}
