<?php

namespace Tests\Unit;

use App\Models\Location;
use App\Models\Product;
use PHPUnit\Framework\TestCase;

/** Pemetaan kolom database (snake_case) ke JSON frontend (camelCase), tanpa menyentuh database. */
class ModelApiShapeTest extends TestCase
{
    public function test_product_maps_columns_to_the_frontend_keys(): void
    {
        $product = (new Product)->forceFill([
            'id' => 3,
            'nama' => 'Lampu Hias',
            'kata_kunci' => 'lampu hias',
            'kategori' => 'hiasan',
            'harga' => 65000,
            'label' => 'Kreatif',
            'rating' => 4.9,
            'ulasan' => 76,
            'gambar' => '/images/produk/pot-tanaman.webp',
            'gambar_alt' => 'Lampu',
        ]);

        $this->assertSame([
            'id' => 3,
            'nama' => 'Lampu Hias',
            'kataKunci' => 'lampu hias',
            'kategori' => 'hiasan',
            'harga' => 65000,
            'label' => 'Kreatif',
            'rating' => 4.9,
            'ulasan' => 76,
            'gambar' => '/images/produk/pot-tanaman.webp',
            'gambarAlt' => 'Lampu',
        ], $product->toApi());
    }

    public function test_location_casts_coordinates_to_floats(): void
    {
        $location = (new Location)->forceFill([
            'id' => 1,
            'nama' => 'TPS',
            'alamat' => 'Jalan Mawar',
            'telepon' => '0812',
            'kota' => 'Malang',
            'lat' => '-7.9666',
            'lng' => '112.6326',
        ]);

        $this->assertSame(-7.9666, $location->toApi()['lat']);
        $this->assertSame(112.6326, $location->toApi()['lng']);
    }
}
