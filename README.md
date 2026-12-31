# LetCycle

LetCycle adalah aplikasi web untuk mencatat setoran sampah, menemukan titik penukaran terdekat, serta membeli dan menjual produk daur ulang. Aplikasi ini membantu warga yang belum tahu harus menyetor sampah ke mana dan berapa nilainya, sekaligus mempertemukan perajin produk daur ulang dengan pembeli.

Target pengguna: warga yang memilah sampah, pembeli produk daur ulang, perajin dan usaha kecil, serta pengelola.

## Tech Stack

- **Framework:** Laravel 12 + Tailwind CSS 3
- **Frontend:** HTML dan JavaScript (ES modules)
- **Database:** Supabase (halaman web dan [aplikasi mobile](https://github.com/Zundeyru/LetsCycle_Mobile)) dan SQLite (Laravel)
- **Autentikasi:** Supabase Auth dan JWT
- **Pembayaran:** Midtrans QRIS (mode uji)
- **Peta:** Leaflet + OpenStreetMap

## Akun Demo (Wajib Aktif)

| Role | Email / Username | Password |
|---|---|---|
| Admin | `admin@letcycle.test` | `11223344` |
| Pengguna | `user@letcycle.test` | `iqbal2018` |
| Pengguna (pemilik toko) | `iqbal@gmail.com` | `iqbal2018` |

Masuk lewat tombol **Masuk** di kanan atas. Akun Admin langsung diarahkan ke Panel Admin.

## Fitur Utama

1. **Akun dan profil:** daftar, masuk, alamat, dan notifikasi
2. **Setoran sampah:** catat jenis, berat, dan foto bukti, lalu lihat perkiraan nilainya
3. **Lokasi penukaran:** cari TPS dan bank sampah di peta
4. **Marketplace:** katalog, wishlist, keranjang, ongkir sesuai kota, dan ulasan
5. **Pembayaran QRIS dan lacak paket:** status berubah sendiri saat diperbarui
6. **Toko:** kelola produk, proses pesanan, pantau saldo, dan ajukan penarikan
7. **Panel Admin:** pengguna, moderasi, sengketa, penarikan, tarif, kurir, berita, dan laporan
8. **REST API produk:** CRUD dengan JWT

> **Pembayaran masih mode uji, jangan memakai e-wallet asli.** Di halaman bayar, tekan **Salin tautan QR**, lalu tempel di [Simulator QRIS Midtrans](https://simulator.sandbox.midtrans.com/v2/qris/index).

## Cara Menjalankan Lokal

Prasyarat: PHP 8.2+ (ekstensi `pdo_sqlite` dan `sodium`), Composer, dan Node.js.

1. Clone repository dan salin konfigurasi

   ```bash
   git clone https://github.com/elnotebk/LetsCycle_Web.git
   cd LetsCycle_Web
   cp .env.example .env
   ```

2. Instalasi dependency

   ```bash
   composer install
   npm install
   ```

3. Migrasi dan seed data awal

   ```bash
   php artisan key:generate
   touch database/database.sqlite
   php artisan migrate:fresh --seed
   ```

   Di PowerShell, ganti baris `touch` dengan `New-Item database/database.sqlite -ItemType File`.

4. Jalankan server

   ```bash
   npm run build
   npm start
   ```

   Buka <http://127.0.0.1:3000>. Untuk port lain: `PORT=8080 npm start` (PowerShell: `$env:PORT=8080; npm start`).

Supabase sudah siap dan berisi data, jadi tidak ada SQL yang perlu dijalankan.

## Video Marketing & Pameran

- **Instagram (Publik):** <https://www.instagram.com/reel/DhnAd5ITk_k/>
- **Pameran:** [gitkarya.rajatransform.com](https://gitkarya.rajatransform.com)

## Screenshot

| Beranda | Marketplace |
|:---:|:---:|
| ![Beranda LetCycle](public/images/screenshots/beranda.webp) | ![Marketplace produk daur ulang](public/images/screenshots/marketplace.webp) |
| **Setoran Saya** | **Lacak Paket** |
| ![Halaman Setoran Saya](public/images/screenshots/setoran.webp) | ![Halaman Lacak Paket](public/images/screenshots/lacak-paket.webp) |
| **Ringkasan Toko** | **Panel Admin** |
| ![Ringkasan toko penjual](public/images/screenshots/ringkasan-toko.webp) | ![Beranda Panel Admin](public/images/screenshots/panel-admin.webp) |

## Dokumentasi Teknis

### Alur aplikasi

```text
Halaman web    : JavaScript → Supabase (Auth, RLS, RPC) → Postgres → halaman
Laravel        : Route → Middleware → Form Request → Controller → Eloquent → Blade / JSON
Status pesanan : unpaid → paid → packed → shipped → completed
```

Harga, ongkir, biaya, status bayar, dan saldo selalu dihitung database. Halaman web hanya menampilkannya.

### Materi yang diterapkan

| Materi | Penerapan |
|---|---|
| HTML, CSS, dan JavaScript | Semua halaman di `public/` |
| PHP prosedural | Contoh dasar di `php-prosedural/` |
| OOP dan MVC | Model, Controller, dan View Laravel |
| Database dan CRUD | Migration, seeder, dan Kelola Produk di `/admin/products` |
| Routing dan validasi | Resource route dan Form Request |
| JWT Authentication | REST API `/api/v1` |
| Upload file | Foto produk, avatar, dan bukti setoran di Supabase Storage |
| CORS dan integrasi API | Demo di `/api-test.html` |

### REST API

Alamat dasarnya `/api/v1`. Semua endpoint memerlukan header `Authorization: Bearer <token>`, kecuali register dan login.

| Method | Endpoint | Fungsi |
|---|---|---|
| `POST` | `/auth/register` | Daftar dan terima token |
| `POST` | `/auth/login` | Masuk dan terima token |
| `GET` | `/auth/me` | Lihat akun yang sedang masuk |
| `POST` | `/auth/refresh` | Perbarui token |
| `POST` | `/auth/logout` | Batalkan token |
| `GET` | `/products` | Daftar produk (filter `kategori` dan `q`) |
| `POST` | `/products` | Tambah produk |
| `GET` | `/products/{id}` | Detail produk |
| `PUT` / `PATCH` | `/products/{id}` | Ubah produk |
| `DELETE` | `/products/{id}` | Hapus produk |

Untuk mencobanya, impor [koleksi Postman](postman/LetCycle_API.postman_collection.json), lalu jalankan **Login (benar)** lebih dulu. Koleksi ini memakai akun `demo@letcycle.test` / `LetCycle2026`, yang khusus untuk REST API.

### Database

- **SQLite (Laravel):** dipakai Kelola Produk (`/admin/login`) dan REST API. Isinya terpisah dari produk di Marketplace.
- **Supabase:** dipakai halaman web dan aplikasi mobile. Datanya dijaga Row Level Security, dan repo ini hanya memuat publishable key.
- **Berkas di `supabase/`:** hanya dokumentasi. Jangan menjalankan `setup.sql` di proyek yang sudah berisi data, karena beberapa fungsi akan kembali ke versi lama.

### Struktur proyek

```text
app/              Controller, middleware, validasi, dan model
data/             Sumber data awal untuk seeder
database/         Migration dan seeder
php-prosedural/   Materi PHP prosedural
postman/          Koleksi Postman
public/           Semua halaman web, gambar, dan aset
resources/        Sumber Tailwind dan view Blade
routes/           Route web dan API
supabase/         Skema dan salinan migrasi Supabase
tests/            Tes otomatis
```

### Kendala umum

| Kendala | Solusi |
|---|---|
| `ext-sodium is missing` | Aktifkan `extension=sodium` di `php.ini` |
| `composer install` gagal di folder OneDrive | Jeda sinkronisasi atau pindahkan proyek |
| Tampilan tidak berubah setelah diedit | Jalankan `npm run build` |
| Halaman kosong saat berkas HTML dibuka langsung | Buka lewat `npm start` |

Sumber dan lisensi gambar ada di [SUMBER.md](public/images/SUMBER.md).
