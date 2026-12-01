<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** CRUD Kelola Produk di /admin/products, termasuk dampaknya ke API Marketplace. */
class AdminProductTest extends TestCase
{
    use RefreshDatabase;

    private function validData(array $overrides = []): array
    {
        return $overrides + [
            'nama' => 'Dompet Kain Perca',
            'kategori' => 'Aksesoris',
            'harga' => 30000,
            'label' => 'Upcycle',
            'gambar' => 'https://images.unsplash.com/photo-9',
        ];
    }

    public function test_guests_are_sent_to_the_login_page(): void
    {
        $this->get('/admin/products')->assertRedirect('/Dashboard/src/page/login.html');
        $this->post('/admin/products', $this->validData())->assertRedirect('/Dashboard/src/page/login.html');
        $this->assertSame(0, Product::count());
    }

    public function test_index_lists_products_from_the_database(): void
    {
        Product::create($this->validData() + ['kata_kunci' => 'dompet']);

        $this->actingAs(User::factory()->create())
            ->get('/admin/products')
            ->assertOk()
            ->assertSee('Dompet Kain Perca')
            ->assertSee('Rp 30.000')
            ->assertSee('+ Tambah Produk');
    }

    public function test_create_stores_a_product_and_the_marketplace_api_shows_it(): void
    {
        $this->actingAs(User::factory()->create())
            ->get('/admin/products/create')->assertOk();

        $this->post('/admin/products', $this->validData())
            ->assertRedirect('/admin/products')
            ->assertSessionHas('success');

        $this->assertDatabaseHas('products', [
            'nama' => 'Dompet Kain Perca',
            'kategori' => 'aksesoris',
            'harga' => 30000,
            'kata_kunci' => 'dompet kain perca',
            'gambar_alt' => 'Dompet Kain Perca',
        ]);
        $this->getJson('/api/products')->assertJsonPath('products.0.nama', 'Dompet Kain Perca');
    }

    public function test_validation_rejects_missing_name_category_and_bad_price(): void
    {
        $this->actingAs(User::factory()->create());

        $this->from('/admin/products/create')
            ->post('/admin/products', ['nama' => '', 'kategori' => '', 'harga' => '-5', 'gambar' => 'bukan-url'])
            ->assertRedirect('/admin/products/create')
            ->assertSessionHasErrors(['nama', 'kategori', 'harga', 'gambar']);
        $this->post('/admin/products', $this->validData(['harga' => '12.5']))->assertSessionHasErrors('harga');
        $this->post('/admin/products', $this->validData(['harga' => '-5']))
            ->assertSessionHasErrors(['harga' => 'Harga minimal 0.']);

        $this->assertSame(0, Product::count());
    }

    public function test_form_shows_indonesian_errors_under_fields_and_keeps_old_input(): void
    {
        $this->actingAs(User::factory()->create());

        $this->from('/admin/products/create')
            ->post('/admin/products', $this->validData(['nama' => str_repeat('a', 101), 'harga' => 12345, 'kategori' => '']))
            ->assertRedirect('/admin/products/create');

        $this->get('/admin/products/create')
            ->assertSee('Nama produk maksimal 100 karakter.')
            ->assertSee('Kategori wajib diisi.')
            ->assertSee('value="12345"', false)
            ->assertSee('value="Upcycle"', false);
    }

    public function test_edit_and_update_change_the_product(): void
    {
        $product = Product::create($this->validData() + ['kata_kunci' => 'dompet']);
        $this->actingAs(User::factory()->create());

        $this->get("/admin/products/{$product->id}/edit")->assertOk()->assertSee('Dompet Kain Perca');
        $this->put("/admin/products/{$product->id}", $this->validData(['nama' => 'Dompet Baru', 'harga' => 35000]))
            ->assertRedirect('/admin/products')
            ->assertSessionHas('success');

        $this->assertDatabaseHas('products', ['id' => $product->id, 'nama' => 'Dompet Baru', 'harga' => 35000]);
        $this->getJson('/api/products')->assertJsonPath('products.0.harga', 35000);
        $this->get('/admin/products/999/edit')->assertNotFound();
    }

    public function test_destroy_deletes_the_product(): void
    {
        $product = Product::create($this->validData() + ['kata_kunci' => 'dompet']);
        $this->actingAs(User::factory()->create());

        $this->delete("/admin/products/{$product->id}")
            ->assertRedirect('/admin/products')
            ->assertSessionHas('success');

        $this->assertDatabaseMissing('products', ['id' => $product->id]);
        $this->getJson('/api/products')->assertJsonCount(0, 'products');
    }
}
