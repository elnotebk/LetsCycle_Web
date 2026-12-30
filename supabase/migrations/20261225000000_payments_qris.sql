-- =====================================================================================================
-- LetCycle Fase 3: uang simulasi menjadi Rp0 (riwayat tetap ada) + pembayaran QRIS lewat Midtrans Core API.
-- Jalankan di Supabase SQL Editor SETELAH 20261224000000_cheaper_shipping_rates.sql. Aman dijalankan berulang;
-- tidak menghapus tabel/kolom/data.
--
-- Alur bayar (semua angka & status hanya diubah DATABASE / Edge Function, aplikasi hanya menampilkan):
--   app -> Edge Function create-qris (login) -> payment_begin (cek pembeli, status, batas waktu, nominal dari DB)
--       -> Midtrans /v2/charge -> payment_attach (simpan URL QR)
--   Midtrans -> Edge Function midtrans-webhook (cek tanda tangan, lalu tanya ulang Status API)
--       -> payment_apply_status (idempoten: notifikasi ganda / tidak berurutan aman)
--   Lunas -> orders.status = 'paid' -> trigger orders_notify yang sudah ada memberi tahu penjual.
-- =====================================================================================================

-- -----------------------------------------------------------------------------------------------------
-- 1. Lingkungan uang: dummy (simulasi lama), sandbox (uji Midtrans), production (uang asli).
-- -----------------------------------------------------------------------------------------------------
alter table public.orders add column if not exists payment_environment text
    check (payment_environment is null or payment_environment in ('dummy', 'sandbox', 'production'));
alter table public.orders add column if not exists payment_method text
    check (payment_method is null or payment_method in ('simulasi', 'qris'));
alter table public.withdrawals add column if not exists payment_environment text
    check (payment_environment is null or payment_environment in ('dummy', 'sandbox', 'production'));

-- Tandai transaksi simulasi lama. Syarat "masih kosong" WAJIB: menjalankan ulang migrasi ini tidak boleh
-- menandai transaksi asli (yang lingkungannya sudah terisi saat lunas / saat diajukan).
update public.orders set payment_environment = 'dummy', payment_method = coalesce(payment_method, 'simulasi')
where paid_at is not null and payment_environment is null;
update public.withdrawals set payment_environment = 'dummy' where payment_environment is null;

-- Penarikan baru otomatis mendapat lingkungan yang sedang aktif (agar tidak pernah "kosong" lagi).
create or replace function public.withdrawals_set_environment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.payment_environment is null then
        select s.payment_environment into new.payment_environment from public.app_settings s where s.id = 1;
    end if;
    return new;
end;
$$;
revoke execute on function public.withdrawals_set_environment() from public, anon, authenticated;
drop trigger if exists withdrawals_set_environment on public.withdrawals;
create trigger withdrawals_set_environment before insert on public.withdrawals
    for each row execute function public.withdrawals_set_environment();

-- Saldo hanya dari transaksi di lingkungan yang aktif -> semua saldo lama (simulasi) langsung Rp0, dan uang uji
-- (sandbox) tidak pernah bercampur dengan uang asli (production). Tanda tangan fungsi tidak berubah (dipakai web).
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
        select coalesce(sum(o.subtotal) filter (where o.status = 'completed'), 0)::integer as done,
               coalesce(sum(o.subtotal) filter (where o.status in ('paid', 'packed', 'shipped', 'return_requested')), 0)::integer as hold
        from public.orders o, env
        where o.seller_id = auth.uid() and o.payment_environment = env.name
    ), paid_out as (
        select coalesce(sum(w.amount), 0)::integer as total
        from public.withdrawals w, env
        where w.seller_id = auth.uid() and w.payment_environment = env.name
    )
    select earned.done - paid_out.total, earned.hold, paid_out.total from earned, paid_out
$$;

-- -----------------------------------------------------------------------------------------------------
-- 2. Tabel pembayaran. Pembeli hanya membaca miliknya; TIDAK ADA yang bisa menulis langsung (hanya fungsi
--    service_role yang dipanggil Edge Function).
-- -----------------------------------------------------------------------------------------------------
create table if not exists public.payments (
    id                bigint      generated always as identity primary key,
    order_id          bigint      not null references public.orders (id) on delete cascade,
    attempt           integer     not null check (attempt >= 1),
    midtrans_order_id text        not null unique check (midtrans_order_id ~ '^[A-Za-z0-9-]{4,50}$'),
    amount            integer     not null check (amount > 0),
    status            text        not null default 'pending'
                                  check (status in ('pending', 'settled', 'expired', 'failed', 'refund_needed')),
    environment       text        not null check (environment in ('sandbox', 'production')),
    qr_url            text        check (qr_url is null or qr_url ~ '^https://'),
    transaction_id    text,
    expires_at        timestamptz not null,
    settled_at        timestamptz,
    last_status       jsonb,
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now(),
    unique (order_id, attempt)
);
create index if not exists payments_order_idx on public.payments (order_id, attempt desc);

alter table public.payments enable row level security;
drop policy if exists "payments: pembeli pesanan atau admin" on public.payments;
create policy "payments: pembeli pesanan atau admin" on public.payments
    for select to authenticated using (
        public.is_admin()
        or exists (select 1 from public.orders o where o.id = payments.order_id and o.buyer_id = (select auth.uid()))
    );
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

drop trigger if exists payments_set_updated_at on public.payments;
create trigger payments_set_updated_at before update on public.payments
    for each row execute function public.set_updated_at();

-- Realtime (layar bayar berubah otomatis saat lunas). Tetap mengikuti RLS di atas.
do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                       and schemaname = 'public' and tablename = 'payments') then
        execute 'alter publication supabase_realtime add table public.payments';
    end if;
end;
$$;

-- -----------------------------------------------------------------------------------------------------
-- 3. Tutup celah bayar gratis: pay_order (dipakai web) SELALU menolak. Tanda tangan tidak berubah.
-- -----------------------------------------------------------------------------------------------------
create or replace function public.pay_order(p_order_id bigint)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
begin
    raise exception 'Pembayaran QRIS tersedia di aplikasi mobile LetCycle.' using errcode = 'P0001';
end;
$$;

-- -----------------------------------------------------------------------------------------------------
-- 4. Notifikasi ke semua admin (dipakai untuk pembayaran yang perlu dikembalikan).
-- -----------------------------------------------------------------------------------------------------
create or replace function public.notify_admins(p_title text, p_body text, p_link text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    admin_id uuid;
begin
    for admin_id in select u.id from auth.users u where u.raw_app_meta_data ->> 'role' = 'admin' loop
        perform public.notify(admin_id, p_title, p_body, p_link);
    end loop;
end;
$$;
revoke execute on function public.notify_admins(text, text, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 5. Fungsi khusus service_role (dipanggil Edge Function). Hak eksekusi dicabut dari public/anon/authenticated.
-- -----------------------------------------------------------------------------------------------------

-- Mulai / ambil pembayaran QRIS. Pemanggil = Edge Function create-qris setelah memastikan JWT pengguna.
-- Mengembalikan QR aktif bila masih ada; bila tidak, membuat percobaan baru (nominal & batas waktu dari DB).
create or replace function public.payment_begin(p_order_id bigint, p_buyer uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    o        public.orders;
    env      text;
    active   public.payments;
    next_try integer;
    p        public.payments;
begin
    select s.payment_environment into env from public.app_settings s where s.id = 1;
    select * into o from public.orders where id = p_order_id for update; -- cegah dua QR dibuat bersamaan
    if not found or o.buyer_id is distinct from p_buyer then
        raise exception 'Pesanan tidak ditemukan.' using errcode = 'P0001';
    end if;
    if o.status <> 'unpaid' then
        raise exception 'Pesanan ini tidak menunggu pembayaran.' using errcode = 'P0001';
    end if;
    if o.pay_deadline <= now() then
        -- Tidak memakai raise: galat akan membatalkan pembatalan pesanan itu sendiri (catatan sama di pay_order lama).
        perform public.cancel_expired_orders();
        return jsonb_build_object('error', 'expired', 'message', 'Batas waktu pembayaran sudah lewat; pesanan dibatalkan.');
    end if;

    select * into active from public.payments
    where order_id = o.id and status = 'pending' and environment = env and qr_url is not null
      and expires_at > now() + interval '30 seconds'
    order by attempt desc limit 1;
    if found then
        return jsonb_build_object('reuse', true, 'payment_id', active.id, 'midtrans_order_id', active.midtrans_order_id,
            'amount', active.amount, 'qr_url', active.qr_url, 'expires_at', active.expires_at, 'environment', active.environment,
            'order_code', o.code);
    end if;

    -- QR lama (kedaluwarsa / tanpa URL karena charge gagal) tidak dipakai lagi.
    update public.payments set status = 'expired'
    where order_id = o.id and status = 'pending' and (expires_at <= now() + interval '30 seconds' or qr_url is null or environment <> env);

    select coalesce(max(attempt), 0) + 1 into next_try from public.payments where order_id = o.id;
    insert into public.payments (order_id, attempt, midtrans_order_id, amount, environment, expires_at)
    values (o.id, next_try, o.code || '-' || next_try, o.total, env, least(now() + interval '15 minutes', o.pay_deadline))
    returning * into p;
    return jsonb_build_object('reuse', false, 'payment_id', p.id, 'midtrans_order_id', p.midtrans_order_id,
        'amount', p.amount, 'expires_at', p.expires_at, 'environment', p.environment, 'order_code', o.code,
        'expiry_minutes', greatest(1, floor(extract(epoch from (p.expires_at - now())) / 60))::integer);
end;
$$;

-- Simpan hasil charge Midtrans (URL gambar QR). Charge gagal -> failed.
create or replace function public.payment_attach(p_payment_id bigint, p_qr_url text, p_transaction_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if p_qr_url is null then
        update public.payments set status = 'failed' where id = p_payment_id and status = 'pending';
    else
        update public.payments set qr_url = p_qr_url, transaction_id = p_transaction_id
        where id = p_payment_id and status = 'pending';
    end if;
end;
$$;

-- Terapkan status dari Midtrans (webhook atau "Cek status"). IDEMPOTEN dan tahan urutan acak:
-- - pembayaran yang sudah settled/refund_needed tidak berubah lagi;
-- - 'pending' tidak pernah menimpa status akhir; nominal & lingkungan harus cocok.
create or replace function public.payment_apply_status(
    p_midtrans_order_id text,
    p_transaction_status text,
    p_fraud_status text,
    p_gross_amount numeric,
    p_environment text,
    p_payload jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    p public.payments;
    o public.orders;
    paid boolean := p_transaction_status = 'settlement'
                    or (p_transaction_status = 'capture' and coalesce(p_fraud_status, 'accept') = 'accept');
begin
    select * into p from public.payments where midtrans_order_id = p_midtrans_order_id for update;
    if not found then
        return 'unknown_payment';
    end if;
    if p.environment <> p_environment then
        return 'environment_mismatch';
    end if;
    if round(coalesce(p_gross_amount, -1)) <> p.amount then
        return 'amount_mismatch';
    end if;
    update public.payments set last_status = p_payload where id = p.id;

    if p.status in ('settled', 'refund_needed') then
        return 'already_final';
    end if;

    if paid then
        select * into o from public.orders where id = p.order_id for update;
        if o.status = 'unpaid' then
            update public.payments set status = 'settled', settled_at = now() where id = p.id;
            update public.orders
               set status = 'paid', paid_at = now(), payment_environment = p.environment, payment_method = 'qris'
             where id = o.id; -- trigger orders_notify memberi tahu penjual
            -- QR lain untuk pesanan yang sama tidak boleh dipakai lagi.
            update public.payments set status = 'expired' where order_id = o.id and id <> p.id and status = 'pending';
            return 'settled';
        end if;
        -- Uang masuk tetapi pesanan sudah dibatalkan / sudah dibayar lewat QR lain: JANGAN hidupkan pesanan.
        update public.payments set status = 'refund_needed', settled_at = now() where id = p.id;
        perform public.notify_admins(
            'Pembayaran perlu dikembalikan',
            'Pembayaran ' || p.midtrans_order_id || ' sebesar Rp' || replace(to_char(p.amount, 'FM999,999,999'), ',', '.')
                || ' masuk saat pesanan ' || o.code || ' berstatus ' || o.status || '. Kembalikan dana ke pembeli.',
            null);
        return 'refund_needed';
    end if;

    if p_transaction_status = 'expire' then
        update public.payments set status = 'expired' where id = p.id and status = 'pending';
        return 'expired';
    end if;
    if p_transaction_status in ('cancel', 'deny', 'failure') then
        update public.payments set status = 'failed' where id = p.id and status = 'pending';
        return 'failed';
    end if;
    return 'pending';
end;
$$;

-- Untuk Edge Function check-payment: pembayaran terbaru milik pembeli (memastikan pemanggil = pembeli).
create or replace function public.payment_latest_for_buyer(p_order_id bigint, p_buyer uuid)
returns public.payments
language sql
stable
security definer
set search_path = ''
as $$
    select p.* from public.payments p
    join public.orders o on o.id = p.order_id
    where p.order_id = p_order_id and o.buyer_id = p_buyer
    order by p.attempt desc
    limit 1
$$;

revoke execute on function public.payment_begin(bigint, uuid) from public, anon, authenticated;
revoke execute on function public.payment_attach(bigint, text, text) from public, anon, authenticated;
revoke execute on function public.payment_apply_status(text, text, text, numeric, text, jsonb) from public, anon, authenticated;
revoke execute on function public.payment_latest_for_buyer(bigint, uuid) from public, anon, authenticated;
grant execute on function public.payment_begin(bigint, uuid) to service_role;
grant execute on function public.payment_attach(bigint, text, text) to service_role;
grant execute on function public.payment_apply_status(text, text, text, numeric, text, jsonb) to service_role;
grant execute on function public.payment_latest_for_buyer(bigint, uuid) to service_role;
