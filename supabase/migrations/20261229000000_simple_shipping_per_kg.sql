-- =====================================================================================================
-- LetCycle — Ongkir sederhana per kg (tanpa Reguler/Kargo).
-- Jalankan SETELAH 20261228000000_push_diagnostics.sql. Aman dijalankan ulang. Tidak menghapus tabel/kolom/data.
--
--   ongkir per toko = berat paket (kg, dibulatkan ke atas, minimal 1 kg) × tarif wilayah
--   berat paket     = yang lebih besar antara berat timbangan dan berat volume (p × l × t cm ÷ volumetric_divisor)
--   tarif wilayah   = rate_same_city (Rp4.000) / rate_same_province (Rp6.000) / rate_other_province (Rp8.000)
--
-- * Kolom tarif lama (rate_reguler_*, rate_kargo_*, cargo_threshold_kg) DIBIARKAN supaya pesanan lama tetap terbaca;
--   tidak dipakai lagi untuk perhitungan baru. orders.shipping_service untuk pesanan baru = null.
-- * Tarif baru ditambahkan sebagai kolom dengan nilai bawaan: menjalankan ulang migrasi TIDAK menimpa tarif yang sudah
--   diganti admin. Pembagi volume diubah ke 5.000 hanya bila masih 6.000.
-- * shipping_quote(bigint) dan checkout(bigint) tidak diubah: keduanya tetap memanggil shipping_breakdown, jadi ongkir
--   yang tampil = ongkir yang tersimpan di pesanan. Kolom hasil shipping_breakdown tetap sama (kolom "service" = null).
-- * Pesanan lama tidak berubah (ongkirnya tersimpan di orders).
-- PERINGATAN: menjalankan ulang 20261223000000_shipping_zones.sql setelah file ini mengembalikan shipping_breakdown ke
-- rumus lama. Bila itu terjadi, jalankan ulang file ini.
-- =====================================================================================================

alter table public.app_settings add column if not exists rate_same_city      integer not null default 4000 check (rate_same_city > 0);
alter table public.app_settings add column if not exists rate_same_province  integer not null default 6000 check (rate_same_province > 0);
alter table public.app_settings add column if not exists rate_other_province integer not null default 8000 check (rate_other_province > 0);

update public.app_settings set volumetric_divisor = 5000 where id = 1 and volumetric_divisor = 6000;
alter table public.app_settings alter column volumetric_divisor set default 5000;

-- Admin boleh mengubah tarif baru (kebijakan "admin mengubah" sudah ada).
grant update (rate_same_city, rate_same_province, rate_other_province, volumetric_divisor) on public.app_settings to authenticated;

-- SATU fungsi perhitungan (dipakai shipping_quote & checkout). Kolom hasil sama dengan versi sebelumnya.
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
        rate := case z when 'same_city' then s.rate_same_city
                       when 'same_province' then s.rate_same_province
                       else s.rate_other_province end;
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
        service := null;              -- Reguler/Kargo tidak dipakai lagi.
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
