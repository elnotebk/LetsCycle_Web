# Catatan teknis LetCycle

Dokumen ini memuat penjelasan materi kuliah serta rincian teknis yang sebelumnya ada di README. Ringkasan aplikasi, akun demo, dan cara menjalankannya ada di [README](../README.md).

- [Perjalanan materi](#perjalanan-materi)
- [Endpoint](#endpoint)
- [Catatan menjalankan aplikasi](#catatan-menjalankan-aplikasi)
- [Akun untuk testing](#akun-untuk-testing)
- [Database](#database-sqlite-dan-pindah-ke-mysql-xampp)
- [Struktur proyek](#struktur-proyek)
- [Alur kerja aplikasi](#alur-kerja-aplikasi)
- [Kelola Produk (CRUD)](#kelola-produk-crud)
- [Rincian fitur dan teknologi](#rincian-fitur-dan-teknologi)

## Perjalanan materi

Pertemuan pertama adalah perkenalan dan tidak dibahas dalam alur ini.

### HTML dan CSS

Membuat kerangka halaman dan mengatur tampilannya. Pada LetCycle, tahap ini terlihat pada halaman dashboard, lokasi penukaran, dan marketplace yang disusun dengan HTML serta diberi gaya menggunakan CSS dan Tailwind CSS.

### JavaScript dan penanganan event

Menambahkan perilaku pada halaman melalui event:

- Klik tombol, misalnya untuk menambah produk ke keranjang atau wishlist.
- Input pencarian dan filter kota untuk menyaring lokasi.
- Submit formulir daftar dan masuk.
- Klik menu untuk berpindah halaman atau menjalankan navigasi.

### API

Menghubungkan frontend dengan backend melalui permintaan API. JavaScript mengambil data lokasi dan produk serta mengirim tindakan pengguna seperti masuk, menambah item ke keranjang, dan mengubah wishlist. Respons berhasil maupun kesalahan dari server ditangani sebelum halaman diperbarui.

### PHP prosedural

Memahami alur dasar backend: PHP menerima dan memproses permintaan, lalu menghasilkan respons untuk digunakan halaman. Tahap ini menjadi dasar sebelum kode dipecah menjadi bagian-bagian yang lebih terstruktur.

### Pemrograman berorientasi objek (OOP)

Mengelompokkan data dan perilaku ke dalam class agar kode lebih terorganisasi dan mudah digunakan kembali. Di LetCycle, contohnya adalah class untuk model seperti `Product`, `User`, dan `Cart`, serta class layanan dan controller.

### Model, View, Controller (MVC)

Memisahkan tanggung jawab kode agar lebih mudah dipahami dan dikembangkan:

- **Model** merepresentasikan data dan konsep aplikasi, misalnya produk, lokasi, pengguna, keranjang, dan wishlist.
- **View** menyajikan hasil untuk pengguna atau pemanggil API. Pada backend LetCycle, `JsonView` membentuk respons JSON; tampilan halaman berada di frontend.
- **Controller** menerima permintaan, mengatur proses yang diperlukan, lalu mengirim hasil melalui view.

Dalam implementasi LetCycle, repository juga membantu memisahkan proses baca/simpan data dari controller. Dengan susunan ini, alur API menjadi lebih jelas: permintaan masuk → controller → model/repository → view JSON → frontend.

Kemudian, `backend/` buatan sendiri ini digantikan oleh Laravel (lihat di bawah). Kode lamanya masih ada di riwayat Git.

### Laravel, Database, dan CRUD

Pada tahap ini LetCycle dipindahkan ke framework **Laravel** dan data yang sebelumnya disimpan di file teks dipindahkan ke **database**. Materinya: struktur project Laravel, konfigurasi database (`.env`), Migration, Model, Eloquent ORM, dan CRUD.

Alur satu permintaan:

```text
User → Route → Controller → Model (Eloquent) → Database → View (Blade) / JSON → User
```

Contoh nyata di LetCycle:

- **Marketplace memuat produk:** browser mengirim `GET /api/products` → *route* di `routes/api.php` → `Api\ProductController@index` → model `Product` (`Product::orderBy('id')->get()`) → tabel `products` di database → hasilnya dikemas sebagai **JSON** → JavaScript menampilkan kartu produk.
- **Admin menambah produk:** form di `/admin/products/create` mengirim `POST /admin/products` → *route* di `routes/web.php` → `Admin\ProductController@store` (validasi, lalu `Product::create()`) → tabel `products` → pengguna diarahkan kembali ke daftar → *view* **Blade** `index.blade.php` dirender menjadi **HTML** dengan pesan flash.

Perbedaan sebelum dan sesudah memakai Laravel:

| Aspek | Sebelum (MVC sendiri) | Sesudah (Laravel) |
|---|---|---|
| Penyimpanan data | File `data/*.txt` dan `.runtime/*.txt` | Tabel database (SQLite, atau MySQL) |
| Struktur data | Tidak ada skema; format ditentukan kode | Migration: skema tercatat, berversi, dan bisa diulang atau dibatalkan |
| Akses data | Repository buatan sendiri: baca file, kunci file, tulis ulang | Eloquent ORM: `Product::all()`, `find()`, `where()`, `create()`, `update()`, `delete()` |
| Data awal | File dibaca setiap permintaan | Seeder mengisi database sekali |
| Router dan MVC | `backend/Core/Router`, `App`, dan controller buatan sendiri | Struktur framework: `routes/`, `app/Http/Controllers`, `app/Models` |
| Login dan sesi | Sesi PHP dan hasher buatan sendiri | Sesi dan `Auth` Laravel; password di-hash otomatis (cast `hashed`) |
| Respons | `JsonView` | `response()->json()` untuk API dan Blade untuk halaman |
| Fitur kelola data | Belum ada | CRUD Kelola Produk |

Frontend di `public/` tidak berubah: endpoint dan bentuk JSON API dipertahankan, sehingga JavaScript lama tetap berjalan.

### Controller, Routing, dan Validation

Pada tahap ini kode dirapikan mengikuti pola framework: route hanya menunjuk ke controller, input diterima lewat objek `Request`, validasi dipisah ke **Form Request**, dan data produk juga dibuka sebagai **API RESTful** dengan respons JSON dan status code yang tepat.

Alur satu permintaan:

```text
User → Route → Controller → Validation (Form Request) → Model → Eloquent → Database → Response (View/JSON) → User
```

Contoh nyata:

- **Web, admin menambah produk:** form mengirim `POST /admin/products` → route `admin.products.store` → `Admin\ProductController@store` menerima `StoreProductRequest`. Laravel menjalankan aturan validasinya **sebelum** isi method dijalankan. Jika gagal, pengguna dikembalikan ke form dengan pesan di bawah tiap field dan input lama tetap terisi (`old()`). Jika lolos, `Product::create()` menyimpan ke database, lalu redirect dengan flash message.
- **API, klien menambah produk:** `POST /api/v1/products` dengan body JSON → route `v1.products.store` → `Api\ProductController@store` menerima Form Request yang **sama**. Jika gagal, balasannya JSON `422` (bukan redirect); jika lolos, JSON `201` berisi data produk.

Route, controller, dan Form Request:

| Lapisan | Berkas |
|---|---|
| Route web | `routes/web.php` — `Route::resource('products', ...)` di grup `admin` |
| Route API | `routes/api.php` — `Route::apiResource('v1/products', ...)` |
| Controller web | `app/Http/Controllers/Admin/ProductController.php` |
| Controller API | `app/Http/Controllers/Api/ProductController.php` |
| Validasi | `app/Http/Requests/StoreProductRequest.php`, `UpdateProductRequest.php` (aturan bersama di `ProductRequest.php`) |
| Bentuk JSON | `app/Http/Resources/ProductResource.php` |

Aturan validasi produk (pesan error berbahasa Indonesia, mis. "Nama produk wajib diisi." dan "Nama produk maksimal 100 karakter."):

| Kolom | Aturan |
|---|---|
| `nama` | `required`, `string`, `max:100` |
| `kategori` | `required`, `string`, `max:50` |
| `label` | `nullable`, `string`, `max:50` |
| `harga` | `required`, `integer`, `min:0` |
| `deskripsi` | `nullable`, `string` |
| `gambar` | `nullable`, `url` (http/https) |
| `kata_kunci`, `rating`, `ulasan`, `gambar_alt` | opsional; bila kosong diberi nilai bawaan |

Pada `PATCH`, setiap aturan diberi `sometimes`, jadi klien cukup mengirim kolom yang berubah. Endpoint lama juga divalidasi lewat Form Request di `app/Http/Requests/Api/`: register dan login, `productId` pada keranjang dan wishlist (harus bilangan bulat dan produknya ada), serta `qty` opsional pada `POST /api/cart/add` (bilangan bulat 1–99, bawaan 1).

**CRUD dan HTTP method**

| Operasi | HTTP method | Web (`/admin/products`) | API (`/api/v1/products`) | Eloquent |
|---|---|---|---|---|
| Create | `POST` | `store` (form dari `create`) | `store` | `Product::create()` |
| Read | `GET` | `index`, `edit` (form) | `index`, `show` | `Product::filter()->get()`, `Product::findOrFail()` |
| Update | `PUT` / `PATCH` | `update` | `update` | `$product->update()` |
| Delete | `DELETE` | `destroy` | `destroy` | `$product->delete()` |

Browser hanya bisa mengirim `GET` dan `POST` dari form HTML, jadi form edit dan hapus memakai `@method('PUT')` dan `@method('DELETE')` (Laravel membaca field tersembunyi `_method`) bersama `@csrf`. Klien API seperti Postman mengirim method aslinya.

**Respons HTML vs JSON**

| | Web (Blade) | API (JSON) |
|---|---|---|
| Hasil sukses | Halaman HTML atau redirect + flash message | JSON `{"message": "...", "data": ...}` |
| Validasi gagal | Redirect kembali ke form, galat per field, `old()` | JSON `422` `{"message": "...", "errors": {...}}` |
| Data tidak ada | Halaman 404 | JSON `404` `{"message": "Produk tidak ditemukan."}` |
| Pelindung | Token CSRF (`@csrf`) | Token JWT di header `Authorization: Bearer` (lihat [JWT Authentication](#jwt-authentication)) |

Endpoint lama yang dipakai frontend (`/api/products`, `/api/cart`, dan seterusnya) tetap memakai format `{"ok": true, ...}` dan `{"ok": false, "pesan": "..."}` agar JavaScript di `public/` tidak berubah. Pembentukan format galat kedua keluarga endpoint ada di satu tempat: `app/Support/ApiResponse.php`.

**Status code**

| Kode | Arti | Contoh di LetCycle |
|---|---|---|
| `200 OK` | Berhasil mengambil, mengubah, atau menghapus | `GET /api/v1/products`, `PUT`, `DELETE` |
| `201 Created` | Data baru berhasil dibuat | `POST /api/v1/products` (header `Location` menunjuk ke produk baru) |
| `401 Unauthorized` | Belum login: tanpa token, atau token tidak valid | `GET /api/v1/products` tanpa header `Authorization` |
| `404 Not Found` | Data atau alamat tidak ada | `GET /api/v1/products/999999` |
| `422 Unprocessable Entity` | Data terkirim tetapi tidak lolos validasi | `POST /api/v1/products` dengan body kosong |
| `500 Internal Server Error` | Galat di server; detailnya hanya masuk log, tidak dikirim ke klien | `{"message": "Terjadi kesalahan pada server."}` |

Endpoint lama juga memakai `400` (data tidak valid), `409` (email sudah terdaftar, atau jumlah di keranjang melebihi 99), dan `429` (terlalu banyak percobaan masuk).

### JWT Authentication

**Authentication** menjawab pertanyaan "siapa kamu?" (membuktikan identitas, misalnya dengan email dan password). Ini berbeda dari *authorization* yang menjawab "kamu boleh melakukan apa?". Pada tahap ini REST API `/api/v1` diamankan dengan **JWT (JSON Web Token)**: klien login satu kali, menerima token, lalu mengirim token itu di setiap request.

**Session vs Token**

| | Session (halaman web dan endpoint `/api/*` lama) | Token JWT (REST API `/api/v1`) |
|---|---|---|
| Status login disimpan di | Server (tabel `sessions`) | Di token itu sendiri; klien yang menyimpannya |
| Yang dikirim klien | Cookie `letcycle-session` (otomatis oleh browser) | Header `Authorization: Bearer <token>` (diatur klien) |
| Cocok untuk | Browser: halaman web LetCycle | Postman, aplikasi mobile, aplikasi lain |
| Logout | Sesi dihapus di server | Token dimasukkan ke *blacklist* sampai kedaluwarsa |
| Masa berlaku | 8 jam | `JWT_TTL` (60 menit) |
| Perlindungan CSRF | Perlu (cookie dikirim otomatis); dipakai `SameSite=Strict` dan `@csrf` | Tidak perlu: token tidak dikirim otomatis oleh browser |
| Guard Laravel | `web` (driver `session`) | `api` (driver `jwt`) |

Keduanya hidup berdampingan: halaman web LetCycle tetap memakai session, sedangkan JWT hanya dipakai REST API `/api/v1`.

**Struktur JWT**

Token berupa tiga bagian yang dipisahkan titik: `header.payload.signature`, masing-masing dikodekan Base64URL.

```text
eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9 . eyJpc3MiOiJodHRw...ZSI6IkRlbW8ifQ . 3kGx...
        header                                    payload                    signature
```

| Bagian | Isi | Contoh (didekode) |
|---|---|---|
| Header | Jenis token dan algoritma tanda tangan | `{"typ": "JWT", "alg": "HS256"}` |
| Payload | Klaim: `sub` (id pengguna), `iat` (waktu dibuat), `exp` (kedaluwarsa), `nbf`, `jti` (id unik token), `iss`, dan klaim tambahan `name` | `{"sub": "1", "exp": 1764583200, "name": "Demo LetCycle", ...}` |
| Signature | `HMAC-SHA256(header + "." + payload, JWT_SECRET)` | Bukti bahwa isi token belum diubah |

Payload hanya **dikodekan, tidak dienkripsi**: siapa pun bisa membacanya (coba tempel token di jwt.io), jadi jangan menaruh password atau data rahasia di dalamnya. Yang tidak bisa dilakukan orang lain adalah mengubah payload tanpa merusak signature, karena `JWT_SECRET` hanya ada di server (berkas `.env`, tidak pernah masuk Git). Jika `JWT_SECRET` bocor, ganti dengan `php artisan jwt:secret --force`; semua token lama otomatis tidak berlaku.

**Alur**

```text
User → Login → Laravel verifikasi credential → generate JWT → Client simpan token
     → Request dengan Authorization: Bearer <token> → Auth Middleware cek token
     → Controller → Model → Database → JSON Response
```

1. Klien mengirim `POST /api/v1/auth/login` berisi email dan password.
2. `Api\V1\AuthController@login` memvalidasi input (`LoginRequest`), mencari pengguna lewat Eloquent, dan mencocokkan password dengan hash di database.
3. Jika cocok, guard `api` membuat JWT dan mengembalikannya (`access_token`, `token_type`, `expires_in`, `user`).
4. Klien menyimpan token dan menyertakannya di header setiap request berikutnya.
5. Middleware `auth:api` (di `routes/api.php`) memeriksa tanda tangan, masa berlaku, dan blacklist token. Jika sah, pengguna dikenali dan request diteruskan ke controller; jika tidak, langsung dijawab `401` JSON tanpa menyentuh controller.
6. Controller memakai model Eloquent, lalu mengirim JSON.

Rute `/api/v1/products` dan `/api/v1/auth/me|logout|refresh` dibungkus `Route::middleware('auth:api')`, jadi disebut *protected route*. Endpoint lama `GET /api/products` untuk Marketplace tetap publik.

**Arti status code**

| Kode | Arti | Contoh di LetCycle |
|---|---|---|
| `401 Unauthorized` | Identitas tidak terbukti: tidak ada token, token salah atau kedaluwarsa, atau email/password salah | `{"message": "Unauthenticated."}`, `{"message": "Token is invalid."}`, `{"message": "Token has expired."}`, `{"message": "Email atau password salah."}` |
| `422 Unprocessable Entity` | Data terkirim tetapi tidak lolos validasi | Login dengan body kosong; register dengan password kurang dari 8 karakter |
| `429 Too Many Requests` | Terlalu sering mencoba; lihat header `Retry-After` | Login lebih dari 5 kali per menit untuk email dan IP yang sama |

Pesan login sengaja **sama** untuk email yang tidak terdaftar dan password yang salah, supaya penyerang tidak bisa mengetahui email mana yang terdaftar. Pesan 401 untuk token membedakan tiga penyebab (tanpa token, kedaluwarsa, tidak valid) agar klien tahu langkah berikutnya: login ulang, atau memperbaiki token.

**Konfigurasi dan berkas**

| Berkas | Fungsi |
|---|---|
| `.env` | `JWT_SECRET` (kunci tanda tangan; bila kosong diturunkan dari `APP_KEY`, atau dibuat dengan `php artisan jwt:secret --force`) dan `JWT_TTL` (masa berlaku dalam menit) |
| `config/auth.php` | Guard `api` dengan driver `jwt`; guard `web` (session) tetap bawaan |
| `config/jwt.php` | Konfigurasi paket `php-open-source-saver/jwt-auth` (algoritma, blacklist, TTL) |
| `app/Models/User.php` | Mengimplementasikan `JWTSubject` (`getJWTIdentifier`, `getJWTCustomClaims`); password ada di `$hidden` |
| `app/Http/Controllers/Api/V1/AuthController.php` | register, login, me, logout, refresh |
| `app/Http/Requests/V1/` | `LoginRequest`, `RegisterRequest` |
| `routes/api.php` | Protected route (`auth:api`) dan throttle login |
| `bootstrap/app.php`, `app/Support/JwtFailure.php` | Mengubah galat autentikasi menjadi JSON 401 dengan pesan yang tepat |
| `tests/Feature/JwtAuthTest.php` | Tes login, token, protected route, logout, dan register |

### Supabase Auth (Fase A)

Akun pengguna web kini dikelola **Supabase Auth**. Konsepnya sama dengan JWT Laravel di atas: login menghasilkan `access_token` (JWT) dan `refresh_token`, dan setiap request membawa `Authorization: Bearer <token>`. Bedanya, server auth-nya disediakan Supabase sehingga web dan aplikasi mobile bisa memakai akun yang sama.

| Materi Laravel (JWT) | Supabase |
|---|---|
| `POST /api/v1/auth/login` → `access_token` | `supabase.auth.signInWithPassword()` → session berisi `access_token` (JWT) dan `refresh_token` |
| `POST /api/v1/auth/register` | `supabase.auth.signUp()` dengan metadata `full_name` |
| `GET /api/v1/auth/me` | `supabase.auth.getUser()` (token diverifikasi server Supabase) |
| `POST /api/v1/auth/logout` (token di-blacklist) | `supabase.auth.signOut()` (refresh token dicabut) |
| `POST /api/v1/auth/refresh` | Otomatis oleh supabase-js sebelum token kedaluwarsa |
| Menyimpan token di client | Otomatis oleh supabase-js (localStorage) |
| Header `Authorization: Bearer` | Dikirim otomatis oleh supabase-js |
| Middleware `auth:api` | **RLS policy** di database + `AuthGuard` di halaman (tamu diarahkan ke login) |
| `User::create()` saat register | Trigger `on_auth_user_created` mengisi tabel `profiles` |
| 401 Unauthorized | Pesan di halaman Masuk ("Silakan masuk terlebih dahulu..." / "Sesi Anda sudah berakhir...") |

Berkas utama:

| Berkas | Isi |
|---|---|
| `supabase/setup.sql` | Tabel `profiles`, trigger profil otomatis, RLS (semua boleh melihat; hanya pemilik boleh mengubah) |
| `public/Dashboard/src/config/supabase.js` | Satu-satunya tempat URL proyek dan publishable key |
| `public/Dashboard/src/services/SupabaseClient.js` | Membuat satu client supabase-js untuk semua halaman |
| `public/Dashboard/src/services/AuthService.js` | register, login, logout, getSession, getUser, onAuthStateChange |
| `public/Dashboard/src/services/ProfileService.js` | Membaca dan mengubah baris `profiles` |
| `public/Dashboard/src/services/AuthGuard.js` | Pelindung halaman Profil dan Jual Produk |
| `public/Dashboard/src/services/ServiceError.js` | Menerjemahkan galat Supabase ke pesan Bahasa Indonesia |
| `public/Dashboard/src/page/profile.html`, `ProfilePage.js` | Halaman Profil (ubah nama) |
| `public/Marketplace/jual.html`, `src/page/SellProductPage.js` | Halaman Jual Produk (form-nya ditambahkan di tahap upload foto) |
| `public/Marketplace/src/services/SavedProductsStore.js` | Keranjang dan favorit per akun Supabase di localStorage |
| `app/Http/Controllers/Admin/LoginController.php` | Login khusus Kelola Produk (`/admin/login`) |

Publishable key **boleh** ada di browser: ia hanya menandai aplikasi, sedangkan data dijaga RLS. Jangan pernah menaruh `service_role`/secret key di frontend.

**Langkah di Supabase Dashboard** (sekali saja):

1. **SQL Editor** → New query → tempel seluruh isi `supabase/setup.sql` → **Run**. Cek di **Table Editor** bahwa tabel `profiles` muncul dengan label RLS aktif.
2. **Authentication → Sign In / Providers → Email**: pastikan Email aktif. "Confirm email" boleh tetap aktif (pengguna memasukkan kode atau mengklik tautan di email sebelum bisa masuk).
3. **Authentication → URL Configuration**: isi **Site URL** `http://127.0.0.1:3000`, lalu tambahkan **Redirect URLs** `http://127.0.0.1:3000/**` dan `http://127.0.0.1:5500/**` (Live Server). Tanpa ini, tautan konfirmasi email tidak kembali ke LetCycle.

**Checklist uji manual Fase A:**

- [ ] Daftar akun baru → muncul halaman kode → ketik 6 digit dari email → langsung masuk. Cara lain: klik tautan di email → kembali ke halaman Masuk dan langsung masuk.
- [ ] Di Table Editor, tabel `profiles` berisi baris baru dengan `full_name` sesuai nama yang didaftarkan.
- [ ] Daftar lagi dengan email yang sama → "Email sudah terdaftar. Silakan masuk." di kolom email.
- [ ] Masuk dengan password benar → navbar menampilkan foto (atau inisial) dan nama lengkap; menu profil berisi Akun Saya, Pesanan Saya, Setoran Saya, Toko Saya, Keluar.
- [ ] Masuk dengan password salah → "Email atau password salah."
- [ ] DevTools → Application → Local Storage → kunci `sb-plnajhhocslogobtsext-auth-token` berisi `access_token`; tempel ke jwt.io untuk melihat header, payload (`sub`, `email`, `exp`, `role`), dan signature.
- [ ] Keluar → navbar kembali ke Masuk/Daftar; kunci di Local Storage terhapus.
- [ ] Dalam keadaan keluar, buka `/Marketplace/jual.html` atau `/Dashboard/src/page/profile.html` → diarahkan ke Masuk dengan pesan "Silakan masuk terlebih dahulu..."; setelah masuk, kembali ke halaman tadi.
- [ ] Buka Profil di dua tab, klik Keluar di tab pertama → tab kedua otomatis ke Masuk dengan pesan "Sesi Anda sudah berakhir...".
- [ ] Ubah nama di Profil → "Profil berhasil disimpan." dan nama di navbar ikut berubah.
- [ ] Uji RLS dari Console (dalam keadaan keluar):
      `const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm"); const sb = createClient("https://plnajhhocslogobtsext.supabase.co", "<publishable key>"); await sb.from("profiles").update({ full_name: "Peretas" }).neq("id", "00000000-0000-0000-0000-000000000000").select();`
      → hasilnya `data: []` atau galat izin; tidak ada profil yang berubah.
- [ ] Keranjang dan favorit di Marketplace tetap bisa dipakai setelah masuk, dan akun lain tidak melihat isinya.
- [ ] Dashboard, Lokasi (peta), dan tampilan Marketplace tetap berjalan; `/admin/login` → Kelola Produk tetap bisa CRUD; `php artisan test` lulus.

### CORS & API Integration (Supabase)

Frontend memanggil REST API Supabase (PostgREST) dengan `fetch()` lewat class `ApiClient`, seperti memanggil Laravel API di materi.

| Laravel API (materi) | Supabase REST |
|---|---|
| `http://localhost:8000/api/programs` | `https://plnajhhocslogobtsext.supabase.co/rest/v1/products` |
| `GET /api/programs` | `GET /rest/v1/products?select=*,profiles(full_name)&order=created_at.desc` |
| `POST /api/programs` | `POST /rest/v1/products` + header `Prefer: return=representation` → 201 |
| `PUT /api/programs/{id}` | `PATCH /rest/v1/products?id=eq.{id}` |
| `DELETE /api/programs/{id}` | `DELETE /rest/v1/products?id=eq.{id}` |
| Filter `?category=rumah&q=pot` | `?category=eq.rumah&name=ilike.*pot*` |
| `Authorization: Bearer <JWT>` | Sama: `access_token` dari session Supabase Auth |
| (tidak ada) | Header wajib `apikey: <publishable key>` |
| Respons `{ "data": [...] }` | Respons berupa **array JSON langsung** `[...]` |
| `config/cors.php` (`allowed_origins`) | Diatur server Supabase; dibuktikan di `api-test.html` |

**Mengapa harus lewat server lokal, bukan file://?** Halaman yang dibuka dengan klik ganda (`file:///C:/...`) punya origin `null`. Browser memperlakukan setiap file sebagai origin terpisah dan memblokir `<script type="module">` dari `file://` dengan aturan CORS, sehingga seluruh JavaScript LetCycle tidak jalan. Jalankan lewat `npm start` (`http://127.0.0.1:3000`) atau VS Code Live Server (`http://127.0.0.1:5500`). `api-test.html` menampilkan peringatan bila dibuka sebagai `file://`.

**Apa itu CORS di sini?** Origin halaman (`http://127.0.0.1:3000`) berbeda dengan origin API (`https://plnajhhocslogobtsext.supabase.co`), jadi request-nya *cross-origin*. Untuk request ber-header khusus (`apikey`, `Authorization`), browser lebih dulu mengirim *preflight* `OPTIONS`. Supabase menjawab dengan `Access-Control-Allow-Origin` dan `Access-Control-Allow-Headers: apikey,authorization,content-type,prefer`, sehingga browser meneruskan request aslinya dan menyerahkan respons ke JavaScript. Bila server tidak menjawab begitu (contoh: `https://example.com`), **browser** yang menolak: server tetap membalas, tetapi JavaScript hanya menerima `TypeError: Failed to fetch`. Catatan: Supabase tidak mencantumkan `Access-Control-Allow-Origin` di `Access-Control-Expose-Headers`, jadi `response.headers.get()` mengembalikan `null` untuk header itu. Nilainya dilihat di tab **Network**.

Berkas:

| Berkas | Isi |
|---|---|
| `public/Dashboard/src/core/ApiClient.js` | Pembungkus `fetch()`: `apikey`, `Content-Type`, `Authorization: Bearer`, get/post/patch/delete, pesan galat 401/403/404/409/500, log `[API] METHOD URL -> status` |
| `public/Marketplace/src/services/ProductService.js` | CRUD produk lewat `ApiClient` (list dengan filter `eq`/`ilike`, create, update, remove) |
| `public/Dashboard/src/services/StorageService.js` | URL publik gambar (`getPublicUrl`), upload, dan hapus file |
| `public/Marketplace/src/models/Product.js` | Memeriksa dan memetakan satu baris JSON PostgREST |
| `public/Marketplace/src/page/MarketplacePage.js` | State memuat / "Belum ada produk" / galat + "Coba lagi"; filter dan pencarian ke server |
| `public/api-test.html`, `Dashboard/src/page/ApiTestPage.js`, `Dashboard/src/services/ApiDemoService.js` | Halaman demo CORS & JWT (tidak ditautkan di navbar) |
| `public/assets/img/product-placeholder.svg` | Gambar pengganti bila `image_path` kosong atau gambar gagal dimuat |
| `supabase/setup.sql` (bagian Fase B) | Tabel `products` + RLS, bucket `product-images` & `avatars` (2 MB, JPG/PNG/WEBP), policy Storage per folder pengguna, 6 produk contoh |

**Langkah di Supabase Dashboard:**

1. **SQL Editor** → jalankan seluruh `supabase/setup.sql`, lalu `supabase/seed.sql` (hanya untuk proyek yang masih kosong). Cek **Table Editor**: `product_categories` berisi 5 kategori, dan **Storage** berisi bucket `product-images`, `avatars`, dan `news-images` (Public). Produk muncul setelah penjual menambahkannya (lihat bagian berikut).
2. **Authentication → URL Configuration**: **Site URL** = origin yang dipakai untuk membuka LetCycle, mis. `http://127.0.0.1:3000`. **Redirect URLs**: tambahkan `http://127.0.0.1:3000/**`, `http://127.0.0.1:5500/**`, dan `http://localhost:5500/**`. `127.0.0.1` dan `localhost` dianggap origin berbeda, jadi daftarkan keduanya bila keduanya dipakai.
3. CORS REST API tidak perlu diatur: Supabase sudah mengizinkan semua origin untuk `rest/v1`. Keamanan data dijaga RLS dan JWT, bukan CORS.

**Naskah demo (±5 menit):**

1. Buka `http://127.0.0.1:3000/api-test.html` dengan DevTools terbuka (tab Network, filter `products`). Tunjukkan bagian Origin: frontend `http://127.0.0.1:3000`, API `https://plnajhhocslogobtsext.supabase.co`, artinya cross-origin.
2. Klik **Panggil API (GET produk)** → 200. Di Network, tunjukkan request `OPTIONS` (preflight) dan `GET`, lalu header respons `Access-Control-Allow-Origin` dan request header `apikey`.
3. Klik **Contoh CORS gagal** → `TypeError: Failed to fetch`; tunjukkan pesan merah "blocked by CORS policy" di Console. Galat ini berasal dari browser.
4. Dalam keadaan belum masuk, klik **POST tanpa token** → 401.
5. Masuk lewat halaman Masuk, kembali ke `api-test.html`, klik **POST dengan token** → 201. Di Network, tunjukkan `Authorization: Bearer eyJ...` dan tempel tokennya di jwt.io.
6. Klik **Kirim dengan token palsu** → 401 (PGRST301, "token tidak valid").
7. Klik **PATCH produk orang lain** dan **DELETE produk orang lain** → 200 dengan `[]`, artinya 0 baris berubah karena RLS menyaringnya.
8. Klik **Hapus produk uji (milik sendiri)** → 200, 1 baris terhapus.
9. Buka **Marketplace**: produk tampil dari Supabase dengan nama penjual dan placeholder. Pilih kategori **Rumah** dan ketik "pot" di pencarian, lalu tunjukkan URL `category=eq.rumah&name=ilike.*pot*` di Network dan log `[API] GET ...` di Console.

**Checklist CORS & API Integration:**

| Poin | Cara membuktikan |
|---|---|
| CORS dipahami | Jelaskan langkah 2–3 naskah demo: preflight `OPTIONS`, header `Access-Control-Allow-*`, dan galat dari browser untuk example.com |
| Origin frontend dikenali | `api-test.html` bagian Origin menampilkan `window.location.origin` dan origin API beserta status cross-origin |
| Frontend dapat mengakses API | Network: `GET .../rest/v1/products` status 200, Console tidak menampilkan galat CORS |
| GET berhasil | Tombol **Panggil API** → HTTP 200; Marketplace menampilkan kartu produk |
| POST berhasil | **POST dengan token** → 201, baris baru muncul di Table Editor `products` |
| UPDATE berhasil | `ProductService.update()` mengirim `PATCH ?id=eq.N`; tombol Edit di halaman Produk Saya menyusul di Task 03 |
| DELETE berhasil | **Hapus produk uji** → 200, 1 baris terhapus dan hilang dari Table Editor |
| JSON response diproses | Body di `api-test.html` berupa array JSON; Marketplace mengubahnya menjadi kartu (`Product.fromRow`) |
| Data tampil di frontend | Marketplace menampilkan nama, kategori, harga Rupiah, gambar/placeholder, dan nama penjual |
| Login berhasil | Navbar menampilkan nama; Local Storage berisi `sb-plnajhhocslogobtsext-auth-token` |
| Bearer token digunakan | Network → request POST → Request Headers memuat `Authorization: Bearer eyJ...` |
| Protected API dapat diakses | Dengan token: POST 201; tanpa token: 401; token palsu: 401 |
| Commit dan push selesai | `git log` menampilkan commit terbaru dan GitHub menampilkan commit yang sama |

### Supabase lanjutan — Toko, upload foto, dan role admin/user

Satu akun bisa menjadi **pembeli sekaligus penjual**. Role sistem hanya dua: `admin` dan `user`, disimpan di `auth.users.raw_app_meta_data.role` (muncul di JWT sebagai `app_metadata.role`, tidak bisa diubah pengguna sendiri). Pemetaan lengkap materi Laravel → Supabase ada di [`docs/mapping-laravel-supabase.md`](mapping-laravel-supabase.md).

**Menyiapkan database:** jalankan `supabase/setup.sql` lalu `supabase/seed.sql` di SQL Editor (hanya untuk proyek yang masih kosong). Skema mencakup profil + toko, kategori, produk + foto (maks. 5), alamat, keranjang, pesanan (alur status lewat fungsi RPC), ulasan, berita, lokasi TPS, kategori sampah, dan log admin. Semua tabel memakai RLS.

**Akun demo:** daftar dua akun lewat halaman Daftar (mis. `admin@letcycle.test` dan `user@letcycle.test`), konfirmasi emailnya, lalu jadikan salah satunya admin:

```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = 'admin@letcycle.test';
```

Akun tersebut harus keluar lalu masuk lagi agar token barunya membawa role admin. Admin diarahkan ke `/AdminPanel/index.html` setelah login; user biasa ke beranda atau halaman asal (`?next=`). Folder panel admin sengaja bernama `AdminPanel`, bukan `Admin`: di Windows nama folder tidak membedakan huruf besar/kecil, sehingga folder `Admin` akan menutupi rute Laravel `/admin/login` dan `/admin/products`.

**Halaman baru:**

| Halaman | Guard | Isi |
|---|---|---|
| `Account/akun.html` | login | Akun Saya: jumlah pesanan per tab, setoran selesai bulan ini, "Lengkapi akunmu", lalu nama, username, nomor HP (hanya terlihat pemilik), upload avatar ke bucket `avatars` |
| `Seller/buka-toko.html` | login | Buka Toko sekali (nama toko, kota asal dari daftar, titik penjemputan, deskripsi → `shop_active = true`) |
| `Seller/produk.html` | toko aktif | Produk Saya: tab status, cari nama/SKU, filter kategori, paginasi, Edit, Hapus (dialog konfirmasi) |
| `Seller/tambah-produk.html`, `edit-produk.html` | toko aktif | Form produk + seret-lepas foto (maks. 5, 2 MB, JPG/PNG/WEBP), pratinjau kartu, checklist, Tampilkan / Simpan sebagai Draft |
| `AdminPanel/index.html` | role admin | Beranda panel admin (menu lengkap dibangun di fase berikutnya) |

`Marketplace/jual.html` dan `Dashboard/src/page/profile.html` kini hanya mengalihkan ke `Seller/tambah-produk.html` dan `Account/akun.html`.

**Uji di browser (upload foto dan integrasi API):**

- [ ] Akun A membuka `Seller/produk.html` sebelum buka toko → diarahkan ke Buka Toko; setelah toko dibuka → kembali ke Produk Saya.
- [ ] Tambah Produk: pilih foto 1,2 MB → lolos dengan label "Foto utama"; foto 3 MB → "… melebihi 2 MB."; file PDF → "File harus gambar JPG, PNG, atau WEBP."; tanpa foto lalu "Tampilkan" → "Foto produk wajib diunggah minimal 1."; harga kosong → "Harga wajib diisi dan harus berupa angka."
- [ ] Simpan → toast sukses di Produk Saya; file ada di Storage `product-images/<id akun>/…`, kolom `image_path` dan tabel `product_images` berisi path tersebut; produk tampil di Marketplace dengan fotonya.
- [ ] Simpan sebagai Draft → tidak tampil di Marketplace, muncul di tab Draft.
- [ ] Edit: ganti foto → foto baru terunggah, foto lama hilang dari Storage. Hapus → dialog konfirmasi → baris dan file terhapus tanpa reload halaman.
- [ ] Di Marketplace, tombol Edit/Hapus hanya muncul pada kartu produk milik akun yang sedang masuk.
- [ ] Akun Saya: unggah avatar → tampil di navbar dan sidebar; avatar lama terhapus dari bucket `avatars`.
- [ ] Akun B (bukan admin) membuka `AdminPanel/index.html` → kembali ke beranda dengan pesan "Tidak punya akses ke halaman tersebut."; akun admin → panel terbuka.
- [ ] `api-test.html`: tombol "Akses data admin (user biasa)" → 403; "PATCH/DELETE produk orang lain" → 0 baris berubah.
- [ ] Postman folder "5. Supabase": login, GET, POST tanpa token (401), token palsu (401), POST/PATCH/DELETE dengan token, RPC admin (403).

### Fitur lengkap: pembeli, penjual, admin, konten (Fase 5–8)

> **Jangan jalankan ulang `supabase/setup.sql` pada proyek yang migrasi mobile-nya sudah dijalankan**: fungsi `checkout`, `seller_balance`, `pay_order`, dan `request_withdrawal` akan kembali ke versi lama (ongkir flat dan simulasi). `setup.sql` hanya untuk proyek Supabase yang masih kosong.

Semua halaman akun memakai kerangka yang sama: navbar (menu, wishlist, keranjang, lonceng notifikasi, menu profil; ikon cari produk hanya di halaman Marketplace), sidebar berisi menu akun dan (bila toko sudah dibuka) menu toko, lalu konten. Di layar ≤900px sidebar pindah ke atas dan menunya menjadi baris yang bisa digeser; tabel lebar bisa digeser ke samping.

| Mode | Halaman | Isi |
|---|---|---|
| Pembeli | `Marketplace/produk.html?id=` | Detail produk: galeri, toko, stok, jumlah, keranjang, wishlist, ulasan |
| Pembeli | `Marketplace/keranjang.html`, `checkout.html` | Keranjang per toko (tabel `cart_items`), pilih alamat, ongkir per kg dan biaya layanan dari RPC `shipping_quote` + `buyer_fee_quote`, RPC `checkout` membuat satu pesanan per toko |
| Pembeli | `Account/bayar.html?id=` | Bayar satu pesanan dengan QRIS (Edge Function `create-qris`, `check-payment`): gambar QR, hitung mundur, status lunas otomatis lewat Realtime |
| Pembeli | `Account/pesanan.html` | Pesanan Saya: tab Semua / Belum Bayar / Dikemas / Dikirim / Selesai / Dibatalkan / Pengembalian; Bayar dengan QRIS, Batalkan, Lacak, Pesanan Diterima, Nilai, Beli Lagi, Ajukan Pengembalian |
| Pembeli | `Account/lacak.html?id=` | Lacak paket untuk pembeli dan penjual (tabel `shipments`, `shipment_events`): status dengan truk per tahap (bukan GPS), nomor pelacakan, kurir, rute, perkiraan tiba, perjalanan, rincian biaya, dan **Pesanan Diterima** untuk pembeli; diperbarui lewat Realtime |
| Pembeli | `Account/setoran.html` | Setoran Saya (tabel `deposits`, sama dengan aplikasi mobile): catat setoran, foto bukti di bucket privat `deposit-photos`, ringkasan, riwayat |
| Pembeli | `Account/wishlist.html`, `alamat.html`, `notifikasi.html` | Wishlist, alamat (kota dari daftar 119 kabupaten/kota, pin peta tidak wajib, satu alamat utama), notifikasi otomatis dari trigger database |
| Penjual | `Seller/ringkasan.html` | Kartu statistik: perlu diproses, dalam pengiriman, selesai & pendapatan bulan ini (setelah biaya admin) |
| Penjual | `Seller/pesanan-masuk.html` | Tab Perlu Diproses / Dikemas / Dikirim / Selesai / Dibatalkan / Pengembalian; **Proses Pesanan** (paid → packed), **Siap Dijemput Kurir LetCycle** (RPC `mark_ready_for_pickup`) atau **Pakai ekspedisi lain** dengan resi (packed → shipped), Lacak, Detail dengan rincian Subtotal, Biaya admin, dan Kamu terima; badge jumlah di sidebar |
| Penjual | `Seller/tambah-produk.html`, `edit-produk.html` | Form produk: foto, berat (wajib untuk produk baru), kemasan Kecil/Sedang/Besar/ukuran sendiri, penjelasan berat terhitung, dan perkiraan "kamu terima" setelah biaya admin dari `app_settings` |
| Penjual | `Seller/saldo.html`, `ulasan.html`, `pengaturan.html` | Saldo tersedia/tertahan + penarikan (Menunggu transfer / Sudah ditransfer / Ditolak; admin mentransfer manual), ulasan pembeli, pengaturan toko + kota asal dan titik penjemputan |
| Admin | `AdminPanel/index.html` | Beranda admin: perlu ditangani (penarikan & sengketa, terlama dulu), pengguna, toko, pesanan & nilai transaksi bulan ini, pendapatan bulan ini, aktivitas admin |
| Admin | `AdminPanel/pengguna.html`, `produk.html`, `pesanan.html` | Tangguhkan/aktifkan akun, turunkan/pulihkan produk (dengan alasan), setujui/tolak pengembalian |
| Admin | `AdminPanel/penarikan.html` | Tab Menunggu / Selesai, salin nomor rekening, **Sudah Ditransfer** (wajib nomor referensi) atau **Tolak** (wajib alasan); jumlah yang menunggu tampil di sidebar |
| Admin | `AdminPanel/pendapatan.html` | Biaya admin penjual, biaya layanan pembeli, total, dan pesanan selesai untuk hari ini, 7 hari, bulan ini, dan semua; ongkir dipisah |
| Admin | `AdminPanel/tarif.html` | Tiga tarif ongkir per kg, biaya admin, dan biaya layanan, dengan contoh perhitungan (RPC `admin_update_fees`) |
| Admin | `AdminPanel/kurir.html` | Cari pengguna, aktifkan/nonaktifkan kurir, jumlah tugas selesai |
| Admin | `AdminPanel/berita.html`, `tps.html`, `kategori.html` | CRUD berita (sampul ke bucket `news-images`), lokasi TPS/bank sampah, kategori produk & harga sampah per kg |
| Admin | `AdminPanel/laporan.html`, `log.html` | Ekspor CSV pesanan/produk, log aktivitas admin |
| Kurir (uji) | `Kurir/index.html` | Hanya uji coba: tab Tersedia / Tugas Saya (RPC `courier_tasks`), Realtime dan **Muat ulang**. Menu **Mode Kurir (Uji)** di sidebar akun muncul bila `is_active_courier` = true dan `app_settings.payment_environment` = `sandbox` |
| Kurir (uji) | `Kurir/tugas.html?id=` | Hanya uji coba: alamat, telepon, dan rute setelah tugas diambil; langkah pengiriman lewat RPC `courier_claim`, `courier_release`, `courier_update`. GPS langsung, kamera, dan push notification hanya di mobile |
| Publik | `News/index.html`, `detail.html`; Dashboard; Lokasi | Berita terbaru di Dashboard, Maps dari `tps_locations`, harga sampah dari `waste_categories` |

Alur status pesanan: `unpaid` → (Bayar) `paid` → (Proses Pesanan) `packed` → (dijemput Kurir LetCycle, atau resi ekspedisi lain) `shipped` → (Pesanan Diterima) `completed` → (opsional, ≤7 hari) `return_requested` → admin: `returned` / kembali `completed`. Pesanan belum dibayar lewat 24 jam dibatalkan otomatis dan stok dikembalikan. Semua perubahan status lewat fungsi RPC, sehingga tidak bisa dilompati dari browser.

### Migrasi bersama aplikasi mobile

Web dan aplikasi mobile ([LetsCycle_Mobile](https://github.com/Zundeyru/LetsCycle_Mobile)) memakai database Supabase yang **sama**. File di `supabase/migrations/` adalah **salinan dari repo mobile sebagai dokumentasi**: semuanya sudah dijalankan dari sisi mobile dan **tidak perlu dijalankan ulang**. Perubahan skema baru ditulis di repo mobile, bukan di sini.

> **Jangan jalankan ulang `supabase/setup.sql` pada proyek yang migrasi mobile-nya sudah dijalankan**: fungsi `checkout`, `seller_balance`, `pay_order`, dan `request_withdrawal` akan kembali ke versi lama (ongkir flat dan simulasi).

Yang dipakai web dari migrasi itu: tabel `cities` dan `shop_locations`, `addresses.city_code/lat/lng`, pengaturan `app_settings`, RPC `shipping_quote` dan `buyer_fee_quote`, tabel `payments`, tabel `shipments` dan `shipment_events`, tabel `deposits` dengan bucket privat `deposit-photos`, serta status penarikan baru. Kunci Midtrans hanya ada di secret Edge Function; web cukup memakai publishable key.

**Mencoba pembayaran (mode uji):** Checkout → halaman bayar menampilkan pita "MODE UJI" → **Salin tautan QR** → **Buka Simulator QRIS** ([tautan](https://simulator.sandbox.midtrans.com/v2/qris/index)) dan tempel di sana → bayar di simulator → halaman web berubah sendiri menjadi "Pembayaran berhasil". Jangan memindai QR uji dengan e-wallet asli.

**Uji di browser (Fase 5–8):**

- [ ] Akun pembeli: tambah alamat (pilih kota dari daftar) → tambah produk ke keranjang (ikon keranjang di navbar ikut bertambah) → Checkout → Buat Pesanan → halaman bayar QRIS terbuka (beberapa toko: tab Belum Bayar, satu QR per pesanan).
- [ ] Akun penjual: Pesanan Masuk menampilkan badge 1 → Proses Pesanan → Pakai ekspedisi lain (JNE, JN0098123) → pembeli mendapat notifikasi "Pesanan dikirim".
- [ ] Pembeli: Pesanan Diterima → Nilai (bintang + ulasan) → ulasan tampil di detail produk dan di Ulasan Pembeli penjual.
- [ ] Penjual: Saldo bertambah setelah pesanan selesai; Tarik Saldo melebihi saldo ditolak "Saldo tidak mencukupi."
- [ ] Pembeli: Ajukan Pengembalian → admin menyetujui di Pesanan & Sengketa → status Dikembalikan + notifikasi.
- [ ] Admin: turunkan produk → hilang dari Marketplace, penjual mendapat notifikasi; tangguhkan akun → akun itu tidak bisa checkout/menambah produk.
- [ ] Admin: tulis & terbitkan berita dengan sampul → tampil di Dashboard dan `News/`; tambah lokasi TPS → tampil di Maps.
- [ ] Admin: Penarikan → Sudah Ditransfer dengan nomor referensi → status berubah di Saldo penjual (web dan mobile); Tolak dengan alasan → saldo kembali.
- [ ] Admin: ubah tarif → ongkir di Checkout pesanan berikutnya ikut berubah; pesanan lama tetap.
- [ ] Admin: jadikan satu akun kurir → akun itu melihat menu **Mode Kurir (Uji)** di Akun Saya; akun biasa tidak.
- [ ] Penjual: Siap Dijemput Kurir LetCycle → tugas muncul di tab Tersedia → kurir: Ambil Tugas → Paket Sudah Dijemput (pesanan pembeli menjadi Dikirim) → Tiba di Kota Transit (muncul di Lacak Paket tanpa muat ulang) → Mulai Antar → Gagal Diantar → Antar Ulang → Paket Terkirim → pembeli: Pesanan Diterima → saldo penjual bertambah.
- [ ] Tugas yang diambil di web juga terlihat di Mode Kurir aplikasi mobile.
- [ ] Laporan: unduh CSV pesanan dan produk; Log Aktivitas mencatat semua aksi admin.
- [ ] Akun non-admin membuka `AdminPanel/` → kembali ke beranda dengan pesan "Tidak punya akses".

## Endpoint

API untuk frontend (prefix `/api`):

- `GET /api/locations` — mengambil lokasi, dengan filter opsional `q` dan `kota`.
- `GET /api/locations/cities` — mengambil daftar kota.
- `GET /api/products` — mengambil katalog produk.
- `POST /api/test/register`, `POST /api/test/login`, `POST /api/test/logout`, dan `GET /api/test/me` — mendaftar, masuk, keluar, dan melihat akun yang sedang masuk.
- `GET /api/cart`, `POST /api/cart/add`, dan `POST /api/cart/remove` — melihat, menambah, dan menghapus item keranjang.
- `GET /api/wishlist` dan `POST /api/wishlist/toggle` — melihat dan mengubah wishlist.

Endpoint keranjang dan wishlist membutuhkan pengguna yang sudah masuk. Respons berhasil berbentuk `{"ok": true, ...}`; galat berbentuk `{"ok": false, "pesan": "..."}`.

Halaman Kelola Produk (butuh login): `GET /admin/products`, `GET /admin/products/create`, `POST /admin/products`, `GET /admin/products/{id}/edit`, `PUT /admin/products/{id}`, dan `DELETE /admin/products/{id}`.

Untuk `POST /api/cart/add`, body `{"productId": 1}` menambah satu unit; tambahkan `"qty": 3` untuk menambah beberapa unit sekaligus (1–99).

### REST API `/api/v1` (JWT)

Format sukses `{"message": "...", "data": ...}`; format galat `{"message": "...", "errors": {"kolom": ["..."]}}`. **Semua endpoint di bawah, kecuali register dan login, memerlukan token** di header `Authorization: Bearer <access_token>`. Kirim juga `Content-Type: application/json` dan `Accept: application/json`.

**Auth**

| Method | URL | Token? | Contoh body | Status |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Tidak | `{"name": "Budi", "email": "budi@example.com", "password": "rahasia123", "password_confirmation": "rahasia123"}` | `201`, `422`, `429` |
| `POST` | `/api/v1/auth/login` | Tidak | `{"email": "demo@letcycle.test", "password": "LetCycle2026"}` | `200`, `401`, `422`, `429` |
| `GET` | `/api/v1/auth/me` | Ya | — | `200`, `401` |
| `POST` | `/api/v1/auth/refresh` | Ya | — | `200`, `401` |
| `POST` | `/api/v1/auth/logout` | Ya | — | `200`, `401` |

Respons `register` (201) dan `login` (200) berbentuk:

```json
{
  "access_token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "token_type": "bearer",
  "expires_in": 3600,
  "user": { "id": 1, "name": "Demo LetCycle", "email": "demo@letcycle.test" }
}
```

`expires_in` dalam detik. `refresh` menukar token yang masih berlaku dengan token baru (token lama langsung tidak berlaku); `logout` membuat token yang dipakai tidak berlaku lagi.

**Produk**

| Method | URL | Token? | Keterangan | Contoh body | Status |
|---|---|---|---|---|---|
| `GET` | `/api/v1/products` | Ya | Semua produk. Filter opsional `?kategori=rumah&q=pot` | — | `200`, `401` |
| `POST` | `/api/v1/products` | Ya | Tambah produk | `{"nama": "Dompet Kain Perca", "kategori": "aksesoris", "harga": 30000, "label": "Upcycle", "gambar": "/images/produk/dompet-kain.webp"}` | `201`, `401`, `422` |
| `GET` | `/api/v1/products/{id}` | Ya | Detail satu produk | — | `200`, `401`, `404` |
| `PUT` | `/api/v1/products/{id}` | Ya | Ubah produk (kolom wajib harus lengkap) | `{"nama": "Dompet Baru", "kategori": "aksesoris", "harga": 35000}` | `200`, `401`, `404`, `422` |
| `PATCH` | `/api/v1/products/{id}` | Ya | Ubah sebagian kolom | `{"harga": 40000}` | `200`, `401`, `404`, `422` |
| `DELETE` | `/api/v1/products/{id}` | Ya | Hapus produk | — | `200`, `401`, `404` |

Contoh respons `422` untuk `POST /api/v1/products` dengan body `{}`:

```json
{
  "message": "Data yang dikirim tidak valid.",
  "errors": {
    "nama": ["Nama produk wajib diisi."],
    "kategori": ["Kategori wajib diisi."],
    "harga": ["Harga wajib diisi."]
  }
}
```

**Menguji dengan Postman atau Insomnia**

1. Jalankan aplikasi dengan `npm start`.
2. Impor `postman/LetCycle_API.postman_collection.json` (Insomnia juga bisa mengimpor format ini).
3. Jalankan request **Login (benar)** (akun demo). Script Tests menyimpan `access_token` otomatis ke variabel koleksi, dan seluruh koleksi memakainya sebagai Bearer Token.
4. Untuk melakukannya manual: salin nilai `access_token` dari respons login, buka tab **Authorization** pada request, pilih tipe **Bearer Token**, lalu tempel token. Kirim `GET /api/v1/products`: hasilnya `200`.
5. Coba tanpa token (tipe Authorization **No Auth**): `401` `Unauthenticated.` Coba dengan token asal (`invalidtoken`): `401` `Token is invalid.`
6. Jalankan folder **1. Auth** sampai **4. Logout** berurutan (atau Run collection). Setiap request sudah berisi skrip pengecekan status code. Ubah variabel `baseUrl` jika server tidak berjalan di `http://127.0.0.1:3000`.

Tanpa Postman, lewat curl:

```bash
# 1. Login, ambil access_token dari respons
curl -H "Content-Type: application/json" -d '{"email":"demo@letcycle.test","password":"LetCycle2026"}' http://127.0.0.1:3000/api/v1/auth/login
# 2. Akses API dengan token (200)
curl -H "Authorization: Bearer <access_token>" http://127.0.0.1:3000/api/v1/products
# 3. Tanpa token (401) dan dengan token asal (401)
curl http://127.0.0.1:3000/api/v1/products
curl -H "Authorization: Bearer invalidtoken" http://127.0.0.1:3000/api/v1/products
```

**Menguji otomatis**

```bash
php artisan test                         # semua tes
php artisan test --filter=JwtAuthTest    # hanya login dan proteksi JWT
php artisan test --filter=ProductApiTest # hanya CRUD produk
```

`tests/Feature/JwtAuthTest.php` mencakup login benar (200), password salah (401), email tidak ada (401), input kosong (422), batas percobaan (429), produk tanpa token (401), token invalid (401), token kedaluwarsa (401), token valid (200), logout lalu token lama dipakai (401), refresh, dan register (201). `tests/Feature/ProductApiTest.php` menguji CRUD produk memakai `actingAs($user, 'api')`.

## Catatan menjalankan aplikasi

Prasyarat: PHP 8.2+ (ekstensi `pdo_sqlite`, `mbstring`, `openssl`, `tokenizer`, `xml`, `ctype`, `fileinfo`), Composer, serta Node.js/npm. Dari folder proyek:

```bash
composer install
cp .env.example .env                  # PowerShell: Copy-Item .env.example .env
php artisan key:generate
touch database/database.sqlite        # PowerShell: New-Item database/database.sqlite -ItemType File
php artisan migrate:fresh --seed
npm install
npm run build
npm start
```

> Jika `composer install` berhenti dengan pesan `ext-sodium is missing`: paket JWT menarik `lcobucci/jwt` yang mendeklarasikan ekstensi `sodium`. Aktifkan `extension=sodium` di `php.ini` (di Laragon: menu PHP, Extensions, centang `sodium`), atau jalankan `composer install --ignore-platform-req=ext-sodium`. Opsi kedua aman untuk LetCycle karena token memakai algoritma HS256 yang tidak membutuhkan sodium.

Halaman web langsung terhubung ke proyek Supabase LetCycle yang sudah siap; tidak ada SQL yang perlu dijalankan.

Hanya bila memakai proyek Supabase **baru yang masih kosong**: buka Supabase Dashboard, **SQL Editor**, tempel seluruh isi `supabase/setup.sql`, lalu **Run** (detail di bagian [Supabase Auth (Fase A)](#supabase-auth-fase-a)).

> **Jangan jalankan ulang `supabase/setup.sql` pada proyek yang migrasi mobile-nya sudah dijalankan**: fungsi `checkout`, `seller_balance`, `pay_order`, dan `request_withdrawal` akan kembali ke versi lama (ongkir flat dan simulasi). Lihat [Migrasi bersama aplikasi mobile](#migrasi-bersama-aplikasi-mobile).

Buka [http://127.0.0.1:3000](http://127.0.0.1:3000). Halaman utama mengarahkan pengguna ke dashboard LetCycle. `npm start` menjalankan `php artisan serve` di `0.0.0.0` dengan port dari variabel `PORT` (bawaan 3000), misalnya `PORT=8080 npm start` (PowerShell: `$env:PORT=8080; npm start`).

Perintah yang sering dipakai:

| Perintah | Fungsi |
|---|---|
| `npm run build` | Membangun ulang CSS setelah mengubah HTML, JS, atau view Blade |
| `php artisan migrate:fresh --seed` | Menghapus semua tabel, membuat ulang, lalu mengisi data awal |
| `php artisan route:list` | Melihat semua route |
| `php artisan test` | Menjalankan tes otomatis (API dan CRUD produk) |

> Jika proyek berada di folder OneDrive dan `composer install` gagal dengan pesan "Could not delete ... antivirus or the Windows Search Indexer", itu karena OneDrive atau antivirus mengunci file yang baru dibuat. Jeda sinkronisasi OneDrive sebentar atau pindahkan proyek ke folder di luar OneDrive, lalu ulangi.

## Akun untuk testing

`php artisan migrate:fresh --seed` membuat akun berikut (password disimpan dalam bentuk hash). Hanya role admin yang bisa membuka `/admin`:

| Email | Password |
|---|---|
| `admin@letcycle.test` (admin) | `11223344` |
| `user@letcycle.test` | `iqbal2018` |
| `iqbal@gmail.com` | `iqbal2018` |
| `demo@letcycle.test` (dipakai koleksi Postman) | `LetCycle2026` |

Akun ini tersimpan di database Laravel dan dipakai untuk halaman Kelola Produk (`/admin/login`) serta REST API `/api/v1` (JWT Laravel).

Halaman Masuk web memakai database lain (Supabase). Akun admin, `user@letcycle.test`, dan `iqbal@gmail.com` juga terdaftar di sana; `demo@letcycle.test` hanya ada di Laravel.

**Akun baru di web (Supabase).** Selain akun demo, kamu bisa membuat akun sendiri lewat halaman Daftar dengan email yang benar-benar bisa dibuka, lalu masukkan kode 6 digit dari email. Akun yang sama bisa dipakai di mobile. Cara menyiapkan tiap peran:

| Akun | Cara menyiapkan |
|---|---|
| Pembeli | Daftar, lalu isi **Alamat Saya** |
| Penjual | Daftar, lalu **Buka Toko** dan tambah produk |
| Kurir | Daftar, lalu diaktifkan admin di `AdminPanel/kurir.html`; tugasnya dibuka di aplikasi mobile, atau di web lewat menu **Mode Kurir (Uji)** |
| Admin | Daftar, lalu jalankan SQL di bagian [role admin/user](#supabase-lanjutan--toko-upload-foto-dan-role-adminuser), keluar, dan masuk lagi |

> Email bawaan Supabase dibatasi beberapa email per jam. Bila email hanya berisi tautan tanpa kode, templatnya belum diganti (lihat `docs/setup-email.md` di repo mobile); klik tautannya, hasilnya sama.

## Database: SQLite dan pindah ke MySQL (XAMPP)

Bawaannya SQLite, jadi tidak perlu memasang server database: cukup berkas `database/database.sqlite` (tidak masuk Git, dibuat dengan perintah `touch`/`New-Item` di atas).

Untuk memakai MySQL dari XAMPP:

1. Jalankan **MySQL** di XAMPP Control Panel, lalu buka phpMyAdmin dan buat database `letcycle` (collation `utf8mb4_unicode_ci`).
2. Ubah bagian database di `.env`:

   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=letcycle
   DB_USERNAME=root
   DB_PASSWORD=
   ```

3. Jalankan `php artisan config:clear`, lalu `php artisan migrate:fresh --seed`. Perintah ini membuat seluruh tabel di MySQL dan mengisi data awal.

Tabel `sessions` dan `cache` (untuk sesi login dan pembatas percobaan login) ikut dibuat oleh migration, jadi tidak ada langkah tambahan. Pastikan ekstensi `pdo_mysql` aktif di PHP.

### Tabel

| Tabel | Isi | Kolom utama |
|---|---|---|
| `users` | Akun pengguna | `id`, `nama`, `email` (unik), `password` (hash), `role` (`user` atau `admin`) |
| `products` | Produk marketplace | `nama`, `kata_kunci`, `kategori`, `harga`, `label`, `rating`, `ulasan`, `gambar`, `gambar_alt`, `deskripsi` |
| `locations` | Lokasi penukaran sampah | `nama`, `alamat`, `telepon`, `kota`, `lat`, `lng` |
| `cart_items` | Keranjang | `user_id`, `product_id`, `qty` (pasangan unik) |
| `wishlists` | Produk favorit | `user_id`, `product_id` (pasangan unik) |
| `sessions`, `cache` | Sesi login dan pembatas percobaan | bawaan Laravel |

Menghapus produk juga menghapus item keranjang dan wishlist yang merujuk padanya (foreign key `cascadeOnDelete`).

## Struktur proyek

```text
app/
  Http/
    Controllers/
      Api/          Controller API JSON (Auth, Location, Product, Cart, Wishlist)
      Admin/        ProductController: CRUD Kelola Produk
      Api/V1/       AuthController: register, login, me, logout, refresh (JWT)
      Concerns/     Pembantu bentuk respons JSON {"ok": ...}
    Requests/       Form Request: validasi produk (web dan API) dan Api/ untuk endpoint lama
    Resources/      ProductResource: bentuk JSON API RESTful
    Middleware/     SecurityHeaders (CSP, dll.), RequireJsonBody, EnsureUserIsAdmin (role admin)
  Support/          ApiResponse (bentuk respons galat API) dan JwtFailure (pesan 401 token)
  Models/           User, Product, Location, CartItem, Wishlist (Eloquent)
bootstrap/app.php   Konfigurasi middleware dan penanganan galat
config/             Konfigurasi Laravel (database, session, cors, ...)
database/
  migrations/       Struktur tabel
  seeders/          Pengisi data awal dari data/*.txt dan akun demo
  database.sqlite   Database SQLite (dibuat lokal, tidak masuk Git)
resources/
  css/app.css       Sumber Tailwind
  views/            Blade untuk Kelola Produk (layouts/ dan admin/products/)
routes/
  api.php           Endpoint /api/* untuk frontend
  web.php           Halaman utama, /admin/login, dan /admin/products
public/
  Dashboard/        Halaman utama, Masuk/Daftar, dan Profil
    src/config/     Konfigurasi Supabase (URL dan publishable key)
    src/services/   AuthService, ProfileService, AuthGuard, SupabaseClient
  Lokasi/           Halaman pencarian lokasi penukaran
  Marketplace/      Halaman katalog, belanja, dan Jual Produk
  Account/ Seller/ AdminPanel/ Kurir/ News/   Akun, toko, panel admin, Mode Kurir (Uji), berita
  shared/           Kerangka halaman, komponen, dan utilitas bersama
  images/           Foto lokal (WebP); sumber dan lisensi di SUMBER.md
  assets/           CSS hasil build, JS Kelola Produk, dan Leaflet (vendor/)
  index.php         Titik masuk Laravel
data/               Data awal lokasi dan produk (sumber seeder)
tests/Feature/      Tes otomatis API, API RESTful produk, dan CRUD
postman/            Koleksi Postman untuk /api/v1/products
scripts/start.mjs   Isi `npm start` (membaca PORT)
docs/               Dokumentasi dan screenshot
supabase/setup.sql  Skema, trigger, dan RLS Supabase (sekali, hanya untuk proyek kosong)
supabase/migrations/ Salinan migrasi mobile (dokumentasi, sudah dijalankan)
php-prosedural/     Jejak materi PHP prosedural
.env.example        Contoh konfigurasi; salin menjadi .env
```

## Alur kerja aplikasi

Halaman publik (Dashboard, Lokasi, Marketplace):

1. Pengguna membuka halaman di folder `public/`.
2. JavaScript menangani interaksi, seperti klik tombol, pencarian, pengiriman formulir, dan navigasi menu.
3. Jika membutuhkan data, JavaScript mengirim permintaan ke API Laravel menggunakan `fetch`.
4. Route di `routes/api.php` meneruskan permintaan ke controller. Form Request memvalidasi input, lalu controller membaca atau menyimpan data lewat model Eloquent.
5. Controller mengirim hasilnya sebagai JSON.
6. JavaScript menerima respons API dan memperbarui tampilan, atau menampilkan pesan ketika terjadi kesalahan.

Halaman Kelola Produk memakai alur yang sama sampai model, lalu hasilnya dirender oleh view Blade menjadi HTML.

## Kelola Produk (CRUD)

Buka [http://127.0.0.1:3000/admin/products](http://127.0.0.1:3000/admin/products). Halaman ini mewajibkan login pengelola: pengunjung yang belum masuk diarahkan ke [`/admin/login`](http://127.0.0.1:3000/admin/login) (misalnya dengan akun demo), lalu kembali ke halaman yang dituju. Tombol **Keluar** ada di kanan atas. Login ini terpisah dari akun Supabase pengguna web.

| Aksi | Route | Method di Eloquent |
|---|---|---|
| Daftar produk | `GET /admin/products` | `Product::orderBy('id')->get()` |
| Form tambah / simpan | `GET /admin/products/create`, `POST /admin/products` | `Product::create()` |
| Form ubah / simpan | `GET /admin/products/{id}/edit`, `PUT /admin/products/{id}` | `Product::findOrFail()`, `->update()` |
| Hapus (dengan konfirmasi) | `DELETE /admin/products/{id}` | `Product::findOrFail()`, `->delete()` |

Validasi (di `StoreProductRequest` dan `UpdateProductRequest`): nama wajib maksimal 100 karakter, kategori wajib maksimal 50 karakter, harga bilangan bulat &ge; 0, gambar (opsional) berupa path `/images/...` atau URL https. Kolom opsional yang dikosongkan diberi nilai bawaan (kata kunci dari nama, rating 0, dan seterusnya). Setelah aksi berhasil, muncul pesan flash. Perubahan langsung terlihat di `GET /api/products` dan REST API `/api/v1/products`. Kini halaman Marketplace membaca produk dari Supabase, bukan dari tabel Laravel ini.

Catatan: simpan gambar di `public/images/` dan isi path-nya, misalnya `/images/produk/pot-tanaman.webp`. URL https dari situs lain bisa disimpan, tetapi tidak tampil karena kebijakan keamanan situs (CSP). Sumber dan lisensi gambar bawaan ada di `public/images/SUMBER.md`.

## Rincian fitur dan teknologi

### Fitur

Web dan aplikasi mobile (data yang sama):

- **Akun:** daftar dengan kode konfirmasi 6 digit di email (tautan di email tetap berlaku), masuk, profil, notifikasi.
- **Setoran sampah:** catat setoran beserta foto bukti, perkiraan nilai, riwayat; titik penukaran di peta.
- **Belanja:** katalog, keranjang, wishlist, ongkir per kg sesuai kota, biaya layanan, bayar **QRIS** (Midtrans, mode uji), lacak paket.
- **Penjual:** produk dengan berat dan kemasan, pesanan masuk, jemput Kurir LetCycle atau ekspedisi lain, saldo setelah biaya admin, penarikan.
- **Admin:** statistik, pengguna, moderasi, sengketa, penarikan, pendapatan, tarif & biaya, kurir, berita, titik penukaran, laporan CSV, log.
- Harga, ongkir, biaya, total, status bayar, dan saldo selalu dihitung database.
- **Kurir:** Mode Kurir yang utama ada di aplikasi mobile. Di web ada versi sederhana **khusus uji coba** (`Kurir/`), hanya untuk kurir aktif selama pembayaran dalam mode uji.

Materi Laravel:

- **Kelola Produk** (CRUD: tambah, lihat, ubah, hapus) di `/admin/products` untuk katalog Laravel (`/api/products` dan `/api/v1/products`).
- API Laravel untuk autentikasi, lokasi, produk, keranjang, dan wishlist (tidak lagi dipakai halaman web).
- **API RESTful produk** di `/api/v1/products` (GET, POST, PUT/PATCH, DELETE) dengan validasi dan respons JSON, diamankan dengan **JWT** (login API, `Authorization: Bearer`); koleksi Postman ada di `postman/`.

### Teknologi

- **Laravel 12** (PHP 8.2 atau lebih baru): routing, controller, Eloquent ORM, migration, seeder, validasi, sesi login (halaman web), JWT (REST API), dan Blade.
- **SQLite** (`database/database.sqlite`) sebagai database bawaan; cara pindah ke MySQL ada di bagian [Database](#database-sqlite-dan-pindah-ke-mysql-xampp).
- HTML dan CSS dengan Tailwind CSS 3 (dibangun lewat Tailwind CLI, bukan Vite).
- JavaScript ES modules untuk interaksi halaman dan komunikasi API.
- **Supabase**: Auth, Postgres dengan Row Level Security dan fungsi RPC, Storage, Realtime, dan Edge Functions, lewat REST API dan `@supabase/supabase-js` 2.121.0 dari CDN. Dipakai bersama aplikasi mobile.
- **Midtrans** (QRIS, sandbox) lewat Edge Function; kuncinya tidak pernah ada di web.
- **Leaflet** 1.9.4 (disimpan di `public/assets/vendor/leaflet/`) dan OpenStreetMap untuk peta.
