import { T, W_ } from './data';
/** Procedural world: hills, three surface biomes, caves (noise + worms), ore veins by depth, underground water,
 * an ash/lava underworld with an altar, trees, cacti, mushrooms, heart stones and loot chests. */
export interface WorldData { w: number; h: number; tiles: Uint8Array; walls: Uint8Array; surface: Int16Array; seed: number; spawnX: number; spawnY: number; chests: Record<number, [string, number][]> }
export function rng(seed: number) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function noise1(seed: number) { const r = rng(seed), v = Array.from({ length: 4096 }, r); return (x: number) => { const i = Math.floor(x), f = x - i, a = v[((i % 4096) + 4096) % 4096], b = v[(((i + 1) % 4096) + 4096) % 4096], u = f * f * (3 - 2 * f); return a + (b - a) * u - 0.5; }; }
function noise2(seed: number) { const r = rng(seed), P = Array.from({ length: 512 }, r); const h = (x: number, y: number) => P[((x * 73856093) ^ (y * 19349663)) & 511];
    return (x: number, y: number) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }; }
export function generate(w: number, h: number, seed: number, progress: (s: string) => void = () => {}): WorldData {
    const r = rng(seed), tiles = new Uint8Array(w * h), walls = new Uint8Array(w * h), surface = new Int16Array(w), chests: Record<number, [string, number][]> = {};
    const I = (x: number, y: number) => y * w + x, ok = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
    const set = (x: number, y: number, t: number) => { if (ok(x, y)) tiles[I(x, y)] = t; }, get = (x: number, y: number) => ok(x, y) ? tiles[I(x, y)] : T.STONE;
    const n1 = noise1(seed), n1b = noise1(seed + 9), nb = noise1(seed + 3), n2 = noise2(seed + 5), n2b = noise2(seed + 11);
    const base = Math.floor(h * 0.3), hell = h - 70;
    progress('Поднимаем горы…');
    const biome = new Uint8Array(w); // 0 forest 1 desert 2 snow
    for (let x = 0; x < w; x++) { const b = nb(x / 220); biome[x] = Math.abs(x - w / 2) < 60 ? 0 : b > 0.18 ? 1 : b < -0.2 ? 2 : 0;
        surface[x] = Math.round(base + n1(x / 90) * 40 + n1b(x / 26) * 10 + (biome[x] === 2 ? -10 : biome[x] === 1 ? 6 : 0)); }
    for (let x = 0; x < w; x++) { const s = surface[x], dirtD = 10 + Math.floor(n1(x / 15 + 50) * 8 + 4);
        for (let y = s; y < h; y++) { let t: number = T.STONE; const d = y - s;
            if (biome[x] === 1) t = d < 18 ? T.SAND : T.STONE; else if (biome[x] === 2) t = d < 6 ? T.SNOW : d < 20 && n2(x / 8, y / 8) > 0.6 ? T.ICE : d < dirtD ? T.SNOW : T.STONE; else t = d === 0 ? T.GRASS : d < dirtD ? T.DIRT : T.STONE;
            if (t === T.STONE && n2b(x / 12, y / 12) > 0.78) t = y > s + 60 && r() < 0.5 ? T.MUD : T.DIRT; if (t === T.STONE && d < 40 && n2(x / 10 + 30, y / 10) > 0.82) t = T.CLAY;
            if (y >= hell + Math.floor(n1(x / 40) * 6)) t = T.ASH;
            tiles[I(x, y)] = t; walls[I(x, y)] = d > 2 ? (t === T.ASH ? W_.ASH : d < dirtD + 4 ? W_.DIRT : W_.STONE) : 0; } }
    progress('Прорываем пещеры…');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = surface[x]; if (y < s + 10) continue; const deep = (y - s) / (h - s);
        const v = n2(x / 30, y / 18) * 0.6 + n2b(x / 11, y / 9) * 0.4; if (v > 0.62 - deep * 0.08 && y < h - 4) tiles[I(x, y)] = T.AIR; }
    for (let k = 0; k < Math.floor(w / 25); k++) { let x = r() * w, y = surface[Math.floor(x)] + 2, a = Math.PI / 2 + (r() - 0.5); const len = 60 + r() * 160, rad = 1.5 + r() * 2;
        for (let i = 0; i < len; i++) { for (let dx = -rad; dx <= rad; dx++) for (let dy = -rad; dy <= rad; dy++) if (dx * dx + dy * dy <= rad * rad) set(Math.floor(x + dx), Math.floor(y + dy), T.AIR); x += Math.cos(a); y += Math.sin(a) * 0.9; a += (r() - 0.5) * 0.5; if (y > h - 80) a = -Math.abs(a); } }
    progress('Прячем руду…');
    const vein = (t: number, n: number, y0: number, y1: number, size: number) => { for (let k = 0; k < n; k++) { let x = Math.floor(r() * w), y = Math.floor(y0 + r() * (y1 - y0)); const s = size * (0.6 + r() * 0.8);
        for (let i = 0; i < s; i++) { const g = get(x, y); if (g === T.STONE || g === T.DIRT || g === T.SNOW || g === T.SAND || g === T.MUD || g === T.ASH && t === T.MAGMITE) set(x, y, t); x += Math.round(r() * 2 - 1); y += Math.round(r() * 2 - 1); } } };
    vein(T.COPPER, w / 5, base, h * 0.6, 14); vein(T.IRON, w / 6, base + 20, h * 0.75, 12); vein(T.SILVER, w / 9, base + 60, h * 0.85, 10); vein(T.GOLD, w / 10, base + 90, hell, 10); vein(T.CRYSTAL, w / 16, h * 0.65, hell, 8); vein(T.MAGMITE, w / 8, hell + 10, h - 2, 10);
    progress('Наполняем глубины…');
    for (let y = hell; y < h; y++) for (let x = 0; x < w; x++) { const v = n2(x / 22 + 100, y / 10); if (v > 0.55 && y < h - 3) set(x, y, y > h - 22 ? T.LAVA : T.AIR); }
    for (let x = 0; x < w; x++) for (let y = h - 22; y < h - 3; y++) if (get(x, y) === T.AIR) set(x, y, T.LAVA);
    for (let k = 0; k < w / 30; k++) { const x = Math.floor(r() * w); let y = Math.floor(base + 60 + r() * (hell - base - 120)); while (y < hell && get(x, y + 1) === T.AIR) y++;
        for (let dx = -6; dx <= 6; dx++) for (let dy = 0; dy < 3; dy++) if (get(x + dx, y - dy) === T.AIR && get(x + dx, y - dy + 1) !== T.AIR) set(x + dx, y - dy, T.WATER); }
    progress('Сажаем деревья…');
    for (let x = 3; x < w - 3; x++) { const s = surface[x]; if (get(x, s) === T.AIR || get(x, s - 1) !== T.AIR) continue;
        if (biome[x] === 0 && r() < 0.13 && get(x - 1, s - 1) !== T.LOG && get(x - 2, s - 1) !== T.LOG) { const th = 7 + Math.floor(r() * 9); for (let y = 1; y <= th; y++) set(x, s - y, T.LOG); const cy = s - th - 1; for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 2; dy++) if (dx * dx + dy * dy < 11 && get(x + dx, cy + dy) === T.AIR) set(x + dx, cy + dy, T.LEAVES); }
        else if (biome[x] === 2 && r() < 0.1 && get(x - 1, s - 1) !== T.LOG && get(x - 2, s - 1) !== T.LOG) { const th = 9 + Math.floor(r() * 6); for (let y = 1; y <= th; y++) set(x, s - y, T.LOG); for (let y = 3; y <= th + 2; y++) { const rw = Math.max(0, Math.floor((th + 2 - y) / 3)); for (let dx = -rw; dx <= rw; dx++) if (dx && get(x + dx, s - y) === T.AIR) set(x + dx, s - y, T.PINE); } set(x, s - th - 1, T.PINE); }
        else if (biome[x] === 1 && r() < 0.05) { const th = 3 + Math.floor(r() * 3); for (let y = 1; y <= th; y++) set(x, s - y, T.CACTUS); }
        else if (biome[x] === 0 && r() < 0.05) set(x, s - 1, T.MUSHROOM); }
    progress('Раскладываем сокровища…');
    const loot = (deep: number): [string, number][] => { const L: [string, number][] = [['torch', 8 + Math.floor(r() * 12)]]; const pool = deep < 0.4 ? ['copper_bar', 'iron_bar', 'arrow', 'potion', 'gel'] : deep < 0.75 ? ['iron_bar', 'silver_bar', 'gold_bar', 'potion', 'arrow', 'heart_stone'] : ['gold_bar', 'crystal_bar', 'potion', 'heart_stone', 'sword_silver'];
        for (let i = 0; i < 3; i++) { const id = pool[Math.floor(r() * pool.length)]; L.push([id, id.startsWith('sword') || id === 'heart_stone' ? 1 : id === 'arrow' ? 25 : 2 + Math.floor(r() * 6)]); } return L; };
    let placed = 0; for (let k = 0; k < 4000 && placed < w / 20; k++) { const x = 5 + Math.floor(r() * (w - 10)), y = Math.floor(base + 30 + r() * (hell - base - 30)); if (get(x, y) === T.AIR && get(x, y + 1) !== T.AIR && TILESOLID(get(x, y + 1)) && get(x, y - 1) === T.AIR) { set(x, y, T.CHEST); chests[I(x, y)] = loot((y - base) / (h - base)); placed++; } }
    placed = 0; for (let k = 0; k < 4000 && placed < w / 60; k++) { const x = Math.floor(r() * w), y = Math.floor(base + 60 + r() * (hell - base - 60)); if (get(x, y) === T.AIR && TILESOLID(get(x, y + 1))) { set(x, y, T.HEART); placed++; } }
    { const ax = Math.floor(w * 0.5 + (r() - 0.5) * w * 0.4); let ay = hell + 5; while (ay < h - 25 && get(ax, ay) !== T.AIR) ay++; for (let dx = -8; dx <= 8; dx++) for (let dy = -6; dy <= 0; dy++) set(ax + dx, ay + dy, T.AIR); for (let dx = -8; dx <= 8; dx++) set(ax + dx, ay + 1, T.ASH); set(ax, ay, T.ALTAR); }
    for (let x = 0; x < w; x++) { set(x, h - 1, T.ASH); }
    const sx = Math.floor(w / 2); let sy = 0; while (sy < h - 1 && !TILESOLID(get(sx, sy + 1)) || get(sx, sy) !== T.AIR) sy++;
    for (let x = 0; x < w; x++) { let y = 0; while (y < h - 1 && !TILESOLID(get(x, y))) y++; surface[x] = y; }
    return { w, h, tiles, walls, surface, seed, spawnX: sx + 0.5, spawnY: sy, chests };
}
const SOLID = new Set<number>([T.DIRT, T.GRASS, T.STONE, T.SAND, T.SNOW, T.ICE, T.PLANKS, T.COPPER, T.IRON, T.SILVER, T.GOLD, T.CRYSTAL, T.ASH, T.MAGMITE, T.BRICK, T.MUD, T.GLASS, T.CLAY]);
export const TILESOLID = (t: number) => SOLID.has(t);
