import * as THREE from 'three';
import { GUN, Gun, NadeId, ECON, TIMES, NADES } from './data';
import { CELL, MW, MH, buildMap, cells, cellAt, heightAt, los, rayHit, path, siteOf, soldier, walkable } from './map';

/** FRONTLINE engine: agents (player + bots), weapons, grenades, bomb, rounds, economy, AI, audio, viewmodel. */
export type Team = 'T' | 'CT';
export interface Agent { id: number; name: string; team: Team; isPlayer: boolean; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; pitch: number; hp: number; armor: number; helmet: boolean; kit: boolean; money: number; alive: boolean;
    primary: string | null; pistol: string | null; cur: 'primary' | 'pistol' | 'knife' | 'nade' | 'bomb'; ammo: Record<string, { mag: number; res: number }>; nades: NadeId[]; nadeSel: number; bomb: boolean; crouch: boolean; ground: boolean; walk: boolean;
    mesh: THREE.Group; kills: number; deaths: number; assists: number; mvp: number; dmgBy: Map<number, number>; cd: number; reload: number; spray: number; lastShot: number; blind: number; stepT: number; respawn: number; switchT: number;
    path: THREE.Vector3[]; goal: THREE.Vector3 | null; role: string; target: Agent | null; react: number; seen: number; think: number; strafe: number; hold: THREE.Vector3 | null; lookAt: THREE.Vector3 | null; heard: THREE.Vector3 | null; nadeT: number; aimErr: number; plantT: number; defT: number; walkPh: number; dummy?: boolean }
interface Nade { kind: NadeId; pos: THREE.Vector3; vel: THREE.Vector3; t: number; owner: Agent; mesh: THREE.Mesh; }
interface Cloud { kind: 'smoke' | 'fire'; pos: THREE.Vector3; t: number; r: number; group: THREE.Group; owner?: Agent }
export interface Settings { sens: number; fov: number; vol: number; diff: number; quality: 'high' | 'low'; cross: { color: string; size: number; gap: number; thick: number; dot: boolean } }
const NAMES_T = ['Сапёр', 'Мираж', 'Гюрза', 'Хан', 'Барс'], NAMES_CT = ['Кедр', 'Сокол', 'Байкал', 'Гранит', 'Север'];
const EYE = 1.62, CROUCH_EYE = 1.15, R = 0.35;
class Sfx { c: AudioContext | null = null; m!: GainNode; nb!: AudioBuffer; vol = 0.7;
    init() { if (this.c) { this.c.resume(); return; } try { this.c = new AudioContext(); } catch { return; } this.m = this.c.createGain(); this.m.gain.value = this.vol; this.m.connect(this.c.destination); this.nb = this.c.createBuffer(1, this.c.sampleRate, this.c.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    set(v: number) { this.vol = v; if (this.c) this.m.gain.value = v; }
    n(dur: number, f: number, g: number, type: BiquadFilterType = 'lowpass', pan = 0, q = 1, when = 0) { if (!this.c || g < 0.003) return; const c = this.c, t = c.currentTime + when, s = c.createBufferSource(); s.buffer = this.nb; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const e = c.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); const p = c.createStereoPanner(); p.pan.value = pan; s.connect(fl); fl.connect(e); e.connect(p); p.connect(this.m); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); }
    o(f: number, f2: number, dur: number, g: number, type: OscillatorType = 'sine', pan = 0, when = 0) { if (!this.c || g < 0.003) return; const c = this.c, t = c.currentTime + when, os = c.createOscillator(); os.type = type; os.frequency.setValueAtTime(f, t); os.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); const e = c.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); const p = c.createStereoPanner(); p.pan.value = pan; os.connect(e); e.connect(p); p.connect(this.m); os.start(t); os.stop(t + dur + 0.02); }
    gun(kind: string, g: number, pan: number) { switch (kind) { case 'pistol': this.n(0.12, 2400, 0.5 * g, 'bandpass', pan, 0.8); this.o(180, 60, 0.08, 0.3 * g, 'square', pan); break; case 'heavy': this.n(0.25, 1400, 0.7 * g, 'lowpass', pan); this.o(120, 40, 0.15, 0.5 * g, 'square', pan); break; case 'smg': this.n(0.08, 2800, 0.4 * g, 'bandpass', pan); break;
        case 'rifle': this.n(0.18, 1800, 0.7 * g, 'lowpass', pan); this.o(140, 45, 0.1, 0.4 * g, 'square', pan); this.n(0.05, 5000, 0.3 * g, 'highpass', pan); break; case 'sniper': this.n(0.6, 1200, 0.9 * g, 'lowpass', pan); this.o(90, 30, 0.4, 0.6 * g, 'square', pan); break; case 'shotgun': this.n(0.35, 900, 0.9 * g, 'lowpass', pan); this.o(100, 35, 0.2, 0.5 * g, 'square', pan); break; } }
}
export class Game {
    renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(80, 1, 0.05, 500); sfx = new Sfx(); agents: Agent[] = []; player!: Agent; nades: Nade[] = []; clouds: Cloud[] = []; uid = 1;
    mode: 'comp' | 'dm' | 'practice' = 'comp'; phase: 'warm' | 'freeze' | 'live' | 'planted' | 'end' | 'over' = 'freeze'; timer = 0; round = 0; score = { T: 0, CT: 0 }; lossStreak = { T: 0, CT: 0 }; bombPos: THREE.Vector3 | null = null; bombMesh!: THREE.Group; bombTimer = 0; bombSite: string | null = null; droppedBomb: THREE.Vector3 | null = null;
    roundMsg = ''; feed: { k: string; v: string; w: string; hs: boolean; kt: Team; vt: Team; t: number }[] = []; plan: 'A' | 'B' = 'A'; settings: Settings; keys = new Set<string>(); mouse = { down: false, right: false }; scoped = false; flashT = 0; hurtDir: { a: number; t: number }[] = []; spectate = 0; dmTime = 0; onRoundEnd: (msg: string) => void = () => {}; onOver: (win: boolean | null) => void = () => {}; paused = false;
    vm = new THREE.Group(); vmGun = new THREE.Group(); muzzle!: THREE.PointLight; kick = 0; bob = 0; tracers: { m: THREE.Line; t: number }[] = []; decals: THREE.Mesh[] = []; sparks: { m: THREE.Mesh; v: THREE.Vector3; t: number }[] = []; hitMark = 0; spawnT: THREE.Vector3[]; spawnCT: THREE.Vector3[]; dmSpawns: THREE.Vector3[];
    constructor(container: HTMLElement, settings: Settings) {
        this.settings = settings; this.renderer = new THREE.WebGLRenderer({ antialias: settings.quality === 'high', powerPreference: 'high-performance', preserveDrawingBuffer: true }); this.renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'high' ? 1.5 : 1));
        this.renderer.shadowMap.enabled = settings.quality === 'high'; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; container.appendChild(this.renderer.domElement);
        buildMap(this.scene, settings.quality === 'high'); this.spawnT = cells('t'); this.spawnCT = cells('s'); this.dmSpawns = []; for (let z = 0; z < MH; z++) for (let x = 0; x < MW; x++) if ('.ab'.includes(cellAt(x * CELL + 2, z * CELL + 2)) && (x + z) % 3 === 0) this.dmSpawns.push(new THREE.Vector3(x * CELL + 2, 0, z * CELL + 2));
        this.scene.add(this.camera); this.camera.add(this.vm); this.vm.add(this.vmGun); this.muzzle = new THREE.PointLight('#ffb050', 0, 6); this.vm.add(this.muzzle); this.muzzle.position.set(0.18, -0.1, -0.8);
        const bm = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.25), new THREE.MeshStandardMaterial({ color: '#3a3a2a' })); b.position.y = 0.06; bm.add(b); const led = new THREE.Mesh(new THREE.SphereGeometry(0.03), new THREE.MeshBasicMaterial({ color: '#ff2020' })); led.position.set(0.1, 0.14, 0); bm.add(led); bm.userData.led = led; bm.visible = false; this.scene.add(bm); this.bombMesh = bm;
        this.resize(); addEventListener('resize', () => this.resize());
    }
    resize() { this.renderer.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
    // ---------------------------------------------------------------- setup
    start(mode: Game['mode'], side: Team) {
        for (const a of this.agents) this.scene.remove(a.mesh); this.agents = []; this.nades.forEach(n => this.scene.remove(n.mesh)); this.nades = []; this.clouds.forEach(c => this.scene.remove(c.group)); this.clouds = [];
        this.mode = mode; this.round = 0; this.score = { T: 0, CT: 0 }; this.lossStreak = { T: 0, CT: 0 }; this.feed = []; this.dmTime = 600;
        this.player = this.addAgent(side, 'Вы', true);
        if (mode !== 'practice') { const own = side === 'T' ? NAMES_T : NAMES_CT, opp = side === 'T' ? NAMES_CT : NAMES_T; for (let i = 0; i < 4; i++) this.addAgent(side, own[i], false); for (let i = 0; i < 5; i++) this.addAgent(side === 'T' ? 'CT' : 'T', opp[i], false); }
        else { const cs = cells('a'); for (let i = 0; i < 5; i++) { const d = this.addAgent(side === 'T' ? 'CT' : 'T', 'Манекен ' + (i + 1), false); d.dummy = true; d.pos.copy(cs[(i * 3) % cs.length]); } }
        this.newRound(true);
    }
    private addAgent(team: Team, name: string, isPlayer: boolean): Agent {
        const mesh = soldier(team); if (!isPlayer) this.scene.add(mesh); const d = this.settings.diff;
        const a: Agent = { id: this.uid++, name, team, isPlayer, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, hp: 100, armor: 0, helmet: false, kit: false, money: ECON.start, alive: true, primary: null, pistol: team === 'T' ? 'p9' : 'usp', cur: 'pistol', ammo: {}, nades: [], nadeSel: 0, bomb: false, crouch: false, ground: true, walk: false,
            mesh, kills: 0, deaths: 0, assists: 0, mvp: 0, dmgBy: new Map(), cd: 0, reload: 0, spray: 0, lastShot: 0, blind: 0, stepT: 0, respawn: 0, switchT: 0, path: [], goal: null, role: '', target: null, react: 0, seen: 0, think: 0, strafe: 1, hold: null, lookAt: null, heard: null, nadeT: 0, aimErr: [0.09, 0.05, 0.03, 0.015][d] ?? 0.05, plantT: 0, defT: 0, walkPh: 0 };
        this.giveAmmo(a, a.pistol!); this.agents.push(a); return a;
    }
    giveAmmo(a: Agent, id: string) { const g = GUN[id]; a.ammo[id] = { mag: g.mag, res: g.reserve }; }
    newRound(first = false) {
        if (this.mode === 'comp' && !first && this.round === 12) { for (const a of this.agents) { a.team = a.team === 'T' ? 'CT' : 'T'; a.money = ECON.start; a.primary = null; a.pistol = a.team === 'T' ? 'p9' : 'usp'; a.armor = 0; a.helmet = false; a.kit = false; a.nades = []; this.scene.remove(a.mesh); a.mesh = soldier(a.team); if (!a.isPlayer) this.scene.add(a.mesh); this.giveAmmo(a, a.pistol); } const s = this.score.T; this.score.T = this.score.CT; this.score.CT = s; this.lossStreak = { T: 0, CT: 0 }; this.roundMsg = 'СМЕНА СТОРОН'; }
        this.round++; this.phase = this.mode === 'comp' ? 'freeze' : 'live'; this.timer = this.mode === 'comp' ? TIMES.freeze : 0; this.bombPos = null; this.bombSite = null; this.droppedBomb = null; this.bombMesh.visible = false; this.plan = Math.random() < 0.5 ? 'A' : 'B';
        this.nades.forEach(n => this.scene.remove(n.mesh)); this.nades = []; this.clouds.forEach(c => this.scene.remove(c.group)); this.clouds = []; this.decals.forEach(d => this.scene.remove(d)); this.decals = [];
        const ts = this.agents.filter(a => a.team === 'T'), cts = this.agents.filter(a => a.team === 'CT');
        [...ts, ...cts].forEach(a => { if (a.dummy) { a.alive = true; a.hp = 100; this.scene.add(a.mesh); return; } const pool = a.team === 'T' ? this.spawnT : this.spawnCT, list = a.team === 'T' ? ts : cts, i = list.indexOf(a); this.spawn(a, pool[i % pool.length].clone().add(new THREE.Vector3((i % 2) * 1.2 - 0.6, 0, 0)));
            a.yaw = a.team === 'T' ? Math.PI : 0; });
        if (this.mode === 'comp') { const carrier = ts.filter(a => !a.dummy)[Math.floor(Math.random() * ts.length)]; ts.forEach(a => a.bomb = a === carrier); cts.forEach((a, i) => a.role = ['A', 'A', 'B', 'B', 'mid'][i]); ts.forEach((a, i) => a.role = i === 4 ? 'lurk' : this.plan); this.agents.filter(a => !a.isPlayer).forEach(a => this.botBuy(a)); }
        if (this.mode === 'dm') this.agents.forEach(a => { this.spawn(a, this.dmSpawns[Math.floor(Math.random() * this.dmSpawns.length)]); a.primary = a.team === 'T' ? 'varyag' : 'strazh'; if (!a.isPlayer && Math.random() < 0.2) a.primary = 'grom'; this.giveAmmo(a, a.primary); a.cur = 'primary'; a.armor = 100; a.helmet = true; });
        if (this.mode === 'practice') { this.player.money = 16000; }
    }
    private spawn(a: Agent, p: THREE.Vector3) { a.pos.copy(p); a.vel.set(0, 0, 0); a.hp = 100; a.alive = true; a.blind = 0; a.reload = 0; a.spray = 0; a.path = []; a.goal = null; a.target = null; a.hold = null; a.heard = null; a.plantT = 0; a.defT = 0; a.cur = a.primary ? 'primary' : 'pistol'; if (!a.isPlayer) { this.scene.add(a.mesh); a.mesh.rotation.set(0, 0, 0); } for (const k in a.ammo) { const g = GUN[k]; a.ammo[k].mag = g.mag; if (this.mode === 'dm') a.ammo[k].res = g.reserve; } }
    // ---------------------------------------------------------------- economy
    canBuy(a: Agent) { if (this.mode === 'practice' || this.mode === 'dm') return true; if (this.phase !== 'freeze' && !(this.phase === 'live' && TIMES.round - this.timer < TIMES.buy)) return false; const sp = a.team === 'T' ? this.spawnT : this.spawnCT; return sp.some(p => p.distanceTo(a.pos) < 14); }
    buy(a: Agent, item: string): boolean {
        const free = this.mode === 'dm' || this.mode === 'practice'; let price = 0; const g = GUN[item];
        if (g) { if (g.side !== 'both' && g.side !== a.team) return false; price = g.price; } else if (item === 'kevlar') price = ECON.kevlar; else if (item === 'helmet') price = a.armor >= 100 ? ECON.helmet : ECON.kevlar + ECON.helmet; else if (item === 'kit') price = a.team === 'CT' && !a.kit ? ECON.kit : 1e9; else if (item in NADES) price = a.nades.length < 4 && !a.nades.includes(item as NadeId) || item === 'flash' && a.nades.filter(n => n === 'flash').length < 2 && a.nades.length < 4 ? NADES[item as NadeId].price : 1e9;
        if (!free && a.money < price) return false; if (!free) a.money -= price;
        if (g) { if (g.slot === 'pistol') a.pistol = item; else a.primary = item; this.giveAmmo(a, item); a.cur = g.slot === 'pistol' ? 'pistol' : 'primary'; a.switchT = 0.5; }
        else if (item === 'kevlar') a.armor = 100; else if (item === 'helmet') { a.armor = 100; a.helmet = true; } else if (item === 'kit') a.kit = true; else a.nades.push(item as NadeId);
        if (a.isPlayer) { this.sfx.o(800, 1200, 0.06, 0.1, 'triangle'); this.buildViewmodel(); } return true;
    }
    private botBuy(a: Agent) {
        const m = a.money, pistolRound = this.round === 1 || this.round === 13; const rifle = a.team === 'T' ? 'varyag' : 'strazh';
        if (pistolRound) { if (Math.random() < 0.5) this.buy(a, 'kevlar'); else this.buy(a, 'p250'); return; }
        if (m >= 4750 + 1000 && Math.random() < 0.25) { this.buy(a, 'grom'); } else if (m >= 2700 + 1000) this.buy(a, rifle); else if (m >= 2300 && this.lossStreak[a.team] >= 2) this.buy(a, 'hornet'); else if (m >= 1500 && this.lossStreak[a.team] >= 3) this.buy(a, 'storm');
        if (a.money >= 1000) this.buy(a, 'helmet'); else if (a.money >= 650) this.buy(a, 'kevlar'); if (a.team === 'CT' && a.money >= 400) this.buy(a, 'kit');
        for (const n of ['smoke', 'flash', 'he', 'molotov'] as NadeId[]) if (a.money >= 600 && Math.random() < 0.6) this.buy(a, n);
    }
    // ---------------------------------------------------------------- loop
    update(dt: number) {
        if (this.paused) return this.render(dt);
        const ph = this.phase; if (this.mode === 'comp') { if (ph === 'freeze') { this.timer -= dt; if (this.timer <= 0) { this.phase = 'live'; this.timer = TIMES.round; this.sfx.o(500, 500, 0.15, 0.12, 'square'); } } else if (ph === 'live') { this.timer -= dt; if (this.timer <= 0) this.endRound('CT', 'Время вышло — победа спецназа'); } else if (ph === 'planted') { this.bombTimer -= dt; this.bombTick(dt); if (this.bombTimer <= 0) this.explodeBomb(); } else if (ph === 'end') { this.timer -= dt; if (this.timer <= 0) this.newRound(); } }
        if (this.mode === 'dm') { this.dmTime -= dt; if (this.dmTime <= 0 || this.agents.some(a => a.kills >= 40)) { this.phase = 'over'; const best = [...this.agents].sort((a, b) => b.kills - a.kills)[0]; this.onOver(best === this.player); } }
        if (this.phase === 'over') return this.render(dt);
        for (const a of this.agents) { if (!a.alive) { if (a.respawn > 0 && (a.respawn -= dt) <= 0) this.spawn(a, this.dmSpawns[Math.floor(Math.random() * this.dmSpawns.length)]); continue; } a.cd -= dt; a.blind = Math.max(0, a.blind - dt); a.switchT -= dt; if (a.reload > 0) { a.reload -= dt; if (a.reload <= 0) this.finishReload(a); } if (performance.now() / 1000 - a.lastShot > 0.35) a.spray = Math.max(0, a.spray - dt * 6);
            if (a.isPlayer) this.playerUpdate(a, dt); else if (!a.dummy) this.botUpdate(a, dt); this.physics(a, dt); this.animate(a, dt); }
        this.updateNades(dt); this.updateClouds(dt); this.fx(dt); this.render(dt);
    }
    // ---------------------------------------------------------------- movement
    private physics(a: Agent, dt: number) {
        const frozen = this.phase === 'freeze'; const g = this.weaponOf(a); const max = (a.crouch ? 1.6 : a.walk ? 2.6 : 5.2) * (g ? g.speed : 1);
        let wx = 0, wz = 0;
        if (a.isPlayer && !frozen) { const k = this.keys; const f = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0), s = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0); const sy = Math.sin(a.yaw), cy = Math.cos(a.yaw); wx = -sy * f + cy * s; wz = -cy * f - sy * s; }
        else if (!a.isPlayer && !frozen && a.goal) { const d = a.goal.clone().sub(a.pos).setY(0); const l = d.length(); if (l > 0.2) { wx = d.x / l; wz = d.z / l; } }
        const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }
        const accel = a.ground ? 10 : 2; a.vel.x += (wx * max - a.vel.x) * Math.min(1, dt * accel); a.vel.z += (wz * max - a.vel.z) * Math.min(1, dt * accel);
        a.vel.y -= 20 * dt; const nx = a.pos.x + a.vel.x * dt, nz = a.pos.z + a.vel.z * dt;
        const blocked = (x: number, z: number) => { for (const [ox, oz] of [[R, 0], [-R, 0], [0, R], [0, -R], [R * 0.7, R * 0.7], [-R * 0.7, R * 0.7], [R * 0.7, -R * 0.7], [-R * 0.7, -R * 0.7]]) if (heightAt(x + ox, z + oz) > a.pos.y + 0.35) return true; return false; };
        if (!blocked(nx, a.pos.z)) a.pos.x = nx; else a.vel.x = 0; if (!blocked(a.pos.x, nz)) a.pos.z = nz; else a.vel.z = 0;
        let floor = 0; for (const [ox, oz] of [[0, 0], [R * 0.6, 0], [-R * 0.6, 0], [0, R * 0.6], [0, -R * 0.6]]) floor = Math.max(floor, heightAt(a.pos.x + ox, a.pos.z + oz) < 6 ? heightAt(a.pos.x + ox, a.pos.z + oz) : 0);
        a.pos.y += a.vel.y * dt; if (a.pos.y <= floor) { if (!a.ground && a.vel.y < -12 && a.isPlayer) this.sfx.n(0.1, 300, 0.3); a.pos.y = floor; a.vel.y = 0; a.ground = true; } else a.ground = a.pos.y - floor < 0.02;
        const spd = Math.hypot(a.vel.x, a.vel.z); a.walkPh += spd * dt * 1.8;
        if (spd > 3.5 && a.ground && !a.crouch && !a.walk) { a.stepT -= dt * spd / 5; if (a.stepT <= 0) { a.stepT = 0.36; this.sound(a.pos, 'step', a); } }
    }
    private playerUpdate(a: Agent, dt: number) {
        const k = this.keys; a.crouch = k.has('ControlLeft') || k.has('KeyC'); a.walk = k.has('ShiftLeft'); if (k.has('Space') && a.ground && this.phase !== 'freeze') { a.vel.y = 6.2; a.ground = false; }
        const g = this.weaponOf(a);
        if (this.mouse.down && this.phase !== 'freeze') { if (a.cur === 'nade') { this.throwNade(a); this.mouse.down = false; } else if (a.cur === 'bomb') { /* plant handled below */ } else if (g && (g.auto || a.spray === 0 || performance.now() / 1000 - a.lastShot > 60 / g.rpm + 0.05)) { this.shoot(a); if (!g.auto) this.mouse.down = false; } }
        // planting / defusing
        const planting = a.bomb && a.cur === 'bomb' && this.mouse.down && this.phase === 'live' && !!siteOf(a.pos.x, a.pos.z) && a.ground;
        if (planting) { a.plantT += dt; a.vel.set(0, a.vel.y, 0); if (a.plantT >= TIMES.plant) this.plant(a); } else a.plantT = 0;
        const defusing = a.team === 'CT' && this.phase === 'planted' && k.has('KeyE') && this.bombPos!.distanceTo(a.pos) < 1.8;
        if (defusing) { a.defT += dt; a.vel.set(0, a.vel.y, 0); if (a.defT >= (a.kit ? TIMES.defuseKit : TIMES.defuse)) this.defuse(a); } else a.defT = 0;
        if (this.droppedBomb && a.team === 'T' && this.droppedBomb.distanceTo(a.pos) < 1.2) { a.bomb = true; this.droppedBomb = null; this.bombMesh.visible = false; }
    }
    weaponOf(a: Agent): Gun | null { return a.cur === 'primary' && a.primary ? GUN[a.primary] : a.cur === 'pistol' && a.pistol ? GUN[a.pistol] : a.cur === 'knife' ? GUN.knife : null; }
    select(a: Agent, slot: Agent['cur']) { if (slot === 'primary' && !a.primary || slot === 'pistol' && !a.pistol || slot === 'nade' && !a.nades.length || slot === 'bomb' && !a.bomb) return; if (slot === 'nade' && a.cur === 'nade') a.nadeSel = (a.nadeSel + 1) % a.nades.length; a.cur = slot; a.reload = 0; a.switchT = 0.4; this.scoped = false; if (a.isPlayer) this.buildViewmodel(); }
    startReload(a: Agent) { const g = this.weaponOf(a); if (!g || g.slot === 'knife' || a.reload > 0) return; const am = a.ammo[g.id]; if (am.mag >= g.mag || am.res <= 0) return; a.reload = g.reload; this.scoped = false; if (a.isPlayer) { this.sfx.n(0.08, 2000, 0.2, 'bandpass'); this.sfx.n(0.08, 1500, 0.2, 'bandpass', 0, 1, g.reload * 0.7); } }
    private finishReload(a: Agent) { const g = this.weaponOf(a); if (!g || g.slot === 'knife') return; const am = a.ammo[g.id]; const n = Math.min(g.mag - am.mag, am.res); am.mag += n; am.res -= n; }
    // ---------------------------------------------------------------- shooting
    private eye(a: Agent) { return new THREE.Vector3(a.pos.x, a.pos.y + (a.crouch ? CROUCH_EYE : EYE), a.pos.z); }
    private lookDir(yaw: number, pitch: number) { return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }
    shoot(a: Agent) {
        const g = this.weaponOf(a); if (!g || a.cd > 0 || a.reload > 0 || a.switchT > 0 || a.blind > 2.2 && !a.isPlayer) return; a.cd = 60 / g.rpm;
        if (g.slot === 'knife') { const o = this.eye(a), d = this.lookDir(a.yaw, a.pitch); for (const e of this.agents) if (e.alive && e.team !== a.team && this.eye(e).distanceTo(o.clone().addScaledVector(d, 1)) < 1.3) { const behind = Math.cos(e.yaw - a.yaw) > 0.5; this.damage(e, a, behind ? 180 : 40, 'chest', g); } if (a.isPlayer) this.sfx.n(0.15, 3000, 0.2, 'highpass'); return; }
        const am = a.ammo[g.id]; if (am.mag <= 0) { this.startReload(a); if (a.isPlayer) this.sfx.o(1200, 1200, 0.03, 0.1, 'square'); return; } am.mag--; a.lastShot = performance.now() / 1000;
        const moving = Math.hypot(a.vel.x, a.vel.z), air = !a.ground;
        let spread = g.spread + (moving > 1.5 ? g.moveSpread * Math.min(1, moving / 5) : 0) + (air ? 0.15 : 0) + a.spray * g.recoil * 0.35; if (a.crouch) spread *= 0.75; if (g.scope && !(a.isPlayer ? this.scoped : true)) spread += 0.08;
        // recoil pattern: climbs up then sways side to side
        const s = a.spray, py = Math.min(s, 9) * g.recoil * 0.8, px = s > 6 ? Math.sin(s * 0.55) * g.recoil * 1.6 : 0;
        if (a.isPlayer) { a.pitch += g.recoil * (s < 9 ? 0.55 : 0.15); a.yaw += (s > 6 ? Math.sin(s * 0.55) * g.recoil * 0.5 : 0); this.kick = 1; this.muzzle.intensity = 3; this.flashFx(); }
        a.spray = Math.min(30, a.spray + 1);
        const o = this.eye(a); const n = g.pellets || 1;
        for (let i = 0; i < n; i++) { const yaw = a.yaw - px * 0.5 + (Math.random() - 0.5) * spread, pitch = a.pitch + (a.isPlayer ? 0 : py * 0.4) + (Math.random() - 0.5) * spread * 0.8; const d = this.lookDir(yaw, pitch); this.fireRay(a, o, d, g, i === 0); }
        const pan = this.panOf(a.pos), dist = a.pos.distanceTo(this.camera.position); this.sfx.gun(g.sound, a.isPlayer ? 0.9 : Math.min(0.8, 25 / (dist + 5)), a.isPlayer ? 0 : pan);
        for (const b of this.agents) if (!b.isPlayer && b.alive && b.team !== a.team && b.pos.distanceTo(a.pos) < 45) b.heard = a.pos.clone();
        if (am.mag <= 0 && a.isPlayer) setTimeout(() => this.startReload(a), 200);
    }
    private fireRay(a: Agent, o: THREE.Vector3, d: THREE.Vector3, g: Gun, tracer: boolean) {
        const wall = rayHit(o, d, g.range); let best: { e: Agent; t: number; zone: string } | null = null;
        for (const e of this.agents) { if (!e.alive || e.team === a.team) continue; const base = e.pos.y, cr = e.crouch;
            const zones: [string, number, number][] = [['head', (cr ? 1.2 : 1.62), 0.15], ['chest', (cr ? 0.95 : 1.3), 0.27], ['stomach', (cr ? 0.7 : 1.0), 0.25], ['legs', (cr ? 0.35 : 0.5), 0.26]];
            for (const [z, h, r] of zones) { const c = new THREE.Vector3(e.pos.x, base + h, e.pos.z), t = c.clone().sub(o).dot(d); if (t < 0 || t > wall) continue; if (o.clone().addScaledVector(d, t).distanceTo(c) < r && (!best || t < best.t)) best = { e, t, zone: z }; } }
        const end = o.clone().addScaledVector(d, best ? best.t : wall);
        if (tracer && (a.isPlayer || Math.random() < 0.5)) this.tracer(a.isPlayer ? this.vmMuzzleWorld() : o.clone().add(new THREE.Vector3(0, -0.15, 0)), end);
        if (best) { const falloff = Math.pow(0.98, best.t / 10); this.damage(best.e, a, g.dmg * falloff, best.zone, g); this.spark(end, '#a01010', 6); }
        else if (wall < g.range) { this.spark(end, '#c8b090', 4); this.decal(end, d); }
    }
    damage(v: Agent, a: Agent | null, dmg: number, zone: string, g: Gun | null) {
        if (!v.alive) return; const mult = zone === 'head' ? (g?.head ?? 4) : zone === 'stomach' ? 1.25 : zone === 'legs' ? 0.75 : 1; let d = dmg * mult;
        const armored = v.armor > 0 && zone !== 'legs' && (zone !== 'head' || v.helmet); if (armored && g) { const hp = d * g.pen; v.armor = Math.max(0, v.armor - (d - hp) * 0.5); d = hp; }
        d = Math.round(d); v.hp -= d; if (a) v.dmgBy.set(a.id, (v.dmgBy.get(a.id) || 0) + d);
        if (v.isPlayer && a) { const ang = Math.atan2(a.pos.x - v.pos.x, a.pos.z - v.pos.z); this.hurtDir.push({ a: ang, t: 1 }); this.sfx.n(0.1, 600, 0.4); } if (a?.isPlayer) { this.hitMark = zone === 'head' ? 0.3 : 0.15; this.sfx.o(zone === 'head' ? 1800 : 900, 600, 0.05, 0.15, 'square'); }
        if (!v.isPlayer && a) { v.heard = a.pos.clone(); if (!v.target) v.target = a; }
        if (v.hp <= 0) this.kill(v, a, zone === 'head', g);
    }
    private kill(v: Agent, a: Agent | null, hs: boolean, g: Gun | null) {
        v.alive = false; v.hp = 0; v.deaths++; v.reload = 0; v.plantT = 0; v.defT = 0;
        if (a && a !== v) { if (a.team !== v.team) { a.kills++; a.money = Math.min(ECON.max, a.money + (g?.reward ?? 300)); } } for (const [id, d] of v.dmgBy) if (d >= 40 && id !== a?.id) { const as = this.agents.find(x => x.id === id); if (as) as.assists++; } v.dmgBy.clear();
        this.feed.unshift({ k: a ? a.name : 'мир', v: v.name, w: g?.name || 'взрыв', hs, kt: a?.team || 'T', vt: v.team, t: 6 }); this.feed.length = Math.min(this.feed.length, 6);
        if (v.bomb) { v.bomb = false; this.droppedBomb = v.pos.clone(); this.bombMesh.position.copy(this.droppedBomb); this.bombMesh.visible = true; }
        if (!v.isPlayer) { v.mesh.rotation.x = -Math.PI / 2; v.mesh.position.y = v.pos.y + 0.25; } if (v.primary && this.mode === 'comp') { v.primary = null; }
        if (v.isPlayer) { this.scoped = false; this.spectate = 0; }
        if (this.mode === 'dm') v.respawn = 1.6; else if (this.mode === 'practice') { v.respawn = 0; setTimeout(() => { if (v.dummy) { v.alive = true; v.hp = 100; v.mesh.rotation.x = 0; v.mesh.position.y = 0; } }, 1500); }
        else this.checkWin();
    }
    private checkWin() { if (this.phase !== 'live' && this.phase !== 'planted') return; const aliveT = this.agents.some(a => a.alive && a.team === 'T'), aliveCT = this.agents.some(a => a.alive && a.team === 'CT');
        if (!aliveCT) this.endRound('T', 'Террористы победили'); else if (!aliveT && this.phase === 'live') this.endRound('CT', 'Спецназ победил'); }
    endRound(w: Team, msg: string, bomb = false) {
        if (this.phase === 'end' || this.phase === 'over') return; this.phase = 'end'; this.timer = TIMES.end; this.score[w]++; const l: Team = w === 'T' ? 'CT' : 'T';
        this.lossStreak[w] = 0; this.lossStreak[l] = Math.min(4, this.lossStreak[l] + 1);
        for (const a of this.agents) a.money = Math.min(ECON.max, a.money + (a.team === w ? (bomb ? ECON.winBomb : ECON.win) : Math.min(ECON.lossMax, ECON.lossBase + ECON.lossStep * (this.lossStreak[l] - 1))));
        const mvp = this.agents.filter(a => a.team === w).sort((a, b) => b.kills - a.kills)[0]; if (mvp) mvp.mvp++;
        this.roundMsg = msg; this.onRoundEnd(msg); this.sfx.o(w === this.player.team ? 600 : 300, w === this.player.team ? 900 : 200, 0.6, 0.15, 'triangle');
        if (this.score[w] >= 13) { this.phase = 'over'; this.onOver(w === this.player.team); } else if (this.score.T === 12 && this.score.CT === 12) { this.phase = 'over'; this.onOver(null); }
    }
    private plant(a: Agent) { a.bomb = false; a.plantT = 0; this.phase = 'planted'; this.bombTimer = TIMES.bomb; this.bombPos = a.pos.clone(); this.bombSite = siteOf(a.pos.x, a.pos.z); this.bombMesh.position.copy(this.bombPos); this.bombMesh.visible = true; a.money += ECON.plant; this.roundMsg = `Бомба заложена на точке ${this.bombSite}`; this.feed.unshift({ k: a.name, v: 'бомба заложена', w: '💣', hs: false, kt: 'T', vt: 'T', t: 5 }); this.sfx.o(900, 900, 0.3, 0.2, 'square'); a.cur = a.primary ? 'primary' : 'pistol'; if (a.isPlayer) this.buildViewmodel(); }
    private defuse(a: Agent) { a.defT = 0; this.bombMesh.visible = false; this.feed.unshift({ k: a.name, v: 'бомба обезврежена', w: '✂', hs: false, kt: 'CT', vt: 'CT', t: 5 }); a.money += 300; this.phase = 'live'; this.endRound('CT', 'Бомба обезврежена — победа спецназа'); }
    private bombTick(dt: number) { const t = this.bombTimer, period = t > 20 ? 1 : t > 10 ? 0.5 : t > 3 ? 0.25 : 0.1; const led = this.bombMesh.userData.led as THREE.Mesh; const ph = (t % period) / period; led.visible = ph > 0.5; if (Math.floor((t + dt) / period) !== Math.floor(t / period)) this.sfx.o(2200, 2200, 0.08, Math.min(0.25, 6 / (this.bombPos!.distanceTo(this.camera.position) + 2)), 'square', this.panOf(this.bombPos!)); }
    private explodeBomb() { const p = this.bombPos!; this.explosion(p, 3); for (const a of this.agents) if (a.alive) { const d = a.pos.distanceTo(p); if (d < 22) this.damage(a, null, 500 * (1 - d / 22) ** 1.5, 'chest', null); } this.bombMesh.visible = false; this.phase = 'live'; this.endRound('T', 'Бомба взорвалась — победа террористов', true); }
    // ---------------------------------------------------------------- grenades
    throwNade(a: Agent, dir?: THREE.Vector3, power = 1) {
        if (!a.nades.length) return; const kind = a.nades.splice(a.nadeSel % a.nades.length, 1)[0]; a.nadeSel = 0; const d = dir || this.lookDir(a.yaw, a.pitch + 0.12); const o = this.eye(a).addScaledVector(d, 0.5);
        const col = { he: '#3a4a2a', flash: '#aaaaaa', smoke: '#5a6a5a', molotov: '#8a5a2a' }[kind]; const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshStandardMaterial({ color: col })); m.position.copy(o); this.scene.add(m);
        this.nades.push({ kind, pos: o, vel: d.multiplyScalar(17 * power).add(a.vel.clone().multiplyScalar(0.5)), t: 0, owner: a, mesh: m }); if (!a.nades.length && a.cur === 'nade') a.cur = a.primary ? 'primary' : 'pistol'; if (a.isPlayer) { this.sfx.n(0.15, 1200, 0.15, 'bandpass'); this.buildViewmodel(); }
    }
    private updateNades(dt: number) {
        for (let i = this.nades.length - 1; i >= 0; i--) { const n = this.nades[i]; n.t += dt; n.vel.y -= 16 * dt; const np = n.pos.clone().addScaledVector(n.vel, dt);
            if (heightAt(np.x, n.pos.z) > n.pos.y) { n.vel.x *= -0.45; np.x = n.pos.x; } if (heightAt(n.pos.x, np.z) > n.pos.y) { n.vel.z *= -0.45; np.z = n.pos.z; }
            const fl = heightAt(np.x, np.z) < 6 ? heightAt(np.x, np.z) : 0; if (np.y < fl + 0.08) { np.y = fl + 0.08; if (n.kind === 'molotov' && n.t > 0.2) { n.t = 99; } n.vel.y *= -0.4; n.vel.x *= 0.6; n.vel.z *= 0.6; if (Math.abs(n.vel.y) > 1) this.sound(np, 'bounce'); }
            n.pos.copy(np); n.mesh.position.copy(np);
            const fuse = n.kind === 'molotov' ? (n.t >= 99 ? 0 : 2.2) : n.kind === 'smoke' ? 1.6 : 1.6;
            if (n.t >= fuse) { this.detonate(n); this.scene.remove(n.mesh); this.nades.splice(i, 1); } }
    }
    private detonate(n: Nade) {
        const p = n.pos;
        if (n.kind === 'he') { this.explosion(p, 1); for (const a of this.agents) if (a.alive) { const d = a.pos.distanceTo(p); if (d < 8 && los(p.clone().setY(p.y + 0.3), this.eye(a))) this.damage(a, n.owner, 100 * (1 - d / 8), 'chest', null); } }
        if (n.kind === 'flash') { this.sfx.o(3000, 2800, 1.5, Math.min(0.4, 12 / (p.distanceTo(this.camera.position) + 3)), 'sine'); const fl = new THREE.PointLight('#ffffff', 80, 30); fl.position.copy(p); this.scene.add(fl); setTimeout(() => this.scene.remove(fl), 120);
            for (const a of this.agents) if (a.alive) { const e = this.eye(a); if (!los(p, e) || this.smokeBlocks(p, e)) continue; const d = e.distanceTo(p); if (d > 30) continue; const to = p.clone().sub(e).normalize(), facing = this.lookDir(a.yaw, a.pitch).dot(to); const s = Math.max(0, (facing + 0.3) / 1.3) * (1 - d / 30); const t = 0.4 + s * 4; a.blind = Math.max(a.blind, t); if (a.isPlayer) this.flashT = Math.max(this.flashT, t); } }
        if (n.kind === 'smoke' || n.kind === 'molotov') { const kind = n.kind === 'smoke' ? 'smoke' : 'fire'; if (kind === 'fire' && this.clouds.some(c => c.kind === 'smoke' && c.pos.distanceTo(p) < c.r)) return;
            const g = new THREE.Group(); g.position.copy(p).setY(heightAt(p.x, p.z) < 6 ? heightAt(p.x, p.z) : 0); const mat = new THREE.SpriteMaterial({ map: this.puff(), color: kind === 'smoke' ? '#c8c8c0' : '#ff8a30', transparent: true, opacity: kind === 'smoke' ? 0.92 : 0.8, depthWrite: false, blending: kind === 'fire' ? THREE.AdditiveBlending : THREE.NormalBlending });
            for (let i = 0; i < (kind === 'smoke' ? 26 : 16); i++) { const s = new THREE.Sprite(mat); const a = Math.random() * 6.28, r = Math.random() * (kind === 'smoke' ? 3.6 : 2.6); s.position.set(Math.cos(a) * r, kind === 'smoke' ? 0.6 + Math.random() * 2.6 : 0.3 + Math.random() * 0.6, Math.sin(a) * r); s.scale.setScalar(kind === 'smoke' ? 3.2 + Math.random() * 1.5 : 1.2 + Math.random()); s.userData.ph = Math.random() * 6; g.add(s); }
            if (kind === 'fire') { const l = new THREE.PointLight('#ff7a2a', 8, 10); l.position.y = 1; g.add(l); this.clouds = this.clouds.filter(c => { if (c.kind === 'fire' && c.pos.distanceTo(p) < 4) { this.scene.remove(c.group); return false; } return true; }); }
            if (kind === 'smoke') this.clouds = this.clouds.filter(c => { if (c.kind === 'fire' && c.pos.distanceTo(p) < 4.5) { this.scene.remove(c.group); return false; } return true; });
            this.scene.add(g); this.clouds.push({ kind, pos: g.position.clone(), t: kind === 'smoke' ? 18 : 7, r: kind === 'smoke' ? 4.3 : 3, group: g, owner: n.owner }); this.sfx.n(kind === 'smoke' ? 1.2 : 0.8, kind === 'smoke' ? 600 : 1500, 0.2, 'bandpass', this.panOf(p)); }
    }
    private puffTex: THREE.Texture | null = null;
    private puff() { if (this.puffTex) return this.puffTex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); this.puffTex = new THREE.CanvasTexture(c); return this.puffTex; }
    private updateClouds(dt: number) { for (let i = this.clouds.length - 1; i >= 0; i--) { const c = this.clouds[i]; c.t -= dt; c.group.children.forEach(s => { if ((s as THREE.Sprite).isSprite) { s.userData.ph += dt; s.position.y += Math.sin(s.userData.ph) * dt * 0.1; ((s as THREE.Sprite).material as THREE.SpriteMaterial).opacity = Math.min(c.kind === 'smoke' ? 0.92 : 0.8, c.t / 2); } });
        if (c.kind === 'fire') for (const a of this.agents) if (a.alive && a.pos.distanceTo(c.pos) < c.r && a.pos.y < c.pos.y + 1) { if (Math.random() < dt * 4) this.damage(a, c.owner || null, 9, 'legs', null); }
        if (c.t <= 0) { this.scene.remove(c.group); this.clouds.splice(i, 1); } } }
    smokeBlocks(a: THREE.Vector3, b: THREE.Vector3) { for (const c of this.clouds) { if (c.kind !== 'smoke' || c.t < 1) continue; const cc = c.pos.clone().setY(c.pos.y + 1.5); const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, cc.clone().sub(a).dot(ab) / ab.lengthSq())); if (a.clone().addScaledVector(ab, t).distanceTo(cc) < c.r) return true; } return false; }
    // ---------------------------------------------------------------- bots
    canSee(a: Agent, b: Agent) { if (!b.alive || a.blind > 0.6) return false; const ea = this.eye(a), eb = this.eye(b).add(new THREE.Vector3(0, -0.2, 0)); const d = ea.distanceTo(eb); if (d > 75) return false; const dir = eb.clone().sub(ea).normalize(); const f = this.lookDir(a.yaw, 0); if (d > 3 && f.x * dir.x + f.z * dir.z < Math.cos(1.05)) return false; return los(ea, eb) && !this.smokeBlocks(ea, eb); }
    private botUpdate(a: Agent, dt: number) {
        const frozen = this.phase === 'freeze'; a.crouch = false; a.walk = false; if (frozen) { a.goal = null; return; }
        if ((a.think -= dt) <= 0) { a.think = 0.2; const vis = this.agents.filter(e => e.team !== a.team && this.canSee(a, e)).sort((x, y) => x.pos.distanceTo(a.pos) - y.pos.distanceTo(a.pos)); const t = vis[0] || null; if (t && t !== a.target) { a.react = [0.55, 0.38, 0.25, 0.16][this.settings.diff] ?? 0.35; a.target = t; } else if (!t && a.target && !this.canSee(a, a.target)) { a.heard = a.target.pos.clone(); a.target = null; } if (a.target && !a.target.alive) a.target = null; }
        const g = this.weaponOf(a);
        if (a.target) {
            const t = a.target, te = this.eye(t), my = this.eye(a), head = Math.random() < 0.35 + this.settings.diff * 0.12; const aim = te.clone().add(new THREE.Vector3(0, head ? 0 : -0.35, 0));
            const want = aim.clone().sub(my), wyaw = Math.atan2(-want.x, -want.z), wp = Math.atan2(want.y, Math.hypot(want.x, want.z)); let dy = wyaw - a.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283;
            const turn = Math.min(1, dt * (6 + this.settings.diff * 3)); a.yaw += dy * turn; a.pitch += (wp - a.pitch) * turn;
            const dist = my.distanceTo(te); a.react -= dt; a.goal = null;
            if (g && g.slot !== 'knife' && a.ammo[g.id]?.mag === 0) { if (a.ammo[g.id].res > 0) this.startReload(a); else this.select(a, a.cur === 'primary' ? 'pistol' : 'knife'); }
            if (dist > 8 && (g?.id === 'grom' || g?.id === 'pchela')) a.crouch = false; else if (Math.random() < dt * 0.6) a.strafe *= -1;
            if (dist < 30 && g?.slot !== 'sniper') { const side = new THREE.Vector3(Math.cos(a.yaw), 0, -Math.sin(a.yaw)).multiplyScalar(a.strafe * 1.5); a.goal = a.pos.clone().add(side); a.walk = true; } if (dist > 25 && Math.random() < 0.3) a.crouch = true;
            if (a.react <= 0 && Math.abs(dy) < 0.12 && g) { const err = a.aimErr * (1 + (a.blind > 0 ? 3 : 0)); const sy = a.yaw, sp = a.pitch; a.yaw += (Math.random() - 0.5) * err; a.pitch += (Math.random() - 0.5) * err; const burst = dist > 25 ? 3 : dist > 12 ? 6 : 30; if (a.spray < burst || performance.now() / 1000 - a.lastShot > 0.4) this.shoot(a); a.yaw = sy; a.pitch = sp; }
            if (a.nades.includes('flash') && a.nadeT <= 0 && dist > 10 && Math.random() < dt * 0.15) { a.nadeSel = a.nades.indexOf('flash'); a.nadeT = 8; this.throwNade(a, te.clone().sub(my).normalize().add(new THREE.Vector3(0, 0.25, 0)).normalize(), Math.min(1, dist / 20)); }
            if (a.nades.includes('he') && a.nadeT <= 0 && dist > 8 && dist < 22 && Math.random() < dt * 0.2) { a.nadeSel = a.nades.indexOf('he'); a.nadeT = 8; this.throwNade(a, te.clone().sub(my).normalize().add(new THREE.Vector3(0, 0.3, 0)).normalize(), dist / 22); }
            a.nadeT -= dt; return;
        }
        a.nadeT -= dt; if (g && g.slot !== 'knife' && a.ammo[g.id] && a.ammo[g.id].mag < g.mag * 0.4 && a.ammo[g.id].res > 0) this.startReload(a); if (a.cur !== 'primary' && a.primary) this.select(a, 'primary');
        // objectives
        let dest: THREE.Vector3 | null = null;
        if (this.mode === 'dm') dest = a.heard || this.dmSpawns[(a.id * 7 + Math.floor(this.dmTime / 10)) % this.dmSpawns.length];
        else if (this.mode === 'comp') {
            const siteCells = (s: string) => cells(s === 'A' ? 'a' : 'b'), centre = (s: string) => { const cs = siteCells(s); return cs[(a.id * 5) % cs.length]; };
            if (a.team === 'T') {
                if (this.phase === 'planted') dest = this.bombPos!.clone().add(new THREE.Vector3(Math.sin(a.id) * 5, 0, Math.cos(a.id) * 5));
                else if (this.droppedBomb) dest = this.droppedBomb.clone();
                else if (a.bomb) { dest = centre(this.plan); if (siteOf(a.pos.x, a.pos.z) === this.plan || (siteOf(a.pos.x, a.pos.z) && TIMES.round - this.timer > 40)) { a.goal = null; a.plantT += dt; if (a.plantT >= TIMES.plant) this.plant(a); return; } }
                else dest = a.role === 'lurk' && this.timer > 70 ? cells('.')[(a.id * 13) % 200] : centre(this.plan);
                if (!a.bomb && a.nades.includes('smoke') && a.nadeT <= 0 && dest && a.pos.distanceTo(dest) < 22 && a.pos.distanceTo(dest) > 10) { a.nadeSel = a.nades.indexOf('smoke'); a.nadeT = 10; const d = dest.clone().sub(this.eye(a)); const dist = d.length(); this.throwNade(a, d.normalize().add(new THREE.Vector3(0, 0.45, 0)).normalize(), Math.min(1, dist / 22)); }
            } else {
                if (this.phase === 'planted') { dest = this.bombPos!.clone(); if (a.pos.distanceTo(this.bombPos!) < 1.6) { a.goal = null; a.crouch = true; a.defT += dt; if (a.defT >= (a.kit ? TIMES.defuseKit : TIMES.defuse)) this.defuse(a); return; } }
                else dest = a.role === 'mid' ? new THREE.Vector3(20 * CELL / 4 * 4 / 4 + 60, 0, 30) : centre(a.role);
            }
            if (a.heard && a.pos.distanceTo(a.heard) < 30 && this.phase !== 'planted' && !a.bomb) dest = a.heard;
        }
        if (dest) { if (!a.path.length || !a.hold || a.hold.distanceTo(dest) > 2) { a.path = path(a.pos, dest); a.hold = dest.clone(); } while (a.path.length && a.path[0].distanceTo(a.pos.clone().setY(0)) < 0.8) a.path.shift(); a.goal = a.path[0] || null;
            if (!a.goal && a.heard && a.pos.distanceTo(a.heard) < 2) a.heard = null;
            if (a.goal) { const d = a.goal.clone().sub(a.pos); const wy = Math.atan2(-d.x, -d.z); let dy = wy - a.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; a.yaw += dy * Math.min(1, dt * 5); a.pitch *= 0.9; }
            else { a.yaw += Math.sin(performance.now() / 1500 + a.id) * dt * 0.6; } }
    }
    // ---------------------------------------------------------------- visuals
    private animate(a: Agent, dt: number) { if (a.isPlayer) return; const m = a.mesh, u = m.userData as any; m.position.set(a.pos.x, a.pos.y, a.pos.z); m.rotation.y = a.yaw + Math.PI; const spd = Math.hypot(a.vel.x, a.vel.z);
        u.legs.forEach((l: THREE.Object3D, i: number) => l.rotation.x = Math.sin(a.walkPh * 2.2 + i * Math.PI) * Math.min(0.7, spd * 0.15)); u.torso.position.y = a.crouch ? 0.6 : 0.95; u.legs.forEach((l: THREE.Object3D) => { l.scale.y = a.crouch ? 0.65 : 1; l.position.y = a.crouch ? 0.62 : 0.95; }); u.arms.rotation.x = -a.pitch; void dt; }
    buildViewmodel() {
        const vm = this.vmGun; while (vm.children.length) vm.remove(vm.children[0]); const a = this.player; if (!a) return; const g = this.weaponOf(a);
        const mat = (c: string, m = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: m }); const B = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); vm.add(o); return o; };
        const skin = mat(a.team === 'T' ? '#7a6448' : '#2a3448', 0.1), glove = mat('#1a1a1a', 0.1);
        if (a.cur === 'knife') { B(0.03, 0.04, 0.3, mat('#ccc', 0.9), 0.2, -0.2, -0.45); B(0.04, 0.05, 0.12, mat('#222'), 0.2, -0.2, -0.27); B(0.08, 0.08, 0.3, skin, 0.22, -0.26, -0.15); }
        else if (a.cur === 'nade' || a.cur === 'bomb') { const s = new THREE.Mesh(a.cur === 'bomb' ? new THREE.BoxGeometry(0.2, 0.08, 0.15) : new THREE.SphereGeometry(0.06, 10, 8), mat(a.cur === 'bomb' ? '#3a3a2a' : '#4a5a3a')); s.position.set(0.2, -0.22, -0.4); vm.add(s); B(0.08, 0.08, 0.3, skin, 0.22, -0.28, -0.2); }
        else if (g) { const long = g.slot === 'rifle' || g.slot === 'sniper' || g.slot === 'heavy' || g.slot === 'smg', L = g.slot === 'sniper' ? 0.95 : long ? 0.75 : 0.32, body = mat(g.color);
            B(0.06, 0.09, L, body, 0.18, -0.2, -0.3 - L / 2 + 0.15); B(0.035, 0.035, 0.25, mat('#111', 0.9), 0.18, -0.18, -0.3 - L + 0.05); B(0.05, 0.13, 0.06, body, 0.18, -0.29, -0.25);
            if (long) { B(0.05, 0.12, 0.05, mat('#222'), 0.18, -0.29, -0.45); B(0.06, 0.08, 0.2, body, 0.18, -0.22, -0.05); } if (g.scope) { const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10).rotateX(Math.PI / 2), mat('#111', 0.8)); sc.position.set(0.18, -0.12, -0.4); vm.add(sc); }
            B(0.07, 0.07, 0.3, skin, 0.22, -0.3, -0.12); B(0.06, 0.06, 0.08, glove, 0.19, -0.29, -0.26); if (long) { B(0.07, 0.07, 0.35, skin, 0.08, -0.3, -0.35); B(0.06, 0.06, 0.08, glove, 0.15, -0.26, -0.52); } }
        this.muzzle.position.set(0.18, -0.18, g?.slot === 'sniper' ? -1.3 : g && g.slot !== 'pistol' ? -1.1 : -0.7);
    }
    private vmMuzzleWorld() { const v = new THREE.Vector3(); this.muzzle.getWorldPosition(v); return v; }
    private flashFx() { }
    private tracer(a: THREE.Vector3, b: THREE.Vector3) { const g = new THREE.BufferGeometry().setFromPoints([a, b]); const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ffe0a0', transparent: true, opacity: 0.8 })); this.scene.add(m); this.tracers.push({ m, t: 0.06 }); }
    private spark(p: THREE.Vector3, c: string, n: number) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: c })); m.position.copy(p); this.scene.add(m); this.sparks.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3), t: 0.4 }); } }
    private decal(p: THREE.Vector3, d: THREE.Vector3) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.06, 8), new THREE.MeshBasicMaterial({ color: '#2a2018', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.copy(p).addScaledVector(d, -0.02); m.lookAt(p.clone().sub(d)); this.scene.add(m); this.decals.push(m); if (this.decals.length > 120) this.scene.remove(this.decals.shift()!); }
    explosion(p: THREE.Vector3, size: number) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffb050', transparent: true, opacity: 0.9 })); m.position.copy(p); this.scene.add(m); this.sparks.push({ m, v: new THREE.Vector3(0, 0, 0), t: -0.5 * size }); const l = new THREE.PointLight('#ffa040', 60 * size, 25); l.position.copy(p).setY(p.y + 1); this.scene.add(l); setTimeout(() => this.scene.remove(l), 150); this.spark(p, '#ffc070', 20); this.sfx.o(80, 30, 0.8, Math.min(0.8, 30 / (p.distanceTo(this.camera.position) + 5)), 'sine', this.panOf(p)); this.sfx.n(0.6, 500, Math.min(0.7, 30 / (p.distanceTo(this.camera.position) + 5)), 'lowpass', this.panOf(p)); if (p.distanceTo(this.player.pos) < 15) this.kick = 2; }
    private fx(dt: number) { for (let i = this.tracers.length - 1; i >= 0; i--) { const t = this.tracers[i]; t.t -= dt; if (t.t <= 0) { this.scene.remove(t.m); t.m.geometry.dispose(); this.tracers.splice(i, 1); } }
        for (let i = this.sparks.length - 1; i >= 0; i--) { const s = this.sparks[i]; if (s.t < 0) { s.t += dt; const k = 1 + (0.5 + s.t) * 8; s.m.scale.setScalar(k); (s.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, -s.t * 2); if (s.t >= 0) { this.scene.remove(s.m); this.sparks.splice(i, 1); } continue; } s.t -= dt; s.v.y -= 10 * dt; s.m.position.addScaledVector(s.v, dt); if (s.t <= 0) { this.scene.remove(s.m); this.sparks.splice(i, 1); } }
        this.flashT = Math.max(0, this.flashT - dt); this.hitMark = Math.max(0, this.hitMark - dt); this.hurtDir.forEach(h => h.t -= dt); this.hurtDir = this.hurtDir.filter(h => h.t > 0); this.feed.forEach(f => f.t -= dt); this.feed = this.feed.filter(f => f.t > 0); this.muzzle.intensity = Math.max(0, this.muzzle.intensity - dt * 40); }
    sound(p: THREE.Vector3, kind: string, src?: Agent) { const d = p.distanceTo(this.camera.position); if (kind === 'step') { if (d < 28) this.sfx.n(0.06, 400, Math.min(0.35, 4 / (d + 1)), 'lowpass', this.panOf(p)); for (const b of this.agents) if (!b.isPlayer && b.alive && (!src || b.team !== src.team) && b.pos.distanceTo(p) < 20 && b.pos.distanceTo(p) > 0.5) b.heard = b.heard || p.clone(); } else this.sfx.n(0.05, 2500, Math.min(0.2, 3 / (d + 1)), 'bandpass', this.panOf(p)); }
    private panOf(p: THREE.Vector3) { const v = p.clone().applyMatrix4(this.camera.matrixWorldInverse); return Math.max(-1, Math.min(1, v.x / (Math.abs(v.z) + 2))); }
    spectateTarget(): Agent { const P = this.player; if (P.alive) return P; const mates = this.agents.filter(a => a.alive && a.team === P.team && !a.isPlayer); return mates[this.spectate % Math.max(1, mates.length)] || P; }
    render(dt: number) {
        const v = this.spectateTarget(), c = this.camera; c.fov = this.scoped ? 22 : this.settings.fov; c.updateProjectionMatrix();
        const e = this.eye(v); this.bob += Math.hypot(v.vel.x, v.vel.z) * dt * 1.6; c.position.copy(e).add(new THREE.Vector3(0, v.isPlayer && v.ground ? Math.sin(this.bob * 2) * 0.02 : 0, 0)); c.rotation.set(v.pitch, v.yaw, 0, 'YXZ');
        this.kick = Math.max(0, this.kick - dt * 8); this.vm.visible = v.isPlayer && v.alive && !this.scoped; const P = this.player; const rl = P.reload > 0 ? Math.sin(Math.min(1, P.reload) * Math.PI) * 0.3 : 0, sw = Math.max(0, P.switchT) * 0.6;
        this.vm.position.set(Math.sin(this.bob) * 0.012, -Math.abs(Math.cos(this.bob)) * 0.012 - rl * 0.3 - sw, this.kick * 0.05); this.vm.rotation.set(this.kick * 0.06 + rl, 0, 0);
        this.renderer.render(this.scene, c);
    }
}
