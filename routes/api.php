<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CartController;
use App\Http\Controllers\Api\LocationController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\V1\AuthController as JwtAuthController;
use App\Http\Controllers\Api\WishlistController;
use Illuminate\Support\Facades\Route;

/*
 * Semua route hanya menunjuk ke controller (prefix /api ditambahkan otomatis).
 *
 * Dua keluarga endpoint, dengan cara autentikasi dan format respons berbeda:
 *
 *  /api/...     frontend di public/   sesi + cookie (guard 'web')          {"ok": true, ...} / {"ok": false, "pesan": "..."}
 *  /api/v1/...  REST API              JWT di header Bearer (guard 'api')   {"message": "...", "data": ...} / {"message": "...", "errors": ...}
 */

/*
|--------------------------------------------------------------------------
| Endpoint lama untuk frontend (sesi + cookie)
|--------------------------------------------------------------------------
*/

// Data publik: tidak butuh sesi.
Route::get('locations', [LocationController::class, 'index']);
Route::get('locations/cities', [LocationController::class, 'cities']);
Route::get('products', [ProductController::class, 'catalog']);

// Grup 'stateful' (bootstrap/app.php) menyalakan cookie + sesi untuk route di bawah ini.
Route::middleware('stateful')->group(function (): void {
    Route::prefix('test')->group(function (): void {
        Route::post('register', [AuthController::class, 'register']);
        Route::post('login', [AuthController::class, 'login']);
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('me', [AuthController::class, 'me']);
    });

    // Keranjang dan wishlist: wajib masuk dulu (guard 'web' bawaan).
    Route::middleware('auth')->group(function (): void {
        Route::get('cart', [CartController::class, 'index']);
        Route::post('cart/add', [CartController::class, 'add']);
        Route::post('cart/remove', [CartController::class, 'remove']);

        Route::get('wishlist', [WishlistController::class, 'index']);
        Route::post('wishlist/toggle', [WishlistController::class, 'toggle']);
    });
});

/*
|--------------------------------------------------------------------------
| REST API /api/v1 (JWT, tanpa sesi dan cookie)
|--------------------------------------------------------------------------
*/

Route::prefix('v1')->name('v1.')->group(function (): void {
    // Terbuka, tetapi jumlah percobaannya dibatasi (throttle; lihat AppServiceProvider).
    Route::post('auth/register', [JwtAuthController::class, 'register'])->middleware('throttle:jwt-register');
    Route::post('auth/login', [JwtAuthController::class, 'login'])->middleware('throttle:jwt-login');

    // Protected route: auth:api memeriksa header "Authorization: Bearer <token>".
    // Tanpa token atau token tidak valid → 401 JSON (lihat bootstrap/app.php).
    Route::middleware('auth:api')->group(function (): void {
        Route::get('auth/me', [JwtAuthController::class, 'me']);
        Route::post('auth/logout', [JwtAuthController::class, 'logout']);
        Route::post('auth/refresh', [JwtAuthController::class, 'refresh']);

        // Satu apiResource mendaftarkan 5 route (nama v1.products.*):
        //   GET /api/v1/products          index    GET /api/v1/products/{id}  show
        //   POST /api/v1/products         store    PUT|PATCH /api/v1/products/{id}  update
        //   DELETE /api/v1/products/{id}  destroy
        Route::apiResource('products', ProductController::class);
    });
});
