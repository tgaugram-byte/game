import * as pc from 'playcanvas';
import { Physics } from '../physics/Physics';
import { InputManager } from '../input/InputManager';
import { MaterialLibrary } from '../level/MaterialLibrary';
import { MeshBuilder } from '../level/MeshBuilder';
import { ArchitectureBuilder } from '../level/ArchitectureBuilder';
import { LEVELS, PLAYER_START } from '../level/LevelData';
import { PlayerController } from '../player/PlayerController';
import { MobileControls } from '../ui/MobileControls';
import { LoadingScreen, PauseMenu } from '../ui/Screens';
import { QUALITY, isTouch, loadSettings, saveSettings, type Settings } from './GameConfig';
import { bus } from './EventBus';

export class Game {
    app!: pc.AppBase;
    physics = new Physics();
    input: InputManager;
    player!: PlayerController;
    settings: Settings = loadSettings();
    paused = false;
    private ui = document.getElementById('ui')!;
    private mobile?: MobileControls;
    private pause!: PauseMenu;
    private debugEl?: HTMLElement;
    private acc = 0;
    private fps = 0; private fpsT = 0; private fpsN = 0;
    stats = { triangles: 0, drawCalls: 0, colliders: 0 };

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
            await lib.load(f => loading.progress(0.1 + f * 0.8));
            this.buildWorld(lib);
            loading.progress(1);
            this.app.start();
            (window as any).__game = this;
            (window as any).__ready = true;
            await loading.waitForTap();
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
        scene.ambientLight = new pc.Color(0.045, 0.05, 0.065);
        scene.clusteredLightingEnabled = true;
        scene.lighting.shadowsEnabled = true;
        scene.lighting.cookiesEnabled = false;
        scene.lighting.shadowAtlasResolution = q.flashShadowRes * 2;
        scene.fog.type = pc.FOG_EXP2;
        scene.fog.color = new pc.Color(0.01, 0.012, 0.018);
        scene.fog.density = 0.018;
    }

    private buildWorld(lib: MaterialLibrary) {
        const mb = new MeshBuilder(lib.uvScale);
        const arch = new ArchitectureBuilder(mb).build();
        const instances = mb.build(this.app.graphicsDevice, k => lib.get(k));
        const house = new pc.Entity('house');
        house.addComponent('render', { meshInstances: instances, castShadows: true, receiveShadows: true });
        this.app.root.addChild(house);
        this.physics.addStaticBoxes(arch.colliders);
        this.stats.triangles = mb.triangleCount;
        this.stats.colliders = arch.colliders.length;

        for (const l of arch.lights) {
            const e = new pc.Entity('lamp');
            e.setPosition(l.pos[0], l.pos[1], l.pos[2]);
            e.addComponent('light', {
                type: 'omni', color: new pc.Color(...l.color), intensity: l.intensity, range: l.range,
                falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED, castShadows: false
            });
            this.app.root.addChild(e);
            // visible bulb
            const bulb = new pc.Entity('bulb');
            const m = new pc.StandardMaterial();
            m.emissive = new pc.Color(l.color[0], l.color[1] * 0.95, l.color[2] * 0.85); m.emissiveIntensity = 2.5; m.diffuse = new pc.Color(0, 0, 0); m.update();
            bulb.addComponent('render', { type: 'sphere', material: m, castShadows: false });
            bulb.setLocalScale(0.07, 0.09, 0.07);
            e.addChild(bulb);
        }
        // Moonlight (cool, low). Shadowed on high/ultra so it only enters through windows.
        const q = QUALITY[this.settings.quality];
        const moon = new pc.Entity('moon');
        moon.addComponent('light', {
            type: 'directional', color: new pc.Color(0.56, 0.65, 0.78), intensity: q.moonShadows ? 0.35 : 0.0,
            castShadows: q.moonShadows, shadowResolution: 2048, shadowDistance: 30, numCascades: 1, shadowBias: 0.3, normalOffsetBias: 0.05
        });
        moon.setEulerAngles(38, 35, 0);
        this.app.root.addChild(moon);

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
        if (isTouch()) this.mobile = new MobileControls(this.ui, this.input, () => this.setPaused(true));
        this.pause = new PauseMenu(this.ui, this.settings, { resume: () => this.setPaused(false), apply: s => this.applySettings(s) });
        if (this.settings.debug) { this.debugEl = document.createElement('div'); this.debugEl.className = 'debug'; this.ui.appendChild(this.debugEl); }
        this.canvas.addEventListener('click', () => { if (!this.paused) this.input.requestPointerLock(); });
        document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !isTouch() && (window as any).__started) this.setPaused(true); });
        (window as any).__started = true;

        this.app.on('update', (dt: number) => this.update(dt));
    }

    applySettings(s: Settings) {
        const qualityChanged = s.quality !== this.settings.quality;
        this.settings = s;
        saveSettings(s);
        this.input.lookSensitivity = s.sensitivity;
        if (this.player) this.player.bobAmount = s.bob;
        if (qualityChanged) location.reload();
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
        if (this.input.pauseToggle) this.setPaused(!this.paused);
        if (this.paused) { this.input.endFrame(); return; }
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
        this.mobile?.setState({ crouched: this.player.crouched, light: this.player.flashlightOn });
        this.input.endFrame();
        this.fpsT += rawDt; this.fpsN++;
        if (this.fpsT >= 0.5) { this.fps = this.fpsN / this.fpsT; this.fpsT = 0; this.fpsN = 0; }
        if (this.debugEl) {
            const p = this.player.position;
            this.debugEl.textContent = `FPS ${this.fps.toFixed(0)}  ${this.settings.quality}\npos ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}\nroom ${this.player.roomId} ${this.player.roomName()}\nstamina ${this.player.stamina.toFixed(1)}  grounded ${this.player.grounded}\ntris ${this.stats.triangles}  colliders ${this.stats.colliders}`;
        }
    }

    /** Debug helper used by tests: grab the next rendered frame as a PNG data URL. */
    capture(): Promise<string> {
        return new Promise(res => this.app.once('frameend', () => res(this.canvas.toDataURL('image/png'))));
    }

    /** Debug helper used by tests: place the camera anywhere. */
    teleport(x: number, y: number, z: number, yaw = 0, pitch = 0) { this.player.teleport(x, y, z, yaw, pitch); }
}
