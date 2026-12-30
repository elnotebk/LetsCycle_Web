import { ApiClient, ApiError } from "../core/ApiClient.js";
import { SupabaseClient } from "./SupabaseClient.js";

let access = null;

/**
 * Mode Kurir versi uji di web. Versi utamanya ada di aplikasi mobile (CourierService di repo mobile).
 * Semua perubahan lewat RPC; tabel shipments dan orders tidak pernah ditulis langsung.
 */
export class CourierService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    /**
     * Syarat membuka Mode Kurir di web: kurir aktif DAN pembayaran masih mode uji.
     * Diperiksa sekali per halaman; ini hanya untuk tampilan, database memeriksa lagi di setiap RPC.
     * @returns {Promise<{ allowed: boolean, courier: boolean }>}
     */
    access() {
        access ??= this.#readAccess().catch((error) => {
            access = null; // gagal (mis. offline): boleh dicoba lagi
            throw error;
        });
        return access;
    }

    async #readAccess() {
        if ((await this.#rpc("is_active_courier")) !== true) return { allowed: false, courier: false };
        const [row] = await this.#api.get("app_settings", { query: { select: "payment_environment", id: "eq.1" } });
        return { allowed: row?.payment_environment === "sandbox", courier: true };
    }

    /** @param {"available"|"mine"} scope */
    async tasks(scope) {
        return (await this.#rpc("courier_tasks", { p_scope: scope })).map(CourierService.#base);
    }

    /** Detail tugas. Titik jemput, titik antar, dan isi paket hanya diteruskan bila tugas ini milik kurir yang masuk. */
    async task(id) {
        const row = await this.#rpc("courier_task", { p_shipment_id: id });
        const mine = row.mine === true;
        return {
            ...CourierService.#base(row),
            mine,
            pickup: mine ? row.pickup ?? null : null,
            dropoff: mine ? row.dropoff ?? null : null,
            items: mine ? row.items ?? [] : [],
        };
    }

    claim(id) {
        return this.#rpc("courier_claim", { p_shipment_id: id });
    }

    release(id) {
        return this.#rpc("courier_release", { p_shipment_id: id });
    }

    update(id, status, { cityCode = null, note = null } = {}) {
        return this.#rpc("courier_update", { p_shipment_id: id, p_status: status, p_city_code: cityCode, p_note: note?.trim() || null });
    }

    /** Realtime tabel shipments (mengikuti RLS); mengembalikan fungsi untuk berhenti. */
    async subscribe(onChange) {
        const client = await SupabaseClient.get();
        const channel = client.channel(`courier-shipments-${Date.now()}`)
            .on("postgres_changes", { event: "*", schema: "public", table: "shipments" }, onChange)
            .subscribe();
        return () => client.removeChannel(channel);
    }

    static #base(row) {
        return {
            id: row.id,
            trackingNumber: row.tracking_number,
            orderCode: row.order_code,
            status: row.status,
            originCode: row.origin_city_code,
            destinationCode: row.destination_city_code,
            currentCode: row.current_city_code,
            distanceKm: row.distance_km === null ? null : Number(row.distance_km),
            itemCount: row.item_count,
            weightKg: row.billable_weight_kg === null ? null : Number(row.billable_weight_kg),
            estimatedArrival: row.estimated_arrival,
            readyAt: row.ready_at,
        };
    }

    /** Fungsi kurir juga menolak dengan kode 42501 berisi pesan sendiri; pesan itu ditampilkan apa adanya. */
    async #rpc(name, body = {}) {
        try {
            return await this.#api.post(`rpc/${name}`, body);
        } catch (error) {
            const message = error?.details?.message;
            if (error?.code === "42501" && message && !/^(permission denied|new row violates)/i.test(message)) {
                throw new ApiError(message, { status: error.status, code: error.code, details: error.details, cause: error });
            }
            throw error;
        }
    }
}
