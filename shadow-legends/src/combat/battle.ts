import { Fighter, Input, NOIN } from './fighter';
import { overlap } from '../hitboxes/boxes';
import type { AbilityId } from '../config/fighters';
import { castAbility } from '../abilities/abilities';
import { checkPhase } from '../bosses/bosses';
import { MOVES } from './moves';

export interface Ev { t: string; x?: number; y?: number; side?: number; v?: number; s?: string; c?: string; lvl?: string; big?: boolean; crit?: boolean }
export interface Proj { id: number; kind: AbilityId; owner: 0 | 1; x: number; y: number; vx: number; w: number; h: number; dmg: number; life: number; lvl: 'high' | 'mid' | 'low'; color: string; delay: number; hit: boolean }
export interface Clone { owner: 0 | 1; x: number; face: number; t: number; life: number; cd: number }
export interface BattleOpts { roundsToWin?: number; time?: number; training?: boolean; survival?: boolean; seed?: number }
interface HitOpts { kb: [number, number]; kd?: boolean; lvl: 'high' | 'mid' | 'low'; unblockable?: boolean; guardBreak?: boolean; color?: string; magic?: boolean; hs?: number; bs?: number; heavy?: boolean; reaction?: 'head' | 'body' | 'leg'; counterHit?: boolean }

/**
 * A match between two fighters. Deterministic fixed-step: step() = 1/60 s. Resolves hitboxes against
 * hurtboxes (with height rules), pushboxes, blocks / perfect blocks (parry), throws, hit stop, combos,
 * projectiles, clones, rounds, timer, KO and boss phases. Emits events for rendering and audio.
 */
export class Battle {
    f: [Fighter, Fighter]; frame = 0; hitstop = 0; slow = 0; timer: number; round = 1; wins = [0, 0];
    state: 'intro' | 'fight' | 'ko' | 'over' = 'intro'; stateT = 0; events: Ev[] = []; projs: Proj[] = []; clones: Clone[] = []; seq = 1;
    winner = -1; roundWinner = -1; firstHit = false; finishSaid = false; perfectRound = true; maxCombo = [0, 0]; rng: () => number;
    constructor(a: Fighter, b: Fighter, public opts: BattleOpts = {}) {
        this.f = [a, b]; this.timer = (opts.time ?? 99) * 60;
        let s = opts.seed ?? 1234567; this.rng = () => (s = (s * 16807) % 2147483647) / 2147483647;
    }
    ev(e: Ev) { this.events.push(e); }
    text(s: string, kind = 'combo') { this.ev({ t: 'text', s, v: kind === 'boss' ? 2 : kind === 'big' ? 1 : 0 }); }
    drain() { const e = this.events; this.events = []; return e; }
    step(ia: Input, ib: Input) {
        if (this.hitstop > 0) { this.hitstop--; if (this.state === 'fight' || this.state === 'ko') { this.f[0].bufferOnly(ia); this.f[1].bufferOnly(ib); } return; }
        this.frame++; this.stateT++;
        const [A, B] = this.f;
        if (this.state === 'intro') {
            if (this.stateT === 1) { this.ev({ t: 'round', v: this.round }); A.state = B.state = 'intro'; }
            if (this.stateT === 80) { this.state = 'fight'; this.stateT = 0; A.state = B.state = 'idle'; this.ev({ t: 'fight' }); }
        }
        const live = this.state === 'fight';
        A.update(live ? ia : NOIN(), B, this); B.update(live ? ib : NOIN(), A, this);
        for (const f of this.f) if (f.landed) { this.ev({ t: f.landed === 2 ? 'fallLand' : 'land', x: f.x, y: 0, side: f.side, big: f.scale > 1.1 }); f.landed = 0; }
        this.push();
        if (live || this.state === 'ko') { this.resolve(A, B); this.resolve(B, A); }
        this.grabs(); this.updateProjs(); this.updateClones();
        if (this.opts.training) { for (const f of this.f) if (f.side === 1 && f.comboTaken === 0 && f.state === 'idle' && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + 25); A.energy = 100; }
        if (live) {
            if (!this.opts.training && !this.opts.survival) this.timer--;
            for (const f of this.f) if (!this.finishSaid && f.hp > 0 && f.hp < f.maxHp * 0.15) { this.finishSaid = true; this.text(f.d.boss ? 'ДОБЕЙ ЕГО!' : 'FINISH HIM!', 'big'); }
            const ko = this.f.find(f => f.hp <= 0);
            if (ko || this.timer <= 0) {
                this.roundWinner = ko ? 1 - ko.side : (A.hp / A.maxHp >= B.hp / B.maxHp ? 0 : 1);
                if (ko) this.f[this.roundWinner].hp >= this.f[this.roundWinner].maxHp && this.text('PERFECT!', 'big');
                this.state = 'ko'; this.stateT = 0; this.slow = ko ? 70 : 0; this.ev({ t: ko ? 'ko' : 'timeup', side: this.roundWinner, x: (ko || A).x, y: 1, big: !!ko?.d.boss });
                if (!ko) { const l = this.f[1 - this.roundWinner]; l.state = 'fall'; l.ground = false; l.vy = 3; l.hp = Math.max(0, l.hp); }
            }
        } else if (this.state === 'ko') {
            if (this.slow > 0) this.slow--;
            if (this.stateT === 100) { const w = this.f[this.roundWinner]; if (w.hp > 0 && w.free()) { w.state = 'win'; w.move = null; } this.ev({ t: 'winpose', side: this.roundWinner }); }
            if (this.stateT === 190) this.endRound();
        }
    }
    private endRound() {
        this.wins[this.roundWinner]++;
        const need = this.opts.survival || this.opts.training ? 1 : this.opts.roundsToWin ?? 2;
        if (this.wins[this.roundWinner] >= need) { this.state = 'over'; this.winner = this.roundWinner; this.ev({ t: 'over', side: this.winner }); return; }
        this.round++; this.state = 'intro'; this.stateT = 0; this.timer = (this.opts.time ?? 99) * 60; this.finishSaid = false; this.projs = []; this.clones = [];
        for (const f of this.f) { f.hp = f.maxHp; f.x = f.side === 0 ? -2.2 : 2.2; f.y = 0; f.vx = f.vy = 0; f.ground = true; f.move = null; f.state = 'intro'; f.comboTaken = 0; f.face = f.side === 0 ? 1 : -1; f.phase = 1; }
    }
    private push() {
        const [A, B] = this.f;
        if (A.state === 'roll' || B.state === 'roll' || A.state === 'grabbed' || B.state === 'grabbed') return;
        const wa = 0.25 * A.scale * A.d.look.build, wb = 0.25 * B.scale * B.d.look.build, dx = B.x - A.x, min = wa + wb;
        if (Math.abs(dx) < min && Math.abs(A.y - B.y) < 1.2) { const p = (min - Math.abs(dx)) / 2, s = dx >= 0 ? 1 : -1; A.x -= p * s; B.x += p * s; }
    }
    private resolve(A: Fighter, D: Fighter) {
        const hb = A.hitbox(); if (!hb || D.invul > 0 || D.state === 'dead' || D.state === 'grabbed') return;
        if (!overlap(hb, D.hurtbox())) return;
        const m = A.move!; A.hitDone = true; A.hits++;
        if (m.throw) {
            if (D.ground && !['fall', 'down', 'getup', 'dodge', 'roll'].includes(D.state) && D.hp > 0) { D.state = 'grabbed'; D.move = null; A.grab = D; A.grabT = 26; this.ev({ t: 'grab', side: A.side, x: D.x, y: 1.1 }); }
            return;
        }
        const r = m.hb[1];
        const counterHit = D.state === 'attack' && D.phaseName === 'st';
        this.hitFighter(A, D, m.dmg * (m.wpn ? A.weapon.dmg : 1) * A.power * (counterHit ? 1.2 : 1), {
            kb: [m.kb[0], m.kb[1]], kd: m.kd || (m.ult && A.mf > A.F(m.st, m) + A.F(m.ac, m) - m.multi!), lvl: m.lvl, guardBreak: m.guardBreak && A.weapon.heavy, color: m.wpn ? A.weapon.trail : A.d.look.accent,
            hs: A.F(m.hs), bs: A.F(m.bs), heavy: m.sfx === 'heavy', reaction: r > 1.25 ? 'head' : r < 0.5 ? 'leg' : 'body', counterHit
        });
        if (m.ult) this.hitstop = Math.max(this.hitstop, 3);
    }
    /** Shared damage application for melee, abilities and projectiles. Returns 'hit' | 'block' | 'parry'. */
    hitFighter(A: Fighter, D: Fighter, base: number, o: HitOpts): string {
        const blocking = (D.state === 'block' || D.state === 'blockstun') && (A.x - D.x) * D.face >= -0.3;
        const ok = blocking && !o.unblockable && (o.lvl === 'mid' || (o.lvl === 'high' && !D.blockLow) || (o.lvl === 'low' && D.blockLow));
        const px = (A.x + D.x) / 2 + D.face * 0.1, py = D.y + (o.reaction === 'head' ? 1.5 : o.reaction === 'leg' ? 0.35 : 1.05) * D.scale;
        if (ok) {
            if (D.parryT > 0 && !o.magic) {
                if (A.move) { A.move = null; A.state = 'stagger'; A.stun = 34; A.vx = -A.face * 2.5; }
                D.counterT = 26; D.energy = Math.min(100, D.energy + 12); D.state = 'block';
                this.hitstop = 12; this.ev({ t: 'parry', x: px, y: py, side: D.side, c: '#ffe08a' }); this.text('PERFECT!', 'big'); return 'parry';
            }
            if (o.guardBreak) {
                D.hp -= base * 0.2 / D.def; D.state = 'stagger'; D.stun = 26; D.move = null; D.vx = A.face * 3;
                this.hitstop = 9; this.ev({ t: 'guardbreak', x: px, y: py, side: D.side, c: o.color }); this.text('GUARD BREAK!'); return 'block';
            }
            D.hp = Math.max(1, D.hp - base * 0.08 / D.def); D.state = 'blockstun'; D.stun = o.bs ?? 14; D.vx = A.face * (o.heavy ? 3.2 : 2.2); D.energy = Math.min(100, D.energy + 3);
            this.hitstop = o.heavy ? 6 : 4; this.ev({ t: 'block', x: px, y: py, side: D.side, big: o.heavy }); return 'block';
        }
        const crit = this.rng() < 0.08, scaling = Math.max(0.45, 1 - 0.08 * D.comboTaken);
        let dmg = base * scaling * (crit ? 1.5 : 1) / D.def; dmg = Math.round(dmg);
        D.hp = Math.max(0, D.hp - dmg); D.comboTaken++; D.comboDmg += dmg; D.hitFlash = 8; D.lastHitBy = A.d.id;
        A.energy = Math.min(100, A.energy + 6); D.energy = Math.min(100, D.energy + 4);
        if (A.d.id === 'bloodknight' || A.d.id === 'b_demon') A.hp = Math.min(A.maxHp, A.hp + dmg * 0.1);
        if (A.side === 1) this.perfectRound = false;
        this.maxCombo[A.side] = Math.max(this.maxCombo[A.side], D.comboTaken);
        D.reaction = o.reaction || 'body'; D.move = null; D.grab = null;
        const air = !D.ground || o.kd || D.hp <= 0 || o.kb[1] > 0;
        if (air) { D.state = 'fall'; D.ground = false; D.vy = Math.max(o.kb[1], D.y > 0 ? 4.5 : 3.5); D.vx = o.kb[0] * A.face * 0.8; D.t = 0; }
        else { D.state = 'hitstun'; D.stun = o.hs ?? 18; D.vx = o.kb[0] * A.face; D.t = 0; }
        this.hitstop = Math.max(this.hitstop, o.heavy || crit ? 10 : 6);
        this.ev({ t: 'hit', x: px, y: py, side: D.side, v: dmg, crit, big: o.heavy || crit, c: o.color, lvl: o.reaction, s: o.magic ? 'magic' : 'melee' });
        if (!this.firstHit) { this.firstHit = true; this.text('FIRST HIT!'); }
        else if (D.comboTaken === 2) this.text('DOUBLE HIT!'); else if (D.comboTaken === 3) this.text('TRIPLE HIT!'); else if (D.comboTaken === 5) this.text('AMAZING COMBO!', 'big'); else if (D.comboTaken === 8) this.text('LEGENDARY!', 'big');
        if (crit) this.text('CRITICAL!'); if (o.counterHit) this.text('COUNTER!');
        checkPhase(this, D);
        return 'hit';
    }
    private grabs() {
        for (const A of this.f) {
            if (!A.grab) continue; const D = A.grab;
            if (A.state !== 'attack' || D.state !== 'grabbed') { A.grab = null; if (D.state === 'grabbed') D.state = 'idle'; continue; }
            D.x = A.x + A.face * 0.55 * A.scale; D.y = Math.min(0.5, D.y + 0.03); D.face = (-A.face) as 1 | -1;
            if (--A.grabT <= 0) {
                A.grab = null; D.state = 'idle'; D.x = A.x - A.face * 0.4; D.y = 0.6; D.ground = false;
                this.hitFighter(A, D, 90 * A.power, { kb: [-4.5, 6], kd: true, lvl: 'mid', unblockable: true, heavy: true, color: A.d.look.accent, reaction: 'body' });
                this.ev({ t: 'throw', x: D.x, y: 0.8, side: D.side }); A.toIdle();
            }
        }
    }
    private updateProjs() {
        for (const p of this.projs) {
            if (p.delay > 0) { p.delay--; if (p.delay === 0) this.ev({ t: 'lightning', x: p.x, y: 0, c: p.color }); continue; }
            p.x += p.vx / 60; p.life--;
            const D = this.f[1 - p.owner], A = this.f[p.owner];
            if (!p.hit && D.invul <= 0 && D.state !== 'dead' && overlap({ x: p.x - p.w / 2, y: p.y, w: p.w, h: p.h }, D.hurtbox())) {
                p.hit = true; p.life = Math.min(p.life, 3);
                this.hitFighter(A, D, p.dmg, { kb: [Math.sign(p.vx || D.x - p.x) * (p.kind === 'lightning_strike' ? 1 : 4), p.kind === 'fire_storm' ? 4 : 2], kd: p.kind !== 'blue_shadow', lvl: p.lvl, color: p.color, magic: true, heavy: true, reaction: 'body' });
            }
            for (const q of this.projs) if (q !== p && q.owner !== p.owner && !p.hit && !q.hit && q.delay === 0 && p.delay === 0 && Math.abs(q.x - p.x) < 0.6 && p.vx && q.vx) { p.hit = q.hit = true; p.life = q.life = 0; this.ev({ t: 'clash', x: (p.x + q.x) / 2, y: 1, c: p.color }); }
            if (Math.abs(p.x) > 9) p.life = 0;
        }
        this.projs = this.projs.filter(p => p.life > 0 || p.delay > 0);
    }
    private updateClones() {
        for (const c of this.clones) {
            c.t++; c.life--; const D = this.f[1 - c.owner], A = this.f[c.owner];
            const dx = D.x - c.x; c.face = dx >= 0 ? 1 : -1;
            if (Math.abs(dx) > 1.1) c.x += Math.sign(dx) * 5.5 / 60;
            else if (--c.cd <= 0) { c.cd = 20; if (D.invul <= 0 && D.state !== 'dead') this.hitFighter(A, D, 38 * A.power, { kb: [c.face * 1.5, 0], lvl: 'mid', color: A.d.look.accent, magic: true, hs: 16, bs: 10, reaction: 'body' }); this.ev({ t: 'whoosh', x: c.x, y: 1, side: c.owner }); }
        }
        this.clones = this.clones.filter(c => c.life > 0);
    }
    cast(A: Fighter, D: Fighter, id: AbilityId) { castAbility(this, A, D, id); }
    ultStart(A: Fighter, D: Fighter) { A.x = D.x - A.face * 1.0 * Math.max(1, D.scale); A.invul = 40; this.ev({ t: 'ult', side: A.side, x: A.x, y: 1, c: A.d.look.accent }); this.text('ULTIMATE!', 'big'); }
    slamLand(A: Fighter, D: Fighter) {
        this.ev({ t: 'slam', x: A.x + A.face * 0.4, y: 0, side: A.side, c: A.weapon.trail });
        if (Math.abs(D.x - A.x) < 1.6 * A.scale && D.y < 0.8 && D.invul <= 0 && D.state !== 'dead') this.hitFighter(A, D, MOVES.slam.dmg * A.power * A.weapon.dmg, { kb: [A.face * 3, 5], kd: true, lvl: 'high', heavy: true, color: A.weapon.trail, reaction: 'body' });
    }
}
