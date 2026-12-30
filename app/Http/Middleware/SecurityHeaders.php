<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Menambahkan header keamanan ke setiap respons yang dibuat Laravel. */
class SecurityHeaders
{
    /** Tempat supabase-js (ES Module) dimuat oleh halaman frontend. */
    private const SUPABASE_JS_CDN = 'https://cdn.jsdelivr.net';

    /** Asal gambar QRIS dari Midtrans (sandbox untuk uji, api.midtrans.com untuk uang asli). */
    private const MIDTRANS_QR = 'https://api.sandbox.midtrans.com https://api.midtrans.com';

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $response->headers->remove('X-Powered-By');
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Content-Security-Policy', $this->contentSecurityPolicy());
        if (app()->isProduction()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000');
        }

        return $response;
    }

    /**
     * Browser hanya boleh memuat skrip dan menghubungi server yang tercantum di sini.
     * Supabase diizinkan untuk Auth/Database/Realtime (connect-src) dan gambar Storage (img-src).
     *
     * Halaman statis yang dilayani Apache memakai salinan kebijakan ini di public/.htaccess;
     * SecurityHeadersTest memastikan keduanya sama.
     */
    private function contentSecurityPolicy(): string
    {
        $supabase = $this->supabaseOrigin();
        $realtime = str_replace('https://', ' wss://', $supabase); // WebSocket Supabase Realtime (status bayar)

        return "default-src 'self'; "
            ."script-src 'self' https://cdnjs.cloudflare.com ".self::SUPABASE_JS_CDN.'; '
            ."style-src 'self' https://fonts.googleapis.com https://cdnjs.cloudflare.com; "
            .'font-src https://fonts.gstatic.com; '
            ."img-src 'self' data: blob: https://images.unsplash.com https://cdnjs.cloudflare.com https://*.tile.openstreetmap.org ".self::MIDTRANS_QR." {$supabase}; "
            ."connect-src 'self' {$supabase}{$realtime}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
    }

    /** Origin Supabase dari config, hanya bila berupa URL https yang sah (mencegah header disusupi). */
    private function supabaseOrigin(): string
    {
        $parts = parse_url((string) config('services.supabase.url'));
        if (($parts['scheme'] ?? '') !== 'https' || ! preg_match('/^[a-z0-9.-]+$/i', $parts['host'] ?? '')) {
            return '';
        }

        return 'https://'.$parts['host'];
    }
}
