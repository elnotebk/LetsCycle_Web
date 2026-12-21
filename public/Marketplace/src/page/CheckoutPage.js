import { openAddressForm } from "../../../Account/src/page/AddressPage.js";
import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";
import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { AddressService, CartService } from "../../../Dashboard/src/services/ShoppingService.js";
import { Flash } from "../../../shared/components/Flash.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon, linkButton, revealPage, showGuardError } from "../../../shared/utils/dom.js";
import { rupiah } from "../../../shared/utils/format.js";

const SHIPPING_PER_SHOP = 9000;
const ORDERS_URL = new URL("../../../Account/pesanan.html?tab=unpaid", import.meta.url).href;

/** Checkout: pilih alamat -> RPC checkout() memecah keranjang menjadi pesanan per toko. */
class CheckoutPage {
    #guard = new AuthGuard();
    #cart = new CartService();
    #addresses = new AddressService();
    #orders = new OrderService();
    #selected = null;
    #layout = el("div", "grid grid-cols-[minmax(0,1fr)_340px] items-start gap-6 lg-down:grid-cols-1");

    async init() {
        try {
            if (!(await this.#guard.requireAuth())) return;
        } catch (error) {
            showGuardError(error.message);
            return;
        }
        document.querySelector("[data-page-body]").append(this.#layout);
        revealPage();
        await this.#load();
    }

    async #load() {
        this.#layout.replaceChildren(PageKit.loading(2));
        try {
            const [items, addresses] = await Promise.all([this.#cart.list(), this.#addresses.list()]);
            if (!items.length) {
                const empty = PageKit.empty("Keranjang kosong.", "Tambahkan produk dulu sebelum checkout.", linkButton("Ke Marketplace", new URL("../../index.html", import.meta.url).href, "primary"));
                empty.classList.add("col-span-full");
                this.#layout.replaceChildren(empty);
                return;
            }
            this.#selected ??= (addresses.find((address) => address.is_default) ?? addresses[0])?.id ?? null;
            this.#layout.replaceChildren(this.#main(items, addresses), this.#summary(items));
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            this.#layout.replaceChildren(PageKit.error(error.message, () => this.#load()));
        }
    }

    #main(items, addresses) {
        const column = el("div", "grid gap-5");

        const addressCard = el("section", "lc-card lc-card-body grid gap-3", "", { "aria-labelledby": "address-title" });
        const head = el("div", "flex flex-wrap items-center justify-between gap-3");
        head.append(el("h2", "lc-section-title", "Alamat pengiriman", { id: "address-title" }));
        const add = button("Tambah Alamat", "secondary", { size: "sm", icon: "plus" });
        add.addEventListener("click", async () => {
            const saved = await openAddressForm(this.#addresses);
            if (saved) {
                this.#selected = saved.id;
                await this.#load();
            }
        });
        head.append(add);
        addressCard.append(head);
        if (!addresses.length) {
            addressCard.append(el("p", "text-[14px] text-[#5B6661]", "Belum ada alamat. Tambahkan alamat untuk melanjutkan."));
        } else {
            const group = el("div", "grid gap-2.5", "", { role: "radiogroup", "aria-label": "Pilih alamat" });
            for (const address of addresses) {
                const option = el("label", "flex cursor-pointer items-start gap-3 rounded-[16px] border border-[#E1E8DC] p-4 has-[:checked]:border-primary has-[:checked]:bg-[#E8F0E2]");
                const radio = el("input", "mt-1 h-5 w-5 accent-[#3A7D44]", "", { type: "radio", name: "address", value: address.id });
                radio.checked = address.id === this.#selected;
                radio.addEventListener("change", () => { this.#selected = address.id; });
                const text = el("span", "grid gap-0.5 text-[14px]");
                text.append(el("strong", "text-ink", `${address.label} · ${address.recipient} (${address.phone})`), el("span", "text-[#5B6661] [overflow-wrap:anywhere]", `${address.full_address}, ${address.city}`));
                option.append(radio, text);
                group.append(option);
            }
            addressCard.append(group);
        }
        column.append(addressCard);

        const groups = new Map();
        for (const item of items) {
            if (!groups.has(item.sellerId)) groups.set(item.sellerId, { shop: item.shopName, items: [] });
            groups.get(item.sellerId).items.push(item);
        }
        for (const group of groups.values()) {
            const card = el("section", "lc-card overflow-hidden");
            const title = el("div", "flex items-center gap-2 border-b border-[#E1E8DC] px-5 py-3.5 text-[14px] font-bold text-ink");
            title.append(icon("shop", "h-4 w-4 text-[#2F6A38]"), document.createTextNode(group.shop));
            card.append(title);
            for (const item of group.items) {
                const row = el("div", "flex items-center justify-between gap-3 border-b border-[#E1E8DC] px-5 py-3 text-[14px] last:border-b-0");
                row.append(el("span", "min-w-0 text-ink [overflow-wrap:anywhere]", `${item.name} × ${item.qty}`), el("strong", "shrink-0", rupiah(item.price * item.qty)));
                card.append(row);
            }
            const shipping = el("div", "flex justify-between bg-paper px-5 py-2.5 text-[13px] text-[#5B6661]");
            shipping.append(el("span", "", "Ongkir (flat)"), el("span", "", rupiah(SHIPPING_PER_SHOP)));
            card.append(shipping);
            column.append(card);
        }
        return column;
    }

    #summary(items) {
        const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
        const shops = new Set(items.map((item) => item.sellerId)).size;
        const box = el("aside", "lc-card lc-card-body sticky top-[92px] grid gap-3 lg-down:static", "", { "aria-label": "Ringkasan pembayaran" });
        box.append(el("h2", "lc-section-title", "Ringkasan pembayaran"));
        for (const [label, value] of [["Subtotal", rupiah(subtotal)], [`Ongkir ${shops} toko`, rupiah(shops * SHIPPING_PER_SHOP)]]) {
            const row = el("p", "flex justify-between text-[14px] text-[#5B6661]");
            row.append(el("span", "", label), el("span", "", value));
            box.append(row);
        }
        const total = el("p", "flex items-end justify-between border-t border-[#E1E8DC] pt-4 font-bold text-ink");
        total.append(el("span", "", "Total"), el("span", "font-serif text-[34px] font-normal leading-none text-teal", rupiah(subtotal + shops * SHIPPING_PER_SHOP)));
        const status = el("p", "rounded-[10px] bg-[#FBEDEC] px-3 py-2.5 text-[13px] font-semibold text-[#8F342F] empty:hidden", "", { role: "alert" });
        const submit = button("Buat Pesanan", "primary", { icon: "check" });
        submit.addEventListener("click", () => this.#submit(submit, status));
        box.append(total, el("p", "text-[12px] leading-[1.5] text-[#5B6661]", "Setelah pesanan dibuat, bayar dalam 24 jam dari halaman Pesanan Saya. Pembayaran disimulasikan."), status, submit);
        return box;
    }

    async #submit(control, status) {
        status.textContent = "";
        if (!this.#selected) {
            status.textContent = "Pilih atau tambahkan alamat pengiriman dulu.";
            return;
        }
        control.disabled = true;
        try {
            const orders = await this.#orders.checkout(this.#selected); // POST /rest/v1/rpc/checkout
            window.dispatchEvent(new CustomEvent("letcycle:cart-updated"));
            Flash.set(`${orders.length} pesanan dibuat. Selesaikan pembayaran sebelum batas waktu.`);
            window.location.assign(ORDERS_URL);
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            status.textContent = error.message;
            control.disabled = false;
        }
    }
}

new CheckoutPage().init();
