<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProductRequest;
use App\Http\Requests\UpdateProductRequest;
use App\Models\Product;
use Illuminate\Http\RedirectResponse;
use Illuminate\View\View;

/**
 * Kelola Produk (CRUD) berbentuk halaman HTML.
 * Tabel products dibaca halaman Marketplace lewat GET /api/products, jadi perubahan di sini
 * langsung terlihat di sana. Validasi ada di StoreProductRequest dan UpdateProductRequest:
 * bila gagal, Laravel otomatis kembali ke form dengan pesan error dan input lama (old()).
 */
class ProductController extends Controller
{
    /** GET /admin/products — Read: daftar semua produk. */
    public function index(): View
    {
        return view('admin.products.index', [
            'products' => Product::orderBy('id')->get(),
        ]);
    }

    /** GET /admin/products/create — form tambah produk. */
    public function create(): View
    {
        return view('admin.products.create', [
            'product' => new Product(),
            'categories' => $this->categories(),
        ]);
    }

    /** POST /admin/products — Create: simpan produk baru. */
    public function store(StoreProductRequest $request): RedirectResponse
    {
        $product = Product::create($request->productAttributes());

        return redirect()
            ->route('admin.products.index')
            ->with('success', "Produk \"{$product->nama}\" berhasil ditambahkan.");
    }

    /** GET /admin/products/{id}/edit — form ubah produk. */
    public function edit(string $id): View
    {
        return view('admin.products.edit', [
            'product' => Product::findOrFail($id),
            'categories' => $this->categories(),
        ]);
    }

    /** PUT/PATCH /admin/products/{id} — Update: simpan perubahan produk. */
    public function update(UpdateProductRequest $request, string $id): RedirectResponse
    {
        $product = Product::findOrFail($id);
        $product->update($request->productAttributes($product));

        return redirect()
            ->route('admin.products.index')
            ->with('success', "Produk \"{$product->nama}\" berhasil diperbarui.");
    }

    /** DELETE /admin/products/{id} — Delete: hapus produk (keranjang dan wishlist terkait ikut terhapus oleh foreign key). */
    public function destroy(string $id): RedirectResponse
    {
        $product = Product::findOrFail($id);
        $product->delete();

        return redirect()
            ->route('admin.products.index')
            ->with('success', "Produk \"{$product->nama}\" berhasil dihapus.");
    }

    /** Kategori yang sudah dipakai, sebagai saran pada kolom kategori. */
    private function categories(): array
    {
        return Product::query()->distinct()->orderBy('kategori')->pluck('kategori')->all();
    }
}
