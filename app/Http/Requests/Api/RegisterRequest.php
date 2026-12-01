<?php

namespace App\Http\Requests\Api;

use Illuminate\Contracts\Validation\Validator;

/** POST /api/test/register */
class RegisterRequest extends LegacyApiRequest
{
    protected function prepareForValidation(): void
    {
        $nama = $this->input('nama');
        $email = $this->input('email');

        $this->merge([
            'nama' => is_string($nama) ? trim($nama) : $nama,
            'email' => is_string($email) ? mb_strtolower(trim($email)) : $email,
        ]);
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'nama' => ['required', 'string', 'min:2', 'max:60'],
            'email' => ['required', 'string', 'max:254', 'email'],
            'password' => ['required', 'string', 'min:8', 'max:128'],
        ];
    }

    protected function failure(Validator $validator): array
    {
        return [400, 'Data pendaftaran tidak valid.'];
    }
}
