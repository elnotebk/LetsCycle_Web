<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            ProductSeeder::class,
            LocationSeeder::class,
        ]);

        // Akun demo untuk mencoba login, keranjang, wishlist, dan Kelola Produk.
        // Password otomatis di-hash oleh cast 'hashed' pada model User.
        User::firstOrCreate(
            ['email' => 'demo@letcycle.test'],
            ['nama' => 'Demo LetCycle', 'password' => 'LetCycle2026'],
        );
    }
}
