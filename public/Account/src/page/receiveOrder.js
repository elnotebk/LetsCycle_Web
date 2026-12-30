import { ConfirmDialog } from "../../../shared/components/ConfirmDialog.js";
import { toast } from "../../../shared/components/ToastComponent.js";

/** Pembeli hanya bisa mengonfirmasi pesanan yang sedang dikirim (sama dengan syarat RPC complete_order). */
export const canReceive = (order) => order.status === "shipped";

/** Konfirmasi "Pesanan Diterima" untuk Pesanan Saya dan Lacak Paket; false bila dibatalkan. */
export async function receiveOrder(orders, order) {
    const ok = await ConfirmDialog.open({ title: "Pesanan sudah diterima?", message: "Dana akan diteruskan ke penjual. Pastikan barang sudah kamu terima dengan baik.", confirmLabel: "Ya, sudah diterima", danger: false });
    if (!ok) return false;
    await orders.complete(order.id);
    toast.show("Terima kasih! Jangan lupa beri penilaian.");
    return true;
}
