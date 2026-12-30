import { OrderService } from "../../../Dashboard/src/services/OrderService.js";
import { PaymentService } from "../../../Dashboard/src/services/PaymentService.js";
import { sandboxRibbon } from "../../../shared/components/SandboxRibbon.js";
import { toast } from "../../../shared/components/ToastComponent.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { copyText } from "../../../shared/utils/clipboard.js";
import { button, el, icon, linkButton, withBusy } from "../../../shared/utils/dom.js";
import { formatDateTime, rupiah } from "../../../shared/utils/format.js";

const POLL_MS = 5000;
const ORDERS_URL = new URL("../../pesanan.html", import.meta.url).href;
const UNPAID_URL = `${ORDERS_URL}?tab=unpaid`;
/** Tempat "membayar" QR uji; hanya ditautkan dalam mode uji. */
const SIMULATOR_URL = "https://simulator.sandbox.midtrans.com/v2/qris/index";
const MARKETPLACE_URL = new URL("../../../Marketplace/index.html", import.meta.url).href;
const STEPS = [
    "Buka aplikasi e-wallet atau m-banking yang mendukung QRIS.",
    "Pindai kode QR di halaman ini.",
    "Pastikan nominalnya sama, lalu konfirmasi pembayaran.",
    "Tetap di halaman ini: status berubah otomatis setelah pembayaran diterima.",
];

const countdown = (ms) => {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * Bayar satu pesanan dengan QRIS. QR dibuat Edge Function, dan lunas ditetapkan server;
 * halaman ini hanya menampilkan lalu mendengarkan (Realtime + cek database berkala).
 */
class PaymentPage {
    #kit = new PageKit();
    #orders = new OrderService();
    #payments = new PaymentService();
    #id = Number(new URLSearchParams(window.location.search).get("id"));
    #order = null;
    #qris = null;
    #paymentStatus = null;
    #refreshing = false;
    #ribbon = el("div", "grid empty:hidden");
    #content = el("div", "grid gap-5");
    #qrBox = el("div", "grid aspect-square w-full max-w-[300px] place-items-center overflow-hidden rounded-[16px] border border-[#E1E8DC] bg-white p-3");
    #timer = el("p", "text-[14px] font-bold text-teal empty:hidden");
    #qrActions = el("div", "flex flex-wrap justify-center gap-2 empty:hidden");
    #clock = 0;
    #poll = 0;
    #unsubscribe = null;

    async init() {
        if (!(await this.#kit.start({ access: "auth", section: "account", active: "orders" }))) return;
        this.#kit.body.append(this.#ribbon, this.#content);
        window.addEventListener("pagehide", () => this.#stop());
        window.addEventListener("pageshow", (event) => event.persisted && window.location.reload()); // kembali lewat tombol Back
        await this.#load();
    }

    async #load() {
        this.#content.replaceChildren(PageKit.loading(2));
        try {
            const valid = Number.isInteger(this.#id) && this.#id > 0;
            this.#order = valid ? await this.#orders.findForBuyer(this.#id, this.#kit.user.id) : null;
            if (this.#order?.status === "cancelled") this.#paymentStatus = await this.#payments.latestStatus(this.#id);
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#content.replaceChildren(PageKit.error(error.message, () => this.#load()));
            return;
        }
        this.#render();
        if (this.#order?.status !== "unpaid") return;
        this.#listen();
        await this.#createQr();
    }

    #render() {
        const order = this.#order;
        if (!order) {
            this.#content.replaceChildren(PageKit.empty("Pesanan tidak ditemukan.", "Periksa kembali tautannya, atau buka dari Pesanan Saya.", linkButton("Pesanan Saya", ORDERS_URL, "primary")));
        } else if (order.status === "unpaid") {
            this.#content.replaceChildren(this.#waiting(order));
        } else {
            this.#stop();
            this.#ribbon.replaceChildren();
            this.#content.replaceChildren(order.paidAt && order.status !== "cancelled" ? this.#success(order) : this.#closed());
        }
    }

    #waiting(order) {
        const grid = el("div", "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-5 lg-down:grid-cols-1");
        const pay = el("section", "lc-card lc-card-body grid justify-items-center gap-3 text-center", "", { "aria-labelledby": "pay-amount" });
        pay.append(
            el("p", "text-[14px] text-[#5B6661]", "Total pembayaran"),
            el("p", "font-serif text-[44px] leading-none text-teal", rupiah(order.total), { id: "pay-amount" }),
            el("p", "text-[14px] text-[#5B6661] [overflow-wrap:anywhere]", `Pesanan ${order.code} · ${order.shopName}`),
            this.#qrBox, this.#timer, this.#qrActions,
        );

        const side = el("div", "grid gap-5");
        const detail = el("section", "lc-card lc-card-body grid gap-2.5", "", { "aria-label": "Rincian pembayaran" });
        detail.append(el("h2", "lc-section-title", "Rincian"));
        for (const [label, value, strong] of [
            ["Subtotal", order.subtotal], ["Ongkir", order.shippingFee], ["Biaya layanan", order.buyerFee], ["Total", order.total, true],
        ]) {
            const row = el("p", `flex justify-between gap-3 text-[14px] ${strong ? "border-t border-[#E1E8DC] pt-2.5 font-bold text-ink" : "text-[#5B6661]"}`);
            row.append(el("span", "", label), el("span", "", rupiah(value)));
            detail.append(row);
        }
        detail.append(el("p", "text-[13px] text-[#5B6661]", `Bayar sebelum ${formatDateTime(order.payDeadline)}. Lewat dari itu pesanan dibatalkan otomatis.`));

        const how = el("section", "lc-card lc-card-body grid gap-3", "", { "aria-labelledby": "how-title" });
        how.append(el("h2", "lc-section-title", "Cara membayar", { id: "how-title" }));
        const list = el("ol", "grid gap-2.5");
        STEPS.forEach((step, index) => {
            const item = el("li", "flex items-start gap-3 text-[14px] leading-[1.5] text-ink");
            item.append(el("span", "grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#E8F0E2] text-[12px] font-bold text-[#2F6A38]", index + 1, { "aria-hidden": "true" }), el("span", "", step));
            list.append(item);
        });
        how.append(list);

        const check = button("Cek status pembayaran", "primary", { icon: "check" });
        check.addEventListener("click", () => this.#checkNow(check));
        side.append(detail, how, check, linkButton("Kembali ke Pesanan Saya", UNPAID_URL));
        grid.append(pay, side);
        return grid;
    }

    // ----- Kode QR -----
    async #createQr() {
        window.clearInterval(this.#clock);
        this.#qris = null;
        this.#timer.textContent = "";
        this.#qrActions.replaceChildren();
        this.#qrBox.replaceChildren(el("p", "animate-pulse text-[14px] text-[#5B6661]", "Membuat kode QRIS...", { role: "status" }));
        try {
            this.#qris = await this.#payments.createQris(this.#id);
        } catch (error) {
            if (await this.#kit.guard.handleApiError(error)) return;
            this.#qrMessage(error.message, "Coba lagi", () => this.#createQr());
            await this.#refresh(); // mis. batas waktu lewat: pesanan sudah dibatalkan
            return;
        }
        if (this.#order.status !== "unpaid") return; // lunas saat QR sedang dibuat
        this.#showQr();
    }

    #showQr() {
        const { amount, qrUrl, sandbox } = this.#qris;
        // Nominal QR berasal dari database yang sama; bila berbeda, jangan biarkan pembeli membayar.
        if (amount !== this.#order.total) {
            this.#qrMessage("Nominal QR tidak sama dengan total pesanan. Jangan dibayar; muat ulang halaman ini.", "Muat ulang", () => window.location.reload());
            return;
        }
        const image = el("img", "h-full w-full object-contain", "", { src: qrUrl, alt: `Kode QRIS pembayaran ${rupiah(amount)}` });
        image.addEventListener("error", () => this.#qrMessage("Gambar QR gagal dimuat. Periksa koneksi internetmu.", "Muat lagi", () => this.#showQr()), { once: true });
        this.#qrBox.replaceChildren(image);
        this.#ribbon.replaceChildren(...(sandbox ? [sandboxRibbon("MODE UJI — jangan bayar dengan e-wallet asli")] : []));
        this.#qrActions.replaceChildren();
        if (sandbox) {
            const copy = button("Salin tautan QR", "secondary", { size: "sm" });
            copy.addEventListener("click", () => copyText(qrUrl)
                .then(() => toast.show("Tautan QR disalin. Tempel di Simulator QRIS Midtrans."))
                .catch(() => toast.show("Tautan belum bisa disalin.", "error")));
            const simulator = linkButton("Buka Simulator QRIS", SIMULATOR_URL, "secondary", { size: "sm" });
            simulator.target = "_blank";
            simulator.rel = "noopener noreferrer";
            this.#qrActions.append(copy, simulator);
        }
        window.clearInterval(this.#clock);
        this.#clock = window.setInterval(() => this.#tick(), 1000);
        this.#tick();
    }

    #tick() {
        const remaining = new Date(this.#qris.expiresAt).getTime() - Date.now();
        if (remaining > 0) {
            this.#timer.textContent = `Berlaku ${countdown(remaining)} lagi`;
            return;
        }
        this.#qrMessage("QR ini sudah kedaluwarsa. Buat QR baru untuk melanjutkan pembayaran.", "Buat QR baru", () => this.#createQr());
    }

    /** Mengganti gambar QR dengan pesan dan satu tombol. */
    #qrMessage(message, actionLabel, onAction) {
        window.clearInterval(this.#clock);
        this.#timer.textContent = "";
        this.#qrActions.replaceChildren();
        const box = el("div", "grid justify-items-center gap-3 p-2");
        const action = button(actionLabel, "primary", { size: "sm" });
        action.addEventListener("click", onAction);
        box.append(icon("alert", "h-8 w-8 text-[#5B6661]"), el("p", "text-[14px] leading-[1.5] text-[#5B6661]", message, { role: "alert" }), action);
        this.#qrBox.replaceChildren(box);
    }

    // ----- Status -----
    #listen() {
        this.#stop();
        this.#poll = window.setInterval(() => {
            if (!document.hidden) this.#refresh();
        }, POLL_MS);
        this.#payments.subscribe(this.#id, () => this.#refresh())
            .then((unsubscribe) => {
                if (this.#poll) this.#unsubscribe = unsubscribe;
                else unsubscribe(); // sudah lunas sebelum tersambung
            })
            .catch(() => {}); // Realtime tidak tersedia: cek berkala tetap berjalan
    }

    #stop() {
        window.clearInterval(this.#clock);
        window.clearInterval(this.#poll);
        this.#poll = 0;
        this.#unsubscribe?.();
        this.#unsubscribe = null;
    }

    /** Membaca status terbaru dari database; tampilan hanya berubah bila pesanan tidak lagi "unpaid". */
    async #refresh() {
        if (this.#refreshing || this.#order?.status !== "unpaid") return;
        this.#refreshing = true;
        try {
            const [order, paymentStatus] = await Promise.all([
                this.#orders.findForBuyer(this.#id, this.#kit.user.id),
                this.#payments.latestStatus(this.#id).catch(() => this.#paymentStatus), // status pesanan tetap terbaca
            ]);
            this.#paymentStatus = paymentStatus;
            if (order && order.status !== "unpaid") {
                this.#order = order;
                this.#render();
            }
        } catch {
            // Diam: pengecekan berikutnya, Realtime, dan tombol "Cek status" tetap tersedia.
        } finally {
            this.#refreshing = false;
        }
    }

    async #checkNow(control) {
        await withBusy(control, async () => {
            try {
                const result = await this.#payments.check(this.#id);
                await this.#refresh();
                if (this.#order.status !== "unpaid") return;
                toast.show(result.paymentStatus === "expired" || result.paymentStatus === "failed"
                    ? "QR ini tidak berlaku lagi. Buat QR baru untuk membayar."
                    : "Belum ada pembayaran masuk. Jika sudah membayar, tunggu sebentar lalu cek lagi.");
            } catch (error) {
                await this.#kit.fail(error);
            }
        }, "Mengecek...");
    }

    #success(order) {
        const card = el("section", "lc-card lc-card-body grid justify-items-center gap-3 py-12 text-center", "", { role: "status" });
        const mark = el("span", "grid h-16 w-16 place-items-center rounded-full bg-primary text-white");
        mark.append(icon("check", "h-8 w-8"));
        const actions = el("div", "mt-2 flex flex-wrap justify-center gap-2");
        actions.append(linkButton("Lihat Pesanan", `${ORDERS_URL}?tab=all`, "primary"), linkButton("Lanjut Belanja", MARKETPLACE_URL));
        card.append(mark, el("h2", "font-serif text-[36px] leading-tight text-teal", "Pembayaran berhasil"),
            el("p", "max-w-[460px] text-[14px] leading-[1.6] text-[#5B6661]", `${rupiah(order.total)} untuk pesanan ${order.code} sudah diterima. Penjual akan segera memproses pesananmu.`), actions);
        return card;
    }

    #closed() {
        return this.#paymentStatus === "refund_needed"
            ? PageKit.empty("Pembayaran masuk setelah pesanan dibatalkan.", "Admin LetCycle sudah diberi tahu untuk memproses pengembalian danamu.", linkButton("Pesanan Saya", ORDERS_URL, "primary"))
            : PageKit.empty("Pesanan ini tidak lagi menunggu pembayaran.", "Batas waktunya sudah lewat atau pesanan dibatalkan.", linkButton("Pesanan Saya", ORDERS_URL, "primary"));
    }
}

new PaymentPage().init();
