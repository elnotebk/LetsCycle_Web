# LetCycle

LetCycle adalah aplikasi web bertema daur ulang yang membantu pengguna mencari lokasi penukaran sampah dan menjelajahi produk di marketplace. Antarmuka web dibuat dengan HTML, Tailwind CSS, dan JavaScript; backend-nya memakai **Laravel** dengan database **SQLite** (bisa dipindah ke MySQL), dan menyediakan API JSON untuk data serta interaksi pengguna.

## Fitur

- Halaman utama dan formulir daftar serta masuk.
- Pencarian lokasi penukaran sampah berdasarkan kata kunci dan kota, dilengkapi peta.
- Katalog produk marketplace.
- Keranjang belanja dan daftar favorit (wishlist) untuk pengguna yang sudah masuk.
- **Kelola Produk** (CRUD: tambah, lihat, ubah, hapus) di `/admin/products`; perubahannya langsung tampil di Marketplace.
- API Laravel untuk autentikasi, lokasi, produk, keranjang, dan wishlist.
- **API RESTful produk** di `/api/v1/products` (GET, POST, PUT/PATCH, DELETE) dengan validasi dan respons JSON; koleksi Postman ada di `postman/`.

## Teknologi

- **Laravel 12** (PHP 8.2 atau lebih baru): routing, controller, Eloquent ORM, migration, seeder, validasi, sesi login, dan Blade.
- **SQLite** (`database/database.sqlite`) sebagai database bawaan; cara pindah ke MySQL ada di bagian [Database](#database-sqlite-dan-pindah-ke-mysql-xampp).
- HTML dan CSS dengan Tailwind CSS 3 (dibangun lewat Tailwind CLI, bukan Vite).
- JavaScript ES modules untuk interaksi halaman dan komunikasi API.

## Menjalankan aplikasi

Prasyarat: PHP 8.2+ (ekstensi `pdo_sqlite`, `mbstring`, `openssl`, `tokenizer`, `xml`, `ctype`, `fileinfo`), Composer, serta Node.js/npm. Dari folder proyek:

```bash
composer install
cp .env.example .env                  # PowerShell: Copy-Item .env.example .env
php artisan key:generate
touch database/database.sqlite        # PowerShell: New-Item database/database.sqlite -ItemType File
php artisan migrate --seed
npm install
npm run build:css
npm start
```

Buka [http://127.0.0.1:3000](http://127.0.0.1:3000). Halaman utama mengarahkan pengguna ke dashboard LetCycle. `npm start` menjalankan `php artisan serve --host=127.0.0.1 --port=3000`.

Perintah yang sering dipakai:

| Perintah | Fungsi |
|---|---|
| `npm run build:css` | Membangun ulang CSS setelah mengubah HTML, JS, atau view Blade |
| `php artisan migrate:fresh --seed` | Menghapus semua tabel, membuat ulang, lalu mengisi data awal |
| `php artisan route:list` | Melihat semua route |
| `php artisan test` | Menjalankan tes otomatis (API dan CRUD produk) |

> Jika proyek berada di folder OneDrive dan `composer install` gagal dengan pesan "Could not delete ... antivirus or the Windows Search Indexer", itu karena OneDrive atau antivirus mengunci file yang baru dibuat. Jeda sinkronisasi OneDrive sebentar atau pindahkan proyek ke folder di luar OneDrive, lalu ulangi.

## Akun untuk testing

`php artisan migrate --seed` membuat akun berikut (password disimpan dalam bentuk hash):

| Email | Password |
|---|---|
| `demo@letcycle.test` | `LetCycle2026` |

Akun ini bisa dipakai untuk masuk, keranjang, wishlist, dan halaman Kelola Produk. Akun lain bisa dibuat lewat halaman Daftar.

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
| `users` | Akun pengguna | `id`, `nama`, `email` (unik), `password` (hash) |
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
      Concerns/     Pembantu bentuk respons JSON {"ok": ...}
    Requests/       Form Request: validasi produk (web dan API) dan Api/ untuk endpoint lama
    Resources/      ProductResource: bentuk JSON API RESTful
    Middleware/     SecurityHeaders (CSP, dll.) dan RequireJsonBody
  Support/          ApiResponse: bentuk respons galat API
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
  web.php           Halaman utama dan /admin/products
public/
  Dashboard/        Halaman utama dan autentikasi
  Lokasi/           Halaman pencarian lokasi penukaran
  Marketplace/      Halaman katalog dan belanja
  assets/           CSS hasil build dan JS Kelola Produk
  index.php         Titik masuk Laravel
data/               Data awal lokasi dan produk (sumber seeder)
tests/Feature/      Tes otomatis API, API RESTful produk, dan CRUD
postman/            Koleksi Postman untuk /api/v1/products
week5-procedural/   Jejak materi Minggu 5 (PHP prosedural)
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

Buka [http://127.0.0.1:3000/admin/products](http://127.0.0.1:3000/admin/products). Halaman ini mewajibkan login: masuk dulu lewat halaman Masuk (misalnya dengan akun demo), baru buka alamat tersebut.

| Aksi | Route | Method di Eloquent |
|---|---|---|
| Daftar produk | `GET /admin/products` | `Product::orderBy('id')->get()` |
| Form tambah / simpan | `GET /admin/products/create`, `POST /admin/products` | `Product::create()` |
| Form ubah / simpan | `GET /admin/products/{id}/edit`, `PUT /admin/products/{id}` | `Product::findOrFail()`, `->update()` |
| Hapus (dengan konfirmasi) | `DELETE /admin/products/{id}` | `Product::findOrFail()`, `->delete()` |

Validasi (di `StoreProductRequest` dan `UpdateProductRequest`): nama wajib maksimal 100 karakter, kategori wajib maksimal 50 karakter, harga bilangan bulat &ge; 0, gambar (opsional) berupa URL http(s). Kolom opsional yang dikosongkan diberi nilai bawaan (kata kunci dari nama, rating 0, dan seterusnya). Setelah aksi berhasil, muncul pesan flash. Karena halaman Marketplace membaca `GET /api/products` dari tabel yang sama, produk yang ditambah, diubah, atau dihapus langsung terlihat di sana.

Catatan: kebijakan keamanan situs (CSP) hanya mengizinkan gambar dari `images.unsplash.com`, jadi gunakan URL dari sana. Produk tanpa gambar tetap tersimpan, tetapi kartunya di Marketplace menampilkan teks alternatif saja.

## Perjalanan materi per minggu

Minggu pertama adalah perkenalan dan tidak dibahas dalam alur ini.

### Minggu 2 — HTML dan CSS

Membuat kerangka halaman dan mengatur tampilannya. Pada LetCycle, tahap ini terlihat pada halaman dashboard, lokasi penukaran, dan marketplace yang disusun dengan HTML serta diberi gaya menggunakan CSS dan Tailwind CSS.

### Minggu 3 — JavaScript dan penanganan event

Menambahkan perilaku pada halaman melalui event:

- Klik tombol, misalnya untuk menambah produk ke keranjang atau wishlist.
- Input pencarian dan filter kota untuk menyaring lokasi.
- Submit formulir daftar dan masuk.
- Klik menu untuk berpindah halaman atau menjalankan navigasi.

### Minggu 4 — API

Menghubungkan frontend dengan backend melalui permintaan API. JavaScript mengambil data lokasi dan produk serta mengirim tindakan pengguna seperti masuk, menambah item ke keranjang, dan mengubah wishlist. Respons berhasil maupun kesalahan dari server ditangani sebelum halaman diperbarui.

### Minggu 5 — PHP prosedural

Memahami alur dasar backend: PHP menerima dan memproses permintaan, lalu menghasilkan respons untuk digunakan halaman. Tahap ini menjadi dasar sebelum kode dipecah menjadi bagian-bagian yang lebih terstruktur.

### Minggu 6 — Pemrograman berorientasi objek (OOP)

Mengelompokkan data dan perilaku ke dalam class agar kode lebih terorganisasi dan mudah digunakan kembali. Di LetCycle, contohnya adalah class untuk model seperti `Product`, `User`, dan `Cart`, serta class layanan dan controller.

### Minggu 7 — Model, View, Controller (MVC)

Memisahkan tanggung jawab kode agar lebih mudah dipahami dan dikembangkan:

- **Model** merepresentasikan data dan konsep aplikasi, misalnya produk, lokasi, pengguna, keranjang, dan wishlist.
- **View** menyajikan hasil untuk pengguna atau pemanggil API. Pada backend LetCycle, `JsonView` membentuk respons JSON; tampilan halaman berada di frontend.
- **Controller** menerima permintaan, mengatur proses yang diperlukan, lalu mengirim hasil melalui view.

Dalam implementasi LetCycle, repository juga membantu memisahkan proses baca/simpan data dari controller. Dengan susunan ini, alur API menjadi lebih jelas: permintaan masuk → controller → model/repository → view JSON → frontend.

Pada Minggu 9, `backend/` buatan sendiri ini digantikan oleh Laravel (lihat di bawah). Kode lamanya masih ada di riwayat Git.

### Minggu 9 — Laravel, Database, dan CRUD

Minggu ini LetCycle dipindahkan ke framework **Laravel** dan data yang sebelumnya disimpan di file teks dipindahkan ke **database**. Materinya: struktur project Laravel, konfigurasi database (`.env`), Migration, Model, Eloquent ORM, dan CRUD.

Alur satu permintaan:

```text
User → Route → Controller → Model (Eloquent) → Database → View (Blade) / JSON → User
```

Contoh nyata di LetCycle:

- **Marketplace memuat produk:** browser mengirim `GET /api/products` → *route* di `routes/api.php` → `Api\ProductController@index` → model `Product` (`Product::orderBy('id')->get()`) → tabel `products` di database → hasilnya dikemas sebagai **JSON** → JavaScript menampilkan kartu produk.
- **Admin menambah produk:** form di `/admin/products/create` mengirim `POST /admin/products` → *route* di `routes/web.php` → `Admin\ProductController@store` (validasi, lalu `Product::create()`) → tabel `products` → pengguna diarahkan kembali ke daftar → *view* **Blade** `index.blade.php` dirender menjadi **HTML** dengan pesan flash.

Perbedaan sebelum dan sesudah memakai Laravel:

| Aspek | Sebelum (Minggu 7) | Sesudah (Minggu 9) |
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

### Minggu 10 — Controller, Routing, dan Validation

Minggu ini kode dirapikan mengikuti pola framework: route hanya menunjuk ke controller, input diterima lewat objek `Request`, validasi dipisah ke **Form Request**, dan data produk juga dibuka sebagai **API RESTful** dengan respons JSON dan status code yang tepat.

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
| Pelindung | Token CSRF (`@csrf`) | Sesi login + cookie `SameSite=Strict`, body wajib JSON |

Endpoint lama yang dipakai frontend (`/api/products`, `/api/cart`, dan seterusnya) tetap memakai format `{"ok": true, ...}` dan `{"ok": false, "pesan": "..."}` agar JavaScript di `public/` tidak berubah. Pembentukan format galat kedua keluarga endpoint ada di satu tempat: `app/Support/ApiResponse.php`.

**Status code**

| Kode | Arti | Contoh di LetCycle |
|---|---|---|
| `200 OK` | Berhasil mengambil, mengubah, atau menghapus | `GET /api/v1/products`, `PUT`, `DELETE` |
| `201 Created` | Data baru berhasil dibuat | `POST /api/v1/products` (header `Location` menunjuk ke produk baru) |
| `401 Unauthorized` | Belum login | `POST /api/v1/products` tanpa sesi |
| `404 Not Found` | Data atau alamat tidak ada | `GET /api/v1/products/999999` |
| `422 Unprocessable Entity` | Data terkirim tetapi tidak lolos validasi | `POST /api/v1/products` dengan body kosong |
| `500 Internal Server Error` | Galat di server; detailnya hanya masuk log, tidak dikirim ke klien | `{"message": "Terjadi kesalahan pada server."}` |

Endpoint lama juga memakai `400` (data tidak valid), `409` (email sudah terdaftar, atau jumlah di keranjang melebihi 99), dan `429` (terlalu banyak percobaan masuk).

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

### API RESTful produk — `/api/v1/products`

Format sukses `{"message": "...", "data": ...}`; format galat `{"message": "...", "errors": {"kolom": ["..."]}}`. `GET` terbuka untuk umum; `POST`, `PUT`, `PATCH`, dan `DELETE` memerlukan login (sesi), tanpa login dibalas `401`. Kirim header `Content-Type: application/json` dan `Accept: application/json` untuk request yang membawa body.

| Method | URL | Keterangan | Contoh body | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/products` | Semua produk. Filter opsional `?kategori=rumah&q=pot` | — | `200` |
| `POST` | `/api/v1/products` | Tambah produk | `{"nama": "Dompet Kain Perca", "kategori": "aksesoris", "harga": 30000, "label": "Upcycle", "gambar": "https://images.unsplash.com/photo-1597484661643-2f5fef640dd1"}` | `201`, `401`, `422` |
| `GET` | `/api/v1/products/{id}` | Detail satu produk | — | `200`, `404` |
| `PUT` | `/api/v1/products/{id}` | Ubah produk (kolom wajib harus lengkap) | `{"nama": "Dompet Baru", "kategori": "aksesoris", "harga": 35000}` | `200`, `401`, `404`, `422` |
| `PATCH` | `/api/v1/products/{id}` | Ubah sebagian kolom | `{"harga": 40000}` | `200`, `401`, `404`, `422` |
| `DELETE` | `/api/v1/products/{id}` | Hapus produk | — | `200`, `401`, `404` |

Contoh respons `422` untuk `POST` dengan body `{}`:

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
3. Jalankan folder **0. Login** lebih dulu (akun demo) agar sesi login tersimpan sebagai cookie.
4. Jalankan folder **1. Alur CRUD** berurutan: GET semua, POST (ID produk baru otomatis tersimpan di variabel `productId`), GET detail, PUT, PATCH, DELETE. Lalu folder **2. Contoh error** untuk `422` dan `404`. Setiap request sudah berisi skrip pengecekan status code.
5. Ubah variabel koleksi `baseUrl` jika server tidak berjalan di `http://127.0.0.1:3000`.

Tanpa Postman, lewat curl (`-c`/`-b` menyimpan cookie login):

```bash
curl -c cookie.txt -H "Content-Type: application/json" -d '{"email":"demo@letcycle.test","password":"LetCycle2026"}' http://127.0.0.1:3000/api/test/login
curl -b cookie.txt -H "Content-Type: application/json" -d '{"nama":"Dompet","kategori":"aksesoris","harga":30000}' http://127.0.0.1:3000/api/v1/products
curl http://127.0.0.1:3000/api/v1/products/999999
```

**Menguji otomatis**

```bash
php artisan test                         # semua tes
php artisan test --filter=ProductApiTest # hanya API produk
```

`tests/Feature/ProductApiTest.php` mencakup GET semua (200), POST valid (201), POST kosong (422), nama lebih dari 100 karakter (422), GET detail (200), ID tidak ada (404), PUT (200), PATCH, DELETE (200), akses tanpa login (401), dan galat server (500).
