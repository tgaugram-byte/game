import Phaser from 'phaser';
/**
 * Pooled VFX drawn with additive Graphics: sparks, flashes, energy rings, slash arcs, lightning bolts,
 * fire, dark smoke, runes, shockwaves, debris and ambient particles. Everything is triggered by battle events.
 */
interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: number; kind: string; rot: number; g: number }
export class FX {
    add: Phaser.GameObjects.Graphics; norm: Phaser.GameObjects.Graphics; ps: P[] = []; rings: { x: number; y: number; r: number; max: number; t: number; T: number; color: number; w: number }[] = [];
    bolts: { pts: number[]; t: number; color: number }[] = []; slashes: { x: number; y: number; r: number; a0: number; a1: number; t: number; color: number; face: number }[] = [];
    flash = 0; flashColor = 0xffffff; shakeT = 0;
    constructor(scene: Phaser.Scene, depth: number) {
        this.norm = scene.add.graphics().setDepth(depth - 1);
        this.add = scene.add.graphics().setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
    }
    emit(kind: string, x: number, y: number, n: number, color: number, spd = 1, size = 1) {
        for (let i = 0; i < n; i++) {
            if (this.ps.length > 900) this.ps.shift();
            const a = Math.random() * Math.PI * 2, u = Math.random(), p: P = { x, y, vx: 0, vy: 0, life: 1, max: 1, size, color, kind, rot: a, g: 0 };
            switch (kind) {
                case 'spark': p.vx = Math.cos(a) * (200 + u * 700) * spd; p.vy = Math.sin(a) * (200 + u * 600) * spd - 150; p.max = 0.25 + u * 0.3; p.g = 900; break;
                case 'ember': p.vx = (Math.random() - 0.5) * 60; p.vy = -40 - u * 80; p.max = 1.5 + u; p.size = (1.5 + u * 2) * size; break;
                case 'smoke': p.vx = (Math.random() - 0.5) * 80 * spd; p.vy = -30 - u * 60; p.max = 0.8 + u * 0.6; p.size = (18 + u * 26) * size; break;
                case 'fire': p.vx = Math.cos(a) * 120 * spd * u; p.vy = -90 - u * 160; p.max = 0.35 + u * 0.3; p.size = (10 + u * 16) * size; break;
                case 'orb': p.vx = Math.cos(a) * 260 * spd * u; p.vy = Math.sin(a) * 260 * spd * u; p.max = 0.5 + u * 0.4; p.size = (3 + u * 5) * size; break;
                case 'debris': p.vx = (Math.random() - 0.5) * 500 * spd; p.vy = -200 - u * 450; p.max = 0.8 + u * 0.5; p.g = 1400; p.size = (2 + u * 5) * size; break;
                case 'dust': p.vx = (Math.random() - 0.5) * 220 * spd; p.vy = -20 - u * 40; p.max = 0.6 + u * 0.5; p.size = (8 + u * 14) * size; break;
                case 'rune': p.vx = 0; p.vy = -20; p.max = 0.9; p.size = 26 * size; break;
            }
            p.life = p.max; this.ps.push(p);
        }
    }
    ring(x: number, y: number, max: number, color: number, T = 0.35, w = 6) { this.rings.push({ x, y, r: 4, max, t: T, T, color, w }); }
    bolt(x: number, y0: number, y1: number, color: number) { const pts: number[] = []; let xx = x; for (let y = y0; y <= y1; y += 26) { pts.push(xx, y); xx = x + (Math.random() - 0.5) * 50; } pts.push(x, y1); this.bolts.push({ pts, t: 0.3, color }); }
    slash(x: number, y: number, r: number, face: number, color: number) { this.slashes.push({ x, y, r, a0: -1.2, a1: 1.0, t: 0.22, color, face }); }
    shake(t: number) { this.shakeT = Math.max(this.shakeT, t); }
    update(dt: number) {
        const A = this.add, N = this.norm; A.clear(); N.clear();
        for (const p of this.ps) {
            p.life -= dt; if (p.life <= 0) continue; const k = p.life / p.max;
            p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
            switch (p.kind) {
                case 'spark': A.lineStyle(2.5 * p.size, p.color, k); A.lineBetween(p.x, p.y, p.x - p.vx * 0.025, p.y - p.vy * 0.025); break;
                case 'smoke': case 'dust': N.fillStyle(p.kind === 'smoke' ? 0x0a0810 : 0x8a7a6a, (p.kind === 'smoke' ? 0.55 : 0.35) * k); N.fillCircle(p.x, p.y, p.size * (1.6 - k * 0.6)); break;
                case 'debris': N.fillStyle(0x0a0a0c, 1); N.fillRect(p.x, p.y, p.size, p.size); break;
                case 'rune': { A.lineStyle(2, p.color, k); A.strokeCircle(p.x, p.y, p.size); for (let i = 0; i < 6; i++) { const a = p.rot + i * 1.047 + (1 - k) * 2; A.lineBetween(p.x + Math.cos(a) * p.size * 0.5, p.y + Math.sin(a) * p.size * 0.5, p.x + Math.cos(a) * p.size, p.y + Math.sin(a) * p.size); } break; }
                default: A.fillStyle(p.color, k * 0.9); A.fillCircle(p.x, p.y, p.size * (p.kind === 'fire' ? 0.6 + k * 0.6 : 1)); if (p.kind !== 'ember') { A.fillStyle(0xffffff, k * 0.5); A.fillCircle(p.x, p.y, p.size * 0.35); }
            }
        }
        this.ps = this.ps.filter(p => p.life > 0);
        for (const r of this.rings) { r.t -= dt; const k = 1 - r.t / r.T; A.lineStyle(r.w * (1 - k) + 1, r.color, 1 - k); A.strokeEllipse(r.x, r.y, (r.r + k * r.max) * 2, (r.r + k * r.max) * 0.7); }
        this.rings = this.rings.filter(r => r.t > 0);
        for (const b of this.bolts) { b.t -= dt; const k = b.t / 0.3; A.lineStyle(10, b.color, 0.35 * k); A.strokePoints(ptsV(b.pts)); A.lineStyle(3, 0xffffff, k); A.strokePoints(ptsV(b.pts)); }
        this.bolts = this.bolts.filter(b => b.t > 0);
        for (const s of this.slashes) { s.t -= dt; const k = s.t / 0.22; A.lineStyle(14 * k + 2, s.color, k * 0.8); A.beginPath(); const a0 = s.face > 0 ? s.a0 : Math.PI - s.a1, a1 = s.face > 0 ? s.a1 : Math.PI - s.a0; A.arc(s.x, s.y, s.r, a0, a1, false); A.strokePath(); A.lineStyle(3, 0xffffff, k); A.beginPath(); A.arc(s.x, s.y, s.r, a0, a1, false); A.strokePath(); }
        this.slashes = this.slashes.filter(s => s.t > 0);
        if (this.flash > 0) this.flash -= dt * 3; this.shakeT = Math.max(0, this.shakeT - dt);
    }
}
const ptsV = (a: number[]) => { const o: { x: number; y: number }[] = []; for (let i = 0; i < a.length; i += 2) o.push({ x: a[i], y: a[i + 1] }); return o; };
