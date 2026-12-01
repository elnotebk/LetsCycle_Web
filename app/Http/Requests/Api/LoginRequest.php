<?php

namespace App\Http\Requests\Api;

use Illuminate\Contracts\Validation\Validator;

/** POST /api/test/login */
class LoginRequest extends LegacyApiRequest
{
    protected function prepareForValidation(): void
    {
        $email = $this->input('email');

        $this->merge(['email' => is_string($email) ? mb_strtolower(trim($email)) : $email]);
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'max:254'],
            'password' => ['required', 'string', 'max:128'],
        ];
    }

    protected function failure(Validator $validator): array
    {
        return [400, 'Email dan password wajib diisi.'];
    }
}
