import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { World, Ent, DX, DY, ckey, tkey, DAY } from '../sim/world';
import { Player } from '../game/player';
import { ChunkData } from '../world/gen';
import { BUILDING, CHUNK, ITEM, ITEMS } from '../data/defs';
import { audio } from '../core/audio';
import { Saves, Settings } from '../core/save';
import { initMaterials, M, beltTex, buildingModel, playerModel, bugModel, nestModel, droneModel, itemGeometries, itemShape, tex } from './models';
import { buildChunk, ChunkMesh } from './terrain';
import { creature, animate as animateCreature, animateDeath } from './enemies';
import { VFX } from './vfx';
import { Atmosphere } from './atmos';
import { ENEMY } from '../sim/world';
import type { UI } from '../ui/ui';

const NAMES = Object.fromEntries(Object.entries(ITEM).map(([k, v]) => [k, v.name]));
type Q = 'ultra' | 'high' | 'medium' | 'low';
interface Fx { s: THREE.Sprite; vx: number; vy: number; vz: number; life: number; max: number; grow: number; kind: 'smoke' | 'spark' }

/**
 * 3D view of the factory: three.js WebGL renderer with PBR materials, image-based lighting from a
 * physical sky, soft shadow mapping, GTAO ambient occlusion, bloom, fog and a day/night cycle.
 * Also owns input (building, mining, camera) and the glue between simulation, UI and audio.
 * demo = true renders a showcase factory with an orbiting camera for the main menu.
 */
export class GameView {
    world!: World; player!: Player; ui: UI | null;
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(38, 1, 0.3, 900);
    composer!: EffectComposer; bloom!: UnrealBloomPass; gtao: GTAOPass | null = null;
    sun!: THREE.DirectionalLight; hemi!: THREE.HemisphereLight; sky!: Sky; private skyScene = new THREE.Scene(); private pmrem: THREE.PMREMGenerator; private envRT: THREE.WebGLRenderTarget | null = null; private envT = 999; private lastElev = -99;
    private water!: THREE.Mesh; private fogPlanes!: THREE.InstancedMesh;
    private worker: Worker; private pending = new Set<number>();
    private chunks = new Map<number, ChunkMesh>(); private dirty = new Set<number>();
    private views = new Map<Ent, THREE.Group>();
    private items: Record<string, THREE.InstancedMesh> = {}; private itemColor: Record<string, THREE.Color> = {};
    private enemyMeshes = new Map<number, THREE.Group>(); private nestMeshes = new Map<number, THREE.Group>();
    private pModel!: THREE.Group; private droneMeshes: THREE.Group[] = [];
    private fx: Fx[] = []; private smokeMat!: THREE.SpriteMaterial; private sparkMat!: THREE.SpriteMaterial;
    private tracers!: THREE.LineSegments; private lines: { a: THREE.Vector3; b: THREE.Vector3; t: number; c: THREE.Color }[] = [];
    private bars: THREE.Sprite[] = []; private barN = 0;
    private lights: THREE.PointLight[] = []; private flashes: { p: THREE.Vector3; t: number }[] = [];
    private ghost: THREE.Group | null = null; private ghostId = ''; private outline!: THREE.LineLoop; private ring!: THREE.Mesh; private rangeLine!: THREE.LineLoop;
    // camera
    target = new THREE.Vector3(0.5, 0, 0.5); yaw = -0.75; pitch = 0.92; dist = 34; private follow = true;
    cameras = { main: { worldView: { x: 0, y: 0, width: 1, height: 1 } } };
    private rect = { x0: 0, y0: 0, x1: 1, y1: 1 };
    // game
    cursorItem: string | null = null; dir = 0; paused = false;
    hotbar: (string | null)[] = ['belt', 'inserter', 'burner-miner', 'miner', 'furnace', 'chest', 'pole', 'generator', 'assembler', 'lab'];
    private acc = 0; private t = 0; private keys = new Set<string>(); private mouse = new THREE.Vector2(); private btn = [false, false, false];
    private pan: { x: number; y: number; t: THREE.Vector3; yaw: number; rot: boolean } | null = null;
    private lastTile: [number, number] | null = null; private lastPlaced = -1; private mineInfo: { progress: number; label: string } | null = null;
    private autosaveT = 0; private demoT = 0; private ray = new THREE.Raycaster(); private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    private off: (() => void)[] = [];
    vfx!: VFX; atmos!: Atmosphere; speed = 1; private waveZoom = 0;
    private corpseMeshes = new Map<number, THREE.Group>(); private shotMeshes = new Map<number, THREE.Object3D>(); private domes = new Map<Ent, THREE.Mesh>();
    private wires!: THREE.LineSegments; private wireSig = ''; private domeMat!: THREE.ShaderMaterial; private stains = new Map<Ent, THREE.Mesh>();

    constructor(public renderer: THREE.WebGLRenderer, opts: { seed: number; save?: any; demo?: boolean }, ui: UI | null) {
        this.ui = ui; const demo = !!opts.demo;
        if (!M.steel) initMaterials();
        this.pmrem = new THREE.PMREMGenerator(renderer);
        Ent.seq = 1;
        this.world = new World(opts.seed, {
            notify: (t, k) => this.ui?.notify(t, k), sfx: (n, x, y) => this.sfx(n, x, y), fx: (t, x, y, x2, y2) => this.effect(t, x, y, x2, y2),
            added: e => this.addView(e), removed: e => this.removeView(e),
            chunk: (cx, cy, kind) => { if (kind === 'dirty') this.dirty.add(ckey(cx, cy)); }
        });
        this.player = new Player(this.world);
        (this.world as any).onHurt = (d: number) => { if (this.player.hurt(d)) this.ui?.notify('Вы погибли и очнулись на базе', 'bad'); this.sfx('hurt'); this.ui?.hurtFlash(); };
        this.worker = new Worker(new URL('../workers/worldgen.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<{ d: ChunkData }>) => { const d = e.data.d; this.pending.delete(ckey(d.cx, d.cy)); this.world.addChunk(d); };
        this.setupScene();
        this.setupPost();
        if (demo) this.buildDemo();
        else if (opts.save) this.loadSave(opts.save);
        else this.newGame();
        this.target.set(this.player.x, 0, this.player.y);
        if (!demo) { this.setupInput(); this.ui?.attach(this as any); this.ui?.notify(opts.save ? 'Игра загружена' : 'Добро пожаловать на фронтир! Добудьте камень и уголь, поставьте буры и печи.', 'info'); }
        this.resize();
    }
    get demo(): boolean { return (this as any)._demo ?? false; }

    // ================================================================== scene
    private setupScene() {
        const s = this.scene;
        this.sky = new Sky(); this.sky.scale.setScalar(4000); this.skyScene.add(this.sky);
        const u = this.sky.material.uniforms; u.turbidity.value = 7; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.86;
        const skyView = new Sky(); skyView.scale.setScalar(800); skyView.material = this.sky.material; s.add(skyView); (this as any).skyView = skyView;
        s.fog = new THREE.FogExp2('#c9a07a', 0.0065);
        this.hemi = new THREE.HemisphereLight('#ffe2c0', '#3a3428', 0.5); s.add(this.hemi);
        this.sun = new THREE.DirectionalLight('#ffd0a0', 3); this.sun.castShadow = true;
        this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.035; s.add(this.sun); s.add(this.sun.target);
        for (let i = 0; i < 8; i++) { const l = new THREE.PointLight('#ffb070', 0, 9, 2); s.add(l); this.lights.push(l); }
        // water: reflective PBR plane following the camera
        const wn = tex('dirt_normal', false, 80);
        this.water = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1a4258', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.86, normalMap: wn, normalScale: new THREE.Vector2(0.15, 0.15) }));
        this.water.position.y = -0.2; this.water.receiveShadow = true; s.add(this.water);
        this.fogPlanes = new THREE.InstancedMesh(new THREE.PlaneGeometry(CHUNK, CHUNK).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#05070a', transparent: true, opacity: 0.62, depthWrite: false, fog: false }), 400); this.fogPlanes.count = 0; this.fogPlanes.frustumCulled = false; this.fogPlanes.renderOrder = 5; s.add(this.fogPlanes);
        // belt items: one InstancedMesh per shape, colour per instance
        const geos = itemGeometries();
        for (const [k, g] of Object.entries(geos)) { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.5 }), 6000); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.castShadow = true; m.frustumCulled = false; s.add(m); this.items[k] = m; }
        for (const it of ITEMS) this.itemColor[it.id] = new THREE.Color(it.color);
        this.pModel = playerModel(); s.add(this.pModel);
        this.vfx = new VFX(s); this.atmos = new Atmosphere(s);
        // glowing power lines between poles
        this.wires = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color(0.5, 1.6, 2.6), toneMapped: false, transparent: true, opacity: 0.75 })); this.wires.frustumCulled = false; s.add(this.wires);
        // energy-shield dome: fresnel rim + hex pattern + hit pulse
        this.domeMat = new THREE.ShaderMaterial({
            uniforms: { t: { value: 0 }, hit: { value: 0 }, col: { value: new THREE.Color(0.3, 1.4, 2.2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
            vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vP = position; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }',
            fragmentShader: 'uniform float t; uniform float hit; uniform vec3 col; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.5); vec2 h = vP.xz * 1.6 + vec2(vP.y * 0.8); float hex = smoothstep(0.88, 1.0, max(abs(sin(h.x * 3.0)), abs(sin((h.x * 0.5 + h.y * 0.866) * 3.0)))); float scan = smoothstep(0.96, 1.0, sin(vP.y * 2.0 - t * 2.0)); gl_FragColor = vec4(col * (f * 0.55 + hex * 0.08 + scan * 0.12 + hit * 0.5), 1.0); }'
        });
        // effects
        const soft = (c0: string, c1: string) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
        this.smokeMat = new THREE.SpriteMaterial({ map: soft('rgba(150,145,140,.75)', 'rgba(120,115,110,0)'), transparent: true, depthWrite: false });
        this.sparkMat = new THREE.SpriteMaterial({ map: soft('rgba(255,255,255,1)', 'rgba(255,140,40,0)'), color: new THREE.Color(4, 2.4, 1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 6), 3)); lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(600 * 6), 3));
        this.tracers = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true })); this.tracers.frustumCulled = false; s.add(this.tracers);
        const bgM = new THREE.SpriteMaterial({ color: '#000', opacity: 0.6, transparent: true, depthTest: false });
        for (let i = 0; i < 120; i++) { const sp = new THREE.Sprite(i % 2 ? new THREE.SpriteMaterial({ color: '#5aff5a', depthTest: false }) : bgM); sp.renderOrder = 10 + (i % 2); sp.visible = false; s.add(sp); this.bars.push(sp); }
        this.outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 0, 1), new THREE.Vector3(0, 0, 1)]), new THREE.LineBasicMaterial({ color: '#ffd04a', toneMapped: false }));
        s.add(this.outline);
        this.rangeLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos(i / 64 * Math.PI * 2), 0, Math.sin(i / 64 * Math.PI * 2)))), new THREE.LineBasicMaterial({ color: '#ff6a5a', transparent: true, opacity: 0.6 })); this.rangeLine.visible = false; s.add(this.rangeLine);
        this.ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 0.6), toneMapped: false, side: THREE.DoubleSide, depthTest: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; this.ring.renderOrder = 20; s.add(this.ring);
    }
    private setupPost() {
        const r = this.renderer;
        this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        try { this.gtao = new GTAOPass(this.scene, this.camera, 1, 1); (this.gtao as any).updateGtaoMaterial?.({ radius: 0.9, distanceExponent: 1.5, thickness: 1.2, scale: 1.2 }); (this.gtao as any).blendIntensity = 0.95; this.composer.addPass(this.gtao); } catch { this.gtao = null; }
        this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.85); this.composer.addPass(this.bloom);
        this.composer.addPass(this.atmos.godrays); this.composer.addPass(this.atmos.tilt);
        this.composer.addPass(new OutputPass());
        this.applyQuality();
    }
    applyQuality() {
        const q = ((Settings.data as any).quality || 'high') as Q;
        const sm = q === 'ultra' ? 4096 : q === 'low' ? 1024 : 2048;
        this.sun.shadow.mapSize.set(sm, sm); this.sun.shadow.map?.dispose(); (this.sun.shadow as any).map = null;
        this.renderer.shadowMap.enabled = q !== 'low'; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        if (this.gtao) this.gtao.enabled = q === 'ultra' || q === 'high';
        this.bloom.enabled = q !== 'low';
        this.atmos.godrays.enabled = q === 'ultra' || q === 'high'; this.atmos.tilt.enabled = (q === 'ultra' || q === 'high') && (Settings.data as any).dof !== false;
        this.atmos.clouds.forEach(c => c.visible = q !== 'low'); this.atmos.dust.visible = q !== 'low';
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'ultra' ? 2 : q === 'low' ? 1 : 1.5));
        this.resize();
    }
    resize() {
        const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
        this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); this.bloom.resolution.set(w / 2, h / 2);
        if (this.gtao) this.gtao.setSize(w * this.renderer.getPixelRatio(), h * this.renderer.getPixelRatio());
    }

    // ================================================================== start
    private newGame() {
        for (const [id, n] of [['burner-miner', 3], ['furnace', 2], ['iron-plate', 20], ['coal', 20], ['wood', 10], ['ammo', 10], ['stone', 10]] as [string, number][]) this.player.inv.add(id, n);
        for (let cy = -2; cy <= 1; cy++) for (let cx = -2; cx <= 1; cx++) this.world.reveal(cx, cy);
    }
    private loadSave(s: any) {
        this.world.restore(s);
        const p = s.player || {}; this.world.player.x = p.x ?? 0.5; this.world.player.y = p.y ?? 0.5; this.world.player.hp = p.hp ?? 250;
        this.player.inv.load(p.inv); if (Array.isArray(s.hotbar)) this.hotbar = s.hotbar;
        for (const e of this.world.ents) this.refreshView(e);
    }
    save(slot: string) {
        const P = this.player;
        const data = this.world.serialize({ player: { x: P.x, y: P.y, hp: P.hp, inv: P.inv.list() }, hotbar: this.hotbar });
        return Saves.put(slot, data, { seed: this.world.seed, playTime: this.world.playTime, buildings: this.world.ents.size, research: this.world.research.done.size })
            .then(() => this.ui?.notify(slot === 'auto' ? 'Автосохранение' : `Сохранено в слот ${slot}`, 'good'));
    }
    /** Main-menu showcase: a working factory district with every kind of building. */
    private buildDemo() {
        (this as any)._demo = true;
        const W = this.world;
        for (let cy = -4; cy <= 3; cy++) for (let cx = -4; cx <= 3; cx++) W.reveal(cx, cy);
        const put = (id: string, x: number, y: number, d = 0) => { if (!W.canPlace(id, x, y, d)) return W.place(id, x, y, d); return null; };
        // main bus: three belt lines with inserters and machine rows
        for (let x = -14; x <= 30; x++) { put('belt', x, 0, 0); put('belt', x, 5, 2); put('belt', x, 9, 0); }
        for (let x = -12; x <= 26; x += 4) { put('inserter', x + 1, 1, 1); put('assembler', x, 2); put('inserter', x + 1, 6, 1); }
        for (let x = -12; x <= 28; x += 3) put(x % 2 ? 'furnace' : 'e-furnace', x, 7);
        for (let x = -12; x <= 28; x += 4) put([`chem-plant`, 'refinery', 'lab', 'tank'][((x + 12) / 4) % 4], x, 10);
        for (let x = -12; x <= 30; x += 6) { put('pole', x, -1); put('pole', x, 4); put('pole', x, 13); put('lamp', x + 3, -1); }
        // mining field on the iron patch, power plants, solar and wind farm, defences
        for (let y = -15; y <= -4; y += 3) for (let x = 9; x <= 20; x += 3) put('miner', x, y, 3);
        for (let x = 33; x <= 45; x += 4) { put('generator', x, 0); put('steam-engine', x, 4); }
        put('reactor', 34, 9); put('radar', 40, 9); put('accumulator', 44, 9); put('accumulator', 44, 11);
        for (let y = -2; y <= 10; y += 3) for (let x = -28; x <= -19; x += 3) put('solar', x, y);
        for (let y = -10; y <= 14; y += 4) put('wind-turbine', -33, y);
        for (let x = -14; x <= 30; x++) put('wall', x, 18); for (let x = -10; x <= 28; x += 8) put(x % 16 ? 'turret' : 'laser-turret', x, 15);
        put('repair-station', 4, 15); put('chest', -15, 0); put('splitter', 31, 9, 0); put('pumpjack', -8, -12);
        W.time = 128;      // golden hour
        this.player.x = 8; this.player.y = 4;
    }

    // ================================================================== input
    private setupInput() {
        const cv = this.renderer.domElement;
        const on = <K extends keyof WindowEventMap>(t: EventTarget, ev: K | string, fn: (e: any) => void, opt?: any) => { t.addEventListener(ev, fn, opt); this.off.push(() => t.removeEventListener(ev, fn, opt)); };
        on(window, 'keydown', (ev: KeyboardEvent) => {
            if ((ev.target as HTMLElement)?.tagName === 'INPUT') return;
            const c = ev.code; this.keys.add(c);
            if (c === 'Escape') { if (this.cursorItem) this.cursorItem = null; else this.ui?.escape(); return; }
            if (this.paused) return;
            if (c === 'KeyR') this.rotate(ev.shiftKey ? -1 : 1);
            else if (c === 'KeyQ') this.pipette();
            else if (c === 'KeyE' || c === 'KeyI' || c === 'Tab') { ev.preventDefault(); this.ui?.toggle('inventory'); }
            else if (c === 'KeyT') this.ui?.toggle('research'); else if (c === 'KeyP') this.ui?.toggle('stats'); else if (c === 'KeyY') this.ui?.toggle('energy');
            else if (c === 'KeyM') this.ui?.toggleMap(); else if (c === 'KeyH') this.ui?.toggle('help');
            else if (c === 'KeyF') { const n = this.player.pickupBelts(); if (n) { this.sfx('pickup'); this.ui?.notify(`Подобрано с конвейеров: ${n}`, 'info'); } }
            else if (c === 'KeyG') { if (this.player.deployDrone()) { this.ui?.notify('Боевой дрон запущен', 'good'); this.sfx('zap'); } else this.ui?.notify('Нет боевых дронов (исследуйте Робототехнику)', 'warn'); }
            else if (c === 'Space') { this.follow = true; ev.preventDefault(); }
            else if (/^Digit[0-9]$/.test(c)) this.selectHotbar((parseInt(c.slice(5)) + 9) % 10);
        });
        on(window, 'keyup', (ev: KeyboardEvent) => this.keys.delete(ev.code));
        on(window, 'blur', () => this.keys.clear());
        on(cv, 'contextmenu', (e: Event) => e.preventDefault());
        on(cv, 'wheel', (e: WheelEvent) => { e.preventDefault(); this.dist = THREE.MathUtils.clamp(this.dist * (e.deltaY > 0 ? 1.12 : 0.89), 9, 110); }, { passive: false });
        on(cv, 'pointermove', (e: PointerEvent) => {
            this.mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
            if (this.pan) {
                const dx = e.clientX - this.pan.x, dy = e.clientY - this.pan.y;
                if (this.pan.rot) { this.yaw = this.pan.yaw - dx * 0.006; this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0015, 0.45, 1.35); this.pan.y = e.clientY; }
                else { const k = this.dist * 0.0016, c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.target.set(this.pan.t.x + (-dx * c - dy * s * 1.3) * k, 0, this.pan.t.z + (dx * s - dy * c * 1.3) * k); }
            }
            if (this.btn[0] && this.cursorItem) this.leftAction(false);
        });
        on(cv, 'pointerdown', (e: PointerEvent) => {
            audio.init(); this.btn[e.button] = true;
            if (e.button === 1 || (e.button === 0 && e.altKey)) { e.preventDefault(); this.pan = { x: e.clientX, y: e.clientY, t: this.target.clone(), yaw: this.yaw, rot: e.shiftKey || e.altKey }; this.follow = this.pan.rot ? this.follow : false; return; }
            if (e.button === 0) { this.lastPlaced = -1; this.lastTile = null; this.leftAction(true); }
        });
        on(window, 'pointerup', (e: PointerEvent) => { this.btn[e.button] = false; this.pan = null; });
        on(window, 'resize', () => this.resize());
    }
    selectHotbar(i: number) { const id = this.hotbar[i]; if (!id) return; this.cursorItem = this.cursorItem === id ? null : id; this.sfx('click'); }
    private rotate(d: number) {
        if (!this.cursorItem) { const [x, y] = this.tileAt(), e = this.world.at(x, y); if (e && e.def.rotatable && e.kind !== 'splitter' && e.kind !== 'underground') { e.dir = (e.dir + 4 + d) % 4; this.refreshView(e); this.sfx('click'); } return; }
        this.dir = (this.dir + 4 + d) % 4;
    }
    private pipette() {
        if (this.cursorItem) { this.cursorItem = null; return; }
        const [x, y] = this.tileAt(), e = this.world.at(x, y);
        if (e) { this.dir = e.dir; this.cursorItem = e.def.id; if (!this.player.inv.count(e.def.id)) this.ui?.notify(`Нет в инвентаре: ${NAMES[e.def.id]}`, 'warn'); }
    }
    /** Tile under the mouse: ray from the camera through the cursor, intersected with the ground plane. */
    tileAt(): [number, number] {
        this.ray.setFromCamera(this.mouse, this.camera); const p = new THREE.Vector3();
        if (!this.ray.ray.intersectPlane(this.ground, p)) return [Math.floor(this.target.x), Math.floor(this.target.z)];
        return [Math.floor(p.x), Math.floor(p.z)];
    }
    private leftAction(first: boolean) {
        if (!this.ui || this.ui.blocking()) return;
        const [tx, ty] = this.tileAt();
        if (!this.cursorItem) { if (first) { const e = this.world.at(tx, ty); if (e) { this.ui.openBuilding(e); this.sfx('click'); } } return; }
        const id = this.cursorItem, def = BUILDING[id]; if (!def) return;
        if (!first && this.lastTile && def.kind === 'belt') {
            const dx = tx - this.lastTile[0], dy = ty - this.lastTile[1];
            if (Math.abs(dx) + Math.abs(dy) === 1) { this.dir = dx > 0 ? 0 : dx < 0 ? 2 : dy > 0 ? 1 : 3; const prev = this.world.at(this.lastTile[0], this.lastTile[1]); if (prev && prev.kind === 'belt' && prev.id === this.lastPlaced && prev.dir !== this.dir) { prev.dir = this.dir; this.refreshView(prev); } }
        }
        if (this.lastTile && this.lastTile[0] === tx && this.lastTile[1] === ty && !first) return;
        this.lastTile = [tx, ty];
        const [w, h] = this.world.dims(def, this.dir), x = tx - Math.floor((w - 1) / 2), y = ty - Math.floor((h - 1) / 2);
        if (!this.player.inv.count(id)) { if (first) { this.ui.notify(`Нет в инвентаре: ${NAMES[id]}`, 'warn'); this.sfx('error'); } return; }
        if (Math.hypot(tx + 0.5 - this.player.x, ty + 0.5 - this.player.y) > 16) { if (first) { this.ui.notify('Слишком далеко', 'warn'); this.sfx('error'); } return; }
        const err = this.world.canPlace(id, x, y, this.dir); if (err) { if (first) { this.ui.notify(err, 'warn'); this.sfx('error'); } return; }
        this.player.inv.remove(id);
        const e = this.world.place(id, x, y, this.dir); this.lastPlaced = e.id;
        this.sfx(def.kind === 'pole' ? 'zap' : 'build'); this.burst(e.cx, 0.3, e.cy, 6, 'smoke');
        if (!this.player.inv.count(id)) this.cursorItem = null;
    }

    // ================================================================== entity views
    private modelId(e: Ent) { return e.kind === 'underground' ? (e.out ? 'underground_out' : 'underground_in') : e.def.id; }
    private addView(e: Ent) {
        const g = buildingModel(this.modelId(e)); g.userData.mid = this.modelId(e);
        g.position.set(e.x + e.w / 2, 0, e.y + e.h / 2);
        g.rotation.y = e.def.rotatable ? -e.dir * Math.PI / 2 : 0;
        const p: Record<string, THREE.Object3D | undefined> = {}; for (const n of ['spin', 'arm', 'hand', 'beam', 'fly', 'head', 'dish', 'rotor', 'glow', 'smoke']) p[n] = g.getObjectByName(n);
        g.userData.p = p; g.userData.ph = Math.random() * 6;
        this.scene.add(g); this.views.set(e, g);
        if (e.kind === 'underground' && e.partner) this.refreshView(e.partner);
    }
    refreshView(e: Ent) {
        const g = this.views.get(e); if (!g) return;
        if (g.userData.mid !== this.modelId(e)) { this.removeView(e); this.addView(e); return; }
        g.rotation.y = e.def.rotatable ? -e.dir * Math.PI / 2 : 0;
    }
    private removeView(e: Ent) {
        const g = this.views.get(e); if (!g) return;
        this.scene.remove(g); this.views.delete(e);
        if (e.kind === 'underground' && e.partner) this.refreshView(e.partner);
        this.ui?.closeBuildingIf(e);
    }

    // ================================================================== chunks
    private request(cx: number, cy: number) { const k = ckey(cx, cy); if (this.world.hasChunk(cx, cy) || this.pending.has(k)) return; this.pending.add(k); this.worker.postMessage({ id: k, seed: this.world.seed, cx, cy }); }
    private stream() {
        const W = this.world, r = this.rect;
        const c0x = Math.floor(r.x0 / CHUNK) - 1, c1x = Math.floor(r.x1 / CHUNK) + 1, c0y = Math.floor(r.y0 / CHUNK) - 1, c1y = Math.floor(r.y1 / CHUNK) + 1;
        if (!this.demo) { const pcx = Math.floor(this.player.x / CHUNK), pcy = Math.floor(this.player.y / CHUNK); for (let cy = pcy - 2; cy <= pcy + 2; cy++) for (let cx = pcx - 2; cx <= pcx + 2; cx++) { if (W.hasChunk(cx, cy)) W.reveal(cx, cy); else this.request(cx, cy); } }
        let built = 0, fogN = 0; const m = new THREE.Matrix4();
        for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
            const k = ckey(cx, cy);
            const seen = W.explored.has(k);
            // fog of war: unexplored land is drawn, but under a dark veil and without nests
            if (!seen && fogN < 400) { m.makeTranslation(cx * CHUNK + CHUNK / 2, 2.6, cy * CHUNK + CHUNK / 2); this.fogPlanes.setMatrixAt(fogN++, m); }
            if (!W.hasChunk(cx, cy)) { this.request(cx, cy); continue; }
            if (this.dirty.has(k)) { this.dirty.delete(k); this.dropChunk(k); }
            if (!this.chunks.has(k) && built < (this.chunks.size < 30 ? 24 : 6)) { const c = buildChunk(W, cx, cy, M.stone); this.scene.add(c.group); this.chunks.set(k, c); built++; }
            if (seen) this.syncNests(cx, cy);
        }
        this.fogPlanes.count = fogN; this.fogPlanes.instanceMatrix.needsUpdate = true;
        for (const k of [...this.chunks.keys()]) { const cx = Math.floor(k / 65536) - 32768, cy = (k % 65536) - 32768; if (cx < c0x - 2 || cx > c1x + 2 || cy < c0y - 2 || cy > c1y + 2) this.dropChunk(k); }
    }
    private dropChunk(k: number) { const c = this.chunks.get(k); if (!c) return; this.scene.remove(c.group); c.geo.dispose(); c.inst.forEach(i => i.dispose()); this.chunks.delete(k); }
    private syncNests(cx: number, cy: number) {
        for (const n of this.world.nests.values()) if (n.alive && !this.nestMeshes.has(n.key) && Math.floor(n.x / CHUNK) === cx && Math.floor(n.y / CHUNK) === cy) { const g = nestModel(); g.position.set(n.x, 0, n.y); g.scale.setScalar(1.3); this.scene.add(g); this.nestMeshes.set(n.key, g); }
    }

    // ================================================================== effects
    sfx(n: string, x?: number, y?: number) { if (this.demo) return; if (x !== undefined && y !== undefined) { const d = Math.hypot(x - this.player.x, y - this.player.y); if (d > 34) return; audio.play(n, 1 - d / 36); } else audio.play(n); }
    private burst(x: number, y: number, z: number, n: number, kind: 'smoke' | 'spark', spd = 1) {
        for (let i = 0; i < n; i++) {
            let f = this.fx.find(q => q.life <= 0 && q.kind === kind);
            if (!f) { if (this.fx.length > 700) return; const s = new THREE.Sprite(kind === 'smoke' ? this.smokeMat : this.sparkMat); this.scene.add(s); f = { s, vx: 0, vy: 0, vz: 0, life: 0, max: 1, grow: 0, kind }; this.fx.push(f); }
            f.s.visible = true; f.s.position.set(x, y, z);
            if (kind === 'smoke') { f.vx = (Math.random() - 0.3) * 0.4 * spd; f.vy = (0.8 + Math.random() * 0.6) * spd; f.vz = (Math.random() - 0.5) * 0.4 * spd; f.max = f.life = 3 + Math.random() * 1.5; f.grow = 1.1; f.s.scale.setScalar(0.5); }
            else { const a = Math.random() * 6.28, v = (2 + Math.random() * 5) * spd; f.vx = Math.cos(a) * v; f.vz = Math.sin(a) * v; f.vy = 2 + Math.random() * 4 * spd; f.max = f.life = 0.4 + Math.random() * 0.4; f.grow = 0; f.s.scale.setScalar(0.18); }
        }
    }
    private effect(t: string, x: number, y: number, x2 = 0, y2 = 0) {
        const V = this.vfx, line = (c: THREE.Color, life: number) => this.lines.push({ a: new THREE.Vector3(x, 0.9, y), b: new THREE.Vector3(x2, 0.4, y2), t: life, c });
        const near = (k: number) => { const d = Math.hypot(x - this.target.x, y - this.target.z); if (d < 30) V.trauma = Math.min(1, V.trauma + k * (1 - d / 30)); };
        switch (t) {
            case 'shot': { line(new THREE.Color(4, 3.2, 1.5), 0.05); V.emit('spark', x2, 0.4, y2, 2, 0.5); const a = Math.atan2(y2 - y, x2 - x); V.emit('glow', x + Math.cos(a) * 1.4, 1.0, y + Math.sin(a) * 1.4, 1, 0, 0.7); break; }
            case 'laser': { V.beam(new THREE.Vector3(x, 0.98, y).add(new THREE.Vector3(Math.cos(Math.atan2(y2 - y, x2 - x)), 0, Math.sin(Math.atan2(y2 - y, x2 - x))).multiplyScalar(0.9)), new THREE.Vector3(x2, 0.5, y2), new THREE.Color(1.2, 3.5, 8), 0.18, 0.07); V.emit('spark', x2, 0.5, y2, 5, 0.6); V.emit('glow', x2, 0.5, y2, 1, 0, 0.8); break; }
            case 'repair': line(new THREE.Color(0.6, 5, 1), 0.2); break;
            case 'launch': { const a = Math.atan2(y2 - y, x2 - x); V.emit('smoke', x - Math.cos(a), 1.1, y - Math.sin(a), 4, 0.6, 0.6); V.emit('glow', x, 1.2, y, 1, 0, 1); break; }
            case 'flame': V.flame(new THREE.Vector3(x + (x2 - x) * 0.09, 1.0, y + (y2 - y) * 0.09), new THREE.Vector3(x2, 0.5, y2)); if (Math.random() < 0.2) this.vfx.flashes.push({ p: new THREE.Vector3(x2 * 0.3 + x * 0.7, 1.2, y2 * 0.3 + y * 0.7), t: 0.12, c: new THREE.Color('#ff8a3a'), i: 20 }); if (Math.random() < 0.05) V.decal('scorch', x2 * 0.5 + x * 0.5, y2 * 0.5 + y * 0.5, 1.4, 25); break;
            case 'explosion': V.explosion(x, y, Math.max(0.8, x2 || 1)); near(0.5); break;
            case 'bigdeath': V.explosion(x, y, 2.4); V.emit('goo', x, 0.8, y, 40, 1.4); V.decal('acid', x, y, 5, 60); V.decal('crack', x, y, 6, 80); near(0.9); break;
            case 'splat': V.emit('goo', x, 0.5, y, 14, 0.8); V.decal('acid', x, y, 1.0 + (x2 || 1) * 0.6, 30); break;
            case 'acidSplash': V.emit('acid', x, 0.3, y, 16, 0.8); V.decal('acid', x, y, 1.8, 20); break;
            case 'shieldHit': { const d = this.domes.get(this.world.at(Math.floor(x), Math.floor(y))!); if (d) d.userData.hit = 1; V.emit('glow', x2, 1, y2, 1, 0, 1.4); V.emit('spark', x2, 1, y2, 4, 0.5); break; }
            case 'dirt': V.emit('dirt', x, 0.1, y, 2, 0.4, 0.6); if (Math.random() < 0.3) V.decal('crack', x, y, 1.2, 15); break;
            case 'emerge': V.emit('dirt', x, 0.2, y, 18, 1.6, 1.4); V.debrisBurst(x, 0.2, y, 22, 1.1); V.ring(x, y, 4, 0.6, new THREE.Color(1.2, 0.9, 0.6)); V.decal('crack', x, y, 3.5, 60); near(0.4); break;
            case 'stomp': V.ring(x, y, 7, 0.7, new THREE.Color(1.6, 1.2, 0.8)); V.emit('dirt', x, 0.2, y, 14, 1.2, 1.6); V.debrisBurst(x, 0.2, y, 12, 0.8); V.decal('crack', x, y, 4, 50); near(0.7); break;
            case 'spawn': V.emit('goo', x, 0.6, y, 12, 0.6); V.ring(x, y, 2.5, 0.5, new THREE.Color(2, 0.4, 1.6)); break;
            case 'wave': this.waveZoom = 1; break;
            case 'hurt': near(0.25); break;
        }
    }
    private bar(x: number, y: number, z: number, w: number, f: number, col?: string) {
        if (this.barN + 2 > this.bars.length) return;
        const bg = this.bars[this.barN++], fg = this.bars[this.barN++];
        bg.visible = fg.visible = true; bg.position.set(x, y, z); bg.scale.set(w, 0.09, 1);
        fg.scale.set(w * Math.max(0.02, f), 0.07, 1); fg.position.set(x, y, z); fg.center.set(0.5 / Math.max(0.02, f) * (f) + (0.5 - 0.5 / Math.max(0.02, f) * f) + (1 - f) * 0.5 / Math.max(0.02, f) * 0, 0.5);
        fg.center.set(0.5 + (1 - f) / (2 * Math.max(0.02, f)), 0.5);
        (fg.material as THREE.SpriteMaterial).color.set(col || (f > 0.5 ? '#5aff5a' : f > 0.25 ? '#ffc43a' : '#ff4a3a'));
    }

    // ================================================================== sky / time of day
    private updateSky(dt: number) {
        const W = this.world, day = W.daylight(), tt = (W.time % DAY) / DAY;
        const elev = -8 + 46 * day * day + (day > 0 ? 4 : 0), az = 200 + Math.sin(tt * Math.PI * 2) * 70;
        const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elev), THREE.MathUtils.degToRad(az));
        this.sky.material.uniforms.sunPosition.value.copy(sunDir);
        const warm = new THREE.Color('#ff9a4a').lerp(new THREE.Color('#fff1dc'), THREE.MathUtils.clamp((elev - 4) / 30, 0, 1));
        this.sun.color.copy(warm); this.sun.intensity = Math.max(0, Math.min(1, (elev + 2) / 8)) * 3.4;
        this.hemi.intensity = 0.2 + 0.5 * day; this.hemi.color.set(day > 0.2 ? '#ffe2c0' : '#7a8ab8');
        const fogC = new THREE.Color('#0b1020').lerp(new THREE.Color('#c99c74'), Math.min(1, day * 1.6));
        (this.scene.fog as THREE.FogExp2).color.copy(fogC);
        this.renderer.toneMappingExposure = 0.55 + 0.4 * Math.min(1, day * 1.5);
        const S = this.sun, T = this.target;
        const span = THREE.MathUtils.clamp(this.dist * 0.95, 18, 70);
        Object.assign(S.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 260 }); S.shadow.camera.updateProjectionMatrix();
        S.position.copy(T).addScaledVector(sunDir.y > 0.05 ? sunDir : new THREE.Vector3(0.3, 1, 0.2).normalize(), 120); S.target.position.copy(T);
        this.envT += dt;
        if (this.envT > 8 || Math.abs(elev - this.lastElev) > 2.5) { this.envT = 0; this.lastElev = elev; const rt = this.pmrem.fromScene(this.skyScene as any, 0, 1, 2000); this.envRT?.dispose(); this.envRT = rt; this.scene.environment = rt.texture; }
        (this as any).skyView.position.copy(this.camera.position);
        return day;
    }

    // ================================================================== frame
    frame(dms: number) {
        const dt = Math.min(0.1, dms / 1000); this.t += dt;
        const W = this.world, P = this.player;
        if (!this.paused) {
            this.acc += dt * (this.demo ? 1 : this.speed); let n = 0; const lim = 4 * Math.max(1, this.speed);
            while (this.acc >= 1 / 30 && n < lim) { W.tick(1 / 30); this.acc -= 1 / 30; n++; } if (n >= lim) this.acc = 0;
        }
        if (this.demo) this.demoTick(dt);
        else if (!this.paused) this.playerTick(dt);
        this.updateCamera(dt);
        const day = this.updateSky(dt);
        this.stream();
        this.barN = 0;
        this.animate(dt, day);
        this.drawItems();
        this.drawUnits(dt);
        this.drawFx(dt, day);
        this.vfx.update(dt, day); for (const f of this.vfx.flashes) if (!this.flashes.includes(f as any)) this.flashes.push(f as any); this.vfx.flashes.length = 0;
        { const sd = this.sky.material.uniforms.sunPosition.value as THREE.Vector3; this.atmos.update(this.t, this.camera, this.target, sd, day, new THREE.Vector2(innerWidth, innerHeight)); this.domeMat.uniforms.t.value = this.t; }
        this.drawDefense(dt);
        this.drawCursor();
        for (let i = this.barN; i < this.bars.length; i++) this.bars[i].visible = false;
        (this.water.material as THREE.MeshStandardMaterial).normalMap!.offset.set(this.t * 0.01, this.t * 0.006);
        this.water.position.set(Math.round(this.target.x / 10) * 10, -0.2, Math.round(this.target.z / 10) * 10);
        beltTex.offset.x = -(this.t * 1.875) % 1;
        if (!this.demo) {
            let mach = 0, belts = 0; for (const e of this.visible) { if (e.working) mach++; if (e.kind === 'belt' && e.items.length) belts++; }
            audio.ambient(mach, belts, 1 - day); audio.update();
            this.autosaveT += dt; if (Settings.data.autosave > 0 && this.autosaveT > Settings.data.autosave * 60) { this.autosaveT = 0; this.save('auto'); }
            this.ui?.frame(dt, this.mineInfo);
        }
        this.composer.render(dt);
    }
    private demoTick(dt: number) {
        const W = this.world; W.time = 128 + Math.sin(this.t * 0.05) * 6;
        this.demoT -= dt;
        if (this.demoT <= 0) { this.demoT = 0.35; const its = ['iron-ore', 'iron-plate', 'copper-plate', 'gear', 'circuit', 'coal', 'copper-ore', 'steel']; for (const y of [0, 9]) { const b = W.at(-14, y); if (b) W.beltInsert(b, its[Math.floor(Math.random() * its.length)], 0); } const b2 = W.at(30, 5); if (b2) W.beltInsert(b2, its[Math.floor(Math.random() * its.length)], 0); for (const y of [0, 5, 9]) for (const x of [30, -14]) { const e = W.at(x, y); if (e && e.items.length && e.items[0].p > 0.95) e.items.shift(); } }
        this.yaw += dt * 0.025; this.target.set(8 + Math.sin(this.t * 0.03) * 10, 0, 3); this.dist = 46; this.pitch = 0.82;
    }
    private playerTick(dt: number) {
        const P = this.player, k = this.keys, blocked = this.ui?.blocking() && this.ui.panel !== 'building';
        let mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
        if (blocked) mx = my = 0;
        // screen-relative movement: rotate input by camera yaw
        const c = Math.cos(this.yaw), s = Math.sin(this.yaw), rx = mx * c + my * s, ry = -mx * s + my * c;
        P.move(dt, rx, ry); if (mx || my) this.follow = true;
        if (k.has('KeyZ')) this.yaw += dt * 1.2; if (k.has('KeyX')) this.yaw -= dt * 1.2;
        P.update(dt, id => { this.sfx('craft'); this.ui?.crafted(id); });
        for (const sh of P.shots) { this.lines.push({ a: new THREE.Vector3(sh.x, 0.8, sh.y), b: new THREE.Vector3(sh.tx, 0.4, sh.ty), t: 0.05, c: new THREE.Color(4, 3, 1.4) }); this.sfx('shot'); }
        this.mineInfo = null;
        if (this.btn[2] && !this.ui?.blocking()) {
            const [tx, ty] = this.tileAt(), r = P.mineTick(dt, tx, ty);
            if (r) { this.mineInfo = r; if (Math.random() < dt * 6) { this.sfx(r.label.startsWith('Рубка') ? 'chop' : 'mine'); this.burst(tx + 0.5, 0.3, ty + 0.5, 2, 'spark', 0.4); } if (r.done) { this.sfx(r.done === 'remove' ? 'remove' : 'pickup'); this.ui?.refresh(); } }
        } else P.mining = null;
    }
    private updateCamera(dt: number) {
        if (this.follow && !this.demo) this.target.lerp(new THREE.Vector3(this.player.x, 0, this.player.y), Math.min(1, dt * 6));
        const T = this.target, d = this.dist, p = this.pitch;
        this.camera.position.set(T.x + Math.cos(this.yaw) * Math.cos(p) * d * -Math.sin(0) + Math.sin(this.yaw) * Math.cos(p) * d, T.y + Math.sin(p) * d, T.z + Math.cos(this.yaw) * Math.cos(p) * d);
        this.camera.lookAt(T);
        if (this.vfx && this.vfx.trauma > 0) { const k = this.vfx.trauma * this.vfx.trauma * 0.6; this.camera.position.x += (Math.random() - 0.5) * k; this.camera.position.y += (Math.random() - 0.5) * k; this.camera.position.z += (Math.random() - 0.5) * k; }
        if (this.waveZoom > 0) { this.waveZoom = Math.max(0, this.waveZoom - dt * 0.5); this.camera.position.lerp(T, -Math.sin(this.waveZoom * Math.PI) * 0.12); }
        // visible ground rectangle (for streaming, culling, minimap)
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const v = new THREE.Vector3();
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            this.ray.setFromCamera(new THREE.Vector2(sx, sy), this.camera);
            if (!this.ray.ray.intersectPlane(this.ground, v) || v.distanceTo(T) > d * 3) v.copy(this.ray.ray.at(d * 3, new THREE.Vector3())).setY(0);
            x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.z); y1 = Math.max(y1, v.z);
        }
        this.rect = { x0, y0, x1, y1 };
        const wv = this.cameras.main.worldView; wv.x = x0 * 32; wv.y = y0 * 32; wv.width = (x1 - x0) * 32; wv.height = (y1 - y0) * 32;
    }
    private visible: Ent[] = [];
    private animate(dt: number, day: number) {
        const W = this.world, r = this.rect, night = 1 - day, demo = this.demo; this.visible = [];
        const c0x = Math.floor(r.x0 / CHUNK) - 1, c1x = Math.floor(r.x1 / CHUNK) + 1, c0y = Math.floor(r.y0 / CHUNK) - 1, c1y = Math.floor(r.y1 / CHUNK) + 1;
        for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) { const s = W.byChunk.get(ckey(cx, cy)); if (s) for (const e of s) this.visible.push(e); }
        const lit: { p: THREE.Vector3; d: number }[] = [];
        for (const e of this.visible) {
            const g = this.views.get(e); if (!g) continue; const p = g.userData.p as Record<string, THREE.Object3D | undefined>;
            const work = demo || e.working, ph = g.userData.ph as number;
            if (p.spin && work) p.spin.rotation.y += dt * (e.kind === 'miner' ? 7 : 2.5);
            if (p.arm) p.arm.rotation.y = demo ? Math.PI * (0.5 + 0.5 * Math.sin(this.t * 2 + ph)) : Math.PI * (1 - e.arm);
            if (p.beam && work) p.beam.rotation.z = Math.sin(this.t * 2.4 + ph) * 0.28;
            if (p.fly && work) p.fly.rotation.x += dt * 5;
            if (p.head) p.head.rotation.y = demo ? Math.sin(this.t * 0.5 + ph) * 1.5 : -e.aim;
            if (p.dish) p.dish.rotation.y += dt * (demo || e.sat > 0 ? 1.2 : 0);
            if (p.rotor) p.rotor.rotation.x += dt * (1.2 + 3 * W.wind());
            if (p.glow) { const on = e.kind === 'lamp' ? (demo || e.sat > 0.3) && night > 0.25 : e.kind === 'accumulator' ? e.charge > 50 || demo : work; p.glow.visible = on; if (on && (e.kind === 'lamp' || e.kind === 'furnace' || e.def.id === 'generator')) lit.push({ p: g.position, d: 0 }); }
            if (p.smoke && work && Math.random() < dt * (e.kind === 'generator' ? 4 : 2)) { const wp = p.smoke.getWorldPosition(new THREE.Vector3()); this.burst(wp.x, wp.y, wp.z, 1, 'smoke'); }
            if (!demo) {
                if (e.hp < e.def.hp) this.bar(e.cx, 1.8 + e.h * 0.3, e.cy, Math.min(2, e.w * 0.8), e.hp / e.def.hp);
                else if (e.def.power > 0 && e.want && e.sat < 0.5 && Math.floor(this.t * 2) % 2 && e.kind !== 'inserter') this.bar(e.cx, 1.6 + e.h * 0.4, e.cy, 0.35, 1, '#ff3a2a');
            }
        }
        // night: give the nearest lit lamps/furnaces real point lights (fixed pool: no shader recompiles)
        lit.forEach(l => l.d = l.p.distanceToSquared(this.target)); lit.sort((a, b) => a.d - b.d);
        this.lights.forEach((L, i) => { const f = this.flashes[i]; if (f) { L.position.copy(f.p); L.intensity = ((f as any).i || 40) * f.t; L.color.copy((f as any).c || new THREE.Color('#ffb060')); L.distance = 16; return; } const l = lit[i - this.flashes.length]; if (l && night > 0.25) { L.position.set(l.p.x, 2.2, l.p.z); L.intensity = 6 * night; L.color.set('#ffb070'); L.distance = 9; } else L.intensity = 0; });
        this.flashes = this.flashes.filter(f => (f.t -= dt) > 0);
    }
    private drawItems() {
        const counts: Record<string, number> = {}; for (const k in this.items) counts[k] = 0;
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
        const put = (it: string, x: number, y: number, z: number, rot = 0) => {
            const sh = itemShape(it), im = this.items[sh]; const n = counts[sh]; if (n >= 6000) return;
            q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot); v.set(x, y, z); m.compose(v, q, sc); im.setMatrixAt(n, m); im.setColorAt(n, this.itemColor[it]); counts[sh] = n + 1;
        };
        for (const e of this.visible) {
            if (e.kind === 'belt' || e.kind === 'underground') {
                for (const b of e.items) { if (e.kind === 'underground' && ((!e.out && b.p > 0.55) || (e.out && b.p < 0.45))) continue; put(b.it, e.x + 0.5 + DX[e.dir] * (b.p - 0.5), 0.3, e.y + 0.5 + DY[e.dir] * (b.p - 0.5), e.dir * 1.57 + b.p); }
            } else if (e.kind === 'splitter') e.buf.forEach((it, i) => put(it, e.cx, 0.75, e.cy - 0.4 + i * 0.25));
            else if (e.kind === 'inserter' && e.held) { const g = this.views.get(e); const h = g?.getObjectByName('hand'); if (h) { h.getWorldPosition(v); put(e.held, v.x, v.y - 0.05, v.z); } }
        }
        for (const k in this.items) { const im = this.items[k]; im.count = counts[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
    private drawUnits(dt: number) {
        const W = this.world, P = this.player;
        // player
        const pm = this.pModel; pm.visible = !this.demo; pm.position.set(P.x, 0, P.y); pm.rotation.y = -P.facing;
        const sw = P.moving ? Math.sin(P.anim * 1.4) * 0.7 : 0;
        for (const [n, s] of [['legL', 1], ['legR', -1], ['armL', -1], ['armR', 1]] as const) { const o = pm.getObjectByName(n); if (o) o.rotation.z = sw * s; }
        if (P.hp < W.player.max && !this.demo) this.bar(P.x, 1.45, P.y, 0.8, P.hp / W.player.max);
        while (this.droneMeshes.length < P.drones.length) { const d = droneModel(); this.scene.add(d); this.droneMeshes.push(d); }
        this.droneMeshes.forEach((d, i) => { const q = P.drones[i]; d.visible = !!q; if (q) { d.position.set(q.x, 1.6 + Math.sin(this.t * 3 + i) * 0.1, q.y); d.rotation.y += dt * 4; } });
        // enemies: animated creatures, flyers hover, burrowers are hidden underground
        const seen = new Set<number>(), cam = this.target, far = this.dist * 1.6;
        for (const m of W.enemies) {
            seen.add(m.id); let g = this.enemyMeshes.get(m.id);
            if (!g) { g = creature(m.type); this.scene.add(g); this.enemyMeshes.set(m.id, g); }
            g.visible = m.state !== 'under';
            if (!g.visible) continue;
            g.position.set(m.x, m.z, m.y); g.rotation.y = -m.ang;
            if (Math.abs(m.x - cam.x) < far && Math.abs(m.y - cam.z) < far) animateCreature(g, m, this.t);
            const sz = ENEMY[m.type].size;
            if (m.hp < m.max) this.bar(m.x, m.z + 0.6 + sz * 0.55, m.y, 0.5 + sz * 0.25, m.hp / m.max, '#ff5a4a');
        }
        for (const [id, g] of this.enemyMeshes) if (!seen.has(id)) { this.scene.remove(g); this.enemyMeshes.delete(id); }
        // corpses: death animation
        const cs = new Set<number>();
        for (const c of W.corpses) { cs.add(c.id); let g = this.corpseMeshes.get(c.id); if (!g) { g = creature(c.type); g.position.set(c.x, 0, c.y); g.rotation.y = -c.ang; this.scene.add(g); this.corpseMeshes.set(c.id, g); } animateDeath(g, c); }
        for (const [id, g] of this.corpseMeshes) if (!cs.has(id)) { this.scene.remove(g); this.corpseMeshes.delete(id); }
        // projectiles: rockets with smoke trails, glowing acid globs
        const ss = new Set<number>();
        for (const sh of W.shots) {
            ss.add(sh.id); let o = this.shotMeshes.get(sh.id);
            if (!o) {
                if (sh.kind === 'rocket') { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.45, 8).rotateZ(Math.PI / 2), M.steel); const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3, 1), toneMapped: false })); f.position.x = -0.26; g.add(b, f); o = g; }
                else o = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 4.5, 0.6), toneMapped: false }));
                this.scene.add(o); this.shotMeshes.set(sh.id, o);
            }
            const prev = o.position.clone(); o.position.set(sh.x, sh.z, sh.y);
            if (prev.lengthSq() > 0) { const dir = o.position.clone().sub(prev); if (dir.lengthSq() > 1e-6) { o.lookAt(o.position.clone().add(dir)); o.rotateY(-Math.PI / 2); } }
            if (sh.kind === 'rocket') this.vfx.emit('smoke', sh.x, sh.z, sh.y, 1, 0.15, 0.35); else if (Math.random() < 0.5) this.vfx.emit('acid', sh.x, sh.z, sh.y, 1, 0.2, 0.6);
        }
        for (const [id, o] of this.shotMeshes) if (!ss.has(id)) { this.scene.remove(o); this.shotMeshes.delete(id); }
        for (const [k, g] of this.nestMeshes) { const n = W.nests.get(k); if (!n || !n.alive) { this.scene.remove(g); this.nestMeshes.delete(k); } else { g.scale.setScalar(1.3 + Math.sin(this.t * 1.5 + k) * 0.03); if (n.hp < 600) this.bar(n.x, 2.2, n.y, 1.4, n.hp / 600, '#ff5a4a'); } }
    }
    private drawDefense(dt: number) {
        const W = this.world;
        for (const e of this.visible) {
            if (e.kind === 'shield') {
                let d = this.domes.get(e);
                if (!d) { d = new THREE.Mesh(new THREE.SphereGeometry(10, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), this.domeMat.clone()); d.position.set(e.cx, 0, e.cy); d.renderOrder = 5; this.scene.add(d); this.domes.set(e, d); d.userData.hit = 0; }
                const on = e.charge > 50 || this.demo; d.visible = on; d.userData.hit = Math.max(0, d.userData.hit - dt * 3);
                const u = (d.material as THREE.ShaderMaterial).uniforms; u.t.value = this.t; u.hit.value = d.userData.hit; d.scale.setScalar(0.96 + Math.min(1, e.charge / 2500) * 0.04);
                const g = this.views.get(e); const p = g?.userData.p; if (p?.spin && on) p.spin.rotation.y += dt * 3; if (p?.glow) p.glow.visible = on;
            }
            if (!this.stains.has(e) && ['miner', 'assembler', 'generator', 'pumpjack', 'refinery', 'chem', 'furnace'].includes(e.kind)) {
                const m = new THREE.Mesh(new THREE.PlaneGeometry(e.w + 1.2, e.h + 1.2).rotateX(-Math.PI / 2), (this.vfx as any).decalMats.oil); m.position.set(e.cx, 0.02, e.cy); m.rotation.y = (e.x * 7 + e.y * 3) % 6; m.renderOrder = 1; this.scene.add(m); this.stains.set(e, m);
            }
        }
        for (const [e, d] of this.domes) if (!W.ents.has(e)) { this.scene.remove(d); this.domes.delete(e); }
        for (const [e, m] of this.stains) if (!W.ents.has(e)) { this.scene.remove(m); this.stains.delete(e); }
        // power lines (rebuilt only when the visible pole set changes)
        const poles = this.visible.filter(e => e.kind === 'pole'); const sig = poles.map(e => e.id).join(',');
        if (sig !== this.wireSig) {
            this.wireSig = sig; const pts: number[] = [];
            for (let i = 0; i < poles.length; i++) for (let j = i + 1; j < poles.length; j++) {
                const a = poles[i], b = poles[j], r = 7.5; if (Math.hypot(a.cx - b.cx, a.cy - b.cy) > r) continue;
                for (const side of [-0.32, 0.32]) { let px = a.cx, py = 2.95, pz = a.cy + side; for (let k = 1; k <= 10; k++) { const f = k / 10, x = a.cx + (b.cx - a.cx) * f, z = a.cy + side + (b.cy - a.cy) * f, y = 2.95 - Math.sin(f * Math.PI) * 0.45; pts.push(px, py, pz, x, y, z); px = x; py = y; pz = z; } }
            }
            this.wires.geometry.dispose(); this.wires.geometry = new THREE.BufferGeometry(); this.wires.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        }
    }
    private drawFx(dt: number, day: number) {
        for (const f of this.fx) {
            if (f.life <= 0) continue; f.life -= dt;
            if (f.life <= 0) { f.s.visible = false; continue; }
            const k = f.life / f.max;
            if (f.kind === 'smoke') { f.s.position.x += (f.vx + 0.25) * dt; f.s.position.y += f.vy * dt; f.s.position.z += f.vz * dt; f.s.scale.setScalar(0.5 + (1 - k) * 2.4 * f.grow); f.s.material.opacity = 1; (f.s as any).material = this.smokeMat; f.s.material.color.setScalar(0.35 + 0.65 * day); }
            else { f.vy -= 14 * dt; f.s.position.x += f.vx * dt; f.s.position.y = Math.max(0.05, f.s.position.y + f.vy * dt); f.s.position.z += f.vz * dt; f.s.scale.setScalar(0.2 * k + 0.02); }
        }
        this.smokeMat.opacity = 0.8;
        const pos = this.tracers.geometry.attributes.position as THREE.BufferAttribute, col = this.tracers.geometry.attributes.color as THREE.BufferAttribute;
        let n = 0; this.lines = this.lines.filter(l => (l.t -= dt) > 0);
        for (const l of this.lines) { if (n >= 600) break; pos.setXYZ(n * 2, l.a.x, l.a.y, l.a.z); pos.setXYZ(n * 2 + 1, l.b.x, l.b.y, l.b.z); col.setXYZ(n * 2, l.c.r, l.c.g, l.c.b); col.setXYZ(n * 2 + 1, l.c.r, l.c.g, l.c.b); n++; }
        this.tracers.geometry.setDrawRange(0, n * 2); pos.needsUpdate = col.needsUpdate = true;
    }
    private drawCursor() {
        const id = this.cursorItem, blocked = this.demo || !this.ui || this.ui.blocking();
        const [tx, ty] = this.tileAt();
        this.ring.visible = !!this.mineInfo;
        if (this.mineInfo) { this.ring.position.set(tx + 0.5, 0.6, ty + 0.5); this.ring.geometry.dispose(); this.ring.geometry = new THREE.RingGeometry(0.3, 0.42, 32, 1, Math.PI / 2, -this.mineInfo.progress * Math.PI * 2); }
        this.rangeLine.visible = false;
        if (!id || !BUILDING[id] || blocked) {
            if (this.ghost) this.ghost.visible = false;
            this.outline.visible = !blocked; this.outline.position.set(tx, 0.08, ty); this.outline.scale.set(1, 1, 1); (this.outline.material as THREE.LineBasicMaterial).color.set('#ffd04a'); return;
        }
        const def = BUILDING[id], [w, h] = this.world.dims(def, this.dir), x = tx - Math.floor((w - 1) / 2), y = ty - Math.floor((h - 1) / 2);
        if (this.ghostId !== id) { if (this.ghost) this.scene.remove(this.ghost); this.ghost = buildingModel(id === 'underground' ? 'underground_in' : id); this.ghostId = id; this.scene.add(this.ghost); }
        const ok = !this.world.canPlace(id, x, y, this.dir) && this.player.inv.count(id) > 0;
        const gm = ok ? M.ghostOk : M.ghostBad, G = this.ghost!;
        G.traverse(o => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).material = gm; (o as THREE.Mesh).castShadow = false; } });
        G.visible = true; G.position.set(x + w / 2, 0.02, y + h / 2); G.rotation.y = def.rotatable ? -this.dir * Math.PI / 2 : 0;
        this.outline.visible = true; this.outline.position.set(x, 0.08, y); this.outline.scale.set(w, 1, h); (this.outline.material as THREE.LineBasicMaterial).color.set(ok ? '#5aff8a' : '#ff5a5a');
        if (def.kind === 'turret') { this.rangeLine.visible = true; this.rangeLine.position.set(x + w / 2, 0.1, y + h / 2); this.rangeLine.scale.setScalar(id === 'turret' ? 18 : 24); }
    }

    dispose() {
        this.off.forEach(f => f()); this.worker.terminate();
        for (const k of [...this.chunks.keys()]) this.dropChunk(k);
        this.composer.dispose(); this.envRT?.dispose(); this.pmrem.dispose();
    }
}
void tkey;
