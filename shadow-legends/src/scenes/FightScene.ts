import Phaser from 'phaser';
import { ARENA_BY_ID } from '../config/arenas';
import { BY_ID } from '../config/fighters';
import { ABILITIES } from '../config/abilities';
import { Fighter, Loadout, Input, NOIN } from '../combat/fighter';
import { Battle, BattleOpts } from '../combat/battle';
import { AI, DIFFS } from '../ai/ai';
import { Rig, hex } from '../characters/rig';
import { POSE } from '../animations/poses';
import { ArenaView } from './arenaView';
import { FX } from '../particles/fx';
import { GradePipeline } from '../shaders/grade';
import { GROUND_Y, VIEW_W } from '../arenas/paint';
import { audio } from '../audio/audio';
import { pen } from './MenuScene';
import { STEP } from '../physics/physics';

export interface FightCfg { p: string; o: string; arena: string; diff: number; pl: Loadout; ol: Loadout; opts: BattleOpts; tod?: 'day' | 'dusk' | 'night'; demo?: boolean; hp0?: number; label?: string }
export interface FightHooks { input(): Input; hud(b: Battle, s: FightScene): void; event(e: any, s: FightScene): void; end(b: Battle): void; paused(): boolean; fx: 'high' | 'low'; shake: boolean }
const PPM = 150;
/**
 * Fight scene: fixed 60 Hz simulation (accumulator), slow motion on KO, hit-stop inside Battle,
 * parallax camera that follows the fighters, silhouettes with rim light, projectiles, clones, VFX and audio.
 */
export class FightScene extends Phaser.Scene {
    b!: Battle; ai!: AI; ai2: AI | null = null; rigs: Rig[] = []; av!: ArenaView; g!: Phaser.GameObjects.Graphics; gl!: Phaser.GameObjects.Graphics; fx!: FX; cfg!: FightCfg; hooks!: FightHooks;
    acc = 0; camX = 0; t = 0; ended = false; grade: GradePipeline | null = null; wave = 0; slowAcc = 0; light = { rim: 0xffffff, dx: 0.6, dy: -0.8 }; projG!: Phaser.GameObjects.Graphics;
    constructor() { super('fight'); }
    init(d: { cfg: FightCfg; hooks: FightHooks }) { this.cfg = d.cfg; this.hooks = d.hooks; this.ended = false; this.acc = 0; this.t = 0; }
    create() {
        const c = this.cfg, A = ARENA_BY_ID[c.arena];
        this.av = new ArenaView(this, A, c.tod || 'day', this.hooks.fx === 'low' ? 0.4 : 1);
        const p1 = new Fighter(BY_ID[c.p], 0, c.pl), p2 = new Fighter(BY_ID[c.o], 1, c.ol);
        if (c.hp0) p1.hp = Math.max(1, Math.round(p1.maxHp * c.hp0));
        this.b = new Battle(p1, p2, { ...c.opts, seed: Date.now() % 100000 });
        if (c.opts.training) p1.infiniteEnergy = true;
        this.ai = new AI(p2, DIFFS[c.diff]); if (c.demo) this.ai2 = new AI(p1, DIFFS[2]);
        this.rigs = [new Rig(p1.d, p1.weapon.id, p1.gear), new Rig(p2.d, p2.weapon.id, p2.gear)];
        this.projG = this.add.graphics().setDepth(19).setBlendMode(Phaser.BlendModes.ADD);
        this.g = this.add.graphics().setDepth(20); this.gl = this.add.graphics().setDepth(21).setBlendMode(Phaser.BlendModes.ADD);
        this.fx = new FX(this, 30);
        this.light = { rim: hex(A.rim), dx: A.celX > 0.5 ? 0.7 : -0.7, dy: -0.7 };
        try { this.cameras.main.setPostPipeline(GradePipeline); this.grade = this.cameras.main.getPostPipeline(GradePipeline) as GradePipeline; this.grade.light.set(A.celX, A.celY); this.grade.rays = this.av.rays && this.hooks.fx === 'high' ? 0.8 : 0; const t = hex(A.light); this.grade.tint = [((t >> 16) & 255) / 200, ((t >> 8) & 255) / 200, (t & 255) / 200]; } catch { this.grade = null; }
        if (this.hooks.fx === 'high') try { (this.cameras.main as any).postFX?.addBloom(0xffffff, 1, 1, 1, 1.15); } catch { /* */ }
        audio.ambient(A.particles); const boss = p2.d.boss; audio.music(boss ? boss.music : A.music + (BY_ID[c.o].theme % 3), !!boss);
        this.events.once('shutdown', () => this.av.destroy());
    }
    update(_t: number, dms: number) {
        const dt = Math.min(0.05, dms / 1000); this.t += dt;
        const paused = this.hooks.paused();
        if (!paused && !this.ended) {
            this.acc += dt;
            while (this.acc >= STEP) {
                this.acc -= STEP;
                if (this.b.slow > 0 && (this.slowAcc = (this.slowAcc + 1) % 3) !== 0) { if (this.b.slow > 0) this.b.slow--; continue; }
                const [p1, p2] = this.b.f;
                const i1 = this.ai2 ? this.ai2.think(p2, this.b) : this.hooks.input();
                const i2 = this.cfg.opts.training && (this as any).dummy !== 'ai' ? this.dummyInput() : this.ai.think(p1, this.b);
                this.b.step(i1, i2);
                for (const e of this.b.drain()) this.onEvent(e);
            }
            if (this.b.state === 'over' && !this.ended) { this.ended = true; this.time.delayedCall(900, () => this.hooks.end(this.b)); }
        }
        this.draw(dt);
        this.hooks.hud(this.b, this);
    }
    dummyMode: 'stand' | 'block' | 'crouch' | 'ai' = 'stand';
    private dummyInput(): Input { const i = NOIN(); if (this.dummyMode === 'block') i.U = true; if (this.dummyMode === 'crouch') { i.U = true; i.d = true; } if (this.dummyMode === 'ai') return this.ai.think(this.b.f[0], this.b); return i; }
    sx(x: number) { return VIEW_W / 2 + (x - this.camX) * PPM; } sy(y: number) { return GROUND_Y - y * PPM; }
    private onEvent(e: any) {
        const F = this.fx, x = e.x !== undefined ? this.sx(e.x) : VIEW_W / 2, y = e.y !== undefined ? this.sy(e.y) : 360, col = e.c ? hex(e.c) : 0xffffff, low = this.hooks.fx === 'low';
        const shake = (t: number) => { if (this.hooks.shake) F.shake(t); };
        switch (e.t) {
            case 'hit':
                F.emit('spark', x, y, low ? 8 : e.big ? 26 : 14, col, e.big ? 1.3 : 1); F.emit('orb', x, y, low ? 3 : 8, col, 1, 1); F.ring(x, y, e.big ? 90 : 55, col, 0.25, e.big ? 8 : 5);
                if (e.big) { F.flash = 0.6; F.flashColor = col; this.shock(x, y, 0.6); } shake(e.big ? 0.22 : 0.1);
                audio.play(e.s === 'magic' ? 'blast' : e.big ? 'hitHeavy' : this.b.f[1 - e.side].weapon.length > 0.3 ? 'slashHit' : 'hit', e.big ? 1 : 0.85);
                break;
            case 'block': F.emit('spark', x, y, 10, 0x9ad8ff, 0.8); F.ring(x, y, 40, 0x7ac8ff, 0.2, 4); audio.play(this.b.f[e.side].weapon.length > 0.3 ? 'clash' : 'block', 0.8); shake(0.05); break;
            case 'parry': F.emit('spark', x, y, 30, 0xffe08a, 1.4); F.ring(x, y, 120, 0xffe08a, 0.4, 8); F.flash = 0.7; F.flashColor = 0xffe08a; audio.play('parry'); audio.play('clash'); this.shock(x, y, 0.5); break;
            case 'guardbreak': F.emit('spark', x, y, 26, 0xff6a3a, 1.3); F.ring(x, y, 100, 0xff6a3a, 0.35, 7); audio.play('clash'); audio.play('hitHeavy'); shake(0.2); break;
            case 'whoosh': audio.play(e.big ? 'whooshBig' : 'whoosh', 0.7); break;
            case 'jump': F.emit('dust', x, this.sy(0), 4, 0, 0.6, 0.6); audio.play('jump', 0.6); if (e.big) F.ring(x, this.sy(this.b.f[e.side].y), 40, 0x9ad8ff, 0.25, 3); break;
            case 'land': F.emit('dust', x, this.sy(0), e.big ? 10 : 5, 0, 0.8, e.big ? 1.2 : 0.7); audio.play('land', 0.5); if (e.big) shake(0.12); break;
            case 'fallLand': F.emit('dust', x, this.sy(0), 12, 0, 1.2, 1); audio.play('fall'); shake(0.12); break;
            case 'dash': F.emit('dust', x, this.sy(0), 6, 0, 1, 0.7); audio.play('whoosh', 0.5); break;
            case 'castStart': { const f = this.b.f[e.side], c2 = hex(ABILITIES[e.s as keyof typeof ABILITIES].color); F.emit('rune', this.sx(f.x), this.sy(1.1 * f.scale), 1, c2, 1, 1.4 * f.scale); F.emit('orb', this.sx(f.x), this.sy(1), 14, c2, 0.6); audio.play('energy', 0.7); break; }
            case 'ability': F.emit('orb', x, y, 18, col, 1); F.ring(x, y, 70, col, 0.3, 6); audio.play(e.s === 'lightning_strike' ? 'energy' : e.s === 'fire_storm' ? 'fire' : 'energy'); break;
            case 'blast': F.emit('orb', x, y, low ? 20 : 50, col, 1.6, 1.4); F.emit('smoke', x, y, 14, 0, 1.4, 1.4); F.ring(x, y, 260, col, 0.5, 14); F.ring(x, y, 160, 0xffffff, 0.3, 6); F.flash = 0.8; F.flashColor = col; this.shock(x, y, 1); shake(0.35); audio.play('blast'); break;
            case 'teleport': F.emit('smoke', x, y, 10, 0, 1, 0.9); F.emit('orb', x, y, 20, col, 1); audio.play('teleport'); break;
            case 'soul': F.slash(x, y, 220, e.v, col); F.slash(x, y, 170, e.v, 0xffffff); F.emit('spark', x, y, 20, col, 1.4); F.flash = 0.5; F.flashColor = col; this.shock(x, y, 0.7); shake(0.25); audio.play('whooshBig'); audio.play('energy'); break;
            case 'mark': F.emit('rune', x, this.sy(0.05), 1, col, 1, 2.2); break;
            case 'lightning': F.bolt(x, -20, this.sy(0), col); F.bolt(x + 10, -20, this.sy(0), 0xffffff); F.emit('spark', x, this.sy(0), 30, col, 1.4); F.flash = 0.9; F.flashColor = col; this.av.flashT = 0.25; shake(0.3); audio.play('thunder'); break;
            case 'clash': F.emit('spark', x, y, 30, 0xffffff, 1.5); F.ring(x, y, 120, col, 0.35, 8); audio.play('clash'); audio.play('blast', 0.6); break;
            case 'clone': F.emit('smoke', x, y, 12, 0, 1, 1); F.emit('orb', x, y, 16, col, 1); audio.play('teleport'); break;
            case 'slam': F.emit('debris', x, this.sy(0), 18, 0, 1.2); F.emit('dust', x, this.sy(0), 16, 0, 2, 1.4); F.ring(x, this.sy(0), 200, col, 0.45, 10); this.shock(x, this.sy(0), 0.8); shake(0.3); audio.play('blast', 0.8); break;
            case 'grab': audio.play('block', 0.7); break;
            case 'throw': F.emit('dust', x, this.sy(0), 14, 0, 1.6, 1.2); shake(0.25); audio.play('fall'); break;
            case 'ult': F.flash = 1; F.flashColor = col; F.emit('orb', x, y, 60, col, 2, 1.5); F.ring(x, y, 320, col, 0.6, 16); this.shock(x, y, 1); shake(0.4); audio.play('blast'); audio.play('energy'); break;
            case 'ultcharge': { const f = this.b.f[e.side]; F.emit('rune', this.sx(f.x), this.sy(1.2), 1, hex(f.d.look.accent), 1, 2); audio.play('energy'); break; }
            case 'phase': F.ring(x, y, 400, col, 0.8, 18); F.emit('orb', x, y, 60, col, 2.2, 1.5); F.emit('smoke', x, y, 20, 0, 2, 2); F.flash = 1; F.flashColor = col; this.shock(x, y, 1); shake(0.5); audio.play('gong'); audio.play('blast'); break;
            case 'ko': audio.play('ko'); F.flash = 0.8; F.flashColor = 0xffffff; shake(0.3); { const lo = this.b.f[1 - e.side]; if (lo.d.boss) { const bx = this.sx(lo.x), by = this.sy(1); F.emit('orb', bx, by, 120, hex(lo.d.look.accent), 2.5, 1.6); F.emit('smoke', bx, by, 40, 0, 2.5, 2); F.ring(bx, by, 500, hex(lo.d.look.accent), 1.2, 20); this.shock(bx, by, 1); } } break;
            case 'round': audio.play('gong', 0.8); break; case 'fight': audio.play('clash', 0.8); break;
            case 'nope': audio.play('ui', 0.5); break;
        }
        this.hooks.event(e, this);
    }
    shock(x: number, y: number, k: number) { if (!this.grade || this.hooks.fx === 'low') return; this.grade.wave = [x / VIEW_W, y / 720, k]; this.wave = k; }
    private draw(dt: number) {
        const [a, b] = this.b.f, tgt = Phaser.Math.Clamp((a.x + b.x) / 2, -6.6 + 4.27 - 0.6, 6.6 - 4.27 + 0.6);
        this.camX += (tgt - this.camX) * Math.min(1, dt * 4);
        let sx = 0, sy = 0; if (this.fx.shakeT > 0) { const k = this.fx.shakeT * 40; sx = (Math.random() - 0.5) * k; sy = (Math.random() - 0.5) * k; }
        this.cameras.main.setScroll(sx, sy);
        this.av.update(dt, this.camX * PPM);
        if (this.grade && this.wave > 0) { this.wave = Math.max(0, this.wave - dt * 2.2); this.grade.wave[2] = this.wave; }
        const g = this.g, gl = this.gl; g.clear(); gl.clear();
        const W = (x: number, y: number): [number, number] => [this.sx(x), this.sy(y)];
        for (const f of this.b.f) { const w = 70 * f.scale * f.d.look.build * Math.max(0.4, 1 - f.y * 0.3); g.fillStyle(0x000000, 0.45 * Math.max(0.3, 1 - f.y * 0.4)); g.fillEllipse(this.sx(f.x), GROUND_Y + 3, w * 2, 16); }
        // clones: translucent shadow doubles
        for (const c of this.b.clones) { const r = this.rigs[c.owner], P = { ...(c.cd > 12 ? POSE.jab2S : POSE.idle) }; r.render(P, c.x, 0, c.face, this.b.f[c.owner].scale, true, 0, pen(g), pen(gl), W, PPM, this.light, { ghost: true, alpha: Math.min(1, c.life / 30) * 0.75 }); gl.fillStyle(hex(this.b.f[c.owner].d.look.accent), 0.15); gl.fillCircle(this.sx(c.x), this.sy(1), 60); }
        // draw the attacker last so its weapon is on top
        const order = a.state === 'attack' ? [b, a] : [a, b];
        for (const f of order) this.rigs[f.side].draw(f, pen(g), pen(gl), W, PPM, this.light);
        // projectiles
        const p = this.projG; p.clear();
        for (const pr of this.b.projs) {
            const c = hex(pr.color), x = this.sx(pr.x), y = this.sy(pr.y);
            if (pr.kind === 'blue_shadow') { const d = Math.sign(pr.vx); for (let i = 0; i < 5; i++) { p.lineStyle(14 - i * 2.5, i ? c : 0xffffff, 0.9 - i * 0.15); p.beginPath(); p.arc(x - d * (i * 14), y - 90, 95, d > 0 ? -1.1 : Math.PI - 1.1 + 0.0, d > 0 ? 1.1 : Math.PI + 1.1, false); p.strokePath(); } this.fx.emit('orb', x, y - 90 + (Math.random() - 0.5) * 150, 1, c, 0.3); }
            else if (pr.kind === 'fire_storm') { for (let i = 0; i < 3; i++) this.fx.emit('fire', x + (Math.random() - 0.5) * 120, this.sy(0.1), 1, i ? 0xff7a2a : 0xffd04a, 1, 1.6); p.fillStyle(0xff6a2a, 0.35); p.fillEllipse(x, this.sy(0.4), 160, 120); }
            else if (pr.kind === 'lightning_strike' && pr.delay > 0) { p.fillStyle(c, 0.15 + 0.1 * Math.sin(this.t * 30)); p.fillEllipse(x, this.sy(0.02), 160, 26); }
        }
        this.fx.update(dt);
        if (this.fx.flash > 0) { gl.fillStyle(this.fx.flashColor, Math.min(0.35, this.fx.flash * 0.35)); gl.fillRect(-50, -50, VIEW_W + 100, 820); }
    }
}
