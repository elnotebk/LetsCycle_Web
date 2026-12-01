<?php

namespace App\Http\Requests\V1;

use Illuminate\Foundation\Http\FormRequest;

/** POST /api/v1/auth/register. Field `password_confirmation` harus sama dengan `password`. */
class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $email = $this->input('email');

        $this->merge(['email' => is_string($email) ? mb_strtolower(trim($email)) : $email]);
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'string', 'email', 'max:254', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'max:128', 'confirmed'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'required' => ':attribute wajib diisi.',
            'string' => ':attribute harus berupa teks.',
            'email' => ':attribute harus berupa alamat email yang valid.',
            'unique' => ':attribute sudah terdaftar.',
            'confirmed' => 'Konfirmasi password tidak sama.',
            'name.max' => ':attribute maksimal :max karakter.',
            'email.max' => ':attribute maksimal :max karakter.',
            'password.min' => ':attribute minimal :min karakter.',
            'password.max' => ':attribute maksimal :max karakter.',
        ];
    }

    /** @return array<string, string> */
    public function attributes(): array
    {
        return ['name' => 'Nama', 'email' => 'Email', 'password' => 'Password'];
    }
}
