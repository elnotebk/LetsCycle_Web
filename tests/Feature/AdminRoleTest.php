<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/** Hanya role admin yang boleh membuka /admin; role tidak bisa dipilih sendiri saat mendaftar. */
class AdminRoleTest extends TestCase
{
    use RefreshDatabase;

    private const REGISTER = ['nama' => 'Budi', 'email' => 'budi@contoh.test', 'password' => 'rahasia123', 'role' => 'admin'];

    public function test_account_from_public_registration_cannot_enter_admin(): void
    {
        $this->postJson('/api/test/register', self::REGISTER)->assertCreated();
        $this->assertSame('user', User::sole()->role);

        $this->from('/admin/login')
            ->post('/admin/login', ['email' => 'budi@contoh.test', 'password' => 'rahasia123'])
            ->assertRedirect('/admin/login')
            ->assertSessionHasErrors(['email' => 'Akun ini bukan akun admin.']);
        $this->assertGuest('web');

        // Sesi dari login API biasa juga tidak membuka /admin.
        $this->postJson('/api/test/login', ['email' => 'budi@contoh.test', 'password' => 'rahasia123'])->assertOk();
        $this->get('/admin/products')->assertForbidden();
    }

    public function test_jwt_registration_ignores_role(): void
    {
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Budi', 'email' => 'budi@contoh.test', 'role' => 'admin',
            'password' => 'rahasia123', 'password_confirmation' => 'rahasia123',
        ])->assertCreated();

        $this->assertSame('user', User::sole()->role);
    }

    public function test_role_is_not_mass_assignable(): void
    {
        $this->assertFalse(User::create(self::REGISTER)->isAdmin());
    }

    public function test_every_admin_route_except_login_and_logout_requires_the_admin_role(): void
    {
        $open = [];
        foreach (Route::getRoutes() as $route) {
            $isAdminPage = $route->uri() === 'admin' || str_starts_with($route->uri(), 'admin/');
            if ($isAdminPage && ! in_array('admin', $route->gatherMiddleware(), true)) {
                $open[] = $route->getName();
            }
        }
        sort($open);

        $this->assertSame(['admin.login', 'admin.login.store', 'admin.logout'], $open);
    }

    public function test_ordinary_user_gets_403_and_changes_nothing(): void
    {
        $product = Product::create(['nama' => 'Pot', 'kategori' => 'rumah', 'harga' => 1000, 'gambar' => '']);
        $this->actingAs(User::factory()->create());

        $this->get('/admin')->assertForbidden();
        $this->get('/admin/products')->assertForbidden()->assertSee('Halaman ini khusus admin.')->assertSee('Keluar');
        $this->get("/admin/products/{$product->id}/edit")->assertForbidden();
        $this->post('/admin/products', ['nama' => 'Baru', 'kategori' => 'rumah', 'harga' => 1])->assertForbidden();
        $this->put("/admin/products/{$product->id}", ['nama' => 'Ganti', 'kategori' => 'rumah', 'harga' => 1])->assertForbidden();
        $this->delete("/admin/products/{$product->id}")->assertForbidden();

        $this->assertSame(['Pot'], Product::pluck('nama')->all());
        // Tetap bisa keluar dan membuka halaman login admin (bukan putaran pengalihan).
        $this->get('/admin/login')->assertOk();
        $this->post('/admin/logout')->assertRedirect('/admin/login');
    }

    public function test_admin_is_accepted(): void
    {
        $this->actingAs(User::factory()->admin()->create());

        $this->get('/admin')->assertRedirect('/admin/products');
        $this->get('/admin/products')->assertOk();
        $this->get('/admin/login')->assertRedirect(route('admin.products.index'));
    }
}
