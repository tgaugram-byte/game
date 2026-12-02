import { ITEM, ITEMS, RECIPES, RECIPE, TECHS, TECH, BUILDING, CHUNK, ORES, SMELT_BY_INPUT, GROUND_NAMES, SCIENCE } from '../data/defs';
import { iconUrl } from '../art/sprites';
import { audio } from '../core/audio';
import { Saves, Settings, SaveMeta } from '../core/save';
import { hashSeed } from '../core/noise';
import { ckey, Ent, DAY } from '../sim/world';
import type { GameView } from '../render/view';
export interface App { startGame(seed: number, save?: any): void; toMenu(): void; view: GameView | null }

const $ = (s: string, r: ParentNode = document) => r.querySelector(s) as HTMLElement;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmt = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : String(Math.floor(n));
const kw = (v: number) => v >= 1000 ? (v / 1000).toFixed(2) + ' МВт' : Math.round(v) + ' кВт';
const ico = (id: string, n?: number | string, cls = '') => `<span class="slot ${cls}" data-tip="${id}"><img src="${iconUrl(id)}" alt="">${n !== undefined ? `<b>${typeof n === 'number' ? fmt(n) : n}</b>` : ''}</span>`;
const CRAFT_TABS: [string, string[]][] = [
    ['Логистика', ['logistics']], ['Производство', ['production']], ['Энергетика', ['power']], ['Компоненты', ['intermediate']], ['Наука', ['science']], ['Оборона', ['combat']]
];
const TOP_RES = ['iron-plate', 'copper-plate', 'coal', 'stone', 'circuit', 'steel', 'plastic'];
type Panel = 'inventory' | 'research' | 'stats' | 'energy' | 'settings' | 'help' | 'pause' | 'saves' | 'building' | null;

/**
 * DOM interface (sci-fi industrial style): main menu, top resource bar, hotbar, notifications,
 * minimap, health and crafting queue, and the panels: inventory & crafting, research tree,
 * selected building, production statistics, power networks, settings, saves, help.
 */
export class UI {
    g: GameView | null = null;
    panel: Panel = null; building: Ent | null = null; overUI = false;
    private craftTab = 0; private savesMode: 'load' | 'save' = 'load'; private refreshT = 0; private mapT = 0; private bigMap = false;
    private root = $('#ui');
    constructor(private app: App) {
        this.root.innerHTML = TEMPLATE;
        document.addEventListener('pointermove', e => { this.overUI = (e.target as HTMLElement).tagName !== 'CANVAS'; const t = $('#tip'); if (!t.classList.contains('hidden')) { t.style.left = Math.min(innerWidth - 300, e.clientX + 16) + 'px'; t.style.top = Math.min(innerHeight - t.offsetHeight - 8, e.clientY + 16) + 'px'; } });
        document.addEventListener('mouseover', e => { const el = (e.target as HTMLElement).closest('[data-tip]') as HTMLElement | null; this.tip(el?.dataset.tip || null); });
        document.addEventListener('click', e => { if ((e.target as HTMLElement).closest('button')) audio.play('click'); });
        this.menuWire();
        this.showMenu();
    }

    // ================================================================== main menu
    private menuWire() {
        const m = $('#mainmenu');
        m.querySelector('[data-m=new]')!.addEventListener('click', () => { audio.init(); $('#newgame').classList.remove('hidden'); ($('#seedIn') as HTMLInputElement).value = String(Math.floor(Math.random() * 1e9)); });
        m.querySelector('[data-m=continue]')!.addEventListener('click', async () => { audio.init(); const last = Saves.last(); const s = last ? await Saves.get(last) : null; if (s) this.start(s.data.seed, s.data); });
        m.querySelector('[data-m=load]')!.addEventListener('click', () => { audio.init(); this.openSaves('load'); });
        m.querySelector('[data-m=settings]')!.addEventListener('click', () => { audio.init(); this.open('settings'); });
        m.querySelector('[data-m=credits]')!.addEventListener('click', () => $('#credits').classList.remove('hidden'));
        m.querySelector('[data-m=exit]')!.addEventListener('click', () => { window.close(); setTimeout(() => this.notify('Браузер не даёт закрыть вкладку из игры. Закройте её вручную — прогресс сохранён.', 'info'), 300); });
        $('#seedRnd').addEventListener('click', () => { ($('#seedIn') as HTMLInputElement).value = String(Math.floor(Math.random() * 1e9)); });
        $('#seedGo').addEventListener('click', () => { const v = ($('#seedIn') as HTMLInputElement).value.trim(); const seed = /^\d+$/.test(v) ? parseInt(v) % 2147483647 : hashSeed(v || 'frontier'); $('#newgame').classList.add('hidden'); this.start(seed); });
        document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => (b.closest('.modal') as HTMLElement).classList.add('hidden')));
    }
    async showMenu() {
        this.g = null; this.panel = null; this.hidePanels();
        $('#mainmenu').classList.remove('hidden'); $('#hud').classList.add('hidden');
        const last = Saves.last(); const meta = last ? (await Saves.list()).find(s => s.slot === last) : null;
        const c = $('#mainmenu').querySelector('[data-m=continue]') as HTMLButtonElement; c.disabled = !meta;
        c.querySelector('small')!.textContent = meta ? `${meta.slot === 'auto' ? 'Автосохранение' : 'Слот ' + meta.slot} · ${new Date(meta.date).toLocaleString('ru-RU')}` : 'нет сохранений';
    }
    private start(seed: number, save?: any) {
        $('#mainmenu').classList.add('hidden'); $('#hud').classList.remove('hidden'); this.hidePanels(); this.panel = null;
        this.app.startGame(seed, save);
    }
    toMenu() { this.app.toMenu(); this.showMenu(); }

    // ================================================================== game hookup
    attach(g: GameView) {
        this.g = g;
        const hb = $('#hotbar'); hb.innerHTML = '';
        for (let i = 0; i < 10; i++) {
            const d = document.createElement('div'); d.className = 'hb'; d.dataset.i = String(i);
            d.addEventListener('click', () => g.selectHotbar(i));
            d.addEventListener('contextmenu', e => { e.preventDefault(); g.hotbar[i] = g.cursorItem; this.hotbar(); this.notify(g.cursorItem ? `Ячейка ${(i + 1) % 10}: ${ITEM[g.cursorItem].name}` : `Ячейка ${(i + 1) % 10} очищена`, 'info'); });
            hb.appendChild(d);
        }
        document.querySelectorAll('[data-open]').forEach(b => (b as HTMLElement).onclick = () => this.toggle((b as HTMLElement).dataset.open as Panel));
        this.hotbar(); this.refresh();
    }
    blocking() { return this.overUI || (this.panel !== null && this.panel !== 'building'); }
    escape() {
        if ($('#newgame') && !$('#newgame').classList.contains('hidden')) return;
        if (this.panel) { this.close(); return; }
        this.open('pause');
    }
    toggle(p: Panel) { if (this.panel === p) this.close(); else this.open(p); }
    open(p: Panel) {
        this.hidePanels(); this.panel = p; if (!p) return;
        if (this.g) this.g.paused = p === 'pause' || p === 'saves' || (p === 'settings' && this.g !== null);
        const el = $('#p-' + p); el.classList.remove('hidden');
        this.renderPanel();
    }
    close() { this.hidePanels(); this.panel = null; this.building = null; if (this.g) this.g.paused = false; }
    private hidePanels() { document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); }
    toggleMap() { this.bigMap = !this.bigMap; $('#minimap').classList.toggle('big', this.bigMap); const c = $('#mmc') as HTMLCanvasElement; c.width = c.height = this.bigMap ? 420 : 190; }

    // ================================================================== frame
    frame(dt: number, mine: { progress: number; label: string } | null) {
        const g = this.g; if (!g) return;
        this.refreshT -= dt; this.mapT -= dt;
        if (this.refreshT <= 0) { this.refreshT = 0.25; this.top(); this.hotbar(); this.queue(); if (this.panel === 'building' || this.panel === 'energy' || this.panel === 'stats' || this.panel === 'research' || this.panel === 'inventory') this.renderPanel(true); }
        if (this.mapT <= 0) { this.mapT = 0.4; this.minimap(); }
        const hp = g.world.player.hp / g.world.player.max; ($('#hpbar i') as HTMLElement).style.width = hp * 100 + '%'; $('#hpbar b').textContent = `${Math.ceil(g.world.player.hp)} / ${g.world.player.max}${g.player.armor ? ' · броня' : ''}`;
        { const P = g.player as any; ($('#shbar i') as HTMLElement).style.width = (P.shield / P.shieldMax * 100) + '%'; $('#shbar b').textContent = `Щит ${Math.ceil(P.shield)} / ${P.shieldMax}`; }
        const ml = $('#minelabel'); if (mine) { ml.classList.remove('hidden'); ml.textContent = mine.label; } else ml.classList.add('hidden');
        const cur = $('#cursorinfo'); if (g.cursorItem) { cur.classList.remove('hidden'); cur.innerHTML = `${ico(g.cursorItem, g.player.inv.count(g.cursorItem))}<span>${ITEM[g.cursorItem].name}<small>R — повернуть · Q — убрать · ПКМ по ячейке панели — закрепить</small></span>`; } else cur.classList.add('hidden');
    }
    private spBound = false;
    /** Dynamic objective list: the next three goals with progress, plus the hive evolution gauge. */
    private objectives() {
        const g = this.g!, W = g.world; const has = (k: string) => [...W.ents].some(e => e.def.id === k);
        let cap = 0; for (const n of (W as any).nets?.values?.() || []) cap += n.cap || 0;
        const tech = (id: string) => W.research.done.has(id);
        const list: [string, boolean, string?][] = [
            ['Построить электрогенератор', has('generator')],
            ['Запустить лабораторию', has('lab')],
            ['Поставить 4 турели', [...W.ents].filter(e => e.kind === 'turret').length >= 4, `${[...W.ents].filter(e => e.kind === 'turret').length}/4`],
            ['Отбить 3 волны', W.waves >= 3, `${Math.min(W.waves, 3)}/3`],
            ['Исследовать лазерные турели', tech('laser')],
            ['Исследовать ракетное оружие', tech('rockets')],
            ['Накрыть базу энергощитом', has('shield-gen')],
            ['Отбить 10 волн', W.waves >= 10, `${Math.min(W.waves, 10)}/10`],
            ['Уничтожить 5 гнёзд', W.deadNests.size >= 5, `${Math.min(W.deadNests.size, 5)}/5`],
            ['Запустить ракету', !!(W as any).launched]
        ];
        void cap;
        const open = list.filter(x => !x[1]).slice(0, 3), done = list.filter(x => x[1]).length;
        $('#objectives ul').innerHTML = open.map(([t, , p]) => `<li><i></i>${t}${p ? ` <small>${p}</small>` : ''}</li>`).join('') + `<li class="dim">Выполнено: ${done}/${list.length}</li>`;
        const evo = W.evo, nxt = Math.round(Math.max(0, W.attackT));
        $('#threat').innerHTML = `<div class="row"><span>Эволюция улья</span><b>${Math.round(evo * 100)}%</b></div><div class="evo"><i style="width:${evo * 100}%"></i></div><div class="row dim"><span>След. волна</span><b>${Math.floor(nxt / 60)}:${String(nxt % 60).padStart(2, '0')}</b></div>`;
    }
    private drawPortrait() {
        const c = $('#portrait') as HTMLCanvasElement, g = c.getContext('2d')!;
        const bg = g.createLinearGradient(0, 0, 0, 72); bg.addColorStop(0, '#2a3a4a'); bg.addColorStop(1, '#10161e'); g.fillStyle = bg; g.fillRect(0, 0, 72, 72);
        g.fillStyle = '#3a3f46'; g.beginPath(); g.ellipse(36, 70, 30, 18, 0, 0, 7); g.fill();
        g.fillStyle = '#e0a63a'; g.beginPath(); g.ellipse(36, 58, 24, 12, 0, Math.PI, 0); g.fill();
        const hg = g.createRadialGradient(30, 26, 4, 36, 34, 24); hg.addColorStop(0, '#f2c24a'); hg.addColorStop(1, '#a8781a'); g.fillStyle = hg; g.beginPath(); g.arc(36, 34, 21, 0, 7); g.fill();
        const vg = g.createLinearGradient(20, 26, 52, 44); vg.addColorStop(0, '#9ae8ff'); vg.addColorStop(0.5, '#1a4a6a'); vg.addColorStop(1, '#0a1a2a'); g.fillStyle = vg; g.beginPath(); g.ellipse(36, 36, 15, 9, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(30, 33, 5, 2, -0.3, 0, 7); g.fill();
        g.fillStyle = '#5a5f66'; g.fillRect(53, 22, 5, 14); g.fillStyle = '#ff4a3a'; g.fillRect(54, 18, 3, 4);
    }
    refresh() { this.top(); this.hotbar(); if (this.panel) this.renderPanel(true); }
    crafted(_id: string) { this.refresh(); }
    hurtFlash() { const f = $('#hurt'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
    notify(text: string, kind: 'info' | 'warn' | 'good' | 'bad' = 'info') {
        const box = $('#notes'); const d = document.createElement('div'); d.className = 'note ' + kind; d.textContent = text; box.prepend(d);
        while (box.children.length > 6) box.lastElementChild!.remove();
        if (kind === 'bad' || kind === 'good') audio.play('notify');
        setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 500); }, 5000);
    }
    private tip(id: string | null) {
        const t = $('#tip'); if (!id) { t.classList.add('hidden'); return; }
        let html = '';
        if (id.startsWith('tech:')) { const tc = TECH[id.slice(5)]; html = `<h4>${tc.name}</h4><p>${tc.desc}</p><div class="cost">${Object.entries(tc.cost).map(([k, v]) => ico(k, v as number)).join('')}</div><p class="dim">${tc.unlocks.length ? 'Открывает: ' + tc.unlocks.map(u => ITEM[u]?.name || RECIPE[u]?.id).join(', ') : ''}</p>`; }
        else if (id.startsWith('rec:')) { const r = RECIPE[id.slice(4)], it = ITEM[r.out[0][0]]; html = `<h4>${it.name}${r.out[0][1] > 1 ? ' ×' + r.out[0][1] : ''}</h4><p>${it.desc}</p><div class="cost">${r.in.map(([i, n]) => ico(i, n)).join('')}<span class="dim">⏱ ${r.time} с</span></div>${this.g && !this.g.world.unlocked(r.id) ? '<p class="bad">Нужно исследование</p>' : ''}<p class="dim">ЛКМ — 1 шт · ПКМ — 5 шт · Shift+ЛКМ — 10 шт</p>`; }
        else if (ITEM[id]) { const it = ITEM[id], b = BUILDING[id]; html = `<h4>${it.name}</h4><p>${it.desc}</p><p class="dim">Стоимость: ${it.value} · Стопка: ${it.stack}${it.fuel ? ' · Топливо: ' + it.fuel + ' МДж' : ''}${b ? ` · Прочность: ${b.hp}${b.power ? ' · Энергия: ' + kw(b.power) : ''} · Размер ${b.w}×${b.h}` : ''}</p>`; }
        else html = `<p>${esc(id)}</p>`;
        t.innerHTML = html; t.classList.remove('hidden');
    }

    // ================================================================== HUD
    private top() {
        const g = this.g!, W = g.world, inv = g.player.inv;
        $('#res').innerHTML = TOP_RES.map(id => { const r = this.g!.world.perMinute(id) - this.g!.world.perMinute(id, true); return `<span class="rs">${ico(id, inv.count(id))}<small class="${r >= 0 ? 'good' : 'bad'}">${r ? (r > 0 ? '+' : '') + fmt(r) + '/м' : ''}</small></span>`; }).join('');
        if (!this.spBound) { this.spBound = true; $('#speed').addEventListener('click', ev => { const b = (ev.target as HTMLElement).closest('button'); if (!b || !this.g) return; this.g.speed = +b.dataset.sp!; document.querySelectorAll('#speed button').forEach(x => x.classList.toggle('on', x === b)); }); this.drawPortrait(); }
        this.objectives();
        let sup = 0, dem = 0, cap = 0; for (const n of W.nets) { sup += n.supply; dem += n.demand; cap += n.cap; }
        const sat = dem > 0 ? sup / dem : 1;
        $('#pwr').innerHTML = `<i class="${sat < 0.6 ? 'bad' : sat < 0.99 ? 'warn' : 'ok'}"></i>${kw(dem)} / ${kw(cap)}`;
        const t = (W.time % DAY) / DAY, h = Math.floor((t * 24 + 12) % 24), mm = Math.floor((t * 24 * 60) % 60);
        $('#clock').innerHTML = `${W.daylight() > 0.4 ? '☀' : '☾'} ${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
        const r = W.research.current; $('#rmini').innerHTML = r ? `<span>${TECH[r].name}</span><i style="width:${W.research.units / W.techUnits(r) * 100}%"></i>` : '<span class="dim">Исследование не выбрано (T)</span>';
        const pcx = Math.floor(g.player.x / CHUNK), pcy = Math.floor(g.player.y / CHUNK); void pcx; void pcy;
        $('#coords').textContent = `${Math.floor(g.player.x)}, ${Math.floor(g.player.y)} · ${GROUND_NAMES[W.tile(Math.floor(g.player.x), Math.floor(g.player.y)).g]}${W.enemies.length ? ' · врагов рядом: ' + W.enemies.length : ''}`;
    }
    private hotbar() {
        const g = this.g; if (!g) return;
        document.querySelectorAll('#hotbar .hb').forEach((d, i) => {
            const id = g.hotbar[i], el = d as HTMLElement;
            el.className = 'hb' + (id && id === g.cursorItem ? ' sel' : '') + (id && !g.player.inv.count(id) ? ' empty' : '');
            el.innerHTML = `<em>${(i + 1) % 10}</em>` + (id ? `<img src="${iconUrl(id)}" data-tip="${id}"><b>${g.player.inv.count(id) || ''}</b>` : '');
        });
    }
    private queue() {
        const q = this.g!.player.queue, el = $('#cqueue');
        el.innerHTML = q.slice(0, 8).map((j, i) => `<span class="slot q" data-q="${i}" data-tip="${j.r}"><img src="${iconUrl(j.r)}"><i style="height:${i === 0 ? (1 - j.t / j.total) * 100 : 0}%"></i></span>`).join('') + (q.length > 8 ? `<span class="more">+${q.length - 8}</span>` : '');
        el.querySelectorAll('[data-q]').forEach(s => (s as HTMLElement).onclick = () => { this.g!.player.cancel(+((s as HTMLElement).dataset.q!)); this.refresh(); });
    }
    private minimap() {
        const g = this.g!, W = g.world, c = $('#mmc') as HTMLCanvasElement, ctx = c.getContext('2d')!, S = c.width, sc = this.bigMap ? 2 : 1;
        const img = ctx.createImageData(S, S), d = img.data, px = Math.floor(g.player.x), py = Math.floor(g.player.y), half = S / 2 / sc;
        const GC = [[93, 143, 62], [216, 190, 126], [60, 100, 44], [125, 123, 116], [77, 92, 56], [58, 49, 52], [230, 237, 242], [47, 111, 168], [31, 79, 134], [210, 83, 28]];
        const OC = [[0, 0, 0], [140, 160, 185], [215, 122, 54], [30, 30, 34], [185, 177, 162], [91, 220, 74], [140, 60, 170]];
        for (let y = 0; y < S; y += sc) for (let x = 0; x < S; x += sc) {
            const wx = px - half + x / sc, wy = py - half + y / sc, cx = Math.floor(wx / CHUNK), cy = Math.floor(wy / CHUNK);
            let col = [10, 11, 14];
            if (W.explored.has(ckey(cx, cy)) && W.hasChunk(cx, cy)) { const t = W.tile(Math.floor(wx), Math.floor(wy)); col = t.ore ? OC[t.ore] : GC[t.g]; if (t.decor === 1 && !t.ore) col = [40, 80, 34]; }
            for (let j = 0; j < sc; j++) for (let i = 0; i < sc; i++) { const k = ((y + j) * S + x + i) * 4; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255; }
        }
        ctx.putImageData(img, 0, 0);
        const P = (wx: number, wy: number) => [(wx - px + half) * sc, (wy - py + half) * sc];
        ctx.fillStyle = '#ffd04a'; for (const e of W.near(px, py, half * 1.5)) { const [x, y] = P(e.x, e.y); ctx.fillRect(x, y, Math.max(1, e.w * sc), Math.max(1, e.h * sc)); }
        ctx.fillStyle = '#c050ff'; for (const n of W.nests.values()) if (n.alive && W.explored.has(ckey(Math.floor(n.x / CHUNK), Math.floor(n.y / CHUNK)))) { const [x, y] = P(n.x, n.y); ctx.fillRect(x - 2, y - 2, 5, 5); }
        ctx.fillStyle = '#ff3a3a'; for (const m of W.enemies) { const [x, y] = P(m.x, m.y); ctx.fillRect(x - 1, y - 1, 3, 3); }
        ctx.fillStyle = '#fff'; ctx.fillRect(S / 2 - 2, S / 2 - 2, 5, 5);
        const view = g.cameras.main.worldView; ctx.strokeStyle = 'rgba(255,255,255,.5)'; const [vx, vy] = P(view.x / 32, view.y / 32); ctx.strokeRect(vx, vy, view.width / 32 * sc, view.height / 32 * sc);
    }

    // ================================================================== panels
    openBuilding(e: Ent) { this.building = e; this.open('building'); }
    closeBuildingIf(e: Ent) { if (this.building === e) this.close(); }
    private renderPanel(soft = false) {
        const g = this.g;
        switch (this.panel) {
            case 'inventory': if (g) this.renderInventory(soft); break;
            case 'research': if (g) this.renderResearch(soft); break;
            case 'stats': if (g) this.renderStats(); break;
            case 'energy': if (g) this.renderEnergy(); break;
            case 'building': if (g && this.building) this.renderBuilding(); break;
            case 'settings': this.renderSettings(); break;
            case 'pause': this.renderPause(); break;
            case 'saves': this.renderSaves(); break;
        }
    }
    private renderInventory(soft: boolean) {
        const g = this.g!, P = g.player, W = g.world;
        const inv = P.inv.list().sort((a, b) => ITEMS.indexOf(ITEM[a[0]]) - ITEMS.indexOf(ITEM[b[0]]));
        const used = P.inv.stacks();
        const invHtml = `<div class="inv-head">Инвентарь <span class="dim">${used} / ${P.inv.slots} ячеек</span></div><div class="grid">${inv.map(([id, n]) => ico(id, n, BUILDING[id] ? 'bld' : '')).join('')}</div>`;
        const tab = CRAFT_TABS[this.craftTab];
        const recs = RECIPES.filter(r => r.hand && tab[1].includes(ITEM[r.out[0][0]].cat));
        const can = (id: string) => { const r = RECIPE[id]; return r.in.every(([i, n]) => P.inv.count(i) >= n); };
        const craftHtml = `<div class="tabs">${CRAFT_TABS.map((t, i) => `<button class="${i === this.craftTab ? 'on' : ''}" data-ct="${i}">${t[0]}</button>`).join('')}</div>
            <div class="grid recipes">${recs.map(r => { const lock = !W.unlocked(r.id); return `<span class="slot rec ${lock ? 'locked' : can(r.id) ? 'ok' : 'miss'}" data-r="${r.id}" data-tip="rec:${r.id}"><img src="${iconUrl(r.out[0][0])}">${lock ? '<b>🔒</b>' : ''}</span>`; }).join('')}</div>
            <div class="dim small">Недостающие компоненты создаются автоматически, если хватает сырья.</div>`;
        const left = $('#p-inventory .left'), right = $('#p-inventory .right');
        left.innerHTML = invHtml;
        if (!soft || !right.innerHTML) right.innerHTML = craftHtml; else { right.querySelectorAll('.rec').forEach(s => { const id = (s as HTMLElement).dataset.r!; if (!s.classList.contains('locked')) { s.classList.toggle('ok', can(id)); s.classList.toggle('miss', !can(id)); } }); }
        left.querySelectorAll('.slot.bld').forEach(s => (s as HTMLElement).onclick = () => { g.cursorItem = (s as HTMLElement).dataset.tip!; this.close(); });
        left.querySelectorAll('.slot').forEach(s => (s as HTMLElement).oncontextmenu = e => { e.preventDefault(); const id = (s as HTMLElement).dataset.tip!; if (id === 'drone') g.player.deployDrone(); });
        right.querySelectorAll('[data-ct]').forEach(b => (b as HTMLElement).onclick = () => { this.craftTab = +(b as HTMLElement).dataset.ct!; right.innerHTML = ''; this.renderInventory(false); });
        right.querySelectorAll('.rec').forEach(s => {
            const el = s as HTMLElement, id = el.dataset.r!;
            const go = (n: number) => { if (!W.unlocked(id)) { this.notify('Рецепт закрыт: нужно исследование', 'warn'); audio.play('error'); return; } if (g.player.craft(id, n)) { audio.play('click'); this.refresh(); } else { this.notify('Не хватает материалов', 'warn'); audio.play('error'); } };
            el.onclick = e => go(e.shiftKey ? 10 : 1); el.oncontextmenu = e => { e.preventDefault(); go(5); };
        });
    }
    private renderResearch(soft: boolean) {
        const W = this.g!.world, el = $('#p-research .body');
        const cur = W.research.current;
        const cats = [...new Set(TECHS.map(t => t.cat))];
        const head = cur ? `<div class="rcur"><img src="${iconUrl('sci-red')}"><div><b>${TECH[cur].name}</b><div class="bar"><i style="width:${W.research.units / W.techUnits(cur) * 100}%"></i></div><small>${W.research.units} / ${W.techUnits(cur)} единиц · нужны лаборатории с пакетами: ${Object.keys(TECH[cur].cost).map(k => ITEM[k].name).join(', ')}</small></div></div>` : '<div class="rcur dim">Выберите технологию. Исследование идёт в лабораториях, которые получают научные пакеты.</div>';
        if (soft && el.innerHTML) { const h = el.querySelector('.rcur'); if (h) h.outerHTML = head; return; }
        el.innerHTML = head + `<div class="tree">${cats.map(c => `<div class="tcol"><h5>${c}</h5>${TECHS.filter(t => t.cat === c).map(t => {
            const st = W.research.done.has(t.id) ? 'done' : t.id === cur ? 'cur' : W.techAvailable(t.id) ? 'avail' : 'locked';
            return `<div class="tech ${st}" data-t="${t.id}" data-tip="tech:${t.id}"><div class="ticons">${t.unlocks.slice(0, 3).map(u => `<img src="${iconUrl(ITEM[u] ? u : RECIPE[u].out[0][0])}">`).join('') || '<span class="eff">★</span>'}</div><b>${t.name}</b><div class="cost">${Object.entries(t.cost).map(([k, v]) => `<span><img src="${iconUrl(k)}">${v}</span>`).join('')}</div>${t.req.length ? `<small>после: ${t.req.map(r => TECH[r].name).join(', ')}</small>` : ''}</div>`;
        }).join('')}</div>`).join('')}</div>`;
        el.querySelectorAll('.tech.avail').forEach(d => (d as HTMLElement).onclick = () => { W.research.current = (d as HTMLElement).dataset.t!; W.research.units = 0; this.notify(`Исследуется: ${TECH[W.research.current].name}`, 'info'); el.innerHTML = ''; this.renderResearch(false); });
    }
    private renderStats() {
        const W = this.g!.world;
        const ids = ITEMS.map(i => i.id).filter(id => W.perMinute(id) || W.perMinute(id, true));
        const counts = new Map<string, number>(); for (const e of W.ents) counts.set(e.def.id, (counts.get(e.def.id) || 0) + 1);
        $('#p-stats .body').innerHTML = `<div class="cols"><div><h5>Производство и потребление за минуту</h5><table class="tbl"><tr><th></th><th>Предмет</th><th>Произведено</th><th>Потреблено</th></tr>${ids.map(id => `<tr><td>${ico(id)}</td><td>${ITEM[id].name}</td><td class="good">${fmt(W.perMinute(id))}</td><td class="bad">${fmt(W.perMinute(id, true))}</td></tr>`).join('') || '<tr><td colspan="4" class="dim">Пока ничего не производится</td></tr>'}</table></div>
            <div><h5>Постройки</h5><div class="grid">${[...counts].map(([id, n]) => ico(id, n)).join('') || '<span class="dim">Нет построек</span>'}</div>
            <h5>Обстановка</h5><p>Исследовано технологий: <b>${W.research.done.size} / ${TECHS.length}</b><br>Разведано участков: <b>${W.explored.size}</b><br>Угроза завода: <b>${W.threat()}</b><br>Волн атак отбито: <b>${W.waves}</b><br>До следующей атаки: <b>~${Math.max(0, Math.round(W.attackT))} с</b><br>Время в игре: <b>${Math.floor(W.playTime / 60)} мин</b></p></div></div>`;
    }
    private renderEnergy() {
        const W = this.g!.world;
        $('#p-energy .body').innerHTML = W.nets.length ? W.nets.map(n => {
            const cnt = (l: Ent[]) => { const m = new Map<string, number>(); for (const e of l) m.set(e.def.id, (m.get(e.def.id) || 0) + 1); return [...m].map(([id, k]) => ico(id, k)).join(''); };
            return `<div class="net"><h5>Сеть №${n.id + 1} <span class="dim">· столбов: ${n.poles.length}</span></h5>
            <div class="row"><span>Потребление</span><b>${kw(n.demand)}</b><span>Доступно</span><b>${kw(n.cap)}</b><span>Обеспечение</span><b class="${n.sat < 0.6 ? 'bad' : n.sat < 0.99 ? 'warn' : 'good'}">${Math.round(n.sat * 100)}%</b></div>
            <div class="bar big"><i style="width:${n.cap ? Math.min(100, n.demand / n.cap * 100) : 100}%" class="${n.sat < 0.99 ? 'warnb' : ''}"></i></div>
            ${n.chargeMax ? `<div class="row"><span>Аккумуляторы</span><b>${Math.round(n.charge / n.chargeMax * 100)}%</b></div><div class="bar"><i style="width:${n.charge / n.chargeMax * 100}%"></i></div>` : ''}
            <div class="row"><span>Генераторы:</span>${cnt(n.gens) || '<span class="bad">нет — постройте электростанцию рядом со столбом</span>'}${cnt(n.accs)}</div><div class="row"><span>Потребители:</span>${cnt(n.cons) || '<span class="dim">нет</span>'}</div></div>`;
        }).join('') : '<p class="dim">Электросетей нет. Поставьте угольную электростанцию и электрические столбы: столб питает здания в квадрате 5×5 и соединяется с другими на расстоянии до 7 клеток.</p>';
    }
    private renderBuilding() {
        const g = this.g!, W = g.world, e = this.building!, P = g.player;
        if (!W.ents.has(e)) { this.close(); return; }
        const it = ITEM[e.def.id], el = $('#p-building .body');
        const invRow = (label: string, inv: any, take: boolean) => inv ? `<div class="irow"><span>${label}</span>${inv.list().map(([i, n]: [string, number]) => ico(i, n)).join('') || '<span class="dim">пусто</span>'}${take && inv.total() ? `<button data-take="${label}">Забрать</button>` : ''}</div>` : '';
        let extra = '';
        if (e.kind === 'assembler') {
            const cat = e.def.category!, recs = RECIPES.filter(r => r.cat === cat && W.unlocked(r.id));
            extra = `<div class="irow"><span>Рецепт</span><div class="grid">${recs.map(r => `<span class="slot rec ${e.recipe === r.id ? 'sel' : ''}" data-setr="${r.id}" data-tip="rec:${r.id}"><img src="${iconUrl(r.out[0][0])}"></span>`).join('')}</div></div>`;
            if (e.recipe) extra += `<div class="irow"><span>Нужно</span>${RECIPE[e.recipe].in.map(([i, n]) => ico(i, n)).join('')}<span>→</span>${RECIPE[e.recipe].out.map(([i, n]) => ico(i, n)).join('')}<span class="dim">⏱ ${(RECIPE[e.recipe].time / e.def.speed).toFixed(1)} с</span></div>`;
        }
        if (e.kind === 'furnace') { const i = e.input!.first(); const r = i ? SMELT_BY_INPUT[i] : null; extra = r ? `<div class="irow"><span>Плавка</span>${ico(r.in[0][0], r.in[0][1])}<span>→</span>${ico(r.out[0][0], 1)}</div>` : '<div class="dim">Печь сама выбирает рецепт по загруженной руде (железо, медь, камень, железо → сталь).</div>'; }
        if (e.kind === 'lab') extra = `<div class="irow"><span>Исследование</span><b>${W.research.current ? TECH[W.research.current].name : 'не выбрано'}</b></div>`;
        if (e.kind === 'accumulator') extra = `<div class="bar"><i style="width:${e.charge / 50}%"></i></div>`;
        if (e.kind === 'belt' || e.kind === 'underground') extra = `<div class="irow"><span>На ленте</span>${e.items.map(b => ico(b.it)).join('') || '<span class="dim">пусто</span>'}</div>${e.kind === 'underground' ? `<div class="dim">${e.out ? 'Выход' : 'Вход'}${e.partner ? ' — связан' : ' — пары нет (поставьте выход в ту же сторону, до 5 клеток)'}</div>` : ''}`;
        if (e.kind === 'miner') extra = `<div class="irow"><span>Осталось руды</span><b>${fmt(e.ores.reduce((s, k) => { const x = Math.floor(k / 65536) - 32768, y = (k % 65536) - 32768; return s + W.tile(x, y).amount; }, 0))}</b><span class="dim">клеток: ${e.ores.length}</span></div>`;
        const powered = e.def.power > 0;
        el.innerHTML = `<div class="bhead">${ico(e.def.id)}<div><h4>${it.name}</h4><div class="dim">${it.desc}</div></div></div>
            <div class="row"><span>Прочность</span><div class="bar"><i style="width:${e.hp / e.def.hp * 100}%"></i></div><b>${Math.ceil(e.hp)} / ${e.def.hp}</b></div>
            <div class="row"><span>Состояние</span><b>${e.status || (e.working ? 'Работает' : 'Ожидание')}</b></div>
            ${powered ? `<div class="row"><span>Энергия</span><b class="${e.net < 0 ? 'bad' : e.sat < 0.99 ? 'warn' : 'good'}">${e.net < 0 ? 'нет подключения к сети' : `${Math.round(e.sat * 100)}% · ${kw(e.def.power)}`}</b></div>` : ''}
            ${e.def.burner || e.kind === 'generator' ? `<div class="row"><span>Топливо</span><b>${e.fuelE > 0 ? e.fuelE.toFixed(1) + ' МДж' : 'нет'}</b></div>` : ''}
            ${['furnace', 'assembler', 'lab', 'miner', 'pumpjack', 'offshore', 'radar'].includes(e.kind) ? `<div class="bar"><i style="width:${Math.min(1, e.progress) * 100}%"></i></div>` : ''}
            ${extra}
            ${invRow('Топливо', e.fuel, true)}${invRow('Вход', e.input, true)}${invRow('Выход', e.output, true)}${invRow('Патроны', e.ammo, true)}${invRow('Содержимое', e.store, true)}
            <div class="btns">${this.insertable(e).length ? '<button data-ins="1">Загрузить из инвентаря</button>' : ''}${e.def.rotatable && e.kind !== 'splitter' && e.kind !== 'underground' ? '<button data-rot="1">Повернуть</button>' : ''}<button data-del="1" class="danger">Демонтировать</button></div>`;
        el.querySelectorAll('[data-take]').forEach(b => (b as HTMLElement).onclick = () => { for (const inv of [e.fuel, e.input, e.output, e.ammo, e.store]) if (inv && ({ 'Топливо': e.fuel, 'Вход': e.input, 'Выход': e.output, 'Патроны': e.ammo, 'Содержимое': e.store } as any)[(b as HTMLElement).dataset.take!] === inv) for (const [i, n] of inv.list()) { const k = P.inv.add(i, n); inv.remove(i, k); } audio.play('pickup'); this.renderBuilding(); });
        el.querySelectorAll('[data-setr]').forEach(b => (b as HTMLElement).onclick = () => { const r = (b as HTMLElement).dataset.setr!; if (e.recipe !== r) { for (const [i, n] of e.input!.list()) P.inv.add(i, n); e.input!.clear(); e.recipe = r; e.progress = 0; } this.renderBuilding(); });
        (el.querySelector('[data-ins]') as HTMLElement | null)?.addEventListener('click', () => { let n = 0; for (const id of this.insertable(e)) n += P.insertInto(e, id, 1000); this.notify(n ? `Загружено: ${n}` : 'Нечего загрузить', n ? 'good' : 'warn'); this.renderBuilding(); });
        (el.querySelector('[data-rot]') as HTMLElement | null)?.addEventListener('click', () => { e.dir = (e.dir + 1) % 4; g.refreshView(e); });
        (el.querySelector('[data-del]') as HTMLElement | null)?.addEventListener('click', () => { for (const [i, n] of W.remove(e)) P.inv.add(i, n); audio.play('remove'); this.close(); });
    }
    private insertable(e: Ent) { const P = this.g!.player; return P.inv.list().map(([id]) => id).filter(id => e.kind !== 'belt' && this.g!.world.machineSpace(e, id) > 0); }
    private renderSettings() {
        const v = audio.vol, s = Settings.data;
        $('#p-settings .body').innerHTML = `<label class="row"><span>Общая громкость</span><input type="range" min="0" max="1" step="0.05" value="${v.master}" data-v="master"></label>
            <label class="row"><span>Музыка</span><input type="range" min="0" max="1" step="0.05" value="${v.music}" data-v="music"></label>
            <label class="row"><span>Звуки</span><input type="range" min="0" max="1" step="0.05" value="${v.sfx}" data-v="sfx"></label>
            <label class="row"><span>Автосохранение</span><select data-s="autosave">${[[0, 'Выключено'], [1, 'Каждую минуту'], [3, 'Каждые 3 мин'], [5, 'Каждые 5 мин'], [10, 'Каждые 10 мин']].map(([k, t]) => `<option value="${k}" ${s.autosave === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label class="row"><span>Графика</span><select data-s="quality">${[['ultra', 'Ультра: тени 4K, AO, свечение'], ['high', 'Высокая: тени, AO, свечение'], ['medium', 'Средняя: тени, свечение'], ['low', 'Низкая: для слабых ПК']].map(([k, t]) => `<option value="${k}" ${s.quality === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label class="row"><span>Подсказки при старте</span><input type="checkbox" data-s="hints" ${s.hints ? 'checked' : ''}></label>`;
        $('#p-settings .body').querySelectorAll('[data-v]').forEach(i => (i as HTMLInputElement).oninput = () => { (audio.vol as any)[(i as HTMLElement).dataset.v!] = +(i as HTMLInputElement).value; audio.applyVol(); });
        ($('#p-settings .body').querySelector('[data-s=autosave]') as HTMLSelectElement).onchange = e => { s.autosave = +(e.target as HTMLSelectElement).value; Settings.save(); };
        ($('#p-settings .body').querySelector('[data-s=quality]') as HTMLSelectElement).onchange = e => { s.quality = (e.target as HTMLSelectElement).value as any; Settings.save(); this.app.view?.applyQuality(); };
        ($('#p-settings .body').querySelector('[data-s=hints]') as HTMLInputElement).onchange = e => { s.hints = (e.target as HTMLInputElement).checked; Settings.save(); };
    }
    private renderPause() {
        const b = $('#p-pause .body');
        b.innerHTML = `<button data-a="resume">Продолжить</button><button data-a="save">Сохранить игру</button><button data-a="load">Загрузить игру</button><button data-a="settings">Настройки</button><button data-a="help">Управление</button><button data-a="menu" class="danger">Выйти в главное меню</button>`;
        b.querySelectorAll('[data-a]').forEach(x => (x as HTMLElement).onclick = () => {
            const a = (x as HTMLElement).dataset.a;
            if (a === 'resume') this.close(); else if (a === 'save') this.openSaves('save'); else if (a === 'load') this.openSaves('load'); else if (a === 'settings') this.open('settings'); else if (a === 'help') this.open('help');
            else if (a === 'menu') { this.g?.save('auto').then(() => this.toMenu()); }
        });
    }
    openSaves(mode: 'load' | 'save') { this.savesMode = mode; this.open('saves'); }
    private async renderSaves() {
        const list = await Saves.list(), b = $('#p-saves .body'); $('#p-saves h3').textContent = this.savesMode === 'save' ? 'Сохранить игру' : 'Загрузить игру';
        const slots = this.savesMode === 'save' ? ['1', '2', '3'] : ['auto', '1', '2', '3'];
        b.innerHTML = slots.map(sl => { const m = list.find(x => x.slot === sl) as SaveMeta | undefined; return `<div class="save"><div><b>${sl === 'auto' ? 'Автосохранение' : 'Слот ' + sl}</b><small>${m ? `${new Date(m.date).toLocaleString('ru-RU')} · сид ${m.seed} · ${Math.floor(m.playTime / 60)} мин · построек ${m.buildings} · технологий ${m.research}` : 'пусто'}</small></div>${this.savesMode === 'save' ? `<button data-save="${sl}">Сохранить</button>` : m ? `<button data-load="${sl}">Загрузить</button>` : ''}${m && sl !== 'auto' ? `<button data-delsave="${sl}" class="danger">Удалить</button>` : ''}</div>`; }).join('');
        b.querySelectorAll('[data-save]').forEach(x => (x as HTMLElement).onclick = () => this.g?.save((x as HTMLElement).dataset.save!).then(() => this.renderSaves()));
        b.querySelectorAll('[data-load]').forEach(x => (x as HTMLElement).onclick = async () => { const s = await Saves.get((x as HTMLElement).dataset.load!); if (s) { this.close(); this.start(s.data.seed, s.data); } });
        b.querySelectorAll('[data-delsave]').forEach(x => (x as HTMLElement).onclick = async () => { await Saves.del((x as HTMLElement).dataset.delsave!); this.renderSaves(); });
    }
}

void ORES; void SCIENCE;

const TEMPLATE = `
<div id="mainmenu" class="hidden">
  <div class="title"><h1>INDUSTRIAL<span>FRONTIER</span></h1><p>Автоматизируй. Расширяйся. Выживи.</p></div>
  <nav>
    <button data-m="new">Новая игра<small>случайный или свой сид</small></button>
    <button data-m="continue">Продолжить<small>—</small></button>
    <button data-m="load">Загрузить игру<small>слоты и автосохранение</small></button>
    <button data-m="settings">Настройки<small>звук, автосохранение</small></button>
    <button data-m="credits">Авторы<small>кто сделал игру</small></button>
    <button data-m="exit">Выход<small>закрыть игру</small></button>
  </nav>
  <div class="ver">v0.2 · 3D · three.js · PBR · GTAO · Bloom</div>
</div>
<div id="newgame" class="modal hidden"><div class="box"><h3>Новый мир</h3><p class="dim">Мир генерируется по сиду: одинаковый сид — одинаковая карта.</p><label class="row"><span>Сид</span><input id="seedIn"></label><div class="btns"><button id="seedRnd">Случайный</button><button id="seedGo" class="primary">Начать</button><button data-close>Отмена</button></div></div></div>
<div id="credits" class="modal hidden"><div class="box"><h3>Авторы</h3><p><b>Industrial Frontier</b> — оригинальная игра в жанре автоматизации производства.</p><p>Дизайн, код, графика, звук и музыка: Blip (ИИ-ассистент Town) по заданию Tg augram.</p><p class="dim">Вся графика и звук генерируются процедурно прямо в браузере. Рендер: three.js (MIT), PBR-материалы, текстуры земли и металла — фотоскан ambientCG (CC0). Сборка: Vite + TypeScript.</p><div class="btns"><button data-close>Закрыть</button></div></div></div>

<div id="hud" class="hidden">
  <div id="topbar"><div id="res"></div><div id="pwr" data-open="energy"></div><div id="clock"></div><div id="speed"><button data-sp="0" title="Пауза">II</button><button data-sp="1" class="on">1x</button><button data-sp="2">2x</button><button data-sp="3">3x</button></div><div id="rmini" data-open="research"></div>
    <div class="tb-btns"><button data-open="inventory">Инвентарь <kbd>E</kbd></button><button data-open="research">Исследования <kbd>T</kbd></button><button data-open="stats">Статистика <kbd>P</kbd></button><button data-open="energy">Энергия <kbd>Y</kbd></button><button data-open="pause">Меню <kbd>Esc</kbd></button></div></div>
  <div id="notes"></div>
  <div id="objectives"><h6>Задачи</h6><ul></ul><div id="threat"></div></div>
  <div id="minimap"><canvas id="mmc" width="190" height="190"></canvas><div id="coords"></div></div>
  <div id="bottom"><div id="cursorinfo" class="hidden"></div><div id="hotbar"></div></div>
  <div id="leftbot"><div id="pcard"><canvas id="portrait" width="72" height="72"></canvas><div class="bars"><div class="nm">Инженер · Пионер-7</div><div id="hpbar"><i></i><b></b></div><div id="shbar"><i></i><b></b></div></div></div><div id="cqueue"></div></div>
  <div id="minelabel" class="hidden"></div>
  <div id="hurt"></div>
  <section id="p-inventory" class="panel hidden"><header><h3>Инвентарь и производство</h3><button data-closep>×</button></header><div class="split"><div class="left"></div><div class="right"></div></div></section>
  <section id="p-research" class="panel wide hidden"><header><h3>Дерево технологий</h3><button data-closep>×</button></header><div class="body"></div></section>
  <section id="p-stats" class="panel wide hidden"><header><h3>Статистика производства</h3><button data-closep>×</button></header><div class="body"></div></section>
  <section id="p-energy" class="panel hidden"><header><h3>Энергосети</h3><button data-closep>×</button></header><div class="body"></div></section>
  <section id="p-building" class="panel side hidden"><header><h3>Здание</h3><button data-closep>×</button></header><div class="body"></div></section>
  <section id="p-pause" class="panel small hidden"><header><h3>Пауза</h3><button data-closep>×</button></header><div class="body menu"></div></section>
  <section id="p-saves" class="panel hidden"><header><h3>Сохранения</h3><button data-closep>×</button></header><div class="body"></div></section>
  <section id="p-help" class="panel hidden"><header><h3>Управление</h3><button data-closep>×</button></header><div class="body help">
    <p><kbd>W A S D</kbd> ходить · <kbd>ЛКМ</kbd> строить / открыть здание · зажать <kbd>ПКМ</kbd> добыть руду, срубить дерево, разобрать здание</p>
    <p><kbd>1–0</kbd> панель быстрого строительства (ПКМ по ячейке — закрепить предмет) · <kbd>R</kbd> повернуть · <kbd>Q</kbd> убрать предмет / взять образец здания</p>
    <p><kbd>E</kbd> инвентарь и крафт · <kbd>T</kbd> исследования · <kbd>P</kbd> статистика · <kbd>Y</kbd> энергосети · <kbd>M</kbd> большая карта · <kbd>F</kbd> собрать предметы с лент · <kbd>G</kbd> боевой дрон</p>
    <p>Колесо мыши — масштаб · зажать колесо — двигать камеру · Shift+колесо (или Alt+ЛКМ) — вращать камеру · <kbd>Z</kbd>/<kbd>X</kbd> — поворот · <kbd>Пробел</kbd> вернуть камеру к персонажу · <kbd>Esc</kbd> меню</p>
    <h5>С чего начать</h5><p>1) Поставьте твёрдотопливные буры на уголь и железо, загрузите в них уголь. 2) Руду — в каменные печи (манипуляторами или вручную). 3) Сделайте угольную электростанцию, столбы, электрические буры и лабораторию. 4) Красные пакеты → исследования. 5) Готовьте турели: враги атакуют, когда завод растёт, а ночью — чаще.</p>
  </div></section>
</div>
<section id="p-settings" class="panel hidden"><header><h3>Настройки</h3><button data-closep>×</button></header><div class="body"></div></section>
<div id="tip" class="hidden"></div>
`;

document.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('[data-closep]'); if (b) { const ui = (window as any).__if?.ui as UI; ui?.close(); (b.closest('.panel') as HTMLElement).classList.add('hidden'); } });
