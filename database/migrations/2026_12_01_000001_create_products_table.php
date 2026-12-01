<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Membuat tabel produk marketplace (menggantikan data/products.txt). */
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->string('nama');
            $table->string('kata_kunci')->default('');
            $table->string('kategori');
            $table->unsignedInteger('harga');
            $table->string('label')->default('');
            $table->float('rating')->default(0);
            $table->unsignedInteger('ulasan')->default(0);
            $table->string('gambar', 2048);
            $table->string('gambar_alt')->default('');
            $table->text('deskripsi')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};
