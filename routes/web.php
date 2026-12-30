<?php

use App\Http\Controllers\Admin\LoginController;
use App\Http\Controllers\Admin\ProductController;
use Illuminate\Support\Facades\Route;

// Halaman statis (Dashboard, Lokasi, Marketplace) dilayani langsung dari public/.
// Login pengguna web memakai Supabase Auth (lihat public/Dashboard/src/services/AuthService.js).
Route::redirect('/', '/Dashboard/index.html');

Route::prefix('admin')->name('admin.')->group(function (): void {
    // Login khusus pengelola Kelola Produk (sesi Laravel).
    Route::get('login', [LoginController::class, 'create'])->name('login');
    Route::post('login', [LoginController::class, 'store'])->name('login.store');

    Route::post('logout', [LoginController::class, 'destroy'])->middleware('auth')->name('logout');

    // Kelola Produk (CRUD): hanya untuk pengguna dengan role admin.
    Route::middleware(['auth', 'admin'])->group(function (): void {
        Route::redirect('/', '/admin/products');
        Route::resource('products', ProductController::class)->except('show');
    });
});
