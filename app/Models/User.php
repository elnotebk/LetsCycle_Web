<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

/** Akun pengguna LetCycle (kolom `nama` menggantikan `name` bawaan Laravel). */
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    protected $fillable = [
        'nama',
        'email',
        'password',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            // 'hashed' membuat password otomatis di-hash saat disimpan.
            'password' => 'hashed',
        ];
    }

    /** Item keranjang milik pengguna ini. */
    public function cartItems(): HasMany
    {
        return $this->hasMany(CartItem::class);
    }

    /** Produk favorit milik pengguna ini. */
    public function wishlists(): HasMany
    {
        return $this->hasMany(Wishlist::class);
    }

    /** Data yang boleh dilihat frontend (tanpa password). */
    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'nama' => $this->nama,
            'email' => $this->email,
            'dibuat' => $this->created_at?->utc()->format('Y-m-d\TH:i:s\Z'),
        ];
    }
}
