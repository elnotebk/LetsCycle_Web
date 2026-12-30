import { openAddressForm } from "../../../Account/src/page/AddressPage.js";
import { AuthGuard } from "../../../Dashboard/src/services/AuthGuard.js";
import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { SHIPPING_ZONE_LABEL, ShippingService } from "../../../Dashboard/src/services/ShippingService.js";
import { AddressService, CartService } from "../../../Dashboard/src/services/ShoppingService.js";
import { Flash } from "../../../shared/components/Flash.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { button, el, icon, linkButton, revealPage, showGuardError } from "../../../shared/utils/dom.js";
import { number, rupiah } from "../../../shared/utils/format.js";

const ORDERS_URL = new URL("../../../Account/pesanan.html?tab=unpaid", import.meta.url).href;
const PAY_URL = (orderId) => new URL(`../../../Account/bayar.html?id=${encodeURIComponent(orderId)}`, import.meta.url).href;
const kg = (value) => `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })} kg`;

/**
 * Checkout: pilih alamat -> ongkir & biaya layanan dari database -> RPC checkout() membuat satu pesanan per toko.
 * Rumus ongkirnya sama dengan yang dipakai checkout(), jadi total di sini = orders.total = nominal QRIS.
 */
class CheckoutPage {
    #guard = new AuthGuard();
    #cart = new CartService();
    #addresses = new AddressService();
    #orders = new OrderService();
    #shipping = new ShippingService();
    #selected = null;
    #items = [];
    #addressList = [];
    #divisor = null;
    #quote = { status: "loading", rows: [], message: "" };
    #quoteRun = 0;
    #reloaded = false;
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
            this.#items = items;
            this.#addressList = addresses;
            if (!addresses.some((address) => address.id === this.#selected)) {
                this.#selected = (addresses.find((address) => address.is_default) ?? addresses[0])?.id ?? null;
            }
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            this.#layout.replaceChildren(PageKit.error(error.message, () => this.#load()));
            return;
        }
        this.#shipping.settings()
            .then((settings) => { this.#divisor = settings.volumetricDivisor; })
            .catch(() => {}); // hanya untuk teks penjelasan
        await this.#loadQuote();
    }

    get #address() {
        return this.#addressList.find((address) => address.id === this.#selected) ?? null;
    }

    /** Menghitung ulang ongkir dan biaya layanan setiap alamat berganti; jawaban lama yang terlambat diabaikan. */
    async #loadQuote() {
        const run = ++this.#quoteRun;
        const address = this.#address;
        if (!address || !address.city_code) {
            this.#quote = { status: address ? "needs-city" : "no-address", rows: [], message: "" };
            this.#render();
            return;
        }
        this.#quote = { status: "loading", rows: [], message: "" };
        this.#render();
        try {
            const rows = await this.#shipping.quote(address.id);
            if (run !== this.#quoteRun) return;
            if (!this.#matchesCart(rows)) {
                // Keranjang atau harga berubah di tempat lain: muat ulang sekali, lalu serahkan ke pembeli.
                if (this.#reloaded) throw new Error("Keranjangmu berubah atau berisi produk yang sudah tidak dijual. Periksa Keranjang dulu.");
                this.#reloaded = true;
                await this.#load();
                return;
            }
            this.#reloaded = false;
            this.#quote = { status: "ready", rows, message: "" };
        } catch (error) {
            if (run !== this.#quoteRun || await this.#guard.handleApiError(error)) return;
            this.#quote = { status: "error", rows: [], message: error.message };
        }
        this.#render();
    }

    /** Toko dan subtotal dari database harus sama dengan barang yang sedang dilihat pembeli. */
    #matchesCart(rows) {
        const subtotals = new Map();
        for (const item of this.#items) subtotals.set(item.sellerId, (subtotals.get(item.sellerId) ?? 0) + item.price * item.qty);
        return rows.length === subtotals.size && rows.every((row) => subtotals.get(row.sellerId) === row.subtotal);
    }

    #render() {
        // Fokus radio alamat dipertahankan supaya pilihan bisa digeser dengan tombol panah.
        const keepFocus = document.activeElement?.name === "address";
        this.#layout.replaceChildren(this.#main(this.#items, this.#addressList), this.#summary());
        if (keepFocus) this.#layout.querySelector('input[name="address"]:checked')?.focus();
    }

    async #editAddress(address = null) {
        const saved = await openAddressForm(this.#addresses, address);
        if (!saved) return;
        this.#selected = saved.id;
        await this.#load();
    }

    #main(items, addresses) {
        const column = el("div", "grid gap-5");

        const addressCard = el("section", "lc-card lc-card-body grid gap-3", "", { "aria-labelledby": "address-title" });
        const head = el("div", "flex flex-wrap items-center justify-between gap-3");
        head.append(el("h2", "lc-section-title", "Alamat pengiriman", { id: "address-title" }));
        const add = button("Tambah Alamat", "secondary", { size: "sm", icon: "plus" });
        add.addEventListener("click", () => this.#editAddress());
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
                radio.addEventListener("change", () => {
                    this.#selected = address.id;
                    this.#loadQuote();
                });
                const text = el("span", "grid gap-0.5 text-[14px]");
                text.append(el("strong", "text-ink", `${address.label} · ${address.recipient} (${address.phone})`), el("span", "text-[#5B6661] [overflow-wrap:anywhere]", `${address.full_address}, ${address.city}`));
                if (!address.city_code) text.append(el("span", "lc-chip mt-1 w-fit bg-[#FBEFC9] text-[#7A5A00]", "Lengkapi kota"));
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
        for (const [sellerId, group] of groups) {
            const card = el("section", "lc-card overflow-hidden");
            const title = el("div", "flex items-center gap-2 border-b border-[#E1E8DC] px-5 py-3.5 text-[14px] font-bold text-ink");
            title.append(icon("shop", "h-4 w-4 text-[#2F6A38]"), document.createTextNode(group.shop));
            card.append(title);
            for (const item of group.items) {
                const row = el("div", "flex items-center justify-between gap-3 border-b border-[#E1E8DC] px-5 py-3 text-[14px] last:border-b-0");
                row.append(el("span", "min-w-0 text-ink [overflow-wrap:anywhere]", `${item.name} × ${item.qty}`), el("strong", "shrink-0", rupiah(item.price * item.qty)));
                card.append(row);
            }
            card.append(this.#shippingLine(this.#quote.rows.find((row) => row.sellerId === sellerId)));
            column.append(card);
        }
        return column;
    }

    /** Baris ongkir satu toko beserta penjelasan "Kenapa segini?". */
    #shippingLine(row) {
        const box = el("div", "grid gap-1.5 bg-paper px-5 py-3 text-[13px] text-[#5B6661]");
        if (!row) {
            const texts = { loading: "Menghitung ongkir...", "needs-city": "Lengkapi kota alamat untuk melihat ongkir.", "no-address": "Pilih alamat untuk melihat ongkir." };
            box.append(el("p", this.#quote.status === "loading" ? "animate-pulse" : "", texts[this.#quote.status] ?? "Ongkir belum bisa dihitung."));
            return box;
        }
        const weight = `${number(row.billableWeightKg)} kg`;
        const reason = el("details", "group");
        reason.append(el("summary", "inline-flex min-h-[44px] w-fit cursor-pointer items-center font-bold text-[#2F6A38] hover:underline", "Kenapa segini?"));
        const explain = el("div", "grid gap-1 pb-1 leading-[1.6]");
        explain.append(
            el("p", "", `Wilayah ${SHIPPING_ZONE_LABEL[row.zone] ?? row.zone}: ${rupiah(row.ratePerKg)} per kg.`),
            el("p", "", `Berat timbangan ${kg(row.actualWeightKg)}. Berat volume ${kg(row.volumeWeightKg)}${this.#divisor ? ` (panjang × lebar × tinggi kemasan ÷ ${number(this.#divisor)})` : ""}.`),
            el("p", "", `Dipakai yang lebih besar, dibulatkan ke atas, minimal 1 kg: ${weight}.`),
        );
        const full = row.billableWeightKg * row.ratePerKg;
        if (row.shippingFee < full) explain.append(el("p", "", "Ongkir dibatasi nilai maksimum yang diatur LetCycle."));
        reason.append(explain);
        box.append(
            el("p", "leading-[1.6] text-ink", `Ongkir · ${row.originCity} → ${row.destinationCity} · ${weight} × ${rupiah(row.ratePerKg)} = ${rupiah(row.shippingFee)}`),
            reason,
        );
        return box;
    }

    /** Total dari database; null selama angkanya belum lengkap. */
    get #totals() {
        if (this.#quote.status !== "ready") return null;
        const sum = (key) => this.#quote.rows.reduce((total, row) => total + row[key], 0);
        const [subtotal, shipping, fee] = [sum("subtotal"), sum("shippingFee"), sum("buyerFee")];
        return { subtotal, shipping, fee, total: subtotal + shipping + fee };
    }

    #summary() {
        const totals = this.#totals;
        const blocked = this.#items.some((item) => !item.available || item.qty > item.stock);
        const box = el("aside", "lc-card lc-card-body sticky top-[92px] grid gap-3 lg-down:static", "", { "aria-label": "Ringkasan pembayaran", "aria-busy": String(this.#quote.status === "loading") });
        box.append(el("h2", "lc-section-title", "Ringkasan pembayaran"));
        for (const [label, value] of [["Subtotal", totals?.subtotal], ["Ongkir", totals?.shipping], ["Biaya layanan", totals?.fee]]) {
            const row = el("p", "flex justify-between gap-3 text-[14px] text-[#5B6661]");
            row.append(el("span", "", label), el("span", "", totals ? rupiah(value) : "–"));
            box.append(row);
        }
        const total = el("p", "flex items-end justify-between gap-3 border-t border-[#E1E8DC] pt-4 font-bold text-ink");
        total.append(el("span", "", "Total"), el("span", "font-serif text-[34px] font-normal leading-none text-teal", totals ? rupiah(totals.total) : "–"));
        box.append(total, el("p", "text-[12px] leading-[1.5] text-[#5B6661]", "Bayar dengan QRIS dalam 24 jam setelah pesanan dibuat. Satu toko menjadi satu pesanan."));

        const status = el("p", "rounded-[10px] bg-[#FBEDEC] px-3 py-2.5 text-[13px] font-semibold text-[#8F342F] empty:hidden", "", { role: "alert" });
        if (blocked) status.textContent = "Ada produk yang tidak tersedia atau stoknya kurang. Sesuaikan dulu di Keranjang.";
        else if (this.#quote.status === "error") status.textContent = this.#quote.message;
        box.append(status);
        if (this.#quote.status === "error") {
            const retry = button("Hitung ulang", "secondary");
            retry.addEventListener("click", () => this.#loadQuote());
            box.append(retry);
        }
        if (this.#quote.status === "needs-city") {
            const fix = button("Lengkapi kota", "secondary", { icon: "pin" });
            fix.addEventListener("click", () => this.#editAddress(this.#address));
            box.append(el("p", "text-[13px] font-semibold text-[#7A5A00]", "Alamat ini belum memakai kota dari daftar. Lengkapi dulu agar ongkir bisa dihitung."), fix);
        }
        if (this.#quote.status === "no-address") box.append(el("p", "text-[13px] font-semibold text-[#7A5A00]", "Tambahkan alamat pengiriman dulu."));

        const submit = button("Buat Pesanan", "primary", { icon: "check" });
        submit.disabled = !totals || blocked;
        submit.addEventListener("click", () => this.#submit(submit, status, totals));
        box.append(submit);
        return box;
    }

    async #submit(control, status, totals) {
        status.textContent = "";
        control.disabled = true;
        const radios = this.#layout.querySelectorAll('input[name="address"]');
        radios.forEach((radio) => { radio.disabled = true; }); // alamat tidak berubah selama pesanan dibuat
        try {
            const orders = await this.#orders.checkout(this.#selected); // POST /rest/v1/rpc/checkout
            window.dispatchEvent(new CustomEvent("letcycle:cart-updated"));
            const charged = orders.reduce((sum, order) => sum + order.total, 0);
            if (charged !== totals.total) { // harga atau tarif berubah tepat sebelum tombol ditekan
                Flash.set(`Total berubah menjadi ${rupiah(charged)} karena harga atau tarif baru diperbarui. Periksa sebelum membayar.`, "error");
            } else {
                Flash.set(orders.length === 1 ? "Pesanan dibuat. Selesaikan pembayaran dengan QRIS." : `${orders.length} pesanan dibuat. Bayar tiap pesanan dengan QR-nya sendiri.`);
            }
            window.location.assign(orders.length === 1 ? PAY_URL(orders[0].id) : ORDERS_URL);
        } catch (error) {
            if (await this.#guard.handleApiError(error)) return;
            status.textContent = error.message;
            control.disabled = false;
            radios.forEach((radio) => { radio.disabled = false; });
        }
    }
}

new CheckoutPage().init();
