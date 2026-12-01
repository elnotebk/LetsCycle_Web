<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CartController;
use App\Http\Controllers\Api\LocationController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\WishlistController;
use Illuminate\Support\Facades\Route;

/*
 * API yang dipakai frontend di public/ (prefix /api ditambahkan otomatis).
 * Format respons: {"ok": true, ...} atau {"ok": false, "pesan": "..."}.
 */

// Akun dan sesi login.
Route::prefix('test')->group(function (): void {
    Route::post('register', [AuthController::class, 'register']);
    Route::post('login', [AuthController::class, 'login']);
    Route::post('logout', [AuthController::class, 'logout']);
    Route::get('me', [AuthController::class, 'me']);
});

// Data publik.
Route::get('locations', [LocationController::class, 'index']);
Route::get('locations/cities', [LocationController::class, 'cities']);
Route::get('products', [ProductController::class, 'index']);

// Keranjang dan wishlist: wajib masuk dulu.
Route::middleware('auth')->group(function (): void {
    Route::get('cart', [CartController::class, 'index']);
    Route::post('cart/add', [CartController::class, 'add']);
    Route::post('cart/remove', [CartController::class, 'remove']);

    Route::get('wishlist', [WishlistController::class, 'index']);
    Route::post('wishlist/toggle', [WishlistController::class, 'toggle']);
});
