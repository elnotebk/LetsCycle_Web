<?php

namespace App\Http\Requests;

use App\Models\Product;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Aturan validasi produk yang dipakai bersama oleh halaman Kelola Produk (web)
 * dan API RESTful /api/v1/products. Di web, galat membuat pengguna kembali ke form
 * (dengan old() dan pesan per kolom); di API, galat menjadi JSON 422.
 */
abstract class ProductRequest extends FormRequest
{
    /** Kolom teks pendek: pesan "maksimal N karakter" dibuat otomatis di messages(). */
    private const TEXT_FIELDS = ['nama', 'kategori', 'label', 'kata_kunci', 'gambar', 'gambar_alt', 'deskripsi'];

    public function authorize(): bool
    {
        return true; // Akses dibatasi oleh middleware 'auth' pada route.
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'nama' => ['required', 'string', 'max:100'],
            'kategori' => ['required', 'string', 'max:50'],
            'label' => ['nullable', 'string', 'max:50'],
            'harga' => ['required', 'integer', 'min:0', 'max:2000000000'],
            'deskripsi' => ['nullable', 'string', 'max:5000'],
            'gambar' => ['nullable', 'url:http,https', 'max:2048'],
            'kata_kunci' => ['nullable', 'string', 'max:255'],
            'rating' => ['nullable', 'numeric', 'between:0,5'],
            'ulasan' => ['nullable', 'integer', 'min:0', 'max:2000000000'],
            'gambar_alt' => ['nullable', 'string', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        $messages = [
            'required' => ':attribute wajib diisi.',
            'string' => ':attribute harus berupa teks.',
            'integer' => ':attribute harus berupa bilangan bulat.',
            'numeric' => ':attribute harus berupa angka.',
            'url' => ':attribute harus berupa URL http:// atau https:// yang valid.',
            'max' => ':attribute maksimal :max.',
            'min' => ':attribute minimal :min.',
            'between' => ':attribute harus di antara :min dan :max.',
        ];

        // Untuk kolom teks, "max" berarti jumlah karakter.
        foreach (self::TEXT_FIELDS as $field) {
            $messages["{$field}.max"] = ':attribute maksimal :max karakter.';
        }

        return $messages;
    }

    /** @return array<string, string> */
    public function attributes(): array
    {
        return [
            'nama' => 'Nama produk',
            'kategori' => 'Kategori',
            'label' => 'Label',
            'harga' => 'Harga',
            'deskripsi' => 'Deskripsi',
            'gambar' => 'URL gambar',
            'kata_kunci' => 'Kata kunci',
            'rating' => 'Rating',
            'ulasan' => 'Jumlah ulasan',
            'gambar_alt' => 'Teks alternatif gambar',
        ];
    }

    /**
     * Data tervalidasi yang siap disimpan. Kolom opsional yang kosong diganti nilai bawaan
     * karena halaman Marketplace mengharapkan setiap kolom berisi teks atau angka.
     *
     * Saat membuat produk ($current kosong), semua kolom opsional diisi. Saat mengubah,
     * hanya kolom yang dikirim yang diperbarui, jadi PATCH benar-benar parsial.
     *
     * @return array<string, mixed>
     */
    public function productAttributes(?Product $current = null): array
    {
        $data = $this->validated();
        $nama = (string) ($data['nama'] ?? $current?->nama ?? '');

        $fallbacks = [
            'label' => '',
            'kata_kunci' => mb_strtolower($nama),
            'rating' => 0,
            'ulasan' => 0,
            'gambar' => '',
            'gambar_alt' => $nama,
            'deskripsi' => null,
        ];

        $attributes = [];
        foreach ($data as $field => $value) {
            $attributes[$field] = $value ?? ($fallbacks[$field] ?? $value);
        }
        if (isset($attributes['kategori'])) {
            $attributes['kategori'] = mb_strtolower($attributes['kategori']);
        }

        return $current === null ? $attributes + $fallbacks : $attributes;
    }
}
