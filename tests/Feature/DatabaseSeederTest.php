<?php

namespace Tests\Feature;

use App\Models\CartItem;
use App\Models\Location;
use App\Models\Product;
use App\Models\User;
use App\Models\Wishlist;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/** Data awal: akun demo, produk, lokasi, keranjang, dan wishlist. */
class DatabaseSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_accounts_have_the_right_password_and_role(): void
    {
        $this->seed(DatabaseSeeder::class);

        foreach ([
            ['admin@letcycle.test', '11223344', 'admin'],
            ['user@letcycle.test', 'iqbal2018', 'user'],
            ['iqbal@gmail.com', 'iqbal2018', 'user'],
            ['demo@letcycle.test', 'LetCycle2026', 'user'],
        ] as [$email, $password, $role]) {
            $user = User::where('email', $email)->sole();
            $this->assertTrue(Hash::check($password, $user->password), $email);
            $this->assertSame($role, $user->role, $email);
        }

        $this->post('/admin/login', ['email' => 'admin@letcycle.test', 'password' => '11223344'])
            ->assertRedirect(route('admin.products.index'));
    }

    public function test_seeding_twice_creates_no_duplicates(): void
    {
        $this->seed(DatabaseSeeder::class);
        $first = $this->counts();
        $this->seed(DatabaseSeeder::class);

        $this->assertSame($first, $this->counts());
        $this->assertGreaterThanOrEqual(10, $first['produk']);
        $this->assertGreaterThanOrEqual(12, $first['lokasi']);
        $this->assertGreaterThanOrEqual(5, $first['keranjang']);
        $this->assertGreaterThanOrEqual(5, $first['wishlist']);
    }

    public function test_every_product_image_is_a_local_file(): void
    {
        $this->seed(DatabaseSeeder::class);

        foreach (Product::pluck('gambar', 'nama') as $nama => $gambar) {
            $this->assertStringStartsWith('/images/', $gambar, $nama);
            $this->assertFileExists(public_path($gambar), $nama);
        }
    }

    /** Email demo yang lebih dulu didaftarkan orang lain tidak boleh menjadi admin dengan kata sandinya. */
    public function test_seeding_replaces_the_password_of_a_preregistered_admin_email(): void
    {
        User::factory()->create(['email' => 'admin@letcycle.test', 'password' => 'milik-orang-lain']);
        $this->seed(DatabaseSeeder::class);

        $admin = User::where('email', 'admin@letcycle.test')->sole();
        $this->assertTrue($admin->isAdmin());
        $this->assertFalse(Hash::check('milik-orang-lain', $admin->password));
    }

    /** @return array<string, int> */
    private function counts(): array
    {
        $user = User::where('email', 'user@letcycle.test')->sole();

        return [
            'pengguna' => User::count(),
            'produk' => Product::count(),
            'lokasi' => Location::count(),
            'keranjang' => CartItem::whereBelongsTo($user)->count(),
            'wishlist' => Wishlist::whereBelongsTo($user)->count(),
        ];
    }
}
