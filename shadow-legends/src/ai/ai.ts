import type { Fighter, Input } from '../combat/fighter';
import { NOIN } from '../combat/fighter';
import type { Battle } from '../combat/battle';
import { ABILITIES } from '../config/abilities';

/** Difficulty profiles: reaction delay (frames), block / perfect-block / dodge chances, combo use, aggression, special use, mistakes. */
export interface Diff { name: string; react: number; block: number; perfect: number; dodge: number; combo: number; aggr: number; special: number; err: number }
export const DIFFS: Diff[] = [
    { name: 'EASY', react: 26, block: 0.15, perfect: 0, dodge: 0.03, combo: 0.3, aggr: 0.45, special: 0.15, err: 0.35 },
    { name: 'NORMAL', react: 18, block: 0.35, perfect: 0.04, dodge: 0.07, combo: 0.5, aggr: 0.6, special: 0.3, err: 0.18 },
    { name: 'HARD', react: 12, block: 0.55, perfect: 0.12, dodge: 0.11, combo: 0.72, aggr: 0.7, special: 0.45, err: 0.08 },
    { name: 'EXPERT', react: 8, block: 0.7, perfect: 0.22, dodge: 0.14, combo: 0.86, aggr: 0.8, special: 0.6, err: 0.04 },
    { name: 'MASTER', react: 5, block: 0.84, perfect: 0.36, dodge: 0.17, combo: 0.95, aggr: 0.85, special: 0.72, err: 0.01 }
];
type K = Partial<Input> & { f?: boolean; b?: boolean };
interface Step { k: K; n: number; chain?: boolean; wait?: number }
const COMBOS: Record<string, Step[]> = {
    ppk: [{ k: { J: true }, n: 1 }, { k: { J: true }, n: 1, chain: true }, { k: { K: true }, n: 1, chain: true }],
    pppk: [{ k: { J: true }, n: 1 }, { k: { J: true }, n: 1, chain: true }, { k: { J: true }, n: 1, chain: true }, { k: { K: true }, n: 1, chain: true }],
    lowUpFly: [{ k: { d: true, K: true }, n: 1 }, { k: { J: true }, n: 1, chain: true }, { k: { K: true }, n: 1, chain: true }],
    dashSlash: [{ k: { D: true }, n: 1 }, { k: { J: true }, n: 1, wait: 3 }, { k: { L: true }, n: 1, chain: true }],
    kk: [{ k: { K: true }, n: 1 }, { k: { K: true }, n: 1, chain: true }, { k: { K: true }, n: 1, chain: true }],
    heavy: [{ k: { L: true }, n: 1 }],
    sweep: [{ k: { d: true, L: true }, n: 1 }],
    lowp: [{ k: { d: true, J: true }, n: 1 }, { k: { J: true }, n: 1, chain: true }],
    jumpIn: [{ k: { u: true, f: true }, n: 1 }, { k: { K: true }, n: 1, wait: 14 }, { k: { L: true }, n: 1, chain: true }],
    throw: [{ k: { f: true, L: true }, n: 1 }]
};
/**
 * Opponent AI: a finite-state machine (neutral / aggressive / defensive / zoning) with a decision layer.
 * It perceives the player through a reaction delay, manages distance, blocks or dodges telegraphed
 * attacks (low guard against low attacks), punishes whiffs and recovery, uses real combo chains timed to
 * the cancel windows, throws turtling players, anti-airs jumpers and spends energy on abilities.
 */
export class AI {
    plan: Step[] = []; mode: 'neutral' | 'aggr' | 'def' | 'zone' = 'neutral'; modeT = 0; hist: { state: string; phase: string; lvl: string; x: number; y: number; st: number; mf: number; air: boolean }[] = [];
    blockT = 0; blockLow = false; cool = 30; seen = { jumps: 0, blocks: 0 }; walkT = 0; walkDir = 0;
    constructor(public me: Fighter, public d: Diff, private rnd: () => number = Math.random) {}
    think(o: Fighter, B: Battle): Input {
        const me = this.me, out = NOIN(), r = this.rnd;
        this.hist.push({ state: o.state, phase: o.phaseName, lvl: o.move?.lvl || '', x: o.x, y: o.y, st: o.move ? o.F(o.move.st, o.move) : 0, mf: o.mf, air: !o.ground });
        if (this.hist.length > 40) this.hist.shift();
        const seen = this.hist[Math.max(0, this.hist.length - 1 - this.d.react)];
        if (seen.state === 'block' || seen.state === 'blockstun') this.seen.blocks += 0.02; if (seen.air) this.seen.jumps += 0.02;
        this.seen.blocks *= 0.995; this.seen.jumps *= 0.995;
        const dist = Math.abs(o.x - me.x), reach = 1.0 + me.weapon.reach * me.scale, oReach = 1.0 + o.weapon.reach * o.scale;
        const set = (k: K) => { for (const key in k) { if (key === 'f') { if (me.face > 0) out.r = true; else out.l = true; } else if (key === 'b') { if (me.face > 0) out.l = true; else out.r = true; } else (out as any)[key] = (k as any)[key]; } };
        // style changes over the fight
        if (--this.modeT <= 0) {
            this.modeT = 300 + r() * 300; const hpR = me.hp / me.maxHp - o.hp / o.maxHp, zoner = ['blue_shadow', 'fire_storm', 'lightning_strike'].includes(me.d.ability);
            this.mode = hpR < -0.25 ? (zoner && r() < 0.5 ? 'zone' : 'def') : r() < me.d.ai.aggression * this.d.aggr + 0.2 ? 'aggr' : zoner && r() < 0.4 ? 'zone' : 'neutral';
        }
        if (!me.free() && me.state !== 'attack' && me.state !== 'dash') { this.plan = []; if (me.state === 'blockstun') { out.U = true; out.d = this.blockLow; } return out; }
        if (me.counterT > 0 && r() < this.d.combo) this.plan = [{ k: { J: true }, n: 1 }, { k: { L: true }, n: 1, chain: true }];
        // execute the current plan (combo chains are pressed inside the cancel window)
        if (this.plan.length) {
            const s = this.plan[0];
            if (s.wait && s.wait > 0) { s.wait--; return out; }
            if (s.chain && !(me.canChain() && me.phaseName !== 'st')) { if (me.state !== 'attack') this.plan = []; return out; }
            set(s.k); if (--s.n <= 0) this.plan.shift(); return out;
        }
        if (me.state === 'attack') return out;
        // defence: react to telegraphed attacks after the reaction delay
        const threat = seen.state === 'attack' && (seen.phase === 'st' || seen.phase === 'ac') && dist < oReach + 0.7;
        if (this.blockT > 0) { this.blockT--; out.U = true; out.d = this.blockLow; return out; }
        if (threat && !(this.mode === 'aggr' && r() < 0.3)) {
            const roll = r();
            if (roll < this.d.perfect && seen.st - seen.mf < 6) { this.blockT = 10; this.blockLow = seen.lvl === 'low'; out.U = true; out.d = this.blockLow; return out; }
            if (roll < this.d.block) { this.blockT = 14 + (this.d.react >> 1); this.blockLow = seen.lvl === 'low' && r() > this.d.err; return out; }
            if (roll < this.d.block + this.d.dodge) { set({ D: true, b: true }); return out; }
        }
        for (const p of B.projs) if (p.owner !== me.side && p.delay === 0 && (p.x - me.x) * Math.sign(p.vx) < 0 && Math.abs(p.x - me.x) < 3.5 && r() < this.d.block + 0.2) {
            if (p.lvl === 'low' && r() < 0.6) set({ u: true }); else { this.blockT = 16; this.blockLow = p.lvl === 'low'; } return out;
        }
        if (B.projs.some(p => p.owner !== me.side && p.delay > 0 && Math.abs(p.x - me.x) < 1) && r() < this.d.block + 0.3) { set({ D: true, b: true }); return out; }
        if (--this.cool > 0) return this.move(out, dist, reach, set);
        this.cool = Math.round((this.d.react * 0.8 + r() * 20) / (0.6 + this.d.aggr));
        if (r() < this.d.err) return this.move(out, dist, reach, set);
        const punish = (seen.state === 'stagger' || seen.state === 'land' || (seen.state === 'attack' && seen.phase === 'rc') || seen.state === 'getup') && dist < reach + 0.5;
        // ultimate / abilities
        const ab = ABILITIES[me.d.ability], ab2 = me.d.ability2 && (!me.d.boss || me.phase > 1) ? ABILITIES[me.d.ability2] : null;
        if (me.energy >= 100 && dist < 3.5 && r() < this.d.special + 0.2) { set({ I: true }); return out; }
        for (const a of [ab, ab2]) if (a && me.energy >= a.cost && !(me.cds[a.id]! > 0) && r() < this.d.special * (this.mode === 'zone' ? 1.6 : 0.8)) {
            const good = a.kind === 'projectile' || a.kind === 'groundwave' ? dist > 2.2 : a.kind === 'strike' ? true : a.kind === 'aoe' ? dist < 2.3 : a.kind === 'melee' ? dist < 3.2 : a.kind === 'teleport' ? dist > 1.5 && dist < 5 : dist < 4;
            if (good) { set({ I: true, d: a === ab2 }); return out; }
        }
        if (seen.air && dist < 1.8 && r() < this.d.combo) { this.plan = [{ k: { K: true }, n: 1 }, { k: { K: true }, n: 1, chain: true }]; return out; }
        if (dist < 1.0 && this.seen.blocks > 0.6 && r() < 0.5) { this.plan = COMBOS.throw.map(s => ({ ...s })); return out; }
        if (punish || (dist < reach + 0.15 && r() < this.d.aggr * (this.mode === 'def' ? 0.5 : 1))) {
            const pool = r() < this.d.combo ? ['ppk', 'pppk', 'lowUpFly', 'kk', 'lowp', 'ppk'] : ['heavy', 'sweep', 'heavy', 'lowp'];
            if (me.weapon.heavy) pool.push('heavy');
            const c = pool[Math.floor(r() * pool.length)]; this.plan = COMBOS[c].map(s => ({ ...s, k: { ...s.k } })); return out;
        }
        if (dist > reach + 0.4 && dist < 3.2 && r() < 0.25 * this.d.aggr) { const c = r() < me.d.ai.jumpy * 2 ? 'jumpIn' : 'dashSlash'; this.plan = COMBOS[c].map(s => ({ ...s, k: { ...s.k } })); return out; }
        return this.move(out, dist, reach, set);
    }
    private move(out: Input, dist: number, reach: number, set: (k: K) => void) {
        const want = this.mode === 'zone' ? 3.6 : this.mode === 'def' ? reach + 0.7 : Math.max(0.8, Math.min(reach, this.me.d.ai.range));
        if (--this.walkT <= 0) { this.walkT = 10 + Math.floor(this.rnd() * 20); this.walkDir = dist > want + 0.3 ? 1 : dist < want - 0.5 ? -1 : this.rnd() < 0.3 ? (this.rnd() < 0.5 ? 1 : -1) : 0; }
        if (this.walkDir > 0) set({ f: true }); else if (this.walkDir < 0) set({ b: true });
        if (dist > 4.5 && this.walkDir > 0 && this.rnd() < 0.02) { set({ f: true }); }
        return out;
    }
}
