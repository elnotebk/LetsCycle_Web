<?php

namespace App\Support;

use Illuminate\Http\Request;
use PHPOpenSourceSaver\JWTAuth\Exceptions\JWTException;
use PHPOpenSourceSaver\JWTAuth\Exceptions\TokenExpiredException;
use PHPOpenSourceSaver\JWTAuth\Facades\JWTAuth;

/**
 * Menentukan pesan 401 untuk REST API: guard JWT hanya melapor "tidak terautentikasi",
 * jadi di sini token diperiksa ulang untuk mencari tahu penyebabnya.
 */
final class JwtFailure
{
    public static function message(Request $request): string
    {
        $parser = JWTAuth::parser()->setRequest($request);
        if (! $parser->hasToken()) {
            return 'Unauthenticated.';
        }

        try {
            JWTAuth::setRequest($request)->parseToken()->getPayload();
        } catch (TokenExpiredException) {
            return 'Token has expired.';
        } catch (JWTException) {
            // Tanda tangan salah, format rusak, atau token sudah di-logout (blacklist).
            return 'Token is invalid.';
        }

        // Token sah tetapi penggunanya tidak ada lagi (mis. akun dihapus).
        return 'Unauthenticated.';
    }
}
