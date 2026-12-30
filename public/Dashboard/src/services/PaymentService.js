import { SUPABASE_URL } from "../config/supabase.js";
import { ApiClient, ApiError } from "../core/ApiClient.js";
import { SupabaseClient } from "./SupabaseClient.js";

const SERVICE_DOWN = "Layanan pembayaran sedang bermasalah. Silakan coba kembali.";

/**
 * Pembayaran QRIS (Midtrans). Web hanya meminta dan menampilkan: QR dibuat, dicek, dan status lunas
 * ditetapkan oleh Edge Function + database. Kunci Midtrans tidak pernah ada di browser.
 */
export class PaymentService {
    #api;
    #functions;

    constructor(api = new ApiClient(), functions = new ApiClient({ baseUrl: `${SUPABASE_URL}/functions/v1` })) {
        this.#api = api;
        this.#functions = functions;
    }

    /** Membuat QRIS, atau mengembalikan QR aktif yang belum kedaluwarsa. */
    async createQris(orderId) {
        const data = await this.#invoke("create-qris", orderId);
        return {
            amount: data.amount,
            qrUrl: data.qr_url,
            expiresAt: data.expires_at,
            sandbox: data.environment !== "production",
        };
    }

    /** Menanyakan status langsung ke Midtrans lewat server (bila notifikasi otomatis terlambat). */
    async check(orderId) {
        const data = await this.#invoke("check-payment", orderId);
        return { paymentStatus: data.payment_status, orderStatus: data.order_status };
    }

    /** Status pembayaran terbaru dari database (RLS: hanya pembeli pesanan ini). */
    async latestStatus(orderId) {
        const [row] = await this.#api.get("payments", {
            query: { select: "status", order_id: `eq.${orderId}`, order: "attempt.desc", limit: 1 },
        });
        return row?.status ?? null;
    }

    /** Mendengarkan perubahan pembayaran lewat Realtime; mengembalikan fungsi untuk berhenti. */
    async subscribe(orderId, onChange) {
        const client = await SupabaseClient.get();
        const channel = client
            .channel(`payment-${orderId}-${Date.now()}`)
            .on("postgres_changes", { event: "*", schema: "public", table: "payments", filter: `order_id=eq.${orderId}` },
                (payload) => payload.new?.status && onChange(payload.new.status))
            .subscribe();
        return () => client.removeChannel(channel);
    }

    /** Edge Function membalas galat sebagai { error: "pesan Bahasa Indonesia" }. */
    async #invoke(name, orderId) {
        try {
            return await this.#functions.post(name, { order_id: orderId });
        } catch (error) {
            const message = error.details?.error;
            if (typeof message === "string" && message) throw new ApiError(message, { status: error.status, cause: error });
            if (error.status === 404) throw new ApiError("Layanan pembayaran belum aktif. Hubungi admin LetCycle.", { status: 503, cause: error });
            if (error.status >= 500) throw new ApiError(SERVICE_DOWN, { status: error.status, cause: error });
            throw error;
        }
    }
}
