import type { FighterDef, WeaponId, AbilityId } from '../config/fighters';
import { WEAPONS, WeaponDef, GEAR_BY_ID } from '../config/weapons';
import { ABILITIES } from '../config/abilities';
import { MOVES, Move, Btn } from './moves';
import { Box, toWorld } from '../hitboxes/boxes';
import { GRAVITY, ARENA_HALF, JUMP_V, WALK, WALK_BACK, RUN } from '../physics/physics';
import type { Battle } from './battle';

export type State = 'idle' | 'walk' | 'run' | 'crouch' | 'jump' | 'land' | 'attack' | 'block' | 'dash' | 'dodge' | 'roll' | 'hitstun' | 'blockstun' | 'stagger' | 'fall' | 'down' | 'getup' | 'grabbed' | 'dead' | 'win' | 'intro';
export interface Input { l: boolean; r: boolean; u: boolean; d: boolean; J: boolean; K: boolean; L: boolean; U: boolean; D: boolean; I: boolean }
export const NOIN = (): Input => ({ l: false, r: false, u: false, d: false, J: false, K: false, L: false, U: false, D: false, I: false });
export interface Loadout { weapon?: WeaponId; gear?: string[]; level?: number; hpMul?: number; powMul?: number }
const BUF = 9; // input buffer window (frames)

/**
 * One fighter: a deterministic state machine stepped at 60 Hz. Owns physics, input buffering,
 * move phases (startup / active / recovery), cancels into combo follow-ups, stuns and boxes.
 */
export class Fighter {
    x: number; y = 0; vx = 0; vy = 0; face: 1 | -1; hp: number; maxHp: number; energy = 20;
    state: State = 'intro'; t = 0; move: Move | null = null; mf = 0; hitDone = false; hits = 0; stun = 0; invul = 0;
    ground = true; jumps = 0; blockLow = false; parryT = 0; counterT = 0; comboTaken = 0; comboDmg = 0; reaction: 'head' | 'body' | 'leg' = 'body';
    run = false; lastFwd = -99; frame = 0; buf: Partial<Record<string, number>> = {}; prev = NOIN(); cds: Partial<Record<AbilityId, number>> = {};
    weapon: WeaponDef; power: number; spd: number; def: number; scale: number; phase = 1; grab: Fighter | null = null; grabT = 0; castId: AbilityId | null = null;
    airActs = 0; walkPh = 0; gear: string[]; level: number; infiniteEnergy = false; hitFlash = 0; lastHitBy = '';
    constructor(public d: FighterDef, public side: 0 | 1, load: Loadout = {}) {
        this.weapon = WEAPONS[load.weapon || d.weapon]; this.gear = load.gear || []; this.level = load.level || 1;
        let hpb = 0, defb = 0; for (const g of this.gear) { const G = GEAR_BY_ID[g]; if (G) { hpb += G.hp; defb += G.def; } }
        const lv = 1 + (this.level - 1) * 0.025;
        this.maxHp = this.hp = Math.round((d.hp + hpb) * lv * (load.hpMul || 1));
        this.power = d.power * lv * (load.powMul || 1) * (this.gear.includes('gloves_iron') ? 1.04 : 1); this.spd = d.speed; this.def = d.defense + defb;
        this.scale = d.boss?.scale || 1; this.face = side === 0 ? 1 : -1; this.x = side === 0 ? -2.2 : 2.2;
    }
    /** Frames scaled by fighter speed and weapon speed. */
    F(n: number, m?: Move) { return Math.max(1, Math.round(n / (this.spd * (m?.wpn ? this.weapon.speed : 1)))); }
    get phaseName(): 'st' | 'ac' | 'rc' | '' {
        const m = this.move; if (!m) return ''; const st = this.F(m.st, m), ac = m.slam ? 999 : this.F(m.ac, m);
        return this.mf <= st ? 'st' : this.mf <= st + ac ? 'ac' : 'rc';
    }
    canChain() { return this.state === 'attack' && !!this.move?.cancel && this.phaseName !== 'st'; }
    free() { return ['idle', 'walk', 'run', 'crouch', 'jump', 'land', 'block'].includes(this.state); }
    crouching() { return this.state === 'crouch' || (this.state === 'block' && this.blockLow) || (this.state === 'blockstun' && this.blockLow) || !!this.move?.crouch || this.state === 'roll'; }
    hurtbox(): Box {
        const s = this.scale, w = 0.56 * s * this.d.look.build; let h = 1.72 * s * this.d.look.height;
        if (this.crouching()) h *= 0.62; if (this.state === 'down' || this.state === 'dead') h = 0.45 * s;
        if (this.state === 'fall') h *= 0.75;
        return { x: this.x - w / 2, y: this.y, w, h };
    }
    hitbox(): Box | null {
        const m = this.move; if (!m || this.phaseName !== 'ac' || this.hitDone || m.cast || m.throw && this.grab) return null;
        const r = m.wpn ? this.weapon.reach : 0;
        return toWorld(this.x, this.y, this.face, this.scale, m.hb[0] + r * 0.5, m.hb[1], m.hb[2] + r, m.hb[3]);
    }
    private has(b: string) { const f = this.buf[b]; return f !== undefined && this.frame - f <= BUF; }
    private take(b: string) { delete this.buf[b]; }
    start(id: string) {
        const m = MOVES[id]; this.move = m; this.mf = 0; this.hitDone = false; this.hits = 0; this.state = 'attack'; this.t = 0;
        if (m.air) this.airActs++;
        if (!m.air && this.ground && !m.dash) this.vx *= 0.3;
    }
    /** During hit-stop the sim is frozen but presses must still be buffered (so combos chain through the freeze). */
    bufferOnly(inp: Input) {
        for (const k of ['J', 'K', 'L', 'I', 'D', 'u', 'U'] as const) if (inp[k] && !this.prev[k]) { this.buf[k] = this.frame; if (k === 'U') this.parryT = 8; }
        this.prev = { ...inp };
    }
    toIdle() { this.move = null; this.state = this.ground ? 'idle' : 'jump'; this.t = 0; }
    update(inp: Input, o: Fighter, B: Battle) {
        this.frame++; this.t++; this.hitFlash = Math.max(0, this.hitFlash - 1);
        const pr = (k: keyof Input) => inp[k] && !this.prev[k];
        for (const k of ['J', 'K', 'L', 'I', 'D', 'u', 'U'] as const) if (pr(k)) this.buf[k] = this.frame;
        const fwd = this.face > 0 ? inp.r : inp.l, back = this.face > 0 ? inp.l : inp.r;
        if ((this.face > 0 ? pr('r') : pr('l'))) { if (this.frame - this.lastFwd < 14) this.run = true; this.lastFwd = this.frame; }
        if (!fwd) this.run = false;
        if (this.invul > 0) this.invul--; if (this.parryT > 0) this.parryT--; if (this.counterT > 0) this.counterT--;
        if (pr('U')) this.parryT = 8;
        for (const k in this.cds) this.cds[k as AbilityId] = Math.max(0, (this.cds[k as AbilityId] || 0) - 1 / 60);
        this.energy = Math.min(100, this.energy + (this.infiniteEnergy ? 2 : 0.02));
        switch (this.state) {
            case 'intro': case 'win': case 'dead': case 'grabbed': this.vx *= 0.8; break;
            case 'hitstun': case 'blockstun': case 'stagger':
                if (--this.stun <= 0) { if (this.state === 'hitstun') { this.comboTaken = 0; this.comboDmg = 0; } this.state = inp.U ? 'block' : 'idle'; this.t = 0; }
                break;
            case 'fall': break;
            case 'down': if (--this.stun <= 0) { this.state = this.hp > 0 ? 'getup' : 'dead'; this.stun = 22; this.invul = 30; this.t = 0; if (this.hp > 0) B.ev({ t: 'getup', side: this.side }); } break;
            case 'getup': if (--this.stun <= 0) { this.state = 'idle'; this.comboTaken = 0; this.comboDmg = 0; this.t = 0; } break;
            case 'attack': this.stepMove(inp, o, B); break;
            case 'dash':
                if (this.has('J')) { this.take('J'); this.start('dashslash'); break; }
                if (this.has('L')) { this.take('L'); this.start('heavy'); break; }
                if (this.t > 12) this.toIdle(); break;
            case 'dodge': case 'roll': if (this.t > (this.state === 'roll' ? 20 : 15)) this.toIdle(); break;
            case 'land': if (this.t > 5) { this.state = 'idle'; this.t = 0; } else if (this.t > 2) this.controls(inp, o, B, fwd, back); break;
            default: this.controls(inp, o, B, fwd, back);
        }
        this.physics(o);
        if (this.state === 'walk' || this.state === 'run') this.walkPh += (this.state === 'run' ? 0.32 : 0.17) * Math.sign(this.vx * this.face || 1);
        this.prev = { ...inp };
    }
    private stepMove(inp: Input, o: Fighter, B: Battle) {
        const m = this.move!; this.mf++;
        const st = this.F(m.st, m), ac = this.F(m.ac, m), rc = this.F(m.rc, m);
        if (this.mf === st + 1) {
            if (m.dash) { this.vx = m.dash[0] * this.face * this.spd; if (m.dash[1]) { this.vy = m.dash[1]; this.ground = false; } }
            if (m.cast && this.castId) B.cast(this, o, this.castId);
            if (m.ult) B.ultStart(this, o);
            if (!m.cast) B.ev({ t: 'whoosh', side: this.side, x: this.x + this.face * 0.6, y: this.y + 1.1, big: m.sfx === 'heavy' || this.weapon.heavy });
        }
        if (m.slam && this.mf > st) { this.vy = -16; this.vx = this.face * 1.5; if (this.ground) { B.slamLand(this, o); this.mf = st + 999; this.move = { ...m, slam: false, ac: 0 }; this.mf = st + 1; } return; }
        if (m.multi && this.phaseName === 'ac' && (this.mf - st) % m.multi === 0) this.hitDone = false;
        if (m.cancel && this.phaseName !== 'st') {
            const late = this.mf - st - ac;
            for (const b of ['J', 'K', 'L'] as Btn[]) if (m.cancel[b] && this.has(b) && (this.hits > 0 || (late > 0 && late < 10))) { this.take(b); this.start(m.cancel[b]!); return; }
        }
        if (m.air && this.ground && this.mf > 2) { this.toIdle(); this.state = 'land'; return; }
        if (this.mf >= st + ac + rc) { if (this.grab) return; this.toIdle(); }
    }
    private controls(inp: Input, o: Fighter, B: Battle, fwd: boolean, back: boolean) {
        const dist = Math.abs(o.x - this.x);
        if (this.ground) {
            if (this.counterT > 0 && this.has('J')) { this.take('J'); this.start('counter'); this.counterT = 0; return; }
            if (this.has('I')) {
                this.take('I');
                if (this.energy >= 100) { this.energy = 0; this.start('ult'); B.ev({ t: 'ultcharge', side: this.side }); return; }
                const id = inp.d && this.d.ability2 ? this.d.ability2 : this.d.ability, A = ABILITIES[id];
                if (this.energy >= A.cost && !(this.cds[id]! > 0)) { this.energy -= A.cost; this.cds[id] = A.cd; this.castId = id; this.start('cast'); B.ev({ t: 'castStart', side: this.side, s: id }); return; }
                B.ev({ t: 'nope', side: this.side });
            }
            if (this.has('D')) {
                this.take('D');
                if (back) { this.state = 'dodge'; this.vx = -6.8 * this.face; this.invul = 14; }
                else if (inp.d) { this.state = 'roll'; this.vx = 6.8 * this.face; this.invul = 16; }
                else { this.state = 'dash'; this.vx = 9 * this.face * this.spd; }
                this.t = 0; B.ev({ t: 'dash', side: this.side, x: this.x, y: 0.2 }); return;
            }
            if (this.has('u')) { this.take('u'); this.jump(fwd ? 3 : back ? -2.6 : 0, B); return; }
            if (this.has('J') || this.has('K') || this.has('L')) {
                const b = this.has('L') ? 'L' : this.has('K') ? 'K' : 'J'; this.take(b);
                if (inp.d) this.start(b === 'J' ? 'lowp' : b === 'K' ? 'lowk' : 'sweep');
                else if (b === 'L' && fwd && dist < 1.05 * Math.max(this.scale, o.scale) && o.ground && o.state !== 'dead') this.start('throw');
                else this.start(b === 'J' ? 'jab' : b === 'K' ? 'kick' : 'heavy');
                return;
            }
            if (inp.U) { if (this.state !== 'block') this.t = 0; this.state = 'block'; this.blockLow = inp.d; this.vx = 0; return; }
            if (inp.d) { this.state = 'crouch'; this.vx = 0; return; }
            if (fwd) { this.vx = (this.run ? RUN : WALK) * this.spd * this.face; this.state = this.run ? 'run' : 'walk'; }
            else if (back) { this.vx = -WALK_BACK * this.spd * this.face; this.state = 'walk'; }
            else { this.vx = 0; this.state = 'idle'; }
        } else {
            if (this.has('u') && this.d.doubleJump && this.jumps < 2) { this.take('u'); this.vy = JUMP_V * 0.85; this.jumps = 2; B.ev({ t: 'jump', side: this.side, x: this.x, y: this.y, big: true }); return; }
            if (this.airActs < 2 && (this.has('J') || this.has('K') || this.has('L'))) {
                const b = this.has('L') ? 'L' : this.has('K') ? 'K' : 'J'; this.take(b); this.start(b === 'J' ? 'airp' : b === 'K' ? 'airk' : 'slam'); return;
            }
            if (fwd) this.vx += (3 * this.face - this.vx) * 0.05; else if (back) this.vx += (-2.5 * this.face - this.vx) * 0.05;
        }
    }
    jump(vx: number, B: Battle) { this.vy = JUMP_V; this.vx = vx * this.face * this.spd; this.ground = false; this.jumps = 1; this.airActs = 0; this.state = 'jump'; this.t = 0; B.ev({ t: 'jump', side: this.side, x: this.x, y: 0 }); }
    private physics(o: Fighter) {
        if (!this.ground) {
            this.vy -= GRAVITY / 60 * (this.state === 'fall' ? 0.9 : 1); this.y += this.vy / 60; this.x += this.vx / 60;
            if (this.y <= 0) {
                this.y = 0; this.ground = true; this.vy = 0; this.jumps = 0; this.airActs = 0;
                if (this.state === 'fall') { this.state = 'down'; this.stun = this.hp > 0 ? 34 : 9999; this.vx *= 0.3; this.t = 0; this.landed = 2; }
                else if (this.state === 'jump') { this.state = 'land'; this.t = 0; this.vx *= 0.4; this.landed = 1; }
            }
        } else {
            this.x += this.vx / 60;
            if (!['walk', 'run', 'dash', 'dodge', 'roll'].includes(this.state) && !(this.state === 'attack' && this.move?.dash && this.phaseName === 'ac')) this.vx *= 0.82;
            if (this.state === 'dash' || this.state === 'dodge' || this.state === 'roll') this.vx *= 0.9;
        }
        this.x = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, this.x));
        if (this.ground && (this.free() || this.state === 'land') && o.state !== 'dead' && Math.abs(o.x - this.x) > 0.05) this.face = o.x > this.x ? 1 : -1;
    }
    landed = 0;
}
