const COUNT_MS = 900;
const STEP_MS = 70;

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Kartu muncul bergantian. Animasinya di CSS (.lc-rise), jadi kartu tetap terlihat bila animasi tidak berjalan. */
export function rise(...elements) {
    elements.forEach((element, index) => {
        element.classList.add("lc-rise");
        element.style.animationDelay = `${index * STEP_MS}ms`;
    });
}

/** Angka menghitung naik. Nilai akhir ditulis lebih dulu dan dipastikan lagi di akhir. */
export function countUp(element, value, format = String) {
    element.textContent = format(value);
    if (!value || reducedMotion()) return;
    const start = performance.now();
    let done = false;
    const step = (now) => {
        if (done) return;
        const progress = Math.min(Math.max(now - start, 0) / COUNT_MS, 1);
        element.textContent = format(value * (1 - (1 - progress) ** 3));
        if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    window.setTimeout(() => { // tab di latar menghentikan requestAnimationFrame
        done = true;
        element.textContent = format(value);
    }, COUNT_MS + 50);
}
