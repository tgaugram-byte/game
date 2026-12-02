import { Game } from './game';
import { WEAPONS, W_BY, HEROES, MODES, MINIONS } from './data';
import './styles.css';
/** SYNTHWAR: Последний рубеж — menus, progression, HUD, input. */
const ui = document.getElementById('ui')!, isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
interface Save { credits: number; heroes: string[]; weapons: string[]; hero: string; skin: Record<string, number>; loadout: string[]; up: { dmg: number; hp: number }; best: Record<string, number>; cam: 'twin' | 'tps'; vol: number; sens: number; quality: 'high' | 'low' }
const S: Save = { credits: 500, heroes: ['vanguard'], weapons: ['blaster', 'smg'], hero: 'vanguard', skin: {}, loadout: ['blaster', 'smg'], up: { dmg: 0, hp: 0 }, best: {}, cam: 'twin', vol: 0.7, sens: 1, quality: isTouch ? 'low' : 'high', ...JSON.parse(localStorage.getItem('sw.save') || '{}') };
const save = () => localStorage.setItem('sw.save', JSON.stringify(S));
const game = new Game(document.getElementById('app')!, S.quality); game.sfx.setVol(S.vol); game.sens = S.sens; game.camMode = isTouch ? 'twin' : S.cam;
let playing = false; const $ = (s: string) => ui.querySelector<HTMLElement>(s)!;
const click = (sel: string, fn: (e: HTMLElement) => void) => ui.querySelectorAll<HTMLElement>(sel).forEach(e => e.addEventListener('click', () => { game.sfx.init(); game.sfx.ui(); fn(e); }));
// ---------------------------------------------------------------- menus
function menu() {
    playing = false; document.exitPointerLock?.(); const h = HEROES.find(x => x.id === S.hero)!;
    ui.innerHTML = `<div class="scr menu"><div class="logo">SYNTH<span>WAR</span></div><div class="sub">ПОСЛЕДНИЙ РУБЕЖ</div>
      <p class="lore">Армии инопланетных машин почти сломили нас. Мы взяли их технологии — броню, дронов и энергетическое оружие — и вернули войну им.</p>
      <div class="modes">${MODES.map(m => `<button class="mode" data-m="${m.id}"><b>${m.name}</b><small>${m.desc}</small>${S.best[m.id] ? `<em>Рекорд: ${S.best[m.id]}</em>` : ''}</button>`).join('')}</div>
      <div class="row"><button data-a="hero">БОЙЦЫ · ${h.name}</button><button data-a="arm">АРСЕНАЛ</button><button data-a="set">НАСТРОЙКИ</button><button data-a="help">УПРАВЛЕНИЕ</button></div><div class="cr">◈ ${S.credits} кредитов</div></div>`;
    click('[data-m]', e => play(e.dataset.m!)); click('[data-a=hero]', heroes); click('[data-a=arm]', armory); click('[data-a=set]', settings); click('[data-a=help]', help);
}
function heroes() {
    ui.innerHTML = `<div class="scr"><h2>БОЙЦЫ</h2><div class="cards">${HEROES.map(h => { const own = S.heroes.includes(h.id), sk = S.skin[h.id] || 0; return `<div class="card ${S.hero === h.id ? 'on' : ''}"><h3>${h.name}</h3><div class="role">${h.role}</div><p>${h.desc}</p><p class="ab">⚡ ${h.ability}</p>
      <div class="stats">HP ${h.hp} · Щит ${h.shield} · Скорость ${h.speed}</div><div class="skins">${h.skins.map((c, i) => `<i style="background:${c}" class="${sk === i ? 'on' : ''}" data-h="${h.id}" data-s="${i}"></i>`).join('')}</div>
      ${own ? `<button data-pick="${h.id}">${S.hero === h.id ? 'ВЫБРАН' : 'ВЫБРАТЬ'}</button>` : `<button data-buy="${h.id}">КУПИТЬ ◈ ${h.price}</button>`}</div>`; }).join('')}</div><div class="row"><button data-a="b">НАЗАД</button></div><div class="cr">◈ ${S.credits}</div></div>`;
    click('[data-pick]', e => { S.hero = e.dataset.pick!; save(); heroes(); }); click('[data-s]', e => { S.skin[e.dataset.h!] = +e.dataset.s!; save(); heroes(); });
    click('[data-buy]', e => { const h = HEROES.find(x => x.id === e.dataset.buy)!; if (S.credits >= h.price) { S.credits -= h.price; S.heroes.push(h.id); S.hero = h.id; save(); } heroes(); }); click('[data-a=b]', menu);
}
function armory() {
    const upCost = (n: number) => 300 + n * 250;
    ui.innerHTML = `<div class="scr"><h2>АРСЕНАЛ</h2><p class="hint">Выбери до 3 видов оружия в бой (клик по купленному). Сейчас: ${S.loadout.map(w => W_BY[w].name).join(', ')}</p>
      <div class="cards w">${WEAPONS.map(w => { const own = S.weapons.includes(w.id), on = S.loadout.includes(w.id); return `<div class="card ${on ? 'on' : ''}" ${own ? `data-eq="${w.id}"` : ''}><h3 style="color:${w.color}">${w.name}</h3><p>${w.desc}</p><div class="stats">Урон ${w.dmg}${w.pellets ? '×' + w.pellets : ''} · Темп ${w.rate}/с · Магазин ${w.mag}${w.splash ? ' · Взрыв ' + w.splash + 'м' : ''}</div>${own ? `<em>${on ? 'В БОЮ' : 'Купленно'}</em>` : `<button data-buy="${w.id}">◈ ${w.price}</button>`}</div>`; }).join('')}</div>
      <h3>Улучшения</h3><div class="row"><button data-up="dmg">Урон +10% (ур. ${S.up.dmg}) ◈ ${upCost(S.up.dmg)}</button><button data-up="hp">Броня +10% (ур. ${S.up.hp}) ◈ ${upCost(S.up.hp)}</button></div>
      <div class="row"><button data-a="b">НАЗАД</button></div><div class="cr">◈ ${S.credits}</div></div>`;
    click('[data-buy]', e => { const w = W_BY[e.dataset.buy!]; if (S.credits >= w.price) { S.credits -= w.price; S.weapons.push(w.id); save(); } armory(); });
    ui.querySelectorAll<HTMLElement>('[data-eq]').forEach(e => e.addEventListener('click', ev => { if ((ev.target as HTMLElement).tagName === 'BUTTON') return; const id = e.dataset.eq!; if (S.loadout.includes(id)) { if (S.loadout.length > 1) S.loadout = S.loadout.filter(x => x !== id); } else { S.loadout.push(id); if (S.loadout.length > 3) S.loadout.shift(); } save(); armory(); }));
    click('[data-up]', e => { const k = e.dataset.up as 'dmg' | 'hp', c = upCost(S.up[k]); if (S.credits >= c && S.up[k] < 10) { S.credits -= c; S.up[k]++; save(); } armory(); }); click('[data-a=b]', menu);
}
function settings() {
    ui.innerHTML = `<div class="scr menu"><h2>НАСТРОЙКИ</h2><label>Камера <select data-k="cam"><option value="twin">Сверху (твин-стик)</option><option value="tps">От третьего лица</option></select></label>
      <label>Чувствительность мыши <input type="range" min="0.3" max="2.5" step="0.1" data-k="sens" value="${S.sens}"></label><label>Громкость <input type="range" min="0" max="1" step="0.05" data-k="vol" value="${S.vol}"></label>
      <label>Графика <select data-k="quality"><option value="high">Высокая (bloom, тени)</option><option value="low">Низкая (телефоны)</option></select></label><p class="hint">Графика применяется после перезагрузки страницы.</p><button data-a="b">ГОТОВО</button></div>`;
    ($('[data-k=cam]') as HTMLSelectElement).value = S.cam; ($('[data-k=quality]') as HTMLSelectElement).value = S.quality;
    ui.querySelectorAll<HTMLInputElement>('[data-k]').forEach(i => i.addEventListener('input', () => { const k = i.dataset.k!; (S as any)[k] = k === 'vol' || k === 'sens' ? +i.value : i.value; game.sfx.setVol(S.vol); game.sens = S.sens; if (!isTouch) game.camMode = S.cam; save(); })); click('[data-a=b]', menu);
}
function help() { ui.innerHTML = `<div class="scr menu"><h2>УПРАВЛЕНИЕ</h2><div class="txt"><b>WASD</b> — движение · <b>мышь</b> — прицел · <b>ЛКМ</b> — огонь · <b>R</b> — перезарядка · <b>1/2/3, колесо</b> — оружие<br><b>Пробел</b> — рывок · <b>Q</b> — способность героя · <b>G</b> — граната · <b>Z/X/C</b> — вызвать миньона (штурм-бот / страж / медик) за энергию поля<br><b>V</b> — камера сверху / от третьего лица · <b>Esc</b> — пауза<br><br>Телефон: левый стик — движение, правый — прицел и стрельба, кнопки — рывок, способность, граната, перезарядка, смена оружия, миньоны.<br><br>Энергия поля копится за уничтожение врагов. Кредиты за бой тратятся на бойцов, оружие и улучшения.</div><button data-a="b">НАЗАД</button></div>`; click('[data-a=b]', menu); }
// ---------------------------------------------------------------- play
function play(mode: string) {
    const h = HEROES.find(x => x.id === S.hero)!; game.start(mode, h, h.skins[S.skin[h.id] || 0], S.loadout, S.up); playing = true;
    ui.innerHTML = `<div id="hud"><div class="bars"><div class="nm">${h.name}</div><div class="bar hp"><i></i><span></span></div><div class="bar sh"><i></i><span></span></div></div>
      <div class="wpn"></div><div class="abil"></div><div class="mins">${MINIONS.map(m => `<button data-min="${m.id}">${isTouch ? '' : m.key + ' · '}${m.name}<small>◈${m.cost}</small></button>`).join('')}</div>
      <div class="top"></div><canvas class="radar" width="160" height="160"></canvas><div class="feed"></div><div class="cross"></div><div class="hurt"></div>
      ${isTouch ? '<div class="stick l"><i></i></div><div class="stick r"><i></i></div><div class="tbtn"><button data-t="dash">РЫВОК</button><button data-t="abil">СПОСОБН.</button><button data-t="gren">ГРАНАТА</button><button data-t="rel">ПЕРЕЗАР.</button><button data-t="sw">ОРУЖИЕ</button><button data-t="pause">II</button></div>' : ''}</div>`;
    click('[data-min]', e => game.spawnMinion(e.dataset.min!)); if (isTouch) touch(); else if (game.camMode === 'tps') document.body.requestPointerLock?.();
}
game.onEnd = win => { setTimeout(() => { document.exitPointerLock?.(); const best = game.mode === 'survive' || game.mode === 'defence' ? game.wave : game.score; S.best[game.mode] = Math.max(S.best[game.mode] || 0, best); S.credits += game.credits; save();
    ui.innerHTML = `<div class="scr menu res ${win ? 'win' : 'lose'}"><h1>${win ? 'ПОБЕДА' : game.mode === 'survive' ? 'ВЫ ПАЛИ' : 'ПОРАЖЕНИЕ'}</h1><div class="rs"><div><b>${game.player.kills}</b>убийств</div><div><b>${game.score}</b>очков</div>${game.wave ? `<div><b>${game.wave}</b>волна</div>` : ''}<div><b>+${game.credits}</b>кредитов</div></div><div class="row"><button data-a="again">ЕЩЁ РАЗ</button><button data-a="m">В МЕНЮ</button></div></div>`;
    const m = game.mode; click('[data-a=again]', () => play(m)); click('[data-a=m]', menu); }, 1500); };
function pause() { if (!playing || game.over) return; game.paused = !game.paused; ui.querySelector('.pm')?.remove(); if (game.paused) { document.exitPointerLock?.(); const d = document.createElement('div'); d.className = 'scr menu pm'; d.innerHTML = '<h2>ПАУЗА</h2><button data-a="r">ПРОДОЛЖИТЬ</button><button data-a="q">ВЫЙТИ В МЕНЮ</button>'; ui.appendChild(d); d.querySelector('[data-a=r]')!.addEventListener('click', () => { pause(); if (game.camMode === 'tps' && !isTouch) document.body.requestPointerLock?.(); }); d.querySelector('[data-a=q]')!.addEventListener('click', () => { game.paused = false; game.over = true; menu(); }); } }
function hud() {
    const P = game.player, w = game.weapon(P), q = (s: string) => ui.querySelector<HTMLElement>(s);
    if (!q('.bars')) return;
    $('.hp i').style.width = Math.max(0, P.hp / P.max * 100) + '%'; $('.hp span').textContent = `${Math.ceil(Math.max(0, P.hp))}`; $('.sh i').style.width = (P.sh / P.shMax * 100) + '%'; $('.sh span').textContent = `${Math.ceil(P.sh)}`;
    $('.wpn').innerHTML = P.weapons.map((id, i) => `<div class="${i === P.wi ? 'on' : ''}"><b style="color:${W_BY[id].color}">${i + 1}. ${W_BY[id].name}</b>${i === P.wi ? `<span>${P.reload > 0 ? 'ПЕРЕЗАРЯДКА…' : `${P.mag[id]} / ${W_BY[id].mag}`}</span>` : ''}</div>`).join('');
    $('.abil').innerHTML = `<span class="${P.abilityCd <= 0 ? 'rd' : ''}">Q ${P.hero!.name}: ${P.abilityCd > 0 ? Math.ceil(P.abilityCd) + 'с' : 'готово'}</span><span class="${P.dashCd <= 0 ? 'rd' : ''}">Рывок ${P.dashCd > 0 ? P.dashCd.toFixed(1) : '✓'}</span><span>Гранаты ${P.grenades}</span><span class="en">Энергия поля ◈ ${Math.floor(game.energy)}</span>`;
    const m = game.mode; let top = '';
    if (m === 'survive') top = `ВОЛНА ${game.wave} · врагов ${game.units.filter(u => u.alive && u.team === 1).length + game.toSpawn.length} · очки ${game.score}`;
    if (m === 'defence') top = `ОБОРОНА · волна ${game.wave}/10 · реактор <i class="cb"><u style="width:${game.cores[0].hp / game.cores[0].max * 100}%"></u></i>`;
    if (m === 'assault') top = `ВАШ ЯДРО <i class="cb"><u style="width:${game.cores[0].hp / game.cores[0].max * 100}%"></u></i> · КОРАБЛЬ ВРАГА <i class="cb r"><u style="width:${game.cores[1].hp / game.cores[1].max * 100}%"></u></i>`;
    if (m === 'dm') top = 'БОЙ НАСМЕРТЬ · ' + game.units.filter(u => u.kind === 'hero').sort((a, b) => b.kills - a.kills).slice(0, 4).map(u => `${u.name} ${u.kills}`).join(' · ') + ' / 15';
    if (m === 'tdm') top = `<span class="blue">СИНИЕ ${game.teamKills[0]}</span> : <span class="red">${game.teamKills[1]} КРАСНЫЕ</span> · до 25`;
    if (!P.alive) top += ` · <b>возрождение ${Math.ceil(P.respawn)}</b>`; $('.top').innerHTML = top;
    $('.feed').innerHTML = game.feed.map(f => `<div>${f.s}</div>`).join(''); $('.hurt').style.opacity = String(game.hurtT * 1.5 + (P.hp < P.max * 0.3 ? 0.25 : 0));
    const cr = $('.cross'); cr.classList.toggle('hit', game.hitT > 0); cr.style.display = game.camMode === 'tps' ? 'block' : 'none';
    const rc = $('.radar') as HTMLCanvasElement, g = rc.getContext('2d')!; g.clearRect(0, 0, 160, 160); g.fillStyle = 'rgba(5,15,30,.7)'; g.beginPath(); g.arc(80, 80, 78, 0, 7); g.fill(); g.strokeStyle = '#3ad0ff55'; g.stroke(); const k = 80 / 60;
    for (const c of game.cores) { g.fillStyle = c.team ? '#ff3a4a' : '#3ad0ff'; g.fillRect(80 + c.pos.x * k - 5, 80 + c.pos.z * k - 5, 10, 10); }
    for (const u of game.units) if (u.alive && (u.cloakT <= 0 || u.isPlayer)) { g.fillStyle = u.isPlayer ? '#fff' : u.team === P.team ? '#3ad0ff' : '#ff4a3a'; g.beginPath(); g.arc(80 + u.pos.x * k, 80 + u.pos.z * k, u.isPlayer ? 4 : u.bot?.id === 'overlord' ? 6 : 2.5, 0, 7); g.fill(); }
    ui.querySelectorAll<HTMLButtonElement>('[data-min]').forEach(b => b.classList.toggle('dis', game.energy < MINIONS.find(m => m.id === b.dataset.min)!.cost));
}
// ---------------------------------------------------------------- input
const I = game.input;
addEventListener('keydown', e => { if (!playing) return; I.keys.add(e.code); const P = game.player; if (!P) return;
    if (e.code === 'Escape') pause(); if (e.code === 'KeyR') game.doReload(P); if (e.code === 'KeyQ') game.ability(P); if (e.code === 'KeyG') game.grenade(P);
    if (e.code === 'Space') { const mx = (I.keys.has('KeyD') ? 1 : 0) - (I.keys.has('KeyA') ? 1 : 0), mz = (I.keys.has('KeyS') ? 1 : 0) - (I.keys.has('KeyW') ? 1 : 0); if (game.camMode === 'tps') { const c = Math.cos(I.yaw), s = Math.sin(I.yaw); game.dash(P, mx * c - mz * s || -s, -mx * s - mz * c || -c); } else game.dash(P, mx || Math.sin(P.yaw), mz || Math.cos(P.yaw)); e.preventDefault(); }
    if (/^Digit[1-3]$/.test(e.code)) { const i = +e.code.slice(5) - 1; if (P.weapons[i]) { P.wi = i; P.reload = 0; } }
    if (e.code === 'KeyZ') game.spawnMinion('assault'); if (e.code === 'KeyX') game.spawnMinion('guard'); if (e.code === 'KeyC') game.spawnMinion('medic');
    if (e.code === 'KeyV' && !isTouch) { game.camMode = game.camMode === 'twin' ? 'tps' : 'twin'; S.cam = game.camMode; save(); if (game.camMode === 'tps') { I.yaw = P.yaw + Math.PI; document.body.requestPointerLock?.(); } else document.exitPointerLock?.(); } });
addEventListener('keyup', e => I.keys.delete(e.code));
addEventListener('mousemove', e => { I.mx = e.clientX; I.my = e.clientY; if (document.pointerLockElement && game.camMode === 'tps') { I.yaw -= e.movementX * 0.0025 * game.sens; I.pitch = Math.max(-0.4, Math.min(0.5, I.pitch + e.movementY * 0.002 * game.sens)); } });
addEventListener('mousedown', e => { if (!playing || (e.target as HTMLElement).closest('button')) return; if (e.button === 0) I.fire = true; if (game.camMode === 'tps' && !document.pointerLockElement && !game.paused) document.body.requestPointerLock?.(); });
addEventListener('mouseup', e => { if (e.button === 0) I.fire = false; });
addEventListener('wheel', e => { if (!playing) return; const P = game.player; P.wi = (P.wi + (e.deltaY > 0 ? 1 : P.weapons.length - 1)) % P.weapons.length; P.reload = 0; }, { passive: true });
function touch() {
    const mk = (sel: string, on: (x: number, y: number, active: boolean) => void) => { const el = $(sel), knob = el.querySelector('i') as HTMLElement; let id: number | null = null, cx = 0, cy = 0;
        el.addEventListener('touchstart', e => { const t = e.changedTouches[0]; id = t.identifier; const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; e.preventDefault(); }, { passive: false });
        el.addEventListener('touchmove', e => { for (const t of Array.from(e.changedTouches)) if (t.identifier === id) { let dx = t.clientX - cx, dy = t.clientY - cy; const l = Math.hypot(dx, dy); if (l > 55) { dx *= 55 / l; dy *= 55 / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; on(dx / 55, dy / 55, true); } e.preventDefault(); }, { passive: false });
        const end = () => { id = null; knob.style.transform = ''; on(0, 0, false); }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end); };
    mk('.stick.l', (x, y) => { I.move.x = x; I.move.y = y; }); mk('.stick.r', (x, y, a) => { I.stick.x = x; I.stick.y = y; I.stick.on = a; });
    ui.querySelectorAll<HTMLElement>('[data-t]').forEach(b => b.addEventListener('touchstart', e => { e.preventDefault(); const P = game.player, t = b.dataset.t;
        if (t === 'dash') game.dash(P, I.move.x || Math.sin(P.yaw), I.move.y || Math.cos(P.yaw)); if (t === 'abil') game.ability(P); if (t === 'gren') game.grenade(P); if (t === 'rel') game.doReload(P); if (t === 'sw') { P.wi = (P.wi + 1) % P.weapons.length; P.reload = 0; } if (t === 'pause') pause(); navigator.vibrate?.(10); }, { passive: false }));
}
// ---------------------------------------------------------------- loop
let last = performance.now(), demoT = 0;
function loop(now: number) { const dt = Math.min(0.05, (now - last) / 1000); last = now; requestAnimationFrame(loop);
    if (playing) { game.update(dt); hud(); } else { demoT += dt; game.camera.position.set(Math.cos(demoT * 0.08) * 55, 26, Math.sin(demoT * 0.08) * 55); game.camera.lookAt(0, 0, 0); game.composer.render(); } }
requestAnimationFrame(loop); menu();
(window as any).__sw = { game, play, S };
