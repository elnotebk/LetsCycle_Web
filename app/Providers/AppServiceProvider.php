<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Login API: 5 percobaan per menit untuk pasangan email + alamat IP (melawan tebak password),
        // dan 20 per menit per alamat IP (melawan tebak banyak email). Lewat batas → 429.
        RateLimiter::for('jwt-login', fn (Request $request) => [
            Limit::perMinute(5)->by(mb_strtolower((string) $request->input('email')).'|'.$request->ip()),
            Limit::perMinute(20)->by('ip:'.$request->ip()),
        ]);

        // Pendaftaran API: 10 akun per jam per alamat IP.
        RateLimiter::for('jwt-register', fn (Request $request) => Limit::perHour(10)->by($request->ip()));
    }
}
