<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Hanya meneruskan pengguna dengan role admin. Dipasang setelah 'auth' di routes/web.php. */
class EnsureUserIsAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless($request->user()?->isAdmin() === true, 403, 'Halaman ini khusus admin.');

        return $next($request);
    }
}
