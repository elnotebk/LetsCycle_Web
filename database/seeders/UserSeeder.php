<?php

namespace Database\Seeders;

use App\Models\Product;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Akun demo beserta isi keranjang dan wishlist-nya. Kata sandinya memang publik (lihat README).
 * Dipakai /admin/login dan API Laravel; halaman Masuk web memakai akun yang sama di Supabase.
 */
class UserSeeder extends Seeder
{
    private const ACCOUNTS = [
        // Pengguna biasa untuk koleksi Postman.
        ['Demo LetCycle', 'demo@letcycle.test', 'LetCycle2026', User::ROLE_USER],
        ['Admin LetCycle', 'admin@letcycle.test', '11223344', User::ROLE_ADMIN],
        ['Pengguna LetCycle', 'user@letcycle.test', 'iqbal2018', User::ROLE_USER],
        ['Toko Contoh LetCycle', 'iqbal@gmail.com', 'iqbal2018', User::ROLE_USER],
    ];

    /** Nama produk => jumlah di keranjang user@letcycle.test. */
    private const CART = [
        'Tas Belanja Recycled Plastic' => 2,
        'Pot Tanaman Recycled Plastic' => 3,
        'Tempat Pensil Eco Desk' => 1,
        'Dompet Kain Perca' => 1,
        'Buku Catatan Kertas Daur Ulang' => 4,
    ];

    private const WISHLIST = [
        'Lampu Hias Recycled Plastic',
        'Kotak Organizer Daur Ulang',
        'Bangku Eco Stool Recycled',
        'Vas Botol Kaca Bekas',
        'Set Meja Kursi Kayu Palet',
    ];

    public function run(): void
    {
        foreach (self::ACCOUNTS as [$nama, $email, $password, $role]) {
            // Akun lama dengan email yang sama ikut diperbarui, supaya kata sandi dan role-nya selalu sesuai README.
            // forceFill: role sengaja tidak bisa diisi lewat create()/fill(). Password di-hash oleh model.
            User::firstOrNew(['email' => $email])
                ->forceFill(['nama' => $nama, 'password' => $password, 'role' => $role])
                ->save();
        }

        $user = User::where('email', 'user@letcycle.test')->firstOrFail();
        foreach (self::CART as $nama => $qty) {
            $user->cartItems()->firstOrCreate(['product_id' => $this->productId($nama)], ['qty' => $qty]);
        }
        foreach (self::WISHLIST as $nama) {
            $user->wishlists()->firstOrCreate(['product_id' => $this->productId($nama)]);
        }
    }

    private function productId(string $nama): int
    {
        return Product::where('nama', $nama)->firstOrFail()->id;
    }
}
