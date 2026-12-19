import { ApiClient, ApiError } from "../core/ApiClient.js";
import { AuthService } from "./AuthService.js";

/** JWT yang bentuknya benar (header.payload.signature) tetapi tanda tangannya palsu. */
const FAKE_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwYWxzdSIsInJvbGUiOiJhdXRoZW50aWNhdGVkIn0.dGFuZGEtdGFuZ2FuLXBhbHN1";
const PRODUCT_COLUMNS = "id,name,category_id,price,stock,status,seller_id,created_at";
/** Header yang memang boleh dibaca JavaScript (CORS-safelisted atau ada di Access-Control-Expose-Headers). */
const READABLE_HEADERS = ["content-type", "content-range", "location", "access-control-allow-origin"];

/** Hasil satu skenario demo, siap ditampilkan halaman api-test.html. */
export class DemoResult {
    constructor({ title, method = "", url = "", status = null, requestHeaders = {}, responseHeaders = {}, body = null, message = "", explanation = "" }) {
        Object.assign(this, { title, method, url, status, requestHeaders, responseHeaders, body, message, explanation });
        Object.freeze(this);
    }

    get ok() {
        return this.status !== null && this.status >= 200 && this.status < 300;
    }
}

/**
 * Skenario uji CORS dan JWT untuk halaman demo api-test.html.
 * Sengaja memakai ApiClient.request() agar status, header, dan body mentah terlihat
 * seperti saat menguji Laravel API dengan Postman.
 */
export class ApiDemoService {
    #api;
    #authService;
    #lastTestProductId = null;
    #categoryId = null;

    constructor(api = new ApiClient(), authService = new AuthService()) {
        this.#api = api;
        this.#authService = authService;
    }

    /** Origin halaman dan origin API: beda skema/host/port berarti cross-origin dan CORS berlaku. */
    origins() {
        const frontend = window.location.origin;
        const api = new URL(this.#api.baseUrl).origin;
        return {
            frontend,
            api,
            sameOrigin: frontend === api,
            // Dibuka langsung sebagai file:// -> origin "null"; ES Modules diblokir browser.
            isFileProtocol: window.location.protocol === "file:",
        };
    }

    async currentUser() {
        try {
            return await this.#authService.getUser();
        } catch {
            return null;
        }
    }

    /** GET produk tanpa syarat login (data publik). */
    getProducts() {
        return this.#run("GET produk (data publik)", () => this.#api.request("GET", "products", {
            query: { select: PRODUCT_COLUMNS, order: "created_at.desc", limit: 5 },
        }), (status) => (status === 200
            ? "200 OK. SELECT dibuka untuk semua orang oleh policy RLS \"products: semua boleh melihat\". "
              + "JavaScript boleh membaca respons ini karena server mengirim Access-Control-Allow-Origin yang cocok dengan origin halaman ini."
            : ""));
    }

    /** POST tanpa header Authorization: Supabase memperlakukan kita sebagai tamu (role anon). */
    postWithoutToken() {
        return this.#run("POST produk TANPA token", async () => this.#api.request("POST", "products", {
            body: await this.#demoProduct(),
            headers: { Prefer: "return=representation" },
            token: null,
        }), (status) => (status === 401 || status === 403
            ? `${status}: ditolak. Tanpa token, Supabase memakai role anon yang tidak punya izin INSERT `
              + "(setara 401 Unauthenticated dari middleware auth:api di Laravel)."
            : ""));
    }

    /** POST dengan access_token dari session login: harus 201 Created. */
    async postWithToken() {
        if (!(await this.currentUser())) {
            return new DemoResult({
                title: "POST produk DENGAN token",
                message: "Belum masuk, jadi belum ada token. Masuk dulu lewat halaman Masuk, lalu coba lagi.",
            });
        }
        const result = await this.#run("POST produk DENGAN token", async () => this.#api.request("POST", "products", {
            body: await this.#demoProduct(),
            query: { select: PRODUCT_COLUMNS },
            headers: { Prefer: "return=representation" },
        }), (status) => {
            if (status === 201) {
                return "201 Created. Header Authorization: Bearer <access_token> membuat Supabase mengenali kita (auth.uid()), "
                    + "seller_id terisi otomatis, dan policy INSERT mengizinkan karena seller_id = auth.uid() dan toko aktif. "
                    + "Produk uji disimpan sebagai draft sehingga tidak tampil di Marketplace.";
            }
            if (status === 403) {
                return "403: token sah, tetapi policy INSERT hanya mengizinkan penjual dengan toko aktif. "
                    + "Buka toko dulu lewat menu Toko Saya, lalu coba lagi.";
            }
            return "";
        });
        const created = Array.isArray(result.body) ? result.body[0] : null;
        if (result.status === 201 && Number.isInteger(created?.id)) this.#lastTestProductId = created.id;
        return result;
    }

    /** POST dengan token rusak: server menolak sebelum menyentuh database. */
    postWithFakeToken() {
        return this.#run("POST dengan token PALSU", async () => this.#api.request("POST", "products", {
            body: await this.#demoProduct(),
            headers: { Prefer: "return=representation" },
            token: FAKE_JWT,
        }), (status) => (status === 401
            ? "401: tanda tangan JWT tidak cocok dengan kunci Supabase (kode PGRST301), "
              + "setara pesan \"Token is invalid.\" di JWT Laravel Week 11."
            : ""));
    }

    /** PATCH produk yang bukan milik kita. */
    patchOthersProduct() {
        return this.#againstOthersProduct("PATCH produk milik orang lain", (id) => this.#api.request("PATCH", "products", {
            query: { id: `eq.${id}`, select: PRODUCT_COLUMNS },
            body: { price: 1 },
            headers: { Prefer: "return=representation" },
        }));
    }

    /** DELETE produk yang bukan milik kita. */
    deleteOthersProduct() {
        return this.#againstOthersProduct("DELETE produk milik orang lain", (id) => this.#api.request("DELETE", "products", {
            query: { id: `eq.${id}`, select: PRODUCT_COLUMNS },
            headers: { Prefer: "return=representation" },
        }));
    }

    /**
     * Pengguna biasa memanggil fungsi khusus admin (POST /rest/v1/rpc/admin_list_users).
     * Padanan Laravel: route di balik middleware role:admin -> 403 Forbidden.
     */
    adminDataAsUser() {
        return this.#run("Akses data admin (user biasa)", () => this.#api.request("POST", "rpc/admin_list_users", {
            body: { p_search: "" },
        }), (status, body) => {
            if (status === 401 || status === 403) {
                return `${status}: fungsi admin_list_users memeriksa is_admin() dari app_metadata.role di JWT. `
                    + "Role user (atau tamu) ditolak, jadi daftar email pengguna tidak bocor.";
            }
            if (status === 200 && Array.isArray(body)) {
                return "200: akun ini ber-role admin (app_metadata.role = admin), jadi daftar pengguna boleh dibaca.";
            }
            return "";
        });
    }

    /** Membersihkan produk uji terakhir yang dibuat tombol "POST dengan token". */
    deleteLastTestProduct() {
        if (this.#lastTestProductId === null) {
            return Promise.resolve(new DemoResult({
                title: "DELETE produk uji milik sendiri",
                message: "Belum ada produk uji. Jalankan \"POST dengan token\" lebih dulu.",
            }));
        }
        const id = this.#lastTestProductId;
        return this.#run("DELETE produk uji milik sendiri", () => this.#api.request("DELETE", "products", {
            query: { id: `eq.${id}`, select: PRODUCT_COLUMNS },
            headers: { Prefer: "return=representation" },
        }), (status, body) => {
            if (status === 200 && Array.isArray(body) && body.length === 1) {
                this.#lastTestProductId = null;
                return "200 OK, 1 baris terhapus: kita pemilik produk ini, jadi policy DELETE mengizinkan.";
            }
            return "";
        });
    }

    /**
     * Sengaja memanggil situs yang TIDAK mengizinkan CORS untuk origin kita.
     * Galatnya dibuat browser, bukan server.
     */
    async corsFailureExample(url = "https://example.com/") {
        const title = "Contoh CORS gagal";
        try {
            const response = await fetch(url, { method: "GET" });
            return new DemoResult({
                title,
                method: "GET",
                url,
                status: response.status,
                message: "Tidak terduga: server ini ternyata mengizinkan CORS untuk origin halaman ini.",
            });
        } catch (error) {
            return new DemoResult({
                title,
                method: "GET",
                url,
                message: `${error.name}: ${error.message}`,
                explanation: "Galat ini dibuat BROWSER, bukan server. Server example.com mungkin sudah menerima dan membalas request, "
                    + "tetapi balasannya tidak memuat header Access-Control-Allow-Origin untuk origin halaman ini, "
                    + "jadi browser menolak menyerahkan respons ke JavaScript. Pesan lengkapnya (\"blocked by CORS policy\") "
                    + "hanya muncul di Console, dan JavaScript tidak bisa membedakannya dari jaringan putus. "
                    + "Solusinya selalu di sisi server: mengizinkan origin kita (di Laravel lewat config/cors.php).",
            });
        }
    }

    async #againstOthersProduct(title, send) {
        const user = await this.currentUser();
        // NULL tidak tertangkap oleh neq, jadi produk contoh (seller_id NULL) ikut dicari dengan or=(...).
        const query = { select: "id,name,seller_id", order: "created_at.desc", limit: 1 };
        if (user) query.or = `(seller_id.is.null,seller_id.neq.${user.id})`;

        let target;
        try {
            [target] = await this.#api.get("products", { query });
        } catch (error) {
            return ApiDemoService.#fromError(title, error);
        }
        if (!target) {
            return new DemoResult({ title, message: "Tidak ada produk milik orang lain untuk diuji." });
        }

        return this.#run(`${title} (id ${target.id}: ${target.name})`, () => send(target.id), (status, body) => {
            if (status === 200 && Array.isArray(body) && body.length === 0) {
                return "200 OK tetapi array kosong: 0 baris berubah. RLS menyaring baris yang bukan milik kita "
                    + "SEBELUM perintah dijalankan, sehingga tidak ada galat namun juga tidak ada data yang tersentuh.";
            }
            if (status === 401) {
                return "401: belum masuk, sehingga role anon bahkan tidak punya izin mengirim perintah ini.";
            }
            return "";
        });
    }

    async #run(title, send, explain) {
        try {
            const response = await send();
            return new DemoResult({
                title,
                method: response.method,
                url: response.url,
                status: response.status,
                requestHeaders: response.requestHeaders,
                responseHeaders: ApiDemoService.#readableHeaders(response.headers),
                body: response.data,
                explanation: explain(response.status, response.data),
            });
        } catch (error) {
            const result = ApiDemoService.#fromError(title, error);
            const explanation = explain(result.status, result.body);
            return explanation ? new DemoResult({ ...result, explanation }) : result;
        }
    }

    static #fromError(title, error) {
        if (!(error instanceof ApiError)) {
            return new DemoResult({ title, message: error?.message ?? "Terjadi kesalahan." });
        }
        return new DemoResult({
            title,
            method: error.request?.method ?? "",
            url: error.request?.url ?? "",
            status: error.status || null,
            requestHeaders: error.request?.headers ?? {},
            body: error.details,
            message: error.message,
        });
    }

    /** Hanya header yang boleh dibaca JavaScript; sisanya hanya terlihat di tab Network DevTools. */
    static #readableHeaders(headers) {
        return Object.fromEntries(READABLE_HEADERS.map((name) => [name, headers.get(name)]));
    }

    /** Badan POST contoh; category_id diambil dari kategori "hiasan" (seed.sql). */
    async #demoProduct() {
        this.#categoryId ??= await this.#api
            .get("product_categories", { query: { select: "id", slug: "eq.hiasan" } })
            .then((rows) => rows?.[0]?.id ?? 1)
            .catch(() => 1);
        const time = new Date().toLocaleTimeString("id-ID");
        return {
            name: `Produk Uji API ${time}`,
            description: "Dibuat dari api-test.html untuk demo POST.",
            category_id: this.#categoryId,
            price: 1000,
            stock: 1,
            status: "draft", // draft: tidak tampil di Marketplace
        };
    }
}
