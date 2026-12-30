-- =============================================================================
-- LetCycle Mobile — Statistik dampak di Beranda (data nyata, bukan angka contoh)
-- Jalankan setelah 20261220000000_mobile_additions.sql. Aman dijalankan ulang.
--
-- Tabel deposits bersifat privat per pengguna (RLS), jadi total seluruh pengguna dihitung lewat
-- fungsi security definer yang HANYA mengembalikan angka agregat (tanpa data pribadi siapa pun).
-- =============================================================================

create or replace function public.home_impact_stats()
returns table (
    completed_kg      numeric,
    completed_value   bigint,
    completed_count   integer,
    active_products   integer,
    active_shops      integer,
    active_tps        integer
)
language sql
stable
security definer
set search_path = ''
as $$
    select
        coalesce((select sum(weight_kg) from public.deposits where status = 'completed'), 0),
        coalesce((select sum(estimated_value) from public.deposits where status = 'completed'), 0)::bigint,
        (select count(*) from public.deposits where status = 'completed')::integer,
        (select count(*) from public.products where status = 'active')::integer,
        (select count(*) from public.profiles where shop_active and status = 'active')::integer,
        (select count(*) from public.tps_locations where is_active)::integer
$$;

revoke execute on function public.home_impact_stats() from public;
grant execute on function public.home_impact_stats() to anon, authenticated;
