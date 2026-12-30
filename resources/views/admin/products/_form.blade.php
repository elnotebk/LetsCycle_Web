{{--
    Formulir bersama untuk tambah dan ubah produk.
    Variabel: $product (model), $action (URL), $method ('POST' atau 'PUT'), $submit (teks tombol), $categories.
--}}
@php
    $field = 'mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-[14px] text-ink placeholder:text-muted focus:border-primary';
    $label = 'block text-[13px] font-bold text-teal';
    $hint = 'mt-1 text-[12px] text-muted';
@endphp

<form class="grid gap-5 rounded-xl border border-line bg-white p-6 shadow-[0_8px_20px_rgba(38,50,56,0.06)] mobile:p-4"
    method="POST" action="{{ $action }}" novalidate>
    @csrf
    @if ($method !== 'POST')
        @method($method)
    @endif

    @if ($errors->any())
        <div class="rounded-lg border border-[#E5B8B0] bg-[#FBEDEA] px-4 py-3 text-[13px] text-[#8A2E20]" role="alert">
            Data belum bisa disimpan. Periksa kolom yang ditandai di bawah.
        </div>
    @endif

    <div>
        <label class="{{ $label }}" for="nama">Nama produk <span class="text-[#B3402E]">*</span></label>
        <input class="{{ $field }}" id="nama" name="nama" type="text" value="{{ old('nama', $product->nama) }}" maxlength="255" required>
        @error('nama') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
    </div>

    <div class="grid gap-5 sm-down:grid-cols-1 grid-cols-2">
        <div>
            <label class="{{ $label }}" for="kategori">Kategori <span class="text-[#B3402E]">*</span></label>
            <input class="{{ $field }}" id="kategori" name="kategori" type="text" list="daftar-kategori"
                value="{{ old('kategori', $product->kategori) }}" maxlength="100" required>
            <datalist id="daftar-kategori">
                @foreach ($categories as $category)
                    <option value="{{ $category }}"></option>
                @endforeach
            </datalist>
            @error('kategori') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
        </div>
        <div>
            <label class="{{ $label }}" for="harga">Harga (Rp) <span class="text-[#B3402E]">*</span></label>
            <input class="{{ $field }}" id="harga" name="harga" type="number" min="0" step="1" inputmode="numeric"
                value="{{ old('harga', $product->harga) }}" required>
            @error('harga') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
        </div>
    </div>

    <div class="grid gap-5 sm-down:grid-cols-1 grid-cols-2">
        <div>
            <label class="{{ $label }}" for="label">Label</label>
            <input class="{{ $field }}" id="label" name="label" type="text" value="{{ old('label', $product->label) }}" maxlength="255">
            <p class="{{ $hint }}">Contoh: Daur Ulang PET.</p>
            @error('label') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
        </div>
        <div>
            <label class="{{ $label }}" for="kata_kunci">Kata kunci pencarian</label>
            <input class="{{ $field }}" id="kata_kunci" name="kata_kunci" type="text" value="{{ old('kata_kunci', $product->kata_kunci) }}" maxlength="255">
            <p class="{{ $hint }}">Dipakai kotak pencarian Marketplace. Kosong = otomatis dari nama.</p>
            @error('kata_kunci') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
        </div>
    </div>

    <div class="grid gap-5 sm-down:grid-cols-1 grid-cols-2">
        <div>
            <label class="{{ $label }}" for="rating">Rating (0-5)</label>
            <input class="{{ $field }}" id="rating" name="rating" type="number" min="0" max="5" step="0.1"
                value="{{ old('rating', $product->exists ? $product->rating : null) }}">
            @error('rating') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
        </div>
        <div>
            <label class="{{ $label }}" for="ulasan">Jumlah ulasan</label>
            <input class="{{ $field }}" id="ulasan" name="ulasan" type="number" min="0" step="1" inputmode="numeric"
                value="{{ old('ulasan', $product->exists ? $product->ulasan : null) }}">
            @error('ulasan') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
        </div>
    </div>

    <div>
        <label class="{{ $label }}" for="gambar">Gambar (path atau URL) <span class="text-[#B3402E]">*</span></label>
        <input class="{{ $field }}" id="gambar" name="gambar" type="text" value="{{ old('gambar', $product->gambar) }}" maxlength="2048" required>
        <p class="{{ $hint }}">Contoh: /images/produk/pot-tanaman.webp, atau URL https. Gambar dari situs lain bisa disimpan, tetapi tidak tampil karena kebijakan keamanan situs.</p>
        @error('gambar') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
    </div>

    <div>
        <label class="{{ $label }}" for="gambar_alt">Teks alternatif gambar</label>
        <input class="{{ $field }}" id="gambar_alt" name="gambar_alt" type="text" value="{{ old('gambar_alt', $product->gambar_alt) }}" maxlength="255">
        <p class="{{ $hint }}">Kosong = otomatis memakai nama produk.</p>
        @error('gambar_alt') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
    </div>

    <div>
        <label class="{{ $label }}" for="deskripsi">Deskripsi</label>
        <textarea class="{{ $field }}" id="deskripsi" name="deskripsi" rows="4" maxlength="5000">{{ old('deskripsi', $product->deskripsi) }}</textarea>
        @error('deskripsi') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]">{{ $message }}</p> @enderror
    </div>

    <div class="flex flex-wrap items-center gap-3">
        <button class="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg bg-primary px-6 text-[14px] font-bold text-white transition-colors hover:bg-deep" type="submit">{{ $submit }}</button>
        <a class="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-line px-6 text-[14px] font-bold text-teal transition-colors hover:bg-soft"
            href="{{ route('admin.products.index') }}">Batal</a>
    </div>
</form>
