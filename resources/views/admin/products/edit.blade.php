@extends('layouts.app')

@section('title', 'Edit Produk')

@section('content')
    <h1 class="mb-6 font-serif text-[32px] font-bold leading-tight text-teal mobile:text-[26px]">Edit Produk</h1>

    @include('admin.products._form', [
        'action' => route('admin.products.update', $product->id),
        'method' => 'PUT',
        'submit' => 'Simpan Perubahan',
    ])
@endsection
