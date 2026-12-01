<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RespondsWithJson;
use App\Http\Controllers\Controller;
use App\Models\CartItem;
use App\Models\Product;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Keranjang belanja milik pengguna yang sedang masuk. */
class CartController extends Controller
{
    use RespondsWithJson;

    /** GET /api/cart */
    public function index(Request $request): JsonResponse
    {
        return $this->cartResponse($request->user());
    }

    /** POST /api/cart/add — menambah satu unit produk. */
    public function add(Request $request): JsonResponse
    {
        $user = $request->user();
        $product = Product::find($this->productId($request));
        if ($product === null) {
            return $this->error(404, 'Produk tidak ditemukan.');
        }

        $item = CartItem::firstOrCreate(
            ['user_id' => $user->id, 'product_id' => $product->id],
            ['qty' => 0],
        );
        if ($item->qty >= CartItem::MAX_QTY) {
            return $this->error(409, 'Jumlah produk di keranjang sudah maksimal.');
        }
        $item->increment('qty');

        return $this->cartResponse($user);
    }

    /** POST /api/cart/remove — menghapus produk dari keranjang. */
    public function remove(Request $request): JsonResponse
    {
        $user = $request->user();
        CartItem::where('user_id', $user->id)
            ->where('product_id', $this->productId($request))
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

    private function productId(Request $request): int
    {
        $productId = $request->json('productId');
        if (! is_int($productId)) {
            $this->fail(400, 'Produk tidak valid.');
        }

        return $productId;
    }
}
