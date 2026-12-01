<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Produk daur ulang yang dijual di marketplace. */
class Product extends Model
{
    protected $fillable = [
        'nama',
        'kata_kunci',
        'kategori',
        'harga',
        'label',
        'rating',
        'ulasan',
        'gambar',
        'gambar_alt',
        'deskripsi',
    ];

    protected function casts(): array
    {
        return [
            'harga' => 'integer',
            'rating' => 'float',
            'ulasan' => 'integer',
        ];
    }

    /** Filter untuk GET /api/v1/products?kategori=&q= (keduanya opsional). */
    public function scopeFilter(Builder $query, ?string $kategori, ?string $keyword): void
    {
        $kategori = mb_strtolower(trim((string) $kategori));
        $keyword = mb_strtolower(trim((string) $keyword));

        if ($kategori !== '') {
            $query->where('kategori', $kategori);
        }

        if ($keyword !== '') {
            // '!' menjadi karakter escape supaya % dan _ dari pengguna dibaca apa adanya.
            $like = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $keyword).'%';
            $query->where(function (Builder $q) use ($like): void {
                $q->whereRaw("LOWER(nama) LIKE ? ESCAPE '!'", [$like])
                    ->orWhereRaw("LOWER(kata_kunci) LIKE ? ESCAPE '!'", [$like]);
            });
        }
    }

    public function cartItems(): HasMany
    {
        return $this->hasMany(CartItem::class);
    }

    public function wishlists(): HasMany
    {
        return $this->hasMany(Wishlist::class);
    }

    /** Bentuk JSON yang dipakai frontend Marketplace (camelCase). */
    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'nama' => $this->nama,
            'kataKunci' => $this->kata_kunci,
            'kategori' => $this->kategori,
            'harga' => $this->harga,
            'label' => $this->label,
            'rating' => $this->rating,
            'ulasan' => $this->ulasan,
            'gambar' => $this->gambar,
            'gambarAlt' => $this->gambar_alt,
        ];
    }
}
