import { Simplex, hash2 } from '../core/noise';
import { CHUNK, Ground } from '../data/defs';

/**
 * Pure, deterministic world generation (runs inside the Web Worker, and on the main thread as a fallback).
 * Climate fields (temperature, moisture, elevation) choose the biome; separate noise fields place
 * ore patches whose richness grows with distance from spawn; decorations depend on biome.
 */
export interface ChunkData {
    cx: number; cy: number;
    ground: Uint8Array;   // Ground per tile
    ore: Uint8Array;      // index into ORES
    amount: Uint32Array;  // ore amount (oil: yield in %)
    decor: Uint8Array;    // DECOR codes
    nests: number[];      // tile indices of alien nests
}

const cache = new Map<number, Simplex[]>();
function fields(seed: number) {
    let f = cache.get(seed);
    if (!f) { f = Array.from({ length: 12 }, (_, i) => new Simplex(seed + i * 7919)); cache.set(seed, f); }
    return f;
}

/** Fixed starter patches next to spawn so every map is playable. [ore, cx, cy, radius] */
const STARTER: [number, number, number, number][] = [[1, 14, -9, 7], [2, -15, -7, 6], [3, 7, 15, 6], [4, -12, 13, 5]];

export function groundAt(seed: number, x: number, y: number): Ground {
    const [T, M, E, D] = fields(seed);
    const d = Math.hypot(x, y);
    if (d < 26) return Ground.Grass;
    const t = T.fbm(x * 0.0035, y * 0.0035, 3), m = M.fbm(x * 0.0045 + 50, y * 0.0045, 3), e = E.fbm(x * 0.006 - 30, y * 0.006, 4);
    const det = D.fbm(x * 0.08, y * 0.08, 2);
    if (e < -0.42) return Ground.DeepWater;
    if (e < -0.3) return Ground.Water;
    if (t > 0.38 && e > 0.18) return det > 0.45 ? Ground.Lava : Ground.Volcanic;
    if (t < -0.36) return Ground.Snow;
    if (t > 0.2 && m < -0.05) return Ground.Desert;
    if (m > 0.3 && e < 0) return det > 0.55 ? Ground.Water : Ground.Swamp;
    if (e > 0.32) return Ground.Rock;
    if (m > 0.1) return Ground.Forest;
    return Ground.Grass;
}

export function genChunk(seed: number, cx: number, cy: number): ChunkData {
    const N = CHUNK * CHUNK, F = fields(seed);
    const ground = new Uint8Array(N), ore = new Uint8Array(N), amount = new Uint32Array(N), decor = new Uint8Array(N), nests: number[] = [];
    for (let ty = 0; ty < CHUNK; ty++) for (let tx = 0; tx < CHUNK; tx++) {
        const x = cx * CHUNK + tx, y = cy * CHUNK + ty, i = ty * CHUNK + tx;
        const g = groundAt(seed, x, y); ground[i] = g;
        if (g === Ground.Water || g === Ground.DeepWater || g === Ground.Lava) continue;
        const dist = Math.hypot(x, y), rich = 1 + dist / 120;
        // ores: each type has its own noise field; deposits are the peaks above a threshold
        let o = 0, a = 0;
        for (const [k, sx, sy, r] of STARTER) { const dd = Math.hypot(x - sx, y - sy) + F[11].noise(x * 0.3, y * 0.3) * 1.5; if (dd < r) { o = k; a = Math.floor((1 - dd / r) * 900 + 300); } }
        if (!o && dist > 40) {
            const cand: [number, number, number][] = [[1, 0.6, 0], [2, 0.62, 0], [3, 0.6, 0], [4, 0.64, 0]];
            if ((g === Ground.Volcanic || g === Ground.Rock) && dist > 160) cand.push([5, 0.66, 0]);
            for (const c of cand) { c[2] = F[3 + c[0]].fbm(x * 0.035, y * 0.035, 3); }
            let best = 0, bv = 0;
            for (const [k, th, v] of cand) if (v > th && v - th > bv) { bv = v - th; best = k; }
            if (best) { o = best; a = Math.floor((bv * 6000 + 200) * rich); }
            // oil: sparse wells in desert, swamp and volcanic ground
            if (!o && (g === Ground.Desert || g === Ground.Swamp || g === Ground.Volcanic) && F[10].noise(x * 0.05, y * 0.05) > 0.55 && hash2(x, y, seed) < 0.12) { o = 6; a = Math.floor(60 + hash2(y, x, seed) * 140 * rich); }
        }
        if (dist < 40 && dist > 30 && hash2(x, y, seed + 9) < 0.0) o = 0;
        ore[i] = o; amount[i] = a;
        // decorations (never on ore deposits near spawn)
        const h = hash2(x, y, seed + 3);
        if (o && dist < 40) continue;
        if (g === Ground.Forest && h < 0.32) decor[i] = 1;
        else if (g === Ground.Grass && h < 0.035 && dist > 8) decor[i] = 1;
        else if (g === Ground.Swamp && h < 0.08) decor[i] = 3;
        else if (g === Ground.Snow && h < 0.1) decor[i] = 4;
        else if (g === Ground.Desert && h < 0.02) decor[i] = 5;
        else if (g === Ground.Rock && h < 0.07) decor[i] = 2;
        else if (g === Ground.Volcanic && h < 0.03) decor[i] = 2;
        else if (h > 0.996 && dist > 8) decor[i] = 2;
    }
    // alien nests: only far from spawn
    const cd = Math.hypot(cx, cy);
    if (cd > 6 && hash2(cx, cy, seed + 77) < Math.min(0.28, 0.1 + cd * 0.008)) {
        const n = 1 + Math.floor(hash2(cy, cx, seed + 5) * Math.min(3, cd / 8));
        for (let k = 0; k < n; k++) {
            const tx = 3 + Math.floor(hash2(k, cx, seed + 11) * 10), ty = 3 + Math.floor(hash2(cy, k, seed + 13) * 10), i = ty * CHUNK + tx;
            const g = ground[i]; if (g !== Ground.Water && g !== Ground.DeepWater && g !== Ground.Lava) { nests.push(i); decor[i] = 0; }
        }
    }
    return { cx, cy, ground, ore, amount, decor, nests };
}
