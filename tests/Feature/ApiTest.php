<?php

namespace Tests\Feature;

use App\Models\CartItem;
use App\Models\Location;
use App\Models\Product;
use App\Models\User;
use App\Models\Wishlist;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Memastikan API untuk frontend di public/ tetap berbentuk sama seperti sebelum memakai Laravel. */
class ApiTest extends TestCase
{
    use RefreshDatabase;

    private function product(array $overrides = []): Product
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

    public function test_products_use_the_json_shape_the_marketplace_expects(): void
    {
        $product = $this->product();

        $this->getJson('/api/products')
            ->assertOk()
            ->assertExactJson([
                'ok' => true,
                'products' => [[
                    'id' => $product->id,
                    'nama' => 'Tas Daur Ulang',
                    'kataKunci' => 'tas daur ulang',
                    'kategori' => 'fashion',
                    'harga' => 45000,
                    'label' => 'PET',
                    'rating' => 4.8,
                    'ulasan' => 12,
                    'gambar' => 'https://images.unsplash.com/photo-1',
                    'gambarAlt' => 'Tas',
                ]],
            ]);
    }

    public function test_locations_can_be_filtered_by_keyword_and_city(): void
    {
        Location::create(['nama' => 'Bank Sampah Asri', 'alamat' => 'Jalan Ijen 1', 'telepon' => '0812', 'kota' => 'Malang', 'lat' => -7.97, 'lng' => 112.62]);
        Location::create(['nama' => 'TPS Sejahtera', 'alamat' => 'Jalan Mawar 2', 'telepon' => '0813', 'kota' => 'Surabaya', 'lat' => -7.25, 'lng' => 112.75]);

        $this->getJson('/api/locations')->assertOk()->assertJsonCount(2, 'locations');
        $this->getJson('/api/locations?q=BANK')->assertJsonCount(1, 'locations')->assertJsonPath('locations.0.nama', 'Bank Sampah Asri');
        $this->getJson('/api/locations?kota=surabaya')->assertJsonCount(1, 'locations')->assertJsonPath('locations.0.kota', 'Surabaya');
        $this->getJson('/api/locations?q=jalan&kota=Malang')->assertJsonCount(1, 'locations');
        $this->getJson('/api/locations?q=%25')->assertJsonCount(0, 'locations');
        $this->getJson('/api/locations/cities')->assertOk()->assertExactJson(['ok' => true, 'cities' => ['Malang', 'Surabaya']]);
    }

    public function test_register_hashes_the_password_and_rejects_duplicates_and_bad_input(): void
    {
        $payload = ['nama' => 'Budi', 'email' => '  Budi@Example.com ', 'password' => 'rahasia123'];

        $this->postJson('/api/test/register', $payload)
            ->assertCreated()
            ->assertJsonPath('user.email', 'budi@example.com')
            ->assertJsonMissingPath('user.password');

        $user = User::firstWhere('email', 'budi@example.com');
        $this->assertNotSame('rahasia123', $user->password);
        $this->assertTrue(password_verify('rahasia123', $user->password));

        $this->postJson('/api/test/register', $payload)->assertStatus(409);
        $this->postJson('/api/test/register', ['nama' => 'B', 'email' => 'x', 'password' => '1'])
            ->assertStatus(400)
            ->assertExactJson(['ok' => false, 'pesan' => 'Data pendaftaran tidak valid.']);
    }

    public function test_login_me_and_logout_use_the_session(): void
    {
        User::factory()->create(['email' => 'demo@letcycle.test', 'password' => 'LetCycle2026']);

        $this->getJson('/api/test/me')->assertOk()->assertExactJson(['ok' => true, 'user' => null]);
        $this->postJson('/api/test/login', ['email' => 'demo@letcycle.test', 'password' => 'salah'])
            ->assertStatus(401)
            ->assertExactJson(['ok' => false, 'pesan' => 'Email atau password salah.']);
        $this->postJson('/api/test/login', ['email' => 'tidak@ada.test', 'password' => 'LetCycle2026'])->assertStatus(401);

        $this->postJson('/api/test/login', ['email' => 'Demo@LetCycle.test', 'password' => 'LetCycle2026'])
            ->assertOk()
            ->assertJsonPath('user.email', 'demo@letcycle.test');
        $this->getJson('/api/test/me')->assertJsonPath('user.email', 'demo@letcycle.test');

        // Frontend (ApiClient.post) mengirim "{}" sebagai isi bawaan.
        $this->call('POST', '/api/test/logout', [], [], [], ['CONTENT_TYPE' => 'application/json'], '{}')->assertOk();
        $this->getJson('/api/test/me')->assertJsonPath('user', null);
    }

    public function test_login_is_rate_limited_per_email(): void
    {
        User::factory()->create(['email' => 'demo@letcycle.test']);

        foreach (range(1, 10) as $ignored) {
            $this->postJson('/api/test/login', ['email' => 'demo@letcycle.test', 'password' => 'salah'])->assertStatus(401);
        }
        $this->postJson('/api/test/login', ['email' => 'demo@letcycle.test', 'password' => 'salah'])->assertStatus(429);
    }

    public function test_cart_and_wishlist_require_login(): void
    {
        $this->getJson('/api/cart')->assertStatus(401)->assertExactJson(['ok' => false, 'pesan' => 'Silakan masuk terlebih dahulu.']);
        $this->postJson('/api/cart/add', ['productId' => 1])->assertStatus(401);
        $this->getJson('/api/wishlist')->assertStatus(401);
        $this->postJson('/api/wishlist/toggle', ['productId' => 1])->assertStatus(401);
    }

    public function test_cart_adds_removes_and_caps_quantity(): void
    {
        $user = User::factory()->create();
        $product = $this->product();
        $this->actingAs($user);

        $this->getJson('/api/cart')->assertExactJson(['ok' => true, 'cart' => ['items' => []]]);
        $this->postJson('/api/cart/add', ['productId' => $product->id])->assertOk();
        $this->postJson('/api/cart/add', ['productId' => $product->id])
            ->assertExactJson(['ok' => true, 'cart' => ['items' => [['productId' => $product->id, 'quantity' => 2]]]]);

        $this->postJson('/api/cart/add', ['productId' => 999])->assertStatus(404);
        $this->postJson('/api/cart/add', ['productId' => '1'])->assertStatus(400);

        CartItem::where('product_id', $product->id)->update(['qty' => CartItem::MAX_QTY]);
        $this->postJson('/api/cart/add', ['productId' => $product->id])
            ->assertStatus(409)
            ->assertJsonPath('pesan', 'Jumlah produk di keranjang sudah maksimal.');

        $this->postJson('/api/cart/remove', ['productId' => $product->id])
            ->assertExactJson(['ok' => true, 'cart' => ['items' => []]]);
    }

    public function test_cart_add_accepts_an_optional_quantity_of_at_least_one(): void
    {
        $product = $this->product();
        $this->actingAs(User::factory()->create());

        $this->postJson('/api/cart/add', ['productId' => $product->id, 'qty' => 3])
            ->assertExactJson(['ok' => true, 'cart' => ['items' => [['productId' => $product->id, 'quantity' => 3]]]]);

        foreach ([0, -2, '2', 100] as $badQty) {
            $this->postJson('/api/cart/add', ['productId' => $product->id, 'qty' => $badQty])
                ->assertStatus(400)
                ->assertJsonPath('ok', false);
        }
        $this->postJson('/api/cart/add', [])->assertStatus(400)->assertJsonPath('pesan', 'Produk tidak valid.');
        $this->postJson('/api/cart/remove', ['productId' => 'x'])->assertStatus(400);
    }

    public function test_login_requires_email_and_password(): void
    {
        $this->postJson('/api/test/login', ['email' => 'demo@letcycle.test'])
            ->assertStatus(400)
            ->assertExactJson(['ok' => false, 'pesan' => 'Email dan password wajib diisi.']);
        $this->postJson('/api/test/login', [])->assertStatus(400);
    }

    public function test_wishlist_toggles_a_product(): void
    {
        $user = User::factory()->create();
        $product = $this->product();
        $this->actingAs($user);

        $this->postJson('/api/wishlist/toggle', ['productId' => $product->id])
            ->assertExactJson(['ok' => true, 'wishlist' => ['productIds' => [$product->id]]]);
        $this->getJson('/api/wishlist')->assertJsonPath('wishlist.productIds', [$product->id]);
        $this->postJson('/api/wishlist/toggle', ['productId' => $product->id])
            ->assertExactJson(['ok' => true, 'wishlist' => ['productIds' => []]]);
        $this->postJson('/api/wishlist/toggle', ['productId' => 999])->assertStatus(404);
    }

    public function test_each_user_only_sees_their_own_cart(): void
    {
        $product = $this->product();
        CartItem::create(['user_id' => User::factory()->create()->id, 'product_id' => $product->id, 'qty' => 3]);

        $this->actingAs(User::factory()->create())
            ->getJson('/api/cart')
            ->assertExactJson(['ok' => true, 'cart' => ['items' => []]]);
    }

    public function test_deleting_a_product_removes_it_from_carts_and_wishlists(): void
    {
        $user = User::factory()->create();
        $product = $this->product();
        CartItem::create(['user_id' => $user->id, 'product_id' => $product->id, 'qty' => 1]);
        Wishlist::create(['user_id' => $user->id, 'product_id' => $product->id]);

        $product->delete();

        $this->assertSame(0, CartItem::count());
        $this->assertSame(0, Wishlist::count());
    }

    public function test_api_errors_are_json_and_state_changes_require_json(): void
    {
        $this->getJson('/api/tidak-ada')->assertStatus(404)->assertExactJson(['ok' => false, 'pesan' => 'Alamat API tidak ditemukan.']);
        $this->postJson('/api/products')->assertStatus(405)->assertHeader('Allow');
        $this->call('POST', '/api/test/login', [], [], [], ['CONTENT_TYPE' => 'text/plain'], 'x=1')
            ->assertStatus(415)
            ->assertExactJson(['ok' => false, 'pesan' => 'Format data harus JSON.']);
    }

    public function test_root_redirects_to_the_dashboard_and_security_headers_are_sent(): void
    {
        $this->get('/')->assertRedirect('/Dashboard/index.html');
        $this->getJson('/api/products')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('Content-Security-Policy');
    }
}
