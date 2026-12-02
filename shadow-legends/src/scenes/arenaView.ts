import Phaser from 'phaser';
import type { ArenaDef, ParticleKind } from '../config/arenas';
import { paintArena, LAYER, LayerName, VIEW_W, VIEW_H, GROUND_Y } from '../arenas/paint';
import { hex } from '../characters/rig';
/** Builds an arena in a scene: parallax layers, drifting fog, light glows, waterfall, ambient particles. */
let uid = 0;
export class ArenaView {
    imgs: { o: Phaser.GameObjects.Image; k: number }[] = []; fog: Phaser.GameObjects.TileSprite[] = []; amb: Phaser.GameObjects.Graphics; parts: { x: number; y: number; vx: number; vy: number; s: number; r: number; ph: number }[] = [];
    keys: string[] = []; t = 0; flashT = 0; flashG: Phaser.GameObjects.Rectangle; fall: Phaser.GameObjects.TileSprite | null = null; rays: boolean;
    constructor(public scene: Phaser.Scene, public A: ArenaDef, tod: 'day' | 'dusk' | 'night' = 'day', public density = 1) {
        const P = paintArena(A, tod), id = ++uid; this.rays = P.lightRays;
        const depth: Record<LayerName, number> = { sky: 0, far: 1, mid: 2, near: 3, ground: 4, fg: 50 };
        for (const n of Object.keys(LAYER) as LayerName[]) {
            const key = `ar${id}_${n}`; scene.textures.addCanvas(key, P.layers[n]); this.keys.push(key);
            const o = scene.add.image(VIEW_W / 2, VIEW_H / 2, key).setDepth(depth[n]).setScrollFactor(0); this.imgs.push({ o, k: LAYER[n] });
            if (n === 'mid') { const fk = `ar${id}_fog`; scene.textures.addCanvas(fk, P.fog); this.keys.push(fk); for (let i = 0; i < 2; i++) { const f = scene.add.tileSprite(VIEW_W / 2, GROUND_Y - 120 + i * 70, VIEW_W, 256, fk).setDepth(depth.mid + 0.5 + i * 2).setAlpha(A.fogA * (1.6 - i * 0.5)).setTint(hex(A.fog)).setScrollFactor(0); this.fog.push(f); } }
        }
        if (A.motif === 'temple') { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d')!; for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(220,235,255,${0.2 + Math.random() * 0.5})`; g.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 3, 30 + Math.random() * 60); } const k = `ar${id}_wf`; scene.textures.addCanvas(k, c); this.keys.push(k); this.fall = scene.add.tileSprite(0, 420, 60, 360, k).setDepth(2.2).setAlpha(0.7).setScrollFactor(0); }
        this.amb = scene.add.graphics().setDepth(45).setScrollFactor(0).setBlendMode(A.particles === 'embers' || A.particles === 'fireflies' || A.particles === 'sparkles' ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
        const n = Math.round(70 * A.pDensity * density); for (let i = 0; i < n; i++) this.parts.push(this.spawn(true));
        this.flashG = scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0xffffff, 0).setDepth(60).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD);
    }
    private spawn(any: boolean) { const k = this.A.particles as ParticleKind; const p = { x: Math.random() * VIEW_W, y: any ? Math.random() * VIEW_H : (k === 'embers' || k === 'fireflies' || k === 'sparkles' ? VIEW_H + 10 : -10), vx: 0, vy: 0, s: 1 + Math.random() * 2, r: Math.random() * 6, ph: Math.random() * 6 };
        switch (k) { case 'petals': case 'leaves': p.vx = 30 + Math.random() * 40; p.vy = 30 + Math.random() * 30; break; case 'snow': p.vx = 10 + Math.random() * 20; p.vy = 30 + Math.random() * 40; break; case 'rain': p.vx = -120; p.vy = 900; break; case 'embers': case 'sparkles': p.vx = (Math.random() - 0.5) * 30; p.vy = -30 - Math.random() * 50; break; case 'ash': case 'dust': p.vx = 20; p.vy = 15; break; case 'fireflies': p.vx = (Math.random() - 0.5) * 20; p.vy = (Math.random() - 0.5) * 20; break; }
        return p; }
    update(dt: number, camPx: number) {
        this.t += dt;
        for (const L of this.imgs) L.o.x = VIEW_W / 2 - camPx * L.k;
        this.fog.forEach((f, i) => f.tilePositionX = this.t * (12 + i * 10) + camPx * (0.4 + i * 0.3));
        if (this.fall) { this.fall.tilePositionY = -this.t * 300; this.fall.x = VIEW_W / 2 - camPx * LAYER.mid + 0.16 * (VIEW_W + 1400 * 0.3 + 400); }
        const g = this.amb, k = this.A.particles; g.clear();
        const col = { petals: 0xf0a0c0, leaves: 0xc0602a, snow: 0xffffff, rain: 0xa0b8d0, embers: 0xff8a3a, ash: 0x6a6060, dust: 0xc0a080, fireflies: 0xd8ff6a, sparkles: 0xfff0b0 }[k];
        for (const p of this.parts) {
            p.ph += dt * 2; p.x += (p.vx + Math.sin(p.ph) * (k === 'petals' || k === 'leaves' ? 30 : 8)) * dt; p.y += p.vy * dt; p.r += dt * 2;
            if (p.y > VIEW_H + 20 || p.y < -30 || p.x > VIEW_W + 30 || p.x < -30) Object.assign(p, this.spawn(false), { x: Math.random() * VIEW_W * 1.2 - 100 });
            const x = ((p.x - camPx * 0.8) % (VIEW_W + 60) + VIEW_W + 60) % (VIEW_W + 60) - 30;
            if (k === 'rain') { g.lineStyle(1, col, 0.35); g.lineBetween(x, p.y, x - 4, p.y + 18); }
            else if (k === 'petals' || k === 'leaves') { g.fillStyle(col, 0.85); g.fillEllipse(x, p.y, 6 * p.s * Math.abs(Math.cos(p.r)) + 1, 3 * p.s); }
            else if (k === 'fireflies' || k === 'embers' || k === 'sparkles') { const a = 0.5 + 0.5 * Math.sin(p.ph * 2); g.fillStyle(col, 0.25 * a); g.fillCircle(x, p.y, 5 * p.s); g.fillStyle(col, a); g.fillCircle(x, p.y, 1.2 * p.s); }
            else { g.fillStyle(col, 0.7); g.fillCircle(x, p.y, p.s); }
        }
        if (this.A.motif === 'castle' && Math.random() < dt * 0.12) this.flashT = 0.35;
        if (this.flashT > 0) { this.flashT -= dt; this.flashG.setAlpha(Math.max(0, this.flashT) * (Math.random() < 0.5 ? 0.6 : 0.2)); } else this.flashG.setAlpha(0);
    }
    destroy() { for (const k of this.keys) if (this.scene.textures.exists(k)) this.scene.textures.remove(k); }
}
