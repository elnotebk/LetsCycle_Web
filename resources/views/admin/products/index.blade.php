@extends('layouts.app')

@section('title', 'Kelola Produk')

@section('content')
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
            <h1 class="font-serif text-[32px] font-bold leading-tight text-teal mobile:text-[26px]">Kelola Produk</h1>
            <p class="mt-1 text-[14px] text-muted">
                {{ $products->count() }} produk di database. Perubahan langsung tampil di halaman
                <a class="font-semibold text-primary underline" href="/Marketplace/index.html">Marketplace</a>.
            </p>
        </div>
        <a class="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 text-[14px] font-bold text-white transition-colors hover:bg-deep"
            href="{{ route('admin.products.create') }}">+ Tambah Produk</a>
    </div>

    <div class="overflow-x-auto rounded-xl border border-line bg-white shadow-[0_8px_20px_rgba(38,50,56,0.06)]">
        <table class="w-full min-w-[640px] border-collapse text-left text-[14px]">
            <thead class="bg-soft text-[12px] font-bold uppercase tracking-[0.5px] text-teal">
                <tr>
                    <th class="w-16 px-4 py-3">No</th>
                    <th class="px-4 py-3">Nama Produk</th>
                    <th class="px-4 py-3">Kategori</th>
                    <th class="px-4 py-3">Harga</th>
                    <th class="px-4 py-3 text-right">Aksi</th>
                </tr>
            </thead>
            <tbody class="text-ink">
                @forelse ($products as $product)
                    <tr class="border-t border-line align-middle">
                        <td class="px-4 py-3 text-muted">{{ $loop->iteration }}</td>
                        <td class="px-4 py-3 font-semibold">{{ $product->nama }}</td>
                        <td class="px-4 py-3">
                            <span class="rounded-full bg-soft px-2.5 py-1 text-[12px] font-semibold capitalize text-teal">{{ $product->kategori }}</span>
                        </td>
                        <td class="whitespace-nowrap px-4 py-3">Rp {{ number_format($product->harga, 0, ',', '.') }}</td>
                        <td class="px-4 py-3">
                            <div class="flex items-center justify-end gap-2">
                                <a class="inline-flex min-h-[36px] items-center rounded-md border border-primary px-3 text-[13px] font-bold text-primary transition-colors hover:bg-soft"
                                    href="{{ route('admin.products.edit', $product->id) }}">Edit</a>
                                <form method="POST" action="{{ route('admin.products.destroy', $product->id) }}"
                                    data-confirm="Hapus produk &quot;{{ $product->nama }}&quot;? Tindakan ini tidak bisa dibatalkan.">
                                    @csrf
                                    @method('DELETE')
                                    <button class="inline-flex min-h-[36px] cursor-pointer items-center rounded-md border border-[#B3402E] px-3 text-[13px] font-bold text-[#B3402E] transition-colors hover:bg-[#B3402E] hover:text-white" type="submit">Hapus</button>
                                </form>
                            </div>
                        </td>
                    </tr>
                @empty
                    <tr class="border-t border-line">
                        <td class="px-4 py-10 text-center text-muted" colspan="5">Belum ada produk. Klik "+ Tambah Produk" untuk menambahkan.</td>
                    </tr>
                @endforelse
            </tbody>
        </table>
    </div>
@endsection
