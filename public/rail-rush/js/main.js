import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildTextures } from './utils/Textures.js';
import { Save } from './utils/Storage.js';
import { WorldGenerator } from './world/WorldGenerator.js';
import { Player, SKINS, DECKS } from './entities/Player.js';
import { Chaser } from './entities/Chaser.js';
import { Obstacles, POWER_COLORS } from './entities/Obstacles.js';
import { FX } from './systems/Particles.js';
import { AudioManager } from './systems/AudioManager.js';
import { InputManager } from './systems/InputManager.js';
import { UI } from './ui/UI.js';

/** Game states. DYING is the short fall/catch animation between PLAYING and GAMEOVER. */
export const STATE = { MENU: 'MENU', PLAYING: 'PLAYING', PAUSED: 'PAUSED', DYING: 'DYING', GAMEOVER: 'GAMEOVER' };
/** Power-up durations in seconds. */
const DUR = { jet: 8, shoes: 12, magnet: 12, board: 15 };
const SPEED0 = 17, SPEED_MAX = 36, ACCEL = 0.17;   // m/s, m/s per second
const STREAK_STEP = 450;                             // metres without a stumble per multiplier step
const MULT_MAX = 10;

class Game {
    async init() {
        this.S = Save.load();
        this.mobile = matchMedia('(pointer: coarse)').matches;
        // canvas text in textures uses the arcade font: wait for it so graffiti/logos are drawn with it
        try { await Promise.race([document.fonts.load('900 40px "Russo One"'), new Promise(r => setTimeout(r, 2500))]); } catch { /* fallback fonts are fine */ }
        this.setupRenderer();
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 420);
        this.T = buildTextures();
        const shadows = this.S.quality !== 'low';
        this.world = new WorldGenerator(this.scene, this.T, { shadows });
        this.obs = new Obstacles(this.scene, this.T, shadows);
        this.player = new Player(this.scene, this.S.skin, this.S.deck, shadows);
        this.chaser = new Chaser(this.scene, shadows);
        this.fx = new FX(this.scene);
        this.audio = new AudioManager(); this.audio.setSfx(this.S.sound); this.audio.setMusic(this.S.music);
        this.input = new InputManager(this.renderer.domElement);
        this.input.onPause = () => this.togglePause();
        this.input.onFirstGesture = () => this.audio.init();
        this.obs.onHorn = o => this.audio.horn(o.vz ? 1 : 0.5);
        this.setupPost();
        this.ui = new UI(this);
        addEventListener('resize', () => this.resize()); this.resize();
        document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === STATE.PLAYING) this.togglePause(); });
        // camera state
        this.camPos = new THREE.Vector3(0, 4, 8); this.camLook = new THREE.Vector3(); this.fov = 62; this.trauma = 0; this.t = 0;
        this.toMenu();
        this.clock = new THREE.Clock();
        this.ui.ready();
        this.renderer.setAnimationLoop(() => this.frame());
        window.__game = this;
    }

    // ------------------------------------------------------------------ rendering
    setupRenderer() {
        const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
        this.pr = Math.min(devicePixelRatio, this.mobile ? 1.5 : 2);
        r.setPixelRatio(this.pr);
        r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
        r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
        r.outputColorSpace = THREE.SRGBColorSpace;
        document.getElementById('game').appendChild(r.domElement);
    }
    /**
     * Post-processing: scene -> HDR half-float target (MSAA on desktop) -> UnrealBloom (only pixels
     * brighter than the threshold glow: coins, headlights, neon, sun) -> OutputPass (tone mapping + sRGB).
     * Bloom runs at half resolution to stay at 60 FPS on phones.
     */
    setupPost() {
        const w = innerWidth, h = innerHeight;
        const rt = new THREE.WebGLRenderTarget(w * this.pr, h * this.pr, { type: THREE.HalfFloatType, samples: this.mobile ? 0 : 4 });
        this.composer = new EffectComposer(this.renderer, rt);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.62, 0.5, 0.86);
        this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
        this.applyQuality();
    }
    applyQuality() {
        const q = this.S.quality, low = q === 'low';
        this.renderer.shadowMap.enabled = !low; this.world.setShadows(!low);
        this.usePost = !low;
        this.renderer.setPixelRatio(low ? 1 : this.pr);
        this.resize();
        this.scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.needsUpdate = true); } });
    }
    resize() {
        const w = innerWidth, h = innerHeight;
        this.renderer.setSize(w, h);
        if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); this.bloom.resolution.set(w / 2, h / 2); }
        this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
        this.portrait = h > w;
        this.fx?.setScale(h * this.renderer.getPixelRatio());
    }

    // ------------------------------------------------------------------ states
    resetRun() {
        this.obs.reset(); this.fx.clear();
        this.player.reset(); this.world.reset();
        this.speed = SPEED0; this.dist = 0; this.score = 0; this.runCoins = 0; this.streak = 0; this.mult = 1;
        this.combo = 0; this.comboT = 0; this.revives = 0; this.dustT = 0; this.prevJet = 0;
        this.chaser.dist = 34;
    }
    toMenu() {
        this.state = STATE.MENU; this.audio.stopMusic(); this.audio.jet(false);
        this.resetRun(); this.player.chaser = 0;
        this.ui.show('menu');
    }
    start() {
        this.audio.init();
        this.resetRun();
        this.obs.fill(this.player.z, this.speed, 0);
        this.player.chaser = 3;                     // the inspector starts right behind you, then falls back
        this.state = STATE.PLAYING; this.input.clear();
        this.audio.startMusic(); this.audio.whistle(); setTimeout(() => this.audio.bark(), 260);
        this.ui.show('hud'); this.ui.hint();
        if (this.mobile && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    }
    togglePause() {
        if (this.state === STATE.PLAYING) { this.state = STATE.PAUSED; this.audio.stopMusic(); this.audio.jet(false); this.ui.show('pause'); }
        else if (this.state === STATE.PAUSED) { this.state = STATE.PLAYING; this.audio.startMusic(); if (this.player.power.jet > 0) this.audio.jet(true); this.ui.show('hud'); this.clock.getDelta(); this.input.clear(); }
    }
    die(caught) {
        const P = this.player;
        this.state = STATE.DYING; this.deathT = 0; P.dead = true; P.chaser = 8;
        this.fx.crash(new THREE.Vector3(P.x, P.y + 1, P.z - 0.4));
        this.audio.crash(); if (caught) { this.audio.whistle(); this.audio.bark(); }
        this.audio.stopMusic(); this.audio.jet(false);
        this.addTrauma(1); this.ui.flash(); if (navigator.vibrate) navigator.vibrate(120);
    }
    gameOver() {
        this.state = STATE.GAMEOVER;
        const sc = Math.floor(this.score);
        this.S.coins += this.runCoins;
        const prevBest = this.S.best;
        const rank = Save.submit(sc, this.runCoins);
        this.ui.gameOver({ score: sc, coins: this.runCoins, best: this.S.best, newBest: sc > prevBest, rank, cost: this.reviveCost() });
    }
    reviveCost() { return 500 * Math.pow(2, this.revives); }
    revive() {
        const c = this.reviveCost(); if (this.S.coins < c) return;
        this.S.coins -= c; this.revives++; Save.save();
        const P = this.player;
        this.obs.clearAhead(P.z, 60);
        P.dead = false; P.invuln = 3; P.chaser = 0; P.vy = 0; P.roll = 0; P.body.rotation.set(0, 0, 0);
        this.state = STATE.PLAYING; this.audio.startMusic(); this.ui.show('hud'); this.input.clear();
    }

    // ------------------------------------------------------------------ gameplay events
    addTrauma(v) { this.trauma = Math.min(1, this.trauma + v); }
    stumble() {
        const P = this.player; if (P.invuln > 0) return;
        this.addTrauma(0.45); this.audio.stumble(); this.streak = 0; this.updateMult();
        if (navigator.vibrate) navigator.vibrate(40);
        if (P.chaser > 0) return this.die(true);
        P.chaser = 8; this.audio.whistle(); setTimeout(() => this.audio.bark(), 280);
        this.ui.toast('Осторожно!', 'warn');
    }
    crash() {
        const P = this.player; if (P.invuln > 0) return;
        if (P.power.board > 0) {   // the hoverboard takes the hit
            P.power.board = 0; P.invuln = 1.6; this.audio.boardBreak(); this.addTrauma(0.6);
            this.fx.boardBreak(new THREE.Vector3(P.x, P.y + 0.3, P.z)); this.ui.toast('Ховерборд разбит!', 'warn'); this.ui.flash();
            this.streak = 0; this.updateMult(); return;
        }
        this.die(false);
    }
    useBoard() {
        const P = this.player;
        if (this.state !== STATE.PLAYING || P.power.board > 0 || this.S.boards <= 0) return;
        this.S.boards--; Save.save(); P.power.board = DUR.board; this.audio.board(); this.ui.toast('Ховерборд!');
        this.fx.power(new THREE.Vector3(P.x, P.y + 0.4, P.z), [[0.1, 0.8, 1], [1, 1, 1]]);
    }
    updateMult() { const m = Math.min(MULT_MAX, 1 + Math.floor(this.streak / STREAK_STEP)); if (m !== this.mult) { const up = m > this.mult; this.mult = m; if (up) { this.ui.toast(`Множитель x${m}`); this.audio.power(); } } }

    // ------------------------------------------------------------------ main loop
    frame() {
        const dt = Math.min(0.05, this.clock.getDelta());   // clamp: no tunnelling through obstacles after a hitch
        this.t += dt;
        if (this.state === STATE.PLAYING) this.updatePlaying(dt);
        else if (this.state === STATE.DYING) this.updateDying(dt);
        else if (this.state === STATE.MENU || this.state === STATE.GAMEOVER) this.updateIdle(dt);
        if (this.state !== STATE.PAUSED) { this.fx.update(dt); this.updateCamera(dt); }
        this.obs.faceCamera(this.camera);
        this.audio.update();
        if (this.usePost) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
    }

    updatePlaying(dt) {
        const P = this.player, O = this.obs;
        this.speed = Math.min(SPEED_MAX, this.speed + ACCEL * dt);
        const prevZ = P.z, step = this.speed * dt;
        P.z -= step; this.dist += step; this.streak += step;
        // input (buffered queue)
        for (const { a } of this.input.drain()) {
            if (a === 'board') { this.useBoard(); continue; }
            const snd = P.action(a);
            if (snd === 'swipe') this.audio.swipe(); else if (snd === 'jump') this.audio.jump(); else if (snd === 'superJump') this.audio.superJump(); else if (snd === 'roll') this.audio.roll(); else if (snd === 'bump') this.addTrauma(0.12);
        }
        // physics
        const ev = P.update(dt, this.speed, (x, z, y) => O.surfaceAt(x, z, y));
        if (ev.landed > 9) { this.fx.landDust(new THREE.Vector3(P.x, P.y + 0.05, P.z), Math.min(2, ev.landed / 14)); this.audio.land(ev.landed / 20); this.addTrauma(Math.min(0.25, ev.landed / 80)); }
        if (ev.jumped) ev.jumped === 'superJump' ? this.audio.superJump() : this.audio.jump();
        // collisions (skipped while flying)
        if (P.power.jet <= 0 && P.invuln <= 0) {
            const hit = O.collide(P, prevZ, P.height);
            if (hit?.type === 'side') { P.lane = P.prevLane; this.stumble(); }
            else if (hit) this.crash();
            if (this.state !== STATE.PLAYING) return;
        }
        O.update(dt, P, this.t, this.camera.position.z);
        // coins & combo: each coin within 0.8 s of the last raises the combo (pitch + bonus points)
        this.comboT -= dt; if (this.comboT <= 0 && this.combo) { this.combo = 0; this.ui.combo(0); }
        O.collectCoins(P, P.power.magnet > 0, dt, (x, y, z) => {
            this.combo++; this.comboT = 0.8; this.runCoins++;
            this.score += 5 * this.combo * this.mult;
            this.audio.coin(this.combo); this.fx.coin({ x, y, z });
            if (this.combo >= 5) this.ui.combo(this.combo);
        });
        const kind = O.collectPickup(P);
        if (kind) {
            this.audio.power(); const c = POWER_COLORS[kind];
            this.fx.power(new THREE.Vector3(P.x, P.y + 1, P.z), [c, [1, 1, 1]]);
            if (kind === 'board') { this.S.boards++; Save.save(); this.ui.toast('+1 ховерборд'); }
            else { P.power[kind] = DUR[kind]; this.ui.toast({ jet: 'Джетпак!', shoes: 'Супер-кроссовки!', magnet: 'Магнит!' }[kind]); }
            if (kind === 'jet') { O.skyCoins(P.z, 80); this.audio.jet(true); P.roll = 0; }
        }
        if (this.prevJet > 0 && P.power.jet <= 0) { P.invuln = 1.4; this.audio.jet(false); }
        this.prevJet = P.power.jet;
        // score: distance x multiplier
        this.updateMult();
        this.score += step * 0.6 * this.mult;
        // particles: running dust, jet fire
        this.dustT -= dt;
        if (P.grounded && P.roll <= 0 && this.dustT <= 0) { this.dustT = 0.05; this.fx.runDust({ x: P.x + (Math.random() - 0.5) * 0.3, y: P.y + 0.05, z: P.z + 0.3 }); }
        if (P.power.jet > 0) this.fx.jet({ x: P.x, y: P.y + 0.75, z: P.z + 0.45 });
        // world
        this.chaser.update(dt, P, P.chaser > 0 ? P.chaser / 8 : 0, this.speed);
        this.world.update(P.z, this.camera, this.t);
        O.fill(P.z, this.speed, this.dist);
        this.ui.hud(this);
    }
    updateDying(dt) {
        const P = this.player; this.deathT += dt;
        if (P.y > 0) { P.vy -= 46 * dt; P.y = Math.max(0, P.y + P.vy * dt); }
        P.body.rotation.x = Math.max(-1.45, P.body.rotation.x - dt * 5); P.body.position.y = 0;
        P.root.position.set(P.x, P.y, P.z);
        this.chaser.update(dt, P, 1, 6);
        if (this.deathT > 1.4) this.gameOver();
    }
    /** Menu / game-over backdrop: the hero jogs on an empty line. */
    updateIdle(dt) {
        if (this.state === STATE.GAMEOVER) return;
        const P = this.player; const v = 7;
        P.z -= v * dt;
        P.update(dt, v, () => 0);
        this.chaser.update(dt, P, 0, v);
        this.world.update(P.z, this.camera, this.t);
    }

    /**
     * Camera: smooth follow (exponential), dynamic FOV (wider with speed and while flying),
     * and trauma-based shake (offset = trauma^2 * noise) that decays every frame.
     */
    updateCamera(dt) {
        const P = this.player, cam = this.camera;
        const fly = P.power.jet > 0;
        let tp, tl;
        if (this.state === STATE.MENU) {
            tp = new THREE.Vector3(P.x + 2.6 + Math.sin(this.t * 0.25) * 0.6, 2.0, P.z - 5.4);
            tl = new THREE.Vector3(P.x, 1.25, P.z + 0.4);
        } else {
            const back = this.portrait ? 9.6 : 8.4, up = this.portrait ? 4.9 : 4.3;
            tp = new THREE.Vector3(P.x * 0.82, (fly ? P.y + 3.2 : up + P.y * 0.6), P.z + back);
            tl = new THREE.Vector3(P.x * 0.55, (fly ? P.y : P.y * 0.6) + 1.25, P.z - 9);
        }
        const k = 1 - Math.exp(-dt * (this.state === STATE.MENU ? 3 : 9));
        this.camPos.lerp(tp, k); this.camLook.lerp(tl, k);
        // dynamic FOV
        const base = this.portrait ? 70 : 60;
        const target = this.state === STATE.PLAYING ? base + Math.max(0, this.speed - SPEED0) * 0.55 + (fly ? 12 : 0) : base;
        this.fov += (target - this.fov) * (1 - Math.exp(-dt * 3));
        if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
        // shake
        this.trauma = Math.max(0, this.trauma - dt * 1.6);
        const s = this.trauma * this.trauma, t = this.t * 40;
        cam.position.set(this.camPos.x + Math.sin(t * 1.1) * s * 0.5, this.camPos.y + Math.sin(t * 1.7 + 2) * s * 0.4, this.camPos.z);
        cam.lookAt(this.camLook);
        cam.rotation.z += Math.sin(t * 0.9 + 4) * s * 0.06;
    }

    // ------------------------------------------------------------------ shop / settings hooks used by the UI
    setSkin(i) { this.S.skin = i; Save.save(); this.player.build(i, this.S.deck); }
    setDeck(i) { this.S.deck = i; Save.save(); this.player.build(this.S.skin, i); }
    buy(kind, i) {
        const item = kind === 'skin' ? SKINS[i] : DECKS[i], owned = kind === 'skin' ? this.S.skins : this.S.decks;
        if (owned.includes(i) || this.S.coins < item.price) return false;
        this.S.coins -= item.price; owned.push(i); this.audio.power();
        kind === 'skin' ? this.setSkin(i) : this.setDeck(i); return true;
    }
    buyBoard() { if (this.S.coins < 300) return false; this.S.coins -= 300; this.S.boards++; Save.save(); this.audio.coin(4); return true; }
    setSound(on) { this.S.sound = on; Save.save(); this.audio.setSfx(on); }
    setMusic(on) { this.S.music = on; Save.save(); this.audio.setMusic(on); }
    setQuality(q) { this.S.quality = q; Save.save(); this.applyQuality(); }
}

new Game().init().catch(e => { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = 'Ошибка запуска: ' + e.message; });
