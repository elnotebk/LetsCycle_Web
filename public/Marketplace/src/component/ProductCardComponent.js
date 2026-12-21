/** Gambar pengganti bila produk belum punya image_path atau gambarnya gagal dimuat. */
const PLACEHOLDER_IMAGE = new URL("../../../assets/img/product-placeholder.svg", import.meta.url).href;

/** Renders one product from the page's card template and reports its button clicks. */
export class ProductCardComponent {
    #element;
    #addButton;
    #wishButton;

    /** Creates a card for a product from a template element. */
    constructor(template, product, { onAdd, onToggleWishlist, onDelete = null, editUrl = null }) {
        this.product = product;
        this.#element = template.content.firstElementChild.cloneNode(true);
        this.#addButton = this.#element.querySelector(".product-card__btn");
        this.#wishButton = this.#element.querySelector(".product-card__wish-btn");

        const image = this.#element.querySelector("[data-product-image]");
        // Gambar gagal dimuat (file terhapus, jaringan) -> placeholder, cukup sekali agar tidak berulang.
        image.addEventListener("error", () => {
            if (image.src !== PLACEHOLDER_IMAGE) image.src = PLACEHOLDER_IMAGE;
        });
        image.src = product.imageUrl ?? PLACEHOLDER_IMAGE;
        image.alt = product.name;
        this.#setText("[data-product-label]", product.categoryLabel);
        // Nama & foto menjadi tautan ke halaman detail produk.
        const detailUrl = new URL(`../../produk.html?id=${product.id}`, import.meta.url).href;
        const nameLink = document.createElement("a");
        nameLink.href = detailUrl;
        nameLink.className = "hover:text-primary";
        nameLink.textContent = product.name;
        this.#element.querySelector(".product-card__name").replaceChildren(nameLink);
        const imageLink = document.createElement("a");
        imageLink.href = detailUrl;
        imageLink.className = "block h-full w-full";
        imageLink.setAttribute("aria-label", `Lihat ${product.name}`);
        imageLink.tabIndex = -1;
        image.replaceWith(imageLink);
        imageLink.append(image);
        this.#setText("[data-product-price]", product.formattedPrice);
        this.#setText("[data-product-seller]", product.sellerLabel);
        if (product.description) this.#element.querySelector(".product-card__name").title = product.description;
        this.#addButton.setAttribute("aria-label", `Tambah ${product.name} ke Keranjang`);
        this.#wishButton.setAttribute("aria-label", `Tambah ${product.name} ke Favorit`);

        this.#addButton.addEventListener("click", () => onAdd(this));
        this.#wishButton.addEventListener("click", () => onToggleWishlist(this));

        // Tombol pemilik (Edit/Hapus) hanya dipasang bila halaman memberi aksi pemilik.
        const ownerActions = this.#element.querySelector("[data-owner-actions]");
        if (ownerActions && onDelete && editUrl) {
            const edit = ownerActions.querySelector("[data-owner-edit]");
            edit.href = editUrl;
            edit.setAttribute("aria-label", `Edit ${product.name}`);
            const remove = ownerActions.querySelector("[data-owner-delete]");
            remove.setAttribute("aria-label", `Hapus ${product.name}`);
            remove.addEventListener("click", () => onDelete(this, remove));
            ownerActions.hidden = false;
            this.#addButton.hidden = true; // produk sendiri: Edit/Hapus menggantikan + Keranjang
        }
    }

    /** The card's root element. */
    get element() {
        return this.#element;
    }

    /** Shows or hides the card. */
    setVisible(visible) {
        this.#element.style.display = visible ? "" : "none";
    }

    /** Shows whether the product is a favorite. */
    setWishlisted(wishlisted) {
        this.#wishButton.setAttribute("aria-pressed", String(wishlisted));
    }

    /** Blocks the card's buttons while a change is being saved. */
    setBusy(busy) {
        this.#addButton.disabled = busy;
        this.#wishButton.disabled = busy;
    }

    #setText(selector, text) {
        this.#element.querySelector(selector).textContent = text;
    }
}
