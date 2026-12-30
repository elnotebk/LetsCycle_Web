import { STORAGE_BUCKETS } from "../config/supabase.js";
import { ApiClient, ApiError } from "../core/ApiClient.js";
import { StorageService } from "./StorageService.js";

const NEWS_BUCKET = "news-images";
const id = (value) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number <= 0) throw new ApiError("ID tidak valid.", { status: 422 });
    return number;
};

/** Berita lingkungan (publik membaca yang terbit; admin menulis). */
export class NewsService {
    #api;
    #storage;

    constructor(api = new ApiClient(), storage = new StorageService()) {
        this.#api = api;
        this.#storage = storage;
    }

    /** Berita terbit terbaru (publik). Admin juga melihat draf bila includeDrafts. */
    async list({ limit = 20, includeDrafts = false } = {}) {
        const query = { select: "*", order: "published_at.desc.nullsfirst,created_at.desc", limit };
        if (!includeDrafts) query.status = "eq.published";
        return this.#withCovers(await this.#api.get("news", { query }));
    }

    getBySlug(slug) {
        return this.#published({ slug: `eq.${String(slug).slice(0, 160)}` });
    }

    /** Notifikasi menyebut berita dengan id, bukan slug. */
    getById(newsId) {
        return this.#published({ id: `eq.${id(newsId)}` });
    }

    async #published(filter) {
        const rows = await this.#api.get("news", { query: { select: "*", ...filter, status: "eq.published" } });
        const [item = null] = await this.#withCovers(rows);
        return item;
    }

    /** Simpan berita; cover baru diunggah dulu, cover lama dihapus setelah berhasil (Week 12). */
    async save(values, coverFile = null, existing = null) {
        const body = { title: values.title, slug: values.slug, excerpt: values.excerpt, content: values.content, status: values.status };
        let uploaded = null;
        if (coverFile) {
            uploaded = await this.#storage.upload(NEWS_BUCKET, StorageService.buildNewsPath(coverFile), coverFile);
            body.cover_path = uploaded;
        }
        try {
            const options = { headers: { Prefer: "return=representation" } };
            const rows = existing
                ? await this.#api.patch("news", body, { ...options, query: { id: `eq.${id(existing.id)}` } })
                : await this.#api.post("news", body, options);
            if (!rows.length) throw new ApiError("Berita tidak ditemukan atau kamu tidak punya akses.", { status: 403 });
            if (uploaded && existing?.cover_path) await this.#storage.remove(NEWS_BUCKET, [existing.cover_path]).catch(() => {});
            return rows[0];
        } catch (error) {
            if (uploaded) await this.#storage.remove(NEWS_BUCKET, [uploaded]).catch(() => {});
            if (error.code === "23505") throw new ApiError("Slug sudah dipakai berita lain.", { status: 409 });
            throw error;
        }
    }

    async remove(item) {
        await this.#api.delete("news", { query: { id: `eq.${id(item.id)}` } });
        if (item.cover_path) await this.#storage.remove(NEWS_BUCKET, [item.cover_path]).catch(() => {});
    }

    async #withCovers(rows) {
        return Promise.all(rows.map(async (row) => ({
            ...row,
            coverUrl: await this.#storage.getPublicUrl(NEWS_BUCKET, row.cover_path).catch(() => null),
        })));
    }
}

/** Lokasi TPS / bank sampah. */
export class TpsService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    async list({ search = "", city = "", includeInactive = false } = {}) {
        const query = { select: "*", order: "name.asc" };
        if (!includeInactive) query.is_active = "eq.true";
        const term = String(search).replace(/[*%,()\\"]/g, " ").trim().slice(0, 60);
        if (term) query.or = `(name.ilike.*${term}*,address.ilike.*${term}*)`;
        if (city) query.city = `eq.${city}`;
        return this.#api.get("tps_locations", { query });
    }

    async save(values, existingId = null) {
        const options = { headers: { Prefer: "return=representation" } };
        const rows = existingId
            ? await this.#api.patch("tps_locations", values, { ...options, query: { id: `eq.${id(existingId)}` } })
            : await this.#api.post("tps_locations", values, options);
        if (!rows.length) throw new ApiError("Lokasi tidak ditemukan atau kamu tidak punya akses.", { status: 403 });
        return rows[0];
    }

    async remove(locationId) {
        await this.#api.delete("tps_locations", { query: { id: `eq.${id(locationId)}` } });
    }
}

/** Kategori sampah & harga per kg, serta kategori produk (tulis: admin). */
export class CatalogService {
    #api;

    constructor(api = new ApiClient()) {
        this.#api = api;
    }

    wasteCategories(includeInactive = false) {
        const query = { select: "*", order: "name.asc" };
        if (!includeInactive) query.is_active = "eq.true";
        return this.#api.get("waste_categories", { query });
    }

    productCategories() {
        return this.#api.get("product_categories", { query: { select: "*", order: "name.asc" } });
    }

    async save(table, values, existingId = null) {
        if (!["waste_categories", "product_categories"].includes(table)) throw new ApiError("Tabel tidak dikenal.", { status: 422 });
        const options = { headers: { Prefer: "return=representation" } };
        try {
            const rows = existingId
                ? await this.#api.patch(table, values, { ...options, query: { id: `eq.${id(existingId)}` } })
                : await this.#api.post(table, values, options);
            if (!rows.length) throw new ApiError("Data tidak ditemukan atau kamu tidak punya akses.", { status: 403 });
            return rows[0];
        } catch (error) {
            if (error.code === "23505") throw new ApiError("Nama atau slug sudah dipakai.", { status: 409 });
            if (error.code === "23503") throw new ApiError("Kategori masih dipakai produk, tidak bisa dihapus.", { status: 409 });
            throw error;
        }
    }

    async remove(table, existingId) {
        if (!["waste_categories", "product_categories"].includes(table)) throw new ApiError("Tabel tidak dikenal.", { status: 422 });
        try {
            await this.#api.delete(table, { query: { id: `eq.${id(existingId)}` } });
        } catch (error) {
            if (error.code === "23503") throw new ApiError("Kategori masih dipakai produk, tidak bisa dihapus.", { status: 409 });
            throw error;
        }
    }
}

export { STORAGE_BUCKETS };
