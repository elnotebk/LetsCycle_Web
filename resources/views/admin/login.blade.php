@extends('layouts.app')

@section('title', 'Masuk Admin')

@php
    $field = 'mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-[14px] text-ink placeholder:text-muted focus:border-primary';
    $label = 'block text-[13px] font-bold text-teal';
@endphp

@section('content')
    <div class="mx-auto w-[min(100%,440px)]">
        <h1 class="font-serif text-[32px] font-bold leading-tight text-teal mobile:text-[26px]">Masuk Kelola Produk</h1>
        <p class="mb-6 mt-1 text-[14px] text-muted">Khusus pengelola. Pengguna biasa masuk lewat halaman
            <a class="font-semibold text-primary underline" href="/Dashboard/src/page/login.html">Masuk</a>.</p>

        <form class="grid gap-5 rounded-xl border border-line bg-white p-6 shadow-[0_8px_20px_rgba(38,50,56,0.06)] mobile:p-4"
            method="POST" action="{{ route('admin.login.store') }}" novalidate>
            @csrf

            <div>
                <label class="{{ $label }}" for="email">Email</label>
                <input class="{{ $field }}" id="email" name="email" type="email" value="{{ old('email') }}"
                    autocomplete="username" maxlength="254" required autofocus>
                @error('email') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]" role="alert">{{ $message }}</p> @enderror
            </div>

            <div>
                <label class="{{ $label }}" for="password">Password</label>
                <input class="{{ $field }}" id="password" name="password" type="password"
                    autocomplete="current-password" maxlength="128" required>
                @error('password') <p class="mt-1 text-[12px] font-semibold text-[#B3402E]" role="alert">{{ $message }}</p> @enderror
            </div>

            <button class="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-primary px-5 text-[14px] font-bold text-white transition-colors hover:bg-deep"
                type="submit">Masuk</button>
        </form>
    </div>
@endsection
