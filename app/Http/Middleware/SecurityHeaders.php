<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Menambahkan header keamanan ke setiap respons yang dibuat Laravel. */
class SecurityHeaders
{
    private const CONTENT_SECURITY_POLICY = "default-src 'self'; "
        ."script-src 'self' https://cdnjs.cloudflare.com; "
        ."style-src 'self' https://fonts.googleapis.com https://cdnjs.cloudflare.com; "
        .'font-src https://fonts.gstatic.com; '
        ."img-src 'self' data: https://images.unsplash.com https://cdnjs.cloudflare.com https://*.tile.openstreetmap.org; "
        ."connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $response->headers->remove('X-Powered-By');
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Content-Security-Policy', self::CONTENT_SECURITY_POLICY);
        if (app()->isProduction()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000');
        }

        return $response;
    }
}
