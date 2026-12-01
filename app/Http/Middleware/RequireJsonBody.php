<?php

namespace App\Http\Middleware;

use App\Http\Controllers\Concerns\RespondsWithJson;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Untuk API: permintaan yang mengubah data harus berupa JSON kecil.
 * Bersama cookie SameSite=Strict, ini menjaga API dari permintaan lintas situs
 * tanpa token CSRF (frontend memakai fetch, bukan form HTML).
 */
class RequireJsonBody
{
    use RespondsWithJson;

    private const MAXIMUM_BODY_SIZE = 8192;

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->isMethodSafe()) {
            return $next($request);
        }

        if (! $request->isJson()) {
            return $this->error(415, 'Format data harus JSON.');
        }

        $body = $request->getContent();
        if (strlen($body) > self::MAXIMUM_BODY_SIZE) {
            return $this->error(413, 'Ukuran data terlalu besar.');
        }
        // Body kosong boleh (mis. logout); bila ada isinya, harus objek JSON yang valid.
        if ($body !== '' && ! is_object(json_decode($body, false, 16))) {
            return $this->error(400, 'Format data tidak valid.');
        }

        return $next($request);
    }
}
