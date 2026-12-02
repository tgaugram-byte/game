import * as THREE from 'three';
/** All textures are painted procedurally on canvases (no external assets). */
let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function mk(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')!, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, col: () => string, size = 2) { for (let i = 0; i < n; i++) { g.fillStyle = col(); g.fillRect(r() * w, r() * h, size * (0.5 + r()), size * (0.5 + r())); } }
function stains(g: CanvasRenderingContext2D, w: number, h: number, n: number, rgb: string, a = 0.18, low = false) { for (let i = 0; i < n; i++) { const x = r() * w, y = low ? h * (0.75 + r() * 0.3) : r() * h, rr = 20 + r() * 90; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(${rgb},${a * (0.4 + r())})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } }
export const TEX = {
    /** Level 0 wallpaper: mono-yellow with faint chevron stripes, water stains and grime near the floor. */
    wallpaper: () => mk(512, 512, (g, w, h) => {
        g.fillStyle = '#c9b45c'; g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 32) { g.fillStyle = x % 64 ? 'rgba(255,240,170,0.10)' : 'rgba(120,100,30,0.10)'; g.fillRect(x, 0, 16, h); }
        g.strokeStyle = 'rgba(140,115,40,0.18)'; g.lineWidth = 2; for (let y = 0; y < h; y += 24) for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x + 8, y); g.lineTo(x + 16, y + 8); g.stroke(); }
        speckle(g, w, h, 3000, () => `rgba(${90 + r() * 60},${80 + r() * 40},20,${r() * 0.12})`);
        stains(g, w, h, 6, '120,95,30', 0.22); stains(g, w, h, 8, '80,70,30', 0.3, true);
        const gr = g.createLinearGradient(0, h * 0.85, 0, h); gr.addColorStop(0, 'rgba(60,50,20,0)'); gr.addColorStop(1, 'rgba(60,50,20,0.45)'); g.fillStyle = gr; g.fillRect(0, h * 0.85, w, h * 0.15);
        g.fillStyle = '#8a7a3c'; g.fillRect(0, h - 10, w, 10);
    }),
    /** Moist, mottled carpet. */
    carpet: () => mk(512, 512, (g, w, h) => {
        g.fillStyle = '#857436'; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 26000, () => { const v = r(); return v < 0.5 ? `rgba(60,50,20,${r() * 0.35})` : `rgba(170,150,80,${r() * 0.25})`; }, 2);
        stains(g, w, h, 10, '50,40,15', 0.35); stains(g, w, h, 4, '30,40,25', 0.25);
    }),
    /** Suspended ceiling tiles with perforations. */
    ceiling: () => mk(256, 256, (g, w, h) => {
        g.fillStyle = '#d6cfaa'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1800, () => `rgba(120,110,80,${r() * 0.5})`, 1.4);
        stains(g, w, h, 2, '150,120,60', 0.3); g.fillStyle = '#9a9378'; g.fillRect(0, 0, w, 4); g.fillRect(0, 0, 4, h);
    }),
    concrete: () => mk(512, 512, (g, w, h) => {
        g.fillStyle = '#76756f'; g.fillRect(0, 0, w, h); speckle(g, w, h, 20000, () => `rgba(${r() < 0.5 ? '40,40,40' : '170,170,165'},${r() * 0.25})`, 2);
        stains(g, w, h, 10, '30,32,30', 0.3); stains(g, w, h, 8, '40,35,25', 0.35, true);
        g.strokeStyle = 'rgba(30,30,30,0.5)'; g.lineWidth = 1.5; for (let i = 0; i < 6; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 40; y += r() * 30; g.lineTo(x, y); } g.stroke(); }
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, w, 3); g.fillRect(0, h / 2, w, 2);
    }),
    floorConcrete: () => mk(512, 512, (g, w, h) => {
        g.fillStyle = '#4e4d49'; g.fillRect(0, 0, w, h); speckle(g, w, h, 20000, () => `rgba(${r() < 0.5 ? '20,20,20' : '120,120,115'},${r() * 0.3})`, 2);
        stains(g, w, h, 6, '15,20,25', 0.6); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
    }),
    metal: () => mk(256, 256, (g, w, h) => {
        g.fillStyle = '#3a2f28'; g.fillRect(0, 0, w, h); speckle(g, w, h, 8000, () => `rgba(${r() < 0.5 ? '120,60,30' : '20,15,12'},${r() * 0.5})`, 2);
        stains(g, w, h, 8, '140,70,30', 0.4);
        for (let y = 0; y < h; y += 64) { g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, y, w, 4); }
    }),
    /** Glowing fluorescent panel (used as emissive map). */
    panel: () => mk(128, 128, (g, w, h) => {
        g.fillStyle = '#9a9488'; g.fillRect(0, 0, w, h); const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#fffbe8'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#fffbe8');
        g.fillStyle = gr; g.fillRect(8, 8, w - 16, h - 16); g.strokeStyle = 'rgba(160,150,120,0.6)'; g.lineWidth = 2; for (let x = 16; x < w - 8; x += 12) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x, h - 8); g.stroke(); }
    }, false),
    label: () => mk(128, 64, (g, w, h) => { g.fillStyle = '#e8f0f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a6a8a'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText('ALMOND', w / 2, 26); g.fillText('WATER', w / 2, 48); }, false),
    exit: () => mk(256, 96, (g, w, h) => { g.fillStyle = '#100'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff2a1a'; g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', w / 2, h / 2 + 4); }, false)
};
