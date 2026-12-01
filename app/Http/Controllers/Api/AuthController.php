<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RespondsWithJson;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Validator;

/** Pendaftaran, login, logout, dan data akun yang sedang masuk (sesi Laravel). */
class AuthController extends Controller
{
    use RespondsWithJson;

    private const LOGIN_WINDOW_SECONDS = 15 * 60;

    /** POST /api/test/register */
    public function register(Request $request): JsonResponse
    {
        $input = [
            'nama' => trim($this->text($request, 'nama')),
            'email' => $this->normalizeEmail($this->text($request, 'email')),
            'password' => $this->text($request, 'password'),
        ];

        $valid = Validator::make($input, [
            'nama' => ['required', 'string', 'min:2', 'max:60'],
            'email' => ['required', 'string', 'max:254', 'email'],
            'password' => ['required', 'string', 'min:8', 'max:128'],
        ])->passes();
        if (! $valid) {
            return $this->error(400, 'Data pendaftaran tidak valid.');
        }

        if (! $this->allowAttempt('register-ip:'.$request->ip(), 20, 60 * 60)) {
            return $this->error(429, 'Terlalu banyak pendaftaran. Coba lagi nanti.');
        }

        if (User::where('email', $input['email'])->exists()) {
            return $this->emailTaken();
        }

        try {
            // Password otomatis di-hash oleh cast 'hashed' pada model User.
            $user = User::create($input);
        } catch (UniqueConstraintViolationException) {
            return $this->emailTaken();
        }

        return $this->success(['user' => $user->toApi()], 201);
    }

    /** POST /api/test/login */
    public function login(Request $request): JsonResponse
    {
        $email = $this->normalizeEmail($this->text($request, 'email'));
        $password = $this->text($request, 'password');

        if (! $this->allowAttempt('login-email:'.sha1($email), 10, self::LOGIN_WINDOW_SECONDS)
            || ! $this->allowAttempt('login-ip:'.$request->ip(), 100, self::LOGIN_WINDOW_SECONDS)) {
            return $this->error(429, 'Terlalu banyak percobaan masuk. Coba lagi nanti.');
        }

        $user = User::where('email', $email)->first();
        if ($user === null) {
            // Tetap menghitung hash supaya waktu respons tidak membocorkan apakah email terdaftar.
            Hash::make($password);

            return $this->error(401, 'Email atau password salah.');
        }
        if (! Hash::check($password, $user->password)) {
            return $this->error(401, 'Email atau password salah.');
        }

        RateLimiter::clear('login-email:'.sha1($email));
        Auth::login($user);
        $request->session()->regenerate();

        return $this->success(['user' => $user->toApi()]);
    }

    /** POST /api/test/logout */
    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return $this->success();
    }

    /** GET /api/test/me — akun yang sedang masuk, atau null untuk tamu. */
    public function me(Request $request): JsonResponse
    {
        return $this->success(['user' => $request->user()?->toApi()]);
    }

    private function emailTaken(): JsonResponse
    {
        return $this->error(409, 'Email sudah terdaftar. Gunakan email lain atau masuk.');
    }

    /** Mencatat satu percobaan; false bila jatahnya sudah habis. */
    private function allowAttempt(string $key, int $maxAttempts, int $windowSeconds): bool
    {
        if (RateLimiter::tooManyAttempts($key, $maxAttempts)) {
            return false;
        }
        RateLimiter::hit($key, $windowSeconds);

        return true;
    }

    private function text(Request $request, string $name): string
    {
        $value = $request->input($name);

        return is_string($value) ? $value : '';
    }

    private function normalizeEmail(string $email): string
    {
        return mb_strtolower(trim($email));
    }
}
