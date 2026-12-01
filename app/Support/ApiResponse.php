<?php

namespace App\Support;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Tempat tunggal bentuk respons galat API. Ada dua "dialek":
 *
 * - /api/v1/*  (RESTful)   : {"message": "...", "errors": {...}}
 * - /api/*     (frontend lama): {"ok": false, "pesan": "..."}
 *
 * Keduanya dipertahankan supaya JavaScript di public/ tidak perlu diubah.
 */
final class ApiResponse
{
    /** Apakah permintaan ini untuk API RESTful versi 1? */
    public static function isV1(Request $request): bool
    {
        return $request->is('api/v1/*');
    }

    /**
     * @param  array<string, list<string>>|null  $errors  Rincian galat per kolom (hanya untuk v1).
     * @param  array<string, string>  $headers
     */
    public static function error(
        Request $request,
        int $status,
        string $message,
        ?array $errors = null,
        array $headers = [],
    ): JsonResponse {
        if (self::isV1($request)) {
            $payload = ['message' => $message] + ($errors !== null ? ['errors' => $errors] : []);
        } else {
            $payload = ['ok' => false, 'pesan' => $message];
        }

        return response()->json(
            $payload,
            $status,
            $headers + ['Cache-Control' => 'no-store'],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
        );
    }
}
