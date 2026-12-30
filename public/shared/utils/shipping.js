/**
 * Berat yang dihitung untuk ongkir. Hanya untuk PENJELASAN di form produk; ongkir yang ditagih
 * selalu berasal dari database (shipping_quote dan checkout). Isinya sama dengan src/shared/shipping.ts di mobile.
 */
export const PACKAGE_PRESETS = Object.freeze({
    small: [20, 15, 10],
    medium: [30, 20, 15],
    large: [40, 30, 30],
});

/** Nama kemasan untuk ukuran [p, l, t]; selain ukuran standar adalah "custom". */
export function presetFor(dimensions) {
    return Object.keys(PACKAGE_PRESETS).find((key) => PACKAGE_PRESETS[key].every((size, index) => size === dimensions[index])) ?? "custom";
}

/** max(timbangan, p × l × t ÷ pembagi), dibulatkan ke atas, minimal 1 kg. */
export function chargeableWeight(weightGram, dimensions, divisor) {
    const actualKg = (weightGram ?? 0) / 1000;
    const volumeKg = dimensions ? dimensions.reduce((total, size) => total * size, 1) / divisor : 0;
    return { actualKg, volumeKg, billableKg: Math.max(1, Math.ceil(Math.max(actualKg, volumeKg) - 1e-9)) };
}
