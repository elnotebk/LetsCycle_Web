<?php

namespace App\Http\Requests\Api;

/** POST /api/wishlist/toggle — produknya harus ada. */
class ToggleWishlistRequest extends ProductIdRequest
{
    protected bool $mustExist = true;
}
