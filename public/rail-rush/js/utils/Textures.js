import * as THREE from 'three';

/**
 * All textures are drawn at runtime on HTML5 canvas: no image files to download or lose.
 * Each generator paints into a canvas and wraps it in a CanvasTexture (sRGB, repeat, anisotropy).
 */
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

export function canvasTex(w, h, draw, repeat = [1, 1]) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 8;
    return t;
}

/** Speckled noise: thousands of small stones in warm greys. */
function speckle(g, w, h, n, base, spread, size) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
        const v = spread[0] + Math.random() * spread[1];
        g.fillStyle = `rgb(${v + 18},${v + 6},${v - 8})`;
        const s = size[0] + Math.random() * size[1];
        g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, s, s * rnd(0.6, 1), Math.random() * 3, 0, 7); g.fill();
    }
}

export const TAGS = ['ВЕТЕР', 'RUSH!', 'БЕГИ', 'ZOOM', 'ТИМУР', 'ЛЕЙЛА', 'GO!', 'РЕЛЬС', '777', 'WOW', 'NEON', 'ХОП'];
const SPRAY = ['#ff2e88', '#19f0e0', '#ffd23f', '#8b5cff', '#3dff8a', '#ff7a2e'];

/** A spray-paint tag: thick dark outline, two-tone gradient fill, white highlight, drips and overspray dots. */
function tag(g, x, y, size, rot) {
    const txt = pick(TAGS), c1 = pick(SPRAY), c2 = pick(SPRAY);
    g.save(); g.translate(x, y); g.rotate(rot);
    g.font = `900 ${size}px "Russo One", Impact, "Arial Black", sans-serif`;
    g.lineJoin = 'round'; g.lineWidth = size * 0.2; g.strokeStyle = '#140a26'; g.strokeText(txt, 0, 0);
    const gr = g.createLinearGradient(0, -size, 0, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.fillText(txt, 0, 0);
    g.lineWidth = Math.max(2, size * 0.04); g.strokeStyle = 'rgba(255,255,255,.85)'; g.strokeText(txt, -size * 0.03, -size * 0.04);
    const wTxt = g.measureText(txt).width;
    g.fillStyle = c2; for (let i = 0; i < 6; i++) { const dx = Math.random() * wTxt; const dl = rnd(10, size * 0.6); g.fillRect(dx, 0, 3, dl); g.beginPath(); g.arc(dx + 1.5, dl, 3, 0, 7); g.fill(); }
    g.restore();
    for (let i = 0; i < 70; i++) { g.fillStyle = c1; g.globalAlpha = 0.35; g.beginPath(); g.arc(x + rnd(-20, size * 3), y + rnd(-size, 20), Math.random() * 2.5, 0, 7); g.fill(); }
    g.globalAlpha = 1;
}

export function buildTextures() {
    const T = {};
    T.gravel = canvasTex(512, 512, (g, w, h) => speckle(g, w, h, 9000, '#6f5f52', [60, 90], [1, 2.5]), [10, 10]);
    // one track tile = 4 sleepers over 3.2 m; rails are separate metal meshes
    T.track = canvasTex(256, 512, (g, w, h) => {
        speckle(g, w, h, 3500, '#625347', [55, 80], [1, 2]);
        for (let y = 0; y < h; y += 128) {
            g.fillStyle = '#3e2b1e'; g.fillRect(14, y + 44, w - 28, 40);
            g.fillStyle = '#5a3f2c'; g.fillRect(14, y + 44, w - 28, 8);
            g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(14, y + 84, w - 28, 6);
            g.fillStyle = '#2b2b30'; for (const x of [52, w - 60]) g.fillRect(x, y + 50, 10, 28); // rail plates
        }
    });
    T.trackNormalish = null;
    // facades with pointed-arch windows (Central-Asian flavour), some lit
    const facade = (base, trim) => canvasTex(256, 512, (g, w, h) => {
        g.fillStyle = base; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 12) for (let x = (y / 12) % 2 ? -12 : 0; x < w; x += 24) { g.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.08})`; g.fillRect(x + 1, y + 1, 22, 10); }
        for (let fy = 0; fy < 4; fy++) for (let fx = 0; fx < 3; fx++) {
            const x = 22 + fx * 80, y = 30 + fy * 120, lit = Math.random() < 0.45;
            g.fillStyle = trim; g.fillRect(x - 6, y - 6, 56, 92);
            g.fillStyle = lit ? '#ffcf6e' : '#1f2742';
            g.beginPath(); g.moveTo(x, y + 80); g.lineTo(x, y + 26); g.quadraticCurveTo(x, y, x + 22, y - 2); g.quadraticCurveTo(x + 44, y, x + 44, y + 26); g.lineTo(x + 44, y + 80); g.fill();
            if (lit) { g.fillStyle = 'rgba(255,240,200,.5)'; g.fillRect(x + 6, y + 30, 8, 44); }
        }
    });
    T.facades = [facade('#d9a273', '#f0d6b0'), facade('#c97b5d', '#efc39b'), facade('#b99674', '#e9dcc0'), facade('#8f6a8f', '#d8c3e0')];
    // emissive version of the same windows for bloom (only lit panes are bright)
    T.brick = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#8c4a3a'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) { const v = Math.random() * 30; g.fillStyle = `rgb(${130 + v},${62 + v * 0.5},${48 + v * 0.4})`; g.fillRect(x + 1, y + 1, 30, 14); }
    });
    // graffiti walls: bricks + 2 big tags each
    T.graffiti = [0, 1, 2, 3].map(() => canvasTex(1024, 256, (g, w, h) => {
        g.fillStyle = '#7f4436'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) { const v = Math.random() * 26; g.fillStyle = `rgb(${120 + v},${64 + v * 0.5},${52 + v * 0.4})`; g.fillRect(x + 1, y + 1, 30, 14); }
        tag(g, rnd(30, 120), rnd(170, 210), rnd(90, 120), rnd(-0.12, 0.06));
        tag(g, rnd(520, 640), rnd(170, 210), rnd(80, 110), rnd(-0.08, 0.1));
    }));
    // train sides: livery, windows, logo and a fresh tag
    const trainSide = (body, stripe, logo) => canvasTex(1024, 256, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, body); gr.addColorStop(1, shade(body, -0.25));
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, w, 8);
        g.fillStyle = stripe; g.fillRect(0, 168, w, 24); g.fillRect(0, 198, w, 7);
        for (let i = 0; i < 8; i++) {
            const x = 22 + i * 126; g.fillStyle = '#121a30'; g.fillRect(x, 46, 96, 80);
            const wg = g.createLinearGradient(x, 46, x + 96, 126); wg.addColorStop(0, 'rgba(170,230,255,.55)'); wg.addColorStop(0.5, 'rgba(60,110,160,.25)'); wg.addColorStop(1, 'rgba(170,230,255,.4)');
            g.fillStyle = wg; g.fillRect(x + 4, 50, 88, 72); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 5; g.strokeRect(x, 46, 96, 80);
        }
        g.fillStyle = 'rgba(0,0,0,.3)'; for (const x of [248, 760]) { g.fillRect(x, 20, 70, 150); g.strokeStyle = 'rgba(255,255,255,.2)'; g.strokeRect(x, 20, 70, 150); }
        g.font = '900 30px "Russo One", Impact, sans-serif'; g.fillStyle = '#fff'; g.fillText(logo, 22, 160);
        if (Math.random() < 0.75) tag(g, rnd(340, 600), 248, rnd(56, 72), rnd(-0.08, 0.04));
    });
    T.trains = [trainSide('#2f7de1', '#ffd23f', 'ВЕТЕР-ЭКСПРЕСС'), trainSide('#e2403f', '#ffffff', 'ГОРОД ВЕТРОВ'), trainSide('#14a37a', '#ffd23f', 'РЕЛЬС 9'), trainSide('#7b5cff', '#19f0e0', 'НОЧНОЙ')];
    T.trainFront = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#d6dbe3'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#121a30'; g.fillRect(26, 36, 204, 96);
        const wg = g.createLinearGradient(26, 36, 230, 132); wg.addColorStop(0, 'rgba(170,230,255,.6)'); wg.addColorStop(1, 'rgba(60,110,160,.2)'); g.fillStyle = wg; g.fillRect(32, 42, 192, 84);
        g.fillStyle = '#ffd23f'; g.fillRect(0, 168, w, 22);
        g.fillStyle = '#222'; g.fillRect(96, 200, 64, 40);
    });
    T.stripes = canvasTex(256, 64, (g, w, h) => {
        g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
        for (let x = -64; x < w + 64; x += 64) { g.fillStyle = '#e2283f'; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, 0); g.lineTo(x + 64, 0); g.lineTo(x + 32, h); g.fill(); }
    });
    T.sign = canvasTex(512, 160, (g, w, h) => {
        g.fillStyle = '#ffd23f'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#140a26'; for (let x = -60; x < w; x += 60) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 30, 0); g.lineTo(x + 50, 0); g.lineTo(x + 20, h); g.fill(); }
        g.fillStyle = '#140a26'; g.fillRect(96, 26, 320, 108);
        g.fillStyle = '#fff'; g.font = '900 58px "Russo One", Impact, sans-serif'; g.textAlign = 'center'; g.fillText('ПРИГНИСЬ', 256, 102);
    });
    T.tiles = canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#138fa6'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { g.fillStyle = (x + y) % 64 ? '#1fc7d6' : '#0b6f86'; g.beginPath(); g.moveTo(x + 16, y + 2); g.lineTo(x + 30, y + 16); g.lineTo(x + 16, y + 30); g.lineTo(x + 2, y + 16); g.fill(); g.fillStyle = '#ffe9a8'; g.fillRect(x + 14, y + 14, 4, 4); }
    }, [4, 2]);
    T.tunnel = canvasTex(512, 512, (g, w, h) => {
        g.fillStyle = '#3b3640'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 64) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, w, 4); }
        for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
        tag(g, 40, 300, 90, -0.05);
    }, [6, 2]);
    T.sky = canvasTex(4, 1024, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#120a2e'); gr.addColorStop(0.3, '#3a1d6e'); gr.addColorStop(0.5, '#9c3f8f'); gr.addColorStop(0.62, '#ff6a6a'); gr.addColorStop(0.72, '#ffae6b'); gr.addColorStop(0.8, '#ffd9a0'); gr.addColorStop(1, '#ffe6bf');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    T.skyline = canvasTex(2048, 256, (g, w, h) => {
        // far city silhouette with domes and minarets, drawn once around the horizon
        g.fillStyle = '#2a1840';
        let x = 0; while (x < w) {
            const bw = rnd(40, 110), bh = rnd(40, 150); g.fillRect(x, h - bh, bw, bh);
            if (Math.random() < 0.3) { g.beginPath(); g.arc(x + bw / 2, h - bh, bw * 0.35, Math.PI, 0); g.fill(); }
            if (Math.random() < 0.15) { g.fillRect(x + bw * 0.8, h - bh - 90, 10, 90); g.beginPath(); g.moveTo(x + bw * 0.8 - 4, h - bh - 90); g.lineTo(x + bw * 0.8 + 5, h - bh - 116); g.lineTo(x + bw * 0.8 + 14, h - bh - 90); g.fill(); }
            for (let k = 0; k < 6; k++) if (Math.random() < 0.5) { g.fillStyle = '#ffcf6e'; g.fillRect(x + rnd(4, bw - 8), h - rnd(10, bh - 6), 4, 5); g.fillStyle = '#2a1840'; }
            x += bw + rnd(0, 20);
        }
    });
    T.skyline.wrapT = THREE.ClampToEdgeWrapping;
    return T;
}

/** Lighten (amt>0) or darken (amt<0) a hex colour. */
export function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = (c) => Math.round(Math.max(0, Math.min(255, amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
    return '#' + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1);
}

/** Round icon for a power-up, drawn on canvas (used in the 3D billboard and in the HUD). */
export function powerIcon(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const col = { jet: '#ff8a1f', shoes: '#2fd36a', magnet: '#ff3d5a', board: '#19c8ff' }[kind];
    const gr = g.createRadialGradient(54, 46, 8, 64, 64, 62); gr.addColorStop(0, '#fff'); gr.addColorStop(0.28, col); gr.addColorStop(1, shade(col, -0.35));
    g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.lineWidth = 7; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#fff'; g.strokeStyle = '#fff';
    if (kind === 'magnet') { g.lineWidth = 16; g.beginPath(); g.arc(64, 58, 25, Math.PI, 0, true); g.stroke(); g.fillRect(31, 52, 16, 28); g.fillRect(81, 52, 16, 28); g.fillStyle = '#c8d2e0'; g.fillRect(31, 78, 16, 12); g.fillRect(81, 78, 16, 12); }
    if (kind === 'jet') { g.beginPath(); g.moveTo(64, 20); g.quadraticCurveTo(92, 52, 80, 88); g.lineTo(48, 88); g.quadraticCurveTo(36, 52, 64, 20); g.fill(); g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(50, 90); g.lineTo(64, 114); g.lineTo(78, 90); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(64, 54, 9, 0, 7); g.fill(); }
    if (kind === 'shoes') { g.beginPath(); g.moveTo(24, 84); g.lineTo(28, 40); g.lineTo(58, 40); g.lineTo(62, 62); g.quadraticCurveTo(104, 64, 104, 84); g.closePath(); g.fill(); g.fillStyle = '#ffd23f'; g.fillRect(22, 84, 84, 10); g.strokeStyle = col; g.lineWidth = 4; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(34, 48 + i * 9); g.lineTo(54, 48 + i * 9); g.stroke(); } }
    if (kind === 'board') { g.save(); g.translate(64, 64); g.rotate(-0.5); g.beginPath(); g.roundRect(-44, -13, 88, 26, 13); g.fill(); g.fillStyle = '#ffd23f'; g.fillRect(-10, -13, 8, 26); g.restore(); }
    return c;
}
