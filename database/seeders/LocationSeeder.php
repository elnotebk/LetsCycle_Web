<?php

namespace Database\Seeders;

use App\Models\Location;
use Illuminate\Database\Seeder;
use RuntimeException;

/** Mengisi tabel locations dari data/locations.txt (satu JSON per baris). */
class LocationSeeder extends Seeder
{
    public function run(): void
    {
        $path = base_path('data/locations.txt');
        if (! is_file($path)) {
            throw new RuntimeException("Berkas data tidak ditemukan: {$path}");
        }

        foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $number => $line) {
            $row = json_decode($line, true);
            if (! is_array($row)) {
                throw new RuntimeException("Baris ".($number + 1)." di {$path} bukan JSON yang valid.");
            }

            Location::firstOrCreate(
                ['nama' => $row['nama'], 'alamat' => $row['alamat']],
                [
                    'telepon' => $row['telepon'],
                    'kota' => $row['kota'],
                    'lat' => $row['lat'],
                    'lng' => $row['lng'],
                ],
            );
        }
    }
}
