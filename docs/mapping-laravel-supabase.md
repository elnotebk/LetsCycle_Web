# Pemetaan Laravel → Supabase (LetCycle)

Week 9–11 tetap berjalan di Laravel (`/admin/products`, `/api/v1/*`) sebagai bukti materi.
Week 12 dan seterusnya memakai Supabase (Auth, PostgREST, Row Level Security, Storage),
backend yang sama dengan aplikasi mobile.

## Week 12 — File Upload & Storage

| Laravel (slide) | LetCycle (Supabase) | Berkas |
|---|---|---|
| `$request->file('image')` | `<input type="file" name="image">` → objek `File` | `Seller/tambah-produk.html` |
| `'image' => 'required\|image\|max:2048'` | `ImageValidator.validate()` di browser + `file_size_limit` 2 MB & `allowed_mime_types` bucket di server | `Dashboard/src/validators/ImageValidator.js`, `supabase/setup.sql` §8 |
| `$file->store('programs', 'public')` | `storage.from('product-images').upload(path, file)` | `Dashboard/src/services/StorageService.js` |
| Nama file unik | `{user_id}/{uuid}.{ext}` (folder = pemilik) | `StorageService.buildPath()` |
| `Program::create([... 'image' => $path])` | `POST /rest/v1/products` dengan `image_path` | `ProductPublishService.create()` |
| Rollback bila simpan gagal | File yang sudah terunggah dihapus lagi | `ProductPublishService` |
| `php artisan storage:link` + `asset('storage/'.$path)` | `getPublicUrl(path)` | `StorageService.getPublicUrl()` |
| `Storage::delete($old)` | `storage.from(bucket).remove([...])` setelah update/hapus berhasil | `ProductPublishService.update()/remove()` |

## Week 13 — CORS & Integrasi API

| Laravel (slide) | LetCycle (Supabase) |
|---|---|
| `fetch('http://localhost:8000/api/programs')` | `ApiClient.get('products')` → `https://<proyek>.supabase.co/rest/v1/products` dengan header `apikey` + `Authorization: Bearer <jwt>` |
| `apiResource` index | `GET /rest/v1/products?select=...&order=created_at.desc` |
| show | `GET /rest/v1/products?id=eq.{id}` |
| store | `POST /rest/v1/products` + `Prefer: return=representation` → 201 |
| update | `PATCH /rest/v1/products?id=eq.{id}` |
| destroy | `DELETE /rest/v1/products?id=eq.{id}` |
| Respons `{ "data": [...] }` | Array JSON langsung `[...]` |
| Paginasi `->paginate(10)` | `limit` + `offset` + `Prefer: count=exact` → header `Content-Range: 0-9/12` |
| `config/cors.php` `allowed_origins` | CORS dikelola Supabase; dibuktikan di `api-test.html` |
| Respons 401 / 403 / 404 / 422 | `ApiClient.toError()` → pesan Bahasa Indonesia; pesan RPC (`P0001`) diteruskan apa adanya |

## Week 11 (lanjutan) — Auth, Role, Proteksi

| Laravel | LetCycle (Supabase) |
|---|---|
| `POST /api/v1/auth/login` → JWT | `supabase.auth.signInWithPassword()` → access + refresh token |
| `auth:api` middleware | JWT Supabase + policy RLS (`auth.uid()`) |
| `role:admin` middleware / Gate | `app_metadata.role` di JWT + fungsi `public.is_admin()` di policy |
| Route group untuk admin | `AuthGuard.requireRole('admin')` (tampilan) + RLS/fungsi `require_admin()` (keamanan) |
| Middleware khusus penjual | `AuthGuard.requireActiveShop()` + policy `is_active_seller()` |
| Controller berlogika bisnis | Fungsi RPC: `checkout`, `shipping_quote`, `ship_order`, `complete_order`, `admin_set_product_status`, ... |
| `php artisan migrate` / `db:seed` | Jalankan `supabase/setup.sql` lalu `supabase/seed.sql` di SQL Editor (hanya untuk proyek kosong), lalu migrasi dari repo mobile |

## Mengapa role ada di `app_metadata`, bukan `user_metadata`?

`user_metadata` bisa diubah pengguna sendiri lewat `supabase.auth.updateUser()`.
`app_metadata` hanya bisa diubah server (SQL / service role), jadi aman dipakai untuk hak akses:

```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}'
where email = 'admin@letcycle.test';
```

Pengguna tersebut harus **keluar lalu masuk lagi** agar token barunya membawa role admin.

## Fase 5–8 — Fitur aplikasi

| Laravel | LetCycle (Supabase) |
|---|---|
| `OrderController@store` dalam `DB::transaction()` | RPC `checkout(address_id)`: kunci stok (`for update`), satu pesanan per toko, kosongkan keranjang |
| Job/webhook pembayaran | Edge Function `create-qris`, `check-payment`, `midtrans-webhook` (kode di repo mobile) + tabel `payments` lewat Realtime |
| Method khusus `ship`, `complete` | RPC `process_order`, `ship_order`, `complete_order`, `request_return` (cek pelaku & status awal) |
| Event/Listener notifikasi | Trigger `orders_notify` & `admin_logs_notify` mengisi tabel `notifications` |
| `Gate::define('admin')` + controller admin | RPC `admin_*` memanggil `require_admin()` lalu menulis `admin_logs` |
| `Storage::delete($old)` saat ganti gambar | Avatar / sampul berita / foto produk lama dihapus setelah database berhasil diperbarui |
| Export CSV (`Excel::download`) | `downloadCsv()` di browser, dengan pencegahan formula injection |
| Seeder | `supabase/seed.sql` (kategori produk & sampah, lokasi TPS + telepon, berita) |
