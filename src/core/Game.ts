import * as pc from 'playcanvas';
import { Physics } from '../physics/Physics';
import { InputManager } from '../input/InputManager';
import { MaterialLibrary } from '../level/MaterialLibrary';
import { MeshBuilder } from '../level/MeshBuilder';
import { ArchitectureBuilder, type LightSpec } from '../level/ArchitectureBuilder';
import { LEVELS, PLAYER_START } from '../level/LevelData';
import { PlayerController } from '../player/PlayerController';
import { MobileControls } from '../ui/MobileControls';
import { Inventory } from '../ui/Inventory';
import { LoadingScreen, PauseMenu } from '../ui/Screens';
import { QUALITY, isTouch, loadSettings, saveSettings, type Settings } from './GameConfig';
import { bus } from './EventBus';
import { DoorSystem } from '../world/Doors';
import { InteractionSystem } from '../world/Interaction';
import { PropSystem } from '../world/Props';
import { AudioManager } from '../audio/AudioManager';
import { Hud } from '../ui/Hud';
import { MainMenu } from '../ui/MainMenu';
import { Story } from '../game/Story';
import { ROOMS, levelOfY, type LevelId } from '../level/LevelData';
import { buildLamp, type LampKind } from '../world/Lamps';
import { NavGraph } from '../enemy/NavGraph';
import { Endgame } from '../game/Endgame';
import { Enemy, type PlayerView } from '../enemy/Enemy';
import { roomAt } from '../level/LevelData';
import { Haunting } from '../game/Haunting';

export class Game {
    app!: pc.AppBase;
    physics = new Physics();
    input: InputManager;
    player!: PlayerController;
    settings: Settings = loadSettings();
    paused = false;
    private ui = document.getElementById('ui')!;
    private mobile?: MobileControls;
    private inventory?: Inventory;
    private touchSeen = false;
    private editingLayout = false;
    private pause!: PauseMenu;
    private debugEl?: HTMLElement;
    private acc = 0;
    private fps = 0; private fpsT = 0; private fpsN = 0;
    stats = { triangles: 0, drawCalls: 0, colliders: 0 };
    doors!: DoorSystem;
    ix!: InteractionSystem;
    props!: PropSystem;
    audio = new AudioManager();
    hud!: Hud;
    story!: Story;
    nav!: NavGraph;
    enemy?: Enemy;
    endgame?: Endgame;
    haunt?: Haunting;
    private lib!: MaterialLibrary;
    private caughtTimes = 0;
    private levelEntities: Record<LevelId, pc.Entity[]> = { B: [], G: [], F: [] };
    private lampsByLevel: { level: LevelId; light: pc.Entity; fixture: pc.Entity; shadow: boolean; refresh: number; circuit2?: boolean }[] = [];
    private visibleLevel: LevelId | null = null;
    menuMode = false;
    private menuT = 0;
    private pendingLights: Parameters<Game['buildLights']>[0] = [];
    private flicker: { light: pc.LightComponent; base: number; bulb: pc.StandardMaterial; t: number }[] = [];

    constructor(private canvas: HTMLCanvasElement) {
        this.input = new InputManager(canvas);
    }

    async start() {
        const loading = new LoadingScreen(this.ui);
        try {
            await this.createApp();
            loading.progress(0.05);
            await this.physics.init();
            loading.progress(0.1);
            const q = QUALITY[this.settings.quality];
            const lib = new MaterialLibrary(this.app, './assets/', q.anisotropy);
            this.lib = lib;
            await lib.load(f => loading.progress(0.1 + f * 0.6));
            this.buildWorld(lib);
            this.props = new PropSystem(this.app, this.physics);
            await this.props.load('./assets/', f => loading.progress(0.7 + f * 0.28));
            this.buildLights(this.pendingLights);
            this.buildSky();
            this.player.flashlight.light!.cookie = this.flashlightCookie();
            bus.on('door:state', e => {
                for (const l of this.lampsByLevel) if (l.shadow && l.light.getPosition().distance(new pc.Vec3(...e.pos)) < 8) l.refresh = 1.6;
            });
            this.doors = new DoorSystem(this.app, this.physics, lib);
            this.doors.build();
            this.ix = new InteractionSystem(this.physics);
            loading.progress(1);
            this.app.start();
            (window as any).__game = this;
            import('../level/LevelData').then(m => { (window as any).__level = m; });
            (window as any).__ready = true;
            let cont = Story.hasSave() && !new URLSearchParams(location.search).has('new');
            loading.hide();
            this.menuMode = true;
            const menu = new MainMenu(this.ui, this.settings, cont, st => this.applySettings(st), () => { this.audio.start(); this.audio.setVolume(this.settings.volume ?? 0.9); }, () => this.audio.play('switch', undefined, 0.25));
            const choice = await menu.open();
            this.menuMode = false;
            if (choice === 'new') Story.clearSave();
            cont = choice === 'continue';
            this.audio.start();
            this.hud = new Hud(this.ui, isTouch());
            this.hud.onAct = () => { this.input.interact = true; };
            this.story = new Story(this.app, this.doors, this.ix, this.props, this.physics, this.hud,
                () => this.player.position, () => this.player.crouched, () => this.input.run);
            this.story.pushPlayer = (dx, dz) => this.player.nudge(dx, dz);
            this.story.unstuckPlayer = () => this.player.unstuck();
            this.story.hidePlayer = (pos, yaw, exit) => this.player.hide(pos, yaw, exit);
            this.story.onHide = spot => this.enemy?.playerHid(spot);
            this.story.init(cont);
            this.nav = new NavGraph(this.physics).build();
            this.enemy = new Enemy(this.app, this.physics, this.nav, this.doors, () => this.playerView());
            this.enemy.spawn(new pc.Vec3(13.4, 0, 10.6), 'Idle', cont ? 15 : 45);
            this.endgame = new Endgame(this.app, this.lib, this.physics, this.props, this.ix, this.audio, this.story, {
                teleport: (x, y, z, yaw) => { this.hud.fadeTo(1, 150); setTimeout(() => { this.player.teleport(x, y, z, yaw, 0); this.visibleLevel = null; this.hud.fadeTo(0, 400); }, 180); },
                playerPos: () => this.player.position,
                crouched: () => this.player.crouched,
                enemyChaseFrom: p => this.enemy?.chaseFrom(p),
                caughtCount: () => this.caughtTimes
            });
            this.endgame.build();
            this.haunt = new Haunting(this.app, this.physics, this.doors, this.audio, this.hud, this.props, this.nav, {
                player: () => this.player,
                story: () => this.story,
                enemy: () => this.enemy,
                lamps: () => { const fl = new Set(this.flicker.map(f => f.light)); return this.lampsByLevel.filter(l => l.light.light && !fl.has(l.light.light)).map(l => ({ light: l.light, level: l.level })); }
            }, this.ui);
            this.applyNight();
            bus.on('player:caught', () => this.onCaught());
            bus.on('power', () => { this.visibleLevel = null; });
            bus.on('player:room', e => { const r = ROOMS.find(x => x.id === e.id); if (r) this.audio.setAcoustic(r.acoustic); });
            bus.on('player:footstep', e => bus.emit('noise', { pos: e.pos, radius: e.mode === 'run' ? 14 : e.mode === 'crouch' ? 1.5 : (e.surface === 'wood_creaky' ? 8 : 5), source: 'step' }));
            this.hud.toast(cont ? `Ночь ${this.story.night}. Продолжение.` : 'Ночь 1. Дверь заперта снаружи.', 4000);
            if (isTouch()) {
                void document.documentElement.requestFullscreen?.().then(() => (screen.orientation as any)?.lock?.('landscape').catch(() => undefined)).catch(() => undefined);
            } else this.input.requestPointerLock();
            loading.hide();
        } catch (e) {
            console.error(e);
            loading.error(`Не удалось запустить игру.\n${(e as Error).message}`);
            throw e;
        }
    }

    private async createApp() {
        const deviceTypes = this.settings.renderer === 'webgpu' ? [pc.DEVICETYPE_WEBGPU, pc.DEVICETYPE_WEBGL2] : [pc.DEVICETYPE_WEBGL2];
        const q = QUALITY[this.settings.quality];
        const device = await pc.createGraphicsDevice(this.canvas, { deviceTypes, antialias: q.antialias, powerPreference: 'high-performance' } as any);
        device.maxPixelRatio = Math.min(window.devicePixelRatio, 2) * q.pixelRatio;
        const opts = new pc.AppOptions();
        opts.graphicsDevice = device;
        opts.componentSystems = [pc.RenderComponentSystem, pc.CameraComponentSystem, pc.LightComponentSystem];
        opts.resourceHandlers = [pc.TextureHandler, pc.ContainerHandler];
        const app = new pc.AppBase(this.canvas);
        app.init(opts);
        app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
        app.setCanvasResolution(pc.RESOLUTION_AUTO);
        window.addEventListener('resize', () => app.resizeCanvas());
        document.addEventListener('visibilitychange', () => { if (document.hidden) this.setPaused(true); });
        this.app = app;

        const scene = app.scene;
        scene.ambientLight = new pc.Color(0.028, 0.032, 0.046);
        scene.clusteredLightingEnabled = true;
        scene.lighting.cells = new pc.Vec3(10, 4, 10);
        scene.lighting.maxLightsPerCell = 8;
        scene.lighting.shadowsEnabled = true;
        scene.lighting.cookiesEnabled = true;
        scene.lighting.cookieAtlasResolution = 512;
        scene.lighting.shadowAtlasResolution = q.flashShadowRes * 2;
        scene.fog.type = pc.FOG_EXP2;
        scene.fog.color = new pc.Color(0.01, 0.012, 0.018);
        scene.fog.density = 0.018;
        if (new URLSearchParams(location.search).has('bright')) { scene.ambientLight = new pc.Color(0.55, 0.55, 0.55); scene.fog.density = 0; }
    }

    private buildWorld(lib: MaterialLibrary) {
        const mb = new MeshBuilder(lib.uvScale);
        const arch = new ArchitectureBuilder(mb).build();
        // One entity per floor so the floors the player cannot see are skipped entirely (docs/PERFORMANCE.md).
        for (const [group, instances] of mb.buildGroups(this.app.graphicsDevice, k => lib.get(k))) {
            const part = new pc.Entity('house_' + group);
            part.addComponent('render', { meshInstances: instances, castShadows: true, receiveShadows: true });
            this.app.root.addChild(part);
            if (group !== 'X') this.levelEntities[group as LevelId].push(part);
        }
        this.physics.addStaticBoxes(arch.colliders);
        this.stats.triangles = mb.triangleCount;
        this.stats.colliders = arch.colliders.length;

        this.pendingLights = arch.lights;
        const q = QUALITY[this.settings.quality];
        // Player
        this.player = new PlayerController(this.app, this.physics, this.input, q);
        this.player.spawn(PLAYER_START.x, LEVELS[PLAYER_START.level].y, PLAYER_START.z, PLAYER_START.yaw);
        const cam = this.player.camera.camera!;
        cam.toneMapping = pc.TONEMAP_ACES;
        cam.gammaCorrection = pc.GAMMA_SRGB;
        this.applySettings(this.settings);

        // UI
        const ch = document.createElement('div'); ch.className = 'crosshair'; this.ui.appendChild(ch);
        const vg = document.createElement('div'); vg.className = 'vignette'; this.ui.appendChild(vg);
        this.updateTouch();
        // some phones and browsers misreport touch support: in Auto mode switch on the controls at the first real touch
        window.addEventListener('touchstart', () => { this.touchSeen = true; this.updateTouch(); }, { once: true, passive: true });
        this.inventory = new Inventory(this.ui, () => this.story, this.hud, () => this.player.battery, () => { if (!isTouch()) this.input.requestPointerLock(); });
        this.pause = new PauseMenu(this.ui, this.settings, { resume: () => this.setPaused(false), apply: s => this.applySettings(s), editLayout: () => this.editLayout() });
        if (this.settings.debug) { this.debugEl = document.createElement('div'); this.debugEl.className = 'debug'; this.ui.appendChild(this.debugEl); }
        this.canvas.addEventListener('click', () => { if (!this.paused) this.input.requestPointerLock(); });
        document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !isTouch() && (window as any).__started && !this.inventory?.open && !this.editingLayout) this.setPaused(true); });
        (window as any).__started = true;

        this.app.on('update', (dt: number) => this.update(dt));
    }

    /** Cozy-but-scary lighting: warm 2700K pools with shades, cold moon through windows, flicker in the bad wiring. */
    private buildLights(lights: LightSpec[]) {
        const q = QUALITY[this.settings.quality];
        const hi = this.settings.quality === 'high' || this.settings.quality === 'ultra';
        const shadowRooms = new Set(['G2', 'G8', 'F10', 'F3']);
        const flickerRooms = new Set(['F6', 'B1', 'B4']);
        for (const l of lights) {
            let kind: LampKind = flickerRooms.has(l.room) ? 'bare' : l.on ? 'table' : l.standing ? 'floor' : 'pendant';
            let base = new pc.Vec3(l.pos[0], l.pos[1], l.pos[2]);
            if (l.on) {
                const prop = this.props?.entities.get(l.on);
                if (prop) base = new pc.Vec3(prop.center.x, prop.center.y + prop.half.y, prop.center.z);
                else kind = 'pendant';
            } else if (kind === 'pendant' || kind === 'bare') {
                const room = ROOMS.find(r => r.id === l.room)!;
                const L = room.level === 'F' ? 3.05 + 2.6 : room.level === 'B' ? -2.5 + 2.25 : 2.8;
                base = new pc.Vec3(l.pos[0], L, l.pos[2]);
            }
            const fx = buildLamp(this.app, kind, base, l.color);
            const e = new pc.Entity('lamp_' + l.room);
            e.setPosition(fx.lightPos);
            const shadows = hi && shadowRooms.has(l.room);
            e.addComponent('light', {
                type: 'omni', color: new pc.Color(...l.color), intensity: l.intensity * 1.25, range: l.range,
                falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED, castShadows: shadows, shadowResolution: 512, shadowBias: 0.25, normalOffsetBias: 0.06
            });
            this.app.root.addChild(e);
            // Lamps and walls are static: render their shadow map once, and again only when a nearby door moves.
            if (shadows) e.light!.shadowUpdateMode = pc.SHADOWUPDATE_THISFRAME;
            const lvl = ROOMS.find(r => r.id === l.room)!.level;
            this.lampsByLevel.push({ level: lvl, light: e, fixture: fx.root, shadow: shadows, refresh: 0, circuit2: flickerRooms.has(l.room) });
            if (flickerRooms.has(l.room)) this.flicker.push({ light: e.light!, base: l.intensity * 1.25, bulb: fx.bulbMat, t: Math.random() * 10 });
        }
        // Moonlight: one shadowed directional on high/ultra; elsewhere narrow cold spots behind every window.
        const moonCol = new pc.Color(0.5, 0.6, 0.78);
        if (q.moonShadows) {
            const moon = new pc.Entity('moon');
            moon.addComponent('light', { type: 'directional', color: moonCol, intensity: 0.42, castShadows: true, shadowResolution: 2048, shadowDistance: 30, numCascades: 1, shadowBias: 0.3, normalOffsetBias: 0.05 });
            moon.setEulerAngles(40, 35, 0);
            this.app.root.addChild(moon);
        } else {
            import('../level/LevelData').then(({ OPENINGS, LEVELS }) => {
                for (const o of OPENINGS) {
                    if (o.kind !== 'window') continue;
                    const y = LEVELS[o.level].y + (o.sill ?? 0) + o.h;
                    const out = o.axis === 'h' ? (o.at < 1 ? -1 : 1) : (o.at < 1 ? -1 : 1);
                    const e = new pc.Entity('moonspot');
                    if (o.axis === 'h') e.setPosition(o.c, y + 0.6, o.at + out * 1.2); else e.setPosition(o.at + out * 1.2, y + 0.6, o.c);
                    e.addComponent('light', { type: 'spot', color: moonCol, intensity: 0.9, range: 6, innerConeAngle: 10, outerConeAngle: 28, castShadows: false, falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED });
                    const target = o.axis === 'h' ? new pc.Vec3(o.c, LEVELS[o.level].y, o.at - out * 2.2) : new pc.Vec3(o.at - out * 2.2, LEVELS[o.level].y, o.c);
                    e.lookAt(target); e.rotateLocal(-90, 0, 0);
                    this.app.root.addChild(e);
                    this.lampsByLevel.push({ level: o.level, light: e, fixture: e, shadow: false, refresh: 0 });
                    this.visibleLevel = null;
                }
            });
        }
        // film grain
        const grain = document.createElement('div'); grain.className = 'grain'; this.ui.appendChild(grain);
        const cv = document.createElement('canvas'); cv.width = cv.height = 96; const g2 = cv.getContext('2d')!;
        const frames: string[] = [];
        for (let f = 0; f < 6; f++) {
            const img = g2.createImageData(96, 96);
            for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
            g2.putImageData(img, 0, 0); frames.push(cv.toDataURL());
        }
        let fi = 0; setInterval(() => { grain.style.backgroundImage = `url(${frames[fi = (fi + 1) % frames.length]})`; }, 90);
    }

    applySettings(s: Settings) {
        const qualityChanged = s.quality !== this.settings.quality;
        this.settings = s;
        saveSettings(s);
        this.input.lookSensitivity = s.sensitivity;
        this.audio.setVolume(s.volume ?? 0.9);
        if (this.player) this.player.bobAmount = s.bob;
        if (this.pause) this.updateTouch();
        if (qualityChanged) location.reload();
    }

    /** Phone controls according to Settings: auto (touch screen detected), on, off. */
    private updateTouch() {
        const s = this.settings;
        const want = s.touch === 'on' || (s.touch === 'auto' && (isTouch() || this.touchSeen));
        if (want && !this.mobile) {
            this.mobile = new MobileControls(this.ui, this.input, () => this.setPaused(true), () => this.toggleInventory());
            const rh = document.createElement('div'); rh.className = 'rotate-hint';
            rh.innerHTML = '<svg viewBox="0 0 24 24" width="54" height="54" fill="none" stroke="#c9a96e" stroke-width="1.4"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 12a9 9 0 0 1 4-7.5M21 12a9 9 0 0 1-4 7.5"/></svg><div>Поверните телефон горизонтально</div>';
            document.body.appendChild(rh);
        }
        if (this.mobile) { this.mobile.setVisible(want); this.mobile.applyStyle(s.btnScale ?? 1, s.btnOpacity ?? 0.9, s.layout ?? {}); }
    }

    private editLayout() {
        if (!this.mobile) { this.settings = { ...this.settings, touch: 'on' }; this.updateTouch(); }
        this.editingLayout = true;
        this.pause?.show(false);
        this.mobile!.editLayout(layout => {
            this.editingLayout = false;
            if (layout) this.applySettings({ ...this.settings, layout });
            this.pause?.sync(this.settings);
            this.pause?.show(this.paused);
        });
    }

    toggleInventory() {
        if (!this.inventory || this.menuMode || this.story?.ended) return;
        if (!this.inventory.open) { this.inventory.show(); if (document.pointerLockElement) document.exitPointerLock(); }
        else this.inventory.close();
    }

    setPaused(p: boolean) {
        if (this.paused === p) return;
        this.paused = p;
        this.pause?.show(p);
        if (!p) this.input.requestPointerLock();
        bus.emit('game:pause', { paused: p });
    }

    private update(rawDt: number) {
        this.input.sample();
        if (this.menuMode) {
            // slow cinematic drift through the hall behind the title menu
            this.menuT += rawDt;
            const k = (Math.sin(this.menuT * 0.07 - Math.PI / 2) + 1) / 2;
            const x = 8.45 - k * 0.5, z = 10.5 - k * 2.6;
            this.player.root.setPosition(x, 0, z);
            this.player.root.setEulerAngles(0, -22 + Math.sin(this.menuT * 0.11) * 9, 0);
            this.player.camera.setLocalPosition(0, 1.58 + Math.sin(this.menuT * 0.6) * 0.008, 0);
            this.player.camera.setLocalEulerAngles(7 + Math.sin(this.menuT * 0.09) * 3, 0, Math.sin(this.menuT * 0.13) * 0.6);
            this.player.flashlight.light!.enabled = false;
            for (const f of this.flicker) { f.t += rawDt; const n = Math.sin(f.t * 13.1) * Math.sin(f.t * 7.3) * Math.sin(f.t * 2.1); const o = n > 0.55 ? 0.15 : 1 - Math.max(0, n) * 0.4; f.light.intensity = f.base * o; }
            this.updateVisibility(rawDt);
            this.input.endFrame();
            return;
        }
        if (this.input.invToggle) this.toggleInventory();
        if (this.input.pauseToggle) { if (this.inventory?.open) this.inventory.close(); else this.setPaused(!this.paused); }
        if (this.paused || this.inventory?.open || this.editingLayout) { this.input.endFrame(); return; }
        // fixed 60 Hz simulation step for physics/controller
        const step = 1 / 60;
        this.acc = Math.min(this.acc + Math.min(rawDt, 0.1), step * 4);
        let first = true;
        while (this.acc >= step) {
            if (!first) { this.input.look.x = 0; this.input.look.y = 0; this.input.crouchToggle = false; this.input.flashlightToggle = false; }
            this.player.update(step);
            this.physics.step(step);
            this.acc -= step;
            first = false;
        }
        this.doors.update(Math.min(rawDt, 0.05));
        this.story?.update(Math.min(rawDt, 0.05));
        this.endgame?.update(Math.min(rawDt, 0.05));
        for (const f of this.flicker) {
            f.t += rawDt;
            const n = Math.sin(f.t * 13.1) * Math.sin(f.t * 7.3) * Math.sin(f.t * 2.1);
            const out = n > 0.55 ? 0.15 : 1 - Math.max(0, n) * 0.4;
            f.light.intensity = f.base * out; f.bulb.emissiveIntensity = 3 * out; f.bulb.update();
        }
        const cam = this.player.camera;
        const cp = cam.getPosition(), fw = cam.forward;
        this.audio.setListener(cp, fw);
        if (this.enemy && this.story && !this.story.ended) {
            this.enemy.update(Math.min(rawDt, 0.05));
            const e = this.enemy, ep = e.pos;
            const head = new pc.Vec3(ep.x, ep.y + 1.6, ep.z);
            const d = head.clone().sub(cp); const len = Math.max(0.01, d.length()); d.mulScalar(1 / len);
            const hit = this.physics.ray(cp, d, len, this.player.collider);
            const occl = hit !== null && hit < len - 0.4;
            const tension = e.isChasing ? 1 : Math.max(0, 1 - len / 12) * (e.state === 'Investigate' || e.state === 'Search' ? 0.8 : 0.45);
            this.audio.updateEnemy(ep, e.state === 'Suspicious', tension, occl);
        }
        this.haunt?.update(Math.min(rawDt, 0.05));
        if (this.hud && this.player.hidden) {
            this.hud.setPrompt('Выйти из шкафа');
            if (this.input.interact) this.player.unhide();
        } else if (this.hud && !this.hud.noteOpen) {
            const it = this.ix.update(cp, fw, this.player.collider);
            this.hud.setPrompt(it ? it.label() : null);
            if (this.input.interact && it) it.act();
        } else if (this.hud && this.input.interact) this.hud.closeNote();
        this.mobile?.setState({ crouched: this.player.crouched, light: this.player.flashlightOn, prompt: this.hud?.promptText ?? null });
        this.input.endFrame();
        this.fpsT += rawDt; this.fpsN++;
        if (this.fpsT >= 0.5) { this.fps = this.fpsN / this.fpsT; this.fpsT = 0; this.fpsN = 0; }
        this.updateVisibility(rawDt);
        if (this.debugEl) {
            const p = this.player.position;
            this.debugEl.textContent = `FPS ${this.fps.toFixed(0)}  ${this.settings.quality}\npos ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}\nroom ${this.player.roomId} ${this.player.roomName()}\nstamina ${this.player.stamina.toFixed(1)}  grounded ${this.player.grounded}\ntris ${this.stats.triangles}  colliders ${this.stats.colliders}\nenemy ${this.enemy?.state ?? '-'}  night ${this.story?.night ?? 1}  nav ${this.nav?.nodes.length ?? 0}`;
        }
    }

    private playerView(): PlayerView {
        const p = this.player.position, eye = this.player.camera.getPosition();
        const room = roomAt(levelOfY(p.y + 0.1), p.x, p.z);
        const circuit2 = !!room && ['F6', 'B1', 'B4'].includes(room.id);
        const lit = (this.player.flashlightOn && this.player.battery > 0) || (!!room?.lamp && (!circuit2 || !!this.story?.flags.has('power')));
        return { pos: p, eye, crouched: this.player.crouched, hidden: !!this.player.hidden, lit, collider: this.player.collider };
    }

    private applyNight() {
        if (!this.enemy) return;
        const n = this.story.night - 1;
        this.enemy.hearMult = 1 + 0.15 * n;
        this.enemy.speedMult = 1 + 0.05 * n;
        // later nights: new routes (basement, guest room, archive) and broken glass in the passages
        const extra: { p: [number, number, number]; idle: [number, number] }[] = [];
        if (n >= 1) extra.push({ p: [9.6, -2.5, 10.8], idle: [6, 12] }, { p: [14.0, 3.05, 11.6], idle: [5, 9] }, { p: [1.6, 0, 6.6], idle: [4, 8] });
        if (n >= 2) extra.push({ p: [2.5, 3.05, 7.0], idle: [6, 10] }, { p: [3.5, 3.05, 11.8], idle: [5, 8] }, { p: [7.8, -2.5, 6.0], idle: [4, 7] });
        this.enemy.extraStops = extra;
        const corridors = new Set(['G2', 'F6', 'F1', 'B2', 'B1', 'G3']);
        this.endgame?.scatterGlass(this.nav.nodes.filter(nd => corridors.has(nd.room)).map(nd => nd.p), this.story.night, new pc.Vec3(PLAYER_START.x, LEVELS.F.y, PLAYER_START.z));
    }

    /** Caught: no death. Fade, next night, wake up in the tenant room (docs/GAME_DESIGN.md 4.7). */
    private onCaught() {
        if (this.story.ended) return;
        this.caughtTimes++;
        this.player.frozen = true;
        this.player.unhide();
        // he is suddenly right in front of you
        const e = this.enemy!, pp = this.player.position;
        e.lunge(pp);
        this.player.faceTowards(e.pos.clone().add(new pc.Vec3(0, 1.62, 0)));
        this.audio.play('caught', undefined, 1.4);
        this.audio.play('chase_start');
        setTimeout(() => this.hud.fadeTo(1, 350), 900);
        setTimeout(() => {
            this.story.night++;
            if (this.story.night > 5) { this.story.ending('bad'); return; }
            this.player.unhide();
            this.player.frozen = false;
            this.player.teleport(PLAYER_START.x, LEVELS.F.y, PLAYER_START.z, PLAYER_START.yaw, 0);
            this.enemy!.spawn(new pc.Vec3(13.4, 0, 10.6), 'Idle', 12);
            this.applyNight();
            this.story.save(); this.story.updateObjective();
            this.hud.fadeTo(0, 1800);
            this.hud.toast(`Ночь ${this.story.night}. Вы снова в своей комнате. Он стал внимательнее.`, 4500);
        }, 1900);
    }

    /** Hide floors (geometry, furniture, lamps) the player cannot see from where they stand. */
    private updateVisibility(dt: number) {
        const lvl = levelOfY(this.player.position.y + 0.1);
        if (lvl !== this.visibleLevel) {
            this.visibleLevel = lvl;
            const show: Record<LevelId, boolean> = { B: lvl !== 'F', G: true, F: lvl !== 'B' };
            for (const k of ['B', 'G', 'F'] as LevelId[]) {
                for (const e of this.levelEntities[k]) e.enabled = show[k];
                for (const e of this.props.byLevel[k]) e.enabled = show[k];
            }
            for (const l of this.lampsByLevel) {
                const on = show[l.level] && (!l.circuit2 || !!this.story?.flags.has('power'));
                l.light.enabled = on; l.fixture.enabled = on;
                if (on && l.shadow) l.refresh = 0.2;
            }
        }
        for (const l of this.lampsByLevel) {
            if (l.refresh > 0) { l.refresh -= dt; l.light.light!.shadowUpdateMode = pc.SHADOWUPDATE_THISFRAME; }
        }
    }

    /** Realistic torch beam: hot centre, reflector ring, dimmer spill and a little lens dirt. */
    private flashlightCookie() {
        const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
        const g = cv.getContext('2d')!;
        const img = g.createImageData(S, S);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            const dx = (x - S / 2) / (S / 2), dy = (y - S / 2) / (S / 2);
            const r = Math.hypot(dx, dy);
            let v = 0.32 * Math.max(0, 1 - r) ** 0.6;                  // spill
            v += 0.75 * Math.exp(-((r / 0.22) ** 2));                   // hotspot
            v += 0.28 * Math.exp(-(((r - 0.38) / 0.045) ** 2));         // reflector ring
            v *= 0.92 + 0.08 * Math.sin(dx * 37 + Math.sin(dy * 23) * 3); // lens imperfections
            if (r > 0.98) v = 0;
            const c = Math.max(0, Math.min(255, v * 255));
            const i = (y * S + x) * 4;
            img.data[i] = img.data[i + 1] = img.data[i + 2] = c; img.data[i + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        const tex = new pc.Texture(this.app.graphicsDevice, { width: S, height: S, format: pc.PIXELFORMAT_RGBA8, mipmaps: false, name: 'flashlight_cookie' });
        tex.setSource(cv);
        return tex;
    }

    /** Moon with a soft halo, seen through the front and side windows. */
    private buildSky() {
        const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
        const g = cv.getContext('2d')!;
        const halo = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
        halo.addColorStop(0, 'rgba(235,240,255,1)'); halo.addColorStop(0.14, 'rgba(225,232,250,1)');
        halo.addColorStop(0.17, 'rgba(150,170,210,0.35)'); halo.addColorStop(0.45, 'rgba(70,90,130,0.08)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = halo; g.fillRect(0, 0, S, S);
        g.fillStyle = 'rgba(120,130,150,0.25)';
        for (const [x, y, r] of [[118, 120, 9], [140, 134, 6], [126, 142, 5], [134, 112, 4]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
        const tex = new pc.Texture(this.app.graphicsDevice, { width: S, height: S, format: pc.PIXELFORMAT_RGBA8, name: 'moon' });
        tex.setSource(cv);
        const m = new pc.StandardMaterial();
        m.useLighting = false; m.useFog = false; m.useSkybox = false;
        m.diffuse = new pc.Color(0, 0, 0); m.emissive = new pc.Color(1, 1, 1); m.emissiveMap = tex; m.emissiveIntensity = 1.4;
        m.opacityMap = tex; m.opacityMapChannel = 'a'; m.blendType = pc.BLEND_ADDITIVE; m.depthWrite = false; m.update();
        const moon = new pc.Entity('moon_disc');
        moon.addComponent('render', { type: 'plane', material: m, castShadows: false, receiveShadows: false });
        moon.setPosition(30, 26, 62); moon.setLocalScale(18, 1, 18);
        moon.lookAt(9, 2, 6.5); moon.rotateLocal(90, 0, 0);
        this.app.root.addChild(moon);
    }

    /** Debug helper used by tests: grab the next rendered frame as a PNG data URL. */
    capture(): Promise<string> {
        return new Promise(res => this.app.once('frameend', () => res(this.canvas.toDataURL('image/png'))));
    }

    /** Debug helper used by tests: place the camera anywhere. */
    teleport(x: number, y: number, z: number, yaw = 0, pitch = 0) { this.player.teleport(x, y, z, yaw, pitch); }
}
