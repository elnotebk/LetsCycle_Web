<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RespondsWithJson;
use App\Http\Controllers\Controller;
use App\Models\Product;
use Illuminate\Http\JsonResponse;

/** Endpoint publik katalog produk untuk halaman Marketplace. */
class ProductController extends Controller
{
    use RespondsWithJson;

    /** GET /api/products */
    public function index(): JsonResponse
    {
        $products = Product::orderBy('id')
            ->get()
            ->map(fn (Product $product) => $product->toApi())
            ->values();

        return $this->success(['products' => $products]);
    }
}
