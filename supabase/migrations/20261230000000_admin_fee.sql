-- =====================================================================================================
-- LetCycle — Biaya admin untuk LetCycle (dipotong dari penjual).
-- Jalankan SETELAH 20261229000000_simple_shipping_per_kg.sql. Aman dijalankan ulang. Tidak menghapus tabel/kolom/data.
--
--   biaya admin   = admin_fee_percent % × subtotal produk, dibulatkan ke rupiah terdekat (bawaan 5 %)
--   penjual terima = subtotal − biaya admin;  pembeli bayar = subtotal + ongkir (tidak ada tambahan)
--   ongkir tidak kena potongan.  Invarian: penjual terima + biaya admin + ongkir = total bayar.
--
-- * Persentase & biaya dikunci di orders SAAT pesanan dibuat (trigger before insert), jadi checkout(bigint) yang dipakai
--   web tidak berubah, dan mengganti persentase tidak mengubah pesanan yang sudah ada.
-- * Pesanan sebelum fitur ini: biaya admin 0 (kolom baru bernilai bawaan 0) → saldo lama tidak terpotong.
-- * Biaya admin menjadi pendapatan HANYA saat pesanan selesai (status completed). Batal / retur → tidak ada pendapatan.
-- * seller_balance(): tanda tangan sama; Tersedia & Tertahan memakai (subtotal − biaya admin); pemisahan sandbox/production
--   dan penarikan ditolak yang mengembalikan saldo tetap seperti versi sebelumnya.
-- PERINGATAN: menjalankan ulang migrasi lama (mis. 20261225/20261227) SETELAH file ini mengembalikan seller_balance ke versi
-- tanpa biaya admin. Jalankan migrasi ini PALING AKHIR (atau jalankan ulang setelahnya).
-- =====================================================================================================

-- 1. Pengaturan
alter table public.app_settings add column if not exists admin_fee_percent numeric(5,2) not null default 5
    check (admin_fee_percent between 0 and 30);
grant update (admin_fee_percent) on public.app_settings to authenticated;

-- 2. Pesanan: biaya admin yang terkunci saat checkout
alter table public.orders add column if not exists admin_fee_percent numeric(5,2) not null default 0
    check (admin_fee_percent between 0 and 30);
alter table public.orders add column if not exists admin_fee integer not null default 0
    check (admin_fee >= 0);
alter table public.orders drop constraint if exists orders_admin_fee_within_subtotal;
alter table public.orders add constraint orders_admin_fee_within_subtotal check (admin_fee <= subtotal);

create or replace function public.orders_set_admin_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    pct numeric;
begin
    -- Selalu dari pengaturan saat itu; nilai dari pemanggil diabaikan (tidak bisa diakali dari aplikasi/web).
    select admin_fee_percent into pct from public.app_settings where id = 1;
    new.admin_fee_percent := coalesce(pct, 0);
    new.admin_fee := round(new.subtotal * new.admin_fee_percent / 100.0)::integer;
    return new;
end;
$$;
revoke execute on function public.orders_set_admin_fee() from public, anon, authenticated;
drop trigger if exists orders_set_admin_fee on public.orders;
create trigger orders_set_admin_fee before insert on public.orders
    for each row execute function public.orders_set_admin_fee();

-- Biaya admin tidak bisa diubah setelah pesanan dibuat.
create or replace function public.orders_lock_admin_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    new.admin_fee_percent := old.admin_fee_percent;
    new.admin_fee := old.admin_fee;
    return new;
end;
$$;
revoke execute on function public.orders_lock_admin_fee() from public, anon, authenticated;
drop trigger if exists orders_lock_admin_fee on public.orders;
create trigger orders_lock_admin_fee before update of admin_fee, admin_fee_percent on public.orders
    for each row execute function public.orders_lock_admin_fee();

-- 3. Saldo penjual (tanda tangan sama): subtotal − biaya admin
create or replace function public.seller_balance()
returns table (available integer, on_hold integer, withdrawn integer)
language sql
stable
security definer
set search_path = ''
as $$
    with env as (
        select payment_environment as name from public.app_settings where id = 1
    ), earned as (
        select coalesce(sum(o.subtotal - o.admin_fee) filter (where o.status = 'completed'), 0)::integer as done,
               coalesce(sum(o.subtotal - o.admin_fee) filter (where o.status in ('paid', 'packed', 'shipped', 'return_requested')), 0)::integer as hold
        from public.orders o, env
        where o.seller_id = auth.uid() and o.payment_environment = env.name
    ), paid_out as (
        select coalesce(sum(w.amount) filter (where w.status in ('requested', 'paid', 'processed')), 0)::integer as reserved,
               coalesce(sum(w.amount) filter (where w.status in ('paid', 'processed')), 0)::integer as sent
        from public.withdrawals w, env
        where w.seller_id = auth.uid() and w.payment_environment = env.name
    )
    select earned.done - paid_out.reserved, earned.hold, paid_out.sent from earned, paid_out
$$;
revoke execute on function public.seller_balance() from public, anon;
grant execute on function public.seller_balance() to authenticated;

-- 4. Pendapatan LetCycle (khusus admin), hanya pesanan selesai di lingkungan pembayaran yang aktif.
--    Periode memakai waktu selesai (completed_at) zona Asia/Jakarta.
create or replace function public.admin_revenue()
returns table (period text, admin_fee bigint, completed_orders bigint, shipping_collected bigint, environment text)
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
            select o.admin_fee, o.shipping_fee, (o.completed_at at time zone 'Asia/Jakarta')::date as day
            from public.orders o
            where o.status = 'completed' and o.payment_environment = env and o.completed_at is not null
        ), periods(name, since) as (
            values ('today', today), ('7_days', today - 6), ('month', date_trunc('month', today)::date), ('all', null::date)
        )
        select p.name,
               coalesce(sum(d.admin_fee) filter (where p.since is null or d.day >= p.since), 0)::bigint,
               count(d.*) filter (where p.since is null or d.day >= p.since)::bigint,
               coalesce(sum(d.shipping_fee) filter (where p.since is null or d.day >= p.since), 0)::bigint,
               env
        from periods p left join done d on true
        group by p.name, p.since
        order by case p.name when 'today' then 1 when '7_days' then 2 when 'month' then 3 else 4 end;
end;
$$;

-- 5. Admin mengubah tarif ongkir & persentase biaya admin (tercatat di log admin).
create or replace function public.admin_update_fees(p_rate_same_city integer, p_rate_same_province integer,
                                                    p_rate_other_province integer, p_admin_fee_percent numeric)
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
    select * into before from public.app_settings where id = 1 for update;
    update public.app_settings
    set rate_same_city = p_rate_same_city, rate_same_province = p_rate_same_province,
        rate_other_province = p_rate_other_province, admin_fee_percent = round(p_admin_fee_percent, 2),
        updated_at = now()
    where id = 1
    returning * into after;
    perform public.write_admin_log('update_fees', 'app_settings', '1', jsonb_build_object(
        'before', jsonb_build_object('same_city', before.rate_same_city, 'same_province', before.rate_same_province,
                                     'other_province', before.rate_other_province, 'admin_fee_percent', before.admin_fee_percent),
        'after',  jsonb_build_object('same_city', after.rate_same_city, 'same_province', after.rate_same_province,
                                     'other_province', after.rate_other_province, 'admin_fee_percent', after.admin_fee_percent)));
    return after;
end;
$$;

revoke execute on function public.admin_revenue(), public.admin_update_fees(integer, integer, integer, numeric) from public, anon;
grant execute on function public.admin_revenue(), public.admin_update_fees(integer, integer, integer, numeric) to authenticated;
