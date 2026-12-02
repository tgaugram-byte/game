import { ITEMS, ITEM, BUILDING, TILE } from '../data/defs';
import { rng } from '../core/noise';

/**
 * All graphics are painted at startup on HTML5 canvas in one consistent style:
 * top-down view with a slight tilt (lit from the upper left, every building has a darker
 * front face along its bottom edge and a soft contact shadow), 32 px per tile.
 */
export type Ctx = CanvasRenderingContext2D;
export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; }
export function shade(hex: string, amt: number): string {
    const n = parseInt(hex.slice(1), 16); const f = (c: number) => Math.round(Math.max(0, Math.min(255, amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
    return '#' + ((1 << 24) | (f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1);
}
const R = rng(1337);

// ---------------------------------------------------------------- primitives
/** Raised block: top face with gradient + bevel, front face, outline. Gives the slight 3/4 perspective. */
export function block(g: Ctx, x: number, y: number, w: number, h: number, col: string, front = 6, r = 3) {
    g.fillStyle = 'rgba(0,0,0,.28)'; round(g, x + 3, y + 4, w, h, r); g.fill();                       // contact shadow
    g.fillStyle = shade(col, -0.45); round(g, x, y + front, w, h - front, r); g.fill();               // front face
    const gr = g.createLinearGradient(x, y, x + w * 0.3, y + h); gr.addColorStop(0, shade(col, 0.18)); gr.addColorStop(1, shade(col, -0.12));
    g.fillStyle = gr; round(g, x, y, w, h - front, r); g.fill();                                        // top face
    g.strokeStyle = shade(col, 0.35); g.lineWidth = 1; g.beginPath(); g.moveTo(x + r, y + 0.5); g.lineTo(x + w - r, y + 0.5); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.55)'; round(g, x + 0.5, y + 0.5, w - 1, h - 1, r); g.stroke();
}
export function round(g: Ctx, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function bolts(g: Ctx, x: number, y: number, w: number, h: number) { g.fillStyle = 'rgba(255,255,255,.35)'; for (const [a, b] of [[x + 3, y + 3], [x + w - 5, y + 3], [x + 3, y + h - 5], [x + w - 5, y + h - 5]]) g.fillRect(a, b, 2, 2); }
function vents(g: Ctx, x: number, y: number, w: number, n: number) { for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y + i * 4, w, 2); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y + i * 4 + 2, w, 1); } }
function hazard(g: Ctx, x: number, y: number, w: number, h: number) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#e8b832'; g.fillRect(x, y, w, h); g.fillStyle = '#222'; for (let i = -h; i < w; i += 8) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + 4, y + h); g.lineTo(x + i + 4 + h, y); g.lineTo(x + i + h, y); g.fill(); } g.restore(); }
function lamp(g: Ctx, x: number, y: number, col: string) { const gr = g.createRadialGradient(x, y, 0, x, y, 4); gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
function circle(g: Ctx, x: number, y: number, r: number, col: string, ring = true) {
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); gr.addColorStop(0, shade(col, 0.3)); gr.addColorStop(1, shade(col, -0.3));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (ring) { g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1; g.stroke(); }
}

// ---------------------------------------------------------------- terrain
const GROUND_COL = ['#5d8f3e', '#d8be7e', '#466f31', '#7d7b74', '#4d5c38', '#3a3134', '#e6edf2', '#2f6fa8', '#1f4f86', '#d2531c'];
const groundCache = new Map<string, HTMLCanvasElement>();
/** One 32px ground tile, variant v (4 per type) for natural variety. */
export function groundTile(gnd: number, v: number): HTMLCanvasElement {
    const key = gnd + ':' + v; const hit = groundCache.get(key); if (hit) return hit;
    const [c, g] = canvas(TILE, TILE), r = rng(gnd * 97 + v * 13 + 1), base = GROUND_COL[gnd];
    g.fillStyle = base; g.fillRect(0, 0, TILE, TILE);
    const speck = (n: number, cols: string[], s: number) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(Math.floor(r() * TILE), Math.floor(r() * TILE), s, s); } };
    if (gnd === 0 || gnd === 2) { speck(60, [shade(base, 0.12), shade(base, -0.12), shade(base, 0.2)], 1); for (let i = 0; i < 8; i++) { g.strokeStyle = shade(base, 0.25); const x = r() * TILE, y = r() * TILE; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 2 - 1, y - 3); g.stroke(); } if (r() < 0.25) { g.fillStyle = ['#f0e070', '#f07090', '#ffffff'][Math.floor(r() * 3)]; g.fillRect(Math.floor(r() * 28) + 2, Math.floor(r() * 28) + 2, 2, 2); } }
    else if (gnd === 1) { speck(70, [shade(base, 0.1), shade(base, -0.08)], 1); g.strokeStyle = shade(base, -0.12); for (let k = 0; k < 2; k++) { const y = r() * TILE; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(16, y + 3, 32, y); g.stroke(); } }
    else if (gnd === 3) { speck(50, [shade(base, 0.15), shade(base, -0.15)], 2); g.strokeStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(r() * 32, 0); g.lineTo(r() * 32, 32); g.stroke(); }
    else if (gnd === 4) { speck(50, [shade(base, 0.1), '#3d4a2c', '#5e6b3e'], 2); if (r() < 0.4) { g.fillStyle = 'rgba(40,70,60,.7)'; g.beginPath(); g.ellipse(10 + r() * 12, 10 + r() * 12, 6, 3, 0, 0, 7); g.fill(); } }
    else if (gnd === 5) { speck(60, ['#2a2427', '#4a3d3e', '#1e1a1c'], 2); if (r() < 0.35) { g.strokeStyle = '#ff6a1a'; g.lineWidth = 1; g.beginPath(); g.moveTo(r() * 32, r() * 32); g.lineTo(r() * 32, r() * 32); g.stroke(); } }
    else if (gnd === 6) { speck(40, ['#ffffff', '#d0dce6', '#c6d6e2'], 2); }
    else if (gnd === 7 || gnd === 8) { speck(30, [shade(base, 0.12), shade(base, -0.1)], 2); g.strokeStyle = 'rgba(255,255,255,.18)'; g.beginPath(); const y = 6 + r() * 20; g.moveTo(4, y); g.quadraticCurveTo(14, y - 3, 24, y); g.stroke(); }
    else if (gnd === 9) { const gr = g.createRadialGradient(16, 16, 2, 16, 16, 22); gr.addColorStop(0, '#ffd04a'); gr.addColorStop(1, '#c2370f'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); speck(12, ['#2a1a14'], 3); }
    groundCache.set(key, c); return c;
}
const ORE_COL: Record<number, [string, string]> = { 1: ['#7d8fa3', '#3f4b5a'], 2: ['#d77a36', '#7a3d18'], 3: ['#25252a', '#55555c'], 4: ['#b9b1a2', '#77705f'], 5: ['#5bdc4a', '#1f6a1a'], 6: ['#16101a', '#4a3a55'] };
const oreCache = new Map<string, HTMLCanvasElement>();
/** Ore deposit overlay: clusters of shiny nuggets (oil: dark pool with a sheen). density 1..4 grows with amount. */
export function oreTile(o: number, v: number, density: number): HTMLCanvasElement {
    const key = `${o}:${v}:${density}`; const hit = oreCache.get(key); if (hit) return hit;
    const [c, g] = canvas(TILE, TILE), r = rng(o * 31 + v * 7 + density * 101);
    const [a, b] = ORE_COL[o];
    if (o === 6) { g.fillStyle = 'rgba(10,6,14,.85)'; g.beginPath(); g.ellipse(16, 17, 12, 8, r(), 0, 7); g.fill(); g.strokeStyle = 'rgba(150,110,200,.5)'; g.beginPath(); g.ellipse(13, 15, 5, 2, 0.3, 0, 7); g.stroke(); }
    else for (let i = 0; i < 3 + density * 3; i++) {
        const x = 3 + r() * 26, y = 3 + r() * 26, s = 2 + r() * (2 + density * 0.6);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x + 1, y + 1.5, s, s * 0.8, 0, 0, 7); g.fill();
        const gr = g.createLinearGradient(x - s, y - s, x + s, y + s); gr.addColorStop(0, shade(a, 0.35)); gr.addColorStop(1, b);
        g.fillStyle = gr; g.beginPath(); g.moveTo(x - s, y); g.lineTo(x - s * 0.3, y - s); g.lineTo(x + s, y - s * 0.4); g.lineTo(x + s * 0.6, y + s * 0.8); g.lineTo(x - s * 0.5, y + s * 0.7); g.fill();
        if (o === 5) { g.fillStyle = 'rgba(160,255,120,.6)'; g.fillRect(x - 1, y - 1, 2, 2); }
    }
    oreCache.set(key, c); return c;
}
/** Trees, rocks, cacti: drawn 32x48 (overhang above the tile), anchored at the tile bottom. */
const decorCache = new Map<string, HTMLCanvasElement>();
export function decorCanvas(d: number, v: number): HTMLCanvasElement {
    const key = d + ':' + v; const hit = decorCache.get(key); if (hit) return hit;
    const [c, g] = canvas(TILE, 48), r = rng(d * 53 + v * 17);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(19, 43, 12, 5, 0, 0, 7); g.fill();
    if (d === 1 || d === 4) {
        g.fillStyle = '#5a3a22'; g.fillRect(14, 30, 5, 14);
        const cols = d === 4 ? ['#2e5a46', '#3e6e58', '#f2f6fa'] : [['#2f6b2a', '#3f8a35', '#5aa548'], ['#3a6a24', '#4f8a30', '#6faa48'], ['#25562e', '#34703c', '#4f9056']][v % 3];
        for (let k = 0; k < 3; k++) { const yy = 28 - k * 8, rr = 13 - k * 3; g.fillStyle = cols[k === 2 ? 2 : k]; g.beginPath(); g.arc(16 + (r() - 0.5) * 3, yy, rr, 0, 7); g.fill(); }
        g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(12, 14, 4, 0, 7); g.fill();
    } else if (d === 2) {
        const col = ['#8a857c', '#77736b', '#9b958a'][v % 3];
        g.fillStyle = shade(col, -0.35); g.beginPath(); g.ellipse(16, 38, 13, 7, 0, 0, 7); g.fill();
        g.fillStyle = col; g.beginPath(); g.moveTo(4, 38); g.lineTo(8, 26); g.lineTo(18, 22); g.lineTo(28, 28); g.lineTo(29, 37); g.closePath(); g.fill();
        g.fillStyle = shade(col, 0.25); g.beginPath(); g.moveTo(8, 27); g.lineTo(18, 23); g.lineTo(20, 30); g.lineTo(10, 32); g.fill();
    } else if (d === 3) {
        g.strokeStyle = '#3d2e22'; g.lineWidth = 3; g.beginPath(); g.moveTo(16, 44); g.lineTo(16, 14); g.moveTo(16, 26); g.lineTo(8, 16); g.moveTo(16, 22); g.lineTo(25, 12); g.stroke();
    } else if (d === 5) {
        g.fillStyle = '#4f8f3e'; round(g, 13, 14, 7, 30, 3); g.fill(); round(g, 5, 22, 5, 12, 2); g.fill(); round(g, 22, 18, 5, 12, 2); g.fill(); g.fillRect(8, 30, 6, 3); g.fillRect(19, 26, 4, 3);
    }
    decorCache.set(key, c); return c;
}

// ---------------------------------------------------------------- buildings
type Painter = (g: Ctx, w: number, h: number) => void;
const P: Record<string, Painter> = {
    inserter: g => { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(18, 19, 11, 9, 0, 0, 7); g.fill(); circle(g, 16, 16, 10, '#5a5a60'); circle(g, 16, 16, 6, '#e3c43c'); g.fillStyle = '#2a2a2e'; g.fillRect(14, 14, 4, 4); },
    pole: g => { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(20, 26, 7, 3, 0, 0, 7); g.fill(); g.fillStyle = '#6b4a2c'; g.fillRect(13, 6, 6, 21); g.fillStyle = '#8a6440'; g.fillRect(13, 6, 3, 21); g.fillStyle = '#4a3220'; g.fillRect(6, 8, 20, 4); g.fillStyle = '#c9c9c9'; g.fillRect(7, 6, 3, 3); g.fillRect(22, 6, 3, 3); },
    chest: (g) => { block(g, 3, 4, 26, 25, '#8a6a42', 6); g.fillStyle = '#5a5f66'; g.fillRect(3, 10, 26, 3); g.fillRect(14, 4, 4, 19); g.fillStyle = '#e0c060'; g.fillRect(14, 12, 4, 4); },
    tank: g => { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(52, 56, 42, 36, 0, 0, 7); g.fill(); circle(g, 48, 46, 40, '#6a8aa0'); circle(g, 48, 46, 30, '#7f9fb5'); g.strokeStyle = 'rgba(0,0,0,.4)'; for (let a = 0; a < 6.28; a += 0.785) { g.beginPath(); g.moveTo(48 + Math.cos(a) * 30, 46 + Math.sin(a) * 30); g.lineTo(48 + Math.cos(a) * 40, 46 + Math.sin(a) * 40); g.stroke(); } g.fillStyle = '#e8b832'; g.fillRect(40, 44, 16, 4); },
    'burner-miner': g => { block(g, 2, 2, 60, 60, '#7a6a5a', 8); g.fillStyle = '#3a2c22'; round(g, 8, 36, 18, 14, 2); g.fill(); g.fillStyle = '#ff7a1a'; g.fillRect(11, 42, 12, 5); vents(g, 38, 38, 18, 3); bolts(g, 2, 2, 60, 52); },
    miner: g => { block(g, 2, 2, 60, 60, '#5f7f5f', 8); hazard(g, 2, 46, 60, 6); vents(g, 8, 36, 20, 2); bolts(g, 2, 2, 60, 44); lamp(g, 54, 10, '#5aff5a'); },
    furnace: g => { block(g, 2, 2, 60, 60, '#9a6a4a', 10); g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 6; y < 50; y += 8) for (let x = (y / 8) % 2 ? 4 : 10; x < 60; x += 12) g.fillRect(x, y, 10, 1); g.fillStyle = '#2a1a14'; round(g, 20, 30, 24, 18, 6); g.fill(); g.fillStyle = '#5a3a2a'; g.fillRect(40, 4, 14, 14); g.fillStyle = '#1a1210'; g.fillRect(43, 7, 8, 8); },
    'e-furnace': g => { block(g, 2, 2, 60, 60, '#56637d', 8); g.fillStyle = '#1e2430'; round(g, 14, 12, 36, 28, 4); g.fill(); g.strokeStyle = '#ff8a3a'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(18, 17 + i * 6); g.lineTo(46, 17 + i * 6); g.stroke(); } bolts(g, 2, 2, 60, 50); lamp(g, 54, 46, '#5ab0ff'); },
    assembler: g => { block(g, 3, 3, 90, 90, '#7a8a9a', 10); g.fillStyle = '#2a3038'; round(g, 20, 16, 56, 52, 6); g.fill(); g.fillStyle = '#3a434e'; round(g, 24, 20, 48, 44, 4); g.fill(); hazard(g, 3, 72, 90, 6); bolts(g, 3, 3, 90, 78); vents(g, 80, 20, 8, 6); lamp(g, 12, 12, '#5aff5a'); },
    'chem-plant': g => { block(g, 3, 3, 90, 90, '#5a8a6a', 10); circle(g, 30, 32, 18, '#d6d0c0'); circle(g, 66, 32, 18, '#d6d0c0'); circle(g, 30, 32, 10, '#3ac07a'); circle(g, 66, 32, 10, '#c0a03a'); g.fillStyle = '#6a7078'; g.fillRect(28, 52, 40, 8); g.fillRect(44, 32, 8, 28); hazard(g, 3, 72, 90, 6); lamp(g, 84, 12, '#5aff5a'); },
    refinery: g => { block(g, 3, 3, 90, 90, '#7a6a8a', 10); for (const [x, y, r] of [[26, 26, 14], [62, 24, 16], [30, 60, 10]] as const) { circle(g, x, y, r, '#c8c0d0'); circle(g, x, y, r * 0.5, '#5a4a6a'); } g.fillStyle = '#4a4050'; g.fillRect(70, 44, 12, 34); g.fillStyle = '#2a2430'; g.fillRect(72, 40, 8, 8); hazard(g, 3, 76, 60, 6); },
    pumpjack: g => { block(g, 8, 8, 80, 80, '#5a5068', 8); g.fillStyle = '#2a2430'; circle(g, 48, 48, 14, '#3a3440'); g.fillStyle = '#16101a'; g.beginPath(); g.arc(48, 48, 6, 0, 7); g.fill(); hazard(g, 8, 76, 80, 4); },
    'offshore-pump': g => { block(g, 4, 4, 24, 56, '#4a7aa8', 6); circle(g, 16, 18, 8, '#9ab0c4'); g.fillStyle = '#2a4a6a'; g.fillRect(12, 30, 8, 22); lamp(g, 24, 52, '#5ab0ff'); },
    lab: g => { block(g, 3, 3, 90, 90, '#4a8aa8', 10); g.fillStyle = '#1e3e4e'; g.beginPath(); g.arc(48, 42, 30, 0, 7); g.fill(); const gr = g.createRadialGradient(40, 34, 4, 48, 42, 28); gr.addColorStop(0, 'rgba(180,240,255,.9)'); gr.addColorStop(1, 'rgba(40,120,180,.5)'); g.fillStyle = gr; g.beginPath(); g.arc(48, 42, 26, 0, 7); g.fill(); for (const [x, c] of [[16, '#e0413a'], [26, '#43c94b'], [70, '#3a8fe0'], [80, '#5a5f6b']] as const) { g.fillStyle = c; round(g, x - 4, 74, 8, 10, 2); g.fill(); } },
    generator: g => { block(g, 3, 3, 90, 90, '#8a5a44', 10); g.fillStyle = 'rgba(0,0,0,.15)'; for (let y = 8; y < 76; y += 8) g.fillRect(3, y, 90, 1); g.fillStyle = '#4a4a50'; circle(g, 70, 26, 13, '#5a5a62'); g.fillStyle = '#141416'; g.beginPath(); g.arc(70, 26, 8, 0, 7); g.fill(); g.fillStyle = '#2a1a14'; round(g, 14, 44, 30, 22, 5); g.fill(); lamp(g, 84, 74, '#ffcc4a'); vents(g, 54, 50, 30, 4); },
    'steam-engine': g => { block(g, 3, 3, 90, 90, '#8a8a6a', 10); g.fillStyle = '#5a5a48'; round(g, 10, 20, 60, 36, 18); g.fill(); g.fillStyle = 'rgba(255,255,255,.2)'; round(g, 14, 24, 52, 8, 4); g.fill(); g.fillStyle = '#3a3a30'; g.fillRect(70, 30, 18, 16); hazard(g, 3, 72, 90, 6); },
    solar: g => { block(g, 2, 2, 92, 92, '#2a3a60', 6); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const gr = g.createLinearGradient(8 + x * 28, 8 + y * 26, 32 + x * 28, 30 + y * 26); gr.addColorStop(0, '#5a86d8'); gr.addColorStop(1, '#1a2e6a'); g.fillStyle = gr; g.fillRect(8 + x * 28, 8 + y * 26, 24, 22); g.strokeStyle = 'rgba(200,220,255,.25)'; g.strokeRect(8 + x * 28 + 0.5, 8 + y * 26 + 0.5, 23, 21); } },
    accumulator: g => { block(g, 2, 2, 60, 60, '#4a5a8a', 8); for (const x of [10, 34]) { round(g, x, 10, 20, 34, 4); g.fillStyle = '#22283a'; g.fill(); g.fillStyle = '#e8d53a'; g.fillRect(x + 7, 6, 6, 6); } },
    reactor: g => { block(g, 2, 2, 124, 124, '#8a9088', 12); circle(g, 64, 58, 44, '#a8aea6'); circle(g, 64, 58, 30, '#5a6058'); const gr = g.createRadialGradient(64, 58, 4, 64, 58, 26); gr.addColorStop(0, '#d8ffb0'); gr.addColorStop(0.5, '#5aff4a'); gr.addColorStop(1, '#1a6a1a'); g.fillStyle = gr; g.beginPath(); g.arc(64, 58, 24, 0, 7); g.fill(); hazard(g, 2, 106, 124, 8); },
    turret: g => { block(g, 4, 4, 56, 56, '#6a6a52', 8); circle(g, 32, 28, 18, '#555545'); },
    'laser-turret': g => { block(g, 4, 4, 56, 56, '#7a4a52', 8); circle(g, 32, 28, 18, '#5a3a40'); lamp(g, 50, 46, '#ff4a5a'); },
    wall: g => { block(g, 0, 0, 32, 32, '#8f8f8a', 8); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 11, 32, 1); g.fillRect(15, 0, 1, 11); g.fillRect(8, 11, 1, 13); g.fillRect(24, 11, 1, 13); },
    'rocket-turret': g => { block(g, 4, 4, 56, 56, '#6a5a4a', 8); circle(g, 32, 28, 18, '#555545'); g.fillStyle = '#3a3a30'; for (const [x, y] of [[22, 20], [34, 20], [22, 30], [34, 30]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } g.fillStyle = '#d64a2a'; g.fillRect(40, 18, 8, 16); },
    flamethrower: g => { block(g, 4, 4, 56, 56, '#7a4a2a', 8); circle(g, 32, 28, 16, '#5a3a22'); g.fillStyle = '#2a2a2e'; g.fillRect(32, 25, 24, 6); circle(g, 20, 40, 7, '#c0602a'); g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(57, 28, 4, 0, 7); g.fill(); },
    'shield-gen': g => { block(g, 4, 4, 56, 56, '#3a5a7a', 8); circle(g, 32, 26, 14, '#2a3a4a'); const gr = g.createRadialGradient(32, 26, 2, 32, 26, 14); gr.addColorStop(0, '#e0ffff'); gr.addColorStop(1, 'rgba(74,208,224,.2)'); g.fillStyle = gr; g.beginPath(); g.arc(32, 26, 12, 0, 7); g.fill(); g.strokeStyle = 'rgba(120,230,255,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(32, 30, 26, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); },
    'repair-station': g => { block(g, 2, 2, 60, 60, '#4a8a4a', 8); circle(g, 32, 26, 16, '#2a4a2a'); g.fillStyle = '#e8f0e8'; g.fillRect(28, 16, 8, 20); g.fillRect(22, 22, 20, 8); hazard(g, 2, 48, 60, 4); },
    radar: g => { block(g, 3, 3, 90, 90, '#5a8a90', 10); circle(g, 48, 42, 26, '#3a5a60'); vents(g, 12, 70, 24, 3); lamp(g, 84, 12, '#ff5a3a'); },
    'wind-turbine': g => { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(36, 50, 14, 6, 0, 0, 7); g.fill(); g.fillStyle = '#c8ccd2'; g.fillRect(29, 14, 6, 38); circle(g, 32, 16, 6, '#e8ecf0'); g.fillStyle = '#f2f4f6'; for (const a of [0, 2.094, 4.188]) { g.save(); g.translate(32, 16); g.rotate(a - 1.57); g.beginPath(); g.moveTo(-2, 0); g.lineTo(2, 0); g.lineTo(1, 26); g.lineTo(-1, 26); g.fill(); g.restore(); } },
    lamp: g => { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(18, 27, 7, 3, 0, 0, 7); g.fill(); g.fillStyle = '#4a4a50'; g.fillRect(14, 10, 4, 18); circle(g, 16, 10, 7, '#e8e0c0'); }
};
/** Splitter / undergrounds / belts are drawn facing EAST; sprites are rotated for other directions. */
export function beltFrames(): HTMLCanvasElement {
    const [c, g] = canvas(TILE * 8, TILE);
    for (let f = 0; f < 8; f++) {
        const x0 = f * TILE;
        g.fillStyle = '#2a2a2e'; g.fillRect(x0, 3, TILE, 26);
        g.save(); g.beginPath(); g.rect(x0, 6, TILE, 20); g.clip();
        g.fillStyle = '#3a3a40'; g.fillRect(x0, 6, TILE, 20);
        for (let k = -1; k < 3; k++) { const x = x0 + k * 16 + f * 2; g.fillStyle = '#4c4c54'; g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 6, 8); g.lineTo(x + 12, 16); g.lineTo(x + 6, 24); g.lineTo(x, 24); g.lineTo(x + 6, 16); g.fill(); }
        g.restore();
        g.fillStyle = '#e3b23c'; g.fillRect(x0, 2, TILE, 4); g.fillRect(x0, 26, TILE, 4);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x0, 6, TILE, 1); g.fillRect(x0, 30, TILE, 2);
    }
    return c;
}
function underground(out: boolean): HTMLCanvasElement {
    const [c, g] = canvas(TILE, TILE);
    g.drawImage(beltFrames(), 0, 0, TILE, TILE, 0, 0, TILE, TILE);
    g.fillStyle = '#c99a2a'; const hx = out ? 0 : 14; round(g, hx, 1, 18, 30, 4); g.fill();
    g.fillStyle = '#111'; round(g, out ? 12 : 14, 6, 6, 20, 2); g.fill();
    g.fillStyle = '#e8c45a'; g.fillRect(hx + 2, 3, 14, 2);
    return c;
}
function splitter(): HTMLCanvasElement {   // 32 wide (along travel) x 64 tall (two lanes)
    const [c, g] = canvas(TILE, TILE * 2); const bf = beltFrames();
    g.drawImage(bf, 0, 0, TILE, TILE, 0, 0, TILE, TILE); g.drawImage(bf, 0, 0, TILE, TILE, 0, TILE, TILE, TILE);
    block(g, 9, 4, 14, 56, '#c99a2a', 4); g.fillStyle = '#2a2a2e'; g.fillRect(12, 10, 8, 44); lamp(g, 16, 32, '#5aff5a');
    return c;
}
/** Overlay parts animated at runtime. */
const OV: Record<string, [number, number, Painter]> = {
    ov_gear: [56, 56, g => { g.translate(28, 28); g.fillStyle = '#8a96a6'; for (let i = 0; i < 10; i++) { g.rotate(Math.PI / 5); g.fillRect(-4, -26, 8, 8); } g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill(); g.fillStyle = '#5a6676'; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.fillStyle = '#2a3038'; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); }],
    ov_drill: [40, 40, g => { g.translate(20, 20); circle(g, 0, 0, 16, '#8a8a90'); g.fillStyle = '#3a3a40'; for (let i = 0; i < 3; i++) { g.rotate(2.094); g.beginPath(); g.moveTo(0, 0); g.lineTo(14, -5); g.lineTo(14, 5); g.fill(); } circle(g, 0, 0, 5, '#e8b832'); }],
    ov_arm: [48, 10, g => { g.fillStyle = '#e3c43c'; round(g, 0, 2, 40, 6, 3); g.fill(); g.fillStyle = '#7a6a2a'; g.fillRect(0, 4, 40, 2); g.fillStyle = '#5a5a60'; g.fillRect(38, 0, 8, 10); g.fillStyle = '#2a2a2e'; g.fillRect(44, 1, 4, 3); g.fillRect(44, 6, 4, 3); }],
    ov_gun: [48, 20, g => { g.fillStyle = '#3a3a30'; round(g, 0, 2, 26, 16, 4); g.fill(); g.fillStyle = '#22221c'; g.fillRect(22, 6, 26, 3); g.fillRect(22, 11, 26, 3); g.fillStyle = '#e8b832'; g.fillRect(4, 6, 4, 8); }],
    ov_laser: [48, 20, g => { g.fillStyle = '#5a2a32'; round(g, 0, 2, 26, 16, 6); g.fill(); g.fillStyle = '#2a1a1e'; g.fillRect(22, 7, 22, 6); circle(g, 44, 10, 4, '#ff4a5a'); }],
    ov_dish: [72, 40, g => { g.fillStyle = '#c8d4d8'; g.beginPath(); g.ellipse(36, 20, 34, 16, 0, Math.PI, 0); g.fill(); g.fillStyle = '#8a9a9e'; g.beginPath(); g.ellipse(36, 20, 34, 6, 0, 0, 7); g.fill(); g.fillStyle = '#3a3a40'; g.fillRect(34, 14, 4, 20); }],
    ov_pumparm: [88, 20, g => { g.fillStyle = '#3a3440'; round(g, 0, 6, 88, 8, 3); g.fill(); g.fillStyle = '#e8b832'; g.beginPath(); g.arc(80, 10, 9, 0, 7); g.fill(); g.fillStyle = '#5a5060'; round(g, 0, 2, 16, 16, 4); g.fill(); }],
    ov_flywheel: [36, 36, g => { g.translate(18, 18); g.strokeStyle = '#3a3a30'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 15, 0, 7); g.stroke(); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 4); g.fillStyle = '#4a4a40'; g.fillRect(-1.5, -15, 3, 30); } circle(g, 0, 0, 4, '#c8c0a0'); }],
    ov_fire: [24, 14, g => { const gr = g.createRadialGradient(12, 10, 1, 12, 8, 12); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.4, '#ffa02a'); gr.addColorStop(1, 'rgba(255,60,10,0)'); g.fillStyle = gr; g.fillRect(0, 0, 24, 14); }],
    light: [128, 128, g => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }],
    glow: [64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,200,120,.9)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }],
    smoke: [32, 32, g => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(120,120,120,.7)'); gr.addColorStop(1, 'rgba(90,90,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }],
    spark: [8, 8, g => { const gr = g.createRadialGradient(4, 4, 0, 4, 4, 4); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#ffd04a'); gr.addColorStop(1, 'rgba(255,120,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 8); }],
    acid: [12, 12, g => { const gr = g.createRadialGradient(6, 6, 0, 6, 6, 6); gr.addColorStop(0, '#eaffa0'); gr.addColorStop(1, 'rgba(120,220,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 12, 12); }],
    debris: [6, 6, g => { g.fillStyle = '#5a5248'; g.fillRect(0, 0, 6, 6); g.fillStyle = '#8a8070'; g.fillRect(0, 0, 3, 3); }],
    bullet: [10, 3, g => { g.fillStyle = '#ffe9a0'; g.fillRect(0, 0, 10, 3); }],
    nest: [80, 70, g => { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(42, 56, 36, 12, 0, 0, 7); g.fill(); for (const [x, y, r, c] of [[40, 40, 26, '#5a2a4a'], [24, 46, 14, '#6a3256'], [58, 46, 15, '#4a2240'], [40, 30, 15, '#7a3a64']] as const) circle(g, x, y, r, c); for (const [x, y] of [[32, 34], [48, 30], [42, 46], [26, 46], [58, 44]]) { g.fillStyle = '#ff9a3a'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } }],
    cursor: [32, 32, g => { g.strokeStyle = '#ffd04a'; g.lineWidth = 2; for (const [a, b, c, d] of [[1, 9, 1, 1], [1, 1, 9, 1], [31, 9, 31, 1], [31, 1, 23, 1], [1, 23, 1, 31], [1, 31, 9, 31], [31, 23, 31, 31], [31, 31, 23, 31]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } }]
};

// ---------------------------------------------------------------- characters
function playerFrames(): HTMLCanvasElement {   // facing EAST, 2 walk frames of 32x32
    const [c, g] = canvas(64, 32);
    for (let f = 0; f < 2; f++) {
        g.save(); g.translate(f * 32 + 16, 16);
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(2, 3, 10, 8, 0, 0, 7); g.fill();
        const l = f ? 5 : -5; g.fillStyle = '#2a3a4a'; g.fillRect(-8 + l, -7, 8, 5); g.fillRect(-8 - l, 2, 8, 5);   // legs
        g.fillStyle = '#4a5a3a'; round(g, -11, -6, 8, 12, 2); g.fill();                                              // backpack
        g.fillStyle = '#e8902a'; round(g, -5, -8, 12, 16, 4); g.fill();                                              // orange suit
        g.fillStyle = '#cfd6dc'; g.fillRect(-1, -8, 2, 16);                                                          // reflective stripe
        g.fillStyle = '#f2c64a'; g.beginPath(); g.arc(1, 0, 6, 0, 7); g.fill();                                     // helmet
        g.fillStyle = '#2a3a4a'; g.fillRect(4, -3, 3, 6);                                                            // visor
        g.fillStyle = '#e8902a'; g.fillRect(4, -10 - (f ? 1 : -1), 6, 3); g.fillRect(4, 7 + (f ? 1 : -1), 6, 3);   // arms
        g.restore();
    }
    return c;
}
function bugFrames(kind: 'crawler' | 'spitter' | 'brute'): HTMLCanvasElement {
    const s = kind === 'brute' ? 56 : kind === 'spitter' ? 36 : 30;
    const [c, g] = canvas(s * 2, s);
    const col = { crawler: '#8a3a5a', spitter: '#4a8a3a', brute: '#6a2a3a' }[kind], eye = kind === 'spitter' ? '#eaff5a' : '#ff8a2a';
    for (let f = 0; f < 2; f++) {
        g.save(); g.translate(f * s + s / 2, s / 2); const k = s / 30;
        g.strokeStyle = shade(col, -0.4); g.lineWidth = 2 * k;
        for (let i = -1; i <= 1; i++) for (const sd of [-1, 1]) { const sw = (f ? 1 : -1) * (i % 2 ? 1 : -1) * 3 * k; g.beginPath(); g.moveTo(i * 5 * k, 0); g.lineTo(i * 6 * k + sw, sd * 12 * k); g.lineTo(i * 8 * k + sw, sd * 14 * k); g.stroke(); }
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(1, 2, 12 * k, 7 * k, 0, 0, 7); g.fill();
        circle(g, -5 * k, 0, 7 * k, shade(col, -0.15)); circle(g, 4 * k, 0, 6 * k, col);
        if (kind === 'brute') { g.fillStyle = shade(col, 0.3); for (let i = -2; i <= 2; i++) g.fillRect(-10 * k + i * 3 * k, -6 * k, 2 * k, 12 * k); }
        if (kind === 'spitter') { g.fillStyle = '#c8ff5a'; g.beginPath(); g.arc(-6 * k, 0, 4 * k, 0, 7); g.fill(); }
        g.fillStyle = eye; g.fillRect(8 * k, -3 * k, 2 * k, 2 * k); g.fillRect(8 * k, 1 * k, 2 * k, 2 * k);
        g.strokeStyle = '#1a1014'; g.lineWidth = 1.5 * k; g.beginPath(); g.moveTo(10 * k, -2 * k); g.lineTo(14 * k, -4 * k); g.moveTo(10 * k, 2 * k); g.lineTo(14 * k, 4 * k); g.stroke();
        g.restore();
    }
    return c;
}
function droneFrame(): HTMLCanvasElement { const [c, g] = canvas(24, 24); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(13, 15, 8, 4, 0, 0, 7); g.fill(); circle(g, 12, 11, 6, '#4ad0e0'); g.strokeStyle = '#2a3a40'; g.lineWidth = 2; g.beginPath(); g.moveTo(3, 3); g.lineTo(21, 19); g.moveTo(21, 3); g.lineTo(3, 19); g.stroke(); for (const [x, y] of [[3, 3], [21, 3], [3, 19], [21, 19]]) circle(g, x, y, 3, '#8a9aa0'); return c; }

// ---------------------------------------------------------------- item icons
const ICON_CACHE: Record<string, HTMLCanvasElement> = {};
function itemIcon(id: string): HTMLCanvasElement {
    const [c, g] = canvas(32, 32), it = ITEM[id], col = it.color;
    const pile = (cols: string[]) => { for (const [x, y, r] of [[10, 20, 7], [21, 20, 7], [16, 13, 7], [15, 22, 6]] as const) { circle(g, x, y, r, cols[(x + y) % cols.length]); } };
    const plateI = (c1: string) => { for (let k = 0; k < 2; k++) { g.save(); g.translate(16, 18 - k * 5); g.transform(1, 0, -0.5, 1, 0, 0); block(g, -10, -6, 22, 12, c1, 3, 2); g.restore(); } };
    const flask = (c1: string) => { g.fillStyle = '#d8e8ee'; g.fillRect(13, 4, 6, 8); g.beginPath(); g.moveTo(13, 11); g.lineTo(6, 26); g.quadraticCurveTo(16, 31, 26, 26); g.lineTo(19, 11); g.fill(); g.fillStyle = c1; g.beginPath(); g.moveTo(9, 19); g.lineTo(6, 26); g.quadraticCurveTo(16, 31, 26, 26); g.lineTo(23, 19); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(11, 14, 2, 8); };
    const barrel = (c1: string) => { round(g, 8, 4, 16, 25, 4); g.fillStyle = c1; g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(10, 6, 3, 21); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(8, 10, 16, 2); g.fillRect(8, 21, 16, 2); };
    switch (id) {
        case 'wood': for (const [x, y] of [[6, 16], [12, 10], [12, 21]]) { g.fillStyle = '#7a4e2a'; round(g, x, y, 18, 7, 3); g.fill(); circle(g, x + 17, y + 3.5, 3.5, '#c8a070'); } break;
        case 'stone': pile(['#a8a29a', '#8a857c', '#b9b3a8']); break;
        case 'coal': pile(['#2b2b2f', '#3a3a40', '#1e1e22']); break;
        case 'iron-ore': pile(['#7d8fa3', '#5d6b7c', '#9fb0c2']); break;
        case 'copper-ore': pile(['#c9773d', '#a85f2a', '#e0915a']); break;
        case 'uranium-ore': pile(['#58d14a', '#3a9a2a', '#7cff5a']); break;
        case 'sulfur': pile(['#e8d53a', '#c8b52a', '#f8e85a']); break;
        case 'crude-oil': barrel('#3a2f3f'); break;
        case 'water': barrel('#3fa3e6'); break;
        case 'petroleum': round(g, 9, 6, 14, 24, 7); g.fillStyle = '#9b5cd6'; g.fill(); g.fillStyle = '#5a5a60'; g.fillRect(13, 2, 6, 5); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(11, 10, 3, 16); break;
        case 'iron-plate': case 'copper-plate': case 'steel': case 'plastic': case 'brick': plateI(col); break;
        case 'gear': g.translate(16, 16); g.fillStyle = col; for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-3, -14, 6, 6); } circle(g, 0, 0, 10, col); circle(g, 0, 0, 4, '#4a5260'); g.setTransform(1, 0, 0, 1, 0, 0); break;
        case 'cable': g.strokeStyle = '#e8a060'; g.lineWidth = 3; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(16, 10 + k * 6, 10, 4, 0, 0, 7); g.stroke(); } break;
        case 'circuit': case 'adv-circuit': block(g, 4, 6, 24, 20, id === 'circuit' ? '#2f9f4a' : '#c23a2e', 3, 2); g.fillStyle = '#222'; g.fillRect(10, 11, 8, 6); g.strokeStyle = '#e8d070'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(6, 10 + i * 3); g.lineTo(10, 10 + i * 3); g.stroke(); } g.fillStyle = '#e8d070'; g.fillRect(22, 10, 3, 3); break;
        case 'battery': round(g, 9, 6, 14, 22, 3); g.fillStyle = '#5a7fd6'; g.fill(); g.fillStyle = '#ddd'; g.fillRect(13, 3, 6, 4); g.fillStyle = '#e8d53a'; g.fillRect(12, 14, 8, 3); break;
        case 'engine': block(g, 5, 8, 22, 18, '#7a6a58', 4, 3); circle(g, 12, 15, 4, '#4a4a48'); circle(g, 21, 15, 4, '#4a4a48'); break;
        case 'uranium-cell': round(g, 11, 3, 10, 26, 4); g.fillStyle = '#4a5048'; g.fill(); g.fillStyle = '#7cff5a'; g.fillRect(13, 7, 6, 18); break;
        case 'sci-red': case 'sci-green': case 'sci-mil': case 'sci-blue': flask(col); break;
        case 'rocket': g.save(); g.translate(16, 16); g.rotate(-0.8); g.fillStyle = '#c8ccd2'; round(g, -4, -13, 8, 22, 4); g.fill(); g.fillStyle = '#d64a2a'; g.beginPath(); g.moveTo(-4, -11); g.lineTo(0, -16); g.lineTo(4, -11); g.fill(); g.fillStyle = '#5a5a60'; g.fillRect(-7, 6, 14, 4); g.fillStyle = '#ffb02e'; g.fillRect(-2, 10, 4, 5); g.restore(); break;
        case 'ammo': case 'ammo-ap': block(g, 7, 6, 18, 22, id === 'ammo' ? '#8a8a6a' : '#8a4a3a', 3, 2); g.fillStyle = '#e8c45a'; for (let i = 0; i < 3; i++) g.fillRect(10 + i * 5, 3, 3, 6); break;
        case 'armor': g.fillStyle = col; g.beginPath(); g.moveTo(8, 5); g.lineTo(13, 8); g.lineTo(19, 8); g.lineTo(24, 5); g.lineTo(27, 12); g.lineTo(24, 14); g.lineTo(24, 28); g.lineTo(8, 28); g.lineTo(8, 14); g.lineTo(5, 12); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(11, 14, 10, 3); break;
        case 'drone': g.drawImage(droneFrame(), 4, 4); break;
        default: {
            // building items: a scaled-down picture of the building
            const b = BUILDING[id];
            if (b) { const src = id === 'belt' ? beltFrames() : id === 'underground' ? underground(false) : id === 'splitter' ? splitter() : buildingCanvas(id); const s = 28 / Math.max(src.width, src.height); g.drawImage(src, 0, 0, id === 'belt' ? 32 : src.width, src.height, 16 - src.width * s / 2 * (id === 'belt' ? 32 / src.width : 1), 16 - src.height * s / 2, (id === 'belt' ? 32 : src.width) * s, src.height * s); }
        }
    }
    return c;
}
export function buildingCanvas(id: string): HTMLCanvasElement {
    const b = BUILDING[id]; const [c, g] = canvas(b.w * TILE, b.h * TILE);
    const p = P[id]; if (p) p(g, b.w * TILE, b.h * TILE);
    return c;
}
export function icon(id: string): HTMLCanvasElement { return ICON_CACHE[id] || (ICON_CACHE[id] = itemIcon(id)); }
const ICON_URL: Record<string, string> = {};
export function iconUrl(id: string): string { return ICON_URL[id] || (ICON_URL[id] = icon(id).toDataURL()); }

void R;
