-- =====================================================================================================
-- LetCycle Fase 2: kota se-Jawa, titik lokasi, dan ONGKIR BERBASIS BERAT per zona.
-- Jalankan di Supabase SQL Editor SETELAH 20261222000000_home_stats.sql. Aman dijalankan berulang;
-- tidak menghapus tabel/kolom/data. Dipakai bersama LetCycle Web (tanda tangan checkout tidak berubah).
--
-- Rumus (dihitung HANYA di database):
--   berat aktual  = Σ (berat_gram × qty) / 1000
--   berat volume  = Σ (panjang × lebar × tinggi cm × qty) / volumetric_divisor (6000)
--   berat tagih   = pembulatan KE ATAS dari yang terbesar, minimal 1 kg
--   layanan       = 'kargo' bila berat tagih > cargo_threshold_kg (2 kg), selain itu 'reguler'
--   zona          = sesama kota/kabupaten | sesama provinsi | beda provinsi (kota toko -> kota alamat)
--   ongkir/toko   = berat tagih × tarif zona & layanan, dibatasi max_shipping_fee bila diisi
-- =====================================================================================================

-- -----------------------------------------------------------------------------------------------------
-- 1. Daftar 119 kabupaten/kota di Pulau Jawa (6 provinsi) beserta titik pusatnya.
--    Sumber: github.com/cahyadsn/wilayah (lisensi MIT, (c) cahya dsn), mengacu Kepmendagri
--    No 300.2.2-2138 Tahun 2025. Disalin apa adanya dari letcycle_kota_jawa.sql.
--    Titik ini hanya perkiraan pusat wilayah.
-- -----------------------------------------------------------------------------------------------------
create table if not exists public.cities (
    code     text             primary key check (code ~ '^[0-9]{2}\.[0-9]{2}$'),
    name     text             not null,
    province text             not null,
    lat      double precision not null check (lat between -90 and 90),
    lng      double precision not null check (lng between -180 and 180)
);
alter table public.cities enable row level security;
drop policy if exists "cities: semua boleh melihat" on public.cities;
create policy "cities: semua boleh melihat" on public.cities for select to anon, authenticated using (true);
revoke all on public.cities from anon, authenticated;
grant select on public.cities to anon, authenticated;

insert into public.cities (code, name, province, lat, lng) values
    ('31.01', 'Kabupaten Administrasi Kepulauan Seribu', 'DKI Jakarta', -5.74648, 106.61316),
    ('31.71', 'Kota Administrasi Jakarta Pusat', 'DKI Jakarta', -6.17291, 106.8187),
    ('31.72', 'Kota Administrasi Jakarta Utara', 'DKI Jakarta', -6.12003, 106.8925),
    ('31.73', 'Kota Administrasi Jakarta Barat', 'DKI Jakarta', -6.18433, 106.73662),
    ('31.74', 'Kota Administrasi Jakarta Selatan', 'DKI Jakarta', -6.24778, 106.80764),
    ('31.75', 'Kota Administrasi Jakarta Timur', 'DKI Jakarta', -6.21369, 106.94401),
    ('32.01', 'Kabupaten Bogor', 'Jawa Barat', -6.47948, 106.82472),
    ('32.02', 'Kabupaten Sukabumi', 'Jawa Barat', -6.98916, 106.55022),
    ('32.03', 'Kabupaten Cianjur', 'Jawa Barat', -6.82275, 107.13948),
    ('32.04', 'Kabupaten Bandung', 'Jawa Barat', -7.02185, 107.52755),
    ('32.05', 'Kabupaten Garut', 'Jawa Barat', -7.20267, 107.88607),
    ('32.06', 'Kabupaten Tasikmalaya', 'Jawa Barat', -7.36104, 108.11308),
    ('32.07', 'Kabupaten Ciamis', 'Jawa Barat', -7.3259, 108.3514),
    ('32.08', 'Kabupaten Kuningan', 'Jawa Barat', -6.97586, 108.4831),
    ('32.09', 'Kabupaten Cirebon', 'Jawa Barat', -6.76453, 108.47862),
    ('32.10', 'Kabupaten Majalengka', 'Jawa Barat', -6.83627, 108.22756),
    ('32.11', 'Kabupaten Sumedang', 'Jawa Barat', -6.8612, 107.92062),
    ('32.12', 'Kabupaten Indramayu', 'Jawa Barat', -6.32708, 108.32321),
    ('32.13', 'Kabupaten Subang', 'Jawa Barat', -6.57129, 107.76235),
    ('32.14', 'Kabupaten Purwakarta', 'Jawa Barat', -6.55621, 107.44126),
    ('32.15', 'Kabupaten Karawang', 'Jawa Barat', -6.30162, 107.30488),
    ('32.16', 'Kabupaten Bekasi', 'Jawa Barat', -6.24745, 107.14845),
    ('32.17', 'Kabupaten Bandung Barat', 'Jawa Barat', -6.86522, 107.49198),
    ('32.18', 'Kabupaten Pangandaran', 'Jawa Barat', -7.61506, 108.49883),
    ('32.71', 'Kota Bogor', 'Jawa Barat', -6.59506, 106.79411),
    ('32.72', 'Kota Sukabumi', 'Jawa Barat', -6.91762, 106.93186),
    ('32.73', 'Kota Bandung', 'Jawa Barat', -6.91066, 107.60987),
    ('32.74', 'Kota Cirebon', 'Jawa Barat', -6.70674, 108.55825),
    ('32.75', 'Kota Bekasi', 'Jawa Barat', -6.23601, 106.99425),
    ('32.76', 'Kota Depok', 'Jawa Barat', -6.39417, 106.82269),
    ('32.77', 'Kota Cimahi', 'Jawa Barat', -6.87081, 107.55516),
    ('32.78', 'Kota Tasikmalaya', 'Jawa Barat', -7.31605, 108.19701),
    ('32.79', 'Kota Banjar', 'Jawa Barat', -7.36216, 108.55959),
    ('33.01', 'Kabupaten Cilacap', 'Jawa Tengah', -7.7256, 109.00954),
    ('33.02', 'Kabupaten Banyumas', 'Jawa Tengah', -7.4228, 109.23008),
    ('33.03', 'Kabupaten Purbalingga', 'Jawa Tengah', -7.38881, 109.36408),
    ('33.04', 'Kabupaten Banjarnegara', 'Jawa Tengah', -7.3957, 109.69607),
    ('33.05', 'Kabupaten Kebumen', 'Jawa Tengah', -7.66844, 109.65372),
    ('33.06', 'Kabupaten Purworejo', 'Jawa Tengah', -7.71397, 110.0083),
    ('33.07', 'Kabupaten Wonosobo', 'Jawa Tengah', -7.35833, 109.90516),
    ('33.08', 'Kabupaten Magelang', 'Jawa Tengah', -7.59698, 110.22353),
    ('33.09', 'Kabupaten Boyolali', 'Jawa Tengah', -7.54566, 110.6106),
    ('33.10', 'Kabupaten Klaten', 'Jawa Tengah', -7.71239, 110.59214),
    ('33.11', 'Kabupaten Sukoharjo', 'Jawa Tengah', -7.6646, 110.83587),
    ('33.12', 'Kabupaten Wonogiri', 'Jawa Tengah', -7.81506, 110.92568),
    ('33.13', 'Kabupaten Karanganyar', 'Jawa Tengah', -7.59552, 110.93964),
    ('33.14', 'Kabupaten Sragen', 'Jawa Tengah', -7.42635, 111.02318),
    ('33.15', 'Kabupaten Grobogan', 'Jawa Tengah', -7.08206, 110.91737),
    ('33.16', 'Kabupaten Blora', 'Jawa Tengah', -6.96972, 111.41492),
    ('33.17', 'Kabupaten Rembang', 'Jawa Tengah', -6.70347, 111.34262),
    ('33.18', 'Kabupaten Pati', 'Jawa Tengah', -6.75223, 111.03995),
    ('33.19', 'Kabupaten Kudus', 'Jawa Tengah', -6.80565, 110.8422),
    ('33.20', 'Kabupaten Jepara', 'Jawa Tengah', -6.59009, 110.66813),
    ('33.21', 'Kabupaten Demak', 'Jawa Tengah', -6.89135, 110.63839),
    ('33.22', 'Kabupaten Semarang', 'Jawa Tengah', -7.12896, 110.40409),
    ('33.23', 'Kabupaten Temanggung', 'Jawa Tengah', -7.31532, 110.18189),
    ('33.24', 'Kabupaten Kendal', 'Jawa Tengah', -6.92284, 110.20357),
    ('33.25', 'Kabupaten Batang', 'Jawa Tengah', -6.91071, 109.72968),
    ('33.26', 'Kabupaten Pekalongan', 'Jawa Tengah', -7.02504, 109.59115),
    ('33.27', 'Kabupaten Pemalang', 'Jawa Tengah', -6.89315, 109.38072),
    ('33.28', 'Kabupaten Tegal', 'Jawa Tengah', -6.99541, 109.12789),
    ('33.29', 'Kabupaten Brebes', 'Jawa Tengah', -6.87011, 109.03921),
    ('33.71', 'Kota Magelang', 'Jawa Tengah', -7.50371, 110.22147),
    ('33.72', 'Kota Surakarta', 'Jawa Tengah', -7.56926, 110.82946),
    ('33.73', 'Kota Salatiga', 'Jawa Tengah', -7.33044, 110.50083),
    ('33.74', 'Kota Semarang', 'Jawa Tengah', -6.98168, 110.41223),
    ('33.75', 'Kota Pekalongan', 'Jawa Tengah', -6.89695, 109.66208),
    ('33.76', 'Kota Tegal', 'Jawa Tengah', -6.87041, 109.13742),
    ('34.01', 'Kabupaten Kulon Progo', 'DI Yogyakarta', -7.85781, 110.15916),
    ('34.02', 'Kabupaten Bantul', 'DI Yogyakarta', -7.88619, 110.32784),
    ('34.03', 'Kabupaten Gunungkidul', 'DI Yogyakarta', -7.96408, 110.60154),
    ('34.04', 'Kabupaten Sleman', 'DI Yogyakarta', -7.71655, 110.35577),
    ('34.71', 'Kota Yogyakarta', 'DI Yogyakarta', -7.79991, 110.39137),
    ('35.01', 'Kabupaten Pacitan', 'Jawa Timur', -8.19448, 111.10317),
    ('35.02', 'Kabupaten Ponorogo', 'Jawa Timur', -7.87087, 111.46255),
    ('35.03', 'Kabupaten Trenggalek', 'Jawa Timur', -8.04791, 111.70915),
    ('35.04', 'Kabupaten Tulungagung', 'Jawa Timur', -8.06436, 111.90068),
    ('35.05', 'Kabupaten Blitar', 'Jawa Timur', -8.12393, 112.21307),
    ('35.06', 'Kabupaten Kediri', 'Jawa Timur', -7.80216, 112.04111),
    ('35.07', 'Kabupaten Malang', 'Jawa Timur', -8.10546, 112.57329),
    ('35.08', 'Kabupaten Lumajang', 'Jawa Timur', -8.13521, 113.22439),
    ('35.09', 'Kabupaten Jember', 'Jawa Timur', -8.16967, 113.70215),
    ('35.10', 'Kabupaten Banyuwangi', 'Jawa Timur', -8.22304, 114.36644),
    ('35.11', 'Kabupaten Bondowoso', 'Jawa Timur', -7.91444, 113.82185),
    ('35.12', 'Kabupaten Situbondo', 'Jawa Timur', -7.70734, 114.00178),
    ('35.13', 'Kabupaten Probolinggo', 'Jawa Timur', -7.76182, 113.41597),
    ('35.14', 'Kabupaten Pasuruan', 'Jawa Timur', -7.64901, 112.90516),
    ('35.15', 'Kabupaten Sidoarjo', 'Jawa Timur', -7.44717, 112.71808),
    ('35.16', 'Kabupaten Mojokerto', 'Jawa Timur', -7.46284, 112.43342),
    ('35.17', 'Kabupaten Jombang', 'Jawa Timur', -7.5564, 112.23461),
    ('35.18', 'Kabupaten Nganjuk', 'Jawa Timur', -7.60198, 111.9019),
    ('35.19', 'Kabupaten Madiun', 'Jawa Timur', -7.53854, 111.65348),
    ('35.20', 'Kabupaten Magetan', 'Jawa Timur', -7.65616, 111.32927),
    ('35.21', 'Kabupaten Ngawi', 'Jawa Timur', -7.40129, 111.44544),
    ('35.22', 'Kabupaten Bojonegoro', 'Jawa Timur', -7.14994, 111.88154),
    ('35.23', 'Kabupaten Tuban', 'Jawa Timur', -6.8961, 112.06506),
    ('35.24', 'Kabupaten Lamongan', 'Jawa Timur', -7.12103, 112.41543),
    ('35.25', 'Kabupaten Gresik', 'Jawa Timur', -7.17059, 112.59968),
    ('35.26', 'Kabupaten Bangkalan', 'Jawa Timur', -7.04639, 112.73707),
    ('35.27', 'Kabupaten Sampang', 'Jawa Timur', -7.18754, 113.23734),
    ('35.28', 'Kabupaten Pamekasan', 'Jawa Timur', -7.15688, 113.47188),
    ('35.29', 'Kabupaten Sumenep', 'Jawa Timur', -7.01403, 113.86353),
    ('35.71', 'Kota Kediri', 'Jawa Timur', -7.81219, 112.01428),
    ('35.72', 'Kota Blitar', 'Jawa Timur', -8.09917, 112.16455),
    ('35.73', 'Kota Malang', 'Jawa Timur', -7.97779, 112.63384),
    ('35.74', 'Kota Probolinggo', 'Jawa Timur', -7.75368, 113.21424),
    ('35.75', 'Kota Pasuruan', 'Jawa Timur', -7.64737, 112.90855),
    ('35.76', 'Kota Mojokerto', 'Jawa Timur', -7.46282, 112.43345),
    ('35.77', 'Kota Madiun', 'Jawa Timur', -7.6244, 111.52065),
    ('35.78', 'Kota Surabaya', 'Jawa Timur', -7.25889, 112.74704),
    ('35.79', 'Kota Batu', 'Jawa Timur', -7.86252, 112.51335),
    ('36.01', 'Kabupaten Pandeglang', 'Banten', -6.31686, 106.11479),
    ('36.02', 'Kabupaten Lebak', 'Banten', -6.36077, 106.24619),
    ('36.03', 'Kabupaten Tangerang', 'Banten', -6.26963, 106.4844),
    ('36.04', 'Kabupaten Serang', 'Banten', -6.1153, 106.15202),
    ('36.71', 'Kota Tangerang', 'Banten', -6.16436, 106.64107),
    ('36.72', 'Kota Cilegon', 'Banten', -6.00981, 106.04213),
    ('36.73', 'Kota Serang', 'Banten', -6.1197, 106.17346),
    ('36.74', 'Kota Tangerang Selatan', 'Banten', -6.32157, 106.70774)
on conflict (code) do update set name = excluded.name, province = excluded.province, lat = excluded.lat, lng = excluded.lng;

-- -----------------------------------------------------------------------------------------------------
-- 2. Jarak garis lurus (km) dan validasi pin: pin harus berada <= 80 km dari pusat kota yang dipilih.
-- -----------------------------------------------------------------------------------------------------
create or replace function public.haversine_km(lat1 double precision, lng1 double precision,
                                                lat2 double precision, lng2 double precision)
returns double precision
language sql
immutable
set search_path = ''
as $$
    select 2 * 6371 * asin(sqrt(
        power(sin(radians(lat2 - lat1) / 2), 2)
        + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
    ));
$$;

create or replace function public.check_pin_near_city(p_city_code text, p_lat double precision, p_lng double precision)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
    c public.cities;
begin
    if p_lat is null or p_lng is null then
        return; -- Pin boleh kosong (dianjurkan, tidak wajib).
    end if;
    select * into c from public.cities where code = p_city_code;
    if not found then
        raise exception 'Pilih kota terlebih dahulu sebelum menandai titik lokasi.' using errcode = 'P0001';
    end if;
    if public.haversine_km(c.lat, c.lng, p_lat, p_lng) > 80 then
        raise exception 'Titik lokasi terlalu jauh dari %. Geser pin ke dalam wilayah kota yang dipilih.', c.name
            using errcode = 'P0001';
    end if;
end;
$$;

-- Kota dari TEKS lama (alamat/toko sebelum Fase 2, dan form web yang masih mengetik kota bebas).
-- Hanya mengembalikan kode bila hasilnya PASTI: nama lengkap persis ("Kota Malang"), atau nama tanpa awalan
-- Kota/Kabupaten yang hanya cocok dengan SATU kota ("Surabaya" -> Kota Surabaya). "Malang" (Kota & Kabupaten)
-- dianggap tidak dikenali -> pengguna diminta melengkapi kota. Tidak pernah menebak.
create or replace function public.city_code_from_text(p_text text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
    needle text := lower(btrim(coalesce(p_text, '')));
    core   text;
    found  text[];
begin
    if needle = '' then
        return null;
    end if;
    select array_agg(code) into found from public.cities where lower(name) = needle;
    if array_length(found, 1) = 1 then
        return found[1];
    end if;
    core := regexp_replace(needle, '^(kota administrasi|kabupaten administrasi|kota|kabupaten|kab\.?)\s+', '');
    select array_agg(code) into found
    from public.cities
    where regexp_replace(lower(name), '^(kota administrasi|kabupaten administrasi|kota|kabupaten)\s+', '') = core;
    return case when array_length(found, 1) = 1 then found[1] else null end;
end;
$$;

-- -----------------------------------------------------------------------------------------------------
-- 3. Alamat pembeli: kota (kode) + pin. Data lama boleh kosong; kolom teks `city` tetap diisi (dipakai web).
-- -----------------------------------------------------------------------------------------------------
alter table public.addresses add column if not exists city_code text references public.cities (code);
alter table public.addresses add column if not exists lat double precision;
alter table public.addresses add column if not exists lng double precision;
alter table public.addresses drop constraint if exists addresses_pin_pair;
alter table public.addresses add constraint addresses_pin_pair check (
    (lat is null and lng is null) or (lat between -90 and 90 and lng between -180 and 180)
);

create or replace function public.addresses_sync_city()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
    city_name text;
begin
    if new.city_code is not null then
        select name into city_name from public.cities where code = new.city_code;
        new.city := city_name; -- Nama kota resmi, agar web menampilkan teks yang sama.
    end if;
    perform public.check_pin_near_city(new.city_code, new.lat, new.lng);
    return new;
end;
$$;
drop trigger if exists addresses_sync_city on public.addresses;
create trigger addresses_sync_city before insert or update on public.addresses
    for each row execute function public.addresses_sync_city();

grant insert (city_code, lat, lng), update (city_code, lat, lng) on public.addresses to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 4. Lokasi toko: bisa jadi alamat rumah penjual -> hanya pemilik & admin yang boleh membaca.
--    Pembeli cukup melihat nama kota (profiles.shop_city, disinkronkan trigger di bawah).
-- -----------------------------------------------------------------------------------------------------
create table if not exists public.shop_locations (
    user_id    uuid        primary key default auth.uid() references public.profiles (id) on delete cascade,
    city_code  text        not null references public.cities (code),
    lat        double precision,
    lng        double precision,
    address    text        check (address is null or char_length(btrim(address)) between 5 and 300),
    updated_at timestamptz not null default now(),
    constraint shop_locations_pin_pair check (
        (lat is null and lng is null) or (lat between -90 and 90 and lng between -180 and 180)
    )
);
alter table public.shop_locations enable row level security;
drop policy if exists "shop_locations: pemilik atau admin melihat" on public.shop_locations;
create policy "shop_locations: pemilik atau admin melihat" on public.shop_locations
    for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "shop_locations: pemilik menambah" on public.shop_locations;
create policy "shop_locations: pemilik menambah" on public.shop_locations
    for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "shop_locations: pemilik mengubah" on public.shop_locations;
create policy "shop_locations: pemilik mengubah" on public.shop_locations
    for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "shop_locations: pemilik menghapus" on public.shop_locations;
create policy "shop_locations: pemilik menghapus" on public.shop_locations
    for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.shop_locations from anon, authenticated;
grant select, delete on public.shop_locations to authenticated;
grant insert (user_id, city_code, lat, lng, address), update (city_code, lat, lng, address)
    on public.shop_locations to authenticated;

create or replace function public.shop_locations_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    perform public.check_pin_near_city(new.city_code, new.lat, new.lng);
    new.updated_at := now();
    return new;
end;
$$;
drop trigger if exists shop_locations_validate on public.shop_locations;
create trigger shop_locations_validate before insert or update on public.shop_locations
    for each row execute function public.shop_locations_validate();

-- Nama kota toko di profil (dibaca publik & web) ikut kota yang dipilih.
create or replace function public.shop_locations_sync_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    update public.profiles p set shop_city = c.name
    from public.cities c
    where p.id = new.user_id and c.code = new.city_code and p.shop_city is distinct from c.name;
    return new;
end;
$$;
revoke execute on function public.shop_locations_sync_profile() from public, anon, authenticated;
drop trigger if exists shop_locations_sync_profile on public.shop_locations;
create trigger shop_locations_sync_profile after insert or update of city_code on public.shop_locations
    for each row execute function public.shop_locations_sync_profile();

-- -----------------------------------------------------------------------------------------------------
-- 5. Ukuran dus produk (cm) untuk berat volume. Produk lama tanpa ukuran: dihitung dari berat timbangan.
-- -----------------------------------------------------------------------------------------------------
alter table public.products add column if not exists length_cm smallint check (length_cm is null or length_cm between 1 and 300);
alter table public.products add column if not exists width_cm  smallint check (width_cm  is null or width_cm  between 1 and 300);
alter table public.products add column if not exists height_cm smallint check (height_cm is null or height_cm between 1 and 300);
alter table public.products drop constraint if exists products_dimensions_complete;
alter table public.products add constraint products_dimensions_complete check (
    (length_cm is null and width_cm is null and height_cm is null)
    or (length_cm is not null and width_cm is not null and height_cm is not null)
);
grant insert (length_cm, width_cm, height_cm), update (length_cm, width_cm, height_cm) on public.products to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 6. Pengaturan aplikasi (satu baris). Semua boleh membaca (tidak rahasia); hanya admin yang mengubah.
--    Tarif awal Rupiah per kg (zona x layanan) — dapat diubah admin kapan saja.
-- -----------------------------------------------------------------------------------------------------
create table if not exists public.app_settings (
    id                          smallint     primary key default 1 check (id = 1),
    volumetric_divisor          integer      not null default 6000  check (volumetric_divisor between 1000 and 10000),
    cargo_threshold_kg          numeric(6,2) not null default 2     check (cargo_threshold_kg > 0),
    rate_reguler_same_city      integer      not null default 8000  check (rate_reguler_same_city > 0),
    rate_reguler_same_province  integer      not null default 10000 check (rate_reguler_same_province > 0),
    rate_reguler_other_province integer      not null default 15000 check (rate_reguler_other_province > 0),
    rate_kargo_same_city        integer      not null default 6000  check (rate_kargo_same_city > 0),
    rate_kargo_same_province    integer      not null default 7500  check (rate_kargo_same_province > 0),
    rate_kargo_other_province   integer      not null default 11000 check (rate_kargo_other_province > 0),
    max_shipping_fee            integer      check (max_shipping_fee is null or max_shipping_fee > 0),
    payment_environment         text         not null default 'sandbox' check (payment_environment in ('sandbox', 'production')),
    updated_at                  timestamptz  not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;
alter table public.app_settings enable row level security;
drop policy if exists "app_settings: semua boleh melihat" on public.app_settings;
create policy "app_settings: semua boleh melihat" on public.app_settings for select to anon, authenticated using (true);
drop policy if exists "app_settings: admin mengubah" on public.app_settings;
create policy "app_settings: admin mengubah" on public.app_settings
    for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant update (volumetric_divisor, cargo_threshold_kg, rate_reguler_same_city, rate_reguler_same_province,
              rate_reguler_other_province, rate_kargo_same_city, rate_kargo_same_province, rate_kargo_other_province,
              max_shipping_fee, payment_environment) on public.app_settings to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 7. Rincian ongkir tersimpan di pesanan (pesanan lama tidak berubah saat tarif diganti). Boleh kosong
--    untuk pesanan lama.
-- -----------------------------------------------------------------------------------------------------
alter table public.orders add column if not exists origin_city_code      text;
alter table public.orders add column if not exists destination_city_code text;
alter table public.orders add column if not exists shipping_zone         text check (shipping_zone is null or shipping_zone in ('same_city', 'same_province', 'other_province'));
alter table public.orders add column if not exists shipping_service      text check (shipping_service is null or shipping_service in ('reguler', 'kargo'));
alter table public.orders add column if not exists actual_weight_kg      numeric(10,3);
alter table public.orders add column if not exists volume_weight_kg      numeric(10,3);
alter table public.orders add column if not exists billable_weight_kg    integer check (billable_weight_kg is null or billable_weight_kg >= 1);
alter table public.orders add column if not exists shipping_rate_per_kg  integer check (shipping_rate_per_kg is null or shipping_rate_per_kg > 0);

-- -----------------------------------------------------------------------------------------------------
-- 8. SATU fungsi perhitungan, dipakai shipping_quote (tampilan) DAN checkout (pesanan) -> angkanya sama.
--    Internal: tidak bisa dipanggil langsung oleh pengguna.
-- -----------------------------------------------------------------------------------------------------
create or replace function public.shipping_breakdown(p_buyer uuid, p_address_id bigint)
returns table (
    seller_id             uuid,
    shop_name             text,
    origin_city_code      text,
    origin_city_name      text,
    destination_city_code text,
    destination_city_name text,
    zone                  text,
    service               text,
    actual_weight_kg      numeric,
    volume_weight_kg      numeric,
    billable_weight_kg    integer,
    rate_per_kg           integer,
    shipping_fee          integer,
    subtotal              integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    s        public.app_settings;
    addr     public.addresses;
    dest     public.cities;
    origin   public.cities;
    r        record;
    z        text;
    svc      text;
    billable integer;
    rate     integer;
    fee      integer;
begin
    select * into s from public.app_settings where id = 1;
    select * into addr from public.addresses a where a.id = p_address_id and a.user_id = p_buyer;
    if not found then
        raise exception 'Alamat pengiriman tidak ditemukan.' using errcode = 'P0001';
    end if;
    -- Alamat lama / dari web tanpa kode kota: pakai teks kota bila hasilnya pasti.
    select * into dest from public.cities c where c.code = coalesce(addr.city_code, public.city_code_from_text(addr.city));
    if not found then
        raise exception 'Lengkapi kota pada alamat pengiriman dulu.' using errcode = 'P0001';
    end if;

    for r in
        select p.seller_id as sid,
               pr.shop_name as sname,
               pr.shop_city as scity,
               sum(p.price * c.qty)::integer as sub,
               sum(coalesce(p.weight_gram, 0)::numeric * c.qty) / 1000 as actual_kg,
               sum(coalesce(p.length_cm::numeric * p.width_cm * p.height_cm, 0) * c.qty) / s.volumetric_divisor as volume_kg
        from public.cart_items c
        join public.products p on p.id = c.product_id
        join public.profiles pr on pr.id = p.seller_id
        where c.user_id = p_buyer
        group by p.seller_id, pr.shop_name, pr.shop_city
        order by p.seller_id
    loop
        origin := null;
        -- Kota asal: lokasi toko; toko lama tanpa lokasi -> cocokkan nama kota di profil (harus persis).
        select c.* into origin
        from public.shop_locations l join public.cities c on c.code = l.city_code
        where l.user_id = r.sid;
        if origin.code is null then
            select c.* into origin from public.cities c where c.code = public.city_code_from_text(r.scity);
        end if;
        if origin.code is null then
            raise exception '% belum melengkapi kota asal pengiriman. Coba lagi nanti atau hubungi tokonya.',
                coalesce(r.sname, 'Salah satu toko') using errcode = 'P0001';
        end if;

        z := case when origin.code = dest.code then 'same_city'
                  when origin.province = dest.province then 'same_province'
                  else 'other_province' end;
        billable := greatest(1, ceil(greatest(r.actual_kg, r.volume_kg)))::integer;
        svc := case when billable > s.cargo_threshold_kg then 'kargo' else 'reguler' end;
        rate := case
            when svc = 'reguler' and z = 'same_city'     then s.rate_reguler_same_city
            when svc = 'reguler' and z = 'same_province' then s.rate_reguler_same_province
            when svc = 'reguler'                         then s.rate_reguler_other_province
            when z = 'same_city'                         then s.rate_kargo_same_city
            when z = 'same_province'                     then s.rate_kargo_same_province
            else s.rate_kargo_other_province end;
        fee := billable * rate;
        if s.max_shipping_fee is not null then
            fee := least(fee, s.max_shipping_fee);
        end if;

        seller_id := r.sid;
        shop_name := r.sname;
        origin_city_code := origin.code;
        origin_city_name := origin.name;
        destination_city_code := dest.code;
        destination_city_name := dest.name;
        zone := z;
        service := svc;
        actual_weight_kg := round(r.actual_kg, 3);
        volume_weight_kg := round(r.volume_kg, 3);
        billable_weight_kg := billable;
        rate_per_kg := rate;
        shipping_fee := fee;
        subtotal := r.sub;
        return next;
    end loop;
end;
$$;
revoke execute on function public.shipping_breakdown(uuid, bigint) from public, anon, authenticated;

-- Rincian ongkir per toko untuk keranjang pengguna yang sedang masuk (layar checkout).
create or replace function public.shipping_quote(p_address_id bigint)
returns table (
    seller_id             uuid,
    shop_name             text,
    origin_city_code      text,
    origin_city_name      text,
    destination_city_code text,
    destination_city_name text,
    zone                  text,
    service               text,
    actual_weight_kg      numeric,
    volume_weight_kg      numeric,
    billable_weight_kg    integer,
    rate_per_kg           integer,
    shipping_fee          integer,
    subtotal              integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception 'Silakan masuk terlebih dahulu.' using errcode = '28000';
    end if;
    return query select * from public.shipping_breakdown(auth.uid(), p_address_id);
end;
$$;
revoke execute on function public.shipping_quote(bigint) from public, anon;
grant execute on function public.shipping_quote(bigint) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 9. checkout: tanda tangan SAMA (dipakai web). Ongkir flat Rp9.000 diganti shipping_breakdown;
--    tidak pernah jatuh kembali ke tarif flat.
-- -----------------------------------------------------------------------------------------------------
create or replace function public.checkout(p_address_id bigint)
returns setof public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid       uuid := auth.uid();
    addr      public.addresses;
    b         record;
    new_order public.orders;
begin
    if uid is null then
        raise exception 'Silakan masuk terlebih dahulu.' using errcode = '28000';
    end if;
    if not public.is_active_user() then
        raise exception 'Akun Anda sedang ditangguhkan.' using errcode = 'P0001';
    end if;
    perform public.cancel_expired_orders();

    select * into addr from public.addresses where id = p_address_id and user_id = uid;
    if not found then
        raise exception 'Alamat pengiriman tidak ditemukan.' using errcode = 'P0001';
    end if;

    -- Kunci baris produk agar stok tidak terjual dua kali.
    perform 1 from public.products p
    join public.cart_items c on c.product_id = p.id and c.user_id = uid
    for update of p;

    if not exists (select 1 from public.cart_items where user_id = uid) then
        raise exception 'Keranjang masih kosong.' using errcode = 'P0001';
    end if;
    if exists (
        select 1 from public.cart_items c join public.products p on p.id = c.product_id
        where c.user_id = uid and (p.status <> 'active' or p.stock < c.qty or p.seller_id = uid)
    ) then
        raise exception 'Ada produk di keranjang yang tidak tersedia, stoknya kurang, atau milik toko Anda sendiri.'
            using errcode = 'P0001';
    end if;

    -- Satu pesanan per toko; ongkir dari fungsi yang SAMA dengan shipping_quote.
    for b in select * from public.shipping_breakdown(uid, p_address_id) loop
        insert into public.orders (
            code, buyer_id, seller_id, address_snapshot, subtotal, shipping_fee, total, pay_deadline,
            origin_city_code, destination_city_code, shipping_zone, shipping_service,
            actual_weight_kg, volume_weight_kg, billable_weight_kg, shipping_rate_per_kg
        )
        values (
            'LC-' || to_char(now() at time zone 'Asia/Jakarta', 'YYMMDD') || '-' || lpad(nextval('public.order_code_seq')::text, 4, '0'),
            uid, b.seller_id,
            jsonb_build_object('label', addr.label, 'recipient', addr.recipient, 'phone', addr.phone,
                               'full_address', addr.full_address, 'city', addr.city, 'city_code', addr.city_code,
                               'lat', addr.lat, 'lng', addr.lng),
            b.subtotal, b.shipping_fee, b.subtotal + b.shipping_fee, now() + interval '24 hours',
            b.origin_city_code, b.destination_city_code, b.zone, b.service,
            b.actual_weight_kg, b.volume_weight_kg, b.billable_weight_kg, b.rate_per_kg
        )
        returning * into new_order;

        insert into public.order_items (order_id, product_id, name_snapshot, price_snapshot, image_snapshot, qty)
        select new_order.id, p.id, p.name, p.price, p.image_path, c.qty
        from public.cart_items c join public.products p on p.id = c.product_id
        where c.user_id = uid and p.seller_id = b.seller_id;

        update public.products p set stock = p.stock - c.qty
        from public.cart_items c
        where c.user_id = uid and c.product_id = p.id and p.seller_id = b.seller_id;

        return next new_order;
    end loop;

    delete from public.cart_items where user_id = uid;
end;
$$;
-- create or replace mempertahankan hak eksekusi lama; ditegaskan ulang di sini.
revoke execute on function public.checkout(bigint) from public, anon;
grant execute on function public.checkout(bigint) to authenticated;
