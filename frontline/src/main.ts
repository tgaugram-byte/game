import { Game, Settings, Team } from './game';
import { GUNS, GUN, NADES, ECON, NadeId } from './data';
import { MW, MH, CELL, grid } from './map';
import './styles.css';
/** FRONTLINE: Tactical Ops — menus, buy menu, HUD, input. */
const ui = document.getElementById('ui')!;
const S: Settings = { sens: 1, fov: 80, vol: 0.7, diff: 1, quality: 'high', cross: { color: '#3aff6a', size: 6, gap: 3, thick: 2, dot: false }, ...JSON.parse(localStorage.getItem('fl.set') || '{}') };
const save = () => localStorage.setItem('fl.set', JSON.stringify(S));
const game = new Game(document.getElementById('app')!, S); game.sfx.set(S.vol);
let playing = false, buyOpen = false, board = false; const $ = (s: string) => ui.querySelector<HTMLElement>(s);
const on = (sel: string, fn: (e: HTMLElement) => void) => ui.querySelectorAll<HTMLElement>(sel).forEach(e => e.addEventListener('click', () => { game.sfx.init(); fn(e); }));
function menu() {
    playing = false; document.exitPointerLock?.();
    ui.innerHTML = `<div class="scr"><div class="logo">FRONTLINE<small>TACTICAL OPS</small></div><p class="tag">Тактический шутер 5 на 5: заложи бомбу или обезвредь её. Экономика, гранаты, раунды, боты.</p>
      <div class="modes"><button data-m="comp"><b>СОРЕВНОВАТЕЛЬНЫЙ</b><small>5×5, закладка бомбы, до 13 побед, смена сторон после 12 раундов</small></button><button data-m="dm"><b>БОЙ НАСМЕРТЬ</b><small>Мгновенное возрождение, оружие бесплатно, 10 минут</small></button><button data-m="practice"><b>ТРЕНИРОВКА</b><small>Пустая карта, манекены на точке A, бесконечные деньги</small></button></div>
      <div class="row"><button data-a="set">НАСТРОЙКИ</button><button data-a="help">УПРАВЛЕНИЕ</button></div><p class="ver">Оригинальная игра: карта «Крепость», оружие, модели и звук созданы с нуля. Только для ПК (клавиатура + мышь).</p></div>`;
    on('[data-m]', e => side(e.dataset.m as any)); on('[data-a=set]', settings); on('[data-a=help]', help);
}
function side(mode: 'comp' | 'dm' | 'practice') { ui.innerHTML = `<div class="scr"><h2>ВЫБЕРИ СТОРОНУ</h2><div class="sides"><button data-s="T" class="t"><b>ТЕРРОРИСТЫ</b><small>Заложить бомбу на точке A или B</small></button><button data-s="CT" class="ct"><b>СПЕЦНАЗ</b><small>Защитить точки, обезвредить бомбу</small></button></div><button data-a="b">НАЗАД</button></div>`; on('[data-s]', e => play(mode, e.dataset.s as Team)); on('[data-a=b]', menu); }
function help() { ui.innerHTML = `<div class="scr"><h2>УПРАВЛЕНИЕ</h2><div class="txt"><b>WASD</b> — движение · <b>Shift</b> — тихий шаг · <b>Ctrl/C</b> — присесть · <b>Пробел</b> — прыжок · <b>ЛКМ</b> — огонь · <b>ПКМ</b> — прицел (снайперки) · <b>R</b> — перезарядка<br><b>1</b> основное · <b>2</b> пистолет · <b>3</b> нож · <b>4</b> гранаты (повторно — следующая) · <b>5</b> бомба (держи ЛКМ на точке, чтобы заложить)<br><b>E</b> (держать) — обезвредить бомбу · <b>B</b> — меню закупки · <b>Tab</b> — таблица · <b>Esc</b> — пауза · после смерти <b>ЛКМ</b> — следующий союзник<br><br>Отдача: первые пули летят точно, дальше ствол уводит вверх и в стороны — стреляй короткими очередями, тяни мышь вниз. Бег портит точность, присед улучшает. Выстрел в голову — урон ×4, шлем его снижает.</div><button data-a="b">НАЗАД</button></div>`; on('[data-a=b]', menu); }
function settings() {
    const c = S.cross; ui.innerHTML = `<div class="scr"><h2>НАСТРОЙКИ</h2><div class="set">
      <label>Чувствительность <input type="range" min="0.2" max="3" step="0.05" data-k="sens" value="${S.sens}"><em>${S.sens}</em></label><label>Поле зрения (FOV) <input type="range" min="65" max="105" step="1" data-k="fov" value="${S.fov}"><em>${S.fov}</em></label>
      <label>Громкость <input type="range" min="0" max="1" step="0.05" data-k="vol" value="${S.vol}"></label><label>Сложность ботов <select data-k="diff"><option value="0">Лёгкие</option><option value="1">Обычные</option><option value="2">Сложные</option><option value="3">Эксперты</option></select></label>
      <label>Графика <select data-k="quality"><option value="high">Высокая (тени, сглаживание)</option><option value="low">Низкая</option></select><em>после перезагрузки</em></label>
      <h3>Прицел</h3><label>Цвет <input type="color" data-c="color" value="${c.color}"></label><label>Длина <input type="range" min="2" max="16" data-c="size" value="${c.size}"></label><label>Зазор <input type="range" min="0" max="12" data-c="gap" value="${c.gap}"></label><label>Толщина <input type="range" min="1" max="5" data-c="thick" value="${c.thick}"></label><label>Точка <select data-c="dot"><option value="0">Нет</option><option value="1">Да</option></select></label>
      <div class="xprev"><div class="cross"></div></div></div><button data-a="b">ГОТОВО</button></div>`;
    ($('[data-k=diff]') as HTMLSelectElement).value = String(S.diff); ($('[data-k=quality]') as HTMLSelectElement).value = S.quality; ($('[data-c=dot]') as HTMLSelectElement).value = c.dot ? '1' : '0'; drawCross($('.xprev .cross')!);
    ui.querySelectorAll<HTMLInputElement>('[data-k]').forEach(i => i.addEventListener('input', () => { const k = i.dataset.k!; (S as any)[k] = k === 'quality' ? i.value : +i.value; const em = i.parentElement!.querySelector('em'); if (em && k !== 'quality') em.textContent = i.value; game.sfx.set(S.vol); save(); }));
    ui.querySelectorAll<HTMLInputElement>('[data-c]').forEach(i => i.addEventListener('input', () => { const k = i.dataset.c!; (c as any)[k] = k === 'color' ? i.value : k === 'dot' ? i.value === '1' : +i.value; save(); drawCross($('.xprev .cross')!); }));
    on('[data-a=b]', menu);
}
function drawCross(el: HTMLElement, spread = 0) { const c = S.cross, g = c.gap + spread, l = c.size, t = c.thick; el.innerHTML = `${c.dot ? `<i style="left:${-t / 2}px;top:${-t / 2}px;width:${t}px;height:${t}px"></i>` : ''}<i style="left:${g}px;top:${-t / 2}px;width:${l}px;height:${t}px"></i><i style="left:${-g - l}px;top:${-t / 2}px;width:${l}px;height:${t}px"></i><i style="top:${g}px;left:${-t / 2}px;height:${l}px;width:${t}px"></i><i style="top:${-g - l}px;left:${-t / 2}px;height:${l}px;width:${t}px"></i>`; el.querySelectorAll('i').forEach(i => (i as HTMLElement).style.background = c.color); }
// ---------------------------------------------------------------- game
function play(mode: 'comp' | 'dm' | 'practice', team: Team) {
    game.start(mode, team); game.buildViewmodel(); playing = true; buyOpen = false;
    ui.innerHTML = `<div id="hud"><div class="top"><div class="sc t"></div><div class="tm"></div><div class="sc ct"></div></div><canvas class="radar" width="200" height="146"></canvas><div class="feed"></div>
      <div class="hpbox"><div><b class="hp">100</b><small>ЗДОРОВЬЕ</small></div><div><b class="ar">0</b><small>БРОНЯ</small></div></div><div class="money"></div><div class="ammo"></div><div class="slots"></div>
      <div class="cross main"></div><div class="hit"></div><div class="prog"><i></i><span></span></div><div class="msg"></div><div class="hurt"></div><div class="flash"></div><div class="scope"></div><div class="spec"></div><div class="buy"></div><div class="board"></div><div class="center"></div></div>`;
    document.body.requestPointerLock?.();
}
game.onRoundEnd = msg => { const c = $('.center'); if (c) { c.textContent = msg; c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); } };
game.onOver = win => { setTimeout(() => { document.exitPointerLock?.(); playing = false; const P = game.player; ui.innerHTML = `<div class="scr"><h1 class="${win ? 'win' : 'lose'}">${win === null ? 'НИЧЬЯ' : win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</h1><p class="tag">${game.mode === 'comp' ? `Счёт ${game.score[P.team]} : ${game.score[P.team === 'T' ? 'CT' : 'T']}` : 'Бой насмерть окончен'} · ваши убийства ${P.kills}, смерти ${P.deaths}</p>${boardHtml()}<button data-a="m">В МЕНЮ</button></div>`; on('[data-a=m]', menu); }, 2500); };
function buyMenu() {
    const P = game.player, can = game.canBuy(P), cats: [string, string[]][] = [['Пистолеты', GUNS.filter(g => g.slot === 'pistol').map(g => g.id)], ['ПП и дробовики', GUNS.filter(g => g.slot === 'smg' || g.slot === 'heavy').map(g => g.id)], ['Винтовки', GUNS.filter(g => g.slot === 'rifle' || g.slot === 'sniper').map(g => g.id)], ['Снаряжение', ['kevlar', 'helmet', 'kit']], ['Гранаты', Object.keys(NADES)]];
    const name = (id: string) => GUN[id]?.name || (id in NADES ? NADES[id as NadeId].name : { kevlar: 'Бронежилет', helmet: 'Бронежилет + шлем', kit: 'Набор сапёра' }[id]);
    const price = (id: string) => GUN[id]?.price ?? (id in NADES ? NADES[id as NadeId].price : id === 'kevlar' ? ECON.kevlar : id === 'helmet' ? (P.armor >= 100 ? ECON.helmet : ECON.kevlar + ECON.helmet) : ECON.kit);
    const ok = (id: string) => { const g = GUN[id]; if (g && g.side !== 'both' && g.side !== P.team) return false; if (id === 'kit' && P.team !== 'CT') return false; return true; };
    const free = game.mode !== 'comp';
    $('.buy')!.innerHTML = `<div class="bm"><h2>ЗАКУПКА <small>${can ? (free ? 'бесплатно' : '$' + P.money) : 'закупка недоступна (только на базе в начале раунда)'}</small></h2><div class="cats">${cats.map(([t, ids]) => `<div><h4>${t}</h4>${ids.filter(ok).map(id => `<button data-buy="${id}" ${!can || (!free && P.money < price(id)) ? 'class="no"' : ''}><span>${name(id)}</span><em>$${price(id)}</em>${GUN[id] ? `<small>урон ${GUN[id].dmg}${GUN[id].pellets ? '×' + GUN[id].pellets : ''} · ${GUN[id].mag} пт · ${GUN[id].rpm} в/мин</small>` : ''}</button>`).join('')}</div>`).join('')}</div><p class="hint">B / Esc — закрыть</p></div>`;
    ui.querySelectorAll<HTMLElement>('[data-buy]').forEach(b => b.addEventListener('click', () => { if (game.buy(P, b.dataset.buy!)) buyMenu(); }));
}
function toggleBuy(v = !buyOpen) { buyOpen = v; const b = $('.buy'); if (!b) return; b.style.display = v ? 'flex' : 'none'; if (v) { document.exitPointerLock?.(); buyMenu(); } else document.body.requestPointerLock?.(); }
function boardHtml() { const row = (a: typeof game.player) => `<tr class="${a.isPlayer ? 'me' : ''} ${a.alive ? '' : 'dead'}"><td>${a.name}${a.bomb ? ' 💣' : ''}</td><td>${a.kills}</td><td>${a.assists}</td><td>${a.deaths}</td><td>${a.mvp ? '★' + a.mvp : ''}</td><td>$${a.money}</td></tr>`;
    return ['CT', 'T'].map(t => `<table class="${t.toLowerCase()}"><tr><th>${t === 'CT' ? 'СПЕЦНАЗ' : 'ТЕРРОРИСТЫ'} ${game.mode === 'comp' ? game.score[t as Team] : ''}</th><th>У</th><th>П</th><th>С</th><th>MVP</th><th>$</th></tr>${game.agents.filter(a => a.team === t).sort((a, b) => b.kills - a.kills).map(row).join('')}</table>`).join(''); }
function pause() { if (!playing) return; game.paused = !game.paused; ui.querySelector('.pm')?.remove(); if (game.paused) { document.exitPointerLock?.(); const d = document.createElement('div'); d.className = 'scr pm'; d.innerHTML = '<h2>ПАУЗА</h2><button data-a="r">ПРОДОЛЖИТЬ</button><button data-a="s">НАСТРОЙКИ МЫШИ</button><button data-a="q">ВЫЙТИ В МЕНЮ</button>'; ui.appendChild(d);
    d.querySelector('[data-a=r]')!.addEventListener('click', () => { pause(); document.body.requestPointerLock?.(); }); d.querySelector('[data-a=s]')!.addEventListener('click', () => { d.innerHTML = `<h2>МЫШЬ</h2><label>Чувствительность <input type="range" min="0.2" max="3" step="0.05" value="${S.sens}"></label><button>НАЗАД</button>`; d.querySelector('input')!.addEventListener('input', e => { S.sens = +(e.target as HTMLInputElement).value; save(); }); d.querySelector('button')!.addEventListener('click', () => { game.paused = true; pause(); pause(); }); });
    d.querySelector('[data-a=q]')!.addEventListener('click', () => { game.paused = false; game.phase = 'over'; menu(); }); } }
// ---------------------------------------------------------------- HUD
const fmt = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
function hud() {
    if (!$('.top')) return; const P = game.player, V = game.spectateTarget(), g = game.weaponOf(V);
    const tAlive = game.agents.filter(a => a.team === 'T' && a.alive).length, ctAlive = game.agents.filter(a => a.team === 'CT' && a.alive).length;
    if (game.mode === 'comp') { $('.sc.t')!.innerHTML = `<b>${game.score.T}</b><span>${'●'.repeat(tAlive)}${'○'.repeat(5 - tAlive)}</span>`; $('.sc.ct')!.innerHTML = `<b>${game.score.CT}</b><span>${'●'.repeat(ctAlive)}${'○'.repeat(5 - ctAlive)}</span>`;
        $('.tm')!.innerHTML = game.phase === 'planted' ? '<span class="bombic">💣</span>' : game.phase === 'freeze' ? `<small>ЗАКУПКА</small>${fmt(game.timer)}` : fmt(game.timer); $('.tm')!.classList.toggle('red', game.phase === 'planted'); }
    else { $('.sc.t')!.innerHTML = ''; $('.sc.ct')!.innerHTML = ''; $('.tm')!.textContent = game.mode === 'dm' ? fmt(game.dmTime) : 'ТРЕНИРОВКА'; }
    $('.hp')!.textContent = String(Math.max(0, Math.ceil(V.hp))); $('.ar')!.textContent = String(Math.ceil(V.armor)) + (V.helmet ? '⛑' : ''); $('.money')!.textContent = game.mode === 'comp' ? `$${P.money}` : '';
    const am = g && g.slot !== 'knife' ? V.ammo[g.id] : null; $('.ammo')!.innerHTML = `<small>${g ? g.name : V.cur === 'nade' ? (NADES[V.nades[V.nadeSel % Math.max(1, V.nades.length)]]?.name || '') : V.cur === 'bomb' ? 'Бомба' : ''}</small>${am ? `<b>${am.mag}</b> / ${am.res}` : ''}${V.reload > 0 ? '<em>перезарядка…</em>' : ''}`;
    $('.slots')!.innerHTML = [['1', P.primary ? GUN[P.primary].name : '—', 'primary'], ['2', P.pistol ? GUN[P.pistol].name : '—', 'pistol'], ['3', 'Нож', 'knife'], ['4', P.nades.length ? P.nades.map(n => NADES[n].name[0]).join(' ') : '—', 'nade'], ...(P.bomb ? [['5', 'Бомба', 'bomb']] : [])].map(([k, n, s]) => `<div class="${P.cur === s ? 'on' : ''}"><i>${k}</i>${n}</div>`).join('');
    $('.feed')!.innerHTML = game.feed.map(f => `<div><span class="${f.kt.toLowerCase()}">${f.k}</span> <em>${f.w}${f.hs ? ' ⊕' : ''}</em> <span class="${f.vt.toLowerCase()}">${f.v}</span></div>`).join('');
    // crosshair spread reacts to movement / spray
    const moving = Math.hypot(P.vel.x, P.vel.z); drawCross($('.cross.main')!, Math.min(20, moving * 1.5 + P.spray * 1.2 + (P.ground ? 0 : 10))); $('.cross.main')!.style.display = game.scoped || !P.alive ? 'none' : 'block';
    $('.hit')!.style.opacity = String(game.hitMark * 5); $('.flash')!.style.opacity = String(Math.min(1, game.flashT / 1.5)); $('.scope')!.style.display = game.scoped ? 'block' : 'none';
    $('.hurt')!.innerHTML = game.hurtDir.map(h => `<i style="transform:rotate(${(-h.a + P.yaw + Math.PI) * 57.3}deg);opacity:${h.t}"></i>`).join('');
    const prog = P.plantT > 0 ? ['ЗАКЛАДКА БОМБЫ', P.plantT / 3.2] : P.defT > 0 ? ['ОБЕЗВРЕЖИВАНИЕ', P.defT / (P.kit ? 5 : 10)] : null; $('.prog')!.style.display = prog ? 'block' : 'none'; if (prog) { ($('.prog i') as HTMLElement).style.width = (+prog[1] * 100) + '%'; $('.prog span')!.textContent = String(prog[0]); }
    let msg = ''; if (P.alive && P.bomb && game.phase === 'live') msg = P.cur === 'bomb' ? 'Держи ЛКМ на точке A или B, чтобы заложить' : 'У тебя бомба — нажми 5'; if (P.alive && P.team === 'CT' && game.phase === 'planted' && game.bombPos && game.bombPos.distanceTo(P.pos) < 1.8) msg = 'Держи E — обезвредить'; if (game.phase === 'freeze' && game.mode === 'comp') msg = 'B — закупка'; $('.msg')!.textContent = msg;
    $('.spec')!.textContent = !P.alive ? (game.mode === 'comp' ? `Наблюдение: ${V.name} · ЛКМ — следующий` : 'Возрождение…') : '';
    if (board) $('.board')!.innerHTML = boardHtml(); $('.board')!.style.display = board ? 'flex' : 'none';
    // radar
    const c = $('.radar') as HTMLCanvasElement, x = c.getContext('2d')!, k = 200 / (MW * CELL); x.fillStyle = 'rgba(10,14,20,.8)'; x.fillRect(0, 0, 200, 146);
    for (let z = 0; z < MH; z++) for (let i = 0; i < MW; i++) { const ch = grid[z][i]; if (ch === '#') continue; x.fillStyle = ch === 'a' || ch === 'b' ? '#5a4030' : ch === 'c' || ch === 'C' ? '#3a3a30' : '#4a4a40'; x.fillRect(i * CELL * k, z * CELL * k, CELL * k + 0.5, CELL * k + 0.5); }
    x.fillStyle = '#ff6a4a'; x.font = 'bold 12px sans-serif'; x.fillText('A', 14, 18); x.fillText('B', 180, 18);
    for (const a of game.agents) { if (!a.alive) continue; const mate = a.team === P.team; if (!mate && !game.agents.some(m => m.team === P.team && m.alive && game.canSee(m, a))) continue; x.fillStyle = a.isPlayer ? '#fff' : mate ? '#3ab4ff' : '#ff3a3a'; x.beginPath(); x.arc(a.pos.x * k, a.pos.z * k, a.isPlayer ? 3.5 : 3, 0, 7); x.fill(); if (a.bomb && mate) { x.fillStyle = '#ffd040'; x.fillRect(a.pos.x * k + 3, a.pos.z * k - 6, 4, 4); } }
    if (game.bombPos && game.phase === 'planted' && P.team === 'T' || game.bombPos && game.phase === 'planted') { x.fillStyle = '#ff2020'; x.fillRect(game.bombPos.x * k - 3, game.bombPos.z * k - 3, 6, 6); } if (game.droppedBomb && P.team === 'T') { x.fillStyle = '#ffd040'; x.fillRect(game.droppedBomb.x * k - 2, game.droppedBomb.z * k - 2, 5, 5); }
    x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(P.pos.x * k, P.pos.z * k); x.lineTo(P.pos.x * k - Math.sin(P.yaw) * 10, P.pos.z * k - Math.cos(P.yaw) * 10); x.stroke();
}
// ---------------------------------------------------------------- input
addEventListener('keydown', e => { if (!playing) return; const P = game.player; game.keys.add(e.code); if (['Tab', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'Escape') { if (buyOpen) toggleBuy(false); else pause(); } if (e.code === 'KeyB') toggleBuy(); if (e.code === 'Tab') board = true; if (e.code === 'KeyR') game.startReload(P);
    const map: Record<string, any> = { Digit1: 'primary', Digit2: 'pistol', Digit3: 'knife', Digit4: 'nade', Digit5: 'bomb' }; if (map[e.code]) game.select(P, map[e.code]); if (e.code === 'KeyQ') game.select(P, P.cur === 'primary' ? 'pistol' : 'primary'); });
addEventListener('keyup', e => { game.keys.delete(e.code); if (e.code === 'Tab') board = false; });
addEventListener('mousemove', e => { if (!playing || !document.pointerLockElement || game.paused) return; const P = game.player; const k = 0.0022 * S.sens * (game.scoped ? 0.35 : 1); P.yaw -= e.movementX * k; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - e.movementY * k)); });
addEventListener('mousedown', e => { if (!playing || buyOpen || game.paused) return; if (!document.pointerLockElement) { document.body.requestPointerLock?.(); return; } const P = game.player; if (!P.alive) { game.spectate++; return; } if (e.button === 0) game.mouse.down = true; if (e.button === 2) { const g = game.weaponOf(P); if (g?.scope) { game.scoped = !game.scoped; game.sfx.o(1500, 1500, 0.03, 0.08, 'square'); } } });
addEventListener('mouseup', e => { if (e.button === 0) game.mouse.down = false; }); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!playing) return; const P = game.player, order: any[] = ['primary', 'pistol', 'knife', 'nade']; const i = order.indexOf(P.cur); game.select(P, order[(i + (e.deltaY > 0 ? 1 : 3)) % 4]); }, { passive: true });
// ---------------------------------------------------------------- loop
let last = performance.now(), demo = 0;
function loop(now: number) { const dt = Math.min(0.05, (now - last) / 1000); last = now; requestAnimationFrame(loop);
    if (playing) { game.update(dt); hud(); } else { demo += dt; const c = game.camera; c.position.set(72 + Math.cos(demo * 0.05) * 50, 40, 52 + Math.sin(demo * 0.05) * 40); c.lookAt(72, 0, 52); game.renderer.render(game.scene, c); } }
requestAnimationFrame(loop); menu();
(window as any).__fl = { game, play };
