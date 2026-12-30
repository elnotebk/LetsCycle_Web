<?php

use App\Http\Middleware\EnsureUserIsAdmin;
use App\Http\Middleware\RequireJsonBody;
use App\Http\Middleware\SecurityHeaders;
use App\Support\ApiResponse;
use App\Support\JwtFailure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Header keamanan (CSP, dll.) untuk semua respons Laravel.
        $middleware->append(SecurityHeaders::class);

        // Endpoint lama (/api/test/*, keranjang, wishlist) memakai sesi login berbasis cookie.
        // Cookie + sesi hanya dinyalakan lewat grup 'stateful' (dipasang di routes/api.php),
        // supaya REST API /api/v1 yang memakai JWT tidak membuat sesi sama sekali.
        $middleware->group('stateful', [
            EncryptCookies::class,
            AddQueuedCookiesToResponse::class,
            StartSession::class,
        ]);

        // Semua /api: isi permintaan harus JSON (pengganti token CSRF; lihat RequireJsonBody).
        $middleware->api(append: [RequireJsonBody::class]);

        // Penjaga role untuk /admin (routes/web.php).
        $middleware->alias(['admin' => EnsureUserIsAdmin::class]);

        // Tamu yang membuka halaman admin diarahkan ke halaman login yang sudah ada.
        $middleware->redirectGuestsTo('/admin/login');

        // Di produksi, hanya host dari ALLOWED_ORIGINS (dan APP_URL) yang dilayani.
        $middleware->trustHosts(
            at: fn (): array => array_map(
                fn (string $origin): string => '^'.preg_quote((string) parse_url($origin, PHP_URL_HOST), '/').'$',
                config('cors.allowed_origins'),
            ),
            subdomains: false,
        );

        // Proxy yang dipercaya diatur di config/trustedproxy.php (TRUST_PROXY di .env).
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Galat untuk /api/* selalu berupa JSON, tidak pernah halaman HTML atau redirect.
        // Bentuknya ditentukan ApiResponse::error(): format lama untuk /api/*, RESTful untuk /api/v1/*.
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request, Throwable $e): bool => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (Throwable $e, Request $request) {
            // Respons yang sudah jadi (mis. dari Form Request lama) dikirim apa adanya.
            if (! $request->is('api/*') || $e instanceof HttpResponseException) {
                return null;
            }

            $errors = null;
            $headers = [];
            if ($e instanceof ValidationException) {
                // 422: validasi gagal. Frontend lama cukup menerima pesan galat pertama.
                $status = 422;
                $errors = $e->errors();
                $message = ApiResponse::isV1($request)
                    ? 'Data yang dikirim tidak valid.'
                    : (string) collect($errors)->flatten()->first();
            } elseif ($e instanceof AuthenticationException) {
                // 401. Di /api/v1 pesannya membedakan: tanpa token, token kedaluwarsa, atau token tidak valid.
                [$status, $message] = [401, ApiResponse::isV1($request) ? JwtFailure::message($request) : 'Silakan masuk terlebih dahulu.'];
            } elseif ($e instanceof NotFoundHttpException) {
                // 404: route tidak ada, atau findOrFail() tidak menemukan datanya.
                $missing = $e->getPrevious() instanceof ModelNotFoundException
                    ? (class_basename($e->getPrevious()->getModel()) === 'Product' ? 'Produk' : 'Data')
                    : null;
                [$status, $message] = [404, $missing !== null ? "{$missing} tidak ditemukan." : 'Alamat API tidak ditemukan.'];
            } elseif ($e instanceof ThrottleRequestsException) {
                // 429: terlalu banyak percobaan; header Retry-After memberi tahu kapan boleh mencoba lagi.
                [$status, $message] = [429, 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.'];
                $headers = $e->getHeaders();
            } elseif ($e instanceof MethodNotAllowedHttpException) {
                [$status, $message] = [405, 'Metode permintaan tidak diizinkan.'];
                $headers = $e->getHeaders();
            } elseif ($e instanceof HttpExceptionInterface) {
                [$status, $message] = [$e->getStatusCode(), $e->getMessage() ?: 'Permintaan tidak dapat diproses.'];
                $headers = $e->getHeaders();
            } else {
                // 500: detail galat hanya masuk log, tidak dikirim ke klien.
                [$status, $message] = [500, 'Terjadi kesalahan pada server.'];
            }

            return ApiResponse::error($request, $status, $message, $errors, $headers);
        });
    })->create();
