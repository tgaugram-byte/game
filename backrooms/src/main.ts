import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { World, LEVELS, CELL } from './world';
import { Entity } from './entity';
import { VHS } from './post';
import { Sound } from './audio';
import { Input } from './input';
import './styles.css';

/** THE BACKROOMS — first-person survival horror in the endless liminal levels. */
const app = document.getElementById('app')!, ui = document.getElementById('ui')!;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; app.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 80);
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.55, 0.6, 0.85); composer.addPass(bloom);
const vhs = VHS(); composer.addPass(vhs); composer.addPass(new OutputPass());
const amb = new THREE.HemisphereLight('#fff6d8', '#5a4a20', 1); scene.add(amb);
const pool: THREE.PointLight[] = []; for (let i = 0; i < 6; i++) { const l = new THREE.PointLight('#fff4d2', 6, 9, 1.6); scene.add(l); pool.push(l); }
const flashlight = new THREE.SpotLight('#fff8e8', 0, 24, 0.5, 0.45, 1.4); camera.add(flashlight); flashlight.position.set(0.2, -0.2, 0); flashlight.target.position.set(0, 0, -1); camera.add(flashlight.target); scene.add(camera);
const snd = new Sound(), input = new Input(renderer.domElement);
interface Save { level: number; best: number; sens: number; vol: number; quality: 'high' | 'low'; runs: number }
const save: Save = { level: 0, best: 0, sens: 1, vol: 0.8, quality: innerWidth < 900 ? 'low' : 'high', runs: 0, ...JSON.parse(localStorage.getItem('br.save') || '{}') };
const persist = () => localStorage.setItem('br.save', JSON.stringify(save));
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
// ------------------------------------------------------------------ state
let world: World | null = null, ent: Entity | null = null, L = LEVELS[0], playing = false, paused = false, dead = false;
const P = { x: CELL / 2, z: CELL / 2, yaw: 0, pitch: 0, h: 1.65, sanity: 100, stamina: 100, battery: 100, flash: false, water: 0, batteries: 0, bob: 0, stepD: 0, t: 0, hurt: 0 };
let levelT = 0, distT = 6, hint = '', recT = 0;
function applyQuality() { renderer.setPixelRatio(save.quality === 'high' ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 0.8)); bloom.enabled = save.quality === 'high'; composer.setSize(innerWidth, innerHeight); }
function startLevel(id: number, fresh = true) {
    world?.dispose(); ent?.dispose(scene); ent = null; L = LEVELS[id % LEVELS.length]; save.level = id; persist();
    world = new World(scene, L, 1000 + id * 77 + save.runs * 13); scene.fog = new THREE.Fog(L.fog, L.fogNear, L.fogFar); scene.background = new THREE.Color(L.fog);
    amb.intensity = L.ambient; amb.color.set(L.light); pool.forEach(l => l.color.set(L.light));
    P.x = CELL / 2; P.z = CELL / 2; P.yaw = 0; P.pitch = 0; levelT = 0; if (fresh) { P.sanity = 100; P.stamina = 100; } P.flash = L.id === 2; recT = 0;
    world.update(P.x, P.z); snd.level(L.id === 0 ? 0.06 : 0.02, L.id === 0 ? 0.025 : 0.008);
    banner(L.name, L.sub);
}
// ------------------------------------------------------------------ UI
const $ = (s: string) => ui.querySelector<HTMLElement>(s)!;
function hud() {
    ui.innerHTML = `<div id="hud"><div class="rec"><i></i>REC <span class="tc">00:00:00</span></div><div class="lv"></div><div class="bars"><div><b>РАССУДОК</b><span class="br sn"><i></i></span></div><div><b>ВЫНОСЛ.</b><span class="br st"><i></i></span></div><div><b>ФОНАРЬ</b><span class="br bt"><i></i></span></div></div><div class="inv"></div><div class="hint"></div><div class="obj">Найди выход (EXIT). Не останавливайся.</div><div class="cross"></div><div class="bn"></div><div class="touch"></div></div>`;
    if (isTouch) input.buildTouch($('.touch'));
}
function banner(a: string, b: string) { const e = ui.querySelector<HTMLElement>('.bn'); if (!e) return; e.innerHTML = `<h1>${a}</h1><p>${b}</p>`; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
function menu() {
    playing = false; document.exitPointerLock?.();
    ui.innerHTML = `<div class="menu"><div class="glitch" data-t="THE BACKROOMS">THE BACKROOMS</div><p class="tag">Если ты не будешь осторожен и выпадешь из реальности не в том месте, ты окажешься здесь.</p>
      <button data-a="new">НОВАЯ ИГРА</button>${save.level > 0 ? `<button data-a="cont">ПРОДОЛЖИТЬ — LEVEL ${save.level}</button>` : ''}<button data-a="set">НАСТРОЙКИ</button><button data-a="help">УПРАВЛЕНИЕ</button>
      <div class="best">Глубже всего: LEVEL ${save.best} · прохождений: ${save.runs}</div></div>`;
    ui.querySelectorAll<HTMLElement>('[data-a]').forEach(b => b.addEventListener('click', () => {
        snd.init(); snd.click(); const a = b.dataset.a;
        if (a === 'new') play(0); else if (a === 'cont') play(save.level); else if (a === 'set') settings(); else help();
    }));
}
function help() { ui.innerHTML = `<div class="menu"><h2>УПРАВЛЕНИЕ</h2><p class="txt">ПК: <b>WASD</b> — ходьба · <b>мышь</b> — обзор · <b>Shift</b> — бег · <b>C</b> — присесть (тише) · <b>F</b> — фонарь · <b>E</b> — подобрать · <b>Esc</b> — пауза<br>Телефон: левая половина экрана — джойстик, правая — обзор, кнопки справа.<br><br><b>Миндальная вода</b> восстанавливает рассудок. <b>Батарейки</b> заряжают фонарь. Бег шумит — сущности слышат. Найди дверь с табличкой <b>EXIT</b>, чтобы спуститься на следующий уровень.</p><button data-a="b">НАЗАД</button></div>`; $('[data-a=b]').addEventListener('click', menu); }
function settings() {
    ui.innerHTML = `<div class="menu"><h2>НАСТРОЙКИ</h2><label>Чувствительность <input type="range" min="0.3" max="2.5" step="0.1" value="${save.sens}" data-k="sens"></label><label>Громкость <input type="range" min="0" max="1" step="0.05" value="${save.vol}" data-k="vol"></label>
      <label>Графика <select data-k="quality"><option value="high" ${save.quality === 'high' ? 'selected' : ''}>Высокая</option><option value="low" ${save.quality === 'low' ? 'selected' : ''}>Низкая (телефоны)</option></select></label><button data-a="b">ГОТОВО</button></div>`;
    ui.querySelectorAll<HTMLInputElement>('[data-k]').forEach(el => el.addEventListener('input', () => { const k = el.dataset.k as keyof Save; (save as any)[k] = k === 'quality' ? el.value : +el.value; input.sens = save.sens; snd.setVol(save.vol); applyQuality(); persist(); }));
    $('[data-a=b]').addEventListener('click', menu);
}
function play(id: number) { hud(); startLevel(id); playing = true; paused = false; dead = false; input.lock(); }
function pauseMenu() {
    if (!playing || dead) return; paused = !paused; ui.querySelector('.pm')?.remove();
    if (paused) { document.exitPointerLock?.(); const d = document.createElement('div'); d.className = 'menu pm'; d.innerHTML = `<h2>ПАУЗА</h2><button data-a="r">ПРОДОЛЖИТЬ</button><button data-a="m">В МЕНЮ</button>`; ui.appendChild(d); d.querySelector('[data-a=r]')!.addEventListener('click', () => { pauseMenu(); input.lock(); }); d.querySelector('[data-a=m]')!.addEventListener('click', () => { paused = false; world?.dispose(); ent?.dispose(scene); ent = null; menu(); }); }
}
function die(msg: string) {
    dead = true; document.exitPointerLock?.(); snd.scream();
    const d = document.createElement('div'); d.className = 'death'; d.innerHTML = `<div class="face"></div><h1>${msg}</h1><p>LEVEL ${L.id} · ${Math.floor(levelT)} сек</p><button data-a="r">ПОПРОБОВАТЬ СНОВА</button><button data-a="m">В МЕНЮ</button>`; ui.appendChild(d);
    d.querySelector('[data-a=r]')!.addEventListener('click', () => { d.remove(); dead = false; startLevel(L.id); input.lock(); }); d.querySelector('[data-a=m]')!.addEventListener('click', () => { d.remove(); menu(); });
}
function nextLevel() {
    const n = L.id + 1; save.best = Math.max(save.best, n);
    if (n >= LEVELS.length) { save.runs++; save.level = 0; persist(); dead = true; document.exitPointerLock?.(); const d = document.createElement('div'); d.className = 'death win'; d.innerHTML = `<h1>ТЫ ВЫБРАЛСЯ?</h1><p>Дверь открылась в знакомую жёлтую комнату. Гудение ламп стало громче. Кажется, это снова LEVEL 0…</p><button data-a="r">ЕЩЁ РАЗ (сложнее)</button><button data-a="m">В МЕНЮ</button>`; ui.appendChild(d);
        d.querySelector('[data-a=r]')!.addEventListener('click', () => { d.remove(); dead = false; startLevel(0); input.lock(); }); d.querySelector('[data-a=m]')!.addEventListener('click', () => { d.remove(); menu(); }); return; }
    flashT = 1; startLevel(n, false);
}
let flashT = 0;
input.onAction = a => {
    if (a === 'pause') return pauseMenu(); if (!playing || paused || dead) return;
    if (a === 'flash') { if (P.battery > 0) { P.flash = !P.flash; snd.click(); } }
    if (a === 'use') { const it = nearItem(); if (it && world) { world.take(it); if (it.kind === 'water') P.water++; else P.batteries++; snd.pickup(); }
        else if (P.water > 0 && P.sanity < 90) { P.water--; P.sanity = Math.min(100, P.sanity + 35); snd.pickup(); } else if (P.batteries > 0 && P.battery < 70) { P.batteries--; P.battery = Math.min(100, P.battery + 60); snd.pickup(); } }
};
renderer.domElement.addEventListener('click', () => { if (playing && !paused && !dead) input.lock(); });
function nearItem() { if (!world) return null; let b = null as any, bd = 1.6; for (const it of world.items()) { const d = Math.hypot(it.x - P.x, it.z - P.z); if (d < bd) { bd = d; b = it; } } return b; }
// ------------------------------------------------------------------ loop
let last = performance.now();
function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; requestAnimationFrame(frame);
    if (playing && !paused && !dead && world) step(dt); else if (!playing) { P.yaw += dt * 0.05; camera.position.set(P.x, 1.65, P.z); camera.rotation.set(0, P.yaw, 0, 'YXZ'); if (!world) startDemo(); world?.update(P.x, P.z); }
    vhs.uniforms.time.value = now / 1000; vhs.uniforms.insanity.value = playing ? Math.max(0, 1 - P.sanity / 60) : 0.15; vhs.uniforms.hurt.value = P.hurt; vhs.uniforms.res.value.set(innerWidth, innerHeight);
    lights(dt); composer.render();
}
function startDemo() { world = new World(scene, LEVELS[0], 4242); L = LEVELS[0]; scene.fog = new THREE.Fog(L.fog, L.fogNear, L.fogFar); scene.background = new THREE.Color(L.fog); amb.intensity = L.ambient; }
function lights(dt: number) {
    if (!world) return; const near = world.nearestLights(P.x, P.z, pool.length);
    pool.forEach((l, i) => { const n = near[i]; if (!n) { l.intensity = 0; return; } l.position.set(n.p.x, n.p.y - 0.25, n.p.z); const fl = n.f > 0 ? (Math.random() < 0.15 ? 0.1 : 1) : 1; l.intensity = (L.id === 0 ? 5 : L.id === 1 ? 9 : 6) * fl; l.distance = L.id === 0 ? 8 : 11; });
    flashlight.intensity = P.flash && playing ? 30 * (P.battery < 15 && Math.random() < 0.2 ? 0.3 : 1) : 0;
    void dt;
}
function step(dt: number) {
    const w = world!; P.t += dt; levelT += dt; recT += dt;
    P.yaw -= input.look.x; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - input.look.y)); input.look.x = input.look.y = 0;
    const [ax, ay] = input.axes(), crouch = input.crouching(), moving = Math.hypot(ax, ay) > 0.1, run = input.running() && moving && P.stamina > 1 && !crouch;
    const sp = (run ? 5.4 : crouch ? 1.4 : 2.7) * Math.hypot(ax, ay);
    if (run) P.stamina = Math.max(0, P.stamina - 18 * dt); else P.stamina = Math.min(100, P.stamina + 11 * dt);
    if (moving) { const s = Math.sin(P.yaw), c = Math.cos(P.yaw), l = Math.hypot(ax, ay), fx = ax / l, fy = ay / l;
        let nx = P.x + (fx * c + fy * s) * sp * dt, nz = P.z + (-fx * s + fy * c) * sp * dt; [nx, nz] = w.collide(nx, nz, 0.32); P.x = nx; P.z = nz;
        P.bob += dt * (run ? 13 : 8); P.stepD += sp * dt; if (P.stepD > (run ? 1.1 : 0.85)) { P.stepD = 0; snd.step(L.id, run); } }
    P.h += ((crouch ? 1.0 : 1.65) - P.h) * Math.min(1, dt * 8);
    camera.position.set(P.x, P.h + (moving ? Math.sin(P.bob) * (run ? 0.06 : 0.035) : 0), P.z); camera.rotation.set(P.pitch, P.yaw, moving ? Math.sin(P.bob * 0.5) * 0.008 : 0, 'YXZ');
    w.update(P.x, P.z);
    // sanity & flashlight
    const dark = L.id >= 1 && !P.flash; P.sanity -= (L.drain + (dark ? 0.35 : 0)) * dt; if (P.flash) { P.battery = Math.max(0, P.battery - 0.9 * dt); if (P.battery <= 0) P.flash = false; }
    // entity spawn & chase
    if (!ent && levelT > L.entityDelay) { ent = new Entity(L.entity, scene); let px = P.x, pz = P.z; for (let k = 0; k < 30; k++) { const a = Math.random() * 6.28; px = P.x + Math.cos(a) * 30; pz = P.z + Math.sin(a) * 30; const [cx, cz] = w.collide(px, pz, 0.4); if (Math.hypot(cx - px, cz - pz) < 0.01) break; } ent.place(Math.floor(px / CELL) * CELL + CELL / 2, Math.floor(pz / CELL) * CELL + CELL / 2); snd.growl(0, 0.12); }
    if (ent) {
        const d = ent.update(dt, w, P.x, P.z, run ? 1 : crouch ? -0.6 : 0);
        const ang = Math.atan2(ent.x - P.x, ent.z - P.z) - P.yaw, pan = Math.max(-1, Math.min(1, -Math.sin(ang)));
        if (ent.chase > 0 && d < 20) { P.sanity -= 1.2 * dt; snd.heart -= dt; if (snd.heart <= 0) { snd.heart = Math.max(0.35, d / 20); snd.heartbeat(); } if (Math.random() < dt * 0.3) snd.growl(pan, 0.2); }
        if (d < 0.9) return die(L.entity === 'smiler' ? 'УЛЫБАКА НАШЁЛ ТЕБЯ' : L.entity === 'hound' ? 'ГОНЧАЯ ДОГНАЛА ТЕБЯ' : 'ТЕБЯ НАШЛИ');
        if (d > 70) { ent.dispose(scene); ent = null; levelT = L.entityDelay * 0.5; }
    }
    if (P.sanity <= 0) return die('ТЫ ПОТЕРЯЛ РАССУДОК');
    // ambience
    if ((distT -= dt) <= 0) { distT = 6 + Math.random() * 12; snd.distant(Math.random() * 2 - 1); }
    // exits
    for (const e of w.exits()) { const d = Math.hypot(e.x - P.x, e.z - P.z); const ang = Math.atan2(e.x - P.x, e.z - P.z) - P.yaw; snd.exitHum(Math.max(0, 1 - d / 40), -Math.sin(ang)); if (d < 0.8) { nextLevel(); return; } }
    P.hurt = Math.max(0, P.hurt - dt);
    // HUD
    const it = nearItem(); hint = it ? `[E] подобрать: ${it.kind === 'water' ? 'миндальная вода' : 'батарейка'}` : P.sanity < 40 && P.water > 0 ? '[E] выпить миндальную воду' : P.battery < 25 && P.batteries > 0 ? '[E] поменять батарейку' : '';
    const s = Math.floor(recT); $('.tc').textContent = `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    $('.lv').textContent = `${L.name}`; $('.sn i').style.width = P.sanity + '%'; $('.st i').style.width = P.stamina + '%'; $('.bt i').style.width = P.battery + '%';
    $('.inv').innerHTML = `Миндальная вода: ${P.water} · Батарейки: ${P.batteries}`; $('.hint').textContent = hint;
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
input.sens = save.sens; snd.setVol(save.vol); applyQuality(); menu(); requestAnimationFrame(frame);
(window as any).__br = { P, play, step: (n: number) => { for (let i = 0; i < n; i++) step(1 / 30); }, render: () => composer.render(), get ent() { return ent; } };
