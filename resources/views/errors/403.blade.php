@extends('layouts.app')

@section('title', 'Akses ditolak')

@section('content')
    <div class="mx-auto w-[min(100%,440px)]">
        <h1 class="font-serif text-[32px] font-bold leading-tight text-teal mobile:text-[26px]">Akses ditolak</h1>
        <p class="mb-6 mt-1 text-[14px] text-muted">{{ $exception->getMessage() ?: 'Kamu tidak punya izin membuka halaman ini.' }}
            Keluar dulu, lalu masuk dengan akun admin.</p>
        <a class="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 text-[14px] font-bold text-white transition-colors hover:bg-deep"
            href="/Dashboard/index.html">Ke halaman utama</a>
    </div>
@endsection
