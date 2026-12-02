import { Game, Slot } from './game';
import { ITEMS, RECIPES, Recipe } from './data';
import { icon } from './art';
import './styles.css';
/** DEEPLANDS — UI, input, saving. */
const cv = document.getElementById('c') as HTMLCanvasElement, ui = document.getElementById('ui')!;
const game = new Game(cv); const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
let running = false, invOpen = false, mapOpen = false, cursor: Slot | null = null;
const settings = { vol: 0.7, zoom: isTouch ? 2 : 2, ...JSON.parse(localStorage.getItem('dl.set') || '{}') };
const fit = () => { cv.width = innerWidth * Math.min(devicePixelRatio, 1.5); cv.height = innerHeight * Math.min(devicePixelRatio, 1.5); cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px'; game.zoom = settings.zoom * Math.min(devicePixelRatio, 1.5) * (isTouch && innerWidth < 900 ? 0.75 : 1); };
addEventListener('resize', fit); fit();
// ---------------------------------------------------------------- save (IndexedDB)
const db = () => new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('deeplands', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function save() { try { const d = await db(); const tx = d.transaction('s', 'readwrite'); tx.objectStore('s').put(game.snapshot(), 'world'); flash('Мир сохранён'); } catch { flash('Не удалось сохранить'); } }
async function loadSave(): Promise<any> { try { const d = await db(); return await new Promise(res => { const q = d.transaction('s').objectStore('s').get('world'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); } catch { return null; } }
game.onSave = save;
// ---------------------------------------------------------------- menu
async function menu() {
    running = false; const has = await loadSave();
    ui.innerHTML = `<div class="menu"><h1 class="logo">DEEP<span>LANDS</span></h1><p class="tag">Копай. Строй. Сражайся. Спустись в самые глубины.</p>
    ${has ? '<button data-a="cont">ПРОДОЛЖИТЬ</button>' : ''}<button data-a="small">НОВЫЙ МИР — МАЛЫЙ</button><button data-a="mid">НОВЫЙ МИР — СРЕДНИЙ</button><button data-a="help">КАК ИГРАТЬ</button>
    <label>Громкость <input type="range" min="0" max="1" step="0.05" value="${settings.vol}" data-k="vol"></label><label>Масштаб <input type="range" min="1.5" max="3" step="0.25" value="${settings.zoom}" data-k="zoom"></label>
    <div class="ver">Оригинальная 2D-песочница: процедурный мир, графика и звук созданы кодом.</div></div>`;
    ui.querySelectorAll<HTMLInputElement>('input[data-k]').forEach(i => i.addEventListener('input', () => { (settings as any)[i.dataset.k!] = +i.value; localStorage.setItem('dl.set', JSON.stringify(settings)); game.sfx.setVol(settings.vol); fit(); }));
    ui.querySelectorAll<HTMLElement>('button[data-a]').forEach(b => b.addEventListener('click', async () => { game.sfx.init(); game.sfx.setVol(settings.vol); const a = b.dataset.a;
        if (a === 'help') return help();
        if (a === 'cont') { game.load(has); return start(); }
        ui.innerHTML = '<div class="menu"><h2>Создаём мир…</h2><p class="tag">Горы, пещеры, руда, подземный огонь…</p></div>';
        setTimeout(() => { const [w, h] = a === 'mid' ? [2000, 640] : [1300, 500]; game.newWorld(w, h, (Math.random() * 1e9) | 0); start(); save(); }, 50); }));
}
function help() { ui.innerHTML = `<div class="menu"><h2>КАК ИГРАТЬ</h2><div class="txt"><b>A/D</b> — ходьба, <b>Пробел/W</b> — прыжок (в воде — плыть), <b>S</b> — спрыгнуть с платформы<br><b>ЛКМ</b> — использовать предмет: копать киркой, рубить топором, ставить блоки, бить мечом, стрелять<br><b>ПКМ</b> с киркой — снять фоновую стену · <b>колесо / 1–0</b> — выбор слота<br><b>E</b> — инвентарь и крафт · <b>M</b> — карта · <b>Esc</b> — меню и сохранение<br><br>Начни с дерева: сделай <b>верстак</b>, потом инструменты. Слизь со слизней + дерево = <b>факелы</b>. Камень → <b>печь</b>, руда → слитки, 5 железных слитков → <b>наковальня</b>. Найди <b>сердце-камни</b> в пещерах, чтобы увеличить здоровье. Скрафти <b>Идол Колосса</b> и используй ночью, чтобы вызвать босса.</div><button data-a="b">НАЗАД</button></div>`; ui.querySelector('[data-a=b]')!.addEventListener('click', menu); }
// ---------------------------------------------------------------- HUD
function start() {
    running = true; invOpen = false; mapOpen = false;
    ui.innerHTML = `<div id="hud"><div class="hotbar"></div><div class="life"><div class="hearts"></div><div class="hpt"></div></div><div class="mini"><canvas width="180" height="120"></canvas><div class="clock"></div></div><div class="msgs"></div><div class="boss"><b>Колосс Глубин</b><i></i></div>
      <div class="inv"><div class="grid"></div><div class="craft"><h3>Крафт</h3><div class="st"></div><div class="rl"></div></div></div><div class="cur"></div><canvas class="bigmap"></canvas>
      ${isTouch ? '<div class="joy"><div class="jk"></div></div><div class="tb"><button data-t="jump">ПРЫЖОК</button><button data-t="inv">СУМКА</button><button data-t="map">КАРТА</button><button data-t="down">ВНИЗ</button><button data-t="menu">МЕНЮ</button></div>' : ''}</div>`;
    game.onChange = drawInv; drawInv(); if (isTouch) touch();
}
const $ = (s: string) => ui.querySelector<HTMLElement>(s)!;
function slotHtml(s: Slot | null, i: number, sel = false) { return `<div class="slot ${sel ? 'sel' : ''}" data-i="${i}">${s ? `<img src="${icon(s.id)}">${s.n > 1 ? `<span>${s.n}</span>` : ''}` : ''}${i < 10 ? `<em>${(i + 1) % 10}</em>` : ''}</div>`; }
function drawInv() {
    if (!running) return; const P = game.P;
    $('.hotbar').innerHTML = P.inv.slice(0, 10).map((s, i) => slotHtml(s, i, i === P.sel)).join('') + `<div class="iname">${P.inv[P.sel] ? ITEMS[P.inv[P.sel]!.id].name : ''}</div>`;
    const inv = $('.inv'); inv.style.display = invOpen ? 'flex' : 'none';
    if (invOpen) { $('.grid').innerHTML = P.inv.map((s, i) => slotHtml(s, i, i === P.sel)).join('');
        const st = game.stations(); $('.st').textContent = 'Рядом: ' + [...st].map(s => ({ hand: 'руки', bench: 'верстак', furnace: 'печь', anvil: 'наковальня' }[s])).join(', ');
        const list = RECIPES.map((r, i) => ({ r, i, ok: game.canCraft(r, st), near: st.has(r.at) })).sort((a, b) => Number(b.ok) - Number(a.ok) || Number(b.near) - Number(a.near));
        $('.rl').innerHTML = list.map(({ r, i, ok, near }) => `<div class="rc ${ok ? 'ok' : near ? '' : 'far'}" data-r="${i}"><img src="${icon(r.out)}"><div><b>${ITEMS[r.out].name}${r.n > 1 ? ' ×' + r.n : ''}</b><small>${r.need.map(([id, n]) => `${ITEMS[id].name} ${game.count(id)}/${n}`).join(' · ')}${near ? '' : ' · нужно: ' + ({ hand: '', bench: 'верстак', furnace: 'печь', anvil: 'наковальня' }[r.at])}</small></div></div>`).join('');
        ui.querySelectorAll<HTMLElement>('.rc').forEach(e => e.onclick = () => { if (game.craft(RECIPES[+e.dataset.r!])) drawInv(); });
        ui.querySelectorAll<HTMLElement>('.grid .slot').forEach(e => { e.onclick = () => { const i = +e.dataset.i!, s = P.inv[i];
            if (cursor && s && s.id === cursor.id) { const k = Math.min(cursor.n, ITEMS[s.id].stack - s.n); s.n += k; cursor.n -= k; if (!cursor.n) cursor = null; } else { P.inv[i] = cursor; cursor = s; } drawInv(); };
            e.oncontextmenu = ev => { ev.preventDefault(); const i = +e.dataset.i!, s = P.inv[i]; if (s && !cursor && s.n > 1) { const h = Math.floor(s.n / 2); s.n -= h; cursor = { id: s.id, n: h }; drawInv(); } }; }); }
    ui.querySelectorAll<HTMLElement>('.hotbar .slot').forEach(e => e.onclick = () => { P.sel = +e.dataset.i!; drawInv(); });
    const c = $('.cur'); c.innerHTML = cursor ? `<img src="${icon(cursor.id)}"><span>${cursor.n > 1 ? cursor.n : ''}</span>` : '';
}
function hud() {
    const P = game.P, n = Math.ceil(P.maxHp / 20), full = P.hp / 20;
    $('.hearts').innerHTML = Array.from({ length: n }, (_, i) => `<i class="h" style="--f:${Math.max(0, Math.min(1, full - i))}"></i>`).join(''); $('.hpt').textContent = `${Math.ceil(P.hp)} / ${P.maxHp}`;
    const t = game.time * 24 + 6, hh = Math.floor(t % 24), mm = Math.floor((t % 1) * 60); $('.clock').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · глубина ${Math.max(0, Math.round(P.y - game.w.surface[Math.floor(P.x)] || 0))}`;
    const mc = $('.mini canvas') as HTMLCanvasElement, mg = mc.getContext('2d')!; mg.imageSmoothingEnabled = false; mg.fillStyle = '#000'; mg.fillRect(0, 0, 180, 120); mg.drawImage(game.map, P.x - 45, P.y - 30, 90, 60, 0, 0, 180, 120); mg.fillStyle = '#fff'; mg.fillRect(88, 58, 4, 5);
    const b = game.boss; $('.boss').style.display = b ? 'block' : 'none'; if (b) ($('.boss i') as HTMLElement).style.width = (b.hp / b.max * 100) + '%';
    const bm = $('.bigmap') as HTMLCanvasElement; bm.style.display = mapOpen ? 'block' : 'none';
    if (mapOpen) { bm.width = innerWidth * 0.9; bm.height = innerHeight * 0.85; const g = bm.getContext('2d')!, k = Math.min(bm.width / game.w.w, bm.height / game.w.h); g.imageSmoothingEnabled = false; g.fillStyle = '#000'; g.fillRect(0, 0, bm.width, bm.height); g.drawImage(game.map, 0, 0, game.w.w * k, game.w.h * k); g.fillStyle = '#ff0'; g.fillRect(P.x * k - 3, P.y * k - 3, 7, 7); g.fillStyle = '#fff'; g.font = '14px monospace'; g.fillText('M — закрыть карту', 10, bm.height - 10); }
    const c = $('.cur'); c.style.left = (game.input.mouseX / (cv.width / innerWidth) + 8) + 'px'; c.style.top = (game.input.mouseY / (cv.height / innerHeight) + 8) + 'px';
}
let msgT = 0; function flash(s: string, kind = '') { const m = ui.querySelector('.msgs'); if (!m) return; const d = document.createElement('div'); d.className = 'msg ' + kind; d.textContent = s; m.appendChild(d); setTimeout(() => d.remove(), 3500); void msgT; }
game.onMsg = flash;
// ---------------------------------------------------------------- input
const I = game.input, scale = () => cv.width / innerWidth;
addEventListener('keydown', e => { if (!running) return; const k = e.code;
    if (k === 'KeyA' || k === 'ArrowLeft') I.left = true; if (k === 'KeyD' || k === 'ArrowRight') I.right = true; if (k === 'Space' || k === 'KeyW' || k === 'ArrowUp') I.jump = true; if (k === 'KeyS' || k === 'ArrowDown') I.down = true;
    if (k === 'KeyE' || k === 'KeyI') { invOpen = !invOpen; drawInv(); } if (k === 'KeyM') mapOpen = !mapOpen; if (k === 'Escape') { if (invOpen) { invOpen = false; drawInv(); } else pauseMenu(); }
    if (/^Digit\d$/.test(k)) { game.P.sel = (+k.slice(5) + 9) % 10; drawInv(); } if (k === 'Space') e.preventDefault(); });
addEventListener('keyup', e => { const k = e.code; if (k === 'KeyA' || k === 'ArrowLeft') I.left = false; if (k === 'KeyD' || k === 'ArrowRight') I.right = false; if (k === 'Space' || k === 'KeyW' || k === 'ArrowUp') I.jump = false; if (k === 'KeyS' || k === 'ArrowDown') I.down = false; });
cv.addEventListener('mousemove', e => { I.mouseX = e.clientX * scale(); I.mouseY = e.clientY * scale(); }); addEventListener('mousemove', e => { if (running) { I.mouseX = e.clientX * scale(); I.mouseY = e.clientY * scale(); } });
cv.addEventListener('mousedown', e => { if (e.button === 0) I.lmb = true; if (e.button === 2) I.rmb = true; if (cursor && !invOpen) { game.spawnDrop(cursor.id, cursor.n, game.P.x + 2 * game.P.face, game.P.y); cursor = null; drawInv(); } });
addEventListener('mouseup', e => { if (e.button === 0) I.lmb = false; if (e.button === 2) I.rmb = false; }); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { if (!running) return; game.P.sel = (game.P.sel + (e.deltaY > 0 ? 1 : 9)) % 10; drawInv(); }, { passive: true });
function touch() {
    const joy = $('.joy'), jk = $('.jk'); let jid: number | null = null, cx = 0, cy = 0;
    joy.addEventListener('touchstart', e => { const t = e.changedTouches[0]; jid = t.identifier; const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; e.preventDefault(); }, { passive: false });
    joy.addEventListener('touchmove', e => { for (const t of Array.from(e.changedTouches)) if (t.identifier === jid) { let dx = t.clientX - cx, dy = t.clientY - cy; const l = Math.hypot(dx, dy); if (l > 45) { dx *= 45 / l; dy *= 45 / l; } jk.style.transform = `translate(${dx}px,${dy}px)`; I.left = dx < -12; I.right = dx > 12; I.jump = dy < -30; } e.preventDefault(); }, { passive: false });
    const end = () => { jid = null; jk.style.transform = ''; I.left = I.right = I.jump = false; }; joy.addEventListener('touchend', end); joy.addEventListener('touchcancel', end);
    let aid: number | null = null;
    cv.addEventListener('touchstart', e => { const t = e.changedTouches[0]; aid = t.identifier; I.mouseX = t.clientX * scale(); I.mouseY = t.clientY * scale(); I.lmb = true; e.preventDefault(); }, { passive: false });
    cv.addEventListener('touchmove', e => { for (const t of Array.from(e.changedTouches)) if (t.identifier === aid) { I.mouseX = t.clientX * scale(); I.mouseY = t.clientY * scale(); } e.preventDefault(); }, { passive: false });
    cv.addEventListener('touchend', e => { for (const t of Array.from(e.changedTouches)) if (t.identifier === aid) { aid = null; I.lmb = false; } });
    ui.querySelectorAll<HTMLElement>('.tb button').forEach(b => { const a = b.dataset.t!; b.addEventListener('touchstart', e => { e.preventDefault(); if (a === 'jump') I.jump = true; if (a === 'down') I.down = true; if (a === 'inv') { invOpen = !invOpen; drawInv(); } if (a === 'map') mapOpen = !mapOpen; if (a === 'menu') pauseMenu(); }, { passive: false });
        b.addEventListener('touchend', () => { if (a === 'jump') I.jump = false; if (a === 'down') I.down = false; }); });
}
function pauseMenu() { game.paused = true; const d = document.createElement('div'); d.className = 'menu pm'; d.innerHTML = '<h2>ПАУЗА</h2><button data-a="r">ПРОДОЛЖИТЬ</button><button data-a="s">СОХРАНИТЬ</button><button data-a="q">СОХРАНИТЬ И ВЫЙТИ</button>'; ui.appendChild(d);
    d.querySelector('[data-a=r]')!.addEventListener('click', () => { game.paused = false; d.remove(); }); d.querySelector('[data-a=s]')!.addEventListener('click', () => save());
    d.querySelector('[data-a=q]')!.addEventListener('click', async () => { await save(); game.paused = false; menu(); }); }
// ---------------------------------------------------------------- loop
let last = performance.now();
function loop(now: number) { const dt = Math.min(0.05, (now - last) / 1000); last = now; requestAnimationFrame(loop);
    if (running) { game.update(dt); game.render(dt); hud(); } else { const g = cv.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, cv.height); gr.addColorStop(0, '#2a5aa8'); gr.addColorStop(1, '#a8d8ff'); g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height); } }
requestAnimationFrame(loop); menu();
(window as any).__dl = { game, start, newWorld: (w: number, h: number) => { game.newWorld(w, h, 12345); start(); } };
