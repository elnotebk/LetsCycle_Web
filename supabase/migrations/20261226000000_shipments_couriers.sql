-- =====================================================================================================
-- LetCycle — Fase 4: pengiriman oleh kurir internal LetCycle, nomor pelacakan, dan update langsung.
-- Jalankan SETELAH 20261225000000_payments_qris.sql. Aman dijalankan ulang. Tidak menghapus tabel/kolom/data.
--
-- Alur: dibayar -> penjual kemas (packed) -> mark_ready_for_pickup (shipment 'ready', nomor LCX-…,
--       semua kurir aktif diberi tahu) -> courier_claim (hanya satu kurir yang berhasil) -> picked_up
--       (pesanan 'shipped', supaya web tetap menampilkannya) -> in_transit (kota transit) -> out_for_delivery
--       -> delivered -> pembeli menekan "Pesanan diterima" (complete_order, fungsi web yang sudah ada).
--
-- Kompatibilitas web:
--   * orders.courier & orders.tracking_number tetap diisi; status pesanan memakai nilai yang sama.
--   * ship_order (resi manual dari web) tetap berjalan dengan tanda tangan yang sama dan ikut membuat
--     baris shipments berjenis 'external'.
--   * notify_order_change: judul, isi, dan link web TIDAK berubah; hanya ditambah kolom data (tujuan layar
--     mobile). Pesan 'shipped' untuk kurir LetCycle memakai kalimat yang menyebut nomor pelacakan.
-- =====================================================================================================

-- -----------------------------------------------------------------------------------------------------
-- 0. Pengaturan perkiraan tiba (hari sejak siap dijemput, per zona ongkir). Ditampilkan sebagai PERKIRAAN.
-- -----------------------------------------------------------------------------------------------------
alter table public.app_settings add column if not exists eta_days_same_city     smallint not null default 1 check (eta_days_same_city between 0 and 30);
alter table public.app_settings add column if not exists eta_days_same_province smallint not null default 2 check (eta_days_same_province between 0 and 30);
alter table public.app_settings add column if not exists eta_days_other_province smallint not null default 3 check (eta_days_other_province between 0 and 30);

-- Notifikasi dengan tujuan layar mobile (data.url). Hanya dipanggil fungsi lain.
create or replace function public.notify_to(p_user uuid, p_title text, p_body text, p_link text, p_url text)
returns void
language sql
security definer
set search_path = ''
as $$
    insert into public.notifications (user_id, title, body, link, data)
    select p_user, p_title, p_body, p_link,
           case when p_url is null then '{}'::jsonb else jsonb_build_object('url', p_url, 'category', 'orders') end
    where p_user is not null
$$;
revoke execute on function public.notify_to(uuid, text, text, text, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 1. Kurir (dikelola admin). Pengguna hanya bisa melihat barisnya sendiri.
-- -----------------------------------------------------------------------------------------------------
create table if not exists public.couriers (
    user_id    uuid        primary key references public.profiles (id) on delete cascade,
    is_active  boolean     not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
alter table public.couriers enable row level security;
drop policy if exists "couriers: diri sendiri atau admin" on public.couriers;
create policy "couriers: diri sendiri atau admin" on public.couriers
    for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
revoke all on public.couriers from anon, authenticated;
grant select on public.couriers to authenticated;
drop trigger if exists couriers_set_updated_at on public.couriers;
create trigger couriers_set_updated_at before update on public.couriers
    for each row execute function public.set_updated_at();

create or replace function public.is_active_courier()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.couriers c join public.profiles p on p.id = c.user_id
        where c.user_id = auth.uid() and c.is_active and p.status = 'active'
    )
$$;
revoke execute on function public.is_active_courier() from public, anon;
grant execute on function public.is_active_courier() to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 2. Pengiriman: satu per pesanan. Tidak menyimpan data pribadi (nama/HP/alamat ada di orders, hanya
--    dibuka lewat courier_task untuk kurir yang sudah mengambil tugas).
-- -----------------------------------------------------------------------------------------------------
create table if not exists public.shipments (
    id                    bigint        generated always as identity primary key,
    order_id              bigint        not null unique references public.orders (id) on delete cascade,
    order_code            text          not null,
    kind                  text          not null default 'internal' check (kind in ('internal', 'external')),
    tracking_number       text          not null unique check (tracking_number ~ '^LCX-[0-9]{6}-[A-Z0-9]{6}$'),
    status                text          not null default 'ready'
                                        check (status in ('ready', 'assigned', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'failed')),
    courier_id            uuid          references public.profiles (id) on delete set null,
    courier_name          text,
    external_courier      text,
    external_tracking     text,
    origin_city_code      text          references public.cities (code),
    destination_city_code text          references public.cities (code),
    current_city_code     text          references public.cities (code),
    distance_km           numeric(8,1)  check (distance_km is null or distance_km >= 0),
    item_count            integer       not null default 0,
    billable_weight_kg    integer,
    estimated_arrival     date,
    ready_at              timestamptz   not null default now(),
    assigned_at           timestamptz,
    picked_up_at          timestamptz,
    delivered_at          timestamptz,
    created_at            timestamptz   not null default now(),
    updated_at            timestamptz   not null default now()
);
create index if not exists shipments_available_idx on public.shipments (status, ready_at) where courier_id is null;
create index if not exists shipments_courier_idx on public.shipments (courier_id, updated_at desc);
drop trigger if exists shipments_set_updated_at on public.shipments;
create trigger shipments_set_updated_at before update on public.shipments
    for each row execute function public.set_updated_at();

-- Pihak pesanan (pembeli/penjual). security definer: dipakai di policy tanpa bergantung RLS orders.
create or replace function public.is_order_party(p_order_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (select 1 from public.orders o where o.id = p_order_id
                   and (o.buyer_id = auth.uid() or o.seller_id = auth.uid()))
$$;
revoke execute on function public.is_order_party(bigint) from public, anon;
grant execute on function public.is_order_party(bigint) to authenticated;

alter table public.shipments enable row level security;
drop policy if exists "shipments: pihak pesanan, kurir, admin" on public.shipments;
create policy "shipments: pihak pesanan, kurir, admin" on public.shipments
    for select to authenticated using (
        public.is_admin()
        or courier_id = (select auth.uid())
        or public.is_order_party(order_id)
        -- Tugas tersedia: hanya untuk kurir aktif, bukan pesanan toko/belanjaannya sendiri.
        or (kind = 'internal' and status = 'ready' and courier_id is null
            and public.is_active_courier() and not public.is_order_party(order_id))
    );
revoke all on public.shipments from anon, authenticated;
grant select on public.shipments to authenticated;

create or replace function public.can_view_shipment(p_shipment_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (select 1 from public.shipments s where s.id = p_shipment_id
                   and (s.courier_id = auth.uid() or public.is_order_party(s.order_id) or public.is_admin()))
$$;
revoke execute on function public.can_view_shipment(bigint) from public, anon;
grant execute on function public.can_view_shipment(bigint) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 3. Riwayat perjalanan: hanya bisa ditambah (tidak bisa diubah, termasuk oleh fungsi).
-- -----------------------------------------------------------------------------------------------------
create table if not exists public.shipment_events (
    id          bigint      generated always as identity primary key,
    shipment_id bigint      not null references public.shipments (id) on delete cascade,
    status      text        not null,
    title       text        not null check (char_length(title) between 1 and 120),
    description text        not null default '' check (char_length(description) <= 500),
    city_code   text        references public.cities (code),
    is_major    boolean     not null default false,
    actor_id    uuid        references public.profiles (id) on delete set null,
    actor_role  text        not null check (actor_role in ('seller', 'courier', 'buyer', 'admin', 'system')),
    created_at  timestamptz not null default now()
);
create index if not exists shipment_events_shipment_idx on public.shipment_events (shipment_id, created_at desc, id desc);

create or replace function public.shipment_events_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    raise exception 'Riwayat pengiriman tidak bisa diubah.' using errcode = '42501';
end;
$$;
drop trigger if exists shipment_events_no_update on public.shipment_events;
create trigger shipment_events_no_update before update on public.shipment_events
    for each row execute function public.shipment_events_immutable();

alter table public.shipment_events enable row level security;
drop policy if exists "shipment_events: yang boleh melihat pengiriman" on public.shipment_events;
create policy "shipment_events: yang boleh melihat pengiriman" on public.shipment_events
    for select to authenticated using (public.can_view_shipment(shipment_id));
revoke all on public.shipment_events from anon, authenticated;
grant select on public.shipment_events to authenticated;

-- Realtime (mengikuti RLS) untuk layar lacak paket, mode kurir, dan layar bayar.
do $$
declare
    t text;
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
        foreach t in array array['shipments', 'shipment_events', 'payments'] loop
            if not exists (select 1 from pg_publication_tables
                           where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
                execute format('alter publication supabase_realtime add table public.%I', t);
            end if;
        end loop;
    end if;
end;
$$;

-- -----------------------------------------------------------------------------------------------------
-- 4. Pembantu internal
-- -----------------------------------------------------------------------------------------------------
create or replace function public.shipment_add_event(p_shipment_id bigint, p_status text, p_title text,
                                                     p_description text, p_city text, p_major boolean, p_role text)
returns void
language sql
security definer
set search_path = ''
as $$
    insert into public.shipment_events (shipment_id, status, title, description, city_code, is_major, actor_id, actor_role)
    values (p_shipment_id, p_status, p_title, coalesce(p_description, ''), p_city, p_major, auth.uid(), p_role)
$$;

-- Nomor pelacakan LCX-YYMMDD-XXXXXX (tanpa huruf/angka yang mirip: 0/O, 1/I).
create or replace function public.new_tracking_number()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
    alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    candidate text;
    i int;
begin
    loop
        candidate := 'LCX-' || to_char(now() at time zone 'Asia/Jakarta', 'YYMMDD') || '-';
        for i in 1..6 loop
            candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
        end loop;
        exit when not exists (select 1 from public.shipments where tracking_number = candidate);
    end loop;
    return candidate;
end;
$$;

-- Buat baris pengiriman untuk pesanan (dipanggil mark_ready_for_pickup & ship_order).
create or replace function public.shipment_create(p_order public.orders, p_kind text)
returns public.shipments
language plpgsql
security definer
set search_path = ''
as $$
declare
    s public.shipments;
    settings public.app_settings;
    origin_lat double precision;
    origin_lng double precision;
    dest_lat double precision;
    dest_lng double precision;
    eta_days int;
begin
    select * into settings from public.app_settings where id = 1;
    -- Titik asal: pin toko, bila tidak ada pusat kota asal. Titik tujuan: pin alamat, bila tidak ada pusat kota.
    select coalesce(l.lat, c.lat), coalesce(l.lng, c.lng) into origin_lat, origin_lng
    from public.cities c left join public.shop_locations l on l.user_id = p_order.seller_id
    where c.code = p_order.origin_city_code;
    select coalesce((p_order.address_snapshot ->> 'lat')::double precision, c.lat),
           coalesce((p_order.address_snapshot ->> 'lng')::double precision, c.lng)
    into dest_lat, dest_lng
    from public.cities c where c.code = p_order.destination_city_code;
    eta_days := case p_order.shipping_zone
        when 'same_city' then settings.eta_days_same_city
        when 'same_province' then settings.eta_days_same_province
        when 'other_province' then settings.eta_days_other_province
    end;

    insert into public.shipments (order_id, order_code, kind, tracking_number, status, origin_city_code,
                                  destination_city_code, current_city_code, distance_km, item_count,
                                  billable_weight_kg, estimated_arrival)
    values (p_order.id, p_order.code, p_kind, public.new_tracking_number(),
            case when p_kind = 'internal' then 'ready' else 'in_transit' end,
            p_order.origin_city_code, p_order.destination_city_code, p_order.origin_city_code,
            case when origin_lat is not null and dest_lat is not null
                 then round(public.haversine_km(origin_lat, origin_lng, dest_lat, dest_lng)::numeric, 1) end,
            (select coalesce(sum(i.qty), 0) from public.order_items i where i.order_id = p_order.id),
            p_order.billable_weight_kg,
            case when eta_days is not null then ((now() at time zone 'Asia/Jakarta')::date + eta_days) end)
    returning * into s;
    return s;
end;
$$;

revoke execute on function public.shipment_add_event(bigint, text, text, text, text, boolean, text),
    public.new_tracking_number(), public.shipment_create(public.orders, text)
    from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 5. Penjual: "Siap dijemput" (packed -> shipment ready). Semua kurir aktif diberi tahu.
-- -----------------------------------------------------------------------------------------------------
create or replace function public.mark_ready_for_pickup(p_order_id bigint)
returns public.shipments
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders := public.lock_order(p_order_id, 'seller', 'packed');
    s public.shipments;
    courier_user uuid;
begin
    if exists (select 1 from public.shipments where order_id = o.id) then
        raise exception 'Pesanan ini sudah menunggu dijemput kurir.' using errcode = 'P0001';
    end if;
    s := public.shipment_create(o, 'internal');
    update public.orders set courier = 'Kurir LetCycle', tracking_number = s.tracking_number where id = o.id;
    perform public.shipment_add_event(s.id, 'ready', 'Paket siap dijemput',
        'Penjual sudah mengemas paket dan menunggu kurir LetCycle.', s.origin_city_code, true, 'seller');

    for courier_user in
        select c.user_id from public.couriers c join public.profiles p on p.id = c.user_id
        where c.is_active and p.status = 'active' and c.user_id is distinct from o.seller_id and c.user_id is distinct from o.buyer_id
    loop
        perform public.notify_to(courier_user, 'Tugas jemput baru',
            'Paket ' || s.tracking_number || ' siap dijemput'
                || coalesce(' di ' || (select name from public.cities where code = s.origin_city_code), '') || '.',
            null, '/courier');
    end loop;
    return s;
end;
$$;
revoke execute on function public.mark_ready_for_pickup(bigint) from public, anon;
grant execute on function public.mark_ready_for_pickup(bigint) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 6. Kurir
-- -----------------------------------------------------------------------------------------------------
create or replace function public.require_active_courier()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception 'Silakan masuk terlebih dahulu.' using errcode = '28000';
    end if;
    if not public.is_active_courier() then
        raise exception 'Akun kamu bukan kurir aktif LetCycle.' using errcode = '42501';
    end if;
end;
$$;
revoke execute on function public.require_active_courier() from public, anon, authenticated;

-- Ambil tugas. UPDATE bersyarat = atomik: bila dua kurir bersamaan, hanya satu baris yang berubah.
create or replace function public.courier_claim(p_shipment_id bigint)
returns public.shipments
language plpgsql
security definer
set search_path = ''
as $$
declare
    s public.shipments;
    me text;
    o public.orders;
begin
    perform public.require_active_courier();
    select * into s from public.shipments where id = p_shipment_id;
    if not found or s.kind <> 'internal' then
        raise exception 'Tugas tidak ditemukan.' using errcode = 'P0001';
    end if;
    select * into o from public.orders where id = s.order_id;
    if o.seller_id = auth.uid() or o.buyer_id = auth.uid() then
        raise exception 'Kamu tidak bisa mengambil pesanan dari tokomu sendiri atau yang kamu beli.' using errcode = '42501';
    end if;
    select full_name into me from public.profiles where id = auth.uid();
    update public.shipments
    set courier_id = auth.uid(), courier_name = me, status = 'assigned', assigned_at = now()
    where id = p_shipment_id and status = 'ready' and courier_id is null
    returning * into s;
    if not found then
        raise exception 'Tugas ini sudah diambil kurir lain.' using errcode = 'P0001';
    end if;
    perform public.shipment_add_event(s.id, 'assigned', 'Kurir ditugaskan',
        'Kurir ' || me || ' akan menjemput paket.', s.origin_city_code, false, 'courier');
    perform public.notify_to(o.seller_id, 'Kurir menuju tokomu',
        'Kurir ' || me || ' akan menjemput pesanan ' || o.code || '.', '/Seller/pesanan-masuk.html', '/orders/' || o.id);
    return s;
end;
$$;

-- Langkah berikutnya. Urutan status dijaga di sini.
--   assigned -> picked_up -> in_transit (boleh berulang, wajib kota) -> out_for_delivery -> delivered
--   out_for_delivery -> failed (wajib alasan) -> out_for_delivery (antar ulang)
create or replace function public.courier_update(p_shipment_id bigint, p_status text,
                                                 p_city_code text default null, p_note text default null)
returns public.shipments
language plpgsql
security definer
set search_path = ''
as $$
declare
    s public.shipments;
    o public.orders;
    city_name text;
    note text := nullif(btrim(coalesce(p_note, '')), '');
    allowed text[];
begin
    perform public.require_active_courier();
    select * into s from public.shipments where id = p_shipment_id for update;
    if not found or s.courier_id is distinct from auth.uid() then
        raise exception 'Tugas tidak ditemukan.' using errcode = 'P0001';
    end if;
    allowed := case p_status
        when 'picked_up'        then array['assigned']
        when 'in_transit'       then array['picked_up', 'in_transit']
        when 'out_for_delivery' then array['picked_up', 'in_transit', 'failed']
        when 'delivered'        then array['out_for_delivery']
        when 'failed'           then array['out_for_delivery']
        else array[]::text[]
    end;
    if not (s.status = any (allowed)) then
        raise exception 'Langkah ini tidak bisa dilakukan sekarang. Muat ulang tugas.' using errcode = 'P0001';
    end if;
    if note is not null and char_length(note) > 300 then
        raise exception 'Keterangan maksimal 300 karakter.' using errcode = 'P0001';
    end if;
    if p_status = 'in_transit' then
        select name into city_name from public.cities where code = p_city_code;
        if city_name is null then
            raise exception 'Pilih kota transit.' using errcode = 'P0001';
        end if;
    end if;
    if p_status = 'failed' and note is null then
        raise exception 'Tulis alasan pengantaran gagal.' using errcode = 'P0001';
    end if;

    select * into o from public.orders where id = s.order_id for update;

    update public.shipments set
        status = p_status,
        current_city_code = case
            when p_status = 'in_transit' then p_city_code
            when p_status in ('out_for_delivery', 'delivered') then coalesce(destination_city_code, current_city_code)
            else current_city_code end,
        picked_up_at = case when p_status = 'picked_up' then now() else picked_up_at end,
        delivered_at = case when p_status = 'delivered' then now() else delivered_at end
    where id = s.id returning * into s;

    case p_status
        when 'picked_up' then
            perform public.shipment_add_event(s.id, p_status, 'Paket dijemput kurir',
                coalesce(note, 'Paket sudah diterima kurir ' || coalesce(s.courier_name, 'LetCycle') || '.'), s.origin_city_code, true, 'courier');
            -- Pesanan menjadi "Dikirim" (web & mobile). Notifikasi pembeli dikirim trigger notify_order_change.
            if o.status = 'packed' then
                update public.orders set status = 'shipped', shipped_at = now() where id = o.id;
            end if;
        when 'in_transit' then
            perform public.shipment_add_event(s.id, p_status, 'Tiba di ' || city_name, coalesce(note, ''), p_city_code, false, 'courier');
            perform public.notify_to(o.buyer_id, 'Paket dalam perjalanan',
                'Paket ' || s.tracking_number || ' tiba di ' || city_name || '.', '/Account/pesanan.html', '/orders/' || o.id || '/tracking');
        when 'out_for_delivery' then
            perform public.shipment_add_event(s.id, p_status, 'Paket sedang diantar',
                coalesce(note, 'Kurir sedang menuju alamatmu.'), s.current_city_code, true, 'courier');
            perform public.notify_to(o.buyer_id, 'Paket sedang diantar',
                'Kurir sedang mengantar paket ' || s.tracking_number || ' ke alamatmu.', '/Account/pesanan.html', '/orders/' || o.id || '/tracking');
        when 'delivered' then
            perform public.shipment_add_event(s.id, p_status, 'Paket terkirim',
                coalesce(note, 'Paket sudah diserahkan di alamat tujuan.'), s.current_city_code, true, 'courier');
            perform public.notify_to(o.buyer_id, 'Paket terkirim',
                'Paket ' || s.tracking_number || ' sudah sampai. Tekan "Pesanan diterima" bila barang sudah sesuai.',
                '/Account/pesanan.html', '/orders/' || o.id);
            perform public.notify_to(o.seller_id, 'Paket terkirim',
                'Pesanan ' || o.code || ' sudah diantar ke pembeli.', '/Seller/pesanan-masuk.html', '/orders/' || o.id);
        when 'failed' then
            perform public.shipment_add_event(s.id, p_status, 'Pengantaran gagal', note, s.current_city_code, false, 'courier');
            perform public.notify_to(o.buyer_id, 'Pengantaran tertunda',
                'Paket ' || s.tracking_number || ' belum bisa diantar: ' || note || '. Kurir akan mencoba lagi.',
                '/Account/pesanan.html', '/orders/' || o.id || '/tracking');
    end case;
    return s;
end;
$$;

-- Lepas tugas sebelum paket dijemput: kembali tersedia untuk kurir lain.
create or replace function public.courier_release(p_shipment_id bigint)
returns public.shipments
language plpgsql
security definer
set search_path = ''
as $$
declare
    s public.shipments;
begin
    perform public.require_active_courier();
    update public.shipments set courier_id = null, courier_name = null, status = 'ready', assigned_at = null
    where id = p_shipment_id and courier_id = auth.uid() and status = 'assigned'
    returning * into s;
    if not found then
        raise exception 'Tugas hanya bisa dilepas sebelum paket dijemput.' using errcode = 'P0001';
    end if;
    perform public.shipment_add_event(s.id, 'ready', 'Menunggu kurir lain', 'Kurir sebelumnya melepas tugas.', s.origin_city_code, false, 'courier');
    return s;
end;
$$;

-- Detail tugas. Nama, nomor HP, dan alamat lengkap HANYA untuk kurir yang sudah mengambil tugas (atau admin).
create or replace function public.courier_task(p_shipment_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    s public.shipments;
    o public.orders;
    shop record;
    base jsonb;
begin
    if not (public.is_active_courier() or public.is_admin()) then
        raise exception 'Akun kamu bukan kurir aktif LetCycle.' using errcode = '42501';
    end if;
    select * into s from public.shipments where id = p_shipment_id;
    if not found or s.kind <> 'internal' then
        raise exception 'Tugas tidak ditemukan.' using errcode = 'P0001';
    end if;
    select * into o from public.orders where id = s.order_id;
    if not public.is_admin() and s.courier_id is distinct from auth.uid()
       and not (s.status = 'ready' and s.courier_id is null and o.seller_id is distinct from auth.uid() and o.buyer_id is distinct from auth.uid()) then
        raise exception 'Tugas tidak ditemukan.' using errcode = 'P0001';
    end if;

    base := jsonb_build_object(
        'id', s.id, 'tracking_number', s.tracking_number, 'order_code', s.order_code, 'status', s.status,
        'origin_city_code', s.origin_city_code, 'destination_city_code', s.destination_city_code,
        'current_city_code', s.current_city_code, 'distance_km', s.distance_km, 'item_count', s.item_count,
        'billable_weight_kg', s.billable_weight_kg, 'estimated_arrival', s.estimated_arrival,
        'ready_at', s.ready_at, 'mine', coalesce(s.courier_id = auth.uid(), false));
    if s.courier_id is distinct from auth.uid() and not public.is_admin() then
        return base; -- Tugas tersedia: tanpa data pribadi.
    end if;

    select p.shop_name, p.phone, l.address, coalesce(l.lat, c.lat) as lat, coalesce(l.lng, c.lng) as lng, l.lat is not null as exact
    into shop
    from public.profiles p
    left join public.shop_locations l on l.user_id = p.id
    left join public.cities c on c.code = s.origin_city_code
    where p.id = o.seller_id;

    return base || jsonb_build_object(
        'pickup', jsonb_build_object('name', coalesce(shop.shop_name, 'Toko LetCycle'), 'phone', shop.phone,
            'address', shop.address, 'lat', shop.lat, 'lng', shop.lng, 'exact', coalesce(shop.exact, false)),
        'dropoff', jsonb_build_object(
            'name', o.address_snapshot ->> 'recipient', 'phone', o.address_snapshot ->> 'phone',
            'address', o.address_snapshot ->> 'full_address', 'city', o.address_snapshot ->> 'city',
            'lat', coalesce((o.address_snapshot ->> 'lat')::double precision, (select lat from public.cities where code = s.destination_city_code)),
            'lng', coalesce((o.address_snapshot ->> 'lng')::double precision, (select lng from public.cities where code = s.destination_city_code)),
            'exact', (o.address_snapshot ->> 'lat') is not null),
        'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name_snapshot, 'qty', i.qty) order by i.id)
                           from public.order_items i where i.order_id = o.id), '[]'::jsonb));
end;
$$;

-- Daftar untuk mode kurir: 'available' = siap dijemput, bukan dari toko/belanjaan sendiri; 'mine' = tugas saya.
-- Hanya kolom tanpa data pribadi.
create or replace function public.courier_tasks(p_scope text)
returns setof public.shipments
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    perform public.require_active_courier();
    if p_scope = 'available' then
        return query
            select s.* from public.shipments s
            where s.kind = 'internal' and s.status = 'ready' and s.courier_id is null
              and not public.is_order_party(s.order_id)
            order by s.ready_at
            limit 100;
    elsif p_scope = 'mine' then
        return query
            select s.* from public.shipments s
            where s.courier_id = auth.uid()
            order by (s.status = 'delivered'), s.updated_at desc
            limit 100;
    else
        raise exception 'Daftar tugas tidak dikenal.' using errcode = 'P0001';
    end if;
end;
$$;

revoke execute on function public.courier_claim(bigint), public.courier_update(bigint, text, text, text),
    public.courier_release(bigint), public.courier_task(bigint), public.courier_tasks(text) from public, anon;
grant execute on function public.courier_claim(bigint), public.courier_update(bigint, text, text, text),
    public.courier_release(bigint), public.courier_task(bigint), public.courier_tasks(text) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 7. ship_order (web, resi manual): tanda tangan & perilaku sama, plus baris shipments 'external'.
-- -----------------------------------------------------------------------------------------------------
create or replace function public.ship_order(p_order_id bigint, p_courier text, p_tracking_number text)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
    o public.orders := public.lock_order(p_order_id, 'seller', 'packed');
    s public.shipments;
begin
    if coalesce(btrim(p_courier), '') = '' or coalesce(btrim(p_tracking_number), '') = '' then
        raise exception 'Kurir dan nomor resi wajib diisi.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.shipments where order_id = o.id) then
        raise exception 'Pesanan ini sudah menunggu dijemput Kurir LetCycle.' using errcode = 'P0001';
    end if;
    update public.orders
    set status = 'shipped', shipped_at = now(), courier = btrim(p_courier), tracking_number = upper(btrim(p_tracking_number))
    where id = o.id returning * into o;
    s := public.shipment_create(o, 'external');
    update public.shipments set external_courier = o.courier, external_tracking = o.tracking_number where id = s.id;
    perform public.shipment_add_event(s.id, 'in_transit', 'Dikirim lewat ' || o.courier,
        'Nomor resi ' || o.tracking_number || '. Pelacakan rinci tersedia di situs ' || o.courier || '.', o.origin_city_code, true, 'seller');
    return o;
end;
$$;

-- Pesanan diterima pembeli (complete_order dari web/mobile) -> pengiriman selesai + catatan riwayat.
create or replace function public.shipments_on_order_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    s public.shipments;
begin
    if new.status = 'completed' and old.status is distinct from 'completed' then
        update public.shipments set status = 'delivered', delivered_at = coalesce(delivered_at, now())
        where order_id = new.id returning * into s;
        if found then
            perform public.shipment_add_event(s.id, 'delivered', 'Pesanan diterima pembeli',
                'Pembeli sudah mengonfirmasi barang diterima.', s.destination_city_code, true, 'buyer');
        end if;
    end if;
    return new;
end;
$$;
revoke execute on function public.shipments_on_order_completed() from public, anon, authenticated;
drop trigger if exists orders_shipment_completed on public.orders;
create trigger orders_shipment_completed after update of status on public.orders
    for each row execute function public.shipments_on_order_completed();

-- -----------------------------------------------------------------------------------------------------
-- 8. Notifikasi pesanan: teks & link web TETAP; ditambah data.url untuk membuka layar mobile yang tepat.
-- -----------------------------------------------------------------------------------------------------
create or replace function public.notify_order_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    buyer_link  constant text := '/Account/pesanan.html';
    seller_link constant text := '/Seller/pesanan-masuk.html';
    order_url   text := '/orders/' || new.id;
    internal    boolean;
begin
    if tg_op = 'INSERT' then
        perform public.notify_to(new.buyer_id, 'Selesaikan pembayaran',
            'Pesanan ' || new.code || ' menunggu pembayaran sebelum batas waktu.', buyer_link, '/orders/pay/' || new.id);
        return new;
    end if;
    if new.status = old.status then
        return new;
    end if;
    case new.status
        when 'paid' then
            perform public.notify_to(new.seller_id, 'Pesanan baru perlu diproses',
                'Pesanan ' || new.code || ' sudah dibayar. Segera proses maksimal 2 hari kerja.', seller_link, order_url);
        when 'packed' then
            perform public.notify_to(new.buyer_id, 'Pesanan sedang dikemas',
                'Penjual sedang mengemas pesanan ' || new.code || '.', buyer_link, order_url);
        when 'shipped' then
            internal := exists (select 1 from public.shipments where order_id = new.id and kind = 'internal');
            if internal then
                perform public.notify_to(new.buyer_id, 'Paket dijemput kurir',
                    'Pesanan ' || new.code || ' sudah dijemput Kurir LetCycle. Nomor pelacakan ' || coalesce(new.tracking_number, '-') || '.',
                    buyer_link, order_url || '/tracking');
            else
                perform public.notify_to(new.buyer_id, 'Pesanan dikirim',
                    'Pesanan ' || new.code || ' dikirim lewat ' || coalesce(new.courier, '-') || ', resi ' || coalesce(new.tracking_number, '-') || '.',
                    buyer_link, order_url || '/tracking');
            end if;
        when 'completed' then
            perform public.notify_to(new.seller_id, 'Pesanan selesai',
                'Pesanan ' || new.code || ' diterima pembeli. Dana masuk ke saldo toko.', seller_link, order_url);
        when 'cancelled' then
            perform public.notify_to(new.buyer_id, 'Pesanan dibatalkan', 'Pesanan ' || new.code || ' dibatalkan.', buyer_link, order_url);
            perform public.notify_to(new.seller_id, 'Pesanan dibatalkan', 'Pesanan ' || new.code || ' dibatalkan.', seller_link, order_url);
        when 'return_requested' then
            perform public.notify_to(new.seller_id, 'Pengajuan pengembalian',
                'Pembeli mengajukan pengembalian untuk pesanan ' || new.code || '. Admin akan meninjaunya.', seller_link, order_url);
        when 'returned' then
            perform public.notify_to(new.buyer_id, 'Pengembalian disetujui',
                'Pengembalian pesanan ' || new.code || ' disetujui admin.', buyer_link, order_url);
        else
            null;
    end case;
    return new;
end;
$$;
revoke execute on function public.notify_order_change() from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 9. Admin: cari pengguna dan aktifkan/nonaktifkan sebagai kurir (tercatat di admin_logs).
-- -----------------------------------------------------------------------------------------------------
create or replace function public.admin_list_couriers(p_search text default '')
returns table (id uuid, email text, full_name text, status text, is_courier boolean, is_active boolean, tasks_done bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    q text := btrim(coalesce(p_search, ''));
begin
    perform public.require_admin();
    return query
        select p.id, u.email::text, p.full_name, p.status, c.user_id is not null, coalesce(c.is_active, false),
               (select count(*) from public.shipments s where s.courier_id = p.id and s.status = 'delivered')
        from public.profiles p
        join auth.users u on u.id = p.id
        left join public.couriers c on c.user_id = p.id
        where (q = '' and c.user_id is not null)
           or (q <> '' and (p.full_name ilike '%' || q || '%' or p.username ilike '%' || q || '%' or u.email ilike '%' || q || '%'))
        order by c.is_active desc nulls last, p.full_name
        limit 50;
end;
$$;

create or replace function public.admin_set_courier(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform public.require_admin();
    if not exists (select 1 from public.profiles where id = p_user_id) then
        raise exception 'Pengguna tidak ditemukan.' using errcode = 'P0001';
    end if;
    insert into public.couriers (user_id, is_active) values (p_user_id, p_active)
    on conflict (user_id) do update set is_active = excluded.is_active;
    perform public.write_admin_log(case when p_active then 'activate_courier' else 'deactivate_courier' end,
        'couriers', p_user_id::text, '{}'::jsonb);
    perform public.notify_to(p_user_id,
        case when p_active then 'Kamu sekarang kurir LetCycle' else 'Akses kurir dinonaktifkan' end,
        case when p_active then 'Buka Akun → Mode Kurir untuk melihat tugas jemput.' else 'Akun kamu tidak lagi menerima tugas kurir.' end,
        null, case when p_active then '/courier' else null end);
end;
$$;
revoke execute on function public.admin_list_couriers(text), public.admin_set_courier(uuid, boolean) from public, anon;
grant execute on function public.admin_list_couriers(text), public.admin_set_courier(uuid, boolean) to authenticated;
