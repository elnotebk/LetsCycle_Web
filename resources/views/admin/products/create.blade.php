@extends('layouts.app')

@section('title', 'Tambah Produk')

@section('content')
    <h1 class="mb-6 font-serif text-[32px] font-bold leading-tight text-teal mobile:text-[26px]">Tambah Produk</h1>

    @include('admin.products._form', [
        'action' => route('admin.products.store'),
        'method' => 'POST',
        'submit' => 'Simpan Produk',
    ])
@endsection
