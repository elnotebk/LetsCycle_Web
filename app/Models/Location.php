<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/** Titik penukaran atau penyetoran sampah. */
class Location extends Model
{
    protected $fillable = [
        'nama',
        'alamat',
        'telepon',
        'kota',
        'lat',
        'lng',
    ];

    protected function casts(): array
    {
        return [
            'lat' => 'float',
            'lng' => 'float',
        ];
    }

    /** Memfilter berdasarkan kata kunci (nama atau alamat) dan kota; keduanya opsional. */
    public function scopeSearch(Builder $query, string $keyword, string $city): void
    {
        $keyword = mb_strtolower(trim($keyword));
        $city = mb_strtolower(trim($city));

        if ($keyword !== '') {
            // '!' menjadi karakter escape supaya % dan _ dari pengguna dibaca apa adanya.
            $like = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $keyword).'%';
            $query->where(function (Builder $q) use ($like): void {
                $q->whereRaw("LOWER(nama) LIKE ? ESCAPE '!'", [$like])
                    ->orWhereRaw("LOWER(alamat) LIKE ? ESCAPE '!'", [$like]);
            });
        }

        if ($city !== '') {
            $query->whereRaw('LOWER(kota) = ?', [$city]);
        }
    }

    /** Bentuk JSON yang dipakai frontend Lokasi. */
    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'nama' => $this->nama,
            'alamat' => $this->alamat,
            'telepon' => $this->telepon,
            'kota' => $this->kota,
            'lat' => $this->lat,
            'lng' => $this->lng,
        ];
    }
}
