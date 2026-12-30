-- =============================================================================
-- LetCycle Mobile — Week 11: Push notification
-- Jalankan SETELAH setup.sql (web) dan 20261220000000_mobile_additions.sql. Aman dijalankan ulang.
--
-- Alur:
--   (aksi di web/mobile) -> baris baru di public.notifications (riwayat in-app, sudah dipakai web)
--   -> trigger notifications_push (pg_net, asinkron setelah commit)
--   -> Edge Function send-push (service_role HANYA di function)
--   -> Expo Push API -> perangkat
--
-- Isi:
--   1. push_tokens.prefs + RPC register_push_token (dengan preferensi) & set_push_prefs
--   2. Notifikasi setoran selesai (deposits.status -> completed)
--   3. Notifikasi berita terbit (news.status -> published) untuk user yang mengaktifkan kategori berita
--   4. Trigger pengirim push (pg_net + Vault)
--   5. RPC send_test_notification (tombol "Kirim notifikasi uji" di Pengaturan)
--
-- Catatan untuk web: bagian 3 MENAMBAH trigger pada tabel news milik web. Perilaku web tidak berubah,
-- hanya muncul baris baru di tabel notifications (yang juga ditampilkan web sebagai riwayat).
--
-- SEBELUM MENJALANKAN bagian 4, buat 2 secret di Vault (Dashboard > Project Settings > Vault, atau SQL):
--   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-push', 'send_push_url');
--   select vault.create_secret('<string acak panjang>', 'send_push_secret');
-- dan set secret yang sama di Edge Function: SEND_PUSH_SECRET=<string acak panjang>.
-- Bila secret belum ada, notifikasi tetap tersimpan (hanya push yang dilewati). Lihat docs/week11-push.md.
-- =============================================================================


-- =============================================================================
-- 1. PREFERENSI PUSH PER PERANGKAT
-- Kategori: orders (pesanan & toko), deposits (setoran), news (berita). Geofence = notifikasi lokal.
-- =============================================================================

alter table public.push_tokens
    add column if not exists prefs jsonb not null default '{"orders": true, "deposits": true, "news": true}'::jsonb;
alter table public.push_tokens drop constraint if exists push_tokens_prefs_check;
alter table public.push_tokens add  constraint push_tokens_prefs_check check (jsonb_typeof(prefs) = 'object');

-- Ganti versi 3 argumen dengan versi yang menerima preferensi (hindari overload ambigu di PostgREST).
drop function if exists public.register_push_token(text, text, text);

create or replace function public.register_push_token(
    p_token text, p_platform text, p_device_name text default null, p_prefs jsonb default null
)
returns public.push_tokens
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    clean_prefs jsonb := jsonb_build_object(
        'orders',   coalesce((p_prefs ->> 'orders')::boolean, true),
        'deposits', coalesce((p_prefs ->> 'deposits')::boolean, true),
        'news',     coalesce((p_prefs ->> 'news')::boolean, true)
    );
    saved public.push_tokens;
begin
    if uid is null then
        raise exception 'Silakan masuk terlebih dahulu.' using errcode = '28000';
    end if;
    if p_prefs is not null and jsonb_typeof(p_prefs) <> 'object' then
        raise exception 'Preferensi notifikasi tidak valid.' using errcode = 'P0001';
    end if;
    -- Token yang sama dari perangkat yang kini dipakai akun lain berpindah ke akun ini.
    insert into public.push_tokens (user_id, token, platform, device_name, prefs)
    values (uid, p_token, p_platform, nullif(left(btrim(coalesce(p_device_name, '')), 100), ''), clean_prefs)
    on conflict (token) do update
        set user_id = excluded.user_id, platform = excluded.platform, device_name = excluded.device_name,
            prefs = case when p_prefs is null then public.push_tokens.prefs else excluded.prefs end,
            updated_at = now()
    returning * into saved;
    return saved;
end;
$$;

create or replace function public.set_push_prefs(p_token text, p_prefs jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
    update public.push_tokens
    set prefs = jsonb_build_object(
            'orders',   coalesce((p_prefs ->> 'orders')::boolean, true),
            'deposits', coalesce((p_prefs ->> 'deposits')::boolean, true),
            'news',     coalesce((p_prefs ->> 'news')::boolean, true)),
        updated_at = now()
    where token = p_token and user_id = auth.uid()
$$;

revoke execute on function public.register_push_token(text, text, text, jsonb), public.set_push_prefs(text, jsonb)
    from public, anon;
grant execute on function public.register_push_token(text, text, text, jsonb), public.set_push_prefs(text, jsonb)
    to authenticated;


-- =============================================================================
-- 2. SETORAN SELESAI -> NOTIFIKASI
-- =============================================================================

create or replace function public.notify_deposit_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    category_name text;
begin
    if new.status = 'completed' and old.status is distinct from 'completed' then
        select name into category_name from public.waste_categories where id = new.waste_category_id;
        insert into public.notifications (user_id, title, body, link, data)
        values (
            new.user_id,
            'Setoran selesai',
            -- Format Indonesia tanpa bergantung locale server: 2.50 -> "2,5", 12000 -> "12.000".
            'Setoran ' || replace(rtrim(rtrim(new.weight_kg::text, '0'), '.'), '.', ',') || ' kg ' || coalesce(category_name, 'sampah')
                || ' selesai, estimasi Rp' || replace(to_char(new.estimated_value, 'FM999,999,999'), ',', '.') || '.',
            null,
            jsonb_build_object('url', '/deposits', 'category', 'deposits')
        );
    end if;
    return new;
end;
$$;

drop trigger if exists deposits_notify_completed on public.deposits;
create trigger deposits_notify_completed after update of status on public.deposits
    for each row execute function public.notify_deposit_completed();


-- =============================================================================
-- 3. BERITA TERBIT -> NOTIFIKASI (hanya user dengan perangkat yang mengaktifkan kategori berita)
-- =============================================================================

create or replace function public.notify_news_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
        insert into public.notifications (user_id, title, body, link, data)
        select distinct t.user_id,
               'Berita baru',
               left(new.title, 150),
               null,
               jsonb_build_object('url', '/news/' || new.id, 'category', 'news')
        from public.push_tokens t
        join public.profiles p on p.id = t.user_id and p.status = 'active'
        where coalesce((t.prefs ->> 'news')::boolean, true);
    end if;
    return new;
end;
$$;

drop trigger if exists news_notify_published on public.news;
create trigger news_notify_published after insert or update of status on public.news
    for each row execute function public.notify_news_published();


-- =============================================================================
-- 4. PENGIRIM PUSH: setiap notifikasi baru -> Edge Function send-push (pg_net, asinkron)
-- Semua galat ditangkap: menyimpan notifikasi (dan transaksi pesanan/setoran) TIDAK boleh gagal
-- hanya karena push bermasalah.
-- =============================================================================

create extension if not exists pg_net with schema extensions;

create or replace function public.dispatch_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    fn_url text;
    fn_secret text;
begin
    select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'send_push_url' limit 1;
    select decrypted_secret into fn_secret from vault.decrypted_secrets where name = 'send_push_secret' limit 1;
    if fn_url is null or fn_secret is null then
        return new; -- Belum dikonfigurasi: riwayat in-app tetap tersimpan.
    end if;
    perform net.http_post(
        url := fn_url,
        body := jsonb_build_object('notification_id', new.id),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-send-push-secret', fn_secret),
        timeout_milliseconds := 5000
    );
    return new;
exception when others then
    raise warning 'dispatch_push gagal untuk notifikasi %: %', new.id, sqlerrm;
    return new;
end;
$$;

revoke execute on function public.dispatch_push(), public.notify_deposit_completed(), public.notify_news_published()
    from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
    for each row execute function public.dispatch_push();


-- =============================================================================
-- 5. NOTIFIKASI UJI (demo Week 11): melewati jalur yang sama dengan notifikasi sungguhan.
-- Dibatasi 1x per 20 detik per akun.
-- =============================================================================

create or replace function public.send_test_notification()
returns public.notifications
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    created public.notifications;
begin
    if uid is null then
        raise exception 'Silakan masuk terlebih dahulu.' using errcode = '28000';
    end if;
    if exists (
        select 1 from public.notifications
        where user_id = uid and data ->> 'test' = 'true' and created_at > now() - interval '20 seconds'
    ) then
        raise exception 'Tunggu sebentar sebelum mengirim notifikasi uji lagi.' using errcode = 'P0001';
    end if;
    insert into public.notifications (user_id, title, body, link, data)
    values (uid, 'Notifikasi uji LetCycle', 'Push notification berhasil sampai ke perangkatmu. Ketuk untuk membuka daftar notifikasi.',
            null, jsonb_build_object('url', '/notifications', 'category', 'orders', 'test', true))
    returning * into created;
    return created;
end;
$$;

revoke execute on function public.send_test_notification() from public, anon;
grant execute on function public.send_test_notification() to authenticated;
