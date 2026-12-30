-- =====================================================================================================
-- LetCycle — Produk stok habis tetap terlihat (berlabel "Stok habis"), seperti marketplace pada umumnya.
-- Jalankan SETELAH 20261231000000_buyer_service_fee.sql. Aman dijalankan ulang. Tidak menghapus tabel/kolom/data.
--
-- Sebelumnya publik hanya melihat produk 'active'; produk yang stoknya 0 (otomatis 'out_of_stock') hilang dari
-- marketplace untuk semua orang kecuali pemilik dan admin. Sekarang 'out_of_stock' ikut terlihat.
-- * 'draft' dan 'taken_down' tetap tersembunyi (hanya pemilik / admin).
-- * Membeli tetap tidak bisa: checkout() menolak produk yang statusnya bukan 'active' atau stoknya kurang.
-- * Foto produk mengikuti (policy product_images memeriksa produk lewat RLS yang sama).
-- * Marketplace web memfilter status=eq.active sendiri, jadi daftar produk web tidak berubah.
-- * Nama policy berbeda dari versi setup.sql: bila setup.sql web dijalankan ulang, policy lama dibuat lagi tetapi policy ini
--   tetap ada (policy permissive digabung dengan OR), jadi produk habis tetap terlihat.
-- =====================================================================================================

drop policy if exists "products: lihat aktif, milik sendiri, atau admin" on public.products;
drop policy if exists "products: lihat aktif/habis, milik sendiri, atau admin" on public.products;
create policy "products: lihat aktif/habis, milik sendiri, atau admin" on public.products
    for select to anon, authenticated
    using (status in ('active', 'out_of_stock') or seller_id = (select auth.uid()) or public.is_admin());
