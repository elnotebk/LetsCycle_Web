# LetCycle

LetCycle adalah aplikasi web untuk mengubah sampah rumah tangga menjadi nilai: mencatat setoran sampah, menemukan titik penukaran terdekat, serta membeli dan menjual produk daur ulang.

**Masalah yang diselesaikan.** Banyak orang mau memilah sampah, tetapi tidak tahu harus menyetor ke mana, berapa nilainya, dan bagaimana melacak hasilnya. Di sisi lain, perajin produk daur ulang sulit menjangkau pembeli. LetCycle menyatukan keduanya dalam satu akun.

**Target pengguna.**

- Warga yang ingin menyetor sampah terpilah dan melihat perkiraan nilainya
- Pembeli yang mencari produk daur ulang
- Perajin dan pelaku usaha kecil yang menjual produk daur ulang
- Pengelola yang memantau pengguna, transaksi, dan titik penukaran

Web ini memakai database yang sama dengan [aplikasi mobile LetCycle](https://github.com/Zundeyru/LetsCycle_Mobile).

## Screenshot

| Beranda | Marketplace |
|---|---|
| ![Beranda LetCycle](docs/images/beranda.webp) | ![Marketplace produk daur ulang](docs/images/marketplace.webp) |
| **Setoran Saya** | **Lacak Paket** |
| ![Halaman Setoran Saya](docs/images/setoran.webp) | ![Halaman Lacak Paket](docs/images/lacak-paket.webp) |
| **Ringkasan Toko** | **Panel Admin** |
| ![Ringkasan toko penjual](docs/images/ringkasan-toko.webp) | ![Beranda Panel Admin](docs/images/panel-admin.webp) |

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

- Video marketing: [TAUTAN_INSTAGRAM]
- Dipamerkan di [gitkarya.rajatransform.com](https://gitkarya.rajatransform.com)

## Tautan dan Dokumentasi

- [Repo aplikasi mobile](https://github.com/Zundeyru/LetsCycle_Mobile)
- [Catatan teknis: materi, endpoint, dan struktur proyek](docs/catatan-teknis.md)
- [Pemetaan Laravel ke Supabase](docs/mapping-laravel-supabase.md)
- [Sumber dan lisensi gambar](public/images/SUMBER.md)
