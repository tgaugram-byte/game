import { T, TILES, ITEMS, MOBS, RECIPES, Station, Recipe } from './data';
import { WorldData, generate, TILESOLID, rng } from './gen';
import { atlas, walls as wallArt, TS, icon, buildArt } from './art';
import { Sfx } from './audio';

export interface Slot { id: string; n: number }
interface Mob { kind: string; x: number; y: number; vx: number; vy: number; hp: number; max: number; t: number; dir: number; ground: boolean; hitT: number; phase: number; cd: number; swingId: number }
interface Drop { id: string; n: number; x: number; y: number; vx: number; vy: number; t: number }
interface Proj { x: number; y: number; vx: number; vy: number; dmg: number; from: 'p' | 'm'; t: number; kind: string; grav: number }
interface Part { x: number; y: number; vx: number; vy: number; t: number; c: string; s: number }
const PL_W = 1.25, PL_H = 2.75, REACH = 6;
/** The running game: world, player, creatures, items, physics, lighting and rendering. */
export class Game {
    w!: WorldData; cv: HTMLCanvasElement; g: CanvasRenderingContext2D; zoom = 2; camX = 0; camY = 0; time = 0.3; sfx = new Sfx(); explored!: Uint8Array; map = document.createElement('canvas');
    P = { x: 0, y: 0, vx: 0, vy: 0, hp: 100, maxHp: 100, ground: false, face: 1, inv: [] as (Slot | null)[], sel: 0, swing: 0, swingDur: 0.35, swingId: 0, inv_t: 0, regenT: 0, dead: 0, walk: 0, potionCd: 0, fallV: 0, inWater: false, mineX: -1, mineY: -1, mineP: 0, useCd: 0 };
    mobs: Mob[] = []; drops: Drop[] = []; projs: Proj[] = []; parts: Part[] = []; spawnT = 0; bossDown = false; boss: Mob | null = null; light = document.createElement('canvas'); lightT = 0; bg: HTMLCanvasElement[] = [];
    input = { left: false, right: false, jump: false, down: false, mouseX: 0, mouseY: 0, lmb: false, rmb: false }; onMsg: (s: string, kind?: string) => void = () => {}; onChange: () => void = () => {}; iconImg = new Map<string, HTMLImageElement>(); paused = false; saveT = 0; onSave: () => void = () => {};
    constructor(cv: HTMLCanvasElement) { this.cv = cv; this.g = cv.getContext('2d')!; buildArt(); this.buildBg(); }
    newWorld(w: number, h: number, seed: number) {
        this.w = generate(w, h, seed); this.explored = new Uint8Array(w * h); this.initMap();
        this.P.inv = Array(50).fill(null); [['sword_wood', 1], ['pick_wood', 1], ['axe_wood', 1], ['torch', 15], ['wood', 20], ['potion', 2]].forEach(([id, n], i) => this.P.inv[i] = { id: id as string, n: n as number });
        this.respawn(); this.P.hp = this.P.maxHp = 100; this.time = 0.3; this.bossDown = false; this.mobs = []; this.drops = [];
    }
    load(d: any) { this.w = d.w; this.explored = d.explored; this.initMap(true); Object.assign(this.P, d.p); this.time = d.time; this.bossDown = d.bossDown; this.mobs = []; this.drops = []; }
    snapshot() { const p = this.P; return { w: this.w, explored: this.explored, p: { x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, inv: p.inv, sel: p.sel }, time: this.time, bossDown: this.bossDown }; }
    respawn() { this.P.x = this.w.spawnX - PL_W / 2; this.P.y = this.w.spawnY - PL_H + 1; this.P.vx = this.P.vy = 0; this.P.hp = this.P.maxHp; this.P.dead = 0; }
    // ---------------------------------------------------------------- world access
    t(x: number, y: number) { x = Math.floor(x); y = Math.floor(y); return x < 0 || y < 0 || x >= this.w.w || y >= this.w.h ? T.STONE : this.w.tiles[y * this.w.w + x]; }
    setT(x: number, y: number, v: number) { if (x < 0 || y < 0 || x >= this.w.w || y >= this.w.h) return; this.w.tiles[y * this.w.w + x] = v; this.lightT = 0; if (v === T.AIR || TILESOLID(v)) { let s = 0; while (s < this.w.h - 1 && !TILESOLID(this.t(x, s))) s++; this.w.surface[x] = s; } this.paintMap(x, y); }
    solid(x: number, y: number) { return TILESOLID(this.t(x, y)); }
    // ---------------------------------------------------------------- inventory
    add(id: string, n: number) { const st = ITEMS[id].stack; for (const s of this.P.inv) if (s && s.id === id && s.n < st) { const k = Math.min(n, st - s.n); s.n += k; n -= k; if (!n) break; }
        for (let i = 0; i < this.P.inv.length && n > 0; i++) if (!this.P.inv[i]) { const k = Math.min(n, st); this.P.inv[i] = { id, n: k }; n -= k; } this.onChange(); return n; }
    count(id: string) { return this.P.inv.reduce((a, s) => a + (s && s.id === id ? s.n : 0), 0); }
    take(id: string, n: number) { for (let i = this.P.inv.length - 1; i >= 0 && n > 0; i--) { const s = this.P.inv[i]; if (s && s.id === id) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) this.P.inv[i] = null; } } this.onChange(); }
    stations(): Set<Station> { const s = new Set<Station>(['hand']), cx = Math.floor(this.P.x + PL_W / 2), cy = Math.floor(this.P.y + PL_H / 2);
        for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 5; x <= cx + 5; x++) { const t = this.t(x, y); if (t === T.BENCH) s.add('bench'); if (t === T.FURNACE) s.add('furnace'); if (t === T.ANVIL) s.add('anvil'); } return s; }
    canCraft(r: Recipe, st = this.stations()) { return st.has(r.at) && r.need.every(([id, n]) => this.count(id) >= n); }
    craft(r: Recipe) { if (!this.canCraft(r)) return false; r.need.forEach(([id, n]) => this.take(id, n)); const left = this.add(r.out, r.n); if (left) this.spawnDrop(r.out, left, this.P.x, this.P.y); this.sfx.play('craft'); return true; }
    held(): Slot | null { return this.P.inv[this.P.sel]; }
    spawnDrop(id: string, n: number, x: number, y: number) { this.drops.push({ id, n, x, y, vx: (Math.random() - 0.5) * 4, vy: -6, t: 0 }); }
    // ---------------------------------------------------------------- update
    update(dt: number) {
        if (this.paused) return; const P = this.P; this.time = (this.time + dt / 720) % 1; this.sfx.night = this.daylight() < 0.35;
        if (P.dead > 0) { P.dead -= dt; if (P.dead <= 0) this.respawn(); this.updateWorldThings(dt); return; }
        this.updatePlayer(dt); this.updateWorldThings(dt);
        this.saveT += dt; if (this.saveT > 60) { this.saveT = 0; this.onSave(); }
    }
    daylight() { const t = this.time; return Math.max(0.08, Math.min(1, Math.sin(t * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5 + 0.35 - 0.35) * 1.15); }
    private updatePlayer(dt: number) {
        const P = this.P, I = this.input; const cxT = Math.floor(P.x + PL_W / 2), feet = Math.floor(P.y + PL_H - 0.1);
        const inW = [this.t(cxT, feet), this.t(cxT, Math.floor(P.y + 1))]; P.inWater = inW.includes(T.WATER); const inLava = inW.includes(T.LAVA);
        const acc = P.ground ? 60 : 35, max = 8.5 * (P.inWater ? 0.6 : 1);
        if (I.left) { P.vx = Math.max(-max, P.vx - acc * dt); P.face = -1; } else if (I.right) { P.vx = Math.min(max, P.vx + acc * dt); P.face = 1; } else P.vx *= P.ground ? Math.pow(0.0005, dt) : Math.pow(0.3, dt);
        if (I.jump && (P.ground || P.inWater) && P.vy >= -2) { P.vy = P.inWater ? -11 : -21; P.ground = false; if (!P.inWater) this.sfx.play('jump'); }
        P.vy += (P.inWater ? 18 : 55) * dt; P.vy = Math.min(P.vy, P.inWater ? 6 : 38);
        if (!I.jump && P.vy < -6 && !P.inWater) P.vy += 60 * dt; // variable jump height
        const prevVy = P.vy; this.moveBox(P, PL_W, PL_H, P.vx * dt, P.vy * dt, true, I.down);
        if (P.ground && prevVy > 28 && !P.inWater) this.hurt(Math.round((prevVy - 28) * 4), 0);
        if (inLava) { this.hurt(Math.round(40 * dt + 0.5), 0); P.vy = Math.min(P.vy, 2); }
        if (P.vx !== 0 && P.ground) P.walk += Math.abs(P.vx) * dt; P.inv_t = Math.max(0, P.inv_t - dt); P.potionCd = Math.max(0, P.potionCd - dt); P.useCd = Math.max(0, P.useCd - dt);
        P.regenT += dt; if (P.regenT > 5 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + dt * (2 + P.maxHp / 100));
        this.explore();
        // using items
        const wx = this.camX + I.mouseX / (TS * this.zoom), wy = this.camY + I.mouseY / (TS * this.zoom), tx = Math.floor(wx), ty = Math.floor(wy), h = this.held(), it = h ? ITEMS[h.id] : null;
        const dist = Math.hypot(tx + 0.5 - (P.x + PL_W / 2), ty + 0.5 - (P.y + PL_H / 2));
        if (P.swing > 0) { P.swing -= dt; }
        if (I.lmb && it) {
            if ((it.kind === 'sword' || it.kind === 'pick' || it.kind === 'axe') && P.swing <= 0) { P.swingDur = 0.34 / (it.speed || 1); P.swing = P.swingDur; P.swingId++; P.face = wx > P.x + PL_W / 2 ? 1 : -1; this.sfx.play('swing'); }
            if ((it.kind === 'pick' || it.kind === 'axe') && dist <= REACH) this.mine(tx, ty, it, dt);
            if (it.kind === 'block' && P.useCd <= 0 && dist <= REACH) this.place(tx, ty, h!);
            if (it.kind === 'wall' && P.useCd <= 0 && dist <= REACH && !this.w.walls[ty * this.w.w + tx] && tx >= 0 && ty >= 0) { this.w.walls[ty * this.w.w + tx] = it.wall!; this.take(h!.id, 1); P.useCd = 0.08; this.sfx.play('place'); }
            if (it.kind === 'bow' && P.useCd <= 0) { if (this.count('arrow') > 0) { this.take('arrow', 1); const a = Math.atan2(wy - (P.y + 1), wx - (P.x + PL_W / 2)); this.projs.push({ x: P.x + PL_W / 2, y: P.y + 1, vx: Math.cos(a) * 32, vy: Math.sin(a) * 32, dmg: (it.dmg || 0) + 4, from: 'p', t: 0, kind: 'arrow', grav: 18 }); P.useCd = 0.5 / (it.speed || 1); P.face = wx > P.x ? 1 : -1; this.sfx.play('bow'); } else { this.onMsg('Нет стрел'); P.useCd = 1; } }
            if (it.kind === 'potion' && P.potionCd <= 0 && P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + (it.heal || 0)); P.potionCd = 30; this.take(h!.id, 1); this.sfx.play('heal'); }
            if (it.kind === 'heart' && P.useCd <= 0) { if (P.maxHp < 400) { P.maxHp += 20; P.hp += 20; this.take(h!.id, 1); this.sfx.play('heal'); this.onMsg('Максимальное здоровье: ' + P.maxHp, 'good'); } else this.onMsg('Здоровье уже максимальное'); P.useCd = 0.6; }
            if (it.kind === 'summon' && P.useCd <= 0) { P.useCd = 2; if (this.boss) this.onMsg('Колосс уже здесь!'); else if (this.daylight() > 0.4) this.onMsg('Идол молчит… Используй его ночью.'); else { this.take(h!.id, 1); this.spawnBoss(); } }
        } else { P.mineP = 0; P.mineX = -1; }
        if (I.rmb && it && (it.kind === 'pick' || it.kind === 'axe') && dist <= REACH && P.useCd <= 0 && tx >= 0 && ty >= 0 && this.w.walls[ty * this.w.w + tx] && !this.solid(tx, ty)) { const wid = this.w.walls[ty * this.w.w + tx]; this.w.walls[ty * this.w.w + tx] = 0; this.spawnDrop(['', 'wall_dirt', 'wall_stone', 'wall_wood', 'wall_stone', 'wall_stone'][wid], 1, tx + 0.5, ty + 0.5); P.useCd = 0.2; this.sfx.play('dig'); this.lightT = 0; }
        // melee hits
        if (P.swing > 0 && it && (it.kind === 'sword' || it.kind === 'pick' || it.kind === 'axe')) { const hx = P.face > 0 ? P.x + PL_W - 0.2 : P.x - 2.3, reach = it.kind === 'sword' ? 2.5 : 1.8;
            for (const m of this.mobs) { const d = MOBS[m.kind]; if (m.swingId === P.swingId) continue; if (m.x < hx + reach && m.x + d.w > hx && m.y < P.y + PL_H + 0.5 && m.y + d.h > P.y - 1.2) { m.swingId = P.swingId; this.hitMob(m, it.dmg || 3, P.face); } } }
    }
    private mine(x: number, y: number, it: typeof ITEMS[string], dt: number) {
        const t = this.t(x, y), d = TILES[t]; if (t === T.AIR || t === T.WATER || t === T.LAVA || t === T.ALTAR) return;
        if (d.tool === 'axe' && it.kind !== 'axe') return; if (d.tool === 'pick' && it.kind !== 'pick') return;
        if (it.kind === 'pick' && (it.power || 0) < d.hard) { if (this.P.mineX !== x || this.P.mineY !== y) this.onMsg('Нужна кирка получше'); this.P.mineX = x; this.P.mineY = y; return; }
        if (this.P.mineX !== x || this.P.mineY !== y) { this.P.mineX = x; this.P.mineY = y; this.P.mineP = 0; }
        this.P.mineP += dt * (it.speed || 1) / Math.max(0.05, d.time);
        if (Math.random() < dt * 8) { this.sfx.play(d.hard >= 1 ? 'dig_stone' : 'dig'); this.burst(x + 0.5, y + 0.5, d.color, 2); }
        if (this.P.mineP >= 1) { this.P.mineP = 0; this.breakTile(x, y); }
    }
    breakTile(x: number, y: number, chain = true) {
        const t = this.t(x, y), d = TILES[t]; if (t === T.AIR) return; this.setT(x, y, T.AIR); this.burst(x + 0.5, y + 0.5, d.color, 8); this.sfx.play('break');
        if (d.drop) this.spawnDrop(d.drop, 1, x + 0.5, y + 0.5);
        if (t === T.CHEST) { const k = y * this.w.w + x, loot = this.w.chests[k] || [['torch', 5]]; for (const [id, n] of loot) this.spawnDrop(id, n, x + 0.5, y + 0.3); delete this.w.chests[k]; this.spawnDrop('chest', 1, x + 0.5, y + 0.5); }
        if (t === T.LEAVES && Math.random() < 0.08) this.spawnDrop('mushroom', 1, x + 0.5, y + 0.5);
        if (chain && (t === T.LOG || t === T.CACTUS)) { for (let yy = y - 1; yy > y - 20; yy--) { const a = this.t(x, yy); if (a === T.LOG || a === T.CACTUS) this.breakTile(x, yy, false); else if (a !== T.LEAVES && a !== T.PINE) break; }
            for (let yy = y - 22; yy < y; yy++) for (let xx = x - 4; xx <= x + 4; xx++) { const a = this.t(xx, yy); if ((a === T.LEAVES || a === T.PINE) && !this.hasLogNear(xx, yy)) { this.setT(xx, yy, T.AIR); if (Math.random() < 0.15) this.spawnDrop('wood', 1, xx + 0.5, yy + 0.5); } } }
        const above = this.t(x, y - 1); if ([T.TORCH, T.BENCH, T.FURNACE, T.ANVIL, T.CHEST, T.MUSHROOM, T.HEART, T.LOG, T.CACTUS].includes(above as any) && !TILESOLID(t) === false) this.breakTile(x, y - 1);
    }
    private hasLogNear(x: number, y: number) { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (this.t(x + dx, y + dy) === T.LOG) return true; return false; }
    private place(x: number, y: number, h: Slot) {
        const it = ITEMS[h.id], tile = it.tile!; const cur = this.t(x, y); if (cur !== T.AIR && cur !== T.WATER && !(cur === T.LEAVES)) return;
        const P = this.P, solidNew = TILESOLID(tile);
        if (solidNew && x + 1 > P.x && x < P.x + PL_W && y + 1 > P.y && y < P.y + PL_H) return;
        for (const m of this.mobs) { const d = MOBS[m.kind]; if (solidNew && x + 1 > m.x && x < m.x + d.w && y + 1 > m.y && y < m.y + d.h) return; }
        const sup = this.solid(x - 1, y) || this.solid(x + 1, y) || this.solid(x, y + 1) || this.solid(x, y - 1) || !!this.w.walls[y * this.w.w + x] || [T.PLATFORM].includes(this.t(x, y + 1) as any) || this.t(x - 1, y) === T.PLATFORM || this.t(x + 1, y) === T.PLATFORM;
        if (!sup) return; if ([T.BENCH, T.FURNACE, T.ANVIL, T.CHEST].includes(tile as any) && !this.solid(x, y + 1)) { this.onMsg('Нужна опора снизу'); this.P.useCd = 0.4; return; }
        this.setT(x, y, tile); if (tile === T.CHEST) this.w.chests[y * this.w.w + x] = []; this.take(h.id, 1); this.P.useCd = 0.12; this.sfx.play('place');
    }
    /** Axis-separated box move with tile collision, one-way platforms and 1-tile auto step-up. */
    moveBox(o: { x: number; y: number; vx: number; vy: number; ground: boolean }, bw: number, bh: number, dx: number, dy: number, step: boolean, drop = false) {
        const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.4) || 1; o.ground = false;
        for (let s = 0; s < steps; s++) {
            const sx = dx / steps, sy = dy / steps;
            o.x += sx;
            if (this.boxHit(o.x, o.y, bw, bh)) { if (step && o.vy >= 0 && !this.boxHit(o.x, o.y - 1.01, bw, bh) && this.boxHit(o.x, o.y + 0.05, bw, bh)) o.y -= 1.01; else { o.x -= sx; o.vx = 0; } }
            const oy = o.y; o.y += sy;
            if (sy > 0) { const fy = Math.floor(oy + bh - 0.001), ny = Math.floor(o.y + bh); let hit = this.boxHit(o.x, o.y, bw, bh);
                if (!hit && !drop && ny > fy) for (let x = Math.floor(o.x); x <= Math.floor(o.x + bw - 0.001); x++) if (this.t(x, ny) === T.PLATFORM) hit = true;
                if (hit) { o.y = Math.floor(o.y + bh) - bh - 0.0001; if (this.boxHit(o.x, o.y, bw, bh)) o.y = oy; o.vy = 0; o.ground = true; } }
            else if (sy < 0 && this.boxHit(o.x, o.y, bw, bh)) { o.y = oy; o.vy = 0; }
        }
        if (!o.ground) { const ny = Math.floor(o.y + bh + 0.02); for (let x = Math.floor(o.x); x <= Math.floor(o.x + bw - 0.001); x++) if (this.solid(x, ny) || (!drop && this.t(x, ny) === T.PLATFORM && o.vy >= 0 && Math.abs(o.y + bh - ny) < 0.05)) o.ground = true; }
    }
    boxHit(x: number, y: number, bw: number, bh: number) { for (let ty = Math.floor(y); ty <= Math.floor(y + bh - 0.001); ty++) for (let tx = Math.floor(x); tx <= Math.floor(x + bw - 0.001); tx++) if (this.solid(tx, ty)) return true; return false; }
    hurt(dmg: number, kx: number) { const P = this.P; if (P.inv_t > 0 || P.dead > 0 || dmg <= 0) return; P.hp -= dmg; P.inv_t = 0.6; P.regenT = 0; P.vx += kx * 9; P.vy = Math.min(P.vy, -7); this.sfx.play('hurt'); this.burst(P.x + PL_W / 2, P.y + 1, '#c02020', 6); this.float(P.x + PL_W / 2, P.y - 0.3, '-' + dmg, '#ff5a5a');
        if (P.hp <= 0) { P.hp = 0; P.dead = 4; this.onMsg('Вы погибли…', 'bad'); } }
    // ---------------------------------------------------------------- creatures
    private updateWorldThings(dt: number) {
        const P = this.P, day = this.daylight(), pcx = P.x + PL_W / 2, pcy = P.y + PL_H / 2;
        if ((this.spawnT -= dt) <= 0) { this.spawnT = 1.2; if (this.mobs.length < 7 && Math.random() < 0.5) this.trySpawn(day); }
        for (let i = this.mobs.length - 1; i >= 0; i--) { const m = this.mobs[i], d = MOBS[m.kind]; m.t += dt; m.hitT = Math.max(0, m.hitT - dt); m.cd -= dt;
            const dx = pcx - (m.x + d.w / 2), dy = pcy - (m.y + d.h / 2), dist = Math.hypot(dx, dy);
            if (dist > 90 && d.ai !== 'boss') { this.mobs.splice(i, 1); continue; }
            switch (d.ai) {
                case 'hop': m.vy += 50 * dt; if (m.ground) { m.vx *= 0.8; if (m.cd <= 0) { m.cd = 1 + Math.random() * 1.2; m.vy = -13 - Math.random() * 6; m.vx = Math.sign(dx || 1) * (3 + Math.random() * 3); } } this.moveBox(m, d.w, d.h, m.vx * dt, m.vy * dt, false); break;
                case 'walk': { m.vy += 50 * dt; const want = Math.sign(dx) * d.speed; m.vx += (want - m.vx) * Math.min(1, dt * 4); const bx = m.x; this.moveBox(m, d.w, d.h, m.vx * dt, m.vy * dt, true); if (m.ground && (Math.abs(m.x - bx) < 0.001 && Math.abs(want) > 0 || dy < -3 && Math.random() < dt)) m.vy = -17; m.dir = Math.sign(m.vx) || m.dir; break; }
                case 'fly': { const tvx = dx / (dist || 1) * d.speed, tvy = dy / (dist || 1) * d.speed + Math.sin(m.t * 5) * 3; m.vx += (tvx - m.vx) * dt * 2; m.vy += (tvy - m.vy) * dt * 2; m.x += m.vx * dt; m.y += m.vy * dt; if (this.boxHit(m.x, m.y, d.w, d.h)) { m.x -= m.vx * dt * 2; m.y -= m.vy * dt * 2; m.vx *= -0.5; m.vy *= -0.5; } break; }
                case 'imp': { m.vy = Math.sin(m.t * 2) * 1.5; m.vx = Math.sign(dx) * (dist > 10 ? d.speed : -1); m.x += m.vx * dt; m.y += m.vy * dt; if (this.boxHit(m.x, m.y, d.w, d.h)) { m.x -= m.vx * dt; m.y -= 1; }
                    if (m.cd <= 0 && dist < 24) { m.cd = 2.6; this.projs.push({ x: m.x + d.w / 2, y: m.y + d.h / 2, vx: dx / dist * 13, vy: dy / dist * 13, dmg: 22, from: 'm', t: 0, kind: 'fire', grav: 0 }); } break; }
                case 'boss': this.bossAI(m, dt, dx, dy, dist); break;
            }
            if (P.dead <= 0 && dist < 3 + d.w && m.x < P.x + PL_W && m.x + d.w > P.x && m.y < P.y + PL_H && m.y + d.h > P.y) this.hurt(d.dmg, Math.sign(-dx) || 1);
        }
        for (let i = this.projs.length - 1; i >= 0; i--) { const p = this.projs[i]; p.t += dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; let dead = p.t > 4 || this.solid(p.x, p.y);
            if (p.from === 'p') for (const m of this.mobs) { const d = MOBS[m.kind]; if (!dead && p.x > m.x && p.x < m.x + d.w && p.y > m.y && p.y < m.y + d.h) { this.hitMob(m, p.dmg, Math.sign(p.vx)); dead = true; } }
            else if (P.dead <= 0 && p.x > P.x && p.x < P.x + PL_W && p.y > P.y && p.y < P.y + PL_H) { this.hurt(p.dmg, Math.sign(p.vx)); dead = true; }
            if (p.kind !== 'arrow' && Math.random() < 0.5) this.parts.push({ x: p.x, y: p.y, vx: 0, vy: -1, t: 0.3, c: p.kind === 'shard' ? '#c080ff' : '#ff8a2a', s: 0.25 });
            if (dead) this.projs.splice(i, 1); }
        for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; d.t += dt; const dx = pcx - d.x, dy = pcy - d.y, dist = Math.hypot(dx, dy);
            if (dist < 4 && d.t > 0.5 && P.dead <= 0) { d.vx = dx / dist * 12; d.vy = dy / dist * 12; d.x += d.vx * dt; d.y += d.vy * dt; } else { d.vy = Math.min(d.vy + 30 * dt, 15); const o = { x: d.x - 0.3, y: d.y - 0.3, vx: d.vx, vy: d.vy, ground: false }; this.moveBox(o, 0.6, 0.6, d.vx * dt, d.vy * dt, false); d.x = o.x + 0.3; d.y = o.y + 0.3; d.vx = o.vx * 0.9; d.vy = o.vy; }
            if (dist < 1.4 && d.t > 0.5 && P.dead <= 0) { if (d.id === 'life') { P.hp = Math.min(P.maxHp, P.hp + 20); this.drops.splice(i, 1); this.sfx.play('heal'); continue; } const left = this.add(d.id, d.n); if (left < d.n) this.sfx.play('pick'); if (!left) this.drops.splice(i, 1); else d.n = left; }
            if (d.t > 300) this.drops.splice(i, 1); }
        for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; p.t -= dt; p.vy += 20 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.t <= 0) this.parts.splice(i, 1); }
        if (this.floats.length) this.floats = this.floats.filter(f => (f.t -= dt) > 0);
    }
    private trySpawn(day: number) {
        const P = this.P; const side = Math.random() < 0.5 ? -1 : 1, x = Math.floor(P.x + side * (32 + Math.random() * 14)); if (x < 2 || x > this.w.w - 3) return;
        const depth = P.y - this.w.surface[Math.floor(P.x)] , H = this.w.h; let kind = '', y = 0;
        if (depth < 15) { y = this.w.surface[x] - 1; if (y < 2) return; if (day > 0.4) { if (Math.random() < 0.6) kind = 'slime'; } else kind = Math.random() < 0.65 ? 'zombie' : 'slime'; }
        else { const yy = Math.floor(P.y + (Math.random() - 0.5) * 20); for (let k = yy; k < yy + 15; k++) if (this.t(x, k) === T.AIR && this.t(x, k - 1) === T.AIR && this.t(x, k - 2) === T.AIR && this.solid(x, k + 1)) { y = k; break; } if (!y) return;
            kind = y > H - 80 ? (Math.random() < 0.7 ? 'imp' : 'bat') : y > H * 0.55 ? (Math.random() < 0.5 ? 'skeleton' : 'bat') : Math.random() < 0.55 ? 'bat' : 'slime'; }
        if (!kind) return; const d = MOBS[kind]; const hpMul = 1 + (this.bossDown ? 0.5 : 0);
        this.mobs.push({ kind, x, y: y - d.h + 1, vx: 0, vy: 0, hp: d.hp * hpMul, max: d.hp * hpMul, t: 0, dir: 1, ground: false, hitT: 0, phase: 1, cd: 1, swingId: -1 });
    }
    spawnBoss() { const d = MOBS.colossus, P = this.P; const m: Mob = { kind: 'colossus', x: P.x - 20, y: P.y - 18, vx: 0, vy: 0, hp: d.hp, max: d.hp, t: 0, dir: 1, ground: false, hitT: 0, phase: 1, cd: 3, swingId: -1 }; this.mobs.push(m); this.boss = m; this.sfx.play('roar'); this.onMsg('Колосс Глубин пробудился!', 'bad'); }
    private bossAI(m: Mob, dt: number, dx: number, dy: number, dist: number) {
        const d = MOBS.colossus; if (m.hp < m.max * 0.5 && m.phase === 1) { m.phase = 2; this.sfx.play('roar'); this.onMsg('Колосс в ярости!', 'bad'); }
        const sp = m.phase === 2 ? 1.5 : 1; m.cd -= dt * (sp - 1);
        if (m.dir === 2) { m.x += m.vx * dt; m.y += m.vy * dt; if (m.t > 1.1) { m.dir = 1; m.t = 0; } }
        else { const tx = dx, ty = dy - 9; m.vx += (Math.sign(tx) * Math.min(Math.abs(tx), 14) * sp - m.vx) * dt * 1.5; m.vy += (Math.sign(ty) * Math.min(Math.abs(ty), 10) - m.vy) * dt * 1.5; m.x += m.vx * dt; m.y += m.vy * dt;
            if (m.cd <= 0) { m.cd = 3.2 / sp; if (Math.random() < 0.45) { m.dir = 2; m.t = 0; m.vx = dx / dist * 26 * sp; m.vy = dy / dist * 26 * sp; this.sfx.play('roar'); }
                else for (let k = 0; k < (m.phase === 2 ? 14 : 9); k++) { const a = k / (m.phase === 2 ? 14 : 9) * Math.PI * 2 + m.t; this.projs.push({ x: m.x + d.w / 2, y: m.y + d.h / 2, vx: Math.cos(a) * 11, vy: Math.sin(a) * 11, dmg: 26, from: 'm', t: 0, kind: 'shard', grav: 0 }); }
                if (m.phase === 2 && this.mobs.length < 10) this.mobs.push({ kind: 'bat', x: m.x + 2, y: m.y + 2, vx: 0, vy: 0, hp: 30, max: 30, t: 0, dir: 1, ground: false, hitT: 0, phase: 1, cd: 1, swingId: -1 }); } }
        if (this.daylight() > 0.6 && m.hp > 0) { m.y -= 20 * dt; if (dist > 70) { this.mobs.splice(this.mobs.indexOf(m), 1); this.boss = null; this.onMsg('Колосс ушёл с рассветом…'); } }
    }
    hitMob(m: Mob, dmg: number, dir: number) {
        const d = MOBS[m.kind], dd = Math.max(1, Math.round(dmg * (0.85 + Math.random() * 0.3) - d.def / 2)); m.hp -= dd; m.hitT = 0.15; if (d.ai !== 'boss') { m.vx = dir * 7; m.vy = -6; }
        this.sfx.play('hit'); this.burst(m.x + d.w / 2, m.y + d.h / 2, m.kind === 'slime' ? '#4aa0ff' : m.kind === 'skeleton' ? '#e0dcc8' : '#a02020', 5); this.float(m.x + d.w / 2, m.y - 0.3, String(dd), '#ffd84a');
        if (m.hp <= 0) { this.mobs.splice(this.mobs.indexOf(m), 1); this.sfx.play('kill'); this.burst(m.x + d.w / 2, m.y + d.h / 2, d.color, 16);
            const cx = m.x + d.w / 2, cy = m.y + d.h / 2;
            if (m.kind === 'slime') this.spawnDrop('gel', 1 + Math.floor(Math.random() * 3), cx, cy); if (m.kind === 'skeleton' && Math.random() < 0.5) this.spawnDrop('arrow', 5 + Math.floor(Math.random() * 10), cx, cy);
            if (m.kind === 'imp' && Math.random() < 0.4) this.spawnDrop('magmite_ore', 2, cx, cy); if (Math.random() < 0.15) this.drops.push({ id: 'life', n: 1, x: cx, y: cy, vx: 0, vy: -5, t: 0 });
            if (m.kind === 'colossus') { this.boss = null; this.bossDown = true; this.spawnDrop('sword_colossus', 1, cx, cy); this.spawnDrop('core', 3, cx, cy); this.spawnDrop('crystal_bar', 12, cx, cy); this.spawnDrop('heart_stone', 2, cx, cy); this.onMsg('Колосс Глубин повержен! Мир стал опаснее…', 'good'); } }
    }
    floats: { x: number; y: number; s: string; c: string; t: number }[] = [];
    float(x: number, y: number, s: string, c: string) { this.floats.push({ x, y, s, c, t: 0.9 }); }
    burst(x: number, y: number, c: string, n: number) { for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: (Math.random() - 0.5) * 8, vy: -Math.random() * 8, t: 0.4 + Math.random() * 0.4, c, s: 0.15 + Math.random() * 0.15 }); }
    // ---------------------------------------------------------------- map
    initMap(fromSave = false) { this.map.width = this.w.w; this.map.height = this.w.h; const g = this.map.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, this.w.w, this.w.h); if (fromSave) { const img = g.getImageData(0, 0, this.w.w, this.w.h); for (let i = 0; i < this.explored.length; i++) if (this.explored[i]) this.mapPx(img.data, i); g.putImageData(img, 0, 0); } }
    private mapCol(i: number) { const t = this.w.tiles[i]; if (t) return TILES[t].color; const wl = this.w.walls[i]; return wl ? '#2a2420' : '#6aa8e8'; }
    private mapPx(d: Uint8ClampedArray, i: number) { const c = this.mapCol(i); d[i * 4] = parseInt(c.slice(1, 3), 16); d[i * 4 + 1] = parseInt(c.slice(3, 5), 16); d[i * 4 + 2] = parseInt(c.slice(5, 7), 16); d[i * 4 + 3] = 255; }
    paintMap(x: number, y: number) { const i = y * this.w.w + x; if (!this.explored[i]) return; const g = this.map.getContext('2d')!; g.fillStyle = this.mapCol(i); g.fillRect(x, y, 1, 1); }
    private exT = 0;
    private explore() { if ((this.exT -= 1) > 0) return; this.exT = 15; const cx = Math.floor(this.P.x), cy = Math.floor(this.P.y), R = 22, g = this.map.getContext('2d')!;
        for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { if (x < 0 || y < 0 || x >= this.w.w || y >= this.w.h) continue; const i = y * this.w.w + x; if (this.explored[i]) continue; if ((x - cx) ** 2 + (y - cy) ** 2 > R * R) continue; this.explored[i] = 1; g.fillStyle = this.mapCol(i); g.fillRect(x, y, 1, 1); } }
    // ---------------------------------------------------------------- render
    private buildBg() { const r = rng(5); const cols = ['#7aa0c8', '#5a8a6a', '#3a6a4a']; for (let l = 0; l < 3; l++) { const c = document.createElement('canvas'); c.width = 2048; c.height = 400; const g = c.getContext('2d')!; g.fillStyle = cols[l]; g.beginPath(); g.moveTo(0, 400); let y = 200 + l * 40; for (let x = 0; x <= 2048; x += 16) { y += (r() - 0.5) * (40 - l * 8); y = Math.max(60 + l * 50, Math.min(330, y)); g.lineTo(x, y); } g.lineTo(2048, 400); g.fill();
            if (l === 2) for (let i = 0; i < 70; i++) { const x = r() * 2048, b = 260 + r() * 60; g.fillStyle = '#2a5a3a'; g.beginPath(); g.moveTo(x, b - 70 - r() * 40); g.lineTo(x - 18, b); g.lineTo(x + 18, b); g.fill(); } this.bg.push(c); } }
    render(dt: number) {
        const g = this.g, cv = this.cv, Z = TS * this.zoom, P = this.P, vw = cv.width / Z, vh = cv.height / Z;
        this.camX += (P.x + PL_W / 2 - vw / 2 - this.camX) * Math.min(1, dt * 8); this.camY += (P.y + PL_H / 2 - vh / 2 - this.camY) * Math.min(1, dt * 8);
        this.camX = Math.max(0, Math.min(this.w.w - vw, this.camX)); this.camY = Math.max(0, Math.min(this.w.h - vh, this.camY));
        const day = this.daylight(); g.imageSmoothingEnabled = false;
        // sky + parallax hills (fade out underground)
        const top = g.createLinearGradient(0, 0, 0, cv.height), dusk = Math.max(0, 1 - Math.abs(day - 0.45) * 5);
        top.addColorStop(0, mix('#0a1030', '#3a7ad8', day)); top.addColorStop(1, mix(mix('#1a2050', '#a8d8ff', day), '#ff9a5a', dusk * 0.6)); g.fillStyle = top; g.fillRect(0, 0, cv.width, cv.height);
        if (day < 0.5) { g.fillStyle = `rgba(255,255,255,${(0.5 - day) * 1.6})`; for (let i = 0; i < 120; i++) { const x = (i * 977 % cv.width), y = (i * 571 % (cv.height * 0.6)); g.fillRect(x, y, 2, 2); } }
        const ang = this.time * Math.PI * 2 - Math.PI / 2, sx = cv.width / 2 + Math.cos(ang - Math.PI / 2) * cv.width * 0.45, sy = cv.height * 0.75 - Math.sin(ang + Math.PI / 2) * -cv.height * 0.6;
        const isDay = day > 0.3; g.fillStyle = isDay ? '#fff6c0' : '#e8ecff'; g.beginPath(); g.arc(isDay ? sx : cv.width - sx, isDay ? sy : sy, isDay ? 34 : 26, 0, 7); g.fill();
        const surfY = (Math.min(this.w.surface[Math.floor(P.x)] || 0, this.w.h * 0.3) - this.camY) * Z;
        this.bg.forEach((b, l) => { const k = 0.1 + l * 0.15, ox = -((this.camX * Z * k) % 2048); const y = surfY - 330 + l * 40 - this.camY * 0; g.globalAlpha = 1; for (let x = ox; x < cv.width; x += 2048) g.drawImage(b, x, y, 2048, 400); g.fillStyle = `rgba(5,8,24,${(1 - day) * 0.7})`; g.fillRect(0, y, cv.width, 400); });
        if (surfY + 70 < cv.height) { g.fillStyle = '#1a120c'; g.fillRect(0, Math.max(0, surfY + 60), cv.width, cv.height); }
        // walls and tiles
        const x0 = Math.floor(this.camX), y0 = Math.floor(this.camY), x1 = Math.min(this.w.w - 1, Math.ceil(this.camX + vw)), y1 = Math.min(this.w.h - 1, Math.ceil(this.camY + vh)), ox = -this.camX * Z, oy = -this.camY * Z;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * this.w.w + x, wl = this.w.walls[i], t = this.w.tiles[i];
            if (wl && (!t || !TILESOLID(t))) { g.drawImage(wallArt, 0, wl * TS, TS, TS, Math.floor(ox + x * Z), Math.floor(oy + y * Z), Z + 1, Z + 1); }
            if (!t) continue; const v = ((x * 7 + y * 13) ^ (x >> 2)) & 3; const px = Math.floor(ox + x * Z), py = Math.floor(oy + y * Z);
            if (t === T.WATER || t === T.LAVA) { g.globalAlpha = t === T.WATER ? 0.75 : 1; g.drawImage(atlas, v * TS, t * TS, TS, TS, px, py, Z + 1, Z + 1); g.globalAlpha = 1; continue; }
            g.drawImage(atlas, v * TS, t * TS, TS, TS, px, py, Z + 1, Z + 1);
            if (TILESOLID(t)) { g.fillStyle = 'rgba(0,0,0,0.45)'; const e = Math.max(2, this.zoom);
                if (!this.solid(x, y - 1)) { if (t === T.DIRT && this.t(x, y - 1) === T.AIR && y <= this.w.surface[x] + 1) { /* grass edge */ } g.fillRect(px, py, Z, e); } if (!this.solid(x, y + 1)) g.fillRect(px, py + Z - e, Z, e); if (!this.solid(x - 1, y)) g.fillRect(px, py, e, Z); if (!this.solid(x + 1, y)) g.fillRect(px + Z - e, py, e, Z); } }
        // mining crack
        if (P.mineP > 0 && P.mineX >= 0) { g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 2; const px = ox + P.mineX * Z, py = oy + P.mineY * Z, k = P.mineP; g.beginPath(); g.moveTo(px + Z / 2, py + Z / 2); g.lineTo(px + Z / 2 - k * Z / 2, py + Z * 0.1); g.moveTo(px + Z / 2, py + Z / 2); g.lineTo(px + Z * 0.9, py + Z / 2 + k * Z / 3); g.moveTo(px + Z / 2, py + Z / 2); g.lineTo(px + Z * 0.3, py + Z * 0.5 + k * Z / 2); g.stroke(); }
        // drops, mobs, player, projectiles, particles
        for (const d of this.drops) { const bob = Math.sin(d.t * 4) * 0.1; if (d.id === 'life') { g.fillStyle = '#ff3a5a'; g.beginPath(); g.arc(ox + d.x * Z, oy + (d.y + bob) * Z, Z * 0.3, 0, 7); g.fill(); continue; } const im = this.img(d.id); if (im.complete) g.drawImage(im, ox + d.x * Z - Z * 0.4, oy + (d.y + bob) * Z - Z * 0.4, Z * 0.8, Z * 0.8); }
        for (const m of this.mobs) this.drawMob(m, ox, oy, Z);
        if (P.dead <= 0) this.drawPlayer(ox, oy, Z);
        for (const p of this.projs) { if (p.kind === 'arrow') { g.save(); g.translate(ox + p.x * Z, oy + p.y * Z); g.rotate(Math.atan2(p.vy, p.vx)); g.fillStyle = '#c8a070'; g.fillRect(-Z * 0.6, -1.5, Z * 0.9, 3); g.fillStyle = '#ddd'; g.fillRect(Z * 0.3, -3, 6, 6); g.restore(); } else { g.fillStyle = p.kind === 'shard' ? '#c080ff' : '#ff7a2a'; g.beginPath(); g.arc(ox + p.x * Z, oy + p.y * Z, Z * 0.3, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ox + p.x * Z, oy + p.y * Z, Z * 0.12, 0, 7); g.fill(); } }
        for (const p of this.parts) { g.fillStyle = p.c; g.fillRect(ox + p.x * Z, oy + p.y * Z, p.s * Z, p.s * Z); }
        // lighting overlay
        this.renderLight(x0, y0, x1, y1, ox, oy, Z, day);
        // cursor + floating numbers
        const wx = Math.floor(this.camX + this.input.mouseX / Z), wy = Math.floor(this.camY + this.input.mouseY / Z), h = this.held(), it = h && ITEMS[h.id];
        if (it && ['pick', 'axe', 'block', 'wall'].includes(it.kind) && Math.hypot(wx + 0.5 - (P.x + PL_W / 2), wy + 0.5 - (P.y + PL_H / 2)) <= REACH) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.strokeRect(ox + wx * Z + 1, oy + wy * Z + 1, Z - 2, Z - 2); }
        g.font = `bold ${Math.round(Z * 0.6)}px monospace`; g.textAlign = 'center'; for (const f of this.floats) { g.fillStyle = '#000'; g.fillText(f.s, ox + f.x * Z + 2, oy + (f.y - (0.9 - f.t)) * Z + 2); g.fillStyle = f.c; g.fillText(f.s, ox + f.x * Z, oy + (f.y - (0.9 - f.t)) * Z); }
        if (P.dead > 0) { g.fillStyle = 'rgba(80,0,0,.45)'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#fff'; g.font = 'bold 48px monospace'; g.fillText('Вы погибли', cv.width / 2, cv.height / 2); g.font = '20px monospace'; g.fillText('Возрождение через ' + Math.ceil(P.dead), cv.width / 2, cv.height / 2 + 40); }
    }
    private renderLight(x0: number, y0: number, x1: number, y1: number, ox: number, oy: number, Z: number, day: number) {
        const M = 14, lx0 = x0 - M, ly0 = y0 - M, W = x1 - x0 + 1 + M * 2, H = y1 - y0 + 1 + M * 2;
        if (this.light.width !== W || this.light.height !== H) { this.light.width = W; this.light.height = H; this.lightT = 0; }
        if ((this.lightT -= 1) <= 0) { this.lightT = 4;
            const L = new Float32Array(W * H), w = this.w;
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const tx = lx0 + x, ty = ly0 + y; if (tx < 0 || ty < 0 || tx >= w.w || ty >= w.h) continue; const i = ty * w.w + tx, t = w.tiles[i];
                let v = 0; if (!w.walls[i] && !TILESOLID(t) && ty <= w.surface[tx] + 1) v = day; else if (ty < w.surface[tx]) v = day; const e = TILES[t]?.light || 0; if (e > v) v = e; L[y * W + x] = v; }
            const dec = (i: number) => { const tx = lx0 + (i % W), ty = ly0 + Math.floor(i / W); return TILESOLID(this.t(tx, ty)) ? 0.2 : 0.075; };
            for (let it = 0; it < 2; it++) { for (let i = 0; i < W * H; i++) { const x = i % W; let v = L[i]; if (x > 0) v = Math.max(v, L[i - 1] - dec(i)); if (i >= W) v = Math.max(v, L[i - W] - dec(i)); L[i] = v; }
                for (let i = W * H - 1; i >= 0; i--) { const x = i % W; let v = L[i]; if (x < W - 1) v = Math.max(v, L[i + 1] - dec(i)); if (i + W < W * H) v = Math.max(v, L[i + W] - dec(i)); L[i] = v; } }
            const lg = this.light.getContext('2d')!, img = lg.createImageData(W, H); for (let i = 0; i < W * H; i++) { img.data[i * 4 + 3] = Math.round((1 - Math.min(1, L[i] * 1.15)) * 255); img.data[i * 4] = 2; img.data[i * 4 + 1] = 2; img.data[i * 4 + 2] = 8; } lg.putImageData(img, 0, 0); }
        const g = this.g; g.imageSmoothingEnabled = true; g.drawImage(this.light, ox + lx0 * Z, oy + ly0 * Z, W * Z, H * Z); g.imageSmoothingEnabled = false;
    }
    img(id: string) { let im = this.iconImg.get(id); if (!im) { im = new Image(); im.src = icon(id); this.iconImg.set(id, im); } return im; }
    private drawPlayer(ox: number, oy: number, Z: number) {
        const g = this.g, P = this.P, x = ox + P.x * Z, y = oy + P.y * Z, s = Z / 16, f = P.face, w = PL_W * Z; if (P.inv_t > 0 && Math.floor(P.inv_t * 20) % 2) g.globalAlpha = 0.5;
        g.save(); g.translate(x + w / 2, y); g.scale(f, 1);
        const leg = P.ground && Math.abs(P.vx) > 0.5 ? Math.sin(P.walk * 2.2) * 4 * s : P.ground ? 0 : 3 * s;
        const R = (c: string, px: number, py: number, pw: number, ph: number) => { g.fillStyle = c; g.fillRect(px * s, py * s, pw * s, ph * s); };
        g.save(); g.translate(0, 30 * s); g.rotate(leg / (20 * s)); R('#3a2a1a', -5, 0, 4, 11); R('#2a1a10', -6, 9, 6, 3); g.restore(); g.save(); g.translate(0, 30 * s); g.rotate(-leg / (20 * s)); R('#4a3a28', 0, 0, 4, 11); R('#2a1a10', 0, 9, 6, 3); g.restore();
        R('#3a7a4a', -6, 14, 12, 17); R('#2a5a3a', -6, 26, 12, 2); R('#e8b890', -5, 2, 10, 11); R('#5a3a1a', -6, 0, 12, 4); R('#5a3a1a', -6, 0, 3, 9); R('#2a1a10', 2, 6, 2, 2);
        // arm + held item
        const h = this.held(), it = h && ITEMS[h.id]; const swinging = P.swing > 0 && it && ['sword', 'pick', 'axe'].includes(it.kind);
        const a = swinging ? -2.2 + (1 - P.swing / P.swingDur) * 3.4 : it && it.kind === 'bow' ? -0.2 : 0.3;
        g.save(); g.translate(0, 16 * s); g.rotate(a); R('#3a7a4a', -2, 0, 4, 9); R('#e8b890', -2, 9, 4, 3);
        if (h && it && it.kind !== 'block' && it.kind !== 'mat' && it.kind !== 'wall') { const im = this.img(h.id); if (im.complete) { g.translate(0, 11 * s); g.rotate(-Math.PI / 4 - (it.kind === 'bow' ? -Math.PI / 4 : 0)); g.drawImage(im, -2 * s, -16 * s * (it.kind === 'sword' ? 1.3 : 1), 16 * s * (it.kind === 'sword' ? 1.3 : 1), 16 * s * (it.kind === 'sword' ? 1.3 : 1)); } }
        g.restore(); g.restore(); g.globalAlpha = 1;
    }
    private drawMob(m: Mob, ox: number, oy: number, Z: number) {
        const g = this.g, d = MOBS[m.kind], x = ox + m.x * Z, y = oy + m.y * Z, w = d.w * Z, h = d.h * Z; const col = m.hitT > 0 ? '#ffffff' : d.color;
        g.save(); g.translate(x + w / 2, y + h); g.scale(m.vx < 0 ? -1 : 1, 1);
        switch (d.ai) {
            case 'hop': { const sq = m.ground ? 1 : 0.85; g.fillStyle = col; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(0, -h * 0.45 * sq, w / 2, h * 0.5 * sq, 0, Math.PI, 0); g.lineTo(w / 2, 0); g.lineTo(-w / 2, 0); g.fill(); g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillRect(w * 0.08, -h * 0.6, w * 0.12, h * 0.18); g.fillStyle = '#000'; g.fillRect(w * 0.12, -h * 0.55, w * 0.06, h * 0.1); break; }
            case 'walk': { const ph = Math.sin(m.t * 8) * 0.4; g.fillStyle = col; g.save(); g.rotate(ph); g.fillRect(-w * 0.3, -h * 0.4, w * 0.25, h * 0.4); g.restore(); g.save(); g.rotate(-ph); g.fillRect(w * 0.05, -h * 0.4, w * 0.25, h * 0.4); g.restore(); g.fillStyle = m.kind === 'zombie' ? '#3a4a6a' : col; g.fillRect(-w * 0.4, -h * 0.75, w * 0.8, h * 0.38); g.fillStyle = col; g.fillRect(-w * 0.35, -h, w * 0.7, h * 0.28); g.fillStyle = m.kind === 'zombie' ? '#c02020' : '#000'; g.fillRect(w * 0.1, -h * 0.9, w * 0.12, h * 0.05); g.fillStyle = col; g.fillRect(w * 0.2, -h * 0.7, w * 0.6, h * 0.08); break; }
            case 'fly': case 'imp': { const fl = Math.sin(m.t * 20) * h * 0.5; g.fillStyle = col; g.beginPath(); g.ellipse(0, -h / 2, w * 0.3, h * 0.4, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(0, -h / 2); g.lineTo(-w * 0.7, -h / 2 - fl); g.lineTo(-w * 0.3, -h * 0.3); g.moveTo(0, -h / 2); g.lineTo(w * 0.7, -h / 2 - fl); g.lineTo(w * 0.3, -h * 0.3); g.fill(); g.fillStyle = d.ai === 'imp' ? '#ffd040' : '#ff3a3a'; g.fillRect(w * 0.05, -h * 0.65, w * 0.1, h * 0.1); break; }
            case 'boss': { g.fillStyle = m.hitT > 0 ? '#fff' : '#5a5068'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + m.t * 0.3, r = (k % 2 ? 0.42 : 0.5) * w; g.lineTo(Math.cos(a) * r, -h / 2 + Math.sin(a) * r); } g.fill();
                g.fillStyle = '#3a3048'; g.fillRect(-w * 0.3, -h * 0.65, w * 0.6, h * 0.12); const glow = m.phase === 2 ? '#ff3a6a' : '#c080ff'; g.fillStyle = glow; g.beginPath(); g.arc(-w * 0.15, -h * 0.6, w * 0.07, 0, 7); g.arc(w * 0.15, -h * 0.6, w * 0.07, 0, 7); g.fill(); g.fillRect(-w * 0.2, -h * 0.35, w * 0.4, h * 0.05); break; }
        }
        g.restore();
        if (m.hp < m.max && d.ai !== 'boss') { g.fillStyle = '#300'; g.fillRect(x, y - 8, w, 5); g.fillStyle = '#e33'; g.fillRect(x, y - 8, w * m.hp / m.max, 5); }
    }
}
function mix(a: string, b: string, k: number) { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16); const r = ((A >> 16) & 255) * (1 - k) + ((B >> 16) & 255) * k, g = ((A >> 8) & 255) * (1 - k) + ((B >> 8) & 255) * k, bl = (A & 255) * (1 - k) + (B & 255) * k; return `rgb(${r | 0},${g | 0},${bl | 0})`; }
export { RECIPES, ITEMS };
