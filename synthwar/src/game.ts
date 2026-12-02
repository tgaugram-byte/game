import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { WEAPONS, W_BY, HEROES, BOTS, WeaponDef, HeroDef, BotDef } from './data';
import { heroModel, botModel, coreModel, Rig } from './models';

/** SYNTHWAR engine: arena, units, weapons, AI, modes, effects, procedural audio. */
export interface Unit { id: number; team: number; kind: 'hero' | 'bot' | 'minion'; name: string; hero?: HeroDef; bot?: BotDef; mtype?: string; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; hp: number; max: number; sh: number; shMax: number; shT: number; speed: number; r: number; rig: Rig;
    weapons: string[]; wi: number; mag: Record<string, number>; reload: number; cd: number; spin: number; alive: boolean; respawn: number; kills: number; deaths: number; isPlayer: boolean; target: Unit | Core | null; think: number; strafe: number;
    abilityCd: number; dashCd: number; grenades: number; shieldT: number; boostT: number; cloakT: number; stun: number; charge: number; walk: number; guardPos?: THREE.Vector3; life?: number; dmgMul: number; lastHit: number }
export interface Core { team: number; pos: THREE.Vector3; hp: number; max: number; mesh: THREE.Group; r: number; isCore: true; cd: number }
interface Proj { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; dmg: number; team: number; owner: Unit | null; kind: string; life: number; splash: number; color: number; r: number }
interface Box { x0: number; x1: number; z0: number; z1: number; h: number }
const HALF = 60;
class Sfx { c: AudioContext | null = null; m!: GainNode; nb!: AudioBuffer; vol = 0.7; mus = 0;
    init() { if (this.c) { this.c.resume(); return; } try { this.c = new AudioContext(); } catch { return; } this.m = this.c.createGain(); this.m.gain.value = this.vol; this.m.connect(this.c.destination); this.nb = this.c.createBuffer(1, this.c.sampleRate, this.c.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.music(); }
    setVol(v: number) { this.vol = v; if (this.c) this.m.gain.value = v; }
    n(dur: number, f: number, g: number, type: BiquadFilterType = 'lowpass', q = 1) { if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.nb; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const e = c.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(e); e.connect(this.m); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); }
    o(f: number, f2: number, dur: number, g: number, type: OscillatorType = 'square', when = 0) { if (!this.c) return; const c = this.c, t = c.currentTime + when, os = c.createOscillator(); os.type = type; os.frequency.setValueAtTime(f, t); os.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); const e = c.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); os.connect(e); e.connect(this.m); os.start(t); os.stop(t + dur + 0.02); }
    shot(k: string, g = 1) { switch (k) { case 'bolt': this.o(900, 200, 0.09, 0.07 * g, 'square'); break; case 'shotgun': this.n(0.18, 1200, 0.35 * g); this.o(160, 50, 0.15, 0.2 * g); break; case 'rail': this.o(2400, 120, 0.4, 0.15 * g, 'sawtooth'); this.n(0.3, 3000, 0.2 * g, 'highpass'); break; case 'rocket': this.n(0.4, 600, 0.3 * g); break; case 'beam': this.o(300, 310, 0.06, 0.03 * g, 'sawtooth'); break; case 'flame': this.n(0.1, 900, 0.08 * g, 'bandpass'); break; case 'grenade': this.o(300, 120, 0.12, 0.12 * g); break; case 'enemy': this.o(600, 150, 0.1, 0.05 * g, 'sawtooth'); break; } }
    boom(g = 1) { this.o(90, 30, 0.6, 0.4 * g, 'sine'); this.n(0.5, 500, 0.5 * g); }
    hit() { this.n(0.05, 2500, 0.12, 'bandpass', 2); } hurt() { this.o(200, 80, 0.2, 0.15, 'sawtooth'); } ui() { this.o(700, 1000, 0.06, 0.08, 'triangle'); }
    music() { if (this.mus || !this.c) return; let s = 0; const bass = [55, 55, 65.4, 49]; this.mus = window.setInterval(() => { if (!this.c) return; const b = bass[Math.floor(s / 8) % 4]; if (s % 2 === 0) this.o(b, b, 0.22, 0.06, 'sawtooth'); if (s % 4 === 0) { this.o(120, 40, 0.18, 0.18, 'sine'); } if (s % 8 === 4) this.n(0.12, 3000, 0.08, 'highpass'); if (Math.random() < 0.3) this.o(b * 8 * [1, 1.5, 2, 1.2][s % 4], b * 8, 0.15, 0.025, 'square'); s++; }, 140); }
}
export class Game {
    renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400); composer: EffectComposer; bloom: UnrealBloomPass; sfx = new Sfx();
    units: Unit[] = []; cores: Core[] = []; projs: Proj[] = []; boxes: Box[] = []; player!: Unit; uid = 1; mode = 'survive'; time = 0; over = false; result = ''; paused = false;
    wave = 0; waveT = 3; toSpawn: string[] = []; spawnT = 0; score = 0; credits = 0; energy = 60; feed: { s: string; t: number }[] = []; teamKills = [0, 0]; laneT = 5; pickups: { mesh: THREE.Mesh; kind: string; t: number }[] = []; pickT = 10;
    camMode: 'twin' | 'tps' = 'twin'; aim = new THREE.Vector3(); input = { mx: 0, my: 0, fire: false, keys: new Set<string>(), move: { x: 0, y: 0 }, stick: { x: 0, y: 0, on: false }, yaw: 0, pitch: 0.12 };
    pts!: THREE.Points; pdata: { p: THREE.Vector3; v: THREE.Vector3; t: number; max: number; c: THREE.Color }[] = []; flashes: { m: THREE.Mesh; t: number; max: number }[] = []; beams: { m: THREE.Mesh; t: number }[] = []; lights: THREE.PointLight[] = []; shake = 0; hurtT = 0; hitT = 0;
    onEnd: (win: boolean) => void = () => {}; onFeed: () => void = () => {}; ray = new THREE.Raycaster(); sens = 1;
    constructor(container: HTMLElement, public quality: 'high' | 'low') {
        this.renderer = new THREE.WebGLRenderer({ antialias: quality === 'high', powerPreference: 'high-performance', preserveDrawingBuffer: true }); this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : 1)); this.renderer.shadowMap.enabled = quality === 'high'; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; container.appendChild(this.renderer.domElement);
        this.composer = new EffectComposer(this.renderer); this.composer.addPass(new RenderPass(this.scene, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.9, 0.5, 0.8); this.bloom.enabled = quality === 'high'; this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
        this.resize(); addEventListener('resize', () => this.resize()); this.buildArena();
    }
    resize() { this.renderer.setSize(innerWidth, innerHeight); this.composer.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
    private buildArena() {
        const s = this.scene; s.fog = new THREE.FogExp2('#070a18', 0.009); s.background = new THREE.Color('#05070f');
        s.add(new THREE.HemisphereLight('#6a8aff', '#1a1020', 0.9)); const sun = new THREE.DirectionalLight('#c8d8ff', 1.6); sun.position.set(30, 60, 20); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera as THREE.OrthographicCamera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; s.add(sun);
        for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#ffaa55', 0, 14, 2); s.add(l); this.lights.push(l); }
        // sky dome with planet and stars
        const sky = document.createElement('canvas'); sky.width = 1024; sky.height = 512; const g = sky.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#02030a'); gr.addColorStop(0.6, '#0a1030'); gr.addColorStop(1, '#2a1040'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${Math.random()})`; g.fillRect(Math.random() * 1024, Math.random() * 380, 1.2, 1.2); }
        const pg = g.createRadialGradient(700, 170, 10, 700, 170, 90); pg.addColorStop(0, '#ff9a6a'); pg.addColorStop(0.7, '#a03a6a'); pg.addColorStop(1, 'rgba(60,20,80,0)'); g.fillStyle = pg; g.beginPath(); g.arc(700, 170, 90, 0, 7); g.fill();
        const st = new THREE.CanvasTexture(sky); st.colorSpace = THREE.SRGBColorSpace; const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ map: st, side: THREE.BackSide, fog: false })); s.add(dome);
        // floor with neon grid
        const fc = document.createElement('canvas'); fc.width = fc.height = 512; const f = fc.getContext('2d')!; f.fillStyle = '#10131c'; f.fillRect(0, 0, 512, 512); for (let i = 0; i < 4000; i++) { f.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '60,70,90'},${Math.random() * 0.3})`; f.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); }
        f.strokeStyle = '#1e2a44'; f.lineWidth = 3; for (let i = 0; i <= 512; i += 128) { f.beginPath(); f.moveTo(i, 0); f.lineTo(i, 512); f.moveTo(0, i); f.lineTo(512, i); f.stroke(); }
        const ft = new THREE.CanvasTexture(fc); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(30, 30); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8;
        const em = document.createElement('canvas'); em.width = em.height = 512; const e = em.getContext('2d')!; e.fillStyle = '#000'; e.fillRect(0, 0, 512, 512); e.strokeStyle = '#1a6aff'; e.lineWidth = 2; for (let i = 0; i <= 512; i += 128) { e.beginPath(); e.moveTo(i, 0); e.lineTo(i, 512); e.moveTo(0, i); e.lineTo(512, i); e.stroke(); }
        const et = new THREE.CanvasTexture(em); et.wrapS = et.wrapT = THREE.RepeatWrapping; et.repeat.set(30, 30);
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 40, HALF * 2 + 40), new THREE.MeshStandardMaterial({ map: ft, emissiveMap: et, emissive: '#ffffff', emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.6 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
        // walls, cover, pylons
        const wm = new THREE.MeshStandardMaterial({ color: '#1c2232', roughness: 0.4, metalness: 0.8 }), trim = new THREE.MeshStandardMaterial({ color: '#3ad0ff', emissive: '#3ad0ff', emissiveIntensity: 2 }), trimR = new THREE.MeshStandardMaterial({ color: '#ff3a6a', emissive: '#ff3a6a', emissiveIntensity: 2 });
        const addBox = (x: number, z: number, w: number, d: number, h: number, t = trim) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wm); m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true; s.add(m); const tr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.12, d + 0.05), t); tr.position.set(x, h - 0.2, z); s.add(tr); this.boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h }); };
        addBox(0, -HALF - 1, HALF * 2 + 4, 2, 4); addBox(0, HALF + 1, HALF * 2 + 4, 2, 4); addBox(-HALF - 1, 0, 2, HALF * 2, 4); addBox(HALF + 1, 0, 2, HALF * 2, 4);
        const r = (() => { let q = 7; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
        const layout: [number, number, number, number, number][] = [[-18, 0, 4, 10, 2.2], [18, 0, 4, 10, 2.2], [0, -20, 12, 3, 2.2], [0, 20, 12, 3, 2.2], [-34, -30, 6, 6, 3], [34, 30, 6, 6, 3], [-34, 30, 6, 6, 3], [34, -30, 6, 6, 3], [0, 0, 3, 3, 4.5]];
        for (const [x, z, w, d, h] of layout) addBox(x, z, w, d, h, (x + z) % 2 ? trimR : trim);
        for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * 100, z = (r() - 0.5) * 100; if (Math.abs(x) < 8 && Math.abs(z) < 8 || Math.abs(z) > 40 && Math.abs(x) < 12) continue; addBox(x, z, 1.6 + r() * 3, 1.6 + r() * 3, 1.3 + r() * 1.2, r() < 0.5 ? trim : trimR); }
        for (const [x, z] of [[-HALF + 2, -HALF + 2], [HALF - 2, -HALF + 2], [-HALF + 2, HALF - 2], [HALF - 2, HALF - 2]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 14, 8), wm); p.position.set(x, 7, z); s.add(p); const c = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), trim); c.position.set(x, 14.5, z); s.add(c); }
        const pg2 = new THREE.BufferGeometry(); pg2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2400 * 3), 3)); pg2.setAttribute('color', new THREE.BufferAttribute(new Float32Array(2400 * 3), 3));
        this.pts = new THREE.Points(pg2, new THREE.PointsMaterial({ size: 0.35, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.pts.frustumCulled = false; s.add(this.pts);
    }
    // ---------------------------------------------------------------- setup
    start(mode: string, hero: HeroDef, skin: string, loadout: string[], upgrades: { dmg: number; hp: number }) {
        for (const u of this.units) this.scene.remove(u.rig.root); for (const c of this.cores) this.scene.remove(c.mesh); for (const p of this.projs) this.scene.remove(p.mesh); for (const k of this.pickups) this.scene.remove(k.mesh);
        this.units = []; this.cores = []; this.projs = []; this.pickups = []; this.mode = mode; this.time = 0; this.over = false; this.wave = 0; this.waveT = 4; this.toSpawn = []; this.score = 0; this.credits = 0; this.energy = 60; this.teamKills = [0, 0]; this.feed = []; this.laneT = 6;
        const sp = mode === 'assault' ? new THREE.Vector3(0, 0, 44) : mode === 'defence' ? new THREE.Vector3(0, 0, 6) : new THREE.Vector3(0, 0, 10);
        this.player = this.spawnHero(hero, skin, 0, sp, loadout, true); this.player.max = this.player.hp = hero.hp * (1 + upgrades.hp * 0.1); this.player.dmgMul = (hero.id === 'specter' ? 1.25 : 1) * (1 + upgrades.dmg * 0.1);
        if (mode === 'defence') this.addCore(0, new THREE.Vector3(0, 0, 0), 3000, false);
        if (mode === 'assault') { this.addCore(0, new THREE.Vector3(0, 0, 50), 4000, false); this.addCore(1, new THREE.Vector3(0, 0, -48), 6000, true); for (const x of [-10, 10]) { const t = this.spawnBot('trooper', 1, new THREE.Vector3(x, 0, -38)); t.guardPos = t.pos.clone(); t.hp = t.max = 600; } }
        if (mode === 'dm') { const names = ['Неон', 'Ржавчина', 'Ворон', 'Квант', 'Сталь']; names.forEach((n, i) => { const h = HEROES[i % HEROES.length]; const u = this.spawnHero(h, h.skins[(i + 1) % 3], 10 + i, this.spawnPoint(), [WEAPONS[(i * 3 + 1) % WEAPONS.length].id, 'blaster'], false); u.name = n; }); }
        if (mode === 'tdm') { const names = ['Альфа', 'Браво', 'Чарли', 'Дельта', 'Эхо', 'Фокс', 'Гамма']; names.forEach((n, i) => { const team = i < 3 ? 0 : 1, h = HEROES[(i + 1) % HEROES.length]; const u = this.spawnHero(h, team ? '#ff4a3a' : '#3a8aff', team, this.spawnPoint(team), [WEAPONS[(i * 2 + 1) % WEAPONS.length].id, 'blaster'], false); u.name = n; }); }
        this.input.yaw = mode === 'assault' ? 0 : 0;
    }
    spawnPoint(team = -1) { if (team === 0) return new THREE.Vector3((Math.random() - 0.5) * 30, 0, 45); if (team === 1) return new THREE.Vector3((Math.random() - 0.5) * 30, 0, -45); for (let k = 0; k < 20; k++) { const p = new THREE.Vector3((Math.random() - 0.5) * 100, 0, (Math.random() - 0.5) * 100); if (!this.blocked(p.x, p.z, 1.5) && p.distanceTo(this.player?.pos || new THREE.Vector3(999)) > 20) return p; } return new THREE.Vector3(40, 0, 40); }
    private base(team: number, kind: Unit['kind'], name: string, rig: Rig, pos: THREE.Vector3, hp: number, sh: number, speed: number, r: number): Unit {
        rig.root.position.copy(pos); this.scene.add(rig.root);
        const u: Unit = { id: this.uid++, team, kind, name, pos: pos.clone(), vel: new THREE.Vector3(), yaw: 0, hp, max: hp, sh, shMax: sh, shT: 0, speed, r, rig, weapons: [], wi: 0, mag: {}, reload: 0, cd: 0, spin: 0, alive: true, respawn: 0, kills: 0, deaths: 0, isPlayer: false, target: null, think: 0, strafe: Math.random() < 0.5 ? 1 : -1,
            abilityCd: 0, dashCd: 0, grenades: 3, shieldT: 0, boostT: 0, cloakT: 0, stun: 0, charge: 0, walk: 0, dmgMul: 1, lastHit: 0 };
        this.units.push(u); return u;
    }
    spawnHero(h: HeroDef, skin: string, team: number, pos: THREE.Vector3, loadout: string[], isPlayer: boolean) { const u = this.base(team, 'hero', isPlayer ? 'ВЫ' : h.name, heroModel(h.id, skin), pos, h.hp, h.shield, h.speed, h.id === 'bulwark' ? 0.75 : 0.6); u.hero = h; u.weapons = loadout.slice(0, 3); u.weapons.forEach(w => u.mag[w] = W_BY[w].mag); u.isPlayer = isPlayer; return u; }
    spawnBot(id: string, team: number, pos: THREE.Vector3) { const d = BOTS[id]; const mul = 1 + Math.max(0, this.wave - 1) * 0.08; const u = this.base(team, 'bot', d.name, botModel(id, d.color), pos, d.hp * mul, 0, d.speed, d.radius); u.bot = d; return u; }
    spawnMinion(type: string) {
        const costs: Record<string, number> = { assault: 40, guard: 60, medic: 50 }; if (this.energy < costs[type] || !this.player.alive) return false; this.energy -= costs[type];
        const p = this.player.pos.clone().add(new THREE.Vector3(Math.cos(this.player.yaw) * 2, 0, Math.sin(this.player.yaw) * 2));
        const rig = botModel(type === 'medic' ? 'medic' : type, type === 'medic' ? '#3aff8a' : '#3ab4ff', true);
        const u = this.base(this.player.team, 'minion', type === 'assault' ? 'Штурм-бот' : type === 'guard' ? 'Страж' : 'Медик', rig, p, type === 'guard' ? 300 : type === 'medic' ? 120 : 180, 0, type === 'medic' ? 9 : 5.5, 0.7);
        u.mtype = type; u.life = 60; if (type === 'guard') u.guardPos = p.clone(); this.sfx.ui(); return true;
    }
    addCore(team: number, pos: THREE.Vector3, hp: number, ship: boolean) { const m = coreModel(team ? '#ff3a4a' : '#3ad0ff', ship); m.position.copy(pos); this.scene.add(m); this.cores.push({ team, pos, hp, max: hp, mesh: m, r: ship ? 7 : 3.2, isCore: true, cd: 2 }); }
    // ---------------------------------------------------------------- helpers
    blocked(x: number, z: number, r: number) { for (const b of this.boxes) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) return true; return false; }
    private pushOut(u: { pos: THREE.Vector3 }, r: number) { for (const b of this.boxes) { const p = u.pos, nx = Math.max(b.x0, Math.min(p.x, b.x1)), nz = Math.max(b.z0, Math.min(p.z, b.z1)), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz; if (d2 < r * r) { const d = Math.sqrt(d2) || 0.001; if (d2 < 1e-6) { p.x += r; continue; } p.x = nx + dx / d * r; p.z = nz + dz / d * r; } } u.pos.x = Math.max(-HALF + r, Math.min(HALF - r, u.pos.x)); u.pos.z = Math.max(-HALF + r, Math.min(HALF - r, u.pos.z)); }
    private rayBox(o: THREE.Vector3, d: THREE.Vector3, max: number) { let best = max; for (const b of this.boxes) { if (o.y > b.h) continue; let t0 = 0, t1 = best; for (const [oa, da, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.z, d.z, b.z0, b.z1]] as [number, number, number, number][]) { if (Math.abs(da) < 1e-6) { if (oa < lo || oa > hi) { t0 = 1e9; break; } continue; } let a = (lo - oa) / da, c = (hi - oa) / da; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) break; } if (t0 <= t1 && t0 < best) best = t0; } return best; }
    hostile(a: { team: number }, b: { team: number }) { return a.team !== b.team; }
    weapon(u: Unit): WeaponDef { return W_BY[u.weapons[u.wi]] || WEAPONS[0]; }
    // ---------------------------------------------------------------- update
    update(dt: number) {
        if (this.paused || this.over) { this.render(dt); return; }
        this.time += dt; this.modeLogic(dt);
        for (const u of [...this.units]) this.updateUnit(u, dt);
        this.updateProjs(dt); this.updateCores(dt); this.updatePickups(dt); this.fx(dt); this.render(dt);
    }
    private modeLogic(dt: number) {
        const m = this.mode;
        if (m === 'survive' || m === 'defence' || m === 'assault') {
            const alive = this.units.filter(u => u.kind === 'bot' && u.team === 1 && !u.guardPos).length;
            if (!this.toSpawn.length && alive === 0) { this.waveT -= dt; if (this.waveT <= 0) { this.wave++; this.waveT = m === 'assault' ? 14 : 6; this.toSpawn = this.composeWave(this.wave); this.feedMsg(`ВОЛНА ${this.wave}${this.wave % 5 === 0 && m !== 'assault' ? ' — ОВЕРЛОРД!' : ''}`); if (m === 'defence' && this.wave > 10) this.end(true); } }
            if (m === 'assault' && alive < 6) { this.waveT -= dt; if (this.waveT <= 0 && !this.toSpawn.length) { this.wave++; this.waveT = 18; this.toSpawn = this.composeWave(Math.min(this.wave, 8)); } }
            if (this.toSpawn.length && (this.spawnT -= dt) <= 0) { this.spawnT = 0.45; const id = this.toSpawn.shift()!; const a = Math.random() * Math.PI * 2; const p = m === 'assault' ? new THREE.Vector3((Math.random() - 0.5) * 40, 0, -40) : new THREE.Vector3(Math.cos(a) * 52, 0, Math.sin(a) * 52); if (!this.blocked(p.x, p.z, 2)) { this.spawnBot(id, 1, p); this.burst(p.clone().setY(1), new THREE.Color('#ff3a4a'), 20, 6); } else this.toSpawn.push(id); }
        }
        if (m === 'assault' && (this.laneT -= dt) <= 0) { this.laneT = 20; for (let i = 0; i < 3; i++) { const a = this.base(0, 'minion', 'Пехота', botModel('assault', '#3ab4ff', true), new THREE.Vector3(-4 + i * 4, 0, 40), 160, 0, 4.5, 0.7); a.mtype = 'lane'; const e = this.spawnBot('trooper', 1, new THREE.Vector3(-4 + i * 4, 0, -36)); e.mtype = 'lane'; } }
        if (m === 'dm' && this.units.some(u => u.kind === 'hero' && u.kills >= 15)) this.end(this.player.kills >= 15);
        if (m === 'tdm' && (this.teamKills[0] >= 25 || this.teamKills[1] >= 25)) this.end(this.teamKills[0] >= 25);
    }
    private composeWave(n: number) { const list: string[] = []; const count = 5 + n * 3; for (let i = 0; i < count; i++) { const r = Math.random(); list.push(r < 0.3 ? 'spider' : r < 0.55 ? 'trooper' : r < 0.7 && n >= 2 ? 'drone' : r < 0.8 && n >= 3 ? 'bomber' : r < 0.9 && n >= 4 ? 'sniper' : n >= 3 && r > 0.95 ? 'tank' : 'trooper'); } if (n % 5 === 0 && this.mode !== 'assault') list.push('overlord'); else if (n >= 3) list.push('tank'); return list; }
    private updateUnit(u: Unit, dt: number) {
        if (!u.alive) { if (u.respawn > 0 && (u.respawn -= dt) <= 0) this.revive(u); return; }
        u.cd -= dt; u.abilityCd -= dt; u.dashCd -= dt; u.shieldT -= dt; u.boostT -= dt; u.cloakT -= dt; u.stun -= dt; u.shT += dt;
        if (u.shT > 3 && u.sh < u.shMax) u.sh = Math.min(u.shMax, u.sh + 30 * dt);
        if (u.reload > 0) { u.reload -= dt; if (u.reload <= 0) u.mag[u.weapons[u.wi]] = this.weapon(u).mag; }
        if (u.life !== undefined && u.mtype !== 'lane') { u.life -= dt; if (u.life <= 0) { this.kill(u, null); return; } }
        let mx = 0, mz = 0, want: THREE.Vector3 | null = null, fire = false;
        if (u.stun > 0) { /* stunned */ }
        else if (u.isPlayer) { [mx, mz, want, fire] = this.playerControl(u, dt); }
        else if (u.kind === 'bot') [mx, mz, want, fire] = this.botAI(u, dt);
        else [mx, mz, want, fire] = this.allyAI(u, dt);
        const sp = u.speed * (u.boostT > 0 ? 1.6 : 1) * (u.spin > 0.2 && this.weapon(u).spin ? 0.6 : 1);
        u.vel.x += (mx * sp - u.vel.x) * Math.min(1, dt * 10); u.vel.z += (mz * sp - u.vel.z) * Math.min(1, dt * 10);
        u.pos.addScaledVector(u.vel, dt); this.pushOut(u, u.r);
        for (const o of this.units) if (o !== u && o.alive && o.bot?.kind !== 'fly') { const dx = u.pos.x - o.pos.x, dz = u.pos.z - o.pos.z, d = Math.hypot(dx, dz), m = u.r + o.r; if (d < m && d > 0.001) { u.pos.x += dx / d * (m - d) * 0.5; u.pos.z += dz / d * (m - d) * 0.5; } }
        if (want) { const t = Math.atan2(want.x - u.pos.x, want.z - u.pos.z); let d = t - u.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; u.yaw += d * Math.min(1, dt * (u.bot?.id === 'tank' || u.bot?.id === 'overlord' ? 3 : 14)); }
        if (fire && want) this.fire(u, want, dt); else u.spin = Math.max(0, u.spin - dt);
        // animation
        const r = u.rig; r.root.position.set(u.pos.x, u.bot?.kind === 'fly' ? Math.sin(this.time * 3 + u.id) * 0.3 : 0, u.pos.z); r.root.rotation.y = u.yaw;
        const spd = Math.hypot(u.vel.x, u.vel.z); u.walk += spd * dt * 1.6; r.legs.forEach((l, i) => l.rotation.x = Math.sin(u.walk + i * Math.PI) * Math.min(0.8, spd * 0.12));
        if (u.bot?.kind === 'fly' || u.mtype === 'medic') r.arms.forEach(a => a.rotation.z += dt * 20);
        r.root.visible = !(u.cloakT > 0 && !u.isPlayer); if (u.isPlayer && u.cloakT > 0) r.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m) { m.transparent = true; m.opacity = 0.35; } });
        else if (u.isPlayer && r.root.userData.cl !== false) { r.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m && m.transparent) { m.opacity = 1; m.transparent = false; } }); }
        if (u.shieldT > 0) { if (!r.root.userData.sh) { const s = new THREE.Mesh(new THREE.SphereGeometry(1.4, 24, 16), new THREE.MeshBasicMaterial({ color: '#3ad0ff', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })); s.position.y = 1.1; r.root.add(s); r.root.userData.sh = s; } } else if (r.root.userData.sh) { r.root.remove(r.root.userData.sh); r.root.userData.sh = null; }
    }
    private playerControl(u: Unit, dt: number): [number, number, THREE.Vector3 | null, boolean] {
        const I = this.input, k = I.keys; let mx = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + I.move.x, mz = (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0) + I.move.y; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
        let aim: THREE.Vector3;
        if (this.camMode === 'tps') { const c = Math.cos(I.yaw), s = Math.sin(I.yaw); const fx = -s, fz = -c, rx = c, rz = -s; const ax = mx * rx + -mz * fx, az = mx * rz + -mz * fz; mx = ax; mz = az; aim = this.tpsAim(); }
        else if (I.stick.on) { aim = u.pos.clone().add(new THREE.Vector3(I.stick.x, 0, I.stick.y).multiplyScalar(10)); }
        else { this.ray.setFromCamera(new THREE.Vector2(I.mx / innerWidth * 2 - 1, -(I.my / innerHeight) * 2 + 1), this.camera); const p = new THREE.Vector3(); this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2), p); aim = p; }
        this.aim.copy(aim);
        return [mx, mz, aim, I.fire || (I.stick.on && Math.hypot(I.stick.x, I.stick.y) > 0.5)];
    }
    tpsAim() { const p = this.player.pos, I = this.input; const dir = new THREE.Vector3(-Math.sin(I.yaw) * Math.cos(I.pitch), -Math.sin(I.pitch) + 0.08, -Math.cos(I.yaw) * Math.cos(I.pitch)); const o = new THREE.Vector3(p.x, 1.6, p.z); const t = this.rayBox(o, dir, 60); return o.addScaledVector(dir, Math.min(t, 40)); }
    private nearestHostile(u: Unit, range: number, preferCore = false): Unit | Core | null {
        let best: Unit | Core | null = null, bd = range;
        for (const o of this.units) { if (!o.alive || !this.hostile(u, o) || o.cloakT > 0) continue; const d = o.pos.distanceTo(u.pos); if (d < bd) { bd = d; best = o; } }
        for (const c of this.cores) { if (!this.hostile(u, c) || c.hp <= 0) continue; const d = c.pos.distanceTo(u.pos) - c.r; if (d < bd || (preferCore && d < bd + 25)) { bd = d; best = c; } }
        return best;
    }
    private botAI(u: Unit, dt: number): [number, number, THREE.Vector3 | null, boolean] {
        const d = u.bot!; if ((u.think -= dt) <= 0) { u.think = 0.5; u.target = this.nearestHostile(u, d.kind === 'boss' ? 200 : 90, this.mode === 'defence' || (this.mode === 'assault' && u.mtype === 'lane')); if (u.mtype === 'lane' && !u.target) u.target = this.cores.find(c => c.team === 0) || null; }
        if (u.guardPos) { const t = this.nearestHostile(u, d.range + 4); if (t) return [0, 0, t.pos, true]; return [0, 0, null, false]; }
        const t = u.target; if (!t || ('alive' in t && !t.alive) || ('isCore' in t && t.hp <= 0)) { u.target = null; return [0, 0, null, false]; }
        const tp = t.pos, dx = tp.x - u.pos.x, dz = tp.z - u.pos.z, dist = Math.hypot(dx, dz) - ('isCore' in t ? t.r : 0), nx = dx / (dist || 1), nz = dz / (dist || 1);
        let mx = 0, mz = 0, fire = false;
        if (d.kind === 'melee' || d.kind === 'kamikaze') { mx = nx; mz = nz; if (dist < d.range + (('r' in t) ? t.r : 0)) { if (d.kind === 'kamikaze') { this.explode(u.pos.clone().setY(1), d.dmg, 4, u.team, u); this.kill(u, null, true); return [0, 0, null, false]; } if (u.cd <= 0) { u.cd = 1 / d.rate; this.damage(t, d.dmg, u); } } }
        else { const pref = d.range * 0.75; if (dist > pref) { mx = nx; mz = nz; } else if (dist < pref * 0.5) { mx = -nx; mz = -nz; } if (d.kind !== 'boss') { mx += -nz * u.strafe * 0.5; mz += nx * u.strafe * 0.5; if (Math.random() < dt * 0.3) u.strafe *= -1; } fire = dist < d.range; }
        if (this.blocked(u.pos.x + mx * 1.5, u.pos.z + mz * 1.5, u.r)) { const tmx = mx; mx = -mz * u.strafe; mz = tmx * u.strafe; }
        return [mx, mz, tp, fire];
    }
    private allyAI(u: Unit, dt: number): [number, number, THREE.Vector3 | null, boolean] {
        const P = this.player;
        if (u.mtype === 'medic') { const f = P.pos.clone().add(new THREE.Vector3(Math.cos(this.time) * 2, 0, Math.sin(this.time) * 2)); if (P.alive && P.hp < P.max && P.pos.distanceTo(u.pos) < 8) { P.hp = Math.min(P.max, P.hp + 18 * dt); if (Math.random() < dt * 8) this.burst(P.pos.clone().setY(1.4), new THREE.Color('#3aff8a'), 2, 1.5); } const dx = f.x - u.pos.x, dz = f.z - u.pos.z, l = Math.hypot(dx, dz); return l > 1 ? [dx / l, dz / l, f, false] : [0, 0, null, false]; }
        if ((u.think -= dt) <= 0) { u.think = 0.4; u.target = this.nearestHostile(u, u.kind === 'hero' ? 80 : 40, u.mtype === 'lane'); if (u.mtype === 'lane' && !u.target) u.target = this.cores.find(c => c.team === 1) || null; }
        const t = u.target; const range = u.kind === 'hero' ? this.weapon(u).range * 0.6 : 16;
        if (u.mtype === 'guard') { if (t && t.pos.distanceTo(u.pos) < 24) return [0, 0, t.pos, true]; return [0, 0, null, false]; }
        if (!t || ('alive' in t && !t.alive) || ('isCore' in t && t.hp <= 0)) { if (u.kind === 'minion' && u.mtype === 'assault') { const dx = P.pos.x - u.pos.x, dz = P.pos.z - u.pos.z, l = Math.hypot(dx, dz); return l > 4 ? [dx / l, dz / l, P.pos, false] : [0, 0, null, false]; } if (u.kind === 'hero') { const dx = -u.pos.x, dz = -u.pos.z, l = Math.hypot(dx, dz); return l > 5 ? [dx / l, dz / l, null, false] : [0, 0, null, false]; } return [0, 0, null, false]; }
        const dx = t.pos.x - u.pos.x, dz = t.pos.z - u.pos.z, dist = Math.hypot(dx, dz), nx = dx / dist, nz = dz / dist; let mx = 0, mz = 0;
        if (dist > range) { mx = nx; mz = nz; } else if (dist < range * 0.5) { mx = -nx; mz = -nz; } mx += -nz * u.strafe * 0.7; mz += nx * u.strafe * 0.7; if (Math.random() < dt * 0.4) u.strafe *= -1;
        if (u.kind === 'hero') { if (u.hp < u.max * 0.35 && u.dashCd <= 0) this.dash(u, -nx, -nz); if (u.abilityCd <= 0 && dist < 14 && Math.random() < dt) this.ability(u); if (u.reload <= 0 && u.mag[u.weapons[u.wi]] <= 0) this.doReload(u); }
        if (this.blocked(u.pos.x + mx * 1.5, u.pos.z + mz * 1.5, u.r)) { const tmx = mx; mx = -mz * u.strafe; mz = tmx * u.strafe; }
        const err = u.kind === 'hero' ? 1.2 : 0.6; const aim = t.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * err, 0, (Math.random() - 0.5) * err));
        return [mx, mz, aim, dist < (u.kind === 'hero' ? this.weapon(u).range : 22)];
    }
    // ---------------------------------------------------------------- combat
    private muzzle(u: Unit) { const v = new THREE.Vector3(); u.rig.muzzle.getWorldPosition(v); if (v.y < 0.3) v.y = 1.3; return v; }
    fire(u: Unit, at: THREE.Vector3, dt: number) {
        const team = u.team, from = this.muzzle(u);
        if (u.kind !== 'hero') { const d = u.bot; const rate = d ? d.rate : u.mtype === 'guard' ? 4 : 2.5; if (u.cd > 0) return; u.cd = 1 / rate;
            const dmg = d ? d.dmg : u.mtype === 'guard' ? 14 : 10, dir = at.clone().setY(1.2).sub(from).normalize();
            if (d?.kind === 'sniper') { u.charge += 1; if (u.charge < 2) { this.beam(from, from.clone().addScaledVector(dir, 40), 0xff2a4a, 0.4, 0.03); u.cd = 0.8; return; } u.charge = 0; this.hitscan(u, from, dir, d.range, dmg, false, 0xff2a5a); return; }
            if (d?.kind === 'boss') { for (const a of [-0.3, 0, 0.3]) { const dd = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a); this.spawnProj(from, dd.multiplyScalar(26), dmg, team, u, 'bolt', 0xff3a3a, 0, 0.4); } if (Math.random() < 0.25) this.spawnProj(from, dir.clone().multiplyScalar(18), 80, team, u, 'rocket', 0xff6a2a, 4, 0.5); if (Math.random() < 0.1) for (let i = 0; i < 3; i++) this.spawnBot('spider', team, u.pos.clone().add(new THREE.Vector3(Math.random() * 6 - 3, 0, Math.random() * 6 - 3))); return; }
            this.spawnProj(from, dir.multiplyScalar(d?.proj === 'shell' ? 24 : 30), dmg, team, u, d?.proj === 'shell' ? 'rocket' : 'bolt', team === 0 ? 0x3ab4ff : 0xff4a3a, d?.proj === 'shell' ? 3.5 : 0, d?.proj === 'shell' ? 0.35 : 0.2); if (this.near(u)) this.sfx.shot('enemy', 0.6); return; }
        const w = this.weapon(u); if (u.reload > 0) return; if (u.mag[w.id] <= 0) { this.doReload(u); return; }
        if (w.spin) { u.spin = Math.min(1, u.spin + dt * 1.5); if (u.spin < 0.4) return; }
        if (u.cd > 0) return; u.cd = 1 / w.rate; u.mag[w.id]--; if (u.cloakT > 0) u.cloakT = 0;
        const base = at.clone(); base.y = Math.max(0.6, Math.min(2.5, base.y)); const dir = base.sub(from).normalize(); const dmg = w.dmg * u.dmgMul * (u.charge > 0 ? 2 : 1); u.charge = 0;
        const col = new THREE.Color(w.color).getHex(), loud = u.isPlayer ? 1 : this.near(u) ? 0.5 : 0;
        if (w.kind === 'rail' || w.kind === 'beam') { this.hitscan(u, from, dir, w.range, w.kind === 'beam' ? dmg / w.rate : dmg, w.kind === 'rail', col); if (loud) this.sfx.shot(w.kind, loud); }
        else { const n = w.pellets || 1; for (let i = 0; i < n; i++) { const dd = dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * w.spread, (Math.random() - 0.5) * w.spread * 0.3, (Math.random() - 0.5) * w.spread)).normalize(); const v = dd.multiplyScalar(w.speed); if (w.kind === 'grenade') v.y += 6;
            this.spawnProj(from, v, dmg, u.team, u, w.kind, col, w.splash || 0, w.kind === 'rocket' ? 0.3 : w.kind === 'flame' ? 0.45 : 0.18, w.kind === 'flame' ? w.range / w.speed : 3); }
            if (loud) this.sfx.shot(w.pellets ? 'shotgun' : w.kind === 'rocket' ? 'rocket' : w.kind === 'grenade' ? 'grenade' : w.kind === 'flame' ? 'flame' : 'bolt', loud); }
        this.flash(from, col, 0.06, 0.5); if (u.isPlayer && w.kind !== 'beam') this.shake = Math.max(this.shake, w.pellets || w.kind === 'rocket' || w.kind === 'rail' ? 0.25 : 0.06);
        if (u.mag[w.id] <= 0) this.doReload(u);
    }
    doReload(u: Unit) { const w = this.weapon(u); if (u.reload > 0 || u.mag[w.id] >= w.mag) return; u.reload = w.reload; if (u.isPlayer) this.sfx.o(400, 800, 0.15, 0.06, 'triangle'); }
    private near(u: Unit) { return u.pos.distanceTo(this.player.pos) < 30; }
    private hitscan(u: Unit, from: THREE.Vector3, dir: THREE.Vector3, range: number, dmg: number, pierce: boolean, col: number) {
        const max = this.rayBox(from, dir, range); const hits: [number, Unit | Core][] = [];
        for (const o of [...this.units, ...this.cores] as (Unit | Core)[]) { if (!this.hostile(u, o) || ('alive' in o && !o.alive) || ('isCore' in o && o.hp <= 0)) continue; const c = o.pos.clone().setY(('isCore' in o) ? 3 : 1.1); const t = c.clone().sub(from).dot(dir); if (t < 0 || t > max) continue; const p = from.clone().addScaledVector(dir, t); if (p.distanceTo(c) < (('r' in o) ? o.r : 0.6) + 0.5) hits.push([t, o]); }
        hits.sort((a, b) => a[0] - b[0]); let end = max;
        for (const [t, o] of hits) { this.damage(o, dmg, u); this.burst(from.clone().addScaledVector(dir, t), new THREE.Color(col), 6, 4); if (!pierce) { end = t; break; } }
        this.beam(from, from.clone().addScaledVector(dir, end), col, pierce ? 0.25 : 0.05, pierce ? 0.08 : 0.05);
    }
    private projGeo = { s: new THREE.SphereGeometry(1, 8, 6), c: new THREE.CylinderGeometry(0.3, 0.3, 1, 6).rotateX(Math.PI / 2) };
    spawnProj(from: THREE.Vector3, vel: THREE.Vector3, dmg: number, team: number, owner: Unit | null, kind: string, color: number, splash: number, r: number, life = 3) {
        const m = new THREE.Mesh(kind === 'rocket' ? this.projGeo.c : this.projGeo.s, new THREE.MeshBasicMaterial({ color, transparent: kind === 'flame', opacity: 0.7, blending: kind === 'flame' ? THREE.AdditiveBlending : THREE.NormalBlending }));
        m.scale.setScalar(kind === 'rocket' ? 0.5 : r); if (kind === 'bolt') m.scale.set(r, r, r * 3.5); m.position.copy(from); m.lookAt(from.clone().add(vel)); this.scene.add(m);
        this.projs.push({ mesh: m, pos: from.clone(), vel, dmg, team, owner, kind, life, splash, color, r });
    }
    private updateProjs(dt: number) {
        for (let i = this.projs.length - 1; i >= 0; i--) { const p = this.projs[i]; p.life -= dt; if (p.kind === 'grenade') { p.vel.y -= 22 * dt; } p.pos.addScaledVector(p.vel, dt);
            if (p.kind === 'grenade' && p.pos.y < 0.2) { p.pos.y = 0.2; p.vel.y *= -0.5; p.vel.x *= 0.7; p.vel.z *= 0.7; }
            if (p.kind === 'flame') { p.mesh.scale.multiplyScalar(1 + dt * 3); (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, p.life * 1.2); }
            if (p.kind === 'rocket' && Math.random() < 0.7) this.pdata.push({ p: p.pos.clone(), v: new THREE.Vector3((Math.random() - 0.5), Math.random(), (Math.random() - 0.5)), t: 0.5, max: 0.5, c: new THREE.Color('#ff9a4a') });
            p.mesh.position.copy(p.pos); let hit: Unit | Core | null = null;
            for (const o of this.units) if (o.alive && this.hostile(p, o) && o.pos.distanceTo(new THREE.Vector3(p.pos.x, 0, p.pos.z)) < o.r + p.r + 0.2 && p.pos.y < (o.bot?.kind === 'fly' ? 3.2 : o.bot?.id === 'overlord' ? 7 : 2.6)) { hit = o; break; }
            if (!hit) for (const c of this.cores) if (c.hp > 0 && this.hostile(p, c) && Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < c.r) hit = c;
            const wall = p.pos.y < 4.5 && this.blocked(p.pos.x, p.pos.z, 0.05) && p.pos.y < (this.boxes.find(b => p.pos.x > b.x0 && p.pos.x < b.x1 && p.pos.z > b.z0 && p.pos.z < b.z1)?.h ?? 0);
            const expire = p.life <= 0 || Math.abs(p.pos.x) > HALF + 5 || Math.abs(p.pos.z) > HALF + 5;
            if (hit || wall || expire) { if (p.splash > 0) this.explode(p.pos.clone(), p.dmg, p.splash, p.team, p.owner); else if (hit) { this.damage(hit, p.dmg, p.owner); this.burst(p.pos.clone(), new THREE.Color(p.color), 5, 3); } else if (wall && p.kind !== 'flame') this.burst(p.pos.clone(), new THREE.Color(p.color), 4, 2);
                if (hit || wall || p.kind !== 'grenade' || p.life <= 0) { this.scene.remove(p.mesh); (p.mesh.material as THREE.Material).dispose(); this.projs.splice(i, 1); } } }
    }
    explode(at: THREE.Vector3, dmg: number, r: number, team: number, owner: Unit | null) {
        this.flash(at, 0xff8a3a, 0.5, r); this.burst(at, new THREE.Color('#ffb04a'), 40, 10); this.burst(at, new THREE.Color('#ff4a2a'), 20, 6); this.sfx.boom(Math.min(1, 12 / (at.distanceTo(this.player.pos) + 4))); this.shake = Math.max(this.shake, Math.max(0, 0.6 - at.distanceTo(this.player.pos) / 40));
        for (const o of this.units) if (o.alive && o.team !== team) { const d = o.pos.distanceTo(new THREE.Vector3(at.x, 0, at.z)); if (d < r + o.r) this.damage(o, dmg * (1 - d / (r + o.r) * 0.5), owner); }
        for (const c of this.cores) if (c.team !== team && c.pos.distanceTo(at) < r + c.r) this.damage(c, dmg, owner);
    }
    damage(t: Unit | Core, dmg: number, src: Unit | null) {
        if ('isCore' in t) { t.hp -= dmg; if (src?.isPlayer) this.hitT = 0.15; if (t.hp <= 0) { t.hp = 0; this.explode(t.pos.clone().setY(3), 0, 10, -1, null); this.flash(t.pos.clone().setY(3), 0xffffff, 1.2, 16); this.end(t.team === 1); } return; }
        if (!t.alive) return; if (t.shieldT > 0) { this.burst(t.pos.clone().setY(1.2), new THREE.Color('#3ad0ff'), 3, 2); return; }
        if (t.isPlayer) { this.hurtT = 0.4; this.sfx.hurt(); } if (src?.isPlayer) { this.hitT = 0.12; this.sfx.hit(); }
        t.shT = 0; const a = Math.min(t.sh, dmg); t.sh -= a; t.hp -= dmg - a; t.lastHit = this.time;
        if (t.hp <= 0) this.kill(t, src);
    }
    kill(u: Unit, by: Unit | null, silent = false) {
        u.alive = false; this.scene.remove(u.rig.root); if (!silent) { this.explode2(u); }
        if (by) { by.kills++; if (by.team === 0 || by.isPlayer) { const sc = u.bot?.score ?? (u.kind === 'hero' ? 50 : 5); if (by.isPlayer || by.team === this.player.team) { this.score += sc; this.energy = Math.min(200, this.energy + (u.kind === 'hero' ? 20 : 6)); } } if (this.mode === 'tdm' && u.kind === 'hero') this.teamKills[by.team]++; }
        if (u.kind === 'hero') { u.deaths++; this.feedMsg(`${by ? by.name : '???'} ✖ ${u.name}`); if (u.isPlayer && (this.mode === 'survive' || this.mode === 'defence')) { this.end(false); return; } u.respawn = 4; }
        else if (u.bot?.id === 'overlord') this.feedMsg('ОВЕРЛОРД УНИЧТОЖЕН!');
        if (u.respawn <= 0) this.units.splice(this.units.indexOf(u), 1);
    }
    private explode2(u: Unit) { const big = u.bot?.id === 'tank' || u.bot?.id === 'overlord'; this.flash(u.pos.clone().setY(1.2), 0xffa04a, big ? 0.7 : 0.35, big ? 8 : 2.5); this.burst(u.pos.clone().setY(1.2), new THREE.Color(u.team ? '#ff5a3a' : '#3ab4ff'), big ? 80 : 25, big ? 12 : 7); if (this.near(u)) this.sfx.boom(big ? 1 : 0.4); }
    private revive(u: Unit) { u.alive = true; u.hp = u.max; u.sh = u.shMax; u.pos.copy(this.mode === 'tdm' ? this.spawnPoint(u.team) : this.mode === 'assault' ? new THREE.Vector3(0, 0, 44) : this.spawnPoint()); u.weapons.forEach(w => u.mag[w] = W_BY[w].mag); u.reload = 0; this.scene.add(u.rig.root); }
    dash(u: Unit, dx: number, dz: number) { if (u.dashCd > 0 || !u.alive) return; const l = Math.hypot(dx, dz) || 1; u.vel.x = dx / l * 26; u.vel.z = dz / l * 26; u.dashCd = u.boostT > 0 ? 0.3 : 2; this.burst(u.pos.clone().setY(1), new THREE.Color('#3ad0ff'), 14, 4); if (u.isPlayer) this.sfx.o(200, 900, 0.15, 0.08, 'sawtooth'); }
    ability(u: Unit) { if (u.abilityCd > 0 || !u.alive || !u.hero) return; u.abilityCd = 14;
        switch (u.hero.id) { case 'vanguard': u.shieldT = 5; break; case 'striker': u.boostT = 5; break; case 'specter': u.cloakT = 4; u.charge = 1; break;
            case 'bulwark': this.flash(u.pos.clone().setY(1), 0x3ad0ff, 0.5, 9); for (const o of this.units) if (o.alive && this.hostile(u, o) && o.pos.distanceTo(u.pos) < 9) { this.damage(o, 60, u); o.stun = 2; const d = o.pos.clone().sub(u.pos).setY(0).normalize(); o.vel.addScaledVector(d, 18); } this.shake = 0.4; break; }
        if (u.isPlayer) this.sfx.o(300, 1200, 0.4, 0.12, 'sawtooth'); }
    grenade(u: Unit) { if (u.grenades <= 0 || !u.alive) return; u.grenades--; const from = this.muzzle(u), dir = this.aim.clone().sub(from).setY(0).normalize(); const d = Math.min(18, this.aim.distanceTo(u.pos)); this.spawnProj(from, dir.multiplyScalar(d * 1.2).setY(9), 120 * u.dmgMul, u.team, u, 'grenade', 0x9aff3a, 5, 0.25, 1.4); }
    private updateCores(dt: number) { for (const c of this.cores) { const s = c.mesh.userData.spin as THREE.Object3D; if (s) { s.rotation.y += dt; s.rotation.x += dt * 0.5; }
        if (c.team === 1 && c.hp > 0 && (c.cd -= dt) <= 0) { c.cd = 1.2; const t = this.units.filter(u => u.alive && u.team === 0 && u.pos.distanceTo(c.pos) < 30).sort((a, b) => a.pos.distanceTo(c.pos) - b.pos.distanceTo(c.pos))[0]; if (t) { const from = c.pos.clone().setY(6); this.spawnProj(from, t.pos.clone().setY(1).sub(from).normalize().multiplyScalar(26), 30, 1, null, 'bolt', 0xff3a4a, 0, 0.35); } } } }
    private updatePickups(dt: number) { if (this.mode !== 'dm' && this.mode !== 'tdm' && this.mode !== 'survive') return; if ((this.pickT -= dt) <= 0 && this.pickups.length < 5) { this.pickT = 12; const kind = Math.random() < 0.5 ? 'hp' : Math.random() < 0.5 ? 'ammo' : 'gren'; const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshStandardMaterial({ color: kind === 'hp' ? '#3aff6a' : kind === 'ammo' ? '#ffd040' : '#9aff3a', emissive: kind === 'hp' ? '#3aff6a' : '#ffd040', emissiveIntensity: 2 })); const p = this.spawnPoint(); m.position.set(p.x, 1, p.z); this.scene.add(m); this.pickups.push({ mesh: m, kind, t: 0 }); }
        for (let i = this.pickups.length - 1; i >= 0; i--) { const k = this.pickups[i]; k.t += dt; k.mesh.rotation.y += dt * 2; k.mesh.position.y = 1 + Math.sin(k.t * 3) * 0.2; for (const u of this.units) if (u.alive && u.kind === 'hero' && Math.hypot(u.pos.x - k.mesh.position.x, u.pos.z - k.mesh.position.z) < 1.4) { if (k.kind === 'hp') u.hp = Math.min(u.max, u.hp + 80); else if (k.kind === 'ammo') u.weapons.forEach(w => u.mag[w] = W_BY[w].mag); else u.grenades = Math.min(5, u.grenades + 2); if (u.isPlayer) this.sfx.ui(); this.scene.remove(k.mesh); this.pickups.splice(i, 1); break; } } }
    feedMsg(s: string) { this.feed.unshift({ s, t: 5 }); this.feed.length = Math.min(this.feed.length, 6); this.onFeed(); }
    end(win: boolean) { if (this.over) return; this.over = true; this.result = win ? 'win' : 'lose'; this.credits = Math.round(this.score * 0.5 + this.wave * 25 + (win ? 400 : 0) + this.player.kills * 10); this.onEnd(win); }
    // ---------------------------------------------------------------- effects & render
    burst(at: THREE.Vector3, c: THREE.Color, n: number, spd: number) { for (let i = 0; i < n; i++) { if (this.pdata.length > 2300) this.pdata.shift(); this.pdata.push({ p: at.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.6, (Math.random() - 0.5) * 2).multiplyScalar(spd), t: 0.4 + Math.random() * 0.5, max: 0.9, c }); } }
    flash(at: THREE.Vector3, col: number, t: number, size: number) { const m = new THREE.Mesh(this.projGeo.s, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(at); m.scale.setScalar(size * 0.3); this.scene.add(m); this.flashes.push({ m, t, max: t }); const l = this.lights.find(l => l.intensity < 1); if (l && size > 1.5) { l.position.copy(at); l.intensity = 60; l.color.setHex(col); } }
    beam(a: THREE.Vector3, b: THREE.Vector3, col: number, t: number, w: number) { const m = new THREE.Mesh(this.projGeo.c, new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); m.scale.set(w / 0.3, w / 0.3, a.distanceTo(b)); this.scene.add(m); this.beams.push({ m, t }); }
    private fx(dt: number) {
        for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; f.t -= dt; const k = f.t / f.max; f.m.scale.multiplyScalar(1 + dt * 4); (f.m.material as THREE.MeshBasicMaterial).opacity = k; if (f.t <= 0) { this.scene.remove(f.m); (f.m.material as THREE.Material).dispose(); this.flashes.splice(i, 1); } }
        for (let i = this.beams.length - 1; i >= 0; i--) { const b = this.beams[i]; b.t -= dt; (b.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.t * 6); if (b.t <= 0) { this.scene.remove(b.m); (b.m.material as THREE.Material).dispose(); this.beams.splice(i, 1); } }
        for (const l of this.lights) l.intensity = Math.max(0, l.intensity - dt * 200);
        const pos = this.pts.geometry.attributes.position as THREE.BufferAttribute, col = this.pts.geometry.attributes.color as THREE.BufferAttribute; let n = 0;
        for (let i = this.pdata.length - 1; i >= 0; i--) { const p = this.pdata[i]; p.t -= dt; if (p.t <= 0) { this.pdata.splice(i, 1); continue; } p.v.y -= 9 * dt; p.p.addScaledVector(p.v, dt); if (p.p.y < 0.05) { p.p.y = 0.05; p.v.y *= -0.4; } const k = p.t / p.max; if (n < 2400) { pos.setXYZ(n, p.p.x, p.p.y, p.p.z); col.setXYZ(n, p.c.r * k * 2, p.c.g * k * 2, p.c.b * k * 2); n++; } }
        this.pts.geometry.setDrawRange(0, n); pos.needsUpdate = col.needsUpdate = true;
        this.hurtT = Math.max(0, this.hurtT - dt); this.hitT = Math.max(0, this.hitT - dt); this.feed.forEach(f => f.t -= dt); this.feed = this.feed.filter(f => f.t > 0);
    }
    render(dt: number) {
        const P = this.player; if (!P) { this.composer.render(); return; } const c = this.camera, sh = this.shake; this.shake = Math.max(0, this.shake - dt * 2);
        if (this.camMode === 'tps') { const I = this.input; const back = new THREE.Vector3(Math.sin(I.yaw), 0, Math.cos(I.yaw)); const right = new THREE.Vector3(Math.cos(I.yaw), 0, -Math.sin(I.yaw)); const want = P.pos.clone().addScaledVector(back, 5.5).addScaledVector(right, 1.2).setY(2.8 + I.pitch * 3);
            c.position.lerp(want, Math.min(1, dt * 14)); c.lookAt(P.pos.clone().addScaledVector(back, -12).addScaledVector(right, 1.2).setY(1.8 - I.pitch * 8)); P.yaw = I.yaw + Math.PI; }
        else { const want = P.pos.clone().add(new THREE.Vector3(0, 23, 15)); c.position.lerp(want, Math.min(1, dt * 6)); c.lookAt(P.pos.x, 0, P.pos.z + 1.5); }
        if (sh > 0) c.position.add(new THREE.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
        this.composer.render();
    }
}
