<?php

namespace App\Http\Requests\Api;

use Illuminate\Contracts\Validation\Validator;

/**
 * Isi permintaan keranjang dan wishlist: {"productId": 1}.
 * productId harus bilangan bulat JSON (bukan teks "1"); bila $mustExist, produknya harus ada di database.
 */
abstract class ProductIdRequest extends LegacyApiRequest
{
    protected bool $mustExist = false;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        $rules = ['bail', 'required', 'integer:strict'];
        if ($this->mustExist) {
            $rules[] = 'exists:products,id';
        }

        return ['productId' => $rules];
    }

    protected function failure(Validator $validator): array
    {
        if (isset($validator->failed()['productId']['Exists'])) {
            return [404, 'Produk tidak ditemukan.'];
        }

        return [400, 'Produk tidak valid.'];
    }
}
