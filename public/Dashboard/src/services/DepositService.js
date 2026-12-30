import { ApiClient, ApiError } from "../core/ApiClient.js";
import { StorageService } from "./StorageService.js";

const BUCKET = "deposit-photos"; // privat: hanya dibuka lewat signed URL
const PHOTO_URL_SECONDS = 3600;
const SUMMARY_PAGE = 1000; // batas baris PostgREST per permintaan
const COLUMNS = "id,weight_kg,estimated_value,note,photo_path,status,created_at,waste_categories(name),tps_locations(name)";

export const DEPOSIT_LIMITS = Object.freeze({ minKg: 0.1, maxKg: 500, noteMax: 300 });

/**
 * Setoran sampah (tabel deposits, dipakai bersama aplikasi mobile).
 * Nilai rupiah dan alur status ditetapkan trigger deposits_guard di database.
 */
export class DepositService {
    #api;
    #storage;

    constructor(api = new ApiClient(), storage = new StorageService()) {
        this.#api = api;
        this.#storage = storage;
    }

    /** Riwayat terbaru milik pengguna; satu baris lebih diambil untuk tahu apakah masih ada sisanya. */
    async list(userId, { status = null, limit = 10 } = {}) {
        const query = { select: COLUMNS, user_id: `eq.${userId}`, order: "created_at.desc,id.desc", limit: limit + 1 };
        if (status) query.status = `eq.${status}`;
        const rows = await this.#api.get("deposits", { query });
        const page = rows.slice(0, limit);
        // Foto yang gagal dibuka tidak boleh menggagalkan daftar.
        const urls = await this.#storage.signedUrls(BUCKET, page.map((row) => row.photo_path), PHOTO_URL_SECONDS).catch(() => ({}));
        return { items: page.map((row) => DepositService.#toDeposit(row, urls)), hasMore: rows.length > limit };
    }

    /** Total dari setoran berstatus selesai saja; since (Date) membatasi pada yang selesai sejak waktu itu. */
    async summary(userId, { since = null } = {}) {
        const total = { kg: 0, count: 0, value: 0 };
        for (let offset = 0; ; offset += SUMMARY_PAGE) {
            const query = { select: "weight_kg,estimated_value", user_id: `eq.${userId}`, status: "eq.completed", order: "id.asc", limit: SUMMARY_PAGE, offset };
            if (since) query.completed_at = `gte.${since.toISOString()}`;
            const rows = await this.#api.get("deposits", { query });
            for (const row of rows) {
                total.kg += Number(row.weight_kg);
                total.value += row.estimated_value;
            }
            total.count += rows.length;
            if (rows.length < SUMMARY_PAGE) return total;
        }
    }

    /** Foto diunggah dulu; bila penyimpanan gagal, foto dihapus lagi. Nilai akhir berasal dari baris yang dikembalikan. */
    async create(userId, { categoryId, weightKg, tpsId, note }, photo = null) {
        const path = photo ? await this.#storage.upload(BUCKET, StorageService.buildDepositPath(userId, photo), photo) : null;
        try {
            const [row] = await this.#api.post("deposits",
                { waste_category_id: categoryId, weight_kg: weightKg, tps_location_id: tpsId, note: note || null, photo_path: path },
                { query: { select: COLUMNS }, headers: { Prefer: "return=representation" } });
            return DepositService.#toDeposit(row);
        } catch (error) {
            if (path) await this.#storage.remove(BUCKET, [path]).catch(() => {});
            throw error;
        }
    }

    /** Menunggu <-> selesai, atau menunggu -> batal; selain itu ditolak database. */
    async setStatus(depositId, status) {
        const rows = await this.#api.patch("deposits", { status }, {
            query: { id: `eq.${depositId}`, select: "id" }, headers: { Prefer: "return=representation" },
        });
        if (!rows.length) throw new ApiError("Setoran tidak ditemukan.", { status: 404 });
    }

    static #toDeposit(row, urls = {}) {
        return {
            id: row.id,
            category: row.waste_categories?.name ?? "Sampah",
            tps: row.tps_locations?.name ?? "",
            weightKg: Number(row.weight_kg),
            value: row.estimated_value,
            note: row.note ?? "",
            status: row.status,
            createdAt: row.created_at,
            hasPhoto: Boolean(row.photo_path),
            photoUrl: urls[row.photo_path] ?? null,
        };
    }
}
