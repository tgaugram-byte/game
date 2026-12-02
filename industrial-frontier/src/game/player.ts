import { World, Ent, DX, DY, tkey } from '../sim/world';
import { Inv } from '../sim/inv';
import { RECIPE, ITEM, ORES } from '../data/defs';

const WALKABLE = new Set(['belt', 'underground', 'splitter', 'inserter', 'pole', 'lamp']);
export interface CraftJob { r: string; t: number; total: number; auto?: boolean }

/**
 * The engineer: WASD movement with collision, belts carry you along, manual mining and
 * deconstruction, hand crafting with a queue (missing intermediates are crafted automatically),
 * health with armour and regeneration, auto-aim pistol and combat drones.
 */
export class Player {
    inv = new Inv(80);
    queue: CraftJob[] = [];
    shield = 60; shieldMax = 60;
    facing = 0; moving = false; anim = 0; hurtT = 99; shootCd = 0; rounds = 0;
    mining: { x: number; y: number; t: number; total: number; label: string } | null = null;
    drones: { x: number; y: number; life: number; cd: number; a: number }[] = [];
    shots: { x: number; y: number; tx: number; ty: number }[] = [];
    constructor(public w: World) { }
    get x() { return this.w.player.x; } set x(v) { this.w.player.x = v; }
    get y() { return this.w.player.y; } set y(v) { this.w.player.y = v; }
    get hp() { return this.w.player.hp; } set hp(v) { this.w.player.hp = v; }
    get armor() { return this.inv.count('armor') > 0; }

    private solid(px: number, py: number) {
        const x = Math.floor(px), y = Math.floor(py);
        if (this.w.blocked(x, y)) return true;
        const t = this.w.tile(x, y); if (t.decor) return true;
        const e = this.w.at(x, y); if (e && !WALKABLE.has(e.kind)) return true;
        return false;
    }
    private free(x: number, y: number) { const r = 0.28; return !this.solid(x - r, y - r) && !this.solid(x + r, y - r) && !this.solid(x - r, y + r) && !this.solid(x + r, y + r); }

    move(dt: number, mx: number, my: number) {
        const len = Math.hypot(mx, my); this.moving = len > 0;
        let vx = 0, vy = 0;
        if (len > 0) { const sp = 6.5 * (1 + this.w.bonus.speed); vx = mx / len * sp; vy = my / len * sp; this.facing = Math.atan2(my, mx); this.anim += dt * 8; }
        // standing on a belt carries you along it
        const b = this.w.at(Math.floor(this.x), Math.floor(this.y));
        if (b && (b.kind === 'belt' || b.kind === 'splitter' || b.kind === 'underground')) { vx += DX[b.dir] * b.def.speed; vy += DY[b.dir] * b.def.speed; }
        const nx = this.x + vx * dt, ny = this.y + vy * dt;
        if (this.free(nx, this.y)) this.x = nx;
        if (this.free(this.x, ny)) this.y = ny;
        if (!this.free(this.x, this.y)) { // pushed out if something was built on top of us
            for (let r = 1; r < 6; r++) for (let a = 0; a < 8; a++) { const tx = this.x + Math.cos(a * 0.785) * r, ty = this.y + Math.sin(a * 0.785) * r; if (this.free(tx, ty)) { this.x = tx; this.y = ty; return; } }
        }
    }

    // ------------------------------------------------------------------ crafting
    /** Can we hand-craft n of recipe id, crafting missing intermediates (two levels)? */
    private plan(id: string, n: number, have: Map<string, number>, jobs: CraftJob[], depth: number): boolean {
        const r = RECIPE[id]; if (!r || !r.hand || !this.w.unlocked(id)) return false;
        const outN = r.out[0][1], times = Math.ceil(n / outN);
        for (const [i, k] of r.in) {
            const need = k * times, got = have.get(i) || 0;
            if (got >= need) { have.set(i, got - need); continue; }
            have.set(i, 0);
            if (depth <= 0 || !this.plan(i, need - got, have, jobs, depth - 1)) return false;
            have.set(i, (have.get(i) || 0) - (need - got));
        }
        for (let k = 0; k < times; k++) jobs.push({ r: id, t: r.time, total: r.time, auto: depth < 2 });
        for (const [o, k] of r.out) have.set(o, (have.get(o) || 0) + k * times);
        return true;
    }
    craft(id: string, n = 1): boolean {
        const have = new Map(this.inv.m), jobs: CraftJob[] = [];
        if (!this.plan(id, n * RECIPE[id].out[0][1], have, jobs, 2)) return false;
        // ingredients are taken immediately (they live inside the queue)
        const used = new Map<string, number>();
        for (const j of jobs) for (const [i, k] of RECIPE[j.r].in) used.set(i, (used.get(i) || 0) + k);
        for (const j of jobs) for (const [o, k] of RECIPE[j.r].out) if (jobs.some(x => RECIPE[x.r].in.some(p => p[0] === o))) used.set(o, (used.get(o) || 0) - k);
        for (const [i, k] of used) if (k > 0) this.inv.remove(i, k);
        (this as any).reserved = ((this as any).reserved || 0);
        for (const j of jobs) this.queue.push(j);
        return true;
    }
    /** Intermediate outputs consumed by later jobs in the same batch are not added to the inventory. */
    private consumedLater(job: CraftJob, idx: number) { return job.auto; }
    cancel(index: number) {
        const j = this.queue[index]; if (!j) return;
        this.queue.splice(index, 1);
        if (!j.auto) for (const [i, k] of RECIPE[j.r].in) this.inv.add(i, k);
    }

    update(dt: number, onCrafted: (id: string) => void) {
        // crafting
        if (this.queue.length) {
            const j = this.queue[0]; j.t -= dt * (1 + this.w.bonus.craft);
            if (j.t <= 0) { this.queue.shift(); if (!this.consumedLater(j, 0)) { for (const [o, k] of RECIPE[j.r].out) { this.inv.add(o, k); this.w.record(o, k); } onCrafted(j.r); } else for (const [o, k] of RECIPE[j.r].out) this.w.record(o, k); }
        }
        // health
        this.hurtT += dt; if (this.hurtT > 8 && this.hp < this.w.player.max) this.hp = Math.min(this.w.player.max, this.hp + 12 * dt);
        if (this.hurtT > 4) this.shield = Math.min(this.shieldMax, this.shield + 15 * dt);   // personal energy shield recharges
        // auto-aim pistol: nearest enemy (or nest) within 14 tiles
        this.shootCd -= dt; this.shots.length = 0;
        if (this.shootCd <= 0) {
            const m = this.w.nearestEnemy(this.x, this.y, 14);
            let tx = 0, ty = 0, hit: (() => void) | null = null;
            if (m) { tx = m.x; ty = m.y; hit = () => this.w.hitEnemy(m, (this.ammoType() === 'ammo-ap' ? 9 : 5) * (1 + this.w.bonus.damage)); }
            else for (const n of this.w.nests.values()) if (n.alive && Math.hypot(n.x - this.x, n.y - this.y) < 14) { tx = n.x; ty = n.y; hit = () => this.w.hitNest(n, 5 * (1 + this.w.bonus.damage)); break; }
            if (hit) {
                if (this.rounds <= 0) { const a = this.ammoType(); if (a && this.inv.remove(a)) { this.rounds = 10; this.w.record(a, 1, true); } }
                if (this.rounds > 0) { this.rounds--; hit(); this.shootCd = 0.15; this.shots.push({ x: this.x, y: this.y, tx, ty }); }
            }
        }
        // drones orbit and shoot
        for (let k = this.drones.length - 1; k >= 0; k--) {
            const d = this.drones[k]; d.life -= dt; d.a += dt * 1.5; d.cd -= dt;
            const tx = this.x + Math.cos(d.a + k * 2) * 2.2, ty = this.y + Math.sin(d.a + k * 2) * 2.2; d.x += (tx - d.x) * Math.min(1, dt * 4); d.y += (ty - d.y) * Math.min(1, dt * 4);
            if (d.cd <= 0) { const m = this.w.nearestEnemy(d.x, d.y, 14); if (m) { this.w.hitEnemy(m, 6 * (1 + this.w.bonus.damage)); d.cd = 0.25; this.shots.push({ x: d.x, y: d.y, tx: m.x, ty: m.y }); } }
            if (d.life <= 0) this.drones.splice(k, 1);
        }
    }
    ammoType(): string | null { return this.inv.count('ammo-ap') ? 'ammo-ap' : this.inv.count('ammo') ? 'ammo' : null; }
    deployDrone(): boolean { if (!this.inv.remove('drone')) return false; this.drones.push({ x: this.x, y: this.y, life: 180, cd: 0, a: Math.random() * 6 }); return true; }
    hurt(d: number): boolean {
        if (this.armor) d *= 0.6; this.hurtT = 0;
        const absorbed = Math.min(this.shield, d); this.shield -= absorbed; d -= absorbed; this.hp -= d;
        if (this.hp <= 0) { this.hp = this.w.player.max; this.shield = this.shieldMax; this.x = 0.5; this.y = 0.5; this.drones.length = 0; return true; }
        return false;
    }

    // ------------------------------------------------------------------ manual mining / deconstruction
    /** One frame of holding right mouse on a tile. Returns what happened or null. */
    mineTick(dt: number, tx: number, ty: number): { done?: string; progress: number; label: string } | null {
        if (Math.hypot(tx + 0.5 - this.x, ty + 0.5 - this.y) > 10) { this.mining = null; return null; }
        const e = this.w.at(tx, ty), t = this.w.tile(tx, ty), nest = this.w.nests.get(tkey(tx, ty));
        let total = 0, label = '';
        if (e) { total = 0.45; label = 'Демонтаж: ' + ITEM[e.def.id].name; }
        else if (t.decor === 1 || t.decor === 3 || t.decor === 4 || t.decor === 5) { total = 0.9; label = 'Рубка дерева'; }
        else if (t.decor === 2) { total = 1.6; label = 'Разбиваем скалу'; }
        else if (t.ore && t.ore !== 6 && t.amount > 0) { total = 1 / (0.75 * (1 + this.w.bonus.mining)); label = 'Добыча: ' + ITEM[ORES[t.ore]].name; }
        else if (nest) return null;
        else { this.mining = null; return null; }
        if (!this.mining || this.mining.x !== tx || this.mining.y !== ty) this.mining = { x: tx, y: ty, t: 0, total, label };
        this.mining.t += dt;
        if (this.mining.t < total) return { progress: this.mining.t / total, label };
        this.mining = null;
        if (e) {
            for (const [id, n] of this.w.remove(e)) { const k = this.inv.add(id, n); if (k < n) this.w.hooks.notify('Инвентарь полон', 'warn'); }
            return { done: 'remove', progress: 1, label };
        }
        if (t.decor) {
            const rock = t.decor === 2; this.w.removeDecor(tx, ty);
            if (rock) { this.inv.add('stone', 18); this.w.record('stone', 18); if (Math.random() < 0.5) this.inv.add('coal', 4); } else { this.inv.add('wood', 4); this.w.record('wood', 4); }
            return { done: rock ? 'rock' : 'tree', progress: 1, label };
        }
        const it = ORES[t.ore]; if (this.inv.add(it) === 1) { this.w.setAmount(tx, ty, t.amount - 1); this.w.record(it, 1); } else this.w.hooks.notify('Инвентарь полон', 'warn');
        return { done: 'ore', progress: 1, label };
    }
    /** Grab everything from belts within 1.5 tiles (F). */
    pickupBelts(): number {
        let n = 0;
        for (const e of this.w.near(this.x, this.y, 2)) if (e.kind === 'belt' || e.kind === 'underground') {
            for (let k = e.items.length - 1; k >= 0; k--) if (this.inv.add(e.items[k].it) === 1) { e.items.splice(k, 1); n++; }
        }
        return n;
    }
    /** Put items from inventory into a building (fuel, ammo, ingredients, chest). */
    insertInto(e: Ent, id: string, n: number): number { let k = 0; while (k < n && this.inv.count(id) > 0 && this.w.machineInsert(e, id)) { this.inv.remove(id); k++; } return k; }
}
