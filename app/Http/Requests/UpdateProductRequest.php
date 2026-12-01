<?php

namespace App\Http\Requests;

/**
 * Validasi saat mengubah produk.
 * PUT mengirim data lengkap (kolom wajib tetap wajib); PATCH boleh hanya mengirim
 * kolom yang berubah, sehingga setiap aturan diberi 'sometimes'.
 */
class UpdateProductRequest extends ProductRequest
{
    public function rules(): array
    {
        $rules = parent::rules();

        if ($this->isMethod('PATCH')) {
            foreach ($rules as $field => $fieldRules) {
                $rules[$field] = ['sometimes', ...$fieldRules];
            }
        }

        return $rules;
    }
}
