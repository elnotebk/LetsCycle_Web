-- =====================================================================================================
-- LetCycle — Notifikasi sampai ke APK: jejak kiriman push, receipt Expo, dan berita untuk semua pengguna.
-- Jalankan SETELAH 20261227000000_withdrawals_manual.sql. Aman dijalankan ulang. Tidak menghapus tabel/kolom/data.
--
-- Hasil pengecekan 29 Des 2026 (cek-notifikasi): migrasi push, trigger, dan Vault sudah benar; send-push menjawab
-- 200, tetapi push_tokens = 0 ("no_tokens"), dan berita terbit tidak membuat riwayat karena notify_news_published
-- hanya menulis untuk pengguna yang PUNYA token push.
--
-- Isi:
--   1. push_deliveries: hasil setiap kiriman (tiket & receipt Expo), hanya admin yang membaca.
--   2. Berita terbit -> riwayat notifikasi untuk SEMUA pengguna aktif (push tetap hanya ke HP yang mengaktifkan
--      kategori Berita, difilter di send-push). Berita yang sama tidak pernah dikirim dua kali ke orang yang sama.
--   3. admin_push_health(): ringkasan untuk Panel Admin → Cek notifikasi (tanpa isi secret, tanpa token lengkap).
--   4. admin_check_push_receipts(): minta send-push mengambil receipt Expo sekarang.
-- Jalur push tetap SATU: notifications → dispatch_push → send-push → Expo → FCM.
-- =====================================================================================================

-- -----------------------------------------------------------------------------------------------------
-- 1. Jejak kiriman. Ditulis HANYA oleh send-push (service_role). Token tidak disimpan utuh.
-- -----------------------------------------------------------------------------------------------------
create table if not exists public.push_deliveries (
    id              bigint      generated always as identity primary key,
    notification_id bigint      references public.notifications (id) on delete set null,
    user_id         uuid        references public.profiles (id) on delete set null,
    token_hint      text        check (token_hint is null or char_length(token_hint) <= 16),
    status          text        not null check (status in ('no_tokens', 'request_error', 'ticket_error', 'ticket_ok', 'receipt_ok', 'receipt_error')),
    error_code      text        check (error_code is null or char_length(error_code) <= 60),
    error_message   text        check (error_message is null or char_length(error_message) <= 300),
    ticket_id       text        check (ticket_id is null or char_length(ticket_id) <= 100),
    created_at      timestamptz not null default now(),
    checked_at      timestamptz
);
create index if not exists push_deliveries_created_idx on public.push_deliveries (created_at desc);
create index if not exists push_deliveries_pending_idx on public.push_deliveries (created_at) where status = 'ticket_ok';

alter table public.push_deliveries enable row level security;
drop policy if exists "push_deliveries: hanya admin" on public.push_deliveries;
create policy "push_deliveries: hanya admin" on public.push_deliveries
    for select to authenticated using (public.is_admin());
revoke all on public.push_deliveries from anon, authenticated;
grant select on public.push_deliveries to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 2. Berita terbit -> riwayat untuk semua pengguna aktif. Edit berita yang sudah terbit tidak mengirim ulang;
--    terbit ulang (draf -> terbit lagi) juga tidak, karena dicek per pengguna lewat data.url.
-- -----------------------------------------------------------------------------------------------------
create or replace function public.notify_news_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    news_url text := '/news/' || new.id;
begin
    if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
        insert into public.notifications (user_id, title, body, link, data)
        select p.id, 'Berita baru', left(new.title, 150), null,
               jsonb_build_object('url', news_url, 'category', 'news')
        from public.profiles p
        where p.status = 'active'
          and not exists (select 1 from public.notifications n
                          where n.user_id = p.id and n.data ->> 'url' = news_url);
    end if;
    return new;
end;
$$;
revoke execute on function public.notify_news_published() from public, anon, authenticated;
drop trigger if exists news_notify_published on public.news;
create trigger news_notify_published after insert or update of status on public.news
    for each row execute function public.notify_news_published();

-- -----------------------------------------------------------------------------------------------------
-- 3. Ringkasan kesehatan push untuk admin. Secret hanya dilaporkan ADA/TIDAK; token hanya potongan akhir.
-- -----------------------------------------------------------------------------------------------------
create or replace function public.admin_push_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    url_value text;
    result jsonb;
begin
    perform public.require_admin();
    select decrypted_secret into url_value from vault.decrypted_secrets where name = 'send_push_url' limit 1;

    result := jsonb_build_object(
        'prefs_column', exists (select 1 from information_schema.columns
                                where table_schema = 'public' and table_name = 'push_tokens' and column_name = 'prefs'),
        'trigger_news', exists (select 1 from pg_trigger where tgname = 'news_notify_published' and not tgisinternal and tgenabled <> 'D'),
        'trigger_push', exists (select 1 from pg_trigger where tgname = 'notifications_push' and not tgisinternal and tgenabled <> 'D'),
        'secret_url', url_value is not null,
        'secret_url_matches', coalesce(url_value like '%/functions/v1/send-push', false),
        'secret_key', exists (select 1 from vault.decrypted_secrets where name = 'send_push_secret'),
        'devices', (select count(*) from public.push_tokens),
        'devices_android', (select count(*) from public.push_tokens where platform = 'android'),
        'devices_news', (select count(*) from public.push_tokens where coalesce((prefs ->> 'news')::boolean, true)),
        'users_with_device', (select count(distinct user_id) from public.push_tokens),
        'last_24h', coalesce((select jsonb_object_agg(status, n) from (
                        select status, count(*) as n from public.push_deliveries
                        where created_at > now() - interval '24 hours' group by status) s), '{}'::jsonb),
        'recent', coalesce((select jsonb_agg(row_to_json(d) order by d.created_at desc) from (
                        select pd.id, pd.created_at, pd.status, pd.error_code, pd.error_message, pd.token_hint,
                               n.title, coalesce(p.full_name, 'Pengguna') as recipient
                        from public.push_deliveries pd
                        left join public.notifications n on n.id = pd.notification_id
                        left join public.profiles p on p.id = pd.user_id
                        order by pd.created_at desc limit 10) d), '[]'::jsonb)
    );
    return result;
end;
$$;

-- Minta send-push mengambil receipt Expo untuk tiket "ok" yang sudah ≥ 15 menit (aturan dokumentasi Expo).
create or replace function public.admin_check_push_receipts()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    fn_url text;
    fn_secret text;
begin
    perform public.require_admin();
    select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'send_push_url' limit 1;
    select decrypted_secret into fn_secret from vault.decrypted_secrets where name = 'send_push_secret' limit 1;
    if fn_url is null or fn_secret is null then
        raise exception 'Secret Vault send_push_url / send_push_secret belum diisi.' using errcode = 'P0001';
    end if;
    perform net.http_post(
        url := fn_url,
        body := jsonb_build_object('check_receipts', true),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-send-push-secret', fn_secret),
        timeout_milliseconds := 10000
    );
    return 'Pengecekan receipt diminta. Muat ulang halaman ini beberapa detik lagi.';
end;
$$;

revoke execute on function public.admin_push_health(), public.admin_check_push_receipts() from public, anon;
grant execute on function public.admin_push_health(), public.admin_check_push_receipts() to authenticated;
