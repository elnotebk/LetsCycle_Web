<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Satu produk di keranjang seorang pengguna, lengkap dengan jumlahnya. */
class CartItem extends Model
{
    /** Jumlah maksimal satu produk di keranjang. */
    public const MAX_QTY = 99;

    protected $fillable = [
        'user_id',
        'product_id',
        'qty',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
