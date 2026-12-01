<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RespondsWithJson;
use App\Http\Controllers\Controller;
use App\Models\Location;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Endpoint publik lokasi penukaran sampah. */
class LocationController extends Controller
{
    use RespondsWithJson;

    /** GET /api/locations?q=&kota= */
    public function index(Request $request): JsonResponse
    {
        $locations = Location::search($this->text($request, 'q'), $this->text($request, 'kota'))
            ->orderBy('id')
            ->get()
            ->map(fn (Location $location) => $location->toApi())
            ->values();

        return $this->success(['locations' => $locations]);
    }

    /** GET /api/locations/cities */
    public function cities(): JsonResponse
    {
        $cities = Location::query()
            ->distinct()
            ->orderByRaw('LOWER(kota)')
            ->pluck('kota')
            ->values();

        return $this->success(['cities' => $cities]);
    }

    private function text(Request $request, string $name): string
    {
        $value = $request->query($name);

        return is_string($value) ? $value : '';
    }
}
