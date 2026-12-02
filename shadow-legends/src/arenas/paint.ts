import type { ArenaDef } from '../config/arenas';
/**
 * Procedural painter: each arena is painted into 6 parallax layers (sky, far, mid, near, ground, foreground)
 * with gradients, haze and silhouettes in a cinematic 2.5D style. Layers are canvases turned into textures.
 */
export const LAYER = { sky: 0, far: 0.12, mid: 0.3, near: 0.6, ground: 1, fg: 1.3 } as const;
export type LayerName = keyof typeof LAYER;
export const VIEW_W = 1280, VIEW_H = 720, GROUND_Y = 628;
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const mix = (a: string, b: string, k: number) => { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16); const r = ((A >> 16) & 255) * (1 - k) + ((B >> 16) & 255) * k, g = ((A >> 8) & 255) * (1 - k) + ((B >> 8) & 255) * k, bl = (A & 255) * (1 - k) + (B & 255) * k; return `rgb(${r | 0},${g | 0},${bl | 0})`; };
type G = CanvasRenderingContext2D;
function mountains(g: G, w: number, base: number, amp: number, col: string, snow = false, rough = 1) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, base); let x = 0, y = base - amp * 0.5; const peaks: [number, number][] = [];
    while (x < w) { const nx = x + 60 + rnd() * 160, ny = base - amp * (0.3 + rnd() * 0.7); const mx = (x + nx) / 2, my = Math.min(y, ny) - rnd() * amp * 0.25 * rough; g.quadraticCurveTo(mx, my, nx, ny); peaks.push([nx, ny]); x = nx; y = ny; }
    g.lineTo(w, base + 400); g.lineTo(0, base + 400); g.closePath(); g.fill();
    if (snow) { g.fillStyle = 'rgba(255,255,255,.75)'; for (const [px, py] of peaks) if (py < base - amp * 0.6) { g.beginPath(); g.moveTo(px - 30, py + 26); g.lineTo(px, py); g.lineTo(px + 34, py + 30); g.lineTo(px + 10, py + 20); g.closePath(); g.fill(); } }
}
function haze(g: G, w: number, y0: number, y1: number, col: string, a: number) { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, `rgba(0,0,0,0)`); gr.addColorStop(1, col.replace('rgb', 'rgba').replace(')', `,${a})`)); g.fillStyle = gr; g.fillRect(0, y0, w, y1 - y0); }
function pagoda(g: G, x: number, base: number, s: number, col: string, win?: string, tiers = 4) {
    g.fillStyle = col; let y = base, w = 120 * s;
    g.fillRect(x - w * 0.55, y - 14 * s, w * 1.1, 14 * s);
    for (let i = 0; i < tiers; i++) {
        const bw = w * (1 - i * 0.16), bh = 42 * s * (1 - i * 0.08); g.fillRect(x - bw * 0.38, y - bh, bw * 0.76, bh);
        if (win) { g.fillStyle = win; for (let k = -1; k <= 1; k++) g.fillRect(x + k * bw * 0.22 - 5 * s, y - bh * 0.7, 10 * s, bh * 0.45); g.fillStyle = col; }
        y -= bh; const rw = bw * 0.78; g.beginPath(); g.moveTo(x - rw, y + 6 * s); g.quadraticCurveTo(x - rw * 0.5, y - 4 * s, x - rw * 0.4, y - 16 * s); g.lineTo(x + rw * 0.4, y - 16 * s); g.quadraticCurveTo(x + rw * 0.5, y - 4 * s, x + rw, y + 6 * s); g.closePath(); g.fill(); y -= 16 * s;
    }
    g.fillRect(x - 3 * s, y - 40 * s, 6 * s, 40 * s); for (let i = 0; i < 4; i++) g.fillRect(x - 8 * s, y - 10 * s - i * 9 * s, 16 * s, 3 * s);
}
function tree(g: G, x: number, base: number, s: number, col: string, leaf: string, blossom = false) {
    g.strokeStyle = col; g.lineCap = 'round';
    const branch = (x0: number, y0: number, a: number, l: number, w: number, d: number) => { const x1 = x0 + Math.sin(a) * l, y1 = y0 - Math.cos(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); if (d > 0) { branch(x1, y1, a - 0.4 - rnd() * 0.3, l * 0.72, w * 0.68, d - 1); branch(x1, y1, a + 0.35 + rnd() * 0.3, l * 0.72, w * 0.68, d - 1); } else { g.fillStyle = leaf; for (let i = 0; i < (blossom ? 7 : 5); i++) { g.globalAlpha = 0.55 + rnd() * 0.45; g.beginPath(); g.arc(x1 + (rnd() - 0.5) * 40 * s, y1 + (rnd() - 0.5) * 30 * s, (12 + rnd() * 16) * s, 0, 7); g.fill(); } g.globalAlpha = 1; } };
    branch(x, base, (rnd() - 0.5) * 0.2, 90 * s, 16 * s, 4);
}
function bamboo(g: G, x: number, base: number, h: number, w: number, col: string) { g.fillStyle = col; g.fillRect(x, base - h, w, h); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = base - 40; y > base - h; y -= 46 + rnd() * 20) g.fillRect(x - 1, y, w + 2, 3); g.strokeStyle = col; g.lineWidth = 2; for (let i = 0; i < 4; i++) { const y = base - h * (0.3 + rnd() * 0.6); g.beginPath(); g.moveTo(x + w / 2, y); g.quadraticCurveTo(x + w / 2 + (rnd() - 0.5) * 70, y - 20, x + w / 2 + (rnd() - 0.5) * 110, y + 10); g.stroke(); } }
function castle(g: G, x: number, base: number, s: number, col: string, win: string) {
    g.fillStyle = col; const tower = (tx: number, w: number, h: number) => { g.fillRect(tx - w / 2, base - h, w, h); for (let i = 0; i < 4; i++) g.fillRect(tx - w / 2 + i * w / 3.5, base - h - 12 * s, w / 7, 12 * s); g.beginPath(); g.moveTo(tx - w / 2 - 6 * s, base - h - 12 * s); g.lineTo(tx, base - h - 70 * s); g.lineTo(tx + w / 2 + 6 * s, base - h - 12 * s); g.fill(); g.fillStyle = win; for (let k = 0; k < 3; k++) g.fillRect(tx - 4 * s, base - h * (0.3 + k * 0.22), 8 * s, 14 * s); g.fillStyle = col; };
    g.fillRect(x - 200 * s, base - 160 * s, 400 * s, 160 * s); tower(x - 210 * s, 70 * s, 260 * s); tower(x + 210 * s, 70 * s, 240 * s); tower(x, 90 * s, 340 * s);
    g.fillStyle = win; for (let i = -3; i <= 3; i++) if (i) g.fillRect(x + i * 45 * s - 4 * s, base - 110 * s, 8 * s, 16 * s);
}
function torii(g: G, x: number, base: number, s: number, col: string) { g.fillStyle = col; g.fillRect(x - 60 * s, base - 150 * s, 12 * s, 150 * s); g.fillRect(x + 48 * s, base - 150 * s, 12 * s, 150 * s); g.fillRect(x - 80 * s, base - 150 * s, 160 * s, 12 * s); g.beginPath(); g.moveTo(x - 95 * s, base - 165 * s); g.quadraticCurveTo(x, base - 180 * s, x + 95 * s, base - 165 * s); g.lineTo(x + 90 * s, base - 158 * s); g.lineTo(x - 90 * s, base - 158 * s); g.fill(); }
function lantern(g: G, x: number, base: number, s: number, col: string, glow: string) { g.fillStyle = col; g.fillRect(x - 4 * s, base - 70 * s, 8 * s, 70 * s); g.fillRect(x - 14 * s, base - 92 * s, 28 * s, 22 * s); g.beginPath(); g.moveTo(x - 20 * s, base - 92 * s); g.lineTo(x, base - 104 * s); g.lineTo(x + 20 * s, base - 92 * s); g.fill(); const gr = g.createRadialGradient(x, base - 81 * s, 1, x, base - 81 * s, 50 * s); gr.addColorStop(0, glow); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 50 * s, base - 131 * s, 100 * s, 100 * s); g.fillStyle = glow; g.fillRect(x - 9 * s, base - 88 * s, 18 * s, 14 * s); }
function clouds(g: G, w: number, y0: number, y1: number, col: string, n: number, a = 0.5) { for (let i = 0; i < n; i++) { const x = rnd() * w, y = y0 + rnd() * (y1 - y0), s = 0.6 + rnd(); g.fillStyle = col; g.globalAlpha = a * (0.4 + rnd() * 0.6); for (let k = 0; k < 7; k++) { g.beginPath(); g.ellipse(x + (k - 3) * 30 * s, y + Math.sin(k) * 8 * s, 46 * s, 20 * s, 0, 0, 7); g.fill(); } } g.globalAlpha = 1; }

export interface Painted { layers: Record<LayerName, HTMLCanvasElement>; fog: HTMLCanvasElement; lightRays: boolean }
export function paintArena(A: ArenaDef, tod: 'day' | 'dusk' | 'night' = 'day'): Painted {
    seed = A.id.split('').reduce((s, c) => s * 31 + c.charCodeAt(0), 7) % 2147483647 || 1;
    let sky = A.sky, cel = A.celestial;
    if (A.tod && tod === 'night') { sky = ['#060a18', '#141c3a', '#2a3060']; cel = 'moon'; } else if (A.tod && tod === 'dusk') { sky = ['#2a1a3a', '#c05a4a', '#ffb070']; }
    const out = {} as Record<LayerName, HTMLCanvasElement>, H = VIEW_H;
    // SKY
    { const [c, g] = mk(VIEW_W, H); const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, sky[0]); gr.addColorStop(0.55, sky[1]); gr.addColorStop(1, sky[2]); g.fillStyle = gr; g.fillRect(0, 0, VIEW_W, H);
      if (A.motif === 'temple' || cel === 'moon' || A.motif === 'throne') for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.7})`; g.fillRect(rnd() * VIEW_W, rnd() * H * 0.55, 1.5, 1.5); }
      if (cel !== 'none') { const cx = A.celX * VIEW_W, cy = A.celY * H, r = cel === 'sun' ? 46 : 92; const col = cel === 'bloodmoon' ? '#ff4a3a' : tod === 'night' && A.tod ? '#f4f0dc' : A.celColor;
        const gl = g.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 6); gl.addColorStop(0, col.length === 7 ? col + '88' : col); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.fillRect(0, 0, VIEW_W, H);
        g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); if (cel !== 'sun') { g.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(cx + (rnd() - 0.5) * r * 1.2, cy + (rnd() - 0.5) * r * 1.2, r * (0.08 + rnd() * 0.15), 0, 7); g.fill(); } } }
      clouds(g, VIEW_W, H * 0.1, H * 0.5, mix(sky[2], '#ffffff', 0.4), 9, A.motif === 'castle' ? 0.6 : 0.4);
      out.sky = c; }
    const wide = (k: number) => Math.round(VIEW_W + 1400 * k + 400);
    // FAR
    { const w = wide(LAYER.far), [c, g] = mk(w, H); mountains(g, w, A.motif === 'sky' ? 560 : 520, A.motif === 'snow' ? 330 : 240, A.far, A.motif === 'snow' || A.motif === 'temple', 1.2);
      if (A.motif === 'sky') clouds(g, w, 470, 600, '#ffffff', 26, 0.8);
      if (A.motif === 'volcano' || A.motif === 'fire') { g.fillStyle = 'rgba(255,120,40,.5)'; for (let i = 0; i < 6; i++) { const x = rnd() * w; g.fillRect(x, 300 + rnd() * 200, 3 + rnd() * 5, 300); } }
      haze(g, w, 300, 600, mix(A.fog, A.fog, 0), A.fogA * 2.2); out.far = c; }
    // MID: architecture
    { const w = wide(LAYER.mid), [c, g] = mk(w, H), base = 600, col = A.mid, win = A.motif === 'sky' ? '#ffe8a0' : A.motif === 'throne' || A.motif === 'fire' ? '#ff6a2a' : '#ffb04a';
      mountains(g, w, 600, 120, mix(A.far, A.mid, 0.5), false, 0.6);
      switch (A.motif) {
          case 'temple': pagoda(g, w * 0.5, base, 2.1, col, win, 5); pagoda(g, w * 0.2, base, 1.2, col, win, 3); pagoda(g, w * 0.82, base, 1.4, col, win, 4); g.fillStyle = 'rgba(200,220,255,.35)'; g.fillRect(w * 0.66, 250, 26, 350); break;
          case 'garden': for (let i = 0; i < 4; i++) pagoda(g, w * (0.15 + i * 0.25), base, 0.8 + rnd() * 0.5, col, undefined, 2 + (i % 2)); break;
          case 'castle': castle(g, w * 0.5, base, 1.3, col, '#ffcf6a'); castle(g, w * 0.12, base, 0.6, col, '#ffcf6a'); break;
          case 'fire': for (let i = 0; i < 7; i++) pagoda(g, w * (0.08 + i * 0.14), base, 0.7 + rnd() * 0.6, col, win, 2 + (i % 3)); break;
          case 'snow': pagoda(g, w * 0.45, base, 1.4, col, '#ffd08a', 3); for (let i = 0; i < 12; i++) { g.fillStyle = col; const x = rnd() * w; g.beginPath(); g.moveTo(x, base); g.lineTo(x + 20, base - 120 - rnd() * 60); g.lineTo(x + 40, base); g.fill(); } break;
          case 'bridge': g.fillStyle = col; for (let i = 0; i < 6; i++) { const x = w * (i / 5); g.fillRect(x - 25, 430, 50, 300); } g.beginPath(); g.moveTo(0, 440); for (let x = 0; x <= w; x += 20) g.lineTo(x, 430 - Math.sin(x / w * Math.PI * 5) * 30); g.lineTo(w, 470); g.lineTo(0, 470); g.fill(); break;
          case 'throne': g.fillStyle = col; for (let i = 0; i < 8; i++) { const x = w * (0.06 + i * 0.125); g.fillRect(x - 22, 160, 44, 460); g.fillRect(x - 32, 150, 64, 20); } g.fillRect(w * 0.5 - 120, 300, 240, 300); g.beginPath(); g.moveTo(w * 0.5 - 140, 300); g.lineTo(w * 0.5, 120); g.lineTo(w * 0.5 + 140, 300); g.fill(); g.fillStyle = '#ff3a2a'; g.globalAlpha = 0.6; g.fillRect(w * 0.5 - 8, 200, 16, 60); g.globalAlpha = 1; break;
          case 'bamboo': for (let i = 0; i < 40; i++) bamboo(g, rnd() * w, base + 40, 500 + rnd() * 200, 10 + rnd() * 8, col); break;
          case 'volcano': g.fillStyle = col; g.beginPath(); g.moveTo(w * 0.3, base); g.lineTo(w * 0.45, 240); g.lineTo(w * 0.55, 240); g.lineTo(w * 0.7, base); g.fill(); { const gr = g.createRadialGradient(w * 0.5, 240, 5, w * 0.5, 240, 200); gr.addColorStop(0, 'rgba(255,140,40,.9)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.fillRect(w * 0.3, 40, w * 0.4, 400); } break;
          case 'sky': pagoda(g, w * 0.5, base, 1.8, col, win, 4); pagoda(g, w * 0.25, base - 30, 1.0, col, win, 3); pagoda(g, w * 0.75, base - 20, 1.1, col, win, 3); break;
      }
      haze(g, w, 380, 620, mix(A.fog, A.fog, 0), A.fogA * 1.6); out.mid = c; }
    // NEAR: trees / props
    { const w = wide(LAYER.near), [c, g] = mk(w, H), base = 640, col = A.near;
      const leaf = A.motif === 'garden' || A.motif === 'temple' ? '#c86a9a' : A.motif === 'fire' || A.motif === 'volcano' ? '#3a120a' : A.motif === 'snow' ? '#dfe8f0' : A.motif === 'bridge' ? '#a0502a' : mix(col, '#2a4a2a', 0.4);
      for (let i = 0; i < 6; i++) { const x = (i + 0.3 + rnd() * 0.4) * w / 6; if (A.motif === 'bamboo') { for (let k = 0; k < 4; k++) bamboo(g, x + k * 22, base + 20, 700, 16, col); } else if (A.motif === 'castle' || A.motif === 'throne') { g.fillStyle = col; g.fillRect(x - 30, 200, 60, 460); g.fillRect(x - 42, 190, 84, 24); if (A.motif === 'throne') { g.fillStyle = 'rgba(255,60,40,.5)'; g.fillRect(x - 6, 260, 12, 40); } } else if (A.motif === 'sky') { clouds(g, w, 520, 640, '#ffffff', 3, 0.9); } else tree(g, x, base, 1.4 + rnd() * 0.6, col, leaf, leaf === '#c86a9a'); }
      if (A.motif === 'temple' || A.motif === 'garden' || A.motif === 'bridge') for (let i = 0; i < 5; i++) lantern(g, (i + 0.5) * w / 5, base, 1.1, col, 'rgba(255,190,90,.95)');
      if (A.motif === 'garden') torii(g, w * 0.5, base, 1.6, '#3a0e0e');
      out.near = c; }
    // GROUND
    { const w = wide(LAYER.ground), [c, g] = mk(w, H), y = GROUND_Y;
      const gc = A.ground, gr = g.createLinearGradient(0, y, 0, H); gr.addColorStop(0, mix(gc, A.light, 0.25)); gr.addColorStop(0.15, gc); gr.addColorStop(1, mix(gc, '#000000', 0.6)); g.fillStyle = gr; g.fillRect(0, y, w, H - y);
      if (A.motif === 'bridge' || A.motif === 'sky' || A.motif === 'throne' || A.motif === 'castle') { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 40, H); g.stroke(); } }
      g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 260; i++) { g.beginPath(); g.ellipse(rnd() * w, y + 6 + rnd() * (H - y), 4 + rnd() * 14, 2 + rnd() * 4, 0, 0, 7); g.fill(); }
      if (A.motif === 'garden' || A.motif === 'bamboo' || A.motif === 'temple') { g.fillStyle = A.motif === 'temple' ? '#c86a9a' : '#e8a8c8'; for (let i = 0; i < 300; i++) { g.globalAlpha = 0.3 + rnd() * 0.5; g.fillRect(rnd() * w, y + rnd() * 40, 3, 2); } g.globalAlpha = 1; }
      if (A.motif === 'volcano' || A.motif === 'fire') { g.strokeStyle = 'rgba(255,110,30,.7)'; g.lineWidth = 2; for (let i = 0; i < 30; i++) { let x = rnd() * w, yy = y + 10 + rnd() * 70; g.beginPath(); g.moveTo(x, yy); for (let k = 0; k < 5; k++) { x += 10 + rnd() * 20; yy += (rnd() - 0.5) * 8; g.lineTo(x, yy); } g.stroke(); } }
      out.ground = c; }
    // FOREGROUND grass / branches (dark, blurred feel)
    { const w = wide(LAYER.fg), [c, g] = mk(w, H); g.fillStyle = '#030305';
      if (A.motif !== 'sky' && A.motif !== 'throne' && A.motif !== 'castle') for (let x = 0; x < w; x += 3) { const hh = 10 + rnd() * (rnd() < 0.08 ? 60 : 26); g.beginPath(); g.moveTo(x, H); g.lineTo(x + 1.5 + (rnd() - 0.5) * 8, H - hh); g.lineTo(x + 3, H); g.fill(); }
      else g.fillRect(0, H - 14, w, 14);
      if (A.motif === 'garden' || A.motif === 'bamboo' || A.motif === 'temple') { g.strokeStyle = '#030305'; g.lineWidth = 9; g.beginPath(); g.moveTo(-20, 40); g.quadraticCurveTo(220, 90, 420, 30); g.stroke(); g.fillStyle = A.motif === 'bamboo' ? '#050806' : '#1a0710'; for (let i = 0; i < 30; i++) { g.beginPath(); g.ellipse(rnd() * 420, 30 + rnd() * 70, 14, 6, rnd() * 3, 0, 7); g.fill(); } }
      out.fg = c; }
    const [fc, fg] = mk(1024, 256); for (let i = 0; i < 60; i++) { const x = rnd() * 1024, y = 60 + rnd() * 140, r = 40 + rnd() * 90; const gr = fg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); fg.fillStyle = gr; fg.fillRect(x - r, y - r, r * 2, r * 2); }
    return { layers: out, fog: fc, lightRays: cel === 'sun' || cel === 'moon' };
}
