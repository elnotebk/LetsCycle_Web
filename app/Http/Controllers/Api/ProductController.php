<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RespondsWithJson;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProductRequest;
use App\Http\Requests\UpdateProductRequest;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

/**
 * Produk lewat API.
 *
 * - catalog(): GET /api/products — katalog untuk halaman Marketplace; format lama {"ok", "products"}.
 * - sisanya: API RESTful /api/v1/products; format {"message", "data"} dan galat {"message", "errors"}.
 *
 * Membaca (GET) terbuka untuk umum; menambah, mengubah, dan menghapus butuh login.
 */
class ProductController extends Controller implements HasMiddleware
{
    use RespondsWithJson;

    public static function middleware(): array
    {
        return [new Middleware('auth', except: ['catalog', 'index', 'show'])];
    }

    /** GET /api/products — dipakai frontend Marketplace (format lama). */
    public function catalog(): JsonResponse
    {
        $products = Product::orderBy('id')
            ->get()
            ->map(fn (Product $product) => $product->toApi())
            ->values();

        return $this->success(['products' => $products]);
    }

    /** GET /api/v1/products?kategori=&q= — semua produk, 200. */
    public function index(Request $request): JsonResponse
    {
        $products = Product::filter($this->text($request, 'kategori'), $this->text($request, 'q'))
            ->orderBy('id')
            ->get();

        return $this->respond('Daftar produk berhasil diambil.', ProductResource::collection($products)->resolve($request));
    }

    /** POST /api/v1/products — tambah produk, 201 (422 bila validasi gagal). */
    public function store(StoreProductRequest $request): JsonResponse
    {
        $product = Product::create($request->productAttributes());

        return $this->respond('Produk berhasil ditambahkan.', $this->resource($product, $request), 201)
            ->header('Location', route('v1.products.show', $product->id));
    }

    /** GET /api/v1/products/{id} — detail produk, 200 (404 bila tidak ada). */
    public function show(Request $request, string $id): JsonResponse
    {
        $product = Product::findOrFail($id);

        return $this->respond('Detail produk berhasil diambil.', $this->resource($product, $request));
    }

    /** PUT/PATCH /api/v1/products/{id} — ubah produk, 200 (404 / 422). */
    public function update(UpdateProductRequest $request, string $id): JsonResponse
    {
        $product = Product::findOrFail($id);
        $product->update($request->productAttributes($product));

        return $this->respond('Produk berhasil diperbarui.', $this->resource($product, $request));
    }

    /** DELETE /api/v1/products/{id} — hapus produk, 200 (404 bila tidak ada). */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $product = Product::findOrFail($id);
        $product->delete();

        return $this->respond('Produk berhasil dihapus.', $this->resource($product, $request));
    }

    /** @return array<string, mixed> */
    private function resource(Product $product, Request $request): array
    {
        return (new ProductResource($product))->resolve($request);
    }

    /** Respons sukses RESTful: {"message": "...", "data": ...}. */
    private function respond(string $message, mixed $data, int $status = 200): JsonResponse
    {
        return response()->json(
            ['message' => $message, 'data' => $data],
            $status,
            ['Cache-Control' => 'no-store'],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
        );
    }

    private function text(Request $request, string $name): ?string
    {
        $value = $request->query($name);

        return is_string($value) ? $value : null;
    }
}
