<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RespondsWithJson;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\AddToCartRequest;
use App\Http\Requests\Api\RemoveFromCartRequest;
use App\Models\CartItem;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Keranjang belanja milik pengguna yang sedang masuk. Input divalidasi oleh Form Request. */
class CartController extends Controller
{
    use RespondsWithJson;

    /** GET /api/cart */
    public function index(Request $request): JsonResponse
    {
        return $this->cartResponse($request->user());
    }

    /** POST /api/cart/add — menambah produk (satu unit, atau sejumlah `qty` bila dikirim). */
    public function add(AddToCartRequest $request): JsonResponse
    {
        $user = $request->user();
        $qty = $request->validated('qty', 1);

        $item = CartItem::firstOrCreate(
            ['user_id' => $user->id, 'product_id' => $request->validated('productId')],
            ['qty' => 0],
        );
        if ($item->qty + $qty > CartItem::MAX_QTY) {
            return $this->error(409, 'Jumlah produk di keranjang sudah maksimal.');
        }
        $item->increment('qty', $qty);

        return $this->cartResponse($user);
    }

    /** POST /api/cart/remove — menghapus produk dari keranjang. */
    public function remove(RemoveFromCartRequest $request): JsonResponse
    {
        $user = $request->user();
        CartItem::where('user_id', $user->id)
            ->where('product_id', $request->validated('productId'))
            ->delete();

        return $this->cartResponse($user);
    }

    private function cartResponse(User $user): JsonResponse
    {
        $items = $user->cartItems()
            ->orderBy('id')
            ->get()
            ->map(fn (CartItem $item) => ['productId' => (int) $item->product_id, 'quantity' => (int) $item->qty])
            ->values();

        return $this->success(['cart' => ['items' => $items]]);
    }
}
