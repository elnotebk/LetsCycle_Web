<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * API RESTful /api/v1/products: respons JSON {"message", "data"} / {"message", "errors"} dan status code-nya.
 * Semua endpoint dilindungi JWT, jadi tes memakai actingAs($user, 'api'); alur token sungguhan diuji di JwtAuthTest.
 */
class ProductApiTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/products';

    private function validData(array $overrides = []): array
    {
        return $overrides + [
            'nama' => 'Dompet Kain Perca',
            'kategori' => 'aksesoris',
            'harga' => 30000,
            'label' => 'Upcycle',
            'deskripsi' => 'Dompet dari kain perca.',
            'gambar' => 'https://images.unsplash.com/photo-9',
        ];
    }

    private function createProduct(array $overrides = []): Product
    {
        return Product::create($overrides + [
            'nama' => 'Tas Daur Ulang',
            'kata_kunci' => 'tas daur ulang',
            'kategori' => 'fashion',
            'harga' => 45000,
            'label' => 'PET',
            'rating' => 4.8,
            'ulasan' => 12,
            'gambar' => 'https://images.unsplash.com/photo-1',
            'gambar_alt' => 'Tas',
        ]);
    }

    /** Masuk sebagai pengguna lewat guard JWT 'api' (setara mengirim header Bearer yang valid). */
    private function login(): void
    {
        $this->actingAs(User::factory()->create(), 'api');
    }

    public function test_get_all_products_returns_200(): void
    {
        $this->login();
        $this->createProduct();
        $this->createProduct(['nama' => 'Pot Tanaman', 'kata_kunci' => 'pot tanaman', 'kategori' => 'rumah']);

        $this->getJson(self::URL)
            ->assertOk()
            ->assertJsonPath('message', 'Daftar produk berhasil diambil.')
            ->assertJsonCount(2, 'data')
            ->assertJsonStructure(['message', 'data' => [['id', 'nama', 'kategori', 'label', 'harga', 'deskripsi', 'gambar', 'rating', 'ulasan', 'created_at', 'updated_at']]]);
    }

    public function test_get_all_can_filter_by_category_and_keyword(): void
    {
        $this->login();
        $this->createProduct();
        $this->createProduct(['nama' => 'Pot Tanaman', 'kata_kunci' => 'pot tanaman hias', 'kategori' => 'rumah']);

        $this->getJson(self::URL.'?kategori=RUMAH')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.nama', 'Pot Tanaman');
        $this->getJson(self::URL.'?q=tas')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.nama', 'Tas Daur Ulang');
        $this->getJson(self::URL.'?q=hias&kategori=fashion')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::URL.'?q=%25')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_post_valid_data_creates_a_product_and_returns_201(): void
    {
        $this->login();

        $response = $this->postJson(self::URL, $this->validData())
            ->assertCreated()
            ->assertJsonPath('message', 'Produk berhasil ditambahkan.')
            ->assertJsonPath('data.nama', 'Dompet Kain Perca')
            ->assertJsonPath('data.harga', 30000)
            ->assertJsonPath('data.kata_kunci', 'dompet kain perca');

        $id = $response->json('data.id');
        $response->assertHeader('Location', url(self::URL.'/'.$id));
        $this->assertDatabaseHas('products', ['id' => $id, 'nama' => 'Dompet Kain Perca', 'kategori' => 'aksesoris']);
    }

    public function test_post_empty_body_returns_422_with_errors(): void
    {
        $this->login();

        $this->postJson(self::URL, [])
            ->assertStatus(422)
            ->assertJsonPath('message', 'Data yang dikirim tidak valid.')
            ->assertJsonPath('errors.nama.0', 'Nama produk wajib diisi.')
            ->assertJsonPath('errors.kategori.0', 'Kategori wajib diisi.')
            ->assertJsonPath('errors.harga.0', 'Harga wajib diisi.');

        $this->assertSame(0, Product::count());
    }

    public function test_post_name_longer_than_100_characters_returns_422(): void
    {
        $this->login();

        $this->postJson(self::URL, $this->validData(['nama' => str_repeat('a', 101)]))
            ->assertStatus(422)
            ->assertJsonPath('errors.nama.0', 'Nama produk maksimal 100 karakter.');

        $this->postJson(self::URL, $this->validData(['nama' => str_repeat('a', 100)]))->assertCreated();
    }

    public function test_post_rejects_negative_price_and_bad_image_url(): void
    {
        $this->login();

        $this->postJson(self::URL, $this->validData(['harga' => -1, 'gambar' => 'bukan-url']))
            ->assertStatus(422)
            ->assertJsonPath('errors.harga.0', 'Harga minimal 0.')
            ->assertJsonValidationErrors(['gambar']);
    }

    public function test_get_detail_returns_200(): void
    {
        $this->login();
        $product = $this->createProduct();

        $this->getJson(self::URL.'/'.$product->id)
            ->assertOk()
            ->assertJsonPath('message', 'Detail produk berhasil diambil.')
            ->assertJsonPath('data.id', $product->id)
            ->assertJsonPath('data.nama', 'Tas Daur Ulang');
    }

    public function test_get_unknown_id_returns_404_as_json(): void
    {
        $this->login();
        $this->getJson(self::URL.'/999')
            ->assertNotFound()
            ->assertExactJson(['message' => 'Produk tidak ditemukan.']);
        $this->putJson(self::URL.'/999', $this->validData())->assertNotFound();
        $this->deleteJson(self::URL.'/999')->assertNotFound()->assertJsonPath('message', 'Produk tidak ditemukan.');
        $this->getJson('/api/v1/tidak-ada')->assertNotFound()->assertExactJson(['message' => 'Alamat API tidak ditemukan.']);
    }

    public function test_put_updates_the_product_and_returns_200(): void
    {
        $product = $this->createProduct();
        $this->login();

        $this->putJson(self::URL.'/'.$product->id, $this->validData(['nama' => 'Tas Baru', 'harga' => 50000]))
            ->assertOk()
            ->assertJsonPath('message', 'Produk berhasil diperbarui.')
            ->assertJsonPath('data.nama', 'Tas Baru')
            ->assertJsonPath('data.harga', 50000);

        $this->assertDatabaseHas('products', ['id' => $product->id, 'nama' => 'Tas Baru', 'harga' => 50000]);
    }

    public function test_put_without_required_fields_returns_422_but_patch_may_send_only_changes(): void
    {
        $product = $this->createProduct();
        $this->login();

        $this->putJson(self::URL.'/'.$product->id, ['harga' => 1000])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['nama', 'kategori']);

        $this->patchJson(self::URL.'/'.$product->id, ['harga' => 1000])
            ->assertOk()
            ->assertJsonPath('data.harga', 1000)
            ->assertJsonPath('data.nama', 'Tas Daur Ulang');
        $this->patchJson(self::URL.'/'.$product->id, ['nama' => ''])->assertStatus(422)->assertJsonValidationErrors('nama');
    }

    public function test_delete_removes_the_product_and_returns_200(): void
    {
        $product = $this->createProduct();
        $this->login();

        $this->deleteJson(self::URL.'/'.$product->id)
            ->assertOk()
            ->assertJsonPath('message', 'Produk berhasil dihapus.')
            ->assertJsonPath('data.id', $product->id);

        $this->assertDatabaseMissing('products', ['id' => $product->id]);
        $this->getJson(self::URL.'/'.$product->id)->assertNotFound();
    }

    public function test_every_products_endpoint_requires_a_token(): void
    {
        $product = $this->createProduct();
        $unauthenticated = ['message' => 'Unauthenticated.'];

        $this->getJson(self::URL)->assertUnauthorized()->assertExactJson($unauthenticated);
        $this->getJson(self::URL.'/'.$product->id)->assertUnauthorized();
        $this->postJson(self::URL, $this->validData())->assertUnauthorized()->assertExactJson($unauthenticated);
        $this->putJson(self::URL.'/'.$product->id, $this->validData())->assertUnauthorized();
        $this->patchJson(self::URL.'/'.$product->id, ['harga' => 1])->assertUnauthorized();
        $this->deleteJson(self::URL.'/'.$product->id)->assertUnauthorized();

        $this->assertDatabaseHas('products', ['id' => $product->id, 'harga' => 45000]);
    }

    public function test_server_errors_return_500_json_without_leaking_details(): void
    {
        Route::get('/api/v1/boom', fn () => throw new \RuntimeException('rahasia: koneksi db gagal'));
        Route::get('/api/boom', fn () => throw new \RuntimeException('rahasia: koneksi db gagal'));

        $this->getJson('/api/v1/boom')
            ->assertStatus(500)
            ->assertExactJson(['message' => 'Terjadi kesalahan pada server.']);
        $this->getJson('/api/boom')
            ->assertStatus(500)
            ->assertExactJson(['ok' => false, 'pesan' => 'Terjadi kesalahan pada server.']);
    }

    public function test_legacy_marketplace_endpoint_stays_public_and_keeps_its_format(): void
    {
        $this->createProduct();

        $this->getJson('/api/products')
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('products.0.kataKunci', 'tas daur ulang')
            ->assertJsonMissingPath('message');
    }
}
