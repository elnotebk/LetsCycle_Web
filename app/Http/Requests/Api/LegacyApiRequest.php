<?php

namespace App\Http\Requests\Api;

use App\Support\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

/**
 * Dasar Form Request untuk endpoint /api/* yang dipakai frontend lama.
 * Saat validasi gagal, responsnya tetap {"ok": false, "pesan": "..."} dengan status
 * yang sama seperti sebelumnya, bukan format 422 bawaan Laravel.
 */
abstract class LegacyApiRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array{0: int, 1: string} Status HTTP dan pesan untuk validasi yang gagal. */
    abstract protected function failure(Validator $validator): array;

    protected function failedValidation(Validator $validator): void
    {
        [$status, $message] = $this->failure($validator);

        throw new HttpResponseException(ApiResponse::error($this, $status, $message));
    }
}
