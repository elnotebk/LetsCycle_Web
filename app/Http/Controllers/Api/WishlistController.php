<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RespondsWithJson;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ToggleWishlistRequest;
use App\Models\User;
use App\Models\Wishlist;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Daftar favorit milik pengguna yang sedang masuk. Input divalidasi oleh Form Request. */
class WishlistController extends Controller
{
    use RespondsWithJson;

    /** GET /api/wishlist */
    public function index(Request $request): JsonResponse
    {
        return $this->wishlistResponse($request->user());
    }

    /** POST /api/wishlist/toggle — menambah produk ke favorit, atau menghapusnya bila sudah ada. */
    public function toggle(ToggleWishlistRequest $request): JsonResponse
    {
        $user = $request->user();
        $productId = $request->validated('productId');

        $existing = Wishlist::where('user_id', $user->id)->where('product_id', $productId)->first();
        if ($existing !== null) {
            $existing->delete();
        } else {
            Wishlist::create(['user_id' => $user->id, 'product_id' => $productId]);
        }

        return $this->wishlistResponse($user);
    }

    private function wishlistResponse(User $user): JsonResponse
    {
        $productIds = $user->wishlists()
            ->orderBy('id')
            ->pluck('product_id')
            ->map(fn ($id) => (int) $id)
            ->values();

        return $this->success(['wishlist' => ['productIds' => $productIds]]);
    }
}
