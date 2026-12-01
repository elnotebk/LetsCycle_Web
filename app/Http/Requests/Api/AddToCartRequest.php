<?php

namespace App\Http\Requests\Api;

use App\Models\CartItem;
use Illuminate\Contracts\Validation\Validator;

/** POST /api/cart/add — productId wajib ada; qty (jumlah yang ditambah) opsional, minimal 1. */
class AddToCartRequest extends ProductIdRequest
{
    protected bool $mustExist = true;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return parent::rules() + [
            'qty' => ['sometimes', 'integer:strict', 'min:1', 'max:'.CartItem::MAX_QTY],
        ];
    }

    protected function failure(Validator $validator): array
    {
        if (isset($validator->failed()['qty'])) {
            return [400, 'Jumlah harus bilangan bulat antara 1 dan '.CartItem::MAX_QTY.'.'];
        }

        return parent::failure($validator);
    }
}
