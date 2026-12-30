<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Login khusus Kelola Produk (/admin/login) dan header CSP untuk Supabase. */
class AdminLoginTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::factory()->admin()->create(['email' => 'admin@letcycle.test', 'password' => 'rahasia123']);
    }

    public function test_login_page_is_shown_to_guests(): void
    {
        $this->get('/admin/login')->assertOk()->assertSee('Masuk Kelola Produk');
    }

    public function test_correct_credentials_open_the_product_manager(): void
    {
        $admin = $this->admin();

        $this->post('/admin/login', ['email' => 'ADMIN@letcycle.test', 'password' => 'rahasia123'])
            ->assertRedirect(route('admin.products.index'));
        $this->assertAuthenticatedAs($admin, 'web');
        $this->get('/admin/products')->assertOk()->assertSee('Keluar');
    }

    public function test_guest_is_returned_to_the_page_they_wanted_after_login(): void
    {
        $this->admin();
        $this->get('/admin/products/create')->assertRedirect('/admin/login');

        $this->post('/admin/login', ['email' => 'admin@letcycle.test', 'password' => 'rahasia123'])
            ->assertRedirect(route('admin.products.create'));
    }

    public function test_wrong_password_is_rejected_with_an_indonesian_message(): void
    {
        $this->admin();

        $this->from('/admin/login')
            ->post('/admin/login', ['email' => 'admin@letcycle.test', 'password' => 'salah'])
            ->assertRedirect('/admin/login')
            ->assertSessionHasErrors(['email' => 'Email atau password salah.']);
        $this->assertGuest('web');
    }

    public function test_empty_fields_are_validated(): void
    {
        $this->post('/admin/login', [])
            ->assertSessionHasErrors(['email' => 'Email wajib diisi.', 'password' => 'Password wajib diisi.']);
    }

    public function test_repeated_failures_are_throttled(): void
    {
        $this->admin();
        for ($i = 0; $i < 5; $i++) {
            $this->post('/admin/login', ['email' => 'admin@letcycle.test', 'password' => 'salah']);
        }

        $this->post('/admin/login', ['email' => 'admin@letcycle.test', 'password' => 'rahasia123'])
            ->assertSessionHasErrors('email');
        $this->assertStringStartsWith('Terlalu banyak percobaan.', session('errors')->first('email'));
        $this->assertGuest('web');
    }

    public function test_logout_ends_the_session(): void
    {
        $this->actingAs($this->admin())
            ->post('/admin/logout')
            ->assertRedirect('/admin/login');
        $this->assertGuest('web');
        $this->get('/admin/products')->assertRedirect('/admin/login');
    }

    public function test_csp_allows_supabase_and_its_cdn_only(): void
    {
        $csp = $this->get('/admin/login')->headers->get('Content-Security-Policy');

        $this->assertStringContainsString("connect-src 'self' https://plnajhhocslogobtsext.supabase.co wss://plnajhhocslogobtsext.supabase.co;", $csp);
        $this->assertStringContainsString('https://cdn.jsdelivr.net', $csp);
        $this->assertStringContainsString('https://plnajhhocslogobtsext.supabase.co', $csp);
    }

    public function test_an_unsafe_supabase_url_is_left_out_of_the_csp(): void
    {
        config(['services.supabase.url' => "https://evil.example; script-src *"]);

        $csp = $this->get('/admin/login')->headers->get('Content-Security-Policy');

        $this->assertStringNotContainsString('evil.example', $csp);
        $this->assertStringContainsString("connect-src 'self' ;", $csp);
    }
}
