import { ApiClient } from "../core/ApiClient.js";
import { SupabaseClient } from "./SupabaseClient.js";

/** Label sama dengan aplikasi mobile. */
export const SHIPMENT_STATUS = Object.freeze({
    ready: { label: "Menunggu kurir", tone: "yellow" },
    assigned: { label: "Kurir menuju penjual", tone: "teal" },
    picked_up: { label: "Dijemput kurir", tone: "teal" },
    in_transit: { label: "Dalam perjalanan", tone: "teal" },
    out_for_delivery: { label: "Sedang diantar", tone: "teal" },
    delivered: { label: "Terkirim", tone: "green" },
    failed: { label: "Pengantaran tertunda", tone: "yellow" },
    external: { label: "Dikirim ekspedisi", tone: "teal" },
});

/** Posisi truk (%) di garis perjalanan: gambaran tahap pengiriman, bukan lokasi GPS. */
export const TRUCK_PROGRESS = Object.freeze({
    ready: 0, assigned: 8, picked_up: 15, in_transit: 60, out_for_delivery: 85, delivered: 100, failed: 85,
});

const COLUMNS = "id,kind,tracking_number,status,courier_name,external_courier,external_tracking,"
    + "origin_city_code,destination_city_code,current_city_code,estimated_arrival,delivered_at";

/** Pengiriman pesanan (RLS: pembeli, penjual, kurir yang bertugas, admin). Status diubah lewat CourierService. */
export class ShipmentService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    /** Pengiriman satu pesanan, atau null bila paket belum disiapkan. */
    async forOrder(orderId) {
        const [row] = await this.#api.get("shipments", { query: { select: COLUMNS, order_id: `eq.${orderId}` } });
        return row ? ShipmentService.#toShipment(row) : null;
    }

    /** Pengiriman toko ini yang belum sampai dan paling baru berubah, beserta barangnya; null bila tidak ada. */
    async latestForSeller(sellerId) {
        const [row] = await this.#api.get("shipments", {
            query: {
                select: `${COLUMNS},order_id,orders!inner(seller_id,status,order_items(name_snapshot,qty))`,
                "orders.seller_id": `eq.${sellerId}`, "orders.status": "in.(packed,shipped)",
                status: "neq.delivered", order: "updated_at.desc", limit: 1,
            },
        });
        if (!row) return null;
        const items = (row.orders?.order_items ?? []).map((item) => ({ name: item.name_snapshot, qty: item.qty }));
        return { ...ShipmentService.#toShipment(row), orderId: row.order_id, items };
    }

    static #toShipment(row) {
        const external = row.kind === "external";
        return {
            id: row.id,
            external,
            status: row.status,
            chip: external && row.status !== "delivered" ? "external" : row.status,
            trackingNumber: (external && row.external_tracking) || row.tracking_number,
            courier: external ? row.external_courier : row.courier_name,
            originCode: row.origin_city_code,
            destinationCode: row.destination_city_code,
            currentCode: row.current_city_code,
            estimatedArrival: row.estimated_arrival,
            deliveredAt: row.delivered_at,
        };
    }

    /** Admin (CSV): nomor pelacakan LetCycle per id pesanan, mulai dari yang terbaru. */
    async trackingNumbers(limit = 1000) {
        const rows = await this.#api.get("shipments", { query: { select: "order_id,tracking_number", order: "id.desc", limit } });
        return new Map(rows.map((row) => [row.order_id, row.tracking_number]));
    }

    /** Penjual: paket sudah dikemas; semua kurir aktif diberi tahu. Mengembalikan nomor pelacakan LCX-... */
    async markReady(orderId) {
        const data = await this.#api.post("rpc/mark_ready_for_pickup", { p_order_id: orderId });
        return (Array.isArray(data) ? data[0] : data).tracking_number;
    }

    /** Riwayat perjalanan, terbaru di atas. */
    async events(shipmentId) {
        return this.#api.get("shipment_events", {
            query: { select: "id,title,description,city_code,is_major,created_at", shipment_id: `eq.${shipmentId}`, order: "created_at.desc,id.desc" },
        });
    }

    /** Realtime (mengikuti RLS); mengembalikan fungsi untuk berhenti. */
    async subscribe(orderId, shipmentId, onChange) {
        const client = await SupabaseClient.get();
        const channel = client.channel(`shipment-${orderId}-${Date.now()}`)
            .on("postgres_changes", { event: "*", schema: "public", table: "shipments", filter: `order_id=eq.${orderId}` }, onChange);
        if (shipmentId) {
            channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "shipment_events", filter: `shipment_id=eq.${shipmentId}` }, onChange);
        }
        channel.subscribe();
        return () => client.removeChannel(channel);
    }
}
