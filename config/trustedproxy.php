<?php

/*
 * Reverse proxy yang dipercaya (dibaca middleware TrustProxies milik Laravel). Header X-Forwarded-*
 * dari proxy itu menentukan domain, https, dan alamat IP pengunjung.
 *
 *  TRUST_PROXY kosong  hanya proxy di jaringan privat (127.0.0.1, 10.x, 172.16-31.x, 192.168.x)
 *  TRUST_PROXY=true    semua alamat; hanya bila aplikasi tidak bisa dibuka tanpa lewat proxy
 *  TRUST_PROXY=false   tidak ada
 *  TRUST_PROXY=a,b     alamat IP atau rentang CIDR tertentu, dipisah koma
 */

$setting = env('TRUST_PROXY');

return [
    'proxies' => match (true) {
        $setting === true => '*',
        $setting === false => [],
        blank($setting) => ['PRIVATE_SUBNETS'],
        default => array_map('trim', explode(',', (string) $setting)),
    },
];
