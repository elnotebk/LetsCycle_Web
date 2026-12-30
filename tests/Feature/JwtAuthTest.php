<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Login API dengan JWT dan route yang dilindungi (guard 'api', header Authorization: Bearer). */
class JwtAuthTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'LetCycle2026';

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    /**
     * Mengirim satu request API seperti klien terpisah. Di produksi setiap request memakai proses
     * baru; di tes, guard dan token JWT tersimpan di aplikasi yang sama, jadi direset dulu.
     */
    private function api(string $method, string $uri, array $data = [], ?string $token = null): TestResponse
    {
        $this->app['auth']->forgetGuards();
        foreach (['tymon.jwt', 'tymon.jwt.auth'] as $id) {
            if ($this->app->bound($id)) {
                $this->app->make($id)->unsetToken();
            }
        }
        $this->flushHeaders();

        return $this->json($method, $uri, $data, $token ? ['Authorization' => "Bearer {$token}"] : []);
    }

    private function user(string $email = 'demo@letcycle.test'): User
    {
        return User::factory()->create(['email' => $email, 'password' => self::PASSWORD]);
    }

    private function token(string $email = 'demo@letcycle.test'): string
    {
        return $this->api('POST', '/api/v1/auth/login', ['email' => $email, 'password' => self::PASSWORD])
            ->assertOk()
            ->json('access_token');
    }

    // ---- Login ---------------------------------------------------------------

    public function test_login_with_correct_credentials_returns_200_and_a_token(): void
    {
        $user = $this->user();

        $this->api('POST', '/api/v1/auth/login', ['email' => 'demo@letcycle.test', 'password' => self::PASSWORD])
            ->assertOk()
            ->assertJsonStructure(['access_token', 'token_type', 'expires_in', 'user' => ['id', 'name', 'email']])
            ->assertJsonPath('token_type', 'bearer')
            ->assertJsonPath('expires_in', 3600)
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.name', $user->nama)
            ->assertJsonPath('user.email', 'demo@letcycle.test')
            ->assertJsonMissingPath('user.password');
    }

    public function test_token_has_three_parts_and_carries_the_user_id_but_not_the_password(): void
    {
        $user = $this->user();
        $token = $this->token();

        [$header, $payload, $signature] = explode('.', $token);
        $decode = fn (string $part) => json_decode(base64_decode(strtr($part, '-_', '+/')), true);

        $this->assertSame('HS256', $decode($header)['alg']);
        $this->assertSame((string) $user->id, (string) $decode($payload)['sub']);
        $this->assertSame($user->nama, $decode($payload)['name']);
        $this->assertArrayHasKey('exp', $decode($payload));
        $this->assertNotEmpty($signature);
        $this->assertStringNotContainsString('LetCycle2026', base64_decode(strtr($payload, '-_', '+/')));
        $this->assertStringNotContainsString('password', strtolower(base64_decode(strtr($payload, '-_', '+/'))));
    }

    public function test_login_with_wrong_password_returns_401(): void
    {
        $this->user();

        $this->api('POST', '/api/v1/auth/login', ['email' => 'demo@letcycle.test', 'password' => 'salah-total'])
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Email atau password salah.']);
    }

    public function test_login_with_unknown_email_returns_the_same_401(): void
    {
        $this->api('POST', '/api/v1/auth/login', ['email' => 'tidak@ada.test', 'password' => self::PASSWORD])
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Email atau password salah.']);
    }

    public function test_login_with_empty_input_returns_422(): void
    {
        $this->api('POST', '/api/v1/auth/login', [])
            ->assertStatus(422)
            ->assertJsonPath('errors.email.0', 'Email wajib diisi.')
            ->assertJsonPath('errors.password.0', 'Password wajib diisi.');

        $this->api('POST', '/api/v1/auth/login', ['email' => 'bukan-email', 'password' => 'x'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('email');
    }

    public function test_login_is_throttled_to_five_attempts_per_minute(): void
    {
        $this->user();
        $attempt = fn () => $this->api('POST', '/api/v1/auth/login', ['email' => 'demo@letcycle.test', 'password' => 'salah']);

        foreach (range(1, 5) as $ignored) {
            $attempt()->assertUnauthorized();
        }

        $attempt()
            ->assertStatus(429)
            ->assertHeader('Retry-After')
            ->assertJsonPath('message', 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.');
        // Bahkan password yang benar ditolak selama masih terkena batas.
        $this->api('POST', '/api/v1/auth/login', ['email' => 'demo@letcycle.test', 'password' => self::PASSWORD])->assertStatus(429);
    }

    public function test_the_seeded_demo_account_can_log_in_through_the_api(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->api('POST', '/api/v1/auth/login', ['email' => 'demo@letcycle.test', 'password' => 'LetCycle2026'])
            ->assertOk()
            ->assertJsonStructure(['access_token']);
    }

    // ---- Protected route -------------------------------------------------------

    public function test_products_without_a_token_return_401(): void
    {
        $this->api('GET', '/api/v1/products')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Unauthenticated.']);
    }

    public function test_products_with_an_invalid_token_return_401(): void
    {
        $this->api('GET', '/api/v1/products', [], 'invalidtoken')
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Token is invalid.']);
    }

    public function test_a_token_with_a_tampered_signature_is_rejected(): void
    {
        $this->user();
        $token = $this->token();
        [$header, $payload, $signature] = explode('.', $token);
        $forged = $header.'.'.$payload.'.'.strrev($signature);

        $this->api('GET', '/api/v1/products', [], $forged)
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Token is invalid.']);
    }

    public function test_an_expired_token_returns_401_token_has_expired(): void
    {
        $this->user();
        $token = $this->token();

        Carbon::setTestNow(now()->addMinutes(61)); // masa berlaku 60 menit

        $this->api('GET', '/api/v1/products', [], $token)
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Token has expired.']);
    }

    public function test_a_valid_token_reaches_the_controller(): void
    {
        $this->user();
        Product::create(['nama' => 'Tas', 'kata_kunci' => 'tas', 'kategori' => 'fashion', 'harga' => 1000, 'gambar' => '/images/produk/pot-tanaman.webp']);
        $token = $this->token();

        $this->api('GET', '/api/v1/products', [], $token)
            ->assertOk()
            ->assertJsonCount(1, 'data');
        // Controller tetap menjawab 404 dan 422 seperti biasa.
        $this->api('GET', '/api/v1/products/999', [], $token)->assertNotFound();
        $this->api('POST', '/api/v1/products', [], $token)->assertStatus(422);
        $this->api('POST', '/api/v1/products', ['nama' => 'Dompet', 'kategori' => 'aksesoris', 'harga' => 500], $token)->assertCreated();
    }

    public function test_the_session_login_of_the_website_does_not_open_the_jwt_api(): void
    {
        $this->user();
        $this->api('POST', '/api/test/login', ['email' => 'demo@letcycle.test', 'password' => self::PASSWORD])->assertOk();

        $this->api('GET', '/api/v1/products')->assertUnauthorized();
    }

    public function test_jwt_endpoints_do_not_create_sessions_or_cookies(): void
    {
        $this->user();

        $response = $this->api('POST', '/api/v1/auth/login', ['email' => 'demo@letcycle.test', 'password' => self::PASSWORD]);

        $this->assertSame([], $response->baseResponse->headers->getCookies());
    }

    // ---- me, refresh, logout -----------------------------------------------------

    public function test_me_returns_the_user_of_the_token(): void
    {
        $user = $this->user();

        $this->api('GET', '/api/v1/auth/me', [], $this->token())
            ->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.email', 'demo@letcycle.test')
            ->assertJsonMissingPath('data.password');
        $this->api('GET', '/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_refresh_returns_a_new_token_and_retires_the_old_one(): void
    {
        $this->user();
        $old = $this->token();

        $new = $this->api('POST', '/api/v1/auth/refresh', [], $old)
            ->assertOk()
            ->assertJsonStructure(['access_token', 'token_type', 'expires_in', 'user'])
            ->json('access_token');

        $this->assertNotSame($old, $new);
        $this->api('GET', '/api/v1/products', [], $new)->assertOk();
        $this->api('GET', '/api/v1/products', [], $old)->assertUnauthorized();
    }

    public function test_logout_invalidates_the_token(): void
    {
        $this->user();
        $token = $this->token();

        $this->api('GET', '/api/v1/products', [], $token)->assertOk();
        $this->api('POST', '/api/v1/auth/logout', [], $token)
            ->assertOk()
            ->assertJsonPath('message', 'Berhasil keluar. Token tidak berlaku lagi.');

        $this->api('GET', '/api/v1/products', [], $token)
            ->assertUnauthorized()
            ->assertExactJson(['message' => 'Token is invalid.']);
        $this->api('GET', '/api/v1/auth/me', [], $token)->assertUnauthorized();
    }

    // ---- Register ----------------------------------------------------------------

    public function test_register_creates_the_account_and_returns_201_with_a_usable_token(): void
    {
        $response = $this->api('POST', '/api/v1/auth/register', [
            'name' => 'Budi Santoso',
            'email' => '  Budi@Example.com ',
            'password' => 'rahasia123',
            'password_confirmation' => 'rahasia123',
        ])
            ->assertCreated()
            ->assertJsonStructure(['access_token', 'token_type', 'expires_in', 'user' => ['id', 'name', 'email']])
            ->assertJsonPath('user.name', 'Budi Santoso')
            ->assertJsonPath('user.email', 'budi@example.com')
            ->assertJsonMissingPath('user.password');

        $user = User::firstWhere('email', 'budi@example.com');
        $this->assertSame('Budi Santoso', $user->nama);
        $this->assertNotSame('rahasia123', $user->password);
        $this->assertTrue(password_verify('rahasia123', $user->password));

        $this->api('GET', '/api/v1/products', [], $response->json('access_token'))->assertOk();

        // Akun baru juga bisa login lewat endpoint login biasa.
        $this->api('POST', '/api/v1/auth/login', ['email' => 'budi@example.com', 'password' => 'rahasia123'])->assertOk();
    }

    public function test_register_validates_the_input(): void
    {
        $this->user();

        $this->api('POST', '/api/v1/auth/register', [])
            ->assertStatus(422)
            ->assertJsonPath('errors.name.0', 'Nama wajib diisi.')
            ->assertJsonValidationErrors(['email', 'password']);

        $this->api('POST', '/api/v1/auth/register', [
            'name' => str_repeat('a', 101), 'email' => 'demo@letcycle.test',
            'password' => 'pendek', 'password_confirmation' => 'beda',
        ])
            ->assertStatus(422)
            ->assertJsonPath('errors.name.0', 'Nama maksimal 100 karakter.')
            ->assertJsonPath('errors.email.0', 'Email sudah terdaftar.')
            ->assertJsonValidationErrors('password');

        $this->api('POST', '/api/v1/auth/register', [
            'name' => 'Budi', 'email' => 'budi@example.com',
            'password' => 'rahasia123', 'password_confirmation' => 'rahasia124',
        ])->assertStatus(422)->assertJsonPath('errors.password.0', 'Konfirmasi password tidak sama.');

        $this->assertSame(1, User::count());
    }
}
