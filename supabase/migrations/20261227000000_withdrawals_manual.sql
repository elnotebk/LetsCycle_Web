-- =====================================================================================================
-- LetCycle — Fase 5: tarik saldo dengan transfer MANUAL oleh admin.
-- Jalankan SETELAH 20261226000000_shipments_couriers.sql. Aman dijalankan ulang. Tidak menghapus tabel/kolom/data.
--
-- Status: requested (Menunggu transfer) -> paid (Sudah ditransfer) atau rejected (Ditolak).
--         Data lama 'processed' (uang simulasi) tetap sah dan tetap tampil di riwayat.
-- Saldo langsung berkurang saat diajukan (requested ikut dihitung), dan kembali bila ditolak.
-- Nomor rekening lengkap disimpan di tabel terpisah yang HANYA bisa dibaca admin; penjual melihat 4 digit terakhir.
-- Transfer dilakukan admin sendiri di luar aplikasi; database hanya mencatat nomor referensinya.
--
-- Kompatibilitas web: request_withdrawal tetap bisa dipanggil dengan 3 argumen (p_amount, p_bank, p_account);
-- argumen ke-4 (nama pemilik rekening) boleh kosong. Versi 3 argumen lama dihapus agar tidak ada dua fungsi
-- bernama sama (PostgREST akan bingung memilih).
-- =====================================================================================================

-- -----------------------------------------------------------------------------------------------------
-- 1. Kolom & status baru
-- -----------------------------------------------------------------------------------------------------
alter table public.withdrawals add column if not exists account_holder text
    check (account_holder is null or char_length(btrim(account_holder)) between 2 and 80);
alter table public.withdrawals add column if not exists reference text
    check (reference is null or char_length(btrim(reference)) between 3 and 60);
alter table public.withdrawals add column if not exists reject_reason text
    check (reject_reason is null or char_length(btrim(reject_reason)) between 5 and 300);
alter table public.withdrawals add column if not exists processed_by uuid references public.profiles (id) on delete set null;
alter table public.withdrawals add column if not exists processed_at timestamptz;

alter table public.withdrawals drop constraint if exists withdrawals_status_check;
alter table public.withdrawals add constraint withdrawals_status_check
    check (status in ('processed', 'requested', 'paid', 'rejected'));
alter table public.withdrawals alter column status set default 'requested';

create index if not exists withdrawals_status_idx on public.withdrawals (status, created_at);

-- -----------------------------------------------------------------------------------------------------
-- 2. Nomor rekening lengkap: hanya admin yang bisa membaca. Tidak ada yang bisa menulis langsung.
-- -----------------------------------------------------------------------------------------------------
create table if not exists public.withdrawal_accounts (
    withdrawal_id  bigint      primary key references public.withdrawals (id) on delete cascade,
    account_number text        not null check (account_number ~ '^[0-9]{6,20}$'),
    created_at     timestamptz not null default now()
);
alter table public.withdrawal_accounts enable row level security;
drop policy if exists "withdrawal_accounts: hanya admin" on public.withdrawal_accounts;
create policy "withdrawal_accounts: hanya admin" on public.withdrawal_accounts
    for select to authenticated using (public.is_admin());
revoke all on public.withdrawal_accounts from anon, authenticated;
grant select on public.withdrawal_accounts to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 3. Saldo: penarikan yang ditolak tidak dihitung (saldo kembali). Tanda tangan sama dengan versi web.
--    available = subtotal pesanan selesai - (menunggu transfer + sudah ditransfer)
--    withdrawn = yang sudah ditransfer saja
-- -----------------------------------------------------------------------------------------------------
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
        select coalesce(sum(w.amount) filter (where w.status in ('requested', 'paid', 'processed')), 0)::integer as reserved,
               coalesce(sum(w.amount) filter (where w.status in ('paid', 'processed')), 0)::integer as sent
        from public.withdrawals w, env
        where w.seller_id = auth.uid() and w.payment_environment = env.name
    )
    select earned.done - paid_out.reserved, earned.hold, paid_out.sent from earned, paid_out
$$;
revoke execute on function public.seller_balance() from public, anon;
grant execute on function public.seller_balance() to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 4. Pengajuan penarikan (penjual)
-- -----------------------------------------------------------------------------------------------------
drop function if exists public.request_withdrawal(integer, text, text);

create or replace function public.request_withdrawal(p_amount integer, p_bank text, p_account text, p_holder text default null)
returns public.withdrawals
language plpgsql
security definer
set search_path = ''
as $$
declare
    digits text := regexp_replace(coalesce(p_account, ''), '[^0-9]', '', 'g');
    holder text := nullif(btrim(coalesce(p_holder, '')), '');
    saldo  integer;
    env    text;
    w      public.withdrawals;
    shop   text;
begin
    if not public.is_active_seller() then
        raise exception 'Hanya penjual dengan toko aktif yang dapat menarik saldo.' using errcode = 'P0001';
    end if;
    if p_amount is null or p_amount < 10000 then
        raise exception 'Penarikan minimal Rp10.000.' using errcode = 'P0001';
    end if;
    if char_length(btrim(coalesce(p_bank, ''))) not between 2 and 40 then
        raise exception 'Nama bank/e-wallet 2–40 karakter.' using errcode = 'P0001';
    end if;
    if char_length(digits) not between 6 and 20 then
        raise exception 'Nomor rekening harus 6–20 digit.' using errcode = 'P0001';
    end if;
    if holder is not null and char_length(holder) not between 2 and 80 then
        raise exception 'Nama pemilik rekening 2–80 karakter.' using errcode = 'P0001';
    end if;
    perform pg_advisory_xact_lock(hashtext(auth.uid()::text)); -- cegah dua penarikan bersamaan
    select available into saldo from public.seller_balance();
    if p_amount > saldo then
        raise exception 'Saldo tidak mencukupi.' using errcode = 'P0001';
    end if;

    insert into public.withdrawals (seller_id, amount, bank_name, account_masked, account_holder, status)
    values (auth.uid(), p_amount, btrim(p_bank), '****' || right(digits, 4), holder, 'requested')
    returning * into w;
    insert into public.withdrawal_accounts (withdrawal_id, account_number) values (w.id, digits);

    select payment_environment into env from public.app_settings where id = 1;
    select coalesce(shop_name, full_name) into shop from public.profiles where id = auth.uid();
    perform public.notify_to(auth.uid(), 'Penarikan diajukan',
        'Penarikan Rp' || to_char(p_amount, 'FM999G999G999') || ' ke ' || btrim(p_bank) || ' ' || w.account_masked
            || ' menunggu transfer oleh admin.' || case when env = 'sandbox' then ' MODE UJI, tidak ada uang yang ditransfer.' else '' end,
        '/Seller/saldo.html', '/shop/balance');
    perform public.notify_admins_to('Permintaan penarikan baru',
        coalesce(shop, 'Penjual') || ' mengajukan penarikan Rp' || to_char(p_amount, 'FM999G999G999') || ' ke ' || btrim(p_bank) || '.',
        '/admin/withdrawals');
    return w;
end;
$$;
revoke execute on function public.request_withdrawal(integer, text, text, text) from public, anon;
grant execute on function public.request_withdrawal(integer, text, text, text) to authenticated;

-- Notifikasi ke semua admin, dengan tujuan layar mobile.
create or replace function public.notify_admins_to(p_title text, p_body text, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    admin_id uuid;
begin
    for admin_id in select u.id from auth.users u where u.raw_app_meta_data ->> 'role' = 'admin' loop
        perform public.notify_to(admin_id, p_title, p_body, null, p_url);
    end loop;
end;
$$;
revoke execute on function public.notify_admins_to(text, text, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 5. Admin: daftar, tandai sudah ditransfer, tolak. Hanya dari status 'requested' (tidak bisa dua kali).
-- -----------------------------------------------------------------------------------------------------
create or replace function public.admin_list_withdrawals(p_status text default 'requested')
returns table (
    id bigint, seller_id uuid, seller_name text, shop_name text, email text, amount integer, bank_name text,
    account_number text, account_masked text, account_holder text, status text, reference text, reject_reason text,
    payment_environment text, created_at timestamptz, processed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    perform public.require_admin();
    return query
        select w.id, w.seller_id, p.full_name, p.shop_name, u.email::text, w.amount, w.bank_name,
               a.account_number, w.account_masked, w.account_holder, w.status, w.reference, w.reject_reason,
               w.payment_environment, w.created_at, w.processed_at
        from public.withdrawals w
        left join public.profiles p on p.id = w.seller_id
        left join auth.users u on u.id = w.seller_id
        left join public.withdrawal_accounts a on a.withdrawal_id = w.id
        where (p_status = 'requested' and w.status = 'requested')
           or (p_status = 'done' and w.status <> 'requested')
        order by case when p_status = 'requested' then w.created_at end asc,
                 coalesce(w.processed_at, w.created_at) desc
        limit 200;
end;
$$;

create or replace function public.admin_mark_withdrawal_paid(p_withdrawal_id bigint, p_reference text)
returns public.withdrawals
language plpgsql
security definer
set search_path = ''
as $$
declare
    w public.withdrawals;
    ref text := btrim(coalesce(p_reference, ''));
begin
    perform public.require_admin();
    if char_length(ref) not between 3 and 60 then
        raise exception 'Isi nomor referensi transfer (3–60 karakter).' using errcode = 'P0001';
    end if;
    update public.withdrawals
    set status = 'paid', reference = ref, processed_by = auth.uid(), processed_at = now()
    where id = p_withdrawal_id and status = 'requested'
    returning * into w;
    if not found then
        raise exception 'Penarikan ini sudah diproses atau tidak ditemukan.' using errcode = 'P0001';
    end if;
    -- Nomor rekening TIDAK ditulis ke log.
    perform public.write_admin_log('withdrawal_paid', 'withdrawals', w.id::text,
        jsonb_build_object('amount', w.amount, 'bank', w.bank_name, 'account', w.account_masked, 'reference', ref));
    perform public.notify_to(w.seller_id, 'Penarikan sudah ditransfer',
        'Penarikan Rp' || to_char(w.amount, 'FM999G999G999') || ' ke ' || w.bank_name || ' ' || w.account_masked
            || ' sudah ditransfer admin. Referensi: ' || ref || '.',
        '/Seller/saldo.html', '/shop/balance');
    return w;
end;
$$;

create or replace function public.admin_reject_withdrawal(p_withdrawal_id bigint, p_reason text)
returns public.withdrawals
language plpgsql
security definer
set search_path = ''
as $$
declare
    w public.withdrawals;
    reason text := btrim(coalesce(p_reason, ''));
begin
    perform public.require_admin();
    if char_length(reason) not between 5 and 300 then
        raise exception 'Tulis alasan penolakan (5–300 karakter).' using errcode = 'P0001';
    end if;
    update public.withdrawals
    set status = 'rejected', reject_reason = reason, processed_by = auth.uid(), processed_at = now()
    where id = p_withdrawal_id and status = 'requested'
    returning * into w;
    if not found then
        raise exception 'Penarikan ini sudah diproses atau tidak ditemukan.' using errcode = 'P0001';
    end if;
    perform public.write_admin_log('withdrawal_rejected', 'withdrawals', w.id::text,
        jsonb_build_object('amount', w.amount, 'bank', w.bank_name, 'account', w.account_masked, 'reason', reason));
    perform public.notify_to(w.seller_id, 'Penarikan ditolak',
        'Penarikan Rp' || to_char(w.amount, 'FM999G999G999') || ' ditolak: ' || reason || '. Saldo sudah dikembalikan.',
        '/Seller/saldo.html', '/shop/balance');
    return w;
end;
$$;

revoke execute on function public.admin_list_withdrawals(text), public.admin_mark_withdrawal_paid(bigint, text),
    public.admin_reject_withdrawal(bigint, text) from public, anon;
grant execute on function public.admin_list_withdrawals(text), public.admin_mark_withdrawal_paid(bigint, text),
    public.admin_reject_withdrawal(bigint, text) to authenticated;
