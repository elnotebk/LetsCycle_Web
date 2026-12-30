<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\View\View;

/**
 * Login khusus halaman Kelola Produk (sesi Laravel, guard web).
 *
 * Akun pengguna web kini dikelola Supabase Auth, sehingga login.html tidak lagi
 * membuat sesi Laravel. Hanya akun di tabel users dengan role admin yang diterima
 * (contoh: akun demo dari UserSeeder).
 */
class LoginController extends Controller
{
    private const MAX_ATTEMPTS = 5;

    private const DECAY_SECONDS = 60;

    /** GET /admin/login */
    public function create(): View|RedirectResponse
    {
        if (Auth::guard('web')->user()?->isAdmin()) {
            return redirect()->route('admin.products.index');
        }

        return view('admin.login');
    }

    /** POST /admin/login */
    public function store(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email', 'max:254'],
            'password' => ['required', 'string', 'max:128'],
        ], [
            'email.required' => 'Email wajib diisi.',
            'email.email' => 'Format email tidak valid.',
            'email.max' => 'Email maksimal 254 karakter.',
            'password.required' => 'Password wajib diisi.',
            'password.max' => 'Password maksimal 128 karakter.',
        ]);
        $credentials['email'] = Str::lower(trim($credentials['email']));

        $throttleKey = 'admin-login:'.sha1($credentials['email']).'|'.$request->ip();
        if (RateLimiter::tooManyAttempts($throttleKey, self::MAX_ATTEMPTS)) {
            return $this->failed('Terlalu banyak percobaan. Coba lagi dalam '
                .RateLimiter::availableIn($throttleKey).' detik.');
        }

        // Role baru diperiksa setelah password benar, jadi pesannya tidak membocorkan akun orang lain.
        $message = 'Email atau password salah.';
        $isAdmin = function (User $user) use (&$message): bool {
            $message = 'Akun ini bukan akun admin.';

            return $user->isAdmin();
        };
        if (! Auth::guard('web')->attemptWhen($credentials, $isAdmin)) {
            RateLimiter::hit($throttleKey, self::DECAY_SECONDS);

            return $this->failed($message);
        }

        RateLimiter::clear($throttleKey);
        $request->session()->regenerate();

        return redirect()->intended(route('admin.products.index'));
    }

    /** POST /admin/logout */
    public function destroy(Request $request): RedirectResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('admin.login')->with('success', 'Berhasil keluar.');
    }

    private function failed(string $message): RedirectResponse
    {
        return back()->withErrors(['email' => $message])->onlyInput('email');
    }
}
