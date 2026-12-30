<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Aplikasi harus jalan di server baru: JWT_SECRET kosong, domain apa pun, di belakang proxy HTTPS. */
class DeploymentTest extends TestCase
{
    use RefreshDatabase;

    /** @var array<string, string|null> */
    private array $original = [];

    protected function setUp(): void
    {
        // Diisi sebelum aplikasi dibuat, supaya config/ membacanya seperti di server sungguhan.
        $this->env('JWT_SECRET', '');
        parent::setUp();

        // .env lokal selalu dimuat ulang oleh setUp, jadi nilai bawaan TRUST_PROXY dibaca setelahnya.
        $this->env('TRUST_PROXY', '');
        config(['trustedproxy' => require config_path('trustedproxy.php')]);
    }

    protected function tearDown(): void
    {
        parent::tearDown();
        foreach ($this->original as $name => $value) {
            if ($value === null) {
                unset($_ENV[$name], $_SERVER[$name]);
            } else {
                $_ENV[$name] = $_SERVER[$name] = $value;
            }
        }
    }

    private function env(string $name, string $value): void
    {
        $this->original[$name] = $_ENV[$name] ?? $_SERVER[$name] ?? null;
        $_ENV[$name] = $_SERVER[$name] = $value;
    }

    public function test_api_login_works_when_jwt_secret_is_empty(): void
    {
        $this->assertSame('', env('JWT_SECRET'));
        $this->assertSame(hash_hmac('sha256', 'letcycle-jwt', config('app.key')), config('jwt.secret'));

        User::factory()->create(['email' => 'demo@letcycle.test', 'password' => 'LetCycle2026']);
        $token = $this->postJson('/api/v1/auth/login', ['email' => 'demo@letcycle.test', 'password' => 'LetCycle2026'])
            ->assertOk()
            ->json('access_token');

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/products', ['Authorization' => "Bearer {$token}"])->assertOk();
    }

    public function test_redirects_follow_the_public_https_domain_behind_a_private_proxy(): void
    {
        $this->get('/admin/products', $this->forwarded('172.17.0.1'))
            ->assertRedirect('https://letcycle.contoh.test/admin/login');
    }

    public function test_forwarded_headers_from_a_public_address_are_ignored(): void
    {
        $location = $this->get('/admin/products', $this->forwarded('203.0.113.9'))->headers->get('Location');

        $this->assertStringNotContainsString('letcycle.contoh.test', (string) $location);
    }

    /** @return array<string, string> */
    private function forwarded(string $proxy): array
    {
        $this->withServerVariables(['REMOTE_ADDR' => $proxy]);

        return ['X-Forwarded-Proto' => 'https', 'X-Forwarded-Host' => 'letcycle.contoh.test', 'X-Forwarded-Port' => '443'];
    }
}
