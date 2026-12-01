<?php

namespace App\Http\Requests\Api;

/** POST /api/cart/remove — produk yang sudah tidak dijual pun boleh dikeluarkan dari keranjang. */
class RemoveFromCartRequest extends ProductIdRequest
{
}
