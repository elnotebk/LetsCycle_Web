-- =====================================================================================================
-- LetCycle — Biaya layanan untuk PEMBELI (biaya admin di kedua belah pihak).
-- Jalankan SETELAH 20261230000000_admin_fee.sql. Aman dijalankan ulang. Tidak menghapus tabel/kolom/data.
--
--   biaya admin penjual  = admin_fee_percent % × subtotal produk (sudah ada, dipotong dari penjual)
--   biaya layanan pembeli = buyer_fee_percent % × subtotal produk, dibulatkan ke rupiah terdekat (bawaan 5 %)
--   pembeli bayar  = subtotal + ongkir + biaya layanan pembeli            (= orders.total = nominal QRIS)
--   penjual terima = subtotal − biaya admin penjual                       (seller_balance() TIDAK berubah)
--   pendapatan LetCycle = biaya admin penjual + biaya layanan pembeli    (hanya pesanan selesai)
--   Invarian: penjual terima + biaya admin + biaya layanan + ongkir = total bayar.
--
-- * checkout(bigint) dan shipping_quote(bigint) TIDAK diubah (dipakai web). Biaya layanan & total dihitung ulang oleh
--   trigger before insert pada orders, jadi pesanan dari web juga kena biaya yang sama dan tidak bisa diakali.
-- * Pratinjau untuk layar checkout: buyer_fee_quote(bigint) — rumus yang SAMA (buyer_fee_amount) dengan trigger.
-- * Pesanan lama: biaya layanan 0 (kolom baru bawaan 0), total tidak diubah.
-- * admin_revenue(): tanda tangan sama; kolom admin_fee sekarang = biaya admin penjual + biaya layanan pembeli.
--   Rincian per jenis: admin_revenue_split().
-- * admin_update_fees(int, int, int, numeric) tetap ada (persen pembeli tidak berubah); versi baru dengan 5 argumen
--   juga mengatur persen pembeli.
-- PERINGATAN: menjalankan ulang 20261230000000_admin_fee.sql SETELAH file ini mengembalikan admin_revenue() ke versi
-- tanpa biaya layanan pembeli. Jalankan ulang file ini sesudahnya.
-- =====================================================================================================

-- 1. Pengaturan
alter table public.app_settings add column if not exists buyer_fee_percent numeric(5,2) not null default 5
    check (buyer_fee_percent between 0 and 30);
grant update (buyer_fee_percent) on public.app_settings to authenticated;

-- 2. Pesanan: biaya layanan pembeli yang terkunci saat checkout
alter table public.orders add column if not exists buyer_fee_percent numeric(5,2) not null default 0
    check (buyer_fee_percent between 0 and 30);
alter table public.orders add column if not exists buyer_fee integer not null default 0
    check (buyer_fee >= 0);

-- Satu rumus untuk trigger dan pratinjau.
create or replace function public.buyer_fee_amount(p_subtotal integer, p_percent numeric)
returns integer
language sql
immutable
set search_path = ''
as $$
    select round(greatest(coalesce(p_subtotal, 0), 0) * coalesce(p_percent, 0) / 100.0)::integer
$$;
revoke execute on function public.buyer_fee_amount(integer, numeric) from public, anon;
grant execute on function public.buyer_fee_amount(integer, numeric) to authenticated;

create or replace function public.orders_set_buyer_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    pct numeric;
begin
    -- Selalu dari pengaturan saat itu; nilai dari pemanggil diabaikan. Total dihitung ulang di sini.
    select buyer_fee_percent into pct from public.app_settings where id = 1;
    new.buyer_fee_percent := coalesce(pct, 0);
    new.buyer_fee := public.buyer_fee_amount(new.subtotal, new.buyer_fee_percent);
    new.total := new.subtotal + new.shipping_fee + new.buyer_fee;
    return new;
end;
$$;
revoke execute on function public.orders_set_buyer_fee() from public, anon, authenticated;
drop trigger if exists orders_set_buyer_fee on public.orders;
create trigger orders_set_buyer_fee before insert on public.orders
    for each row execute function public.orders_set_buyer_fee();

-- Biaya layanan tidak bisa diubah setelah pesanan dibuat.
create or replace function public.orders_lock_buyer_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    new.buyer_fee_percent := old.buyer_fee_percent;
    new.buyer_fee := old.buyer_fee;
    return new;
end;
$$;
revoke execute on function public.orders_lock_buyer_fee() from public, anon, authenticated;
drop trigger if exists orders_lock_buyer_fee on public.orders;
create trigger orders_lock_buyer_fee before update of buyer_fee, buyer_fee_percent on public.orders
    for each row execute function public.orders_lock_buyer_fee();

-- 3. Pratinjau biaya layanan per toko untuk keranjang pembeli (sama dengan yang akan disimpan checkout).
create or replace function public.buyer_fee_quote(p_address_id bigint)
returns table (seller_id uuid, buyer_fee_percent numeric, buyer_fee integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    pct numeric;
begin
    if auth.uid() is null then
        raise exception 'Silakan masuk terlebih dahulu.' using errcode = '28000';
    end if;
    select s.buyer_fee_percent into pct from public.app_settings s where s.id = 1;
    pct := coalesce(pct, 0);
    return query
        select b.seller_id, pct, public.buyer_fee_amount(b.subtotal, pct)
        from public.shipping_breakdown(auth.uid(), p_address_id) b;
end;
$$;
revoke execute on function public.buyer_fee_quote(bigint) from public, anon;
grant execute on function public.buyer_fee_quote(bigint) to authenticated;

-- 4. Pendapatan LetCycle (tanda tangan sama): admin_fee = biaya admin penjual + biaya layanan pembeli.
create or replace function public.admin_revenue()
returns table (period text, admin_fee bigint, completed_orders bigint, shipping_collected bigint, environment text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    -- admin_revenue_split() memeriksa admin sendiri.
    return query
        select r.period, r.seller_fee + r.buyer_fee, r.completed_orders, r.shipping_collected, r.environment
        from public.admin_revenue_split() r;
end;
$$;

-- Rincian per jenis biaya (khusus admin), hanya pesanan selesai di lingkungan pembayaran yang aktif.
create or replace function public.admin_revenue_split()
returns table (period text, seller_fee bigint, buyer_fee bigint, completed_orders bigint, shipping_collected bigint, environment text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    env text;
    today date := (now() at time zone 'Asia/Jakarta')::date;
begin
    perform public.require_admin();
    select payment_environment into env from public.app_settings where id = 1;
    return query
        with done as (
            select o.admin_fee, o.buyer_fee, o.shipping_fee, (o.completed_at at time zone 'Asia/Jakarta')::date as day
            from public.orders o
            where o.status = 'completed' and o.payment_environment = env and o.completed_at is not null
        ), periods(name, since) as (
            values ('today', today), ('7_days', today - 6), ('month', date_trunc('month', today)::date), ('all', null::date)
        )
        select p.name,
               coalesce(sum(d.admin_fee) filter (where p.since is null or d.day >= p.since), 0)::bigint,
               coalesce(sum(d.buyer_fee) filter (where p.since is null or d.day >= p.since), 0)::bigint,
               count(d.*) filter (where p.since is null or d.day >= p.since)::bigint,
               coalesce(sum(d.shipping_fee) filter (where p.since is null or d.day >= p.since), 0)::bigint,
               env
        from periods p left join done d on true
        group by p.name, p.since
        order by case p.name when 'today' then 1 when '7_days' then 2 when 'month' then 3 else 4 end;
end;
$$;

-- 5. Admin mengubah tarif ongkir, biaya admin penjual, dan biaya layanan pembeli (tercatat di log admin).
create or replace function public.admin_update_fees(p_rate_same_city integer, p_rate_same_province integer,
                                                    p_rate_other_province integer, p_admin_fee_percent numeric,
                                                    p_buyer_fee_percent numeric)
returns public.app_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
    before public.app_settings;
    after  public.app_settings;
begin
    perform public.require_admin();
    if p_rate_same_city is null or p_rate_same_province is null or p_rate_other_province is null
       or p_rate_same_city not between 500 and 1000000 or p_rate_same_province not between 500 and 1000000
       or p_rate_other_province not between 500 and 1000000 then
        raise exception 'Tarif per kg harus antara Rp500 dan Rp1.000.000.' using errcode = 'P0001';
    end if;
    if p_admin_fee_percent is null or p_admin_fee_percent < 0 or p_admin_fee_percent > 30 then
        raise exception 'Biaya admin harus antara 0%% dan 30%%.' using errcode = 'P0001';
    end if;
    if p_buyer_fee_percent is null or p_buyer_fee_percent < 0 or p_buyer_fee_percent > 30 then
        raise exception 'Biaya layanan pembeli harus antara 0%% dan 30%%.' using errcode = 'P0001';
    end if;
    select * into before from public.app_settings where id = 1 for update;
    update public.app_settings
    set rate_same_city = p_rate_same_city, rate_same_province = p_rate_same_province,
        rate_other_province = p_rate_other_province, admin_fee_percent = round(p_admin_fee_percent, 2),
        buyer_fee_percent = round(p_buyer_fee_percent, 2), updated_at = now()
    where id = 1
    returning * into after;
    perform public.write_admin_log('update_fees', 'app_settings', '1', jsonb_build_object(
        'before', jsonb_build_object('same_city', before.rate_same_city, 'same_province', before.rate_same_province,
                                     'other_province', before.rate_other_province, 'admin_fee_percent', before.admin_fee_percent,
                                     'buyer_fee_percent', before.buyer_fee_percent),
        'after',  jsonb_build_object('same_city', after.rate_same_city, 'same_province', after.rate_same_province,
                                     'other_province', after.rate_other_province, 'admin_fee_percent', after.admin_fee_percent,
                                     'buyer_fee_percent', after.buyer_fee_percent)));
    return after;
end;
$$;

revoke execute on function public.admin_revenue(), public.admin_revenue_split(),
    public.admin_update_fees(integer, integer, integer, numeric, numeric) from public, anon;
grant execute on function public.admin_revenue(), public.admin_revenue_split(),
    public.admin_update_fees(integer, integer, integer, numeric, numeric) to authenticated;
