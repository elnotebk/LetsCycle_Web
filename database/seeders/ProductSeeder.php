<?php

namespace Database\Seeders;

use App\Models\Product;
use Illuminate\Database\Seeder;
use RuntimeException;

/** Mengisi tabel products dari data/products.txt (satu JSON per baris). */
class ProductSeeder extends Seeder
{
    public function run(): void
    {
        foreach ($this->readJsonLines(base_path('data/products.txt')) as $row) {
            // firstOrCreate: menjalankan seeder dua kali tidak menggandakan produk.
            Product::firstOrCreate(
                ['nama' => $row['nama']],
                [
                    'kata_kunci' => $row['kataKunci'],
                    'kategori' => $row['kategori'],
                    'harga' => $row['harga'],
                    'label' => $row['label'],
                    'rating' => $row['rating'],
                    'ulasan' => $row['ulasan'],
                    'gambar' => $row['gambar'],
                    'gambar_alt' => $row['gambarAlt'],
                ],
            );
        }
    }

    /** @return list<array<string, mixed>> */
    private function readJsonLines(string $path): array
    {
        if (! is_file($path)) {
            throw new RuntimeException("Berkas data tidak ditemukan: {$path}");
        }

        $rows = [];
        foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $number => $line) {
            $row = json_decode($line, true);
            if (! is_array($row)) {
                throw new RuntimeException("Baris ".($number + 1)." di {$path} bukan JSON yang valid.");
            }
            $rows[] = $row;
        }

        return $rows;
    }
}
