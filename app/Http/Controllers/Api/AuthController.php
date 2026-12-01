<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RespondsWithJson;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\LoginRequest;
use App\Http\Requests\Api\RegisterRequest;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

/** Pendaftaran, login, logout, dan data akun yang sedang masuk (sesi Laravel). */
class AuthController extends Controller
{
    use RespondsWithJson;

    private const LOGIN_WINDOW_SECONDS = 15 * 60;

    /** POST /api/test/register */
    public function register(RegisterRequest $request): JsonResponse
    {
        $input = $request->validated();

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
    public function login(LoginRequest $request): JsonResponse
    {
        ['email' => $email, 'password' => $password] = $request->validated();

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
}
