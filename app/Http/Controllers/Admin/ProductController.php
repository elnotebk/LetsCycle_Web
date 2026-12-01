<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Product;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

/**
 * Kelola Produk (CRUD). Tabel products dibaca halaman Marketplace lewat
 * GET /api/products, jadi perubahan di sini langsung terlihat di sana.
 */
class ProductController extends Controller
{
    /** Read: daftar semua produk. */
    public function index(): View
    {
        return view('admin.products.index', [
            'products' => Product::orderBy('id')->get(),
        ]);
    }

    /** Form tambah produk. */
    public function create(): View
    {
        return view('admin.products.create', [
            'product' => new Product(),
            'categories' => $this->categories(),
        ]);
    }

    /** Create: simpan produk baru. */
    public function store(Request $request): RedirectResponse
    {
        $product = Product::create($this->attributes($request));

        return redirect()
            ->route('admin.products.index')
            ->with('success', "Produk \"{$product->nama}\" berhasil ditambahkan.");
    }

    /** Form ubah produk. */
    public function edit(string $id): View
    {
        return view('admin.products.edit', [
            'product' => Product::findOrFail($id),
            'categories' => $this->categories(),
        ]);
    }

    /** Update: simpan perubahan produk. */
    public function update(Request $request, string $id): RedirectResponse
    {
        $product = Product::findOrFail($id);
        $product->update($this->attributes($request));

        return redirect()
            ->route('admin.products.index')
            ->with('success', "Produk \"{$product->nama}\" berhasil diperbarui.");
    }

    /** Delete: hapus produk (item keranjang dan wishlist terkait ikut terhapus oleh foreign key). */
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

    /**
     * Memvalidasi form lalu mengisi nilai bawaan untuk kolom yang boleh dikosongkan,
     * karena halaman Marketplace mengharapkan semua kolom berisi teks atau angka.
     *
     * @return array<string, mixed>
     */
    private function attributes(Request $request): array
    {
        $data = $request->validate([
            'nama' => ['required', 'string', 'max:255'],
            'kategori' => ['required', 'string', 'max:100'],
            'harga' => ['required', 'integer', 'min:0', 'max:2000000000'],
            'label' => ['nullable', 'string', 'max:255'],
            'kata_kunci' => ['nullable', 'string', 'max:255'],
            'rating' => ['nullable', 'numeric', 'between:0,5'],
            'ulasan' => ['nullable', 'integer', 'min:0', 'max:2000000000'],
            'gambar' => ['required', 'url:http,https', 'max:2048'],
            'gambar_alt' => ['nullable', 'string', 'max:255'],
            'deskripsi' => ['nullable', 'string', 'max:5000'],
        ], $this->messages(), $this->labels());

        return [
            'nama' => $data['nama'],
            'kategori' => mb_strtolower($data['kategori']),
            'harga' => $data['harga'],
            'label' => $data['label'] ?? '',
            'kata_kunci' => $data['kata_kunci'] ?? mb_strtolower($data['nama']),
            'rating' => $data['rating'] ?? 0,
            'ulasan' => $data['ulasan'] ?? 0,
            'gambar' => $data['gambar'],
            'gambar_alt' => $data['gambar_alt'] ?? $data['nama'],
            'deskripsi' => $data['deskripsi'] ?? null,
        ];
    }

    /** @return array<string, string> */
    private function messages(): array
    {
        return [
            'required' => ':attribute wajib diisi.',
            'string' => ':attribute harus berupa teks.',
            'integer' => ':attribute harus berupa bilangan bulat.',
            'numeric' => ':attribute harus berupa angka.',
            'url' => ':attribute harus berupa URL http:// atau https:// yang valid.',
            'max' => ':attribute melebihi batas maksimal (:max).',
            'min' => ':attribute minimal :min.',
            'between' => ':attribute harus di antara :min dan :max.',
        ];
    }

    /** @return array<string, string> */
    private function labels(): array
    {
        return [
            'nama' => 'Nama produk',
            'kategori' => 'Kategori',
            'harga' => 'Harga',
            'label' => 'Label',
            'kata_kunci' => 'Kata kunci',
            'rating' => 'Rating',
            'ulasan' => 'Jumlah ulasan',
            'gambar' => 'URL gambar',
            'gambar_alt' => 'Teks alternatif gambar',
            'deskripsi' => 'Deskripsi',
        ];
    }
}
