<?php

/*
 * CORS untuk API LetCycle. Frontend biasanya satu asal dengan API (port 3000),
 * tetapi VS Code Live Server (port 5500/5501) memanggil API di port 3000 dengan cookie.
 * Di mode lokal, http://localhost, 127.0.0.1, dan [::1] di port mana pun diizinkan;
 * di produksi hanya asal yang tercantum di ALLOWED_ORIGINS.
 */

return [

    'paths' => ['api/*'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => array_values(array_filter(array_map(
        static fn (string $origin): string => strtolower(rtrim(trim($origin), '/')),
        explode(',', (string) env('ALLOWED_ORIGINS', '')),
    ))),

    'allowed_origins_patterns' => env('APP_ENV') === 'production'
        ? []
        : ['#^http://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$#'],

    'allowed_headers' => ['Accept', 'Content-Type', 'Authorization'],

    'exposed_headers' => [],

    'max_age' => 600,

    'supports_credentials' => true,

];
