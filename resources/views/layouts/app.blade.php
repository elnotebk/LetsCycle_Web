@php
    // Kelas tautan navbar sama dengan navbar Dashboard supaya tampilannya konsisten.
    $navLink = "nav-link relative py-6 text-[15px] font-semibold text-white transition-colors duration-[160ms] aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:bottom-[15px] aria-[current=page]:after:h-px aria-[current=page]:after:rounded-[2px] aria-[current=page]:after:bg-white aria-[current=page]:after:content-[''] mobile:py-[19px] mobile:text-[clamp(9px,2.6vw,12px)] mobile:aria-[current=page]:after:bottom-3";
@endphp
<!DOCTYPE html>
<html lang="id">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#3A7D44">
    <title>@yield('title', 'Kelola Produk') | LetCycle</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Playfair+Display:wght@500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="/assets/css/app.css">
    <script src="/assets/js/admin.js" defer></script>
</head>

<body>
    <header class="sticky top-0 z-20 w-full bg-[linear-gradient(105deg,#1F5C2E,#3A7D44)] text-white shadow-[0_8px_20px_rgba(23,74,41,0.15)]">
        <div class="relative mx-auto grid min-h-[72px] w-[min(100%,1200px)] grid-cols-[1fr_auto_1fr] mobile:grid-cols-[auto_1fr_auto] items-center px-7 mobile:min-h-[60px] mobile:w-full mobile:gap-2.5 mobile:px-[13px]">
            <a class="inline-flex w-fit items-center gap-2 text-[23px] font-extrabold tracking-[-0.8px] text-white mobile:text-[17px] mobile:tracking-[-0.5px]" href="/Dashboard/index.html" aria-label="LetCycle, halaman utama">
                <span>Let<span>Cycle</span></span>
            </a>
            <nav class="flex items-center gap-[38px] mobile:justify-self-center mobile:gap-[clamp(8px,2.8vw,17px)]" aria-label="Navigasi utama">
                <a class="{{ $navLink }}" href="/Dashboard/index.html">Home</a>
                <a class="{{ $navLink }}" href="/Lokasi/index.html">Lokasi Penukaran</a>
                <a class="{{ $navLink }}" href="/Marketplace/index.html">Marketplace</a>
                <a class="{{ $navLink }}" href="{{ route('admin.products.index') }}" aria-current="page">Kelola Produk</a>
            </nav>
            @auth
                <div class="flex items-center gap-3 justify-self-end text-[14px] font-bold">
                    <span class="max-w-[150px] truncate mobile:hidden">{{ auth()->user()->nama }}</span>
                    <form method="POST" action="{{ route('admin.logout') }}">
                        @csrf
                        <button class="min-h-[34px] cursor-pointer rounded-[999px] bg-white px-3.5 text-[13px] font-bold text-deep hover:opacity-[0.84]" type="submit">Keluar</button>
                    </form>
                </div>
            @endauth
        </div>
    </header>

    <main class="mx-auto w-[min(100%,1200px)] px-7 py-10 mobile:px-4 mobile:py-6">
        @if (session('success'))
            <div class="mb-6 rounded-lg border border-line bg-soft px-4 py-3 text-[14px] font-semibold text-deep" role="status">
                {{ session('success') }}
            </div>
        @endif

        @yield('content')
    </main>
</body>

</html>
