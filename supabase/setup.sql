-- =============================================================================
-- LetCycle — setup database Supabase
-- Jalankan seluruh isi file ini di Supabase Dashboard > SQL Editor > New query > Run.
-- Aman dijalankan berulang kali (idempoten): tabel/policy/trigger yang sudah ada
-- tidak diduplikasi. Dipakai bersama oleh web dan aplikasi mobile (Expo).
-- =============================================================================


-- =============================================================================
-- FASE A — Week 11: Authentication
-- Padanan Laravel: tabel users + JWT guard "api" + middleware auth:api.
-- Akun (email, password hash) disimpan Supabase di auth.users; data publik
-- pengguna disimpan di public.profiles (1 baris per akun).
-- =============================================================================

create table if not exists public.profiles (
    id          uuid        primary key references auth.users (id) on delete cascade,
    full_name   text        not null default 'Pengguna LetCycle'
                            check (char_length(btrim(full_name)) between 1 and 100),
    -- Path relatif file di bucket "avatars", mis. "<user_id>/1734190000-foto.jpg" (dipakai Fase B).
    avatar_path text        check (avatar_path is null or char_length(avatar_path) <= 255),
    created_at  timestamptz not null default now()
);

comment on table public.profiles is 'Profil publik pengguna LetCycle (id = auth.users.id).';

-- Profil otomatis dibuat saat pengguna mendaftar (padanan User::create() di AuthController@register).
-- security definer: berjalan dengan hak pemilik fungsi, karena pengguna baru belum boleh INSERT sendiri.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, full_name)
    values (
        new.id,
        coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'full_name'), 100), ''), 'Pengguna LetCycle')
    )
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- Akun yang sudah ada sebelum trigger dibuat juga diberi profil.
insert into public.profiles (id, full_name)
select u.id,
       coalesce(nullif(left(btrim(u.raw_user_meta_data ->> 'full_name'), 100), ''), 'Pengguna LetCycle')
from auth.users as u
on conflict (id) do nothing;

-- Row Level Security: padanan middleware auth:api + Policy di Laravel.
-- Tanpa policy yang cocok, request DITOLAK walau memakai publishable key.
alter table public.profiles enable row level security;

drop policy if exists "profiles: semua boleh melihat" on public.profiles;
create policy "profiles: semua boleh melihat"
    on public.profiles for select
    to anon, authenticated
    using (true);

drop policy if exists "profiles: pemilik boleh mengubah" on public.profiles;
create policy "profiles: pemilik boleh mengubah"
    on public.profiles for update
    to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

-- Tidak ada policy INSERT/DELETE: profil hanya dibuat trigger dan ikut terhapus bersama akunnya.
-- Lapisan kedua: pengguna hanya boleh mengubah kolom full_name dan avatar_path (bukan id/created_at).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (full_name, avatar_path) on public.profiles to authenticated;


-- =============================================================================
-- FASE B — Week 12: File Upload & Storage
-- Prinsip: file fisik disimpan di STORAGE, tabel hanya menyimpan PATH-nya.
-- Padanan Laravel: Storage::disk('public')->put() + kolom $program->image.
-- =============================================================================

create table if not exists public.products (
    id          bigint      generated always as identity primary key,
    -- Default auth.uid(): penjual otomatis = pemilik token. NULL = produk contoh resmi LetCycle.
    seller_id   uuid        default auth.uid() references public.profiles (id) on delete cascade,
    name        text        not null check (char_length(btrim(name)) between 3 and 100),
    description text        not null default '' check (char_length(description) <= 1000),
    category    text        not null check (category in ('fashion', 'rumah', 'furniture', 'hiasan', 'aksesoris')),
    price       integer     not null check (price between 0 and 100000000),
    -- Path relatif di bucket product-images, wajib di folder milik penjual: "<seller_id>/1734190000-botol.jpg".
    image_path  text        check (
                    image_path is null
                    or (seller_id is not null
                        and char_length(image_path) <= 255
                        and starts_with(image_path, seller_id::text || '/'))
                ),
    created_at  timestamptz not null default now()
);

comment on table public.products is 'Produk daur ulang yang dijual pengguna LetCycle.';

create index if not exists products_created_at_idx on public.products (created_at desc);
create index if not exists products_seller_id_idx on public.products (seller_id);
create index if not exists products_category_idx on public.products (category);

-- RLS products: padanan middleware auth:api + Policy "hanya pemilik" di Laravel.
alter table public.products enable row level security;

drop policy if exists "products: semua boleh melihat" on public.products;
create policy "products: semua boleh melihat"
    on public.products for select
    to anon, authenticated
    using (true);

drop policy if exists "products: pengguna login boleh menambah miliknya" on public.products;
create policy "products: pengguna login boleh menambah miliknya"
    on public.products for insert
    to authenticated
    with check ((select auth.uid()) = seller_id);

drop policy if exists "products: pemilik boleh mengubah" on public.products;
create policy "products: pemilik boleh mengubah"
    on public.products for update
    to authenticated
    using ((select auth.uid()) = seller_id)
    with check ((select auth.uid()) = seller_id);

drop policy if exists "products: pemilik boleh menghapus" on public.products;
create policy "products: pemilik boleh menghapus"
    on public.products for delete
    to authenticated
    using ((select auth.uid()) = seller_id);

-- Lapisan kedua: tamu (anon) hanya boleh membaca; pengguna login tidak bisa mengubah id/created_at.
revoke insert, update, delete on public.products from anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert (seller_id, name, description, category, price, image_path) on public.products to authenticated;
grant update (name, description, category, price, image_path) on public.products to authenticated;
grant delete on public.products to authenticated;

-- Bucket Storage. Validasi di sisi server (padanan 'image|mimes:jpeg,png,webp|max:2048'):
-- maksimal 2 MB dan hanya tipe gambar. public = true: siapa pun boleh MELIHAT lewat URL publik.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
    ('product-images', 'product-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
    ('avatars',        'avatars',        true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
    set public             = excluded.public,
        file_size_limit    = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

-- Policy storage.objects: pengguna login hanya boleh mengelola file di folder bernama id-nya sendiri,
-- mis. product-images/<auth.uid()>/foto.jpg. (SELECT diperlukan Supabase untuk update & hapus.)
drop policy if exists "letcycle storage: pemilik boleh melihat" on storage.objects;
create policy "letcycle storage: pemilik boleh melihat"
    on storage.objects for select
    to authenticated
    using (bucket_id in ('product-images', 'avatars')
           and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "letcycle storage: pemilik boleh mengunggah" on storage.objects;
create policy "letcycle storage: pemilik boleh mengunggah"
    on storage.objects for insert
    to authenticated
    with check (bucket_id in ('product-images', 'avatars')
                and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "letcycle storage: pemilik boleh mengganti" on storage.objects;
create policy "letcycle storage: pemilik boleh mengganti"
    on storage.objects for update
    to authenticated
    using (bucket_id in ('product-images', 'avatars')
           and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id in ('product-images', 'avatars')
                and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "letcycle storage: pemilik boleh menghapus" on storage.objects;
create policy "letcycle storage: pemilik boleh menghapus"
    on storage.objects for delete
    to authenticated
    using (bucket_id in ('product-images', 'avatars')
           and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Produk contoh resmi LetCycle (seller_id NULL, tanpa gambar -> Marketplace memakai placeholder).
-- Dari katalog lama data/products.txt. Tidak diduplikasi bila file ini dijalankan ulang.
insert into public.products (seller_id, name, description, category, price)
select null, v.name, v.description, v.category, v.price
from (values
    ('Tas Belanja Recycled Plastic', 'Tas belanja kuat dari daur ulang botol PET.', 'fashion', 45000),
    ('Pot Tanaman Recycled Plastic', 'Pot tanaman dari plastik HDPE daur ulang.', 'rumah', 25000),
    ('Lampu Hias Recycled Plastic', 'Lampu hias artistik dari potongan plastik bekas.', 'hiasan', 65000),
    ('Kotak Organizer Daur Ulang', 'Kotak penyimpanan serbaguna dari plastik PP daur ulang.', 'rumah', 35000),
    ('Tempat Pensil Eco Desk', 'Tempat alat tulis dari plastik daur ulang.', 'aksesoris', 18000),
    ('Bangku Eco Stool Recycled', 'Bangku kecil kokoh dari plastik daur ulang.', 'furniture', 120000)
) as v (name, description, category, price)
where not exists (
    select 1 from public.products as p where p.seller_id is null and p.name = v.name
);
