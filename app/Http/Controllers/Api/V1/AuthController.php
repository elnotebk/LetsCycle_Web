<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\V1\LoginRequest;
use App\Http\Requests\V1\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use PHPOpenSourceSaver\JWTAuth\JWTGuard;

/**
 * Autentikasi REST API dengan JWT (guard 'api'). Berbeda dari Api\AuthController yang memakai
 * sesi + cookie untuk frontend. Klien menyimpan token dari login lalu mengirimkannya di setiap
 * request lewat header `Authorization: Bearer <token>`. Proteksi route (auth:api) dan pembatasan
 * percobaan (throttle) dipasang di routes/api.php.
 */
class AuthController extends Controller
{
    /** POST /api/v1/auth/register — daftar akun baru; 201 + token (langsung login). */
    public function register(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();

        // Password otomatis di-hash oleh cast 'hashed' pada model User.
        $user = User::create([
            'nama' => $data['name'],
            'email' => $data['email'],
            'password' => $data['password'],
        ]);

        return $this->tokenResponse($this->guard()->login($user), $user, 201);
    }

    /** POST /api/v1/auth/login — 200 + token, atau 401 bila email/password salah. */
    public function login(LoginRequest $request): JsonResponse
    {
        ['email' => $email, 'password' => $password] = $request->validated();

        $user = User::where('email', $email)->first();
        if ($user === null) {
            // Tetap menghitung hash supaya waktu respons tidak membocorkan apakah email terdaftar.
            Hash::make($password);
        }

        // Pesan yang sama untuk email tidak terdaftar maupun password salah.
        if ($user === null || ! Hash::check($password, $user->password)) {
            return response()->json(['message' => 'Email atau password salah.'], 401);
        }

        return $this->tokenResponse($this->guard()->login($user), $user);
    }

    /** GET /api/v1/auth/me — data pengguna pemilik token. */
    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'message' => 'Data pengguna berhasil diambil.',
            'data' => (new UserResource($request->user()))->resolve($request),
        ]);
    }

    /** POST /api/v1/auth/logout — token dimasukkan ke blacklist, jadi tidak bisa dipakai lagi. */
    public function logout(): JsonResponse
    {
        $this->guard()->logout();

        return response()->json(['message' => 'Berhasil keluar. Token tidak berlaku lagi.']);
    }

    /** POST /api/v1/auth/refresh — tukar token yang masih valid dengan token baru; token lama diblacklist. */
    public function refresh(Request $request): JsonResponse
    {
        return $this->tokenResponse($this->guard()->refresh(), $request->user());
    }

    private function guard(): JWTGuard
    {
        /** @var JWTGuard */
        return auth('api');
    }

    private function tokenResponse(string $token, User $user, int $status = 200): JsonResponse
    {
        return response()->json([
            'access_token' => $token,
            'token_type' => 'bearer',
            'expires_in' => $this->guard()->factory()->getTTL() * 60, // detik
            'user' => (new UserResource($user))->resolve(),
        ], $status, ['Cache-Control' => 'no-store']);
    }
}
