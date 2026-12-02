import { T, TILES, ITEMS, WALL_COLORS } from './data';
/** Procedural 16x16 pixel art: 4 variants per tile, wall tiles and item icons (no external images). */
export const TS = 16;
let s = 99; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const rgb = (c: number[], k = 1) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;
export const atlas = document.createElement('canvas'); atlas.width = TS * 4; atlas.height = TS * 64;
export const walls = document.createElement('canvas'); walls.width = TS; walls.height = TS * 8;
function noiseFill(g: CanvasRenderingContext2D, ox: number, oy: number, c: string, amt = 0.18, step = 1) { const b = hex(c); for (let y = 0; y < TS; y += step) for (let x = 0; x < TS; x += step) { g.fillStyle = rgb(b, 1 + (r() - 0.5) * amt * 2); g.fillRect(ox + x, oy + y, step, step); } }
function paint(g: CanvasRenderingContext2D, t: number, ox: number, oy: number) {
    const d = TILES[t]; if (!d || t === T.AIR) return; const c = d.color;
    const px = (x: number, y: number, col: string) => { g.fillStyle = col; g.fillRect(ox + x, oy + y, 1, 1); };
    switch (t) {
        case T.GRASS: noiseFill(g, ox, oy, '#8a5a34'); for (let x = 0; x < TS; x++) { const hh = 3 + Math.floor(r() * 3); for (let y = 0; y < hh; y++) px(x, y, rgb(hex('#4aa83a'), 0.85 + r() * 0.35)); } break;
        case T.LOG: noiseFill(g, ox, oy, c, 0.12); for (let y = 0; y < TS; y++) { px(3, y, '#4a2c14'); px(11, y, '#4a2c14'); if (r() < 0.3) px(7, y, '#5a3a1c'); } g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(ox, oy, 2, TS); g.fillRect(ox + 14, oy, 2, TS); break;
        case T.LEAVES: case T.PINE: for (let i = 0; i < 70; i++) { g.fillStyle = rgb(hex(c), 0.7 + r() * 0.6); g.fillRect(ox + Math.floor(r() * 15), oy + Math.floor(r() * 15), 2, 2); } break;
        case T.PLANKS: noiseFill(g, ox, oy, c, 0.1); g.fillStyle = 'rgba(60,30,10,.55)'; for (let y = 3; y < TS; y += 4) g.fillRect(ox, oy + y, TS, 1); g.fillRect(ox + (r() < 0.5 ? 5 : 11), oy, 1, 3); break;
        case T.COPPER: case T.IRON: case T.SILVER: case T.GOLD: case T.CRYSTAL: case T.MAGMITE: noiseFill(g, ox, oy, t === T.MAGMITE ? '#4a3a3a' : '#7a7a80'); for (let i = 0; i < 6; i++) { const x = 1 + Math.floor(r() * 12), y = 1 + Math.floor(r() * 12); g.fillStyle = rgb(hex(c), 0.8 + r() * 0.4); g.fillRect(ox + x, oy + y, 3, 2); px(x, y, rgb(hex(c), 1.4)); } break;
        case T.TORCH: g.fillStyle = '#6a4424'; g.fillRect(ox + 7, oy + 6, 2, 9); g.fillStyle = '#ffd060'; g.fillRect(ox + 6, oy + 2, 4, 5); g.fillStyle = '#fff4c0'; g.fillRect(ox + 7, oy + 3, 2, 2); break;
        case T.BENCH: g.fillStyle = '#a06a3a'; g.fillRect(ox, oy + 5, 16, 3); g.fillRect(ox + 1, oy + 8, 2, 8); g.fillRect(ox + 13, oy + 8, 2, 8); g.fillStyle = '#7a4a24'; g.fillRect(ox, oy + 7, 16, 1); g.fillStyle = '#ccc'; g.fillRect(ox + 4, oy + 3, 4, 2); break;
        case T.FURNACE: noiseFill(g, ox, oy + 2, '#6a6a70'); g.fillStyle = '#2a1a10'; g.fillRect(ox + 4, oy + 8, 8, 6); g.fillStyle = '#ff8a2a'; g.fillRect(ox + 5, oy + 10, 6, 4); g.fillStyle = '#ffe060'; g.fillRect(ox + 7, oy + 11, 2, 3); g.fillStyle = '#4a4a50'; g.fillRect(ox + 6, oy, 4, 3); break;
        case T.ANVIL: g.fillStyle = '#4a4a52'; g.fillRect(ox + 1, oy + 7, 14, 3); g.fillRect(ox, oy + 7, 3, 2); g.fillRect(ox + 5, oy + 10, 6, 3); g.fillRect(ox + 3, oy + 13, 10, 3); g.fillStyle = '#7a7a84'; g.fillRect(ox + 1, oy + 7, 14, 1); break;
        case T.CHEST: g.fillStyle = '#8a5a2a'; g.fillRect(ox + 1, oy + 4, 14, 12); g.fillStyle = '#5a3a1a'; g.fillRect(ox + 1, oy + 8, 14, 1); g.fillStyle = '#e8c040'; g.fillRect(ox + 1, oy + 4, 1, 12); g.fillRect(ox + 14, oy + 4, 1, 12); g.fillRect(ox + 7, oy + 7, 2, 3); break;
        case T.PLATFORM: g.fillStyle = '#b07a44'; g.fillRect(ox, oy, 16, 4); g.fillStyle = '#7a4a24'; g.fillRect(ox, oy + 3, 16, 1); g.fillRect(ox + 4, oy + 4, 2, 2); g.fillRect(ox + 11, oy + 4, 2, 2); break;
        case T.BRICK: noiseFill(g, ox, oy, c, 0.1); g.fillStyle = 'rgba(30,30,34,.7)'; for (let y = 0; y < TS; y += 4) { g.fillRect(ox, oy + y, TS, 1); const o = (y / 4) % 2 ? 4 : 0; for (let x = o; x < TS; x += 8) g.fillRect(ox + x, oy + y, 1, 4); } break;
        case T.CACTUS: g.fillStyle = '#4a9a4a'; g.fillRect(ox + 4, oy, 8, 16); g.fillStyle = '#3a7a3a'; g.fillRect(ox + 6, oy, 1, 16); g.fillRect(ox + 9, oy, 1, 16); g.fillStyle = '#e8e0a0'; for (let i = 0; i < 6; i++) g.fillRect(ox + (r() < 0.5 ? 3 : 12), oy + Math.floor(r() * 15), 1, 1); break;
        case T.WATER: g.fillStyle = 'rgba(40,110,220,.65)'; g.fillRect(ox, oy, 16, 16); g.fillStyle = 'rgba(160,210,255,.4)'; g.fillRect(ox + Math.floor(r() * 10), oy + 2, 5, 1); break;
        case T.LAVA: noiseFill(g, ox, oy, c, 0.25, 2); g.fillStyle = '#ffd040'; for (let i = 0; i < 4; i++) g.fillRect(ox + Math.floor(r() * 14), oy + Math.floor(r() * 14), 2, 2); break;
        case T.GLASS: g.fillStyle = 'rgba(200,240,255,.25)'; g.fillRect(ox, oy, 16, 16); g.fillStyle = 'rgba(230,250,255,.8)'; g.fillRect(ox, oy, 16, 1); g.fillRect(ox, oy, 1, 16); g.fillRect(ox + 4, oy + 4, 1, 4); break;
        case T.HEART: noiseFill(g, ox, oy + 10, '#7a7a80'); g.fillStyle = '#ff3a5a'; g.fillRect(ox + 4, oy + 3, 3, 3); g.fillRect(ox + 9, oy + 3, 3, 3); g.fillRect(ox + 3, oy + 5, 10, 3); g.fillRect(ox + 5, oy + 8, 6, 2); g.fillRect(ox + 7, oy + 10, 2, 1); g.fillStyle = '#ffc0d0'; g.fillRect(ox + 5, oy + 4, 1, 1); break;
        case T.MUSHROOM: g.fillStyle = '#e0d0b0'; g.fillRect(ox + 7, oy + 10, 2, 6); g.fillStyle = '#c84a3a'; g.fillRect(ox + 4, oy + 7, 8, 3); g.fillRect(ox + 5, oy + 6, 6, 1); g.fillStyle = '#fff'; g.fillRect(ox + 6, oy + 7, 1, 1); g.fillRect(ox + 9, oy + 8, 1, 1); break;
        case T.ALTAR: g.fillStyle = '#3a2a3a'; g.fillRect(ox, oy + 8, 16, 8); g.fillStyle = '#c060ff'; g.fillRect(ox + 5, oy + 2, 6, 6); g.fillStyle = '#fff'; g.fillRect(ox + 7, oy + 4, 2, 2); break;
        default: noiseFill(g, ox, oy, c, t === T.SNOW ? 0.05 : 0.16); if (t === T.STONE || t === T.ASH) { g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 3; i++) g.fillRect(ox + Math.floor(r() * 13), oy + Math.floor(r() * 13), 3, 1); } if (t === T.ICE) { g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(ox + 2, oy + 2, 4, 1); g.fillRect(ox + 2, oy + 2, 1, 4); }
    }
}
export function buildArt() {
    const g = atlas.getContext('2d')!; for (let t = 1; t < TILES.length; t++) for (let v = 0; v < 4; v++) paint(g, t, v * TS, t * TS);
    const wg = walls.getContext('2d')!; for (let i = 1; i < WALL_COLORS.length; i++) { noiseFill(wg, 0, i * TS, WALL_COLORS[i], 0.15); if (i === 3) { wg.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 3; y < TS; y += 4) wg.fillRect(0, i * TS + y, TS, 1); } }
}
const iconCache = new Map<string, string>();
/** Data-URL icon for an item: blocks reuse tile art, tools/weapons are drawn by type and material colour. */
export function icon(id: string): string {
    const c0 = iconCache.get(id); if (c0) return c0; const it = ITEMS[id]; const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d')!; const col = it.color, dark = rgb(hex(col), 0.6);
    const px = (x: number, y: number, w = 1, h = 1, cc = col) => { g.fillStyle = cc; g.fillRect(x, y, w, h); };
    if ((it.kind === 'block') && it.tile !== undefined) g.drawImage(atlas, 0, it.tile * TS, TS, TS, 0, 0, 16, 16);
    else if (it.kind === 'wall') { g.drawImage(walls, 0, it.wall! * TS, TS, TS, 1, 1, 14, 14); px(0, 0, 16, 1, '#000'); }
    else switch (it.kind) {
        case 'pick': for (let i = 0; i < 10; i++) px(3 + i, 12 - i, 1, 1, '#7a4a24'); px(2, 2, 12, 2); px(1, 3, 2, 3); px(13, 3, 2, 3); px(3, 2, 10, 1, rgb(hex(col), 1.3)); break;
        case 'axe': for (let i = 0; i < 11; i++) px(4 + i * 0.6 | 0, 14 - i, 2, 1, '#7a4a24'); px(8, 1, 6, 6); px(9, 2, 4, 1, rgb(hex(col), 1.3)); px(8, 6, 6, 1, dark); break;
        case 'sword': for (let i = 0; i < 10; i++) { px(4 + i, 11 - i, 2, 2); px(5 + i, 11 - i, 1, 1, rgb(hex(col), 1.35)); } px(2, 11, 5, 2, '#5a3a1a'); px(4, 9, 2, 6, '#5a3a1a'); px(1, 13, 2, 2, '#e8c040'); break;
        case 'bow': for (let i = 0; i < 14; i++) px(Math.round(4 + Math.sin(i / 13 * Math.PI) * 6), 1 + i, 2, 1); for (let i = 0; i < 14; i++) px(4, 1 + i, 1, 1, '#eee'); break;
        case 'ammo': for (let i = 0; i < 10; i++) px(3 + i, 12 - i, 1, 1, '#c8a070'); px(12, 2, 3, 3, col); px(2, 12, 2, 2, '#eee'); break;
        case 'potion': px(6, 2, 4, 3, '#c8f0ff'); px(4, 5, 8, 9, '#c8f0ff'); px(5, 7, 6, 6, col); px(6, 8, 2, 2, '#ffc0d0'); px(6, 1, 4, 1, '#8a5a2a'); break;
        case 'heart': px(3, 4, 4, 4); px(9, 4, 4, 4); px(2, 6, 12, 3); px(4, 9, 8, 2); px(6, 11, 4, 2); px(7, 13, 2, 1); px(4, 5, 1, 1, '#fff'); break;
        case 'summon': px(5, 2, 6, 11, '#3a2a4a'); px(6, 4, 4, 4, col); px(7, 5, 2, 2, '#fff'); px(4, 13, 8, 2, '#3a2a4a'); break;
        default: if (id.endsWith('_bar')) { px(2, 7, 12, 5, col); px(3, 6, 10, 1, rgb(hex(col), 1.3)); px(2, 11, 12, 1, dark); } else if (id.endsWith('_ore')) { px(3, 4, 10, 9, '#6a6a70'); for (let i = 0; i < 5; i++) px(4 + Math.floor(r() * 7), 5 + Math.floor(r() * 6), 2, 2); } else if (id === 'gel') { px(3, 6, 10, 8, col); px(5, 4, 6, 2, col); px(5, 7, 2, 2, '#fff'); } else if (id === 'mushroom') { px(7, 9, 2, 6, '#e0d0b0'); px(3, 5, 10, 4, '#c84a3a'); px(5, 6, 1, 1, '#fff'); } else if (id === 'bottle') { px(6, 2, 4, 3, col); px(4, 5, 8, 9, col); } else { px(3, 3, 10, 10, col); px(5, 5, 3, 3, '#fff'); }
    }
    const u = c.toDataURL(); iconCache.set(id, u); return u;
}
