# LetCycle

LetCycle adalah aplikasi web untuk mengubah sampah rumah tangga menjadi nilai: mencatat setoran sampah, menemukan titik penukaran terdekat, serta membeli dan menjual produk daur ulang.

**Masalah yang diselesaikan.** Banyak orang mau memilah sampah, tetapi tidak tahu harus menyetor ke mana, berapa nilainya, dan bagaimana melacak hasilnya. Di sisi lain, perajin produk daur ulang sulit menjangkau pembeli. LetCycle menyatukan keduanya dalam satu akun.

**Target pengguna.**

- Warga yang ingin menyetor sampah terpilah dan melihat perkiraan nilainya
- Pembeli yang mencari produk daur ulang
- Perajin dan pelaku usaha kecil yang menjual produk daur ulang
- Pengelola yang memantau pengguna, transaksi, dan titik penukaran

Web ini memakai database yang sama dengan [aplikasi mobile LetCycle](https://github.com/Zundeyru/LetsCycle_Mobile).

## Daftar Isi

- [Screenshot](#screenshot)
- [Tech Stack](#tech-stack)
- [Akun Demo](#akun-demo-wajib-aktif)
- [Fitur Utama](#fitur-utama)
- [Cara Menjalankan Lokal](#cara-menjalankan-lokal)
- [Video Marketing & Pameran](#video-marketing--pameran)
- [Materi yang Diterapkan](#materi-yang-diterapkan)
- [Alur Aplikasi](#alur-aplikasi)
- [REST API](#rest-api)
- [Database](#database)
- [Pemetaan Laravel ke Supabase](#pemetaan-laravel-ke-supabase)
- [Struktur Proyek](#struktur-proyek)
- [Kendala Umum](#kendala-umum)
- [Tautan](#tautan)

## Screenshot

| Beranda | Marketplace |
|---|---|
| ![Beranda LetCycle](screenshots/beranda.webp) | ![Marketplace produk daur ulang](screenshots/marketplace.webp) |
| **Setoran Saya** | **Lacak Paket** |
| ![Halaman Setoran Saya](screenshots/setoran.webp) | ![Halaman Lacak Paket](screenshots/lacak-paket.webp) |
| **Ringkasan Toko** | **Panel Admin** |
| ![Ringkasan toko penjual](screenshots/ringkasan-toko.webp) | ![Beranda Panel Admin](screenshots/panel-admin.webp) |

## Tech Stack

- **Backend:** Laravel 12 (PHP 8.2+), SQLite, JWT untuk REST API
- **Frontend:** HTML, Tailwind CSS 3, JavaScript ES modules
- **Layanan data:** Supabase (Auth, Postgres dengan Row Level Security, Storage, Realtime, Edge Functions)
- **Pembayaran:** Midtrans QRIS (sandbox), lewat Edge Function
- **Peta:** Leaflet dan OpenStreetMap

## Akun Demo (Wajib Aktif)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@letcycle.test` | `11223344` |
| Pengguna | `user@letcycle.test` | `iqbal2018` |
| Pengguna 2 (pemilik Toko Contoh LetCycle) | `iqbal@gmail.com` | `iqbal2018` |

- Akun ini untuk halaman **Masuk** di web (`/Dashboard/src/page/login.html`) dan di aplikasi mobile. Akun Admin langsung menuju Panel Admin (`/AdminPanel/index.html`).
- **Kelola Produk** di `/admin/login` memakai database Laravel yang terpisah, dengan akun admin yang sama. Akunnya dibuat oleh `php artisan migrate:fresh --seed`.

## Fitur Utama

- **Setoran sampah:** catat jenis, berat, dan foto bukti; lihat perkiraan nilai dan riwayatnya
- **Lokasi penukaran:** cari TPS dan bank sampah di peta
- **Marketplace:** katalog, wishlist, keranjang, ongkir sesuai kota, bayar QRIS, dan ulasan
- **Lacak paket:** status pengiriman berubah sendiri saat diperbarui
- **Toko:** kelola produk dan stok, proses pesanan masuk, pantau saldo dan penarikan
- **Panel Admin:** pengguna, moderasi produk, sengketa, penarikan, pendapatan, tarif, kurir, berita, dan laporan
- **REST API produk:** `/api/v1` dengan JWT, lengkap dengan [koleksi Postman](postman/LetCycle_API.postman_collection.json)

> **Pembayaran masih mode uji.** Jangan membayar dengan e-wallet asli. Di halaman bayar, tekan **Salin tautan QR**, lalu tempel di [Simulator QRIS Midtrans](https://simulator.sandbox.midtrans.com/v2/qris/index).

## Cara Menjalankan Lokal

Prasyarat: PHP 8.2+ (dengan `pdo_sqlite` dan `sodium`), Composer, Node.js, dan npm.

```bash
git clone https://github.com/elnotebk/LetsCycle_Web.git
cd LetsCycle_Web
cp .env.example .env
composer install
php artisan key:generate
touch database/database.sqlite
php artisan migrate:fresh --seed
npm install
npm run build
npm start
```

Di PowerShell, ganti `touch database/database.sqlite` dengan `New-Item database/database.sqlite -ItemType File`.

Buka <http://127.0.0.1:3000>. Untuk port lain, isi variabel `PORT`: `PORT=8080 npm start` (PowerShell: `$env:PORT=8080; npm start`).

Halaman web langsung terhubung ke Supabase LetCycle, jadi tidak ada SQL yang perlu dijalankan. **Jangan menjalankan `supabase/setup.sql`** di proyek yang sudah berisi data. Jalankan tes dengan `php artisan test`.

## Video Marketing & Pameran

- Video marketing: [Reel Instagram LetCycle](https://www.instagram.com/reel/DhnAd5ITk_k/)
- Dipamerkan di [gitkarya.rajatransform.com](https://gitkarya.rajatransform.com)

## Materi yang Diterapkan

| Materi | Penerapan di LetCycle |
|---|---|
| HTML dan CSS | Kerangka dan tampilan semua halaman di `public/`, dengan Tailwind CSS |
| JavaScript dan event | Klik tombol, pencarian, filter kota, formulir, dan navigasi |
| API | `fetch()` mengambil dan mengirim data JSON, termasuk menangani galat |
| PHP prosedural | Dasar alur permintaan dan respons, di `php-prosedural/` |
| OOP | Class untuk model, layanan, dan controller |
| MVC | Data di Model, tampilan di Blade atau JSON, alur di Controller |
| Laravel, database, dan CRUD | Migration, seeder, Eloquent, dan halaman Kelola Produk |
| Routing dan validasi | `Route::resource`, `Route::apiResource`, dan Form Request |
| JWT Authentication | Login API dan rute terlindungi `auth:api` di `/api/v1` |
| Upload file dan Storage | Foto produk, avatar, dan bukti setoran di Supabase Storage |
| CORS dan integrasi API | `ApiClient` memanggil REST API Supabase; demonya di `/api-test.html` |

## Alur Aplikasi

**Halaman web** membaca dan menyimpan data di Supabase:

```text
Halaman → JavaScript → Supabase (Auth + RLS + RPC) → Postgres → JSON → Halaman
```

**Kelola Produk dan REST API** memakai Laravel:

```text
Route → Middleware → Form Request (validasi) → Controller → Eloquent → Database → Blade atau JSON
```

**Status pesanan:**

```text
unpaid → paid → packed → shipped → completed → (opsional) return_requested → returned
```

- Harga, ongkir, biaya, total, status bayar, dan saldo selalu dihitung database. Halaman web hanya menampilkannya.
- Perubahan status pesanan hanya lewat fungsi RPC, jadi tidak bisa dilompati dari browser.
- Satu akun bisa menjadi pembeli sekaligus penjual setelah membuka toko.
- Mode Kurir yang utama ada di aplikasi mobile. Versi web (`/Kurir/`) hanya untuk uji coba.

## REST API

Alamat dasar: `http://127.0.0.1:3000/api/v1`. Semua endpoint memerlukan header `Authorization: Bearer <access_token>`, kecuali register dan login.

| Method | URL | Fungsi | Status |
|---|---|---|---|
| `POST` | `/auth/register` | Mendaftar dan menerima token | `201`, `422`, `429` |
| `POST` | `/auth/login` | Masuk dan menerima token | `200`, `401`, `422`, `429` |
| `GET` | `/auth/me` | Melihat akun yang masuk | `200`, `401` |
| `POST` | `/auth/refresh` | Menukar token dengan yang baru | `200`, `401` |
| `POST` | `/auth/logout` | Membatalkan token | `200`, `401` |
| `GET` | `/products` | Daftar produk; filter `?kategori=rumah&q=pot` | `200`, `401` |
| `POST` | `/products` | Menambah produk | `201`, `401`, `422` |
| `GET` | `/products/{id}` | Detail produk | `200`, `401`, `404` |
| `PUT` / `PATCH` | `/products/{id}` | Mengubah seluruh atau sebagian data | `200`, `401`, `404`, `422` |
| `DELETE` | `/products/{id}` | Menghapus produk | `200`, `401`, `404` |

Contoh isi `POST /products`:

```json
{
  "nama": "Dompet Kain Perca",
  "kategori": "aksesoris",
  "harga": 30000,
  "label": "Upcycle",
  "gambar": "/images/produk/dompet-kain.webp"
}
```

`nama`, `kategori`, dan `harga` wajib diisi. `gambar` berupa path `/images/...` atau URL https, tetapi gambar dari situs lain tidak tampil karena kebijakan keamanan (CSP).

Respons berhasil berbentuk `{"message": "...", "data": ...}`. Jika validasi gagal, bentuknya `{"message": "...", "errors": {"nama": ["..."]}}`.

**Mencoba dengan Postman:**

1. Jalankan aplikasi dengan `npm start`.
2. Impor [koleksi Postman](postman/LetCycle_API.postman_collection.json).
3. Jalankan **Login (benar)**. Token tersimpan otomatis untuk permintaan berikutnya.
4. Jalankan folder **1. Auth** sampai **4. Logout** berurutan.

Koleksi ini memakai akun `demo@letcycle.test` / `LetCycle2026`, yang hanya ada di database Laravel.

## Database

### Laravel (SQLite)

| Tabel | Isi |
|---|---|
| `users` | Akun Laravel, dengan role `user` atau `admin` |
| `products` | Katalog untuk Kelola Produk dan REST API |
| `locations` | Lokasi penukaran sampah |
| `cart_items`, `wishlists` | Keranjang dan produk favorit |
| `sessions`, `cache` | Sesi login dan pembatas percobaan |

Untuk memakai MySQL (misalnya XAMPP), buat database `letcycle`, ubah `.env` seperti di bawah, lalu jalankan `php artisan config:clear` dan `php artisan migrate:fresh --seed`.

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=letcycle
DB_USERNAME=root
DB_PASSWORD=
```

### Supabase

Database ini dipakai bersama aplikasi mobile dan sudah siap. Isi `supabase/migrations/` adalah salinan dari repo mobile sebagai dokumentasi, jadi tidak perlu dijalankan ulang.

`supabase/setup.sql` dan `supabase/seed.sql` hanya untuk proyek Supabase baru yang masih kosong. Menjalankan `setup.sql` di proyek yang sudah berjalan akan mengembalikan fungsi checkout, saldo, pembayaran, dan penarikan ke versi lama.

Publishable key boleh ada di browser karena data dijaga Row Level Security (RLS). Kunci `service_role` dan kunci Midtrans tidak pernah disimpan di repo ini.

## Pemetaan Laravel ke Supabase

| Laravel | Supabase di LetCycle |
|---|---|
| `POST /auth/login` menghasilkan JWT | `supabase.auth.signInWithPassword()` |
| Middleware `auth:api` | JWT Supabase dan policy RLS (`auth.uid()`) |
| Middleware role admin | `app_metadata.role` dan fungsi `is_admin()` |
| `GET /products` | `GET /rest/v1/products?select=...` |
| `POST /products` | `POST /rest/v1/products` |
| `PATCH /products/{id}` | `PATCH /rest/v1/products?id=eq.{id}` |
| `DELETE /products/{id}` | `DELETE /rest/v1/products?id=eq.{id}` |
| `$file->store()` | `storage.from(bucket).upload(path, file)` |
| `asset('storage/...')` | `getPublicUrl(path)` |
| Validasi `image\|max:2048` | `ImageValidator` di browser dan batas 2 MB di bucket |
| Controller dengan `DB::transaction()` | Fungsi RPC seperti `checkout` dan `complete_order` |
| Event dan listener notifikasi | Trigger database yang mengisi tabel `notifications` |
| `config/cors.php` | Diatur oleh server Supabase |

Role admin disimpan di `app_metadata` karena `user_metadata` bisa diubah sendiri oleh pengguna.

## Struktur Proyek

```text
app/                  Controller, Form Request, middleware, dan model Laravel
config/               Konfigurasi Laravel
data/                 Data awal produk dan lokasi untuk seeder
database/             Migration dan seeder
screenshots/          Screenshot untuk README
php-prosedural/       Materi PHP prosedural
postman/              Koleksi Postman
public/
  Dashboard/          Beranda, Masuk, dan Daftar
  Lokasi/             Pencarian titik penukaran
  Marketplace/        Katalog, keranjang, dan checkout
  Account/            Akun, pesanan, setoran, dan lacak paket
  Seller/             Toko, produk, pesanan masuk, dan saldo
  AdminPanel/         Panel Admin
  Kurir/              Mode Kurir (uji coba)
  News/               Berita
  shared/             Komponen dan utilitas bersama
  images/, assets/    Foto, CSS hasil build, dan Leaflet
resources/            Sumber Tailwind dan view Blade
routes/               Route web dan API
scripts/start.mjs     Isi perintah npm start
supabase/             Skema dan salinan migrasi Supabase
tests/                Tes otomatis
```

## Kendala Umum

| Kendala | Solusi |
|---|---|
| `ext-sodium is missing` saat `composer install` | Aktifkan `extension=sodium` di `php.ini` |
| `Could not delete ...` saat `composer install` di folder OneDrive | Jeda sinkronisasi OneDrive atau pindahkan proyek ke folder lain |
| Tampilan tidak berubah setelah mengedit HTML atau JavaScript | Jalankan `npm run build` |
| Halaman kosong saat berkas HTML dibuka langsung | Buka lewat `npm start`, bukan klik ganda pada berkas |
| Tautan konfirmasi email tidak kembali ke web | Tambahkan alamat web ke **Redirect URLs** di Supabase Authentication |

## Tautan

- [Repo aplikasi mobile](https://github.com/Zundeyru/LetsCycle_Mobile)
- [Simulator QRIS Midtrans](https://simulator.sandbox.midtrans.com/v2/qris/index)
- [Sumber dan lisensi gambar](public/images/SUMBER.md)
