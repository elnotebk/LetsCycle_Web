<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CartController;
use App\Http\Controllers\Api\LocationController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\WishlistController;
use Illuminate\Support\Facades\Route;

/*
 * Semua route hanya menunjuk ke controller (prefix /api ditambahkan otomatis).
 *
 * Ada dua keluarga endpoint dengan format respons berbeda:
 *  - /api/...     dipakai frontend di public/  → {"ok": true, ...} atau {"ok": false, "pesan": "..."}
 *  - /api/v1/...  API RESTful                  → {"message": "...", "data": ...} atau {"message": "...", "errors": ...}
 */

// Akun dan sesi login.
Route::prefix('test')->group(function (): void {
    Route::post('register', [AuthController::class, 'register']);
    Route::post('login', [AuthController::class, 'login']);
    Route::post('logout', [AuthController::class, 'logout']);
    Route::get('me', [AuthController::class, 'me']);
});

// Data publik untuk frontend.
Route::get('locations', [LocationController::class, 'index']);
Route::get('locations/cities', [LocationController::class, 'cities']);
Route::get('products', [ProductController::class, 'catalog']);

// Keranjang dan wishlist: wajib masuk dulu.
Route::middleware('auth')->group(function (): void {
    Route::get('cart', [CartController::class, 'index']);
    Route::post('cart/add', [CartController::class, 'add']);
    Route::post('cart/remove', [CartController::class, 'remove']);

    Route::get('wishlist', [WishlistController::class, 'index']);
    Route::post('wishlist/toggle', [WishlistController::class, 'toggle']);
});

// API RESTful produk. Satu apiResource ini mendaftarkan 5 route:
//   GET /api/v1/products          index    GET /api/v1/products/{id}  show
//   POST /api/v1/products         store    PUT|PATCH /api/v1/products/{id}  update
//   DELETE /api/v1/products/{id}  destroy
// GET terbuka untuk umum; POST/PUT/PATCH/DELETE butuh login (lihat middleware() di ProductController).
Route::name('v1.')->group(function (): void {
    Route::apiResource('v1/products', ProductController::class);
});
