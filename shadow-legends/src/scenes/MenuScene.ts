import Phaser from 'phaser';
import { ARENA_BY_ID } from '../config/arenas';
import { BY_ID } from '../config/fighters';
import { ArenaView } from './arenaView';
import { Rig, hex } from '../characters/rig';
import { POSE } from '../animations/poses';
import { GROUND_Y } from '../arenas/paint';
import { GradePipeline } from '../shaders/grade';
/** Cinematic main-menu backdrop: moon temple, waterfall, sakura petals, fog, lanterns, drifting clouds, two duelists. */
export class MenuScene extends Phaser.Scene {
    av!: ArenaView; g!: Phaser.GameObjects.Graphics; gl!: Phaser.GameObjects.Graphics; rigs: Rig[] = []; t = 0;
    constructor() { super('menu'); }
    create() {
        this.av = new ArenaView(this, ARENA_BY_ID.moon_temple, 'night', 1.2);
        this.g = this.add.graphics().setDepth(20); this.gl = this.add.graphics().setDepth(21).setBlendMode(Phaser.BlendModes.ADD);
        this.rigs = [new Rig(BY_ID.shadow, 'katana'), new Rig(BY_ID.ronin, 'katana')];
        try { this.cameras.main.setPostPipeline(GradePipeline); const p = this.cameras.main.getPostPipeline(GradePipeline) as GradePipeline; p.light.set(0.62, 0.26); p.rays = 0.9; p.tint = [0.85, 0.92, 1.15]; } catch { /* canvas */ }
        try { (this.cameras.main as any).postFX?.addBloom(0xffffff, 1, 1, 1.1, 1.2); } catch { /* */ }
    }
    update(_t: number, dms: number) {
        const dt = Math.min(0.05, dms / 1000); this.t += dt;
        const cam = Math.sin(this.t * 0.07) * 60; this.av.update(dt, cam);
        this.g.clear(); this.gl.clear();
        const ppm = 170, light = { rim: hex('#9ac4ff'), dx: 0.6, dy: -0.8 };
        const W = (x: number, y: number): [number, number] => [800 + x * ppm - cam * 1, GROUND_Y - y * ppm];
        this.g.fillStyle(0x000000, 0.45); this.g.fillEllipse(800 - 1.6 * ppm - cam, GROUND_Y + 4, 150, 18); this.g.fillEllipse(800 + 1.6 * ppm - cam, GROUND_Y + 4, 150, 18);
        const breathe = (Math.sin(this.t * 1.6) + 1) / 2;
        this.rigs.forEach((r, i) => { r.t++; const P = { ...POSE.idle }; P.t += breathe * 0.04; P.a2 += breathe * 0.05; r.render(P, i ? 1.6 : -1.6, 0, i ? -1 : 1, 1, true, 0, pen(this.g), pen(this.gl), W, ppm, light); });
    }
    shutdown() { this.av.destroy(); }
}
export const pen = (g: Phaser.GameObjects.Graphics) => ({
    poly(p: number[], c: number, a = 1) { if (a <= 0) return; g.fillStyle(c, a); g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fillPath(); },
    circle(x: number, y: number, r: number, c: number, a = 1) { if (a <= 0) return; g.fillStyle(c, a); g.fillCircle(x, y, Math.max(0.5, r)); },
    line(x1: number, y1: number, x2: number, y2: number, w: number, c: number, a = 1) { g.lineStyle(w, c, a); g.lineBetween(x1, y1, x2, y2); }
});
