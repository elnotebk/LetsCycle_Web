<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Untuk API: permintaan yang membawa isi (body) harus berupa JSON objek yang kecil.
 * Bersama cookie SameSite=Strict, ini menjaga API dari permintaan lintas situs
 * tanpa token CSRF (frontend memakai fetch, bukan form HTML).
 * Permintaan tanpa isi (mis. DELETE atau logout) diteruskan apa adanya.
 */
class RequireJsonBody
{
    private const MAXIMUM_BODY_SIZE = 8192;

    public function handle(Request $request, Closure $next): Response
    {
        $body = $request->getContent();
        if ($request->isMethodSafe() || $body === '') {
            return $next($request);
        }

        if (! $request->isJson()) {
            return ApiResponse::error($request, 415, 'Format data harus JSON.');
        }
        if (strlen($body) > self::MAXIMUM_BODY_SIZE) {
            return ApiResponse::error($request, 413, 'Ukuran data terlalu besar.');
        }
        // Objek JSON ({...}) atau "data kosong" ([]) yang lazim dikirim klien HTTP.
        $decoded = json_decode($body, false, 16);
        if (! is_object($decoded) && $decoded !== []) {
            return ApiResponse::error($request, 400, 'Format data tidak valid.');
        }

        return $next($request);
    }
}
