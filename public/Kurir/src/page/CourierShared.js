import { CourierService } from "../../../Dashboard/src/services/CourierService.js";
import { sandboxRibbon } from "../../../shared/components/SandboxRibbon.js";
import { PageKit } from "../../../shared/layout/PageKit.js";
import { linkButton } from "../../../shared/utils/dom.js";
import { number } from "../../../shared/utils/format.js";

export const TASKS_URL = new URL("../../index.html", import.meta.url).href;
export const taskUrl = (id) => new URL(`../../tugas.html?id=${id}`, import.meta.url).href;
const ACCOUNT_URL = new URL("../../../Account/akun.html", import.meta.url).href;

/**
 * Pintu masuk halaman kurir: tamu -> login; bukan kurir aktif atau bukan mode uji -> pesan dan tombol kembali.
 * @returns {Promise<boolean>} true bila isi halaman boleh dimuat
 */
export async function openCourierPage(kit, courier = new CourierService()) {
    if (!(await kit.start({ access: "auth", section: "account", active: "courier" }))) return false;
    return check(kit, courier);
}

async function check(kit, courier) {
    kit.body.replaceChildren(PageKit.loading(2));
    let access;
    try {
        access = await courier.access();
    } catch (error) {
        if (await kit.guard.handleApiError(error)) return false;
        return new Promise((resolve) => {
            kit.body.replaceChildren(PageKit.error(error.message, () => resolve(check(kit, courier))));
        });
    }
    if (!access.allowed) {
        const back = linkButton("Kembali ke Akun Saya", ACCOUNT_URL, "primary");
        kit.body.replaceChildren(access.courier
            ? PageKit.empty("Mode Kurir di web sedang tidak tersedia.", "Halaman ini hanya untuk uji coba saat pembayaran dalam mode uji. Kerjakan tugasmu di aplikasi mobile LetCycle.", back)
            : PageKit.empty("Akun kamu bukan kurir aktif LetCycle.", "Hubungi admin untuk didaftarkan sebagai kurir.", back));
        return false;
    }
    kit.body.replaceChildren(sandboxRibbon("MODE UJI: halaman ini untuk mencoba alur pengiriman"));
    return true;
}

/** "± 90 km garis lurus · 2 barang · 3 kg" */
export function taskMeta(task) {
    return [
        task.distanceKm === null ? "" : `± ${number(task.distanceKm)} km garis lurus`,
        `${number(task.itemCount)} barang`,
        task.weightKg ? `${number(task.weightKg)} kg` : "",
    ].filter(Boolean).join(" · ");
}
