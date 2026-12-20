-- =============================================================================
-- LetCycle — tambahan skema untuk aplikasi mobile (dipakai bersama web)
--
-- Jalankan SETELAH supabase/setup.sql (repo web) di Supabase Dashboard > SQL Editor > Run.
-- Hanya MENAMBAH (tabel/kolom/policy baru); tidak mengubah atau menghapus data web.
-- Aman dijalankan berulang (idempoten). Salin juga file ini ke repo web agar skema identik.
--
-- Isi:
--   1. tps_locations.geofence_radius_m  (Week 10: geofencing)
--   2. deposits + bucket deposit-photos  (Setoran sampah, Week 9)
--   3. push_tokens + RPC register/unregister (Week 11: push notification)
--   4. notifications.data               (tujuan navigasi di aplikasi mobile)
-- =============================================================================


-- =============================================================================
-- 1. GEOFENCE TPS
-- =============================================================================

alter table public.tps_locations add column if not exists geofence_radius_m integer not null default 150;
alter table public.tps_locations drop constraint if exists tps_locations_geofence_radius_check;
alter table public.tps_locations add  constraint tps_locations_geofence_radius_check
    check (geofence_radius_m between 50 and 5000);

-- Grant bersifat per kolom di setup.sql; tambahkan kolom baru (RLS tetap membatasi ke admin).
grant insert (geofence_radius_m), update (geofence_radius_m) on public.tps_locations to authenticated;


-- =============================================================================
-- 2. SETORAN SAMPAH (deposits)
-- Estimasi nilai dihitung DI DATABASE dari waste_categories.price_per_kg, bukan dari aplikasi,
-- sehingga harga tidak bisa dimanipulasi lewat request.
-- =============================================================================

create table if not exists public.deposits (
    id                uuid         primary key default gen_random_uuid(),
    user_id           uuid         not null default auth.uid() references public.profiles (id) on delete cascade,
    waste_category_id smallint     not null references public.waste_categories (id),
    tps_location_id   bigint       references public.tps_locations (id) on delete set null,
    weight_kg         numeric(6,2) not null check (weight_kg > 0 and weight_kg <= 500),
    estimated_value   integer      not null default 0 check (estimated_value >= 0),
    note              text         check (note is null or char_length(note) <= 300),
    -- Foto bukti (opsional): path di bucket deposit-photos, wajib di folder pemilik.
    photo_path        text         check (photo_path is null
                                          or (char_length(photo_path) <= 255 and starts_with(photo_path, user_id::text || '/'))),
    status            text         not null default 'scheduled'
                                   check (status in ('scheduled', 'completed', 'cancelled')),
    created_at        timestamptz  not null default now(),
    updated_at        timestamptz  not null default now(),
    completed_at      timestamptz
);

create index if not exists deposits_user_created_idx on public.deposits (user_id, created_at desc);
create index if not exists deposits_status_idx on public.deposits (status, created_at desc);

-- Validasi + hitung estimasi + atur alur status.
create or replace function public.deposits_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    category public.waste_categories;
begin
    if tg_op = 'INSERT' then
        new.status := 'scheduled';
        new.completed_at := null;
    end if;

    if tg_op = 'INSERT' or new.weight_kg is distinct from old.weight_kg
       or new.waste_category_id is distinct from old.waste_category_id then
        select * into category from public.waste_categories where id = new.waste_category_id;
        if not found or (tg_op = 'INSERT' and not category.is_active) then
            raise exception 'Kategori sampah tidak tersedia.' using errcode = 'P0001';
        end if;
        new.estimated_value := round(new.weight_kg * category.price_per_kg)::integer;
    end if;

    if tg_op = 'UPDATE' and new.status is distinct from old.status then
        -- Pengguna: dijadwalkan <-> selesai (toggle Week 9) atau membatalkan yang masih dijadwalkan.
        if not public.is_admin() and not (
            (old.status = 'scheduled' and new.status in ('completed', 'cancelled'))
            or (old.status = 'completed' and new.status = 'scheduled')
        ) then
            raise exception 'Status setoran tidak dapat diubah dari % ke %.', old.status, new.status
                using errcode = 'P0001';
        end if;
        new.completed_at := case when new.status = 'completed' then now() end;
    end if;

    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists deposits_guard on public.deposits;
create trigger deposits_guard before insert or update on public.deposits
    for each row execute function public.deposits_guard();

alter table public.deposits enable row level security;

drop policy if exists "deposits: pemilik atau admin melihat" on public.deposits;
create policy "deposits: pemilik atau admin melihat" on public.deposits
    for select to authenticated
    using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "deposits: pengguna aktif menambah miliknya" on public.deposits;
create policy "deposits: pengguna aktif menambah miliknya" on public.deposits
    for insert to authenticated
    with check (user_id = (select auth.uid()) and public.is_active_user());

drop policy if exists "deposits: pemilik atau admin mengubah" on public.deposits;
create policy "deposits: pemilik atau admin mengubah" on public.deposits
    for update to authenticated
    using (user_id = (select auth.uid()) or public.is_admin())
    with check (user_id = (select auth.uid()) or public.is_admin());

-- Hanya kolom ini yang boleh dikirim aplikasi; estimated_value & completed_at diisi trigger.
revoke all on public.deposits from anon, authenticated;
grant select on public.deposits to authenticated;
grant insert (waste_category_id, tps_location_id, weight_kg, note, photo_path) on public.deposits to authenticated;
grant update (status) on public.deposits to authenticated;

-- Bucket foto bukti setoran: privat (tidak ada URL publik), maks 2 MB, hanya gambar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('deposit-photos', 'deposit-photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
    set public             = excluded.public,
        file_size_limit    = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "deposit-photos: pemilik mengelola" on storage.objects;
create policy "deposit-photos: pemilik mengelola" on storage.objects
    for all to authenticated
    using (bucket_id = 'deposit-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id = 'deposit-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "deposit-photos: admin melihat" on storage.objects;
create policy "deposit-photos: admin melihat" on storage.objects
    for select to authenticated
    using (bucket_id = 'deposit-photos' and public.is_admin());


-- =============================================================================
-- 3. PUSH TOKEN PERANGKAT (Expo push token)
-- Satu token = satu perangkat. Bila perangkat dipakai akun lain, token pindah ke akun itu
-- lewat RPC (security definer), karena RLS tidak mengizinkan mengubah baris milik akun lain.
-- =============================================================================

create table if not exists public.push_tokens (
    id          bigint      generated always as identity primary key,
    user_id     uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
    token       text        not null unique check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$'),
    platform    text        not null check (platform in ('ios', 'android')),
    device_name text        check (device_name is null or char_length(device_name) <= 100),
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
drop policy if exists "push_tokens: hanya pemilik" on public.push_tokens;
create policy "push_tokens: hanya pemilik" on public.push_tokens
    for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_tokens from anon, authenticated;
grant select on public.push_tokens to authenticated;

create or replace function public.register_push_token(p_token text, p_platform text, p_device_name text default null)
returns public.push_tokens
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    saved public.push_tokens;
begin
    if uid is null then
        raise exception 'Silakan masuk terlebih dahulu.' using errcode = '28000';
    end if;
    insert into public.push_tokens (user_id, token, platform, device_name)
    values (uid, p_token, p_platform, nullif(left(btrim(coalesce(p_device_name, '')), 100), ''))
    on conflict (token) do update
        set user_id = excluded.user_id, platform = excluded.platform,
            device_name = excluded.device_name, updated_at = now()
    returning * into saved;
    return saved;
end;
$$;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
    delete from public.push_tokens where token = p_token and user_id = auth.uid()
$$;

revoke execute on function public.register_push_token(text, text, text), public.unregister_push_token(text)
    from public, anon;
grant execute on function public.register_push_token(text, text, text), public.unregister_push_token(text)
    to authenticated;


-- =============================================================================
-- 4. NOTIFIKASI: DATA NAVIGASI UNTUK MOBILE
-- Tabel notifications sudah ada di setup.sql (kolom link = tautan halaman web). Kolom data
-- menyimpan tujuan di aplikasi, mis. {"screen":"order","id":"12"}. Web tetap memakai link.
-- =============================================================================

alter table public.notifications add column if not exists data jsonb not null default '{}'::jsonb;
alter table public.notifications drop constraint if exists notifications_data_check;
alter table public.notifications add  constraint notifications_data_check check (jsonb_typeof(data) = 'object');
