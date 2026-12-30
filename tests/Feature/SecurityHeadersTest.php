<?php

namespace Tests\Feature;

use Tests\TestCase;

/** Content-Security-Policy: hanya asal yang dibutuhkan, tanpa kelonggaran yang berbahaya. */
class SecurityHeadersTest extends TestCase
{
    private const SUPABASE = 'plnajhhocslogobtsext.supabase.co';

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.supabase.url' => 'https://'.self::SUPABASE]);
    }

    public function test_qris_images_from_midtrans_are_allowed(): void
    {
        $images = $this->directives()['img-src'];

        $this->assertContains('https://api.sandbox.midtrans.com', $images);
        $this->assertContains('https://api.midtrans.com', $images);
        $this->assertContains('https://'.self::SUPABASE, $images);
    }

    public function test_supabase_api_and_realtime_connections_are_allowed(): void
    {
        $this->assertSame(
            ["'self'", 'https://'.self::SUPABASE, 'wss://'.self::SUPABASE],
            $this->directives()['connect-src'],
        );
    }

    public function test_policy_has_no_wildcard_source_or_unsafe_inline(): void
    {
        foreach ($this->directives() as $name => $sources) {
            $this->assertNotContains('*', $sources, $name);
            $this->assertNotContains('https:', $sources, $name);
            $this->assertNotContains('wss:', $sources, $name);
            $this->assertNotContains("'unsafe-inline'", $sources, $name);
            $this->assertNotContains("'unsafe-eval'", $sources, $name);
        }
    }

    /** Hanya situs sendiri dan GitKarya; X-Frame-Options tidak bisa menyebut situs lain, jadi tidak dikirim. */
    public function test_only_gitkarya_may_embed_the_site(): void
    {
        $this->assertSame(
            ["'self'", 'https://gitkarya.rajatransform.com', 'https://*.rajatransform.com'],
            $this->directives()['frame-ancestors'],
        );
        $this->get('/admin/login')->assertHeaderMissing('X-Frame-Options');
        $this->assertStringNotContainsString('X-Frame-Options', file_get_contents(public_path('.htaccess')));
    }

    public function test_invalid_supabase_url_adds_no_source(): void
    {
        config(['services.supabase.url' => 'http://jahat.test; script-src *']);

        $this->assertSame(["'self'"], $this->directives()['connect-src']);
    }

    /** Halaman statis di Apache memakai header dari .htaccess, jadi isinya harus sama. */
    public function test_htaccess_uses_the_same_policy(): void
    {
        preg_match('/Content-Security-Policy "([^"]+)"/', file_get_contents(public_path('.htaccess')), $match);

        $this->assertEquals($this->directives(), $this->parse($match[1] ?? ''));
    }

    /** @return array<string, list<string>> */
    private function directives(): array
    {
        return $this->parse((string) $this->get('/admin/login')->headers->get('Content-Security-Policy'));
    }

    /** @return array<string, list<string>> */
    private function parse(string $policy): array
    {
        $directives = [];
        foreach (array_filter(array_map('trim', explode(';', $policy))) as $directive) {
            $parts = preg_split('/\s+/', $directive);
            $directives[array_shift($parts)] = $parts;
        }

        return $directives;
    }
}
