/** Seeded RNG (mulberry32) and 2D simplex noise with fractal sum. Deterministic per seed. */
export function rng(seed: number) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashSeed(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** Cheap integer hash of a tile position: stable per-tile randomness without storing anything. */
export function hash2(x: number, y: number, seed: number): number {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
const GRAD = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
export class Simplex {
    private perm = new Uint8Array(512);
    constructor(seed: number) {
        const r = rng(seed), p = new Uint8Array(256);
        for (let i = 0; i < 256; i++) p[i] = i;
        for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
        for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    }
    noise(x: number, y: number): number {
        const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * G2;
        const x0 = x - (i - t), y0 = y - (j - t), i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
        const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
        const ii = i & 255, jj = j & 255, P = this.perm;
        let n = 0;
        let t0 = 0.5 - x0 * x0 - y0 * y0; if (t0 > 0) { const g = GRAD[P[ii + P[jj]] & 7]; t0 *= t0; n += t0 * t0 * (g[0] * x0 + g[1] * y0); }
        let t1 = 0.5 - x1 * x1 - y1 * y1; if (t1 > 0) { const g = GRAD[P[ii + i1 + P[jj + j1]] & 7]; t1 *= t1; n += t1 * t1 * (g[0] * x1 + g[1] * y1); }
        let t2 = 0.5 - x2 * x2 - y2 * y2; if (t2 > 0) { const g = GRAD[P[ii + 1 + P[jj + 1]] & 7]; t2 *= t2; n += t2 * t2 * (g[0] * x2 + g[1] * y2); }
        return 70 * n; // about -1..1
    }
    /** Fractal Brownian motion: octaves of noise, each twice the frequency and half the amplitude. */
    fbm(x: number, y: number, oct = 4): number { let a = 1, f = 1, s = 0, n = 0; for (let o = 0; o < oct; o++) { s += a * this.noise(x * f, y * f); n += a; a *= 0.5; f *= 2; } return s / n; }
}
