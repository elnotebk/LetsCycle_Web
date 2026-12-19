-- =============================================================================
-- LetCycle — data awal (jalankan SETELAH supabase/setup.sql). Aman dijalankan ulang.
-- Padanan Laravel: php artisan db:seed
-- =============================================================================

-- 5 kategori produk (slug dipakai filter Marketplace).
insert into public.product_categories (name, slug) values
    ('Fashion', 'fashion'),
    ('Perabot Rumah', 'rumah'),
    ('Furnitur', 'furniture'),
    ('Hiasan', 'hiasan'),
    ('Aksesori', 'aksesoris')
on conflict (slug) do nothing;

-- 3 kategori sampah beserta harga per kg (Setor Sampah).
insert into public.waste_categories (name, price_per_kg, description) values
    ('Plastik PET (botol)', 4000, 'Botol minum bening, sudah dibilas dan diremukkan.'),
    ('Plastik HDPE (galon, botol sampo)', 3500, 'Wadah plastik tebal berwarna, tutup dilepas.'),
    ('Kertas dan kardus', 2000, 'Kering, tidak berminyak, dilipat rapi.')
on conflict (name) do nothing;

-- 3 lokasi TPS / bank sampah di Malang (dari data lokasi lama LetCycle).
insert into public.tps_locations (name, type, address, city, lat, lng, open_hours, accepted_waste)
select v.name, v.type, v.address, 'Malang', v.lat, v.lng, v.open_hours, v.accepted_waste
from (values
    ('TPS Purwokerto Sejahtera', 'tps', 'Jalan Mandiri No. 7, Klojen', -7.966600, 112.632600,
     'Senin–Sabtu 07.00–16.00', array['Plastik PET', 'Plastik HDPE', 'Kertas']),
    ('Bank Sampah Bumi Asri', 'bank_sampah', 'Jalan Ijen No. 18, Bareng', -7.973100, 112.621400,
     'Senin–Jumat 08.00–15.00', array['Plastik PET', 'Kertas', 'Logam']),
    ('Pusat Daur Ulang Tlogomas', 'bank_sampah', 'Jalan Raya Tlogomas No. 45', -7.930200, 112.600700,
     'Setiap hari 07.00–17.00', array['Plastik PET', 'Plastik HDPE'])
) as v (name, type, address, lat, lng, open_hours, accepted_waste)
where not exists (select 1 from public.tps_locations t where t.name = v.name);

-- Nomor telepon lokasi contoh (kolom phone ditambahkan setelah versi awal).
update public.tps_locations as t set phone = v.phone
from (values
    ('TPS Purwokerto Sejahtera', '0851-2394-2840'),
    ('Bank Sampah Bumi Asri', '0812-6401-3572'),
    ('Pusat Daur Ulang Tlogomas', '0821-5510-7364')
) as v (name, phone)
where t.name = v.name and t.phone is null;

-- 2 berita lingkungan contoh (sudah terbit).
insert into public.news (title, slug, excerpt, content, status) values
    ('Memilah Sampah Plastik dari Rumah',
     'memilah-sampah-plastik-dari-rumah',
     'Langkah sederhana memisahkan PET, HDPE, dan plastik lain agar bisa didaur ulang.',
     'Sampah plastik yang sudah dipilah dan dibersihkan bernilai lebih tinggi di bank sampah. '
     || 'Pisahkan botol PET bening, wadah HDPE berwarna, dan plastik kemasan. Bilas sisa makanan, '
     || 'keringkan, lalu setorkan ke lokasi penukaran terdekat lewat menu Maps LetCycle.',
     'published'),
    ('Dari Botol Bekas Menjadi Produk Bernilai',
     'dari-botol-bekas-menjadi-produk-bernilai',
     'Kisah perajin lokal yang mengubah sampah plastik menjadi pot, tas, dan paving block.',
     'Perajin di Malang mengolah plastik daur ulang menjadi pot tanaman, tas anyaman, hingga paving block. '
     || 'Melalui Marketplace LetCycle, produk-produk ini bisa dibeli langsung dari penjualnya, '
     || 'sehingga sampah plastik tidak berakhir di TPA.',
     'published')
on conflict (slug) do nothing;
