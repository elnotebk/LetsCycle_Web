<?php

use App\Http\Controllers\Admin\ProductController;
use Illuminate\Support\Facades\Route;

// Halaman statis (Dashboard, Lokasi, Marketplace) dilayani langsung dari public/.
Route::redirect('/', '/Dashboard/index.html');

// Kelola Produk (CRUD): hanya untuk pengguna yang sudah masuk.
Route::prefix('admin')->name('admin.')->middleware('auth')->group(function (): void {
    Route::redirect('/', '/admin/products');
    Route::resource('products', ProductController::class)->except('show');
});
