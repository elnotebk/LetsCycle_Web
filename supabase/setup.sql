-- =============================================================================
-- LetCycle — skema database Supabase (web + mobile memakai backend yang sama)
--
-- Jalankan seluruh isi file ini di Supabase Dashboard > SQL Editor > Run,
-- lalu jalankan supabase/seed.sql. Aman dijalankan berulang (idempoten).
--
-- Peta materi Laravel -> Supabase:
--   migration                  -> create table di file ini
--   middleware auth:api        -> JWT Supabase + Row Level Security (RLS)
--   middleware role / Gate     -> app_metadata.role + fungsi public.is_admin()
--   Policy "hanya pemilik"     -> policy RLS "... = auth.uid()"
--   Controller berlogika bisnis-> fungsi RPC (checkout, bayar, kirim, ...)
--   Storage::disk('public')    -> bucket Storage + policy storage.objects
-- =============================================================================


-- =============================================================================
-- 1. FUNGSI BANTU
-- =============================================================================

-- Role disimpan di auth.users.raw_app_meta_data.role dan muncul di JWT sebagai
-- app_metadata.role. app_metadata hanya bisa diubah server (bukan oleh pengguna).
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
    select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', 'user') = 'admin'
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;


-- =============================================================================
-- 2. PROFIL PENGGUNA (pembeli + penjual dalam satu akun)
-- =============================================================================

create table if not exists public.profiles (
    id               uuid        primary key references auth.users (id) on delete cascade,
    full_name        text        not null default 'Pengguna LetCycle',
    created_at       timestamptz not null default now()
);

alter table public.profiles add column if not exists username         text;
alter table public.profiles add column if not exists phone            text;
alter table public.profiles add column if not exists avatar_path      text;
alter table public.profiles add column if not exists status           text not null default 'active';
alter table public.profiles add column if not exists shop_name        text;
alter table public.profiles add column if not exists shop_description text not null default '';
alter table public.profiles add column if not exists shop_city        text;
alter table public.profiles add column if not exists shop_active      boolean not null default false;
alter table public.profiles add column if not exists updated_at       timestamptz not null default now();

alter table public.profiles drop constraint if exists profiles_full_name_check;
alter table public.profiles add  constraint profiles_full_name_check check (char_length(btrim(full_name)) between 1 and 100);
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add  constraint profiles_username_check check (username is null or username ~ '^[a-z0-9_]{3,30}$');
alter table public.profiles drop constraint if exists profiles_phone_check;
alter table public.profiles add  constraint profiles_phone_check check (phone is null or phone ~ '^\+?[0-9 -]{8,20}$');
alter table public.profiles drop constraint if exists profiles_avatar_path_check;
alter table public.profiles add  constraint profiles_avatar_path_check
    check (avatar_path is null or (char_length(avatar_path) <= 255 and starts_with(avatar_path, id::text || '/')));
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add  constraint profiles_status_check check (status in ('active', 'suspended'));
alter table public.profiles drop constraint if exists profiles_shop_check;
alter table public.profiles add  constraint profiles_shop_check check (
    char_length(shop_description) <= 500
    and (shop_name is null or char_length(btrim(shop_name)) between 3 and 60)
    and (shop_city is null or char_length(btrim(shop_city)) between 2 and 60)
    and (not shop_active or (shop_name is not null and shop_city is not null))
);

create unique index if not exists profiles_username_key on public.profiles (username);
create unique index if not exists profiles_shop_name_key on public.profiles (lower(shop_name)) where shop_name is not null;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
    for each row execute function public.set_updated_at();

-- Username unik dari nama (bukan dari email, agar email tidak ikut terbuka ke publik).
create or replace function public.make_username(p_name text, p_user_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
    base      text := btrim(lower(regexp_replace(coalesce(p_name, ''), '[^a-zA-Z0-9]+', '_', 'g')), '_');
    candidate text;
begin
    if char_length(base) < 3 then base := 'pengguna'; end if;
    base := left(base, 20);
    candidate := base || '_' || substr(replace(p_user_id::text, '-', ''), 1, 4);
    while exists (select 1 from public.profiles where username = candidate) loop
        candidate := base || '_' || substr(md5(random()::text), 1, 6);
    end loop;
    return candidate;
end;
$$;

-- Role bawaan "user" untuk setiap akun baru (admin ditetapkan manual lewat SQL).
create or replace function public.set_default_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if coalesce(new.raw_app_meta_data ->> 'role', '') = '' then
        new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb) || '{"role": "user"}'::jsonb;
    end if;
    return new;
end;
$$;

drop trigger if exists on_auth_user_set_role on auth.users;
create trigger on_auth_user_set_role
    before insert on auth.users
    for each row execute function public.set_default_role();

-- Profil otomatis dibuat saat pengguna mendaftar (padanan User::create() di register).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    display_name text := coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'full_name'), 100), ''), 'Pengguna LetCycle');
begin
    insert into public.profiles (id, full_name, username)
    values (new.id, display_name,
            public.make_username(coalesce(new.raw_user_meta_data ->> 'username', display_name), new.id))
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- Akun lama yang belum punya profil / username / role.
insert into public.profiles (id, full_name)
select u.id, coalesce(nullif(left(btrim(u.raw_user_meta_data ->> 'full_name'), 100), ''), 'Pengguna LetCycle')
from auth.users as u
on conflict (id) do nothing;

update public.profiles set username = public.make_username(full_name, id) where username is null;

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "user"}'::jsonb
where coalesce(raw_app_meta_data ->> 'role', '') = '';

-- Penjual aktif = akun tidak disuspend dan sudah membuka toko.
create or replace function public.is_active_seller()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.profiles
        where id = (select auth.uid()) and status = 'active' and shop_active
    )
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active')
$$;

-- Profil lengkap milik sendiri (termasuk nomor HP yang tidak dibuka ke publik).
create or replace function public.get_my_profile()
returns setof public.profiles
language sql
stable
security definer
set search_path = ''
as $$
    select * from public.profiles where id = (select auth.uid())
$$;

alter table public.profiles enable row level security;

drop policy if exists "profiles: semua boleh melihat" on public.profiles;
create policy "profiles: semua boleh melihat"
    on public.profiles for select to anon, authenticated
    using (true);

drop policy if exists "profiles: pemilik boleh mengubah" on public.profiles;
create policy "profiles: pemilik boleh mengubah"
    on public.profiles for update to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

-- Kolom publik saja (phone tidak ikut). Status hanya diubah admin lewat RPC.
revoke all on public.profiles from anon, authenticated;
grant select (id, full_name, username, avatar_path, status, shop_name, shop_description, shop_city, shop_active, created_at)
    on public.profiles to anon, authenticated;
grant update (full_name, username, phone, avatar_path, shop_name, shop_description, shop_city, shop_active)
    on public.profiles to authenticated;


-- =============================================================================
-- 3. KATALOG: KATEGORI, PRODUK, FOTO PRODUK
-- =============================================================================

create table if not exists public.product_categories (
    id         smallint    generated always as identity primary key,
    name       text        not null check (char_length(btrim(name)) between 2 and 50),
    slug       text        not null unique check (slug ~ '^[a-z0-9-]{2,50}$'),
    created_at timestamptz not null default now()
);

create table if not exists public.products (
    id              bigint      generated always as identity primary key,
    seller_id       uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
    category_id     smallint    not null references public.product_categories (id),
    name            text        not null check (char_length(btrim(name)) between 3 and 100),
    sku             text        check (sku is null or sku ~ '^[A-Za-z0-9-]{1,30}$'),
    description     text        not null check (char_length(btrim(description)) between 10 and 2000),
    price           integer     not null check (price > 0 and price <= 100000000),
    stock           integer     not null default 0 check (stock between 0 and 100000),
    weight_gram     integer     check (weight_gram is null or weight_gram between 1 and 100000),
    status          text        not null default 'active'
                                check (status in ('active', 'draft', 'out_of_stock', 'taken_down')),
    takedown_reason text,
    -- Foto utama: path relatif di bucket product-images, wajib di folder penjual.
    image_path      text        check (image_path is null
                                       or (char_length(image_path) <= 255 and starts_with(image_path, seller_id::text || '/'))),
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);

create index if not exists products_status_created_idx on public.products (status, created_at desc);
create index if not exists products_seller_idx on public.products (seller_id);
create index if not exists products_category_idx on public.products (category_id);

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products
    for each row execute function public.set_updated_at();

-- Aturan status produk:
--  - hanya admin yang boleh menurunkan (taken_down) atau memulihkan produk;
--  - stok 0 otomatis "out_of_stock", stok terisi lagi otomatis "active".
create or replace function public.products_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if not public.is_admin() then
        if tg_op = 'INSERT' and new.status = 'taken_down' then
            raise exception 'Status produk tidak valid.' using errcode = 'P0001';
        end if;
        if tg_op = 'UPDATE' and old.status = 'taken_down' and new.status <> 'taken_down' then
            raise exception 'Produk ini diturunkan admin. Hubungi admin untuk memulihkannya.' using errcode = 'P0001';
        end if;
        if tg_op = 'UPDATE' and new.status = 'taken_down' and old.status <> 'taken_down' then
            raise exception 'Hanya admin yang dapat menurunkan produk.' using errcode = 'P0001';
        end if;
        if tg_op = 'UPDATE' then
            new.takedown_reason := old.takedown_reason;
        else
            new.takedown_reason := null;
        end if;
    end if;

    if new.status = 'active' and new.stock = 0 then
        new.status := 'out_of_stock';
    elsif new.status = 'out_of_stock' and new.stock > 0 then
        new.status := 'active';
    end if;
    return new;
end;
$$;

drop trigger if exists products_guard on public.products;
create trigger products_guard before insert or update on public.products
    for each row execute function public.products_guard();

create table if not exists public.product_images (
    id         bigint      generated always as identity primary key,
    product_id bigint      not null references public.products (id) on delete cascade,
    path       text        not null check (char_length(path) <= 255),
    position   smallint    not null check (position between 0 and 4), -- maksimal 5 foto
    created_at timestamptz not null default now(),
    unique (product_id, position)
);

create index if not exists product_images_product_idx on public.product_images (product_id);

-- RLS kategori: publik membaca, admin menulis.
alter table public.product_categories enable row level security;
drop policy if exists "product_categories: semua boleh melihat" on public.product_categories;
create policy "product_categories: semua boleh melihat" on public.product_categories
    for select to anon, authenticated using (true);
drop policy if exists "product_categories: admin mengelola" on public.product_categories;
create policy "product_categories: admin mengelola" on public.product_categories
    for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.product_categories from anon, authenticated;
grant select on public.product_categories to anon, authenticated;
grant insert (name, slug), update (name, slug), delete on public.product_categories to authenticated;

-- RLS produk: publik hanya melihat yang aktif; pemilik melihat semua miliknya; admin melihat semua.
alter table public.products enable row level security;

drop policy if exists "products: semua boleh melihat" on public.products;
drop policy if exists "products: lihat aktif, milik sendiri, atau admin" on public.products;
create policy "products: lihat aktif, milik sendiri, atau admin" on public.products
    for select to anon, authenticated
    using (status = 'active' or seller_id = (select auth.uid()) or public.is_admin());

drop policy if exists "products: pengguna login boleh menambah miliknya" on public.products;
drop policy if exists "products: penjual aktif menambah miliknya" on public.products;
create policy "products: penjual aktif menambah miliknya" on public.products
    for insert to authenticated
    with check (seller_id = (select auth.uid()) and public.is_active_seller());

drop policy if exists "products: pemilik boleh mengubah" on public.products;
drop policy if exists "products: penjual aktif mengubah miliknya" on public.products;
create policy "products: penjual aktif mengubah miliknya" on public.products
    for update to authenticated
    using (seller_id = (select auth.uid()) and public.is_active_seller())
    with check (seller_id = (select auth.uid()));

drop policy if exists "products: pemilik boleh menghapus" on public.products;
create policy "products: pemilik boleh menghapus" on public.products
    for delete to authenticated
    using (seller_id = (select auth.uid()));

revoke all on public.products from anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert (seller_id, category_id, name, sku, description, price, stock, weight_gram, status, image_path)
    on public.products to authenticated;
grant update (category_id, name, sku, description, price, stock, weight_gram, status, image_path)
    on public.products to authenticated;
grant delete on public.products to authenticated;

-- RLS foto produk: terlihat bila produknya terlihat; hanya pemilik produk yang menambah/menghapus.
alter table public.product_images enable row level security;

drop policy if exists "product_images: lihat bila produk terlihat" on public.product_images;
create policy "product_images: lihat bila produk terlihat" on public.product_images
    for select to anon, authenticated
    using (exists (select 1 from public.products p where p.id = product_id));

drop policy if exists "product_images: pemilik produk mengelola" on public.product_images;
create policy "product_images: pemilik produk mengelola" on public.product_images
    for all to authenticated
    using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())))
    with check (
        starts_with(path, (select auth.uid())::text || '/')
        and exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid()))
    );

revoke all on public.product_images from anon, authenticated;
grant select on public.product_images to anon, authenticated;
grant insert (product_id, path, position), update (path, position), delete on public.product_images to authenticated;


-- =============================================================================
-- 4. ALAMAT DAN KERANJANG (milik pribadi)
-- =============================================================================

create table if not exists public.addresses (
    id           bigint      generated always as identity primary key,
    user_id      uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
    label        text        not null default 'Rumah' check (char_length(btrim(label)) between 1 and 30),
    recipient    text        not null check (char_length(btrim(recipient)) between 2 and 100),
    phone        text        not null check (phone ~ '^\+?[0-9 -]{8,20}$'),
    full_address text        not null check (char_length(btrim(full_address)) between 10 and 300),
    city         text        not null check (char_length(btrim(city)) between 2 and 60),
    is_default   boolean     not null default false,
    created_at   timestamptz not null default now()
);

create unique index if not exists addresses_one_default on public.addresses (user_id) where is_default;

alter table public.addresses enable row level security;
drop policy if exists "addresses: hanya pemilik" on public.addresses;
create policy "addresses: hanya pemilik" on public.addresses
    for all to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));
revoke all on public.addresses from anon, authenticated;
grant select, delete on public.addresses to authenticated;
grant insert (user_id, label, recipient, phone, full_address, city, is_default),
      update (label, recipient, phone, full_address, city, is_default) on public.addresses to authenticated;

create table if not exists public.cart_items (
    user_id    uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
    product_id bigint      not null references public.products (id) on delete cascade,
    qty        integer     not null default 1 check (qty between 1 and 99),
    created_at timestamptz not null default now(),
    primary key (user_id, product_id)
);

alter table public.cart_items enable row level security;
drop policy if exists "cart_items: hanya pemilik" on public.cart_items;
create policy "cart_items: hanya pemilik" on public.cart_items
    for all to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));
revoke all on public.cart_items from anon, authenticated;
grant select, delete on public.cart_items to authenticated;
grant insert (user_id, product_id, qty), update (qty) on public.cart_items to authenticated;


-- =============================================================================
-- 5. PESANAN, ITEM PESANAN, ULASAN
-- Pembayaran DISIMULASIKAN: "Bayar Sekarang" langsung mengubah unpaid -> packed.
-- Semua perubahan pesanan lewat fungsi RPC (tidak ada INSERT/UPDATE langsung),
-- sehingga alur status tidak bisa dilompati dari browser.
-- =============================================================================

create sequence if not exists public.order_code_seq;

create table if not exists public.orders (
    id               bigint      generated always as identity primary key,
    code             text        not null unique,
    buyer_id         uuid        references public.profiles (id) on delete set null,
    seller_id        uuid        references public.profiles (id) on delete set null,
    address_snapshot jsonb       not null,
    subtotal         integer     not null check (subtotal >= 0),
    shipping_fee     integer     not null check (shipping_fee >= 0),
    total            integer     not null check (total >= 0),
    status           text        not null default 'unpaid'
                                 check (status in ('unpaid', 'paid', 'packed', 'shipped', 'completed', 'cancelled', 'return_requested', 'returned')),
    courier          text        check (courier is null or char_length(courier) <= 30),
    tracking_number  text        check (tracking_number is null or tracking_number ~ '^[A-Za-z0-9-]{4,40}$'),
    return_reason    text        check (return_reason is null or char_length(return_reason) <= 500),
    pay_deadline     timestamptz not null,
    paid_at          timestamptz,
    shipped_at       timestamptz,
    completed_at     timestamptz,
    cancelled_at     timestamptz,
    created_at       timestamptz not null default now(),
    updated_at       timestamptz not null default now()
);

-- Tabel yang sudah ada dari versi sebelumnya: perbarui daftar status (ditambah 'paid').
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
    check (status in ('unpaid', 'paid', 'packed', 'shipped', 'completed', 'cancelled', 'return_requested', 'returned'));

create index if not exists orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index if not exists orders_seller_idx on public.orders (seller_id, status, created_at desc);

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at before update on public.orders
    for each row execute function public.set_updated_at();

create table if not exists public.order_items (
    id             bigint  generated always as identity primary key,
    order_id       bigint  not null references public.orders (id) on delete cascade,
    product_id     bigint  references public.products (id) on delete set null,
    name_snapshot  text    not null,
    price_snapshot integer not null check (price_snapshot > 0),
    image_snapshot text,
    qty            integer not null check (qty between 1 and 99)
);

create index if not exists order_items_order_idx on public.order_items (order_id);

create table if not exists public.reviews (
    id         bigint      generated always as identity primary key,
    order_id   bigint      not null references public.orders (id) on delete cascade,
    product_id bigint      not null references public.products (id) on delete cascade,
    buyer_id   uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
    rating     smallint    not null check (rating between 1 and 5),
    comment    text        not null default '' check (char_length(comment) <= 1000),
    created_at timestamptz not null default now(),
    unique (order_id, product_id)
);

alter table public.orders enable row level security;
drop policy if exists "orders: pembeli, penjual, atau admin" on public.orders;
create policy "orders: pembeli, penjual, atau admin" on public.orders
    for select to authenticated
    using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()) or public.is_admin());
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;

alter table public.order_items enable row level security;
drop policy if exists "order_items: bila pesanannya terlihat" on public.order_items;
create policy "order_items: bila pesanannya terlihat" on public.order_items
    for select to authenticated
    using (exists (select 1 from public.orders o where o.id = order_id));
revoke all on public.order_items from anon, authenticated;
grant select on public.order_items to authenticated;

alter table public.reviews enable row level security;
drop policy if exists "reviews: semua boleh melihat" on public.reviews;
create policy "reviews: semua boleh melihat" on public.reviews
    for select to anon, authenticated using (true);
drop policy if exists "reviews: pembeli pesanan selesai" on public.reviews;
create policy "reviews: pembeli pesanan selesai" on public.reviews
    for insert to authenticated
    with check (
        buyer_id = (select auth.uid())
        and exists (
            select 1 from public.orders o
            join public.order_items i on i.order_id = o.id
            where o.id = reviews.order_id and o.buyer_id = (select auth.uid())
              and o.status = 'completed' and i.product_id = reviews.product_id
        )
    );
revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;
grant insert (order_id, product_id, buyer_id, rating, comment) on public.reviews to authenticated;

-- Membatalkan pesanan belum bayar yang lewat batas waktu dan mengembalikan stoknya.
create or replace function public.cancel_expired_orders()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    expired record;
begin
    for expired in
        update public.orders set status = 'cancelled', cancelled_at = now()
        where status = 'unpaid' and pay_deadline < now()
        returning id
    loop
        update public.products p set stock = p.stock + i.qty
        from public.order_items i
        where i.order_id = expired.id and p.id = i.product_id;
    end loop;
end;
$$;

-- Checkout: isi keranjang dipecah menjadi satu pesanan per toko.
create or replace function public.checkout(p_address_id bigint)
returns setof public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid       uuid := auth.uid();
    addr      public.addresses;
    seller    uuid;
    new_order public.orders;
    sub       integer;
    shipping  constant integer := 9000; -- ongkir flat per toko (simulasi)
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

    for seller in
        select distinct p.seller_id from public.cart_items c join public.products p on p.id = c.product_id
        where c.user_id = uid
    loop
        select sum(p.price * c.qty) into sub
        from public.cart_items c join public.products p on p.id = c.product_id
        where c.user_id = uid and p.seller_id = seller;

        insert into public.orders (code, buyer_id, seller_id, address_snapshot, subtotal, shipping_fee, total, pay_deadline)
        values (
            'LC-' || to_char(now() at time zone 'Asia/Jakarta', 'YYMMDD') || '-' || lpad(nextval('public.order_code_seq')::text, 4, '0'),
            uid, seller,
            jsonb_build_object('label', addr.label, 'recipient', addr.recipient, 'phone', addr.phone,
                               'full_address', addr.full_address, 'city', addr.city),
            sub, shipping, sub + shipping, now() + interval '24 hours'
        )
        returning * into new_order;

        insert into public.order_items (order_id, product_id, name_snapshot, price_snapshot, image_snapshot, qty)
        select new_order.id, p.id, p.name, p.price, p.image_path, c.qty
        from public.cart_items c join public.products p on p.id = c.product_id
        where c.user_id = uid and p.seller_id = seller;

        update public.products p set stock = p.stock - c.qty
        from public.cart_items c
        where c.user_id = uid and c.product_id = p.id and p.seller_id = seller;

        return next new_order;
    end loop;

    delete from public.cart_items where user_id = uid;
end;
$$;

-- Mengambil pesanan sambil memastikan pelaku dan status awalnya benar.
create or replace function public.lock_order(p_order_id bigint, p_actor text, p_status text)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders;
begin
    if auth.uid() is null then
        raise exception 'Silakan masuk terlebih dahulu.' using errcode = '28000';
    end if;
    select * into o from public.orders where id = p_order_id for update;
    if not found
       or (p_actor = 'buyer' and o.buyer_id is distinct from auth.uid())
       or (p_actor = 'seller' and o.seller_id is distinct from auth.uid()) then
        raise exception 'Pesanan tidak ditemukan.' using errcode = 'P0001';
    end if;
    if o.status <> p_status then
        raise exception 'Status pesanan sudah berubah. Muat ulang halaman.' using errcode = 'P0001';
    end if;
    return o;
end;
$$;

create or replace function public.pay_order(p_order_id bigint)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders := public.lock_order(p_order_id, 'buyer', 'unpaid');
begin
    -- Lewat batas waktu: pesanan dibatalkan (tidak melempar galat, karena galat akan membatalkan
    -- pembatalan itu sendiri). Frontend melihat status "cancelled" pada hasilnya.
    if o.pay_deadline < now() then
        perform public.cancel_expired_orders();
        select * into o from public.orders where id = o.id;
        return o;
    end if;
    update public.orders set status = 'paid', paid_at = now() where id = o.id returning * into o;
    return o;
end;
$$;

create or replace function public.cancel_order(p_order_id bigint)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders := public.lock_order(p_order_id, 'buyer', 'unpaid');
begin
    update public.orders set status = 'cancelled', cancelled_at = now() where id = o.id returning * into o;
    update public.products p set stock = p.stock + i.qty
    from public.order_items i where i.order_id = o.id and p.id = i.product_id;
    return o;
end;
$$;

-- Penjual memproses pesanan yang sudah dibayar: paid -> packed (Dikemas).
create or replace function public.process_order(p_order_id bigint)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders := public.lock_order(p_order_id, 'seller', 'paid');
begin
    update public.orders set status = 'packed' where id = o.id returning * into o;
    return o;
end;
$$;

create or replace function public.ship_order(p_order_id bigint, p_courier text, p_tracking_number text)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders := public.lock_order(p_order_id, 'seller', 'packed');
begin
    if coalesce(btrim(p_courier), '') = '' or coalesce(btrim(p_tracking_number), '') = '' then
        raise exception 'Kurir dan nomor resi wajib diisi.' using errcode = 'P0001';
    end if;
    update public.orders
    set status = 'shipped', shipped_at = now(), courier = btrim(p_courier), tracking_number = upper(btrim(p_tracking_number))
    where id = o.id returning * into o;
    return o;
end;
$$;

create or replace function public.complete_order(p_order_id bigint)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders := public.lock_order(p_order_id, 'buyer', 'shipped');
begin
    update public.orders set status = 'completed', completed_at = now() where id = o.id returning * into o;
    return o;
end;
$$;

create or replace function public.request_return(p_order_id bigint, p_reason text)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders := public.lock_order(p_order_id, 'buyer', 'completed');
begin
    if o.completed_at < now() - interval '7 days' then
        raise exception 'Pengembalian hanya bisa diajukan 7 hari setelah pesanan selesai.' using errcode = 'P0001';
    end if;
    if char_length(btrim(coalesce(p_reason, ''))) < 10 then
        raise exception 'Jelaskan alasan pengembalian minimal 10 karakter.' using errcode = 'P0001';
    end if;
    update public.orders set status = 'return_requested', return_reason = btrim(p_reason) where id = o.id returning * into o;
    return o;
end;
$$;


-- =============================================================================
-- 6. KONTEN PUBLIK: BERITA, LOKASI TPS, KATEGORI SAMPAH
-- =============================================================================

create table if not exists public.news (
    id           bigint      generated always as identity primary key,
    title        text        not null check (char_length(btrim(title)) between 5 and 150),
    slug         text        not null unique check (slug ~ '^[a-z0-9-]{3,160}$'),
    excerpt      text        not null default '' check (char_length(excerpt) <= 300),
    content      text        not null check (char_length(btrim(content)) >= 20),
    cover_path   text        check (cover_path is null or char_length(cover_path) <= 255),
    status       text        not null default 'draft' check (status in ('draft', 'published')),
    author_id    uuid        default auth.uid() references public.profiles (id) on delete set null,
    published_at timestamptz,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now()
);

create index if not exists news_published_idx on public.news (status, published_at desc);

create or replace function public.news_set_published_at()
returns trigger
language plpgsql
as $$
begin
    if new.status = 'published' and new.published_at is null then
        new.published_at := now();
    end if;
    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists news_set_published_at on public.news;
create trigger news_set_published_at before insert or update on public.news
    for each row execute function public.news_set_published_at();

create table if not exists public.tps_locations (
    id             bigint       generated always as identity primary key,
    name           text         not null check (char_length(btrim(name)) between 3 and 120),
    type           text         not null default 'tps' check (type in ('tps', 'bank_sampah')),
    address        text         not null check (char_length(btrim(address)) between 5 and 300),
    city           text         not null default 'Malang',
    lat            numeric(9,6) not null check (lat between -90 and 90),
    lng            numeric(9,6) not null check (lng between -180 and 180),
    open_hours     text         not null default '' check (char_length(open_hours) <= 100),
    accepted_waste text[]       not null default '{}',
    is_active      boolean      not null default true,
    created_at     timestamptz  not null default now(),
    updated_at     timestamptz  not null default now()
);

alter table public.tps_locations add column if not exists phone text
    check (phone is null or phone ~ '^\+?[0-9 -]{8,20}$');

drop trigger if exists tps_locations_set_updated_at on public.tps_locations;
create trigger tps_locations_set_updated_at before update on public.tps_locations
    for each row execute function public.set_updated_at();

create table if not exists public.waste_categories (
    id           smallint    generated always as identity primary key,
    name         text        not null unique check (char_length(btrim(name)) between 2 and 60),
    price_per_kg integer     not null check (price_per_kg between 0 and 1000000),
    description  text        not null default '' check (char_length(description) <= 300),
    is_active    boolean     not null default true,
    created_at   timestamptz not null default now()
);

alter table public.news enable row level security;
drop policy if exists "news: publik melihat yang terbit" on public.news;
create policy "news: publik melihat yang terbit" on public.news
    for select to anon, authenticated using (status = 'published' or public.is_admin());
drop policy if exists "news: admin mengelola" on public.news;
create policy "news: admin mengelola" on public.news
    for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.news from anon, authenticated;
grant select on public.news to anon, authenticated;
grant insert (title, slug, excerpt, content, cover_path, status),
      update (title, slug, excerpt, content, cover_path, status), delete on public.news to authenticated;

alter table public.tps_locations enable row level security;
drop policy if exists "tps_locations: publik melihat yang aktif" on public.tps_locations;
create policy "tps_locations: publik melihat yang aktif" on public.tps_locations
    for select to anon, authenticated using (is_active or public.is_admin());
drop policy if exists "tps_locations: admin mengelola" on public.tps_locations;
create policy "tps_locations: admin mengelola" on public.tps_locations
    for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.tps_locations from anon, authenticated;
grant select on public.tps_locations to anon, authenticated;
grant insert (name, type, address, city, phone, lat, lng, open_hours, accepted_waste, is_active),
      update (name, type, address, city, phone, lat, lng, open_hours, accepted_waste, is_active), delete
    on public.tps_locations to authenticated;

alter table public.waste_categories enable row level security;
drop policy if exists "waste_categories: semua boleh melihat" on public.waste_categories;
create policy "waste_categories: semua boleh melihat" on public.waste_categories
    for select to anon, authenticated using (is_active or public.is_admin());
drop policy if exists "waste_categories: admin mengelola" on public.waste_categories;
create policy "waste_categories: admin mengelola" on public.waste_categories
    for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.waste_categories from anon, authenticated;
grant select on public.waste_categories to anon, authenticated;
grant insert (name, price_per_kg, description, is_active),
      update (name, price_per_kg, description, is_active), delete on public.waste_categories to authenticated;


-- =============================================================================
-- 7. ADMIN: LOG AKTIVITAS DAN AKSI MODERASI
-- Semua aksi admin dicek is_admin() dan dicatat ke admin_logs.
-- =============================================================================

create table if not exists public.admin_logs (
    id           bigint      generated always as identity primary key,
    admin_id     uuid        references public.profiles (id) on delete set null,
    action       text        not null,
    target_table text        not null,
    target_id    text,
    detail       jsonb       not null default '{}'::jsonb,
    created_at   timestamptz not null default now()
);

create index if not exists admin_logs_created_idx on public.admin_logs (created_at desc);

alter table public.admin_logs enable row level security;
drop policy if exists "admin_logs: hanya admin membaca" on public.admin_logs;
create policy "admin_logs: hanya admin membaca" on public.admin_logs
    for select to authenticated using (public.is_admin());
revoke all on public.admin_logs from anon, authenticated;
grant select on public.admin_logs to authenticated;

create or replace function public.write_admin_log(p_action text, p_table text, p_target text, p_detail jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
    insert into public.admin_logs (admin_id, action, target_table, target_id, detail)
    values (auth.uid(), p_action, p_table, p_target, coalesce(p_detail, '{}'::jsonb))
$$;
revoke execute on function public.write_admin_log(text, text, text, jsonb) from public, anon, authenticated;

-- Perubahan konten oleh admin otomatis tercatat.
create or replace function public.log_admin_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    target jsonb := to_jsonb(coalesce(new, old));
begin
    if public.is_admin() then
        perform public.write_admin_log(
            lower(tg_op), tg_table_name, target ->> 'id',
            jsonb_build_object('label', coalesce(target ->> 'title', target ->> 'name'))
        );
    end if;
    return coalesce(new, old);
end;
$$;

drop trigger if exists news_log on public.news;
create trigger news_log after insert or update or delete on public.news
    for each row execute function public.log_admin_change();
drop trigger if exists tps_locations_log on public.tps_locations;
create trigger tps_locations_log after insert or update or delete on public.tps_locations
    for each row execute function public.log_admin_change();
drop trigger if exists waste_categories_log on public.waste_categories;
create trigger waste_categories_log after insert or update or delete on public.waste_categories
    for each row execute function public.log_admin_change();
drop trigger if exists product_categories_log on public.product_categories;
create trigger product_categories_log after insert or update or delete on public.product_categories
    for each row execute function public.log_admin_change();

create or replace function public.require_admin()
returns void
language plpgsql
stable
as $$
begin
    if not public.is_admin() then
        raise exception 'Hanya admin yang boleh melakukan aksi ini.' using errcode = '42501';
    end if;
end;
$$;

-- Daftar pengguna untuk admin (email diambil dari auth.users, tidak dibuka ke publik).
create or replace function public.admin_list_users(p_search text default '')
returns table (
    id uuid, email text, full_name text, username text, role text, status text,
    shop_name text, shop_active boolean, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    perform public.require_admin();
    return query
        select p.id, u.email::text, p.full_name, p.username,
               coalesce(u.raw_app_meta_data ->> 'role', 'user'), p.status,
               p.shop_name, p.shop_active, p.created_at
        from public.profiles p
        join auth.users u on u.id = p.id
        where coalesce(p_search, '') = ''
           or p.full_name ilike '%' || p_search || '%'
           or p.username ilike '%' || p_search || '%'
           or u.email ilike '%' || p_search || '%'
        order by p.created_at desc;
end;
$$;

create or replace function public.admin_set_user_status(p_user_id uuid, p_status text, p_reason text default '')
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
    p public.profiles;
begin
    perform public.require_admin();
    if p_status not in ('active', 'suspended') then
        raise exception 'Status pengguna tidak valid.' using errcode = 'P0001';
    end if;
    if p_user_id = auth.uid() then
        raise exception 'Admin tidak dapat menangguhkan akunnya sendiri.' using errcode = 'P0001';
    end if;
    update public.profiles set status = p_status where id = p_user_id returning * into p;
    if not found then
        raise exception 'Pengguna tidak ditemukan.' using errcode = 'P0001';
    end if;
    perform public.write_admin_log(case when p_status = 'suspended' then 'suspend_user' else 'activate_user' end,
                                   'profiles', p_user_id::text, jsonb_build_object('reason', p_reason));
    return p;
end;
$$;

create or replace function public.admin_set_product_status(p_product_id bigint, p_status text, p_reason text default '')
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
    p public.products;
begin
    perform public.require_admin();
    if p_status not in ('taken_down', 'active') then
        raise exception 'Status produk tidak valid.' using errcode = 'P0001';
    end if;
    if p_status = 'taken_down' and char_length(btrim(coalesce(p_reason, ''))) < 5 then
        raise exception 'Alasan penurunan produk wajib diisi.' using errcode = 'P0001';
    end if;
    update public.products
    set status = p_status, takedown_reason = case when p_status = 'taken_down' then btrim(p_reason) end
    where id = p_product_id returning * into p;
    if not found then
        raise exception 'Produk tidak ditemukan.' using errcode = 'P0001';
    end if;
    perform public.write_admin_log(case when p_status = 'taken_down' then 'takedown_product' else 'restore_product' end,
                                   'products', p_product_id::text, jsonb_build_object('reason', p_reason, 'name', p.name));
    return p;
end;
$$;

create or replace function public.admin_resolve_return(p_order_id bigint, p_approve boolean, p_note text default '')
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders;
begin
    perform public.require_admin();
    update public.orders
    set status = case when p_approve then 'returned' else 'completed' end
    where id = p_order_id and status = 'return_requested'
    returning * into o;
    if not found then
        raise exception 'Pengajuan pengembalian tidak ditemukan.' using errcode = 'P0001';
    end if;
    perform public.write_admin_log(case when p_approve then 'approve_return' else 'reject_return' end,
                                   'orders', p_order_id::text, jsonb_build_object('note', p_note, 'code', o.code));
    return o;
end;
$$;

-- =============================================================================
-- 7b. WISHLIST, NOTIFIKASI, SALDO PENJUAL
-- =============================================================================

create table if not exists public.wishlists (
    user_id    uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
    product_id bigint      not null references public.products (id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (user_id, product_id)
);

alter table public.wishlists enable row level security;
drop policy if exists "wishlists: hanya pemilik" on public.wishlists;
create policy "wishlists: hanya pemilik" on public.wishlists
    for all to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));
revoke all on public.wishlists from anon, authenticated;
grant select, delete on public.wishlists to authenticated;
grant insert (user_id, product_id) on public.wishlists to authenticated;

create table if not exists public.notifications (
    id         bigint      generated always as identity primary key,
    user_id    uuid        not null references public.profiles (id) on delete cascade,
    title      text        not null,
    body       text        not null default '',
    link       text        check (link is null or link ~ '^/[A-Za-z0-9/_.?=&-]*$'), -- hanya tautan internal
    read_at    timestamptz,
    created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists "notifications: hanya pemilik" on public.notifications;
create policy "notifications: hanya pemilik" on public.notifications
    for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "notifications: pemilik menandai dibaca" on public.notifications;
create policy "notifications: pemilik menandai dibaca" on public.notifications
    for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function public.notify(p_user uuid, p_title text, p_body text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
    insert into public.notifications (user_id, title, body, link)
    select p_user, p_title, p_body, p_link where p_user is not null
$$;
revoke execute on function public.notify(uuid, text, text, text) from public, anon, authenticated;

-- Notifikasi otomatis untuk pembeli & penjual setiap status pesanan berubah.
create or replace function public.notify_order_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    buyer_link  constant text := '/Account/pesanan.html';
    seller_link constant text := '/Seller/pesanan-masuk.html';
begin
    if tg_op = 'INSERT' then
        perform public.notify(new.buyer_id, 'Selesaikan pembayaran',
            'Pesanan ' || new.code || ' menunggu pembayaran sebelum batas waktu.', buyer_link);
        return new;
    end if;
    if new.status = old.status then
        return new;
    end if;
    case new.status
        when 'paid' then
            perform public.notify(new.seller_id, 'Pesanan baru perlu diproses',
                'Pesanan ' || new.code || ' sudah dibayar. Segera proses maksimal 2 hari kerja.', seller_link);
        when 'packed' then
            perform public.notify(new.buyer_id, 'Pesanan sedang dikemas',
                'Penjual sedang mengemas pesanan ' || new.code || '.', buyer_link);
        when 'shipped' then
            perform public.notify(new.buyer_id, 'Pesanan dikirim',
                'Pesanan ' || new.code || ' dikirim lewat ' || coalesce(new.courier, '-') || ', resi ' || coalesce(new.tracking_number, '-') || '.', buyer_link);
        when 'completed' then
            perform public.notify(new.seller_id, 'Pesanan selesai',
                'Pesanan ' || new.code || ' diterima pembeli. Dana masuk ke saldo toko.', seller_link);
        when 'cancelled' then
            perform public.notify(new.buyer_id, 'Pesanan dibatalkan', 'Pesanan ' || new.code || ' dibatalkan.', buyer_link);
            perform public.notify(new.seller_id, 'Pesanan dibatalkan', 'Pesanan ' || new.code || ' dibatalkan.', seller_link);
        when 'return_requested' then
            perform public.notify(new.seller_id, 'Pengajuan pengembalian',
                'Pembeli mengajukan pengembalian untuk pesanan ' || new.code || '. Admin akan meninjaunya.', seller_link);
        when 'returned' then
            perform public.notify(new.buyer_id, 'Pengembalian disetujui',
                'Pengembalian pesanan ' || new.code || ' disetujui admin.', buyer_link);
        else
            null;
    end case;
    return new;
end;
$$;

drop trigger if exists orders_notify on public.orders;
create trigger orders_notify after insert or update of status on public.orders
    for each row execute function public.notify_order_change();

-- Penarikan saldo penjual (DISIMULASIKAN: langsung berstatus "processed").
create table if not exists public.withdrawals (
    id             bigint      generated always as identity primary key,
    seller_id      uuid        not null references public.profiles (id) on delete cascade,
    amount         integer     not null check (amount >= 10000),
    bank_name      text        not null check (char_length(btrim(bank_name)) between 2 and 40),
    account_masked text        not null,
    status         text        not null default 'processed' check (status in ('processed')),
    created_at     timestamptz not null default now()
);

alter table public.withdrawals enable row level security;
drop policy if exists "withdrawals: penjual pemilik atau admin" on public.withdrawals;
create policy "withdrawals: penjual pemilik atau admin" on public.withdrawals
    for select to authenticated using (seller_id = (select auth.uid()) or public.is_admin());
revoke all on public.withdrawals from anon, authenticated;
grant select on public.withdrawals to authenticated;

-- Saldo = total subtotal pesanan selesai - total penarikan. Dana pesanan yang belum selesai "tertahan".
create or replace function public.seller_balance()
returns table (available integer, on_hold integer, withdrawn integer)
language sql
stable
security definer
set search_path = ''
as $$
    with earned as (
        select coalesce(sum(subtotal) filter (where status = 'completed'), 0)::integer as done,
               coalesce(sum(subtotal) filter (where status in ('paid', 'packed', 'shipped', 'return_requested')), 0)::integer as hold
        from public.orders where seller_id = auth.uid()
    ), paid_out as (
        select coalesce(sum(amount), 0)::integer as total from public.withdrawals where seller_id = auth.uid()
    )
    select earned.done - paid_out.total, earned.hold, paid_out.total from earned, paid_out
$$;

create or replace function public.request_withdrawal(p_amount integer, p_bank text, p_account text)
returns public.withdrawals
language plpgsql
security definer
set search_path = ''
as $$
declare
    digits text := regexp_replace(coalesce(p_account, ''), '[^0-9]', '', 'g');
    saldo  integer;
    w      public.withdrawals;
begin
    if not public.is_active_seller() then
        raise exception 'Hanya penjual dengan toko aktif yang dapat menarik saldo.' using errcode = 'P0001';
    end if;
    if p_amount is null or p_amount < 10000 then
        raise exception 'Penarikan minimal Rp10.000.' using errcode = 'P0001';
    end if;
    if char_length(digits) not between 6 and 20 then
        raise exception 'Nomor rekening harus 6–20 digit.' using errcode = 'P0001';
    end if;
    perform pg_advisory_xact_lock(hashtext(auth.uid()::text)); -- cegah dua penarikan bersamaan
    select available into saldo from public.seller_balance();
    if p_amount > saldo then
        raise exception 'Saldo tidak mencukupi.' using errcode = 'P0001';
    end if;
    insert into public.withdrawals (seller_id, amount, bank_name, account_masked)
    values (auth.uid(), p_amount, btrim(p_bank), '****' || right(digits, 4))
    returning * into w;
    perform public.notify(auth.uid(), 'Penarikan diproses',
        'Penarikan Rp' || to_char(p_amount, 'FM999G999G999') || ' ke ' || btrim(p_bank) || ' sedang diproses (simulasi).', '/Seller/saldo.html');
    return w;
end;
$$;

-- Notifikasi untuk pengguna yang terkena aksi admin.
create or replace function public.notify_admin_action()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.action = 'suspend_user' then
        perform public.notify(new.target_id::uuid, 'Akun ditangguhkan', 'Akun Anda ditangguhkan admin. Alasan: ' || coalesce(new.detail ->> 'reason', '-'), null);
    elsif new.action = 'activate_user' then
        perform public.notify(new.target_id::uuid, 'Akun diaktifkan kembali', 'Akun Anda sudah aktif kembali.', null);
    elsif new.action in ('takedown_product', 'restore_product') then
        perform public.notify(
            (select seller_id from public.products where id = new.target_id::bigint),
            case when new.action = 'takedown_product' then 'Produk diturunkan admin' else 'Produk dipulihkan admin' end,
            coalesce(new.detail ->> 'name', 'Produk') || case when new.action = 'takedown_product'
                then '. Alasan: ' || coalesce(new.detail ->> 'reason', '-') else ' kembali tampil.' end,
            '/Seller/produk.html');
    end if;
    return new;
end;
$$;

drop trigger if exists admin_logs_notify on public.admin_logs;
create trigger admin_logs_notify after insert on public.admin_logs
    for each row execute function public.notify_admin_action();

revoke execute on function public.seller_balance(), public.request_withdrawal(integer, text, text),
    public.process_order(bigint) from public, anon;
grant execute on function public.seller_balance(), public.request_withdrawal(integer, text, text),
    public.process_order(bigint) to authenticated;

-- Fungsi RPC hanya untuk pengguna yang login; fungsi bantu internal tidak dibuka sama sekali.
revoke execute on function public.checkout(bigint), public.pay_order(bigint), public.cancel_order(bigint),
    public.ship_order(bigint, text, text), public.complete_order(bigint), public.request_return(bigint, text),
    public.admin_list_users(text), public.admin_set_user_status(uuid, text, text),
    public.admin_set_product_status(bigint, text, text), public.admin_resolve_return(bigint, boolean, text),
    public.get_my_profile()
    from public, anon;
grant execute on function public.checkout(bigint), public.pay_order(bigint), public.cancel_order(bigint),
    public.ship_order(bigint, text, text), public.complete_order(bigint), public.request_return(bigint, text),
    public.admin_list_users(text), public.admin_set_user_status(uuid, text, text),
    public.admin_set_product_status(bigint, text, text), public.admin_resolve_return(bigint, boolean, text),
    public.get_my_profile()
    to authenticated;
revoke execute on function public.lock_order(bigint, text, text), public.cancel_expired_orders(),
    public.make_username(text, uuid)
    from public, anon, authenticated;


-- =============================================================================
-- 8. STORAGE: BUCKET DAN POLICY
-- Validasi di server (padanan 'image|mimes:jpeg,png,webp|max:2048'): maksimal 2 MB, hanya gambar.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
    ('product-images', 'product-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
    ('avatars',        'avatars',        true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
    ('news-images',    'news-images',    true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
    set public             = excluded.public,
        file_size_limit    = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

-- product-images & avatars: pengguna hanya mengelola folder bernama id-nya sendiri ({auth.uid()}/...).
drop policy if exists "letcycle storage: pemilik boleh melihat" on storage.objects;
create policy "letcycle storage: pemilik boleh melihat" on storage.objects
    for select to authenticated
    using (bucket_id in ('product-images', 'avatars')
           and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "letcycle storage: pemilik boleh mengunggah" on storage.objects;
create policy "letcycle storage: pemilik boleh mengunggah" on storage.objects
    for insert to authenticated
    with check (bucket_id in ('product-images', 'avatars')
                and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "letcycle storage: pemilik boleh mengganti" on storage.objects;
create policy "letcycle storage: pemilik boleh mengganti" on storage.objects
    for update to authenticated
    using (bucket_id in ('product-images', 'avatars')
           and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id in ('product-images', 'avatars')
                and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "letcycle storage: pemilik boleh menghapus" on storage.objects;
create policy "letcycle storage: pemilik boleh menghapus" on storage.objects
    for delete to authenticated
    using (bucket_id in ('product-images', 'avatars')
           and (storage.foldername(name))[1] = (select auth.uid())::text);

-- news-images: hanya admin yang menulis (semua orang tetap bisa melihat lewat URL publik).
drop policy if exists "letcycle storage: admin mengelola gambar berita" on storage.objects;
create policy "letcycle storage: admin mengelola gambar berita" on storage.objects
    for all to authenticated
    using (bucket_id = 'news-images' and public.is_admin())
    with check (bucket_id = 'news-images' and public.is_admin());

-- Menjadikan akun sebagai admin (jalankan manual, lalu akun tersebut login ulang):
-- update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = 'admin@letcycle.test';
