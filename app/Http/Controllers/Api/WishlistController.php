<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RespondsWithJson;
use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\User;
use App\Models\Wishlist;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Daftar favorit milik pengguna yang sedang masuk. */
class WishlistController extends Controller
{
    use RespondsWithJson;

    /** GET /api/wishlist */
    public function index(Request $request): JsonResponse
    {
        return $this->wishlistResponse($request->user());
    }

    /** POST /api/wishlist/toggle — menambah produk ke favorit, atau menghapusnya bila sudah ada. */
    public function toggle(Request $request): JsonResponse
    {
        $user = $request->user();
        $productId = $request->json('productId');
        if (! is_int($productId)) {
            return $this->error(400, 'Produk tidak valid.');
        }

        $product = Product::find($productId);
        if ($product === null) {
            return $this->error(404, 'Produk tidak ditemukan.');
        }

        $existing = Wishlist::where('user_id', $user->id)->where('product_id', $product->id)->first();
        if ($existing !== null) {
            $existing->delete();
        } else {
            Wishlist::create(['user_id' => $user->id, 'product_id' => $product->id]);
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
