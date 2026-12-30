import { STORAGE_BUCKETS } from "../../../Dashboard/src/config/supabase.js";
import { DepositService } from "../../../Dashboard/src/services/DepositService.js";
import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { ProfileService } from "../../../Dashboard/src/services/ProfileService.js";
import { AddressService } from "../../../Dashboard/src/services/ShoppingService.js";
import { StorageService } from "../../../Dashboard/src/services/StorageService.js";
import { FormValidator } from "../../../Dashboard/src/validators/FormValidator.js";
import { ImageValidator } from "../../../Dashboard/src/validators/ImageValidator.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { el, icon } from "../../../shared/utils/dom.js";
import { number, rupiah } from "../../../shared/utils/format.js";
import { countUp, rise } from "../../../shared/utils/motion.js";

const PROFILE_UPDATED = "letcycle:profile-updated";
/** Awalan username bawaan untuk akun yang mendaftar tanpa nama (make_username di database). */
const DEFAULT_USERNAME = "pengguna_letcycle_";
const RING_STEP_KG = 10;
const url = (path) => new URL(path, import.meta.url).href;
const kilograms = (value) => value.toLocaleString("id-ID", { maximumFractionDigits: 2 });
/** key = angka dari OrderService.buyerCounts; tab = tab di Pesanan Saya. */
const ORDER_TILES = [
    { key: "unpaid", tab: "unpaid", label: "Belum bayar", icon: "wallet" },
    { key: "packed", tab: "packed", label: "Dikemas", icon: "box" },
    { key: "shipped", tab: "shipped", label: "Dikirim", icon: "truck" },
    { key: "review", tab: "completed", label: "Beri ulasan", icon: "star" }, // tombol Nilai ada di tab Selesai
    { key: "returns", tab: "returns", label: "Pengembalian", icon: "undo" },
];

/** Akun Saya: pesanan, setoran bulan ini, kelengkapan akun, dan data akun + foto profil. */
export class AccountPage {
    #kit = new PageKit();
    #profiles;
    #storage;
    #avatarFile = null;
    #previewUrl = null;
    #avatarForm = document.getElementById("avatar-form");
    #profileForm = document.getElementById("profile-form");
    #checklist = el("div", "grid min-w-0 flex-1 basis-[300px]");

    constructor(profiles = new ProfileService(), storage = new StorageService()) {
        this.#profiles = profiles;
        this.#storage = storage;
    }

    async init() {
        if (!(await this.#kit.start({ access: "auth", section: "account", active: "account" }))) return;
        this.#greet();
        const orders = el("div", "min-w-0");
        const deposits = el("div", "grid min-w-0 flex-1 basis-[300px]");
        const row = el("div", "flex flex-wrap gap-5");
        row.append(deposits, this.#checklist);
        this.#kit.body.append(orders, row);
        const profileCard = document.querySelector("[data-profile-card]");
        rise(orders, deposits, this.#checklist, profileCard);

        const userId = this.#kit.user.id;
        const now = new Date();
        this.#kit.section(orders, () => new OrderService().buyerCounts(userId), (counts) => this.#orders(counts));
        this.#kit.section(deposits, () => new DepositService().summary(userId, { since: new Date(now.getFullYear(), now.getMonth(), 1) }), (summary) => this.#deposits(summary));
        this.#loadChecklist();
        await this.#initForms(profileCard);
    }

    /** Form baru bisa dipakai setelah data profil terbaca, agar data lama tidak tertimpa kolom kosong. */
    async #initForms(card) {
        document.querySelector("[data-email]").textContent = this.#kit.user.email;
        this.#showAvatar(await this.#storage.getPublicUrl(STORAGE_BUCKETS.avatars, this.#kit.user.avatarPath).catch(() => null));
        const submit = this.#profileForm.querySelector('[type="submit"]');
        submit.disabled = true;
        let profile;
        try {
            profile = await this.#profiles.getMyProfile(); // termasuk nomor HP (hanya untuk pemilik)
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            card.replaceWith(PageKit.error(error.message, () => window.location.reload()));
            return;
        }
        const fields = this.#profileForm.elements;
        fields.full_name.value = profile?.full_name ?? this.#kit.user.nama;
        fields.username.value = profile?.username ?? "";
        fields.phone.value = profile?.phone ?? "";
        submit.disabled = false;

        this.#avatarForm.elements.image.addEventListener("change", (event) => this.#pickAvatar(event.target.files[0]));
        this.#avatarForm.addEventListener("submit", (event) => this.#uploadAvatar(event));
        this.#profileForm.addEventListener("submit", (event) => this.#saveProfile(event));
    }

    #greet() {
        document.querySelector("[data-page-title]").textContent = `Halo, ${this.#kit.user.nama.split(/\s+/)[0]}`;
    }

    #orders(counts) {
        const card = el("section", "lc-card lc-card-body grid gap-4", "", { "aria-labelledby": "orders-title" });
        const head = el("div", "flex items-center justify-between gap-3");
        head.append(el("h2", "lc-section-title", "Pesanan Saya", { id: "orders-title" }),
            el("a", "inline-flex min-h-[44px] items-center text-[14px] font-bold text-[#2F6A38] hover:underline", "Lihat semua", { href: url("../../pesanan.html") }));
        const tiles = el("div", "grid grid-cols-5 gap-2 phone:grid-cols-3");
        for (const { key, tab, label, icon: iconName } of ORDER_TILES) {
            const count = counts[key];
            const tile = el("a", "grid justify-items-center gap-2 rounded-[16px] px-1 py-3 text-center hover:bg-[#F5F7F2]", "", { href: url(`../../pesanan.html?tab=${tab}`) });
            const box = el("span", `relative grid h-14 w-14 place-items-center rounded-[18px] ${count ? "bg-teal text-white" : "bg-[#E8F0E2] text-teal"}`);
            box.append(icon(iconName, "h-6 w-6"));
            if (count) box.append(el("span", "lc-badge absolute -right-1.5 -top-1.5 border-2 border-white bg-[#C0392B] [height:22px] [min-width:22px]", count > 99 ? "99+" : String(count), { "aria-hidden": "true" }));
            tile.append(box, el("span", "text-[13px] font-semibold leading-[1.3] text-ink", label));
            tile.append(el("span", "sr-only", `${count} pesanan`));
            tiles.append(tile);
        }
        card.append(head, tiles);
        return card;
    }

    #deposits({ kg, count, value }) {
        const target = (Math.floor(kg / RING_STEP_KG) + 1) * RING_STEP_KG; // kelipatan berikutnya, bukan target dari database
        const card = el("section", "relative grid content-between gap-5 overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#174A4A,#2F6A38)] p-6 text-white mobile:p-[18px]", "", { "aria-labelledby": "deposits-title" });
        const main = el("div", "flex flex-wrap items-center gap-6");

        const ring = el("div", "relative grid h-[132px] w-[132px] shrink-0 place-items-center");
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 120 120");
        svg.setAttribute("class", "absolute inset-0 -rotate-90");
        svg.setAttribute("aria-hidden", "true");
        const circle = (className, offset) => {
            const node = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            const attributes = { class: className, cx: 60, cy: 60, r: 53, fill: "none", "stroke-width": 9, pathLength: 100, "stroke-dasharray": 100, "stroke-dashoffset": offset };
            for (const [name, text] of Object.entries(attributes)) node.setAttribute(name, String(text));
            return node;
        };
        svg.append(circle("stroke-white/20", 0), circle("lc-ring stroke-lime", 100 - (kg / target) * 100));
        const middle = el("div", "relative text-center leading-none");
        const amount = el("strong", "block font-serif text-[34px] font-normal");
        countUp(amount, kg, kilograms);
        middle.append(amount, el("span", "mt-1 block text-[12px] text-white/85", "kg"));
        ring.append(svg, middle);

        const text = el("div", "grid min-w-0 flex-1 basis-[150px] gap-3");
        const facts = el("dl", "grid gap-2.5");
        for (const [label, fact] of [["Setoran selesai", `${number(count)} kali`], ["Estimasi nilai", rupiah(value)]]) {
            const line = el("div");
            line.append(el("dt", "text-[12px] text-white/85", label), el("dd", "text-[17px] font-bold leading-[1.4]", fact));
            facts.append(line);
        }
        text.append(facts, el("p", "text-[13px] text-white/85", `Menuju ${number(target)} kg`));
        main.append(ring, text);

        const add = el("a", "inline-flex min-h-[44px] w-fit items-center justify-center gap-2 rounded-full bg-lime px-5 text-[14px] font-extrabold text-teal hover:brightness-105", "", { href: url("../../setoran.html?catat=1") });
        add.append(icon("plus", "h-4 w-4"), document.createTextNode("Catat setoran"));
        card.append(el("h2", "text-[18px] font-bold", "Setoran bulan ini", { id: "deposits-title" }), main, add);
        return card;
    }

    // ----- Lengkapi akunmu -----
    #loadChecklist() {
        return this.#kit.section(this.#checklist, async () => {
            const [profile, addresses] = await Promise.all([this.#profiles.getMyProfile(), new AddressService().list()]);
            const main = addresses.find((address) => address.is_default);
            return [
                { title: "Username", done: Boolean(profile?.username) && !profile.username.startsWith(DEFAULT_USERNAME), todo: "Masih memakai username bawaan", complete: `@${profile?.username}`, action: "Ganti", field: "username" },
                { title: "Nomor HP", done: Boolean(profile?.phone?.trim()), todo: "Belum diisi", complete: profile?.phone, action: "Isi", field: "phone" },
                { title: "Alamat utama", done: Boolean(main?.city_code), todo: main ? "Kota belum dipilih dari daftar" : "Belum ada alamat utama", complete: main?.city, action: main ? "Lengkapi" : "Isi", href: url("../../alamat.html") },
            ];
        }, (items) => {
            const complete = items.every((item) => item.done);
            this.#checklist.hidden = complete;
            return complete ? null : this.#checklistCard(items);
        });
    }

    #checklistCard(items) {
        const card = el("section", "lc-card lc-card-body grid content-start gap-2", "", { "aria-labelledby": "checklist-title" });
        const head = el("div", "flex flex-wrap items-center justify-between gap-x-3 pb-1");
        head.append(el("h2", "lc-section-title", "Lengkapi akunmu", { id: "checklist-title" }), el("span", "text-[13px] font-semibold text-[#5B6661]", `${items.filter((item) => item.done).length} dari ${items.length}`), el("p", "w-full text-[13px] text-[#5B6661]", "Supaya belanja dan pengiriman lancar."));
        const list = el("ul", "grid");
        for (const item of items) {
            const row = el("li", "flex items-center gap-3 border-t border-[#E1E8DC] py-2.5");
            const mark = el("span", `grid h-7 w-7 shrink-0 place-items-center rounded-full ${item.done ? "bg-primary text-white" : "border-2 border-primary"}`);
            if (item.done) mark.append(icon("check", "h-4 w-4"));
            const text = el("div", "min-w-0 flex-1 leading-[1.4]");
            text.append(el("p", "text-[14px] font-bold text-ink", item.title), el("p", "text-[12px] text-[#5B6661] [overflow-wrap:anywhere]", item.done ? item.complete : item.todo));
            row.append(mark, text);
            if (item.done) {
                row.append(el("span", "text-[13px] font-semibold text-[#2F6A38]", "Selesai"));
            } else {
                const style = "inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-end text-[13px] font-bold text-[#2F6A38] hover:underline";
                const label = `${item.action} ${item.title.toLowerCase()}`;
                const action = item.href ? el("a", style, item.action, { href: item.href, "aria-label": label }) : el("button", style, item.action, { type: "button", "aria-label": label });
                if (item.field) action.addEventListener("click", () => this.#profileForm.elements[item.field].focus());
                row.append(action);
            }
            list.append(row);
        }
        card.append(head, list);
        return card;
    }

    // ----- Data akun -----
    /** Validasi di browser (required|image|max:2048) lalu tampilkan pratinjau sebelum dikirim. */
    #pickAvatar(file) {
        const error = ImageValidator.validate(file);
        FormValidator.renderErrors(this.#avatarForm, error ? { image: error } : {});
        const submit = this.#avatarForm.querySelector('[type="submit"]');
        if (error) {
            this.#avatarFile = null;
            submit.disabled = true;
            submit.hidden = true;
            return;
        }
        this.#avatarFile = file;
        if (this.#previewUrl) URL.revokeObjectURL(this.#previewUrl);
        this.#previewUrl = URL.createObjectURL(file);
        this.#showAvatar(this.#previewUrl);
        submit.disabled = false;
        submit.hidden = false;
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
            await this.#profiles.changeAvatar(this.#kit.user, this.#avatarFile);
            this.#avatarFile = null;
            this.#avatarForm.reset();
            submit.hidden = true;
            toast.show("Foto profil berhasil diperbarui.");
            window.dispatchEvent(new CustomEvent(PROFILE_UPDATED));
            await this.#refreshUser();
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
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
            await this.#profiles.updateProfile(this.#kit.user.id, values);
            toast.show("Data akun berhasil disimpan.");
            window.dispatchEvent(new CustomEvent(PROFILE_UPDATED));
            await this.#refreshUser();
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            if (error.status === 409) FormValidator.renderErrors(this.#profileForm, { username: error.message });
            else toast.show(error.message, "error");
        } finally {
            submit.disabled = false;
        }
    }

    /** Nama, foto, dan daftar "Lengkapi akunmu" mengikuti data terbaru. */
    async #refreshUser() {
        this.#kit.user = (await this.#kit.guard.requireAuth()) ?? this.#kit.user;
        this.#greet();
        await this.#kit.refreshSidebar();
        await this.#loadChecklist();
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
            preview.textContent = this.#kit.user.initials;
        }
    }
}

new AccountPage().init();
