-- =====================================================================================================
-- LetCycle: tarif ongkir per kg diturunkan (permintaan pemilik proyek: ongkir terlalu mahal).
-- Jalankan di Supabase SQL Editor SETELAH 20261223000000_shipping_zones.sql. Aman dijalankan berulang.
--
--                         Reguler (<= 2 kg)   Kargo (> 2 kg)
--   sesama kota/kabupaten   8.000 -> 5.000      6.000 -> 3.500
--   sesama provinsi        10.000 -> 7.000      7.500 -> 5.000
--   antarprovinsi          15.000 -> 10.000    11.000 -> 7.000
--
-- Kargo dipilih >= 2/3 tarif Reguler agar paket 3 kg tidak lebih murah daripada paket 2 kg.
-- Hanya tarif yang MASIH bernilai lama yang diubah: tarif yang sudah diganti admin tidak ditimpa.
-- Pesanan lama tidak berubah (ongkirnya tersimpan di pesanan).
-- =====================================================================================================

update public.app_settings set rate_reguler_same_city      = 5000,  updated_at = now() where id = 1 and rate_reguler_same_city      = 8000;
update public.app_settings set rate_reguler_same_province  = 7000,  updated_at = now() where id = 1 and rate_reguler_same_province  = 10000;
update public.app_settings set rate_reguler_other_province = 10000, updated_at = now() where id = 1 and rate_reguler_other_province = 15000;
update public.app_settings set rate_kargo_same_city        = 3500,  updated_at = now() where id = 1 and rate_kargo_same_city        = 6000;
update public.app_settings set rate_kargo_same_province    = 5000,  updated_at = now() where id = 1 and rate_kargo_same_province    = 7500;
update public.app_settings set rate_kargo_other_province   = 7000,  updated_at = now() where id = 1 and rate_kargo_other_province   = 11000;

-- Nilai bawaan kolom ikut disamakan (untuk database baru).
alter table public.app_settings alter column rate_reguler_same_city      set default 5000;
alter table public.app_settings alter column rate_reguler_same_province  set default 7000;
alter table public.app_settings alter column rate_reguler_other_province set default 10000;
alter table public.app_settings alter column rate_kargo_same_city        set default 3500;
alter table public.app_settings alter column rate_kargo_same_province    set default 5000;
alter table public.app_settings alter column rate_kargo_other_province   set default 7000;
