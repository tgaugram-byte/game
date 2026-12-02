import Phaser from 'phaser';
import { World, Ent, DX, DY, ckey, tkey } from '../sim/world';
import { Player } from '../game/player';
import { ChunkData } from '../world/gen';
import { BUILDING, CHUNK, TILE, ITEM, ORES } from '../data/defs';
import { groundTile, oreTile, decorCanvas, canvas } from '../art/sprites';
import { hash2 } from '../core/noise';
import { audio } from '../core/audio';
import { Saves, Settings } from '../core/save';
import type { UI } from '../ui/ui';

const CPX = CHUNK * TILE;                     // chunk size in pixels (512)
const OVERHANG = 16;                          // trees stick out above their tile
const NAMES = Object.fromEntries(Object.entries(ITEM).map(([k, v]) => [k, v.name]));

interface ChunkView { img: Phaser.GameObjects.Image; key: string; nests: Phaser.GameObjects.Image[] }

/**
 * The game world on screen: streams terrain chunks generated in a Web Worker, culls everything
 * outside the camera, animates buildings, draws items on belts with a Blitter (one draw call),
 * lights the night with an erase-mask render texture, and turns mouse/keyboard into actions.
 */
export class GameScene extends Phaser.Scene {
    world!: World; player!: Player; ui!: UI;
    private worker!: Worker; private pending = new Map<number, number>(); private reqId = 1;
    private chunkViews = new Map<number, ChunkView>();
    private dirtyChunks = new Set<number>();
    private blitter!: Phaser.GameObjects.Blitter; private bobs: Phaser.GameObjects.Bob[] = [];
    private wires!: Phaser.GameObjects.Graphics; private fxG!: Phaser.GameObjects.Graphics; private bars!: Phaser.GameObjects.Graphics;
    private enemySprites = new Map<number, Phaser.GameObjects.Sprite>();
    private droneSprites: Phaser.GameObjects.Image[] = [];
    private pSprite!: Phaser.GameObjects.Sprite;
    private ghost!: Phaser.GameObjects.Image; private ghostG!: Phaser.GameObjects.Graphics; private hover!: Phaser.GameObjects.Image;
    private dark!: Phaser.GameObjects.RenderTexture; private stamp!: Phaser.GameObjects.Image;
    private smoke!: Phaser.GameObjects.Particles.ParticleEmitter; private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
    private debris!: Phaser.GameObjects.Particles.ParticleEmitter; private glowE!: Phaser.GameObjects.Particles.ParticleEmitter;
    private lines: { x1: number; y1: number; x2: number; y2: number; t: number; c: number; w: number }[] = [];
    private keys!: Record<string, Phaser.Input.Keyboard.Key>;
    cursorItem: string | null = null; dir = 0;
    hotbar: (string | null)[] = ['belt', 'inserter', 'burner-miner', 'miner', 'furnace', 'chest', 'pole', 'generator', 'assembler', 'lab'];
    private acc = 0; private follow = true; private panFrom: { x: number; y: number; sx: number; sy: number } | null = null;
    private lastPlaced = -1; private dragDir: number | null = null; private lastTile: [number, number] | null = null;
    private beltFrame = 0; private cullT = 0; private autosaveT = 0; private visEnts: Ent[] = [];
    private mineInfo: { progress: number; label: string } | null = null;
    paused = false;

    constructor() { super('game'); }

    init(data: { seed: number; save?: any }) { (this as any).startData = data; }

    create() {
        const data = (this as any).startData as { seed: number; save?: any };
        Ent.seq = 1;
        this.ui = this.registry.get('ui');
        this.events.once('shutdown', () => this.worker?.terminate());
        this.world = new World(data.seed, {
            notify: (t, k) => this.ui?.notify(t, k),
            sfx: (n, x, y) => this.sfx(n, x, y),
            fx: (t, x, y, x2, y2) => this.fx(t, x, y, x2, y2),
            added: e => this.addView(e), removed: e => this.removeView(e),
            chunk: (cx, cy, kind) => { const k = ckey(cx, cy); if (kind === 'dirty') this.dirtyChunks.add(k); }
        });
        this.player = new Player(this.world);
        (this.world as any).onHurt = (d: number) => { if (this.player.hurt(d)) { this.ui.notify('Вы погибли и очнулись на базе', 'bad'); } this.sfx('hurt'); this.ui.hurtFlash(); this.cameras.main.shake(120, 0.004); };
        this.worker = new Worker(new URL('../workers/worldgen.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<{ id: number; d: ChunkData }>) => { const d = e.data.d; this.pending.delete(ckey(d.cx, d.cy)); this.world.addChunk(d); };
        this.cameras.main.setBackgroundColor('#07080b');
        this.blitter = this.add.blitter(0, 0, 'items_s').setDepth(3);
        this.wires = this.add.graphics().setDepth(900);
        this.bars = this.add.graphics().setDepth(950);
        this.fxG = this.add.graphics().setDepth(940).setBlendMode(Phaser.BlendModes.ADD);
        this.pSprite = this.add.sprite(0, 0, 'player', 0).setDepth(800);
        this.hover = this.add.image(0, 0, 'cursor').setOrigin(0).setDepth(960);
        this.ghost = this.add.image(0, 0, 'b_chest').setAlpha(0.6).setDepth(961).setVisible(false);
        this.ghostG = this.add.graphics().setDepth(962);
        this.smoke = this.add.particles(0, 0, 'smoke', { lifespan: 2600, speedY: { min: -30, max: -14 }, speedX: { min: -8, max: 12 }, scale: { start: 0.5, end: 2.2 }, alpha: { start: 0.55, end: 0 }, emitting: false }).setDepth(920);
        this.sparks = this.add.particles(0, 0, 'spark', { lifespan: 500, speed: { min: 60, max: 220 }, scale: { start: 1.4, end: 0 }, gravityY: 300, blendMode: 'ADD', emitting: false }).setDepth(930);
        this.debris = this.add.particles(0, 0, 'debris', { lifespan: 600, speed: { min: 40, max: 140 }, gravityY: 380, rotate: { min: 0, max: 360 }, emitting: false }).setDepth(925);
        this.glowE = this.add.particles(0, 0, 'glow', { lifespan: 400, scale: { start: 1.5, end: 4 }, alpha: { start: 0.9, end: 0 }, blendMode: 'ADD', emitting: false }).setDepth(931);
        const w = this.scale.width, h = this.scale.height;
        this.dark = this.add.renderTexture(w / 2, h / 2, w, h).setScrollFactor(0).setDepth(1000);
        this.stamp = this.make.image({ key: 'light', add: false });
        this.scale.on('resize', (s: Phaser.Structs.Size) => { this.dark.resize(s.width, s.height); this.dark.setPosition(s.width / 2, s.height / 2); });

        if (data.save) this.loadSave(data.save); else this.newGame();
        this.cameras.main.setZoom(1).centerOn(this.player.x * TILE, this.player.y * TILE);
        this.input.mouse?.disableContextMenu();
        this.setupInput();
        this.ui.attach(this);
        audio.init();
        this.ui.notify(data.save ? 'Игра загружена' : 'Добро пожаловать на фронтир! Добудьте камень и уголь, поставьте буры и печи.', 'info');
    }

    private newGame() {
        const P = this.player;
        for (const [id, n] of [['burner-miner', 3], ['furnace', 2], ['iron-plate', 20], ['coal', 20], ['wood', 10], ['ammo', 10], ['stone', 10]] as [string, number][]) P.inv.add(id, n);
        for (let cy = -2; cy <= 1; cy++) for (let cx = -2; cx <= 1; cx++) this.world.reveal(cx, cy);
    }
    private loadSave(s: any) {
        this.world.restore(s);
        const p = s.player || {}; this.world.player.x = p.x ?? 0.5; this.world.player.y = p.y ?? 0.5; this.world.player.hp = p.hp ?? 250;
        this.player.inv.load(p.inv); if (Array.isArray(s.hotbar)) this.hotbar = s.hotbar;
    }
    save(slot: string) {
        const P = this.player;
        const data = this.world.serialize({ player: { x: P.x, y: P.y, hp: P.hp, inv: P.inv.list() }, hotbar: this.hotbar });
        return Saves.put(slot, data, { seed: this.world.seed, playTime: this.world.playTime, buildings: this.world.ents.size, research: this.world.research.done.size })
            .then(() => this.ui.notify(slot === 'auto' ? 'Автосохранение' : `Сохранено в слот ${slot}`, 'good'));
    }

    // ------------------------------------------------------------------ input
    private setupInput() {
        const kb = this.input.keyboard!;
        this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT') as Record<string, Phaser.Input.Keyboard.Key>;
        kb.on('keydown', (ev: KeyboardEvent) => {
            if ((ev.target as HTMLElement)?.tagName === 'INPUT') return;
            const k = ev.key.toLowerCase(), code = ev.code;
            if (code === 'Escape') { if (this.cursorItem) this.cursorItem = null; else this.ui.escape(); return; }
            if (this.paused) return;
            if (code === 'KeyR') { this.rotate(ev.shiftKey ? -1 : 1); return; }
            if (code === 'KeyQ') { this.pipette(); return; }
            if (code === 'KeyE' || code === 'KeyI' || code === 'Tab') { ev.preventDefault(); this.ui.toggle('inventory'); return; }
            if (code === 'KeyT') { this.ui.toggle('research'); return; }
            if (code === 'KeyP') { this.ui.toggle('stats'); return; }
            if (code === 'KeyY') { this.ui.toggle('energy'); return; }
            if (code === 'KeyM') { this.ui.toggleMap(); return; }
            if (code === 'KeyH') { this.ui.toggle('help'); return; }
            if (code === 'KeyF') { const n = this.player.pickupBelts(); if (n) { this.sfx('pickup'); this.ui.notify(`Подобрано с конвейеров: ${n}`, 'info'); } return; }
            if (code === 'KeyG') { if (this.player.deployDrone()) { this.ui.notify('Боевой дрон запущен', 'good'); this.sfx('zap'); } else this.ui.notify('Нет боевых дронов (исследуйте Робототехнику)', 'warn'); return; }
            if (code === 'Space') { this.follow = true; return; }
            if (/^Digit[0-9]$/.test(code)) { const i = (parseInt(code.slice(5)) + 9) % 10; this.selectHotbar(i); }
            void k;
        });
        this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
            const cam = this.cameras.main; cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.88 : 1.14), 0.35, 2.2));
        });
        this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
            audio.init();
            if (p.middleButtonDown()) { this.panFrom = { x: p.x, y: p.y, sx: this.cameras.main.scrollX, sy: this.cameras.main.scrollY }; this.follow = false; return; }
            if (p.leftButtonDown()) { this.lastPlaced = -1; this.dragDir = null; this.lastTile = null; this.leftAction(p, true); }
        });
        this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
            if (this.panFrom && p.middleButtonDown()) { const z = this.cameras.main.zoom; this.cameras.main.setScroll(this.panFrom.sx - (p.x - this.panFrom.x) / z, this.panFrom.sy - (p.y - this.panFrom.y) / z); return; }
            if (p.leftButtonDown() && this.cursorItem) this.leftAction(p, false);
        });
        this.input.on('pointerup', () => { this.panFrom = null; this.dragDir = null; });
    }
    selectHotbar(i: number) { const id = this.hotbar[i]; if (!id) return; this.cursorItem = this.cursorItem === id ? null : id; this.sfx('click'); }
    private rotate(d: number) {
        const t = this.tileAt();
        if (!this.cursorItem) { const e = this.world.at(t[0], t[1]); if (e && e.def.rotatable && e.kind !== 'splitter' && e.kind !== 'underground') { e.dir = (e.dir + 4 + d) % 4; this.refreshView(e); this.sfx('click'); } return; }
        this.dir = (this.dir + 4 + d) % 4;
    }
    private pipette() {
        if (this.cursorItem) { this.cursorItem = null; return; }
        const [x, y] = this.tileAt(), e = this.world.at(x, y);
        if (e) { this.dir = e.dir; this.cursorItem = e.def.id; if (!this.player.inv.count(e.def.id)) this.ui.notify(`Нет в инвентаре: ${NAMES[e.def.id]}`, 'warn'); }
    }
    tileAt(): [number, number] { const p = this.input.activePointer, wp = this.cameras.main.getWorldPoint(p.x, p.y); return [Math.floor(wp.x / TILE), Math.floor(wp.y / TILE)]; }
    private leftAction(p: Phaser.Input.Pointer, first: boolean) {
        if (this.ui.blocking()) return;
        const [tx, ty] = this.tileAt();
        if (!this.cursorItem) { if (first) { const e = this.world.at(tx, ty); if (e) { this.ui.openBuilding(e); this.sfx('click'); } } return; }
        const id = this.cursorItem, def = BUILDING[id];
        if (!def) return;
        // dragging belts sets their direction from the drag
        if (!first && this.lastTile && (def.kind === 'belt')) {
            const dx = tx - this.lastTile[0], dy = ty - this.lastTile[1];
            if (Math.abs(dx) + Math.abs(dy) === 1) { this.dragDir = dx > 0 ? 0 : dx < 0 ? 2 : dy > 0 ? 1 : 3; this.dir = this.dragDir; const prev = this.world.at(this.lastTile[0], this.lastTile[1]); if (prev && prev.kind === 'belt' && prev.dir !== this.dir && this.lastPlaced === prev.id) { prev.dir = this.dir; this.refreshView(prev); } }
        }
        this.lastTile = [tx, ty];
        const [w, h] = this.world.dims(def, this.dir);
        const x = tx - Math.floor((w - 1) / 2), y = ty - Math.floor((h - 1) / 2);
        if (!this.player.inv.count(id)) { if (first) { this.ui.notify(`Нет в инвентаре: ${NAMES[id]}`, 'warn'); this.sfx('error'); } return; }
        if (Math.hypot(tx + 0.5 - this.player.x, ty + 0.5 - this.player.y) > 14) { if (first) { this.ui.notify('Слишком далеко', 'warn'); this.sfx('error'); } return; }
        const err = this.world.canPlace(id, x, y, this.dir);
        if (err) { if (first) { this.ui.notify(err, 'warn'); this.sfx('error'); } return; }
        this.player.inv.remove(id);
        const e = this.world.place(id, x, y, this.dir); this.lastPlaced = e.id;
        this.sfx(def.kind === 'pole' ? 'zap' : 'build'); this.debris.explode(6, e.cx * TILE, e.cy * TILE);
        if (!this.player.inv.count(id)) this.cursorItem = null;
    }

    // ------------------------------------------------------------------ views
    private addView(e: Ent) {
        const px = e.x * TILE + e.w * TILE / 2, py = e.y * TILE + e.h * TILE / 2;
        const v: any = {};
        if (e.kind === 'belt') v.base = this.add.sprite(px, py, 'belt', 0).setDepth(2);
        else if (e.kind === 'underground') v.base = this.add.image(px, py, e.out ? 'ug_out' : 'ug_in').setDepth(2);
        else if (e.kind === 'splitter') v.base = this.add.image(px, py, 'b_splitter').setDepth(4);
        else v.base = this.add.image(px, py, 'b_' + e.def.id).setDepth(10 + e.y + e.h);
        const ov = ({ miner: 'ov_drill', assembler: e.def.id === 'assembler' ? 'ov_gear' : null, inserter: 'ov_arm', turret: e.def.id === 'turret' ? 'ov_gun' : 'ov_laser', radar: 'ov_dish', pumpjack: 'ov_pumparm' } as Record<string, string | null>)[e.kind] || (e.def.id === 'steam-engine' ? 'ov_flywheel' : e.kind === 'furnace' ? 'ov_fire' : null);
        if (ov) {
            v.ov = this.add.image(px, py, ov).setDepth(10.5 + e.y + e.h);
            if (ov === 'ov_arm') v.ov.setOrigin(0.05, 0.5).setDepth(11 + e.y + 1);
            if (ov === 'ov_fire') { v.ov.setPosition(px, py + 8).setBlendMode(Phaser.BlendModes.ADD); }
            if (ov === 'ov_pumparm') v.ov.setOrigin(0.18, 0.5);
            if (ov === 'ov_flywheel') v.ov.setPosition(px + 32, py - 4);
            if (ov === 'ov_gear') v.ov.setScale(0.8);
        }
        if (e.kind === 'inserter') v.held = this.add.image(px, py, 'i_iron-plate').setScale(0.42).setDepth(12 + e.y).setVisible(false);
        if (e.def.light) v.glow = this.add.image(px, py, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(905).setVisible(false).setScale(e.w * 0.8);
        e.view = v; this.refreshView(e);
        if (e.kind === 'underground' && e.partner) this.refreshView(e.partner);
    }
    refreshView(e: Ent) {
        const v = e.view; if (!v) return;
        const rot = e.def.rotatable ? e.dir * Math.PI / 2 : 0;
        if (e.kind === 'belt' || e.kind === 'underground' || e.kind === 'splitter' || e.kind === 'miner' || e.kind === 'offshore') v.base.setRotation(e.kind === 'miner' || e.kind === 'offshore' ? 0 : rot);
        if (e.kind === 'underground') v.base.setTexture(e.out ? 'ug_out' : 'ug_in');
        if (e.kind === 'offshore') v.base.setRotation(e.dir % 2 === 0 ? -Math.PI / 2 * (e.dir === 0 ? 1 : -1) : e.dir === 1 ? 0 : Math.PI);
    }
    private removeView(e: Ent) {
        const v = e.view; if (!v) return;
        for (const k of ['base', 'ov', 'held', 'glow']) v[k]?.destroy();
        e.view = null;
        if (e.kind === 'underground' && e.partner?.view) this.refreshView(e.partner);
        this.ui?.closeBuildingIf(e);
    }

    // ------------------------------------------------------------------ chunks
    private requestChunk(cx: number, cy: number) {
        const k = ckey(cx, cy); if (this.world.hasChunk(cx, cy) || this.pending.has(k)) return;
        this.pending.set(k, this.reqId); this.worker.postMessage({ id: this.reqId++, seed: this.world.seed, cx, cy });
    }
    private paintChunk(cx: number, cy: number): HTMLCanvasElement {
        const d = this.world.chunk(cx, cy), seed = this.world.seed;
        const [c, g] = canvas(CPX, CPX + OVERHANG);
        for (let i = 0; i < CHUNK * CHUNK; i++) {
            const tx = i % CHUNK, ty = Math.floor(i / CHUNK), wx = cx * CHUNK + tx, wy = cy * CHUNK + ty;
            g.drawImage(groundTile(d.ground[i], Math.floor(hash2(wx, wy, seed) * 4)), tx * TILE, ty * TILE + OVERHANG);
            if (d.ore[i] && d.amount[i] > 0) g.drawImage(oreTile(d.ore[i], Math.floor(hash2(wy, wx, seed) * 4), Math.min(4, 1 + Math.floor(d.amount[i] / 400))), tx * TILE, ty * TILE + OVERHANG);
        }
        // soft edge between neighbouring ground types
        g.globalAlpha = 0.18; g.fillStyle = '#000';
        for (let i = 0; i < CHUNK * CHUNK; i++) { const tx = i % CHUNK, ty = Math.floor(i / CHUNK); if (tx < CHUNK - 1 && d.ground[i] !== d.ground[i + 1]) g.fillRect(tx * TILE + 30, ty * TILE + OVERHANG, 2, TILE); if (ty < CHUNK - 1 && d.ground[i] !== d.ground[i + CHUNK]) g.fillRect(tx * TILE, ty * TILE + OVERHANG + 30, TILE, 2); }
        g.globalAlpha = 1;
        for (let i = 0; i < CHUNK * CHUNK; i++) if (d.decor[i]) { const tx = i % CHUNK, ty = Math.floor(i / CHUNK); g.drawImage(decorCanvas(d.decor[i], Math.floor(hash2(tx + cx * 99, ty + cy * 77, seed) * 3)), tx * TILE, ty * TILE + OVERHANG - 16); }
        return c;
    }
    private showChunk(cx: number, cy: number) {
        const k = ckey(cx, cy); if (this.chunkViews.has(k)) return;
        const key = `ch_${cx}_${cy}_${Date.now() % 100000}`;
        this.textures.addCanvas(key, this.paintChunk(cx, cy));
        const img = this.add.image(cx * CPX, cy * CPX - OVERHANG, key).setOrigin(0).setDepth(0);
        const nests: Phaser.GameObjects.Image[] = [];
        for (const n of this.world.nests.values()) if (n.alive && Math.floor(n.x / CHUNK) === cx && Math.floor(n.y / CHUNK) === cy) { const s = this.add.image(n.x * TILE, n.y * TILE, 'nest').setDepth(10 + n.y); (s as any).nest = n; nests.push(s); }
        this.chunkViews.set(k, { img, key, nests });
    }
    private hideChunk(k: number) { const v = this.chunkViews.get(k); if (!v) return; v.img.destroy(); this.textures.remove(v.key); v.nests.forEach(n => n.destroy()); this.chunkViews.delete(k); }
    private streamChunks() {
        const view = this.cameras.main.worldView;
        const c0x = Math.floor(view.x / CPX) - 1, c1x = Math.floor((view.x + view.width) / CPX) + 1, c0y = Math.floor(view.y / CPX) - 1, c1y = Math.floor((view.y + view.height) / CPX) + 1;
        // the engineer sees 2 chunks around himself
        const pcx = Math.floor(this.player.x / CHUNK), pcy = Math.floor(this.player.y / CHUNK);
        for (let cy = pcy - 2; cy <= pcy + 2; cy++) for (let cx = pcx - 2; cx <= pcx + 2; cx++) { if (this.world.hasChunk(cx, cy)) this.world.reveal(cx, cy); else this.requestChunk(cx, cy); }
        for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
            const k = ckey(cx, cy);
            if (!this.world.explored.has(k)) continue;
            if (!this.world.hasChunk(cx, cy)) { this.requestChunk(cx, cy); continue; }
            if (this.dirtyChunks.has(k)) { this.dirtyChunks.delete(k); this.hideChunk(k); }
            this.showChunk(cx, cy);
        }
        for (const [k, v] of this.chunkViews) { const cx = Math.floor(k / 65536) - 32768, cy = (k % 65536) - 32768; if (cx < c0x - 1 || cx > c1x + 1 || cy < c0y - 1 || cy > c1y + 1) this.hideChunk(k); else v.nests = v.nests.filter(n => { if (!(n as any).nest.alive) { n.destroy(); return false; } return true; }); }
    }

    // ------------------------------------------------------------------ effects
    sfx(n: string, x?: number, y?: number) {
        if (x !== undefined && y !== undefined) { const d = Math.hypot(x - this.player.x, y - this.player.y); if (d > 30) return; audio.play(n, 1 - d / 32); }
        else audio.play(n);
    }
    private fx(t: string, x: number, y: number, x2 = 0, y2 = 0) {
        const X = x * TILE, Y = y * TILE;
        if (t === 'shot') { this.lines.push({ x1: X, y1: Y, x2: x2 * TILE, y2: y2 * TILE, t: 0.06, c: 0xffe9a0, w: 2 }); this.sparks.explode(2, x2 * TILE, y2 * TILE); }
        else if (t === 'laser') { this.lines.push({ x1: X, y1: Y, x2: x2 * TILE, y2: y2 * TILE, t: 0.15, c: 0xff3a4a, w: 3 }); this.glowE.explode(1, x2 * TILE, y2 * TILE); }
        else if (t === 'repair') this.lines.push({ x1: X, y1: Y, x2: x2 * TILE, y2: y2 * TILE, t: 0.2, c: 0x5aff7a, w: 2 });
        else if (t === 'acid') { const b = this.add.image(X, Y, 'acid').setDepth(935).setScale(1.6).setBlendMode(Phaser.BlendModes.ADD); this.tweens.add({ targets: b, x: x2 * TILE, y: y2 * TILE, duration: 350, onComplete: () => { b.destroy(); this.debris.explode(4, x2 * TILE, y2 * TILE); } }); }
        else if (t === 'explosion') { this.glowE.explode(4, X, Y); this.sparks.explode(30, X, Y); this.debris.explode(20, X, Y); this.smoke.explode(10, X, Y); if (Math.hypot(x - this.player.x, y - this.player.y) < 20) this.cameras.main.shake(250, 0.008); }
        else if (t === 'splat') { this.debris.explode(10, X, Y); this.glowE.explode(1, X, Y); }
        else if (t === 'mine') this.debris.explode(4, X, Y);
    }

    // ------------------------------------------------------------------ frame
    update(_t: number, dms: number) {
        const dt = Math.min(0.1, dms / 1000);
        if (this.paused) return;
        const W = this.world, P = this.player, cam = this.cameras.main;
        // fixed-step simulation (30 ticks/s, at most 4 per frame)
        this.acc += dt; let steps = 0;
        while (this.acc >= 1 / 30 && steps < 4) { W.tick(1 / 30); this.acc -= 1 / 30; steps++; }
        if (steps === 4) this.acc = 0;
        // player
        const k = this.keys, mx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0), my = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
        if (this.ui.blocking()) P.move(dt, 0, 0); else P.move(dt, mx, my);
        if (mx || my) this.follow = true;
        P.update(dt, id => { this.sfx('craft'); this.ui.crafted(id); });
        for (const s of P.shots) { this.lines.push({ x1: s.x * TILE, y1: s.y * TILE, x2: s.tx * TILE, y2: s.ty * TILE, t: 0.05, c: 0xffe9a0, w: 1.5 }); this.sfx('shot'); }
        // manual mining with right mouse
        const ptr = this.input.activePointer; this.mineInfo = null;
        if (ptr.rightButtonDown() && !this.ui.blocking()) {
            const [tx, ty] = this.tileAt(); const r = P.mineTick(dt, tx, ty);
            if (r) { this.mineInfo = r; if (Math.random() < dt * 6) { this.sfx(r.label.startsWith('Рубка') ? 'chop' : 'mine'); this.debris.explode(2, (tx + 0.5) * TILE, (ty + 0.5) * TILE); } if (r.done) { this.sfx(r.done === 'remove' ? 'remove' : 'pickup'); this.ui.refresh(); } }
        } else P.mining = null;
        // camera
        if (this.follow) { const tx = P.x * TILE - cam.width / 2, ty = P.y * TILE - cam.height / 2; cam.setScroll(cam.scrollX + (tx - cam.scrollX) * Math.min(1, dt * 8), cam.scrollY + (ty - cam.scrollY) * Math.min(1, dt * 8)); }
        this.streamChunks();
        this.drawEntities(dt);
        this.drawItems();
        this.drawEnemies(dt);
        this.drawPlayer();
        this.drawWires();
        this.drawFx(dt);
        this.drawCursor();
        this.drawLighting();
        // audio ambience from what is visible
        let machines = 0, belts = 0; for (const e of this.visEnts) { if (e.working) machines++; if (e.kind === 'belt' && e.items.length) belts++; }
        audio.ambient(machines, belts, 1 - W.daylight()); audio.update();
        // autosave
        this.autosaveT += dt; if (Settings.data.autosave > 0 && this.autosaveT > Settings.data.autosave * 60) { this.autosaveT = 0; this.save('auto'); }
        this.ui.frame(dt, this.mineInfo);
    }
    private drawEntities(dt: number) {
        const view = this.cameras.main.worldView, W = this.world;
        this.cullT -= dt;
        if (this.cullT <= 0) {
            this.cullT = 0.15; this.visEnts = [];
            const pad = 96;
            for (const e of W.ents) {
                const px = e.x * TILE, py = e.y * TILE, vis = px + e.w * TILE > view.x - pad && px < view.right + pad && py + e.h * TILE > view.y - pad && py < view.bottom + pad;
                const v = e.view; if (!v) continue;
                v.base.setVisible(vis); v.ov?.setVisible(vis); if (!vis) { v.held?.setVisible(false); v.glow?.setVisible(false); } else this.visEnts.push(e);
            }
        }
        this.beltFrame = (this.beltFrame + dt * 1.875 * 8) % 8;
        const t = this.time.now / 1000, night = 1 - W.daylight();
        this.bars.clear();
        for (const e of this.visEnts) {
            const v = e.view; if (!v) continue;
            if (e.kind === 'belt') (v.base as Phaser.GameObjects.Sprite).setFrame(Math.floor(this.beltFrame));
            const work = e.working;
            switch (e.kind) {
                case 'miner': if (work) v.ov.rotation += dt * 6; break;
                case 'assembler': if (v.ov && work) v.ov.rotation += dt * 2.5; if (work && e.def.id !== 'assembler' && Math.random() < dt * 2) this.smoke.emitParticleAt(e.cx * TILE + 20, e.y * TILE + 8); break;
                case 'furnace': v.ov?.setVisible(work).setAlpha(0.6 + Math.random() * 0.4); if (work && Math.random() < dt * 2.5) this.smoke.emitParticleAt(e.x * TILE + 47, e.y * TILE + 8); break;
                case 'generator': if (work && Math.random() < dt * 5) this.smoke.emitParticleAt(e.x * TILE + 70, e.y * TILE + 22); if (v.ov && work) v.ov.rotation += dt * 5; break;
                case 'pumpjack': if (work) v.ov.rotation = Math.sin(t * 2.4) * 0.35; break;
                case 'radar': if (e.sat > 0) v.ov.rotation += dt * 1.2; break;
                case 'turret': v.ov.rotation = e.aim; break;
                case 'inserter': {
                    const a0 = Math.atan2(-DY[e.dir], -DX[e.dir]); const ang = a0 + e.arm * Math.PI * (e.dir % 2 ? -1 : 1);
                    v.ov.setRotation(ang);
                    const hx = e.cx * TILE + Math.cos(ang) * 38, hy = e.cy * TILE + Math.sin(ang) * 38;
                    if (e.held) { v.held.setTexture('i_' + e.held).setPosition(hx, hy).setVisible(true); } else v.held.setVisible(false);
                    break;
                }
            }
            if (v.glow) { const on = e.kind === 'lamp' ? e.sat > 0.3 && night > 0.3 : work; v.glow.setVisible(on && night > 0.15).setAlpha((0.4 + Math.random() * 0.1) * night); }
            if (e.hp < e.def.hp) this.bar(e.x * TILE + 2, e.y * TILE - 6, e.w * TILE - 4, e.hp / e.def.hp, 0x5aff5a);
            if (e.kind !== 'belt' && e.kind !== 'pole' && e.kind !== 'wall' && e.kind !== 'chest' && e.kind !== 'underground' && e.kind !== 'splitter' && e.def.power > 0 && e.sat < 0.5 && e.want) {
                // blinking "no power" marker
                if (Math.floor(t * 2) % 2) { this.bars.fillStyle(0xff3a2a, 0.9); this.bars.fillTriangle(e.cx * TILE, e.cy * TILE - 10, e.cx * TILE - 8, e.cy * TILE + 4, e.cx * TILE + 8, e.cy * TILE + 4); }
            }
        }
    }
    private bar(x: number, y: number, w: number, f: number, col: number) { this.bars.fillStyle(0x000000, 0.6); this.bars.fillRect(x, y, w, 4); this.bars.fillStyle(f > 0.5 ? col : f > 0.25 ? 0xffc43a : 0xff4a3a, 1); this.bars.fillRect(x, y, w * Math.max(0, f), 4); }
    private drawItems() {
        let n = 0;
        const put = (x: number, y: number, it: string) => {
            let b = this.bobs[n]; if (!b) { b = this.blitter.create(0, 0, it); this.bobs.push(b); }
            b.reset(x - 6, y - 6, it); b.setVisible(true); n++;
        };
        for (const e of this.visEnts) {
            if (e.kind === 'belt' || e.kind === 'underground') {
                for (const b of e.items) {
                    if (e.kind === 'underground' && ((!e.out && b.p > 0.55) || (e.out && b.p < 0.45))) continue;
                    put((e.x + 0.5 + DX[e.dir] * (b.p - 0.5)) * TILE, (e.y + 0.5 + DY[e.dir] * (b.p - 0.5)) * TILE, b.it);
                }
            } else if (e.kind === 'splitter') e.buf.forEach((it, i) => put(e.cx * TILE + (i - 1.5) * 6, e.cy * TILE, it));
        }
        for (let i = n; i < this.bobs.length; i++) this.bobs[i].setVisible(false);
    }
    private drawEnemies(dt: number) {
        const seen = new Set<number>(), view = this.cameras.main.worldView;
        for (const m of this.world.enemies) {
            const X = m.x * TILE, Y = m.y * TILE; if (X < view.x - 64 || X > view.right + 64 || Y < view.y - 64 || Y > view.bottom + 64) continue;
            seen.add(m.id);
            let s = this.enemySprites.get(m.id); if (!s) { s = this.add.sprite(X, Y, 'bug_' + m.type, 0).setDepth(700); this.enemySprites.set(m.id, s); }
            s.setPosition(X, Y).setRotation(m.ang).setFrame(Math.floor(m.anim) % 2);
            if (m.hp < m.max) this.bar(X - 14, Y - 22, 28, m.hp / m.max, 0xff5a5a);
        }
        for (const [id, s] of this.enemySprites) if (!seen.has(id)) { s.destroy(); this.enemySprites.delete(id); }
        void dt;
    }
    private drawPlayer() {
        const P = this.player;
        this.pSprite.setPosition(P.x * TILE, P.y * TILE).setRotation(P.facing).setFrame(P.moving ? Math.floor(P.anim) % 2 : 0);
        this.pSprite.setTint(P.hurtT < 0.2 ? 0xff7a7a : 0xffffff);
        while (this.droneSprites.length < P.drones.length) this.droneSprites.push(this.add.image(0, 0, 'drone').setDepth(810));
        this.droneSprites.forEach((s, i) => { const d = P.drones[i]; s.setVisible(!!d); if (d) s.setPosition(d.x * TILE, d.y * TILE - 10); });
        if (P.hp < this.world.player.max) this.bar(P.x * TILE - 16, P.y * TILE - 26, 32, P.hp / this.world.player.max, 0x5aff5a);
    }
    private drawWires() {
        const g = this.wires; g.clear(); g.lineStyle(1.5, 0x5a3a20, 0.9);
        const poles = this.visEnts.filter(e => e.kind === 'pole');
        for (const a of poles) for (const b of this.world.near(a.cx, a.cy, 7.5)) if (b.kind === 'pole' && b.id > a.id) {
            const x1 = a.cx * TILE, y1 = a.y * TILE + 7, x2 = b.cx * TILE, y2 = b.y * TILE + 7;
            const c = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(x1, y1), new Phaser.Math.Vector2((x1 + x2) / 2, (y1 + y2) / 2 + 14), new Phaser.Math.Vector2(x2, y2));
            c.draw(g, 12);
        }
        if (this.cursorItem === 'pole') { g.lineStyle(1, 0x5ab0ff, 0.6); for (const p of poles) g.strokeRect((p.x - 2) * TILE, (p.y - 2) * TILE, 5 * TILE, 5 * TILE); }
    }
    private drawFx(dt: number) {
        const g = this.fxG; g.clear();
        for (let i = this.lines.length - 1; i >= 0; i--) { const l = this.lines[i]; l.t -= dt; if (l.t <= 0) { this.lines.splice(i, 1); continue; } g.lineStyle(l.w, l.c, Math.min(1, l.t * 12)); g.lineBetween(l.x1, l.y1, l.x2, l.y2); }
        if (this.mineInfo) { const [tx, ty] = this.tileAt(); g.lineStyle(3, 0xffd04a, 1); g.beginPath(); g.arc((tx + 0.5) * TILE, (ty + 0.5) * TILE, 14, -Math.PI / 2, -Math.PI / 2 + this.mineInfo.progress * Math.PI * 2); g.strokePath(); }
    }
    private drawCursor() {
        const [tx, ty] = this.tileAt(); this.hover.setPosition(tx * TILE, ty * TILE);
        const g = this.ghostG; g.clear();
        const id = this.cursorItem;
        if (!id || !BUILDING[id] || this.ui.blocking()) { this.ghost.setVisible(false); this.hover.setVisible(!this.ui.blocking()); return; }
        const def = BUILDING[id], [w, h] = this.world.dims(def, this.dir), x = tx - Math.floor((w - 1) / 2), y = ty - Math.floor((h - 1) / 2);
        const tex = def.kind === 'belt' ? 'belt' : def.kind === 'underground' ? 'ug_in' : 'b_' + id;
        this.ghost.setTexture(tex, def.kind === 'belt' ? 0 : undefined).setVisible(true).setPosition((x + w / 2) * TILE, (y + h / 2) * TILE);
        this.ghost.setRotation(def.rotatable && def.kind !== 'miner' && def.kind !== 'offshore' && def.kind !== 'pumpjack' ? this.dir * Math.PI / 2 : 0);
        const ok = !this.world.canPlace(id, x, y, this.dir) && this.player.inv.count(id) > 0;
        this.ghost.setTint(ok ? 0x9aff9a : 0xff8a8a); this.hover.setVisible(false);
        g.lineStyle(2, ok ? 0x5aff5a : 0xff5a5a, 0.9); g.strokeRect(x * TILE, y * TILE, w * TILE, h * TILE);
        if (def.rotatable) { const cx = (x + w / 2) * TILE, cy = (y + h / 2) * TILE, a = this.dir * Math.PI / 2; g.fillStyle(0xffffff, 0.9); g.fillTriangle(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, cx + Math.cos(a + 2.5) * 8, cy + Math.sin(a + 2.5) * 8, cx + Math.cos(a - 2.5) * 8, cy + Math.sin(a - 2.5) * 8); }
        if (def.kind === 'turret') { g.lineStyle(1, 0xff5a5a, 0.5); g.strokeCircle((x + w / 2) * TILE, (y + h / 2) * TILE, (id === 'turret' ? 18 : 24) * TILE); }
        if (def.kind === 'pole') { g.lineStyle(1, 0x5ab0ff, 0.8); g.strokeRect((tx - 2) * TILE, (ty - 2) * TILE, 5 * TILE, 5 * TILE); }
        if (def.kind === 'miner') { const pad = def.burner ? 0 : 1; g.lineStyle(1, 0xffd04a, 0.6); g.strokeRect((x - pad) * TILE, (y - pad) * TILE, (w + pad * 2) * TILE, (h + pad * 2) * TILE); }
    }
    /** Night: fill the screen with darkness and erase soft circles where there is light. */
    private drawLighting() {
        const night = (1 - this.world.daylight()) * 0.82, cam = this.cameras.main;
        this.dark.setVisible(night > 0.02); if (night <= 0.02) return;
        const z = cam.zoom, vx = cam.worldView.x, vy = cam.worldView.y;
        this.dark.setScale(1 / z);
        this.dark.clear(); this.dark.fill(0x05070f, night);
        const light = (wx: number, wy: number, r: number, a = 1) => { this.stamp.setScale(r * TILE * z / 64).setAlpha(a).setPosition((wx - vx) * z, (wy - vy) * z); this.dark.erase(this.stamp); };
        light(this.player.x * TILE, this.player.y * TILE, 6, 0.9);
        for (const e of this.visEnts) {
            if (e.kind === 'lamp' && e.sat > 0.3) light(e.cx * TILE, e.cy * TILE, 9);
            else if (e.def.light && e.working) light(e.cx * TILE, e.cy * TILE, e.def.light + 2, 0.7);
        }
        for (const l of this.lines) light(l.x2, l.y2, 2, 0.5);
    }
    shutdown() { this.worker?.terminate(); }
}
