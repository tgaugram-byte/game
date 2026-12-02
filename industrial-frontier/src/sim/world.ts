import { BUILDING, BuildingDef, ITEM, RECIPE, RECIPES, Recipe, SMELT_BY_INPUT, TECH, TECHS, CHUNK, Ground, ORES } from '../data/defs';
import { genChunk, ChunkData } from '../world/gen';
import { Inv } from './inv';

/**
 * The simulation. Everything is real state: each item on a belt is an object with a position,
 * machines hold their own inventories, power is solved per electric network every tick.
 * Only "active" belts (those carrying items) are updated, so a big idle factory costs little.
 */
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
export const tkey = (x: number, y: number) => (x + 32768) * 65536 + (y + 32768);
export const ckey = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);
export const unkey = (k: number): [number, number] => [Math.floor(k / 65536) - 32768, (k % 65536) - 32768];
const FLUIDS = new Set(['water', 'crude-oil', 'petroleum']);
const AMMO = new Set(['ammo', 'ammo-ap']);
export const BELT_GAP = 0.25;
export const DAY = 480;

export interface BeltItem { it: string; p: number }
export class Ent {
    static seq = 1;
    id = Ent.seq++;
    kind: BuildingDef['kind'];
    w: number; h: number; hp: number;
    items: BeltItem[] = [];             // belts / undergrounds
    partner: Ent | null = null; out = false;  // underground pair; out=true for the exit
    buf: string[] = []; toggle = 0;     // splitter
    held: string | null = null; arm = 0; armDir = 0;  // inserter (arm: 0 at source .. 1 at target)
    fuel?: Inv; fuelE = 0; water = 0;   // burner energy (MJ) and steam water (s)
    input?: Inv; output?: Inv; ammo?: Inv; store?: Inv;
    recipe: string | null = null; progress = 0; working = false; want = false;
    charge = 0;                         // accumulator kJ
    rounds = 0; aim = 0; cd = 0; target: Enemy | null = null; // turret
    sat = 0; net = -1;                  // power satisfaction 0..1 and network id
    ores: number[] = []; oreI = 0;      // miner tiles
    status = '';                        // human readable state for the UI
    radarI = 0;
    view: any = null;                   // render objects (owned by the scene)
    constructor(public def: BuildingDef, public x: number, public y: number, public dir: number) {
        this.kind = def.kind; this.hp = def.hp;
        const rot = def.kind === 'splitter' ? (dir % 2 === 0 ? [1, 2] : [2, 1]) : def.kind === 'offshore' ? (dir % 2 === 0 ? [2, 1] : [1, 2]) : [def.w, def.h];
        this.w = rot[0]; this.h = rot[1];
    }
    get cx() { return this.x + this.w / 2; }
    get cy() { return this.y + this.h / 2; }
}
export interface Enemy { id: number; type: 'crawler' | 'spitter' | 'brute'; x: number; y: number; hp: number; max: number; speed: number; dmg: number; range: number; rate: number; cd: number; target: Ent | null; tp: boolean; ang: number; anim: number; retarget: number; nest: number }
export interface Nest { key: number; x: number; y: number; hp: number; cd: number; alive: boolean; spawned: number }
export const ENEMY = {
    crawler: { hp: 45, speed: 3.0, dmg: 8, range: 1.1, rate: 1.1 },
    spitter: { hp: 70, speed: 2.2, dmg: 12, range: 7, rate: 0.7 },
    brute: { hp: 420, speed: 1.5, dmg: 45, range: 1.4, rate: 0.8 }
};
export interface Net { id: number; poles: Ent[]; cons: Ent[]; gens: Ent[]; accs: Ent[]; demand: number; supply: number; cap: number; sat: number; charge: number; chargeMax: number }

export interface Hooks {
    notify(text: string, kind?: 'info' | 'warn' | 'good' | 'bad'): void;
    sfx(name: string, x?: number, y?: number): void;
    fx(type: string, x: number, y: number, x2?: number, y2?: number): void;
    removed(e: Ent): void; added(e: Ent): void;
    chunk(cx: number, cy: number, kind: 'revealed' | 'dirty'): void;
}

export class World {
    chunks = new Map<number, ChunkData>();
    grid = new Map<number, Ent>();
    ents = new Set<Ent>();
    byChunk = new Map<number, Set<Ent>>();
    activeBelts = new Set<Ent>();
    explored = new Set<number>();
    mods = new Map<number, number>();      // ore amount changes (tile -> amount)
    removedDecor = new Set<number>();
    nests = new Map<number, Nest>();
    deadNests = new Set<number>();
    enemies: Enemy[] = []; enemySeq = 1;
    nets: Net[] = []; netsDirty = true;
    time = 0; attackT = 540; waves = 0;
    research = { current: null as string | null, units: 0, done: new Set<string>() };
    bonus = { mining: 0, speed: 0, damage: 0, craft: 0 };
    stats = { prod: new Map<string, number[]>(), cons: new Map<string, number[]>(), bin: 0 };
    player = { x: 0.5, y: 0.5, hp: 250, max: 250 };
    playTime = 0;
    constructor(public seed: number, public hooks: Hooks) { }

    // ------------------------------------------------------------------ terrain access
    chunk(cx: number, cy: number): ChunkData {
        const k = ckey(cx, cy); let c = this.chunks.get(k);
        if (!c) { c = genChunk(this.seed, cx, cy); this.addChunk(c); }
        return c;
    }
    hasChunk(cx: number, cy: number) { return this.chunks.has(ckey(cx, cy)); }
    /** Register generated chunk data (from the worker) and apply saved modifications. */
    addChunk(c: ChunkData) {
        const k = ckey(c.cx, c.cy); if (this.chunks.has(k)) return this.chunks.get(k)!;
        this.chunks.set(k, c);
        for (let i = 0; i < CHUNK * CHUNK; i++) {
            const x = c.cx * CHUNK + (i % CHUNK), y = c.cy * CHUNK + Math.floor(i / CHUNK), t = tkey(x, y);
            const m = this.mods.get(t); if (m !== undefined) { c.amount[i] = m; if (m <= 0) c.ore[i] = 0; }
            if (this.removedDecor.has(t)) c.decor[i] = 0;
        }
        for (const i of c.nests) {
            const x = c.cx * CHUNK + (i % CHUNK), y = c.cy * CHUNK + Math.floor(i / CHUNK), nk = tkey(x, y);
            if (!this.deadNests.has(nk) && !this.nests.has(nk)) this.nests.set(nk, { key: nk, x: x + 0.5, y: y + 0.5, hp: 600, cd: 5, alive: true, spawned: 0 });
        }
        return c;
    }
    tile(x: number, y: number) {
        const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), c = this.chunk(cx, cy);
        const i = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK);
        return { c, i, g: c.ground[i] as Ground, ore: c.ore[i], amount: c.amount[i], decor: c.decor[i] };
    }
    isWater(x: number, y: number) { const g = this.tile(x, y).g; return g === Ground.Water || g === Ground.DeepWater; }
    blocked(x: number, y: number) { const g = this.tile(x, y).g; return g === Ground.Water || g === Ground.DeepWater || g === Ground.Lava; }
    setAmount(x: number, y: number, a: number) {
        const t = this.tile(x, y); t.c.amount[t.i] = Math.max(0, a); if (a <= 0 && t.c.ore[t.i] !== 6) t.c.ore[t.i] = 0;
        this.mods.set(tkey(x, y), Math.max(0, a)); if (a <= 0) this.hooks.chunk(t.c.cx, t.c.cy, 'dirty');
    }
    removeDecor(x: number, y: number) { const t = this.tile(x, y); t.c.decor[t.i] = 0; this.removedDecor.add(tkey(x, y)); this.hooks.chunk(t.c.cx, t.c.cy, 'dirty'); }
    reveal(cx: number, cy: number) { const k = ckey(cx, cy); if (this.explored.has(k)) return false; this.explored.add(k); this.chunk(cx, cy); this.hooks.chunk(cx, cy, 'revealed'); return true; }

    // ------------------------------------------------------------------ research & recipes
    unlocked(recipeId: string) { const r = RECIPE[recipeId]; if (!r) return false; if (!r.locked) return true; return TECHS.some(t => this.research.done.has(t.id) && t.unlocks.includes(recipeId)); }
    techAvailable(id: string) { const t = TECH[id]; return !this.research.done.has(id) && t.req.every(r => this.research.done.has(r)); }
    techUnits(id: string) { return Math.max(...Object.values(TECH[id].cost).map(v => v || 0)); }
    finishTech(id: string) {
        const t = TECH[id]; this.research.done.add(id); this.research.current = null; this.research.units = 0;
        if (t.effect) for (const k of Object.keys(t.effect) as (keyof World['bonus'])[]) this.bonus[k] += t.effect[k] || 0;
        this.hooks.notify(`Исследовано: ${t.name}`, 'good'); this.hooks.sfx('research');
    }

    // ------------------------------------------------------------------ statistics (60 one-second bins)
    record(id: string, n: number, consumed = false) {
        const map = consumed ? this.stats.cons : this.stats.prod; let a = map.get(id);
        if (!a) { a = new Array(60).fill(0); map.set(id, a); }
        a[this.stats.bin % 60] += n;
    }
    perMinute(id: string, consumed = false) { const a = (consumed ? this.stats.cons : this.stats.prod).get(id); return a ? a.reduce((s, v) => s + v, 0) : 0; }

    // ------------------------------------------------------------------ placement
    at(x: number, y: number) { return this.grid.get(tkey(x, y)); }
    dims(def: BuildingDef, dir: number): [number, number] { const e = new Ent(def, 0, 0, dir); Ent.seq--; return [e.w, e.h]; }
    /** null if the building fits, otherwise the reason in Russian. */
    canPlace(id: string, x: number, y: number, dir: number): string | null {
        const def = BUILDING[id]; const [w, h] = this.dims(def, dir);
        let oil = 0, ore = 0;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
            const tx = x + i, ty = y + j, t = this.tile(tx, ty);
            if (t.g === Ground.Water || t.g === Ground.DeepWater) return 'Нельзя строить на воде';
            if (t.g === Ground.Lava) return 'Нельзя строить на лаве';
            if (this.at(tx, ty)) return 'Место занято';
            if (t.decor) return 'Мешает дерево или скала (снесите правой кнопкой)';
            if (this.nests.has(tkey(tx, ty))) return 'Здесь гнездо';
            if (t.ore === 6) oil++; else if (t.ore) ore++;
        }
        if (def.kind === 'pumpjack' && !oil) return 'Нефтекачалку нужно ставить на нефтяное месторождение';
        if (def.kind === 'miner' && !this.minerTiles(x, y, w, h, def.burner ? 0 : 1).length) return 'Под буром нет руды';
        if (def.kind === 'offshore') { const [bx, by] = this.backTile(x, y, w, h, dir); if (!this.isWater(bx, by)) return 'Насос ставится у воды (вода позади насоса)'; }
        for (const n of this.nests.values()) if (n.alive && Math.hypot(n.x - (x + w / 2), n.y - (y + h / 2)) < 8) return 'Слишком близко к гнезду';
        return null;
    }
    minerTiles(x: number, y: number, w: number, h: number, pad: number) {
        const out: number[] = [];
        for (let j = -pad; j < h + pad; j++) for (let i = -pad; i < w + pad; i++) { const t = this.tile(x + i, y + j); if (t.ore && t.ore !== 6 && t.amount > 0) out.push(tkey(x + i, y + j)); }
        return out;
    }
    frontTile(e: { x: number; y: number; w: number; h: number; dir: number }): [number, number] {
        const mx = Math.floor((e.w - 1) / 2), my = Math.floor((e.h - 1) / 2);
        return [[e.x + e.w, e.y + my], [e.x + mx, e.y + e.h], [e.x - 1, e.y + my], [e.x + mx, e.y - 1]][e.dir] as [number, number];
    }
    backTile(x: number, y: number, w: number, h: number, dir: number): [number, number] { return this.frontTile({ x, y, w, h, dir: (dir + 2) % 4 }); }

    place(id: string, x: number, y: number, dir: number, restoring = false): Ent {
        const def = BUILDING[id], e = new Ent(def, x, y, def.rotatable ? dir : 0);
        for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) this.grid.set(tkey(x + i, y + j), e);
        this.ents.add(e);
        const ck = ckey(Math.floor(x / CHUNK), Math.floor(y / CHUNK)); let s = this.byChunk.get(ck); if (!s) { s = new Set(); this.byChunk.set(ck, s); } s.add(e);
        switch (e.kind) {
            case 'miner': e.output = new Inv(1); if (def.burner) e.fuel = new Inv(1, i => !!ITEM[i].fuel && i !== 'uranium-cell'); e.ores = this.minerTiles(x, y, e.w, e.h, def.burner ? 0 : 1); break;
            case 'furnace': e.input = new Inv(1); e.output = new Inv(1); if (def.burner) e.fuel = new Inv(1, i => !!ITEM[i].fuel && i !== 'uranium-cell'); break;
            case 'assembler': e.input = new Inv(8); e.output = new Inv(3); break;
            case 'pumpjack': case 'offshore': e.output = new Inv(1); break;
            case 'lab': e.input = new Inv(4, i => ITEM[i].cat === 'science'); break;
            case 'generator': e.fuel = new Inv(1, i => i === 'coal' || i === 'wood'); if (id === 'steam-engine') e.input = new Inv(1, i => i === 'water'); break;
            case 'reactor': e.fuel = new Inv(1, i => i === 'uranium-cell'); break;
            case 'turret': if (id === 'turret') e.ammo = new Inv(1, i => AMMO.has(i)); break;
            case 'chest': e.store = new Inv(32); break;
            case 'tank': e.store = new Inv(50, i => FLUIDS.has(i)); break;
            case 'underground': if (!restoring) this.pairUnderground(e); break;
        }
        if (['pole', 'generator', 'solar', 'wind', 'accumulator', 'reactor'].includes(e.kind) || def.power > 0) this.netsDirty = true;
        this.hooks.added(e);
        return e;
    }
    /** An underground belt becomes the exit of the nearest unpaired entrance behind it (up to 5 tiles gap). */
    pairUnderground(e: Ent) {
        for (let d = 1; d <= 6; d++) {
            const o = this.at(e.x - DX[e.dir] * d, e.y - DY[e.dir] * d);
            if (o && o.kind === 'underground' && o.dir === e.dir) { if (!o.out && !o.partner) { o.partner = e; e.partner = o; e.out = true; } return; }
        }
    }
    remove(e: Ent): [string, number][] {
        const got: [string, number][] = [[e.def.id, 1]];
        const add = (inv?: Inv) => { if (inv) for (const p of inv.list()) got.push(p); };
        add(e.fuel); add(e.input); add(e.output); add(e.ammo); add(e.store);
        for (const b of e.items) got.push([b.it, 1]); for (const b of e.buf) got.push([b, 1]); if (e.held) got.push([e.held, 1]);
        if (e.partner) { e.partner.partner = null; if (e.out) e.partner.out = false; else { e.partner.out = false; this.pairUnderground(e.partner); } }
        this.unregister(e);
        return got;
    }
    private unregister(e: Ent) {
        for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) this.grid.delete(tkey(e.x + i, e.y + j));
        this.ents.delete(e); this.activeBelts.delete(e);
        this.byChunk.get(ckey(Math.floor(e.x / CHUNK), Math.floor(e.y / CHUNK)))?.delete(e);
        this.netsDirty = true; this.hooks.removed(e);
    }
    destroy(e: Ent) { this.hooks.fx('explosion', e.cx, e.cy); this.hooks.sfx('boom', e.cx, e.cy); this.unregister(e); this.hooks.notify(`Разрушено: ${ITEM[e.def.id].name}`, 'bad'); }
    damage(e: Ent, d: number) { e.hp -= d; if (e.hp <= 0 && this.ents.has(e)) this.destroy(e); }

    // ------------------------------------------------------------------ item transfer
    private beltSpace(b: Ent, pos: number) { for (const it of b.items) if (Math.abs(it.p - pos) < BELT_GAP - 1e-6) return false; return true; }
    beltInsert(b: Ent, it: string, pos: number): boolean {
        if (!this.beltSpace(b, pos)) return false;
        b.items.push({ it, p: pos }); b.items.sort((a, c) => c.p - a.p); this.activeBelts.add(b); return true;
    }
    /** Can `t` take `it` right now (used to choose what an inserter picks up)? */
    accepts(t: Ent | undefined, it: string, fromDir: number, drop = false): boolean {
        if (!t) return false;
        switch (t.kind) {
            case 'belt': case 'underground': return drop ? this.beltSpace(t, 0.5) : t.dir !== (fromDir + 2) % 4 && this.beltSpace(t, t.dir === fromDir ? 0 : 0.5);
            case 'splitter': return t.buf.length < 4;
            default: return this.machineSpace(t, it) > 0;
        }
    }
    offer(t: Ent | undefined, it: string, fromDir: number, drop = false): boolean {
        if (!t) return false;
        switch (t.kind) {
            case 'belt': case 'underground':
                if (drop) return this.beltInsert(t, it, 0.5);
                if (t.dir === fromDir) return this.beltInsert(t, it, 0);
                if (t.dir === (fromDir + 2) % 4) return false;
                return this.beltInsert(t, it, 0.5);                                   // side-loading
            case 'splitter': if (t.buf.length < 4) { t.buf.push(it); return true; } return false;
            default: return this.machineInsert(t, it);
        }
    }
    machineSpace(t: Ent, it: string): number {
        const def = ITEM[it];
        switch (t.kind) {
            case 'miner': return t.fuel && t.fuel.filter!(it) ? Math.max(0, 10 - t.fuel.count(it)) && t.fuel.space(it) : 0;
            case 'furnace': {
                if (t.fuel && t.fuel.filter!(it) && !SMELT_BY_INPUT[it]) return Math.min(t.fuel.space(it), 10 - t.fuel.count(it));
                const r = SMELT_BY_INPUT[it]; if (!r || !this.unlocked(r.id)) return 0;
                if (t.input!.total() && !t.input!.count(it)) return 0;
                return Math.max(0, r.in[0][1] * 6 - t.input!.count(it));
            }
            case 'assembler': {
                const r = t.recipe ? RECIPE[t.recipe] : null; if (!r) return 0;
                const need = r.in.find(p => p[0] === it); if (!need) return 0;
                return Math.max(0, Math.max(need[1] * 2, 4) - t.input!.count(it));
            }
            case 'lab': return def.cat === 'science' ? Math.max(0, 10 - t.input!.count(it)) : 0;
            case 'generator': if (t.fuel!.filter!(it)) return Math.max(0, 10 - t.fuel!.count(it)); if (t.input && t.input.filter!(it)) return Math.max(0, 10 - t.input.count(it)); return 0;
            case 'reactor': return it === 'uranium-cell' ? Math.max(0, 4 - t.fuel!.count(it)) : 0;
            case 'turret': return t.ammo && AMMO.has(it) ? Math.max(0, 20 - t.ammo.count(it)) : 0;
            case 'chest': case 'tank': return t.store!.space(it);
            default: return 0;
        }
    }
    machineInsert(t: Ent, it: string, n = 1): boolean {
        if (this.machineSpace(t, it) < n) return false;
        if ((t.kind === 'furnace' || t.kind === 'miner') && t.fuel && t.fuel.filter!(it) && !SMELT_BY_INPUT[it]) return t.fuel.add(it, n) === n;
        if (t.kind === 'generator') return (t.fuel!.filter!(it) ? t.fuel! : t.input!).add(it, n) === n;
        if (t.kind === 'reactor') return t.fuel!.add(it, n) === n;
        if (t.kind === 'turret') return t.ammo!.add(it, n) === n;
        if (t.kind === 'chest' || t.kind === 'tank') return t.store!.add(it, n) === n;
        return t.input!.add(it, n) === n;
    }
    /** Remove one item matching pred from a source entity (what inserters can grab). */
    take(s: Ent | undefined, pred: (it: string) => boolean): string | null {
        if (!s) return null;
        switch (s.kind) {
            case 'belt': case 'underground': { const k = s.items.findIndex(b => pred(b.it)); if (k < 0) return null; return s.items.splice(k, 1)[0].it; }
            case 'splitter': { const k = s.buf.findIndex(pred); return k < 0 ? null : s.buf.splice(k, 1)[0]; }
            case 'chest': case 'tank': { const it = s.store!.first(pred); if (it) s.store!.remove(it); return it; }
            default: { if (!s.output) return null; const it = s.output.first(pred); if (it) s.output.remove(it); return it; }
        }
    }
    /** Output of miners/pumps: straight into whatever is in front (belt, chest, machine), else keep in the buffer. */
    private push(e: Ent) {
        if (!e.output) return; const it = e.output.first(); if (!it) return;
        const [fx, fy] = this.frontTile(e); if (this.offer(this.at(fx, fy), it, e.dir)) e.output.remove(it);
    }

    // ------------------------------------------------------------------ tick
    daylight() { const t = (this.time % DAY) / DAY; return Math.max(0, Math.min(1, 0.5 + 0.75 * Math.cos(t * Math.PI * 2))); }
    /** Wind strength 0.25..1, changes slowly over time. */
    wind() { return 0.62 + 0.25 * Math.sin(this.time * 0.013) + 0.13 * Math.sin(this.time * 0.071 + 1.3); }
    isNight() { return this.daylight() < 0.25; }
    tick(dt: number) {
        this.time += dt; this.playTime += dt;
        const bin = Math.floor(this.time);
        if (bin !== this.stats.bin) { for (let b = this.stats.bin + 1; b <= bin && b <= this.stats.bin + 60; b++) { for (const a of this.stats.prod.values()) a[b % 60] = 0; for (const a of this.stats.cons.values()) a[b % 60] = 0; } this.stats.bin = bin; }
        if (this.netsDirty) this.buildNets();
        this.tickPower(dt);
        this.tickBelts(dt);
        for (const e of this.ents) if (e.kind !== 'belt' && e.kind !== 'underground') this.tickEnt(e, dt);
        this.tickEnemies(dt);
    }
    private tickBelts(dt: number) {
        for (const b of [...this.activeBelts]) {
            if (!b.items.length) { this.activeBelts.delete(b); continue; }
            const v = b.def.speed * dt;
            for (let i = 0; i < b.items.length; i++) {
                const it = b.items[i], lim = i === 0 ? 1 : b.items[i - 1].p - BELT_GAP;
                it.p = Math.min(it.p + v, Math.max(it.p, lim));
                if (i === 0 && it.p >= 1) {
                    let ok = false;
                    if (b.kind === 'underground' && !b.out) ok = !!b.partner && this.beltInsert(b.partner, it.it, 0);
                    else ok = this.offer(this.at(b.x + DX[b.dir], b.y + DY[b.dir]), it.it, b.dir);
                    if (ok) { b.items.shift(); i--; }
                }
            }
        }
    }
    private burner(e: Ent, kw: number, dt: number): number {
        if (e.fuelE <= 0 && e.fuel) { const f = e.fuel.first(); if (f) { e.fuel.remove(f); e.fuelE += ITEM[f].fuel!; this.record(f, 1, true); } }
        if (e.fuelE <= 0) return 0;
        if (e.working) e.fuelE -= kw * dt / 1000;
        return 1;
    }
    private tickEnt(e: Ent, dt: number) {
        const def = e.def;
        switch (e.kind) {
            case 'splitter': {
                for (let k = 0; k < 2 && e.buf.length; k++) {
                    const side = (e.toggle + k) % 2;
                    const ox = e.dir % 2 === 0 ? 0 : side, oy = e.dir % 2 === 0 ? side : 0;
                    const fx = e.dir === 0 ? e.x + 1 : e.dir === 2 ? e.x - 1 : e.x + ox, fy = e.dir === 1 ? e.y + 1 : e.dir === 3 ? e.y - 1 : e.y + oy;
                    if (this.offer(this.at(fx, fy), e.buf[0], e.dir)) { e.buf.shift(); e.toggle = 1 - side; break; }
                }
                break;
            }
            case 'inserter': {
                const sx = e.x - DX[e.dir], sy = e.y - DY[e.dir], tx = e.x + DX[e.dir], ty = e.y + DY[e.dir];
                const src = this.at(sx, sy), dst = this.at(tx, ty);
                const sp = def.speed * e.sat * dt * 2;
                e.want = !!(e.held || (src && dst));
                if (e.held) {
                    if (e.arm < 1) e.arm = Math.min(1, e.arm + sp);
                    else if (this.offer(dst, e.held, e.dir, true)) { e.held = null; e.status = ''; } else e.status = 'Цель заполнена';
                } else if (e.arm > 0) e.arm = Math.max(0, e.arm - sp);
                else if (src && dst && e.sat > 0.05) {
                    const it = this.take(src, i => this.accepts(dst, i, e.dir, true));
                    if (it) e.held = it; e.status = it ? '' : 'Нечего брать';
                } else e.status = e.sat <= 0.05 ? 'Нет энергии' : 'Нет источника или цели';
                break;
            }
            case 'miner': {
                this.push(e);
                const has = e.ores.length > 0, room = e.output!.total() < 1;
                e.working = has && room;
                const sat = def.burner ? this.burner(e, 150, dt) : e.sat;
                e.want = has; e.working = e.working && sat > 0;
                if (!has) { e.status = 'Руда закончилась'; break; }
                if (!room) { e.status = 'Выход заблокирован'; break; }
                if (sat <= 0) { e.status = def.burner ? 'Нет топлива' : 'Нет энергии'; break; }
                e.status = 'Добыча';
                e.progress += dt * def.speed * sat;
                if (e.progress >= 1) {
                    e.progress -= 1;
                    for (let tries = 0; tries < e.ores.length; tries++) {
                        e.oreI = (e.oreI + 1) % e.ores.length; const [ox, oy] = unkey(e.ores[e.oreI]); const t = this.tile(ox, oy);
                        if (t.ore && t.amount > 0) { const it = ORES[t.ore]; e.output!.add(it); this.record(it, 1); this.setAmount(ox, oy, t.amount - 1); break; }
                    }
                    e.ores = e.ores.filter(k => { const [ox, oy] = unkey(k); return this.tile(ox, oy).amount > 0; });
                }
                break;
            }
            case 'pumpjack': case 'offshore': {
                this.push(e);
                let rate = 0;
                if (e.kind === 'pumpjack') { for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) { const t = this.tile(e.x + i, e.y + j); if (t.ore === 6) rate += t.amount / 100 * 0.12; } }
                else { const [bx, by] = this.backTile(e.x, e.y, e.w, e.h, e.dir); rate = this.isWater(bx, by) ? 0.8 : 0; }
                e.want = rate > 0; e.working = e.want && e.output!.total() < 10 && e.sat > 0;
                e.status = !rate ? 'Нет ресурса' : e.sat <= 0 ? 'Нет энергии' : e.output!.total() >= 10 ? 'Выход заполнен' : 'Работает';
                if (e.working) { e.progress += dt * rate * e.sat; if (e.progress >= 1) { e.progress -= 1; const it = e.kind === 'pumpjack' ? 'crude-oil' : 'water'; e.output!.add(it); this.record(it, 1); } }
                break;
            }
            case 'furnace': case 'assembler': {
                let r: Recipe | null = null;
                if (e.kind === 'furnace') { const it = e.input!.first(); r = it ? SMELT_BY_INPUT[it] : null; if (r && !this.unlocked(r.id)) r = null; }
                else r = e.recipe ? RECIPE[e.recipe] : null;
                const hasIn = !!r && r.in.every(([i, n]) => e.input!.count(i) >= n);
                const room = !!r && r.out.every(([i, n]) => e.output!.space(i) >= n && e.output!.count(i) < ITEM[i].stack);
                e.working = hasIn && room;
                const sat = def.burner ? this.burner(e, 90, dt) : e.sat;
                e.want = e.working; e.working = e.working && sat > 0;
                e.status = !r ? (e.kind === 'furnace' ? 'Ждёт руду' : 'Выберите рецепт') : !hasIn ? 'Не хватает ингредиентов' : !room ? 'Выход заполнен' : sat <= 0 ? (def.burner ? 'Нет топлива' : 'Нет энергии') : 'Производство';
                if (!e.working || !r) break;
                e.progress += dt * def.speed * sat / r.time;
                if (e.progress >= 1) {
                    e.progress = 0;
                    for (const [i, n] of r.in) { e.input!.remove(i, n); this.record(i, n, true); }
                    for (const [i, n] of r.out) { e.output!.add(i, n); this.record(i, n); }
                }
                break;
            }
            case 'lab': {
                const id = this.research.current; const t = id ? TECH[id] : null;
                const has = !!t && Object.keys(t.cost).every(p => e.input!.count(p) > 0);
                e.want = has; e.working = has && e.sat > 0;
                e.status = !t ? 'Исследование не выбрано' : !has ? 'Нет нужных научных пакетов' : e.sat <= 0 ? 'Нет энергии' : 'Исследует';
                if (!e.working || !t) break;
                e.progress += dt * e.sat / t.time;
                if (e.progress >= 1) {
                    e.progress = 0;
                    for (const p of Object.keys(t.cost)) { e.input!.remove(p); this.record(p, 1, true); }
                    this.research.units++;
                    if (this.research.units >= this.techUnits(t.id)) this.finishTech(t.id);
                }
                break;
            }
            case 'turret': {
                const laser = def.id === 'laser-turret', range = laser ? 24 : 18;
                e.cd -= dt;
                if (!e.target || e.target.hp <= 0 || Math.hypot(e.target.x - e.cx, e.target.y - e.cy) > range) e.target = this.nearestEnemy(e.cx, e.cy, range);
                e.want = laser && !!e.target;
                if (!e.target) { e.status = 'Ожидание'; break; }
                const want = Math.atan2(e.target.y - e.cy, e.target.x - e.cx); let d = want - e.aim; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
                e.aim += Math.sign(d) * Math.min(Math.abs(d), dt * 6);
                if (Math.abs(d) > 0.3 || e.cd > 0) break;
                if (laser) { if (e.sat < 0.3) { e.status = 'Нет энергии'; break; } this.hitEnemy(e.target, 25 * (1 + this.bonus.damage)); e.cd = 0.5; this.hooks.fx('laser', e.cx, e.cy, e.target.x, e.target.y); this.hooks.sfx('laser', e.cx, e.cy); }
                else {
                    if (e.rounds <= 0) { const a = e.ammo!.first(); if (!a) { e.status = 'Нет патронов'; break; } e.ammo!.remove(a); this.record(a, 1, true); e.rounds = 10; e.recipe = a; }
                    e.rounds--; e.cd = 0.12; this.hitEnemy(e.target, (e.recipe === 'ammo-ap' ? 10 : 6) * (1 + this.bonus.damage));
                    this.hooks.fx('shot', e.cx, e.cy, e.target.x, e.target.y); this.hooks.sfx('shot', e.cx, e.cy);
                }
                e.status = 'Огонь!';
                break;
            }
            case 'repair': {
                e.cd -= dt;
                if (e.cd <= 0) { e.cd = 1; e.target = null; let best: Ent | null = null; for (const o of this.near(e.cx, e.cy, 12)) if (o.hp < o.def.hp && (!best || o.hp / o.def.hp < best.hp / best.def.hp)) best = o; (e as any).heal = best; }
                const h: Ent | null = (e as any).heal; e.want = !!h && this.ents.has(h);
                e.status = e.want ? 'Ремонт' : 'Всё цело';
                if (e.want && e.sat > 0) { h!.hp = Math.min(h!.def.hp, h!.hp + 40 * dt * e.sat); if (Math.random() < dt * 4) this.hooks.fx('repair', e.cx, e.cy, h!.cx, h!.cy); }
                break;
            }
            case 'radar': {
                e.want = true; e.status = e.sat > 0 ? 'Сканирует' : 'Нет энергии';
                e.progress += dt * e.sat / 3;
                if (e.progress >= 1) {
                    e.progress = 0; const cx = Math.floor(e.cx / CHUNK), cy = Math.floor(e.cy / CHUNK);
                    for (let n = 0; n < 200; n++) { const [ox, oy] = spiral(e.radarI++ % 121); if (this.reveal(cx + ox, cy + oy)) break; }
                }
                break;
            }
            case 'lamp': e.want = true; break;
        }
    }

    // ------------------------------------------------------------------ power
    buildNets() {
        this.netsDirty = false; this.nets = [];
        const poles = [...this.ents].filter(e => e.kind === 'pole');
        const id = new Map<Ent, number>();
        for (const p of poles) {
            if (id.has(p)) continue;
            const net: Net = { id: this.nets.length, poles: [], cons: [], gens: [], accs: [], demand: 0, supply: 0, cap: 0, sat: 0, charge: 0, chargeMax: 0 };
            const q = [p]; id.set(p, net.id);
            while (q.length) { const a = q.pop()!; net.poles.push(a); for (const b of poles) if (!id.has(b) && Math.hypot(a.x - b.x, a.y - b.y) <= 7.5) { id.set(b, net.id); q.push(b); } }
            this.nets.push(net);
        }
        const area = new Map<number, number>();
        for (const n of this.nets) for (const p of n.poles) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) area.set(tkey(p.x + i, p.y + j), n.id);
        for (const e of this.ents) {
            e.net = -1; if (e.kind === 'pole') { e.net = id.get(e)!; continue; }
            const isGen = ['generator', 'solar', 'wind', 'reactor'].includes(e.kind), isAcc = e.kind === 'accumulator';
            if (!isGen && !isAcc && !(e.def.power > 0)) continue;
            outer: for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) { const n = area.get(tkey(e.x + i, e.y + j)); if (n !== undefined) { e.net = n; break outer; } }
            if (e.net < 0) { e.sat = 0; continue; }
            const net = this.nets[e.net]; (isGen ? net.gens : isAcc ? net.accs : net.cons).push(e);
        }
    }
    private genCap(g: Ent): number {
        if (g.kind === 'solar') return g.def.speed * this.daylight();
        if (g.kind === 'wind') return g.def.speed * this.wind();
        if (g.kind === 'reactor') { if (g.fuelE <= 0) { const f = g.fuel!.first(); if (f) { g.fuel!.remove(f); g.fuelE = ITEM[f].fuel!; this.record(f, 1, true); } } return g.fuelE > 0 ? g.def.speed : 0; }
        if (g.fuelE <= 0) { const f = g.fuel!.first(); if (f) { g.fuel!.remove(f); g.fuelE = ITEM[f].fuel!; this.record(f, 1, true); } }
        if (g.input && g.water <= 0) { if (g.input.remove('water')) { g.water = 10; this.record('water', 1, true); } }
        return g.fuelE > 0 && (!g.input || g.water > 0) ? g.def.speed : 0;
    }
    private tickPower(dt: number) {
        for (const n of this.nets) {
            let demand = 0; for (const c of n.cons) demand += c.want ? c.def.power : c.def.power * 0.03;
            let cap = 0; const caps = n.gens.map(g => { const c = this.genCap(g); cap += c; return c; });
            let accCap = 0; for (const a of n.accs) accCap += Math.min(300, a.charge / dt);
            const genUsed = Math.min(cap, demand), accUsed = Math.min(accCap, demand - genUsed);
            n.sat = demand > 0 ? Math.min(1, (genUsed + accUsed) / demand) : 1;
            n.demand = demand; n.cap = cap + accCap; n.supply = genUsed + accUsed;
            // fuel burn proportional to load; solar is free
            const load = cap > 0 ? genUsed / cap : 0;
            n.gens.forEach((g, i) => { g.working = caps[i] > 0 && load > 0.01; if (g.kind !== 'solar' && g.kind !== 'wind' && caps[i] > 0) { g.fuelE -= caps[i] * load * dt / 1000; if (g.input) g.water -= load * dt; } g.status = caps[i] > 0 ? `Выдаёт ${Math.round(caps[i] * load)} кВт` : g.kind === 'solar' ? 'Ночь' : g.kind === 'wind' ? 'Штиль' : 'Нет топлива'; });
            // accumulators: discharge evenly, then charge with the surplus
            let surplus = cap - genUsed; n.charge = 0; n.chargeMax = 0;
            for (const a of n.accs) {
                if (accUsed > 0) a.charge = Math.max(0, a.charge - accUsed / n.accs.length * dt);
                const inp = Math.min(300, surplus, 5000 - a.charge > 0 ? 300 : 0); a.charge = Math.min(5000, a.charge + inp * dt); surplus -= inp;
                n.charge += a.charge; n.chargeMax += 5000; a.status = `Заряд ${Math.round(a.charge / 50)}%`;
            }
            for (const c of n.cons) c.sat = n.sat;
        }
    }

    // ------------------------------------------------------------------ space queries
    *near(x: number, y: number, r: number): Generator<Ent> {
        const c0x = Math.floor((x - r) / CHUNK) - 1, c1x = Math.floor((x + r) / CHUNK), c0y = Math.floor((y - r) / CHUNK) - 1, c1y = Math.floor((y + r) / CHUNK);
        for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) { const s = this.byChunk.get(ckey(cx, cy)); if (s) for (const e of s) if (Math.hypot(e.cx - x, e.cy - y) <= r) yield e; }
    }
    nearestEnemy(x: number, y: number, r: number): Enemy | null { let b: Enemy | null = null, bd = r; for (const m of this.enemies) { const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; b = m; } } return b; }
    hitEnemy(m: Enemy, d: number) { m.hp -= d; if (m.hp <= 0 && this.enemies.includes(m)) { this.enemies.splice(this.enemies.indexOf(m), 1); this.hooks.fx('splat', m.x, m.y); this.hooks.sfx('screech', m.x, m.y); } }
    hitNest(n: Nest, d: number) { n.hp -= d; if (n.hp <= 0 && n.alive) { n.alive = false; this.nests.delete(n.key); this.deadNests.add(n.key); this.hooks.fx('explosion', n.x, n.y); this.hooks.sfx('boom', n.x, n.y); this.hooks.notify('Гнездо уничтожено!', 'good'); } }

    // ------------------------------------------------------------------ enemies
    threat() { let t = 0; for (const e of this.ents) if (['miner', 'furnace', 'assembler', 'generator', 'pumpjack', 'lab', 'reactor'].includes(e.kind)) t++; return t; }
    spawnEnemy(type: Enemy['type'], x: number, y: number, nest = 0) {
        const s = ENEMY[type]; const m: Enemy = { id: this.enemySeq++, type, x, y, hp: s.hp, max: s.hp, speed: s.speed, dmg: s.dmg, range: s.range, rate: s.rate, cd: 0, target: null, tp: false, ang: 0, anim: 0, retarget: 0, nest };
        this.enemies.push(m); return m;
    }
    /** Attack waves grow with the factory (threat) and come more often at night. */
    private wave() {
        const T = this.threat(); if (T < 3) { this.attackT = 120; return; }
        let bx = 0, by = 0, n = 0; for (const e of this.ents) { bx += e.cx; by += e.cy; n++; } bx /= n; by /= n;
        let src: { x: number; y: number } | null = null, bd = 220;
        for (const ne of this.nests.values()) { const d = Math.hypot(ne.x - bx, ne.y - by); if (ne.alive && d < bd) { bd = d; src = ne; } }
        if (!src) { // they burrow up from the ground on the edge of the base
            for (let k = 0; k < 20; k++) { const a = Math.random() * Math.PI * 2, x = Math.round(bx + Math.cos(a) * 50), y = Math.round(by + Math.sin(a) * 50); if (!this.blocked(x, y)) { src = { x, y }; break; } }
        }
        if (!src) return;
        this.waves++;
        const size = Math.min(40, 3 + Math.floor(T / 6) + this.waves);
        for (let i = 0; i < size; i++) {
            const r = Math.random(), type: Enemy['type'] = this.waves > 6 && r < 0.12 ? 'brute' : this.waves > 3 && r < 0.4 ? 'spitter' : 'crawler';
            this.spawnEnemy(type, src.x + (Math.random() - 0.5) * 4, src.y + (Math.random() - 0.5) * 4);
        }
        const ang = Math.atan2(src.y - by, src.x - bx), dirs = ['востока', 'юго-востока', 'юга', 'юго-запада', 'запада', 'северо-запада', 'севера', 'северо-востока'];
        this.hooks.notify(`Атака с ${dirs[(Math.round(ang / (Math.PI / 4)) + 8) % 8]}! Врагов: ${size}`, 'bad'); this.hooks.sfx('alarm');
    }
    private tickEnemies(dt: number) {
        this.attackT -= dt * (this.isNight() ? 1.4 : 1);
        if (this.attackT <= 0) { this.wave(); this.attackT = Math.max(100, 300 - this.threat() * 2); }
        const P = this.player;
        // nests defend themselves when the player comes close
        for (const n of this.nests.values()) {
            if (!n.alive) continue; const d = Math.hypot(n.x - P.x, n.y - P.y);
            if (d < 16) { n.cd -= dt; if (n.cd <= 0 && n.spawned < 8) { n.cd = 3; n.spawned++; this.spawnEnemy(Math.random() < 0.3 ? 'spitter' : 'crawler', n.x, n.y, n.key); } }
            else if (d > 40) n.spawned = Math.max(0, n.spawned - dt * 0.05);
        }
        for (let k = this.enemies.length - 1; k >= 0; k--) {
            const m = this.enemies[k]; m.anim += dt * m.speed * 3; m.cd -= dt; m.retarget -= dt;
            if (Math.hypot(m.x - P.x, m.y - P.y) > 200) { this.enemies.splice(k, 1); continue; }
            if (m.retarget <= 0 || (m.target && !this.ents.has(m.target))) {
                m.retarget = 1.5; m.target = null; m.tp = false;
                let bd = 60; for (const e of this.near(m.x, m.y, 60)) { const d = Math.hypot(e.cx - m.x, e.cy - m.y); if (d < bd && e.kind !== 'belt') { bd = d; m.target = e; } }
                if (Math.hypot(P.x - m.x, P.y - m.y) < Math.min(bd, 14) && P.hp > 0) { m.target = null; m.tp = true; }
            }
            const tx = m.tp ? P.x : m.target ? m.target.cx : m.x, ty = m.tp ? P.y : m.target ? m.target.cy : m.y;
            const dx = tx - m.x, dy = ty - m.y, dist = Math.hypot(dx, dy) - (m.target ? Math.max(m.target.w, m.target.h) / 2 : 0);
            if (!m.tp && !m.target) { m.x += Math.cos(m.ang) * m.speed * dt * 0.3; m.y += Math.sin(m.ang) * m.speed * dt * 0.3; if (Math.random() < dt) m.ang = Math.random() * 6.28; continue; }
            m.ang = Math.atan2(dy, dx);
            if (dist <= m.range) {
                if (m.cd <= 0) {
                    m.cd = 1 / m.rate;
                    if (m.type === 'spitter') { this.hooks.fx('acid', m.x, m.y, tx, ty); this.hooks.sfx('spit', m.x, m.y); }
                    if (m.tp) this.hurtPlayer(m.dmg); else if (m.target) this.damage(m.target, m.dmg);
                }
                continue;
            }
            const nx = m.x + Math.cos(m.ang) * m.speed * dt, ny = m.y + Math.sin(m.ang) * m.speed * dt;
            const blocker = this.at(Math.floor(nx), Math.floor(ny));
            if (blocker && blocker.kind !== 'belt' && blocker.kind !== 'underground' && blocker !== m.target) { m.target = blocker; m.tp = false; m.retarget = 4; continue; }
            if (this.blocked(Math.floor(nx), Math.floor(ny))) { const a = m.ang + (m.id % 2 ? 1.3 : -1.3); m.x += Math.cos(a) * m.speed * dt; m.y += Math.sin(a) * m.speed * dt; continue; }
            m.x = nx; m.y = ny;
        }
    }
    hurtPlayer(d: number) { this.hooks.fx('hurt', this.player.x, this.player.y); (this as any).onHurt?.(d); }

    // ------------------------------------------------------------------ save / load
    serialize(extra: any) {
        const ents = [...this.ents].map(e => ({
            id: e.def.id, x: e.x, y: e.y, d: e.dir, hp: Math.round(e.hp), out: e.out || undefined,
            it: e.items.length ? e.items.map(b => [b.it, +b.p.toFixed(3)]) : undefined, buf: e.buf.length ? e.buf : undefined,
            held: e.held || undefined, r: e.recipe || undefined, pr: e.progress || undefined, fe: e.fuelE || undefined, wa: e.water || undefined, ch: e.charge || undefined, rd: e.rounds || undefined,
            fu: e.fuel?.list(), in: e.input?.list(), ou: e.output?.list(), am: e.ammo?.list(), st: e.store?.list()
        }));
        return {
            v: 1, seed: this.seed, time: this.time, playTime: this.playTime, attackT: this.attackT, waves: this.waves,
            research: { current: this.research.current, units: this.research.units, done: [...this.research.done] },
            explored: [...this.explored], mods: [...this.mods.entries()], decor: [...this.removedDecor], dead: [...this.deadNests],
            ents, ...extra
        };
    }
    restore(s: any) {
        this.time = s.time || 0; this.playTime = s.playTime || 0; this.attackT = s.attackT ?? 540; this.waves = s.waves || 0;
        this.mods = new Map(s.mods || []); this.removedDecor = new Set(s.decor || []); this.deadNests = new Set(s.dead || []);
        this.research.current = s.research?.current || null; this.research.units = s.research?.units || 0;
        for (const id of s.research?.done || []) { this.research.done.add(id); const t = TECH[id]; if (t?.effect) for (const k of Object.keys(t.effect) as (keyof World['bonus'])[]) this.bonus[k] += t.effect[k] || 0; }
        for (const k of s.explored || []) { this.explored.add(k); const [cx, cy] = unkey(k); this.chunk(cx, cy); }
        for (const d of s.ents || []) {
            if (!BUILDING[d.id]) continue;
            const e = this.place(d.id, d.x, d.y, d.d, true);
            e.hp = d.hp ?? e.hp; e.out = !!d.out; e.recipe = d.r || null; e.progress = d.pr || 0; e.fuelE = d.fe || 0; e.water = d.wa || 0; e.charge = d.ch || 0; e.rounds = d.rd || 0; e.held = d.held || null;
            if (d.it) { e.items = d.it.map(([it, p]: [string, number]) => ({ it, p })); this.activeBelts.add(e); }
            if (d.buf) e.buf = d.buf;
            e.fuel?.load(d.fu); e.input?.load(d.in); e.output?.load(d.ou); e.ammo?.load(d.am); e.store?.load(d.st);
        }
        for (const e of this.ents) if (e.kind === 'underground' && e.out && !e.partner) {
            for (let k = 1; k <= 6; k++) { const o = this.at(e.x - DX[e.dir] * k, e.y - DY[e.dir] * k); if (o && o.kind === 'underground' && o.dir === e.dir && !o.out && !o.partner) { o.partner = e; e.partner = o; break; } }
        }
        this.netsDirty = true;
    }
}
/** Spiral offsets (radius 5 = 121 cells) for radar scanning, nearest first. */
const SPIRAL: [number, number][] = []; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) SPIRAL.push([x, y]); SPIRAL.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
function spiral(i: number) { return SPIRAL[i % SPIRAL.length]; }
export { RECIPES };
