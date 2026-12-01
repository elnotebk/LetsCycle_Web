<?php

use App\Http\Middleware\RequireJsonBody;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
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

        // API LetCycle memakai sesi login berbasis cookie, jadi grup 'api'
        // diberi cookie + sesi, dan wajib JSON (pengganti token CSRF; lihat RequireJsonBody).
        $middleware->api(
            prepend: [EncryptCookies::class, AddQueuedCookiesToResponse::class, StartSession::class],
            append: [RequireJsonBody::class],
        );

        // Tamu yang membuka halaman admin diarahkan ke halaman login yang sudah ada.
        $middleware->redirectGuestsTo('/Dashboard/src/page/login.html');

        // Di produksi, hanya host dari ALLOWED_ORIGINS (dan APP_URL) yang dilayani.
        $middleware->trustHosts(
            at: fn (): array => array_map(
                fn (string $origin): string => '^'.preg_quote((string) parse_url($origin, PHP_URL_HOST), '/').'$',
                config('cors.allowed_origins'),
            ),
            subdomains: false,
        );

        if (filter_var(env('TRUST_PROXY', false), FILTER_VALIDATE_BOOLEAN)) {
            $middleware->trustProxies(at: '*');
        }
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Galat untuk /api/* selalu berupa JSON {"ok": false, "pesan": "..."}.
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request, Throwable $e): bool => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (Throwable $e, Request $request) {
            if (! $request->is('api/*') || $e instanceof HttpResponseException) {
                return null;
            }

            $headers = ['Cache-Control' => 'no-store'];
            if ($e instanceof AuthenticationException) {
                [$status, $message] = [401, 'Silakan masuk terlebih dahulu.'];
            } elseif ($e instanceof NotFoundHttpException) {
                [$status, $message] = [404, 'Alamat API tidak ditemukan.'];
            } elseif ($e instanceof MethodNotAllowedHttpException) {
                [$status, $message] = [405, 'Metode permintaan tidak diizinkan.'];
                $headers += $e->getHeaders();
            } elseif ($e instanceof HttpExceptionInterface) {
                [$status, $message] = [$e->getStatusCode(), $e->getMessage() ?: 'Permintaan tidak dapat diproses.'];
                $headers += $e->getHeaders();
            } else {
                [$status, $message] = [500, 'Terjadi kesalahan pada server.'];
            }

            return response()->json(['ok' => false, 'pesan' => $message], $status, $headers, JSON_UNESCAPED_UNICODE);
        });
    })->create();
