<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** Aman dijalankan berulang: tidak ada data yang menjadi ganda. */
    public function run(): void
    {
        $this->call([
            ProductSeeder::class,
            LocationSeeder::class,
            UserSeeder::class, // setelah produk: mengisi keranjang dan wishlist
        ]);
    }
}
