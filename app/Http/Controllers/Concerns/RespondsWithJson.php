<?php

namespace App\Http\Controllers\Concerns;

use Illuminate\Http\JsonResponse;

/** Bentuk respons API LetCycle: {"ok": true, ...} atau {"ok": false, "pesan": "..."}. */
trait RespondsWithJson
{
    /** @param array<string, mixed> $data */
    protected function success(array $data = [], int $status = 200): JsonResponse
    {
        return $this->json(['ok' => true] + $data, $status);
    }

    protected function error(int $status, string $message): JsonResponse
    {
        return $this->json(['ok' => false, 'pesan' => $message], $status);
    }

    /** Menghentikan proses dan langsung mengirim respons galat. */
    protected function fail(int $status, string $message): never
    {
        abort($this->error($status, $message));
    }

    /** @param array<string, mixed> $payload */
    private function json(array $payload, int $status): JsonResponse
    {
        return response()->json(
            $payload,
            $status,
            ['Cache-Control' => 'no-store'],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
        );
    }
}
