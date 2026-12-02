import Phaser from 'phaser';
import { FIGHTERS, BOSSES, BY_ID, FighterDef } from '../config/fighters';
import { ARENAS, ARENA_BY_ID } from '../config/arenas';
import { WEAPONS, SHOP_WEAPONS, GEAR, GEAR_BY_ID } from '../config/weapons';
import { ABILITIES } from '../config/abilities';
import { STORY, Line } from '../config/story';
import { DIFFS } from '../ai/ai';
import { SaveData, save, fresh, wipe, DEFAULT_KEYS } from '../save/save';
import { InputManager } from '../input/input';
import { audio } from '../audio/audio';
import { drawPortrait, Rig, canvasPen, hex } from '../characters/rig';
import { POSE } from '../animations/poses';
import { HUD, moveList } from '../ui/hud';
import type { FightCfg, FightScene } from '../scenes/FightScene';
import type { Battle } from '../combat/battle';
import { loadout, buy, equip, unequip } from '../inventory/inventory';
import { addXp, grant, ACHIEVEMENTS } from '../progression/progression';

type End = (won: boolean, b: Battle) => void;
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
/** Application flow: menus, modes (story, tournament, survival, duel, training, boss rush), meta screens and saves. */
export class App {
    root = document.getElementById('ui')!; input: InputManager; paused = false; hud: HUD | null = null; scene: FightScene | null = null; parries = 0; previewRAF = 0;
    constructor(public game: Phaser.Game, public s: SaveData, public existed: boolean) {
        this.input = new InputManager(s.settings.keys); audio.setVol(s.settings.music, s.settings.sfx);
        addEventListener('keydown', e => { if (e.code === 'Escape' && this.hud) this.togglePause(); });
        const unlock = () => { audio.init(); if (!this.hud) audio.music(0); removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
        addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
    }
    persist() { save(this.s); }
    touchOn() { const t = this.s.settings.touch; return t === 'on' || (t === 'auto' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)); }
    private view(html: string, cls = '') {
        cancelAnimationFrame(this.previewRAF);
        this.root.querySelectorAll('.screen').forEach(e => e.remove());
        const d = document.createElement('div'); d.className = 'screen ' + cls; d.innerHTML = html; this.root.appendChild(d);
        d.querySelectorAll<HTMLElement>('button, .card').forEach(b => { b.addEventListener('mouseenter', () => audio.play('ui', 0.4)); b.addEventListener('click', () => audio.play('uiOk', 0.5)); });
        return d;
    }
    private on(d: HTMLElement, sel: string, fn: (el: HTMLElement) => void) { d.querySelectorAll<HTMLElement>(sel).forEach(el => el.addEventListener('click', () => fn(el))); }
    toMenuScene() { if (!this.game.scene.isActive('menu')) { this.game.scene.stop('fight'); this.game.scene.start('menu'); } }

    // ================================================================ main menu
    menu() {
        this.toMenuScene(); this.hud?.destroy(); this.hud = null; audio.music(0);
        const has = this.existed || this.s.story.chapter > 0 || this.s.story.mission > 0;
        const items: [string, string, string][] = [['new', 'NEW GAME', 'Новая игра'], ['continue', 'CONTINUE', has ? `Глава ${Math.min(this.s.story.chapter + 1, STORY.length)}` : 'Нет сохранения'], ['story', 'STORY MODE', 'Сюжет'], ['tournament', 'TOURNAMENT', 'Турнир'], ['survival', 'SURVIVAL', 'Выживание'], ['duel', 'DUEL', 'Поединок'], ['training', 'TRAINING', 'Тренировка'], ['bossrush', 'BOSS RUSH', 'Все боссы подряд'], ['characters', 'CHARACTERS', 'Бойцы'], ['armory', 'ARMORY', 'Оружейная'], ['settings', 'SETTINGS', 'Настройки']];
        const d = this.view(`<div class="logo"><div class="l1">SHADOW LEGENDS</div><div class="l2">THE DARK ARENA</div></div>
          <nav class="mm">${items.map(([id, t, s]) => `<button data-go="${id}" ${id === 'continue' && !has ? 'disabled' : ''}><span>${t}</span><small>${s}</small></button>`).join('')}</nav>
          <div class="wallet">◆ ${this.s.coins}</div><div class="ver">v0.1 · оригинальная игра · управление: A/D W S · J K L · U · SHIFT · I</div>`, 'menu');
        this.on(d, '[data-go]', b => (this as any)['go_' + b.dataset.go]());
    }
    go_new() { if (this.existed && !confirm('Начать новую игру? Весь прогресс будет сброшен.')) return; this.s = fresh(); this.existed = true; this.input.map = this.s.settings.keys; this.persist(); this.storyChapter(0); }
    go_continue() { this.storyChapter(Math.min(this.s.story.chapter, STORY.length - 1)); }
    go_story() { this.storyMenu(); } go_tournament() { this.pick('Турнир: выбери бойца', id => this.tournament(id)); } go_survival() { this.pick('Выживание: выбери бойца', id => this.survival(id, 1, 1)); }
    go_duel() { this.duelSetup(); } go_training() { this.pick('Тренировка: выбери бойца', id => this.training(id)); } go_bossrush() { this.pick('Boss Rush: выбери бойца', id => this.bossRush(id, 0, 1)); }
    go_characters() { this.characters(); } go_armory() { this.armory(this.s.lastFighter); } go_settings() { this.settings(); }

    // ================================================================ fighter picker
    pick(title: string, cb: (id: string) => void, back = () => this.menu()) {
        let sel = this.s.unlocked.includes(this.s.lastFighter) ? this.s.lastFighter : 'shadow';
        const d = this.view(`<h2 class="ttl">${title}</h2><div class="sel"><div class="grid">${FIGHTERS.map(f => `<div class="card ${this.s.unlocked.includes(f.id) ? '' : 'locked'}" data-id="${f.id}"><canvas width="110" height="110"></canvas><b>${f.name}</b></div>`).join('')}</div><div class="info"></div></div><div class="foot"><button data-a="back">Назад</button><button class="pri" data-a="ok">В БОЙ</button></div>`);
        d.querySelectorAll<HTMLElement>('.card').forEach(c => drawPortrait(c.querySelector('canvas')!, BY_ID[c.dataset.id!], loadout(this.s, c.dataset.id!).gear));
        const show = () => { d.querySelectorAll('.card').forEach(c => c.classList.toggle('on', (c as HTMLElement).dataset.id === sel)); d.querySelector('.info')!.innerHTML = this.infoHtml(BY_ID[sel]); };
        this.on(d, '.card', c => { if (c.classList.contains('locked')) return; sel = c.dataset.id!; show(); });
        this.on(d, '[data-a=back]', () => back()); this.on(d, '[data-a=ok]', () => { this.s.lastFighter = sel; this.persist(); cb(sel); }); show();
    }
    infoHtml(f: FighterDef) {
        const L = loadout(this.s, f.id), A = ABILITIES[f.ability], bar = (n: string, v: number) => `<div class="st"><span>${n}</span><i style="width:${Math.min(100, v * 70)}%"></i></div>`;
        return `<h3 style="color:${f.color}">${f.name}</h3><div class="sub">${f.title} · ${f.style}</div>${bar('Здоровье', f.hp / 1000)}${bar('Сила', f.power)}${bar('Скорость', f.speed)}${bar('Защита', f.defense)}
          <p>${esc(f.bio)}</p><div class="kv"><b>Оружие:</b> ${WEAPONS[L.weapon as keyof typeof WEAPONS].name} · <b>Уровень:</b> ${L.level}</div><div class="kv"><b>${A.name}:</b> ${A.desc}</div>${f.ability2 ? `<div class="kv"><b>${ABILITIES[f.ability2].name} (S+I):</b> ${ABILITIES[f.ability2].desc}</div>` : ''}${f.combos.length ? `<div class="kv"><b>Комбо:</b> ${f.combos.map(c => `<kbd>${c}</kbd>`).join(' ')}</div>` : ''}`;
    }

    // ================================================================ fight runner
    fight(cfg: Partial<FightCfg> & { p: string; o: string; arena: string; diff: number }, onEnd: End, label?: string) {
        this.root.querySelectorAll('.screen').forEach(e => e.remove()); cancelAnimationFrame(this.previewRAF);
        const full: FightCfg = { pl: loadout(this.s, cfg.p), ol: BY_ID[cfg.o].boss ? { level: 1 } : { level: 1 + cfg.diff * 2 }, opts: {}, ...cfg, label } as FightCfg;
        this.parries = 0; this.paused = false;
        const app = this;
        this.game.scene.stop('menu'); this.game.scene.stop('fight');
        this.game.scene.start('fight', { cfg: full, hooks: {
            input: () => app.input.read(), paused: () => app.paused, fx: app.s.settings.fx, shake: app.s.settings.shake,
            hud(b: Battle, s: FightScene) { if (!app.hud) { app.scene = s; app.hud = new HUD(app.root, b, { touch: app.touchOn(), training: !!full.opts.training, label, onPause: () => app.togglePause(), onDummy: m => { s.dummyMode = m as any; } }); if (app.touchOn()) app.input.buildTouch(app.hud.el.querySelector('.touch')!); } app.hud.update(b, s); },
            event(e: any) { const h = app.hud; if (!h) return; if (e.t === 'text') h.text(e.s, e.v); else if (e.t === 'round') h.banner(`РАУНД ${e.v}`, 'round'); else if (e.t === 'fight') h.banner('БОЙ!', 'fight'); else if (e.t === 'ko') h.banner('K.O.', 'ko'); else if (e.t === 'timeup') h.banner('ВРЕМЯ!', 'ko'); else if (e.t === 'parry' && e.side === 0) app.parries++; },
            end(b: Battle) { app.hud?.destroy(); app.hud = null; app.input.clearTouch(); onEnd(b.winner === 0, b); }
        } });
    }
    togglePause() {
        if (!this.hud) return; this.paused = !this.paused;
        if (!this.paused) { this.root.querySelector('.pausem')?.remove(); return; }
        const d = document.createElement('div'); d.className = 'screen pausem'; d.innerHTML = `<div class="box"><h2>ПАУЗА</h2><button data-a="r" class="pri">Продолжить</button><button data-a="q">Выйти в меню</button><div class="ml">${moveList(this.scene?.b.f[0].d.combos || [])}</div></div>`;
        this.root.appendChild(d); this.on(d, '[data-a=r]', () => this.togglePause()); this.on(d, '[data-a=q]', () => { this.paused = false; this.hud?.destroy(); this.hud = null; this.menu(); });
    }
    /** Rewards, XP, achievements after every fight. */
    reward(won: boolean, b: Battle, base: number) {
        const id = b.f[0].d.id, combo = b.maxCombo[0], coins = won ? Math.round(base + combo * 10 + (b.perfectRound ? 100 : 0)) : 25;
        this.s.coins += coins; const up = addXp(this.s, id, won ? 120 + combo * 10 : 40);
        if (won) this.s.stats.wins++; else this.s.stats.losses++; this.s.stats.bestCombo = Math.max(this.s.stats.bestCombo, combo);
        const got = [won && grant(this.s, 'first_win'), combo >= 5 && grant(this.s, 'combo5'), combo >= 10 && grant(this.s, 'combo10'), won && b.perfectRound && grant(this.s, 'perfect'), this.s.weapons.length >= 5 && grant(this.s, 'collector')];
        (this.s as any).parries = ((this.s as any).parries || 0) + this.parries; if ((this.s as any).parries >= 10) got.push(grant(this.s, 'parry10'));
        const bossAch: Record<string, string> = { b_iron: 'boss_iron', b_demon: 'boss_demon', b_void: 'boss_void', b_reaper: 'boss_reaper', b_king: 'boss_king' };
        if (won && bossAch[b.f[1].d.id]) got.push(grant(this.s, bossAch[b.f[1].d.id]));
        this.persist(); audio.play('coin');
        return { coins, up, combo, ach: got.filter(Boolean) as { name: string; reward: number }[] };
    }
    results(won: boolean, b: Battle, r: ReturnType<App['reward']>, buttons: [string, string, () => void][]) {
        this.toMenuScene();
        const d = this.view(`<div class="res ${won ? 'win' : 'lose'}"><h1>${won ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</h1><div class="vs">${b.f[0].d.name} <i>vs</i> ${b.f[1].d.name}</div>
          <div class="rs"><div><b>${r.combo}</b><small>лучшее комбо</small></div><div><b>+${r.coins}</b><small>монет</small></div><div><b>${this.s.levels[b.f[0].d.id]?.lvl || 1}</b><small>уровень${r.up ? ' ↑' : ''}</small></div></div>
          ${r.ach.map(a => `<div class="ach">Достижение: <b>${a.name}</b> +${a.reward}</div>`).join('')}
          <div class="foot">${buttons.map(([k, t], i) => `<button data-i="${i}" class="${i === 0 ? 'pri' : ''}">${t}</button>`).join('')}</div></div>`);
        this.on(d, '[data-i]', el => buttons[+el.dataset.i!][2]()); audio.music(0);
    }

    // ================================================================ dialogs & cutscenes
    dialog(lines: Line[], done: () => void) {
        if (!lines.length) return done(); let i = 0, timer = 0;
        const d = this.view(`<div class="lb top"></div><div class="lb bot"></div><div class="dlg"><canvas width="160" height="160"></canvas><div class="tx"><b></b><p></p><small>Нажмите, чтобы продолжить · <a data-skip>Пропустить</a></small></div></div>`, 'cut');
        const show = () => { const L = lines[i], f = BY_ID[L.who], cv = d.querySelector('canvas')!; if (f) { drawPortrait(cv, f); cv.style.display = ''; } else cv.style.display = 'none'; d.querySelector('b')!.textContent = f ? `${f.name} — ${f.title}` : 'Летопись'; const p = d.querySelector('p')!; let n = 0; clearInterval(timer); timer = window.setInterval(() => { p.textContent = L.text.slice(0, ++n); if (n >= L.text.length) clearInterval(timer); }, 18); };
        const next = () => { i++; if (i >= lines.length) { clearInterval(timer); removeEventListener('keydown', key); done(); } else show(); };
        const key = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'Enter') next(); };
        d.addEventListener('click', e => { if ((e.target as HTMLElement).dataset.skip !== undefined) { i = lines.length - 1; } next(); }); addEventListener('keydown', key); show();
    }
    bossIntro(id: string, done: () => void) {
        const f = BY_ID[id]; audio.play('gong');
        const d = this.view(`<div class="lb top"></div><div class="lb bot"></div><div class="bossin"><canvas width="420" height="420"></canvas><div><div class="bt">${f.title}</div><h1 style="color:${f.color}">${f.name}</h1><p>«${esc(f.boss!.intro)}»</p><small>${f.style}</small></div></div>`, 'cut boss');
        drawPortrait(d.querySelector('canvas')!, f); let t = window.setTimeout(done, 4200); d.addEventListener('click', () => { clearTimeout(t); done(); });
    }

    // ================================================================ story
    storyMenu() {
        const d = this.view(`<h2 class="ttl">СЮЖЕТ: Врата Теней</h2><p class="lead">После пробуждения древних Врат Теней пять кланов начали войну за их силу. Пройди испытания, победи мастеров кланов и останови возвращение Короля Теней.</p>
          <div class="chapters">${STORY.map((c, i) => `<div class="card ch ${i > this.s.story.chapter ? 'locked' : ''} ${this.s.story.done.includes(c.id) ? 'done' : ''}" data-i="${i}"><small>${c.clan}</small><b>${c.title}</b><span>${c.missions.length} боя · ${ARENA_BY_ID[c.arena].name}</span>${this.s.story.done.includes(c.id) ? '<em>ПРОЙДЕНО</em>' : ''}</div>`).join('')}</div><div class="foot"><button data-a="back">Назад</button></div>`);
        this.on(d, '.ch', c => { if (!c.classList.contains('locked')) this.storyChapter(+c.dataset.i!, +c.dataset.i! !== this.s.story.chapter); }); this.on(d, '[data-a=back]', () => this.menu());
    }
    storyChapter(ci: number, replay = false) {
        const ch = STORY[ci]; let m = replay || ci !== this.s.story.chapter ? 0 : this.s.story.mission;
        if (this.s.story.done.includes(ch.id) && !replay && ci === this.s.story.chapter && ci === STORY.length - 1 && m === 0) m = 0;
        const hero = this.s.lastFighter && this.s.unlocked.includes(this.s.lastFighter) ? this.s.lastFighter : 'shadow';
        const run = () => {
            if (m >= ch.missions.length) {
                return this.dialog(ch.outro, () => {
                    if (!this.s.story.done.includes(ch.id)) this.s.story.done.push(ch.id);
                    for (const u of ch.unlock || []) if (!this.s.unlocked.includes(u)) this.s.unlocked.push(u);
                    if (ci === this.s.story.chapter) { this.s.story.chapter = Math.min(STORY.length, ci + 1); this.s.story.mission = 0; }
                    this.persist(); this.chapterDone(ch.title, ch.unlock || []);
                });
            }
            const M = ch.missions[m], boss = !!BY_ID[M.opp].boss;
            const go = () => this.fight({ p: hero, o: M.opp, arena: M.arena, diff: Math.min(4, M.diff + Math.max(0, this.s.settings.diff - 1)), opts: { roundsToWin: boss ? 1 : 2 } }, (won, b) => {
                const r = this.reward(won, b, M.reward);
                if (won) { m++; if (ci === this.s.story.chapter) { this.s.story.mission = m; this.persist(); } this.results(true, b, r, [['Дальше', '', run], ['В меню', '', () => this.menu()]]); }
                else this.results(false, b, r, [['Ещё раз', '', go], ['В меню', '', () => this.menu()]]);
            }, `${ch.title} · бой ${m + 1}/${ch.missions.length}`);
            this.dialog(M.intro || [], () => boss ? this.bossIntro(M.opp, go) : go());
        };
        if (m === 0) this.dialog(ch.intro, run); else run();
    }
    chapterDone(title: string, unlock: string[]) {
        const d = this.view(`<div class="res win"><h1>ГЛАВА ПРОЙДЕНА</h1><div class="vs">${title}</div>${unlock.map(u => `<div class="ach">Открыт боец: <b>${BY_ID[u].name}</b></div>`).join('')}<div class="foot"><button class="pri" data-a="n">${this.s.story.chapter < STORY.length ? 'Следующая глава' : 'Финал'}</button><button data-a="m">В меню</button></div></div>`);
        this.on(d, '[data-a=n]', () => this.s.story.chapter < STORY.length ? this.storyChapter(this.s.story.chapter) : this.credits()); this.on(d, '[data-a=m]', () => this.menu());
    }
    credits() { const d = this.view(`<div class="res win"><h1>ВРАТА ЗАКРЫТЫ</h1><p class="lead">Сюжет пройден. Король Теней открыт как играбельный боец. Спасибо за игру!</p><p class="dim">SHADOW LEGENDS: THE DARK ARENA — оригинальная игра. Код, графика, анимации, звук и музыка генерируются процедурно. Сделано Blip (ИИ-ассистент Town) для Tg augram.</p><div class="foot"><button class="pri" data-a="m">В меню</button></div></div>`); this.on(d, '[data-a=m]', () => this.menu()); }

    // ================================================================ tournament / survival / boss rush / duel / training
    tournament(p: string) {
        const pool = FIGHTERS.filter(f => f.id !== p).map(f => f.id).sort(() => Math.random() - 0.5).slice(0, 4), arenas = ARENAS.map(a => a.id).sort(() => Math.random() - 0.5);
        let i = 0; const base = this.s.settings.diff;
        const bracket = () => {
            const d = this.view(`<h2 class="ttl">ТУРНИР</h2><div class="bracket">${pool.map((o, k) => `<div class="card br ${k < i ? 'done' : k === i ? 'on' : ''}"><canvas width="90" height="90"></canvas><b>${BY_ID[o].name}</b><small>${['Отборочный', 'Четвертьфинал', 'Полуфинал', 'ФИНАЛ'][k]} · ${DIFFS[Math.min(4, base + Math.floor(k / 2))].name}</small></div>`).join('')}</div><div class="foot"><button data-a="back">Сдаться</button><button class="pri" data-a="go">Бой ${i + 1}/4</button></div>`);
            d.querySelectorAll('canvas').forEach((c, k) => drawPortrait(c as HTMLCanvasElement, BY_ID[pool[k]]));
            this.on(d, '[data-a=back]', () => this.menu()); this.on(d, '[data-a=go]', go);
        };
        const go = () => this.fight({ p, o: pool[i], arena: arenas[i], diff: Math.min(4, base + Math.floor(i / 2)) }, (won, b) => {
            const r = this.reward(won, b, 150 + i * 60);
            if (!won) return this.results(false, b, r, [['Новый турнир', '', () => this.tournament(p)], ['В меню', '', () => this.menu()]]);
            i++; if (i >= 4) { this.s.stats.tournaments++; this.s.coins += 800; const a = grant(this.s, 'tournament'); if (a) r.ach.push(a); this.persist(); return this.results(true, b, { ...r, coins: r.coins + 800 }, [['ЧЕМПИОН! В меню', '', () => this.menu()]]); }
            this.results(true, b, r, [['К сетке', '', bracket]]);
        }, `Турнир · бой ${i + 1}/4`);
        bracket();
    }
    survival(p: string, wave: number, hp: number) {
        const opp = FIGHTERS.filter(f => f.id !== p)[Math.floor(Math.random() * (FIGHTERS.length - 1))].id, arena = ARENAS[wave % ARENAS.length].id;
        this.fight({ p, o: opp, arena, diff: Math.min(4, Math.floor((wave - 1) / 3)), hp0: hp, opts: { survival: true } }, (won, b) => {
            const r = this.reward(won, b, 60 + wave * 20);
            if (won) { const left = Math.min(1, b.f[0].hp / b.f[0].maxHp + 0.25); if (wave >= 10) { const a = grant(this.s, 'survival10'); if (a) r.ach.push(a); } this.s.stats.survivalBest = Math.max(this.s.stats.survivalBest, wave); this.persist(); this.results(true, b, r, [[`Волна ${wave + 1}`, '', () => this.survival(p, wave + 1, left)], ['Закончить', '', () => this.menu()]]); }
            else this.results(false, b, r, [[`Рекорд: ${Math.max(this.s.stats.survivalBest, wave - 1)} волн · заново`, '', () => this.survival(p, 1, 1)], ['В меню', '', () => this.menu()]]);
        }, `Выживание · волна ${wave}`);
    }
    bossRush(p: string, i: number, hp: number) {
        const B = BOSSES[i]; const go = () => this.fight({ p, o: B.id, arena: B.boss!.arena, diff: Math.min(4, 2 + Math.floor(i / 2)), hp0: hp, opts: { roundsToWin: 1 } }, (won, b) => {
            const r = this.reward(won, b, 250 + i * 100);
            if (!won) return this.results(false, b, r, [['Заново', '', () => this.bossRush(p, 0, 1)], ['В меню', '', () => this.menu()]]);
            if (i + 1 >= BOSSES.length) return this.results(true, b, r, [['Все боссы повержены! В меню', '', () => this.menu()]]);
            this.results(true, b, r, [[`Следующий: ${BOSSES[i + 1].name}`, '', () => this.bossRush(p, i + 1, Math.min(1, b.f[0].hp / b.f[0].maxHp + 0.35))]]);
        }, `Boss Rush ${i + 1}/5`);
        this.bossIntro(B.id, go);
    }
    duelSetup() {
        const st = { p: this.s.unlocked.includes(this.s.lastFighter) ? this.s.lastFighter : 'shadow', o: 'ronin', arena: 'moon_temple', diff: this.s.settings.diff, tod: 'day' as 'day' | 'dusk' | 'night' };
        const beaten = BOSSES.filter(b => this.s.achievements.includes({ b_iron: 'boss_iron', b_demon: 'boss_demon', b_void: 'boss_void', b_reaper: 'boss_reaper', b_king: 'boss_king' }[b.id]!));
        const opps = [...FIGHTERS, ...beaten];
        const d = this.view(`<h2 class="ttl">ПОЕДИНОК</h2><div class="duel">
          <label>Ваш боец<select data-k="p">${FIGHTERS.filter(f => this.s.unlocked.includes(f.id)).map(f => `<option value="${f.id}">${f.name}</option>`).join('')}</select></label>
          <label>Противник<select data-k="o">${opps.map(f => `<option value="${f.id}">${f.name}${f.boss ? ' (босс)' : ''}</option>`).join('')}</select></label>
          <label>Арена<select data-k="arena">${ARENAS.map(a => `<option value="${a.id}">${a.name} — ${a.desc}</option>`).join('')}</select></label>
          <label>Сложность<select data-k="diff">${DIFFS.map((x, i) => `<option value="${i}">${x.name}</option>`).join('')}</select></label>
          <label>Время суток<select data-k="tod"><option value="day">День</option><option value="dusk">Закат</option><option value="night">Ночь</option></select><small>для Cherry Garden, Ancient Bridge, Bamboo Forest</small></label>
          <div class="pv"><canvas width="200" height="200"></canvas><span>VS</span><canvas width="200" height="200"></canvas></div></div><div class="foot"><button data-a="back">Назад</button><button class="pri" data-a="go">В БОЙ</button></div>`);
        const sync = () => { const c = d.querySelectorAll<HTMLCanvasElement>('.pv canvas'); drawPortrait(c[0], BY_ID[st.p], loadout(this.s, st.p).gear); drawPortrait(c[1], BY_ID[st.o]); c[1].style.transform = 'scaleX(-1)'; };
        d.querySelectorAll<HTMLSelectElement>('select').forEach(s => { s.value = String((st as any)[s.dataset.k!]); s.addEventListener('change', () => { (st as any)[s.dataset.k!] = s.dataset.k === 'diff' ? +s.value : s.value; sync(); }); });
        sync(); this.on(d, '[data-a=back]', () => this.menu());
        const go = () => this.fight({ p: st.p, o: st.o, arena: st.arena, diff: st.diff, tod: st.tod, opts: { roundsToWin: BY_ID[st.o].boss ? 1 : 2 } }, (won, b) => { const r = this.reward(won, b, 120 + st.diff * 50); this.results(won, b, r, [['Реванш', '', go], ['Настроить', '', () => this.duelSetup()], ['В меню', '', () => this.menu()]]); }, 'Поединок');
        this.on(d, '[data-a=go]', () => { this.s.lastFighter = st.p; go(); });
    }
    training(p: string) {
        this.fight({ p, o: 'ronin', arena: 'bamboo_forest', diff: 1, opts: { training: true, roundsToWin: 99 } }, () => this.menu(), 'Тренировка · Esc — выход');
    }

    // ================================================================ characters & achievements
    characters(tab: 'f' | 'a' = 'f') {
        const beaten = (id: string) => this.s.achievements.includes(({ b_iron: 'boss_iron', b_demon: 'boss_demon', b_void: 'boss_void', b_reaper: 'boss_reaper', b_king: 'boss_king' } as any)[id]);
        const all = [...FIGHTERS, ...BOSSES]; let sel = 'shadow';
        const d = this.view(`<h2 class="ttl">БОЙЦЫ</h2><div class="tabs"><button data-t="f" class="${tab === 'f' ? 'on' : ''}">Бойцы и боссы</button><button data-t="a" class="${tab === 'a' ? 'on' : ''}">Достижения (${this.s.achievements.length}/${ACHIEVEMENTS.length})</button></div>
          ${tab === 'f' ? `<div class="sel"><div class="grid">${all.map(f => { const known = !f.boss || beaten(f.id); return `<div class="card ${this.s.unlocked.includes(f.id) ? '' : 'locked'} ${known ? '' : 'unknown'}" data-id="${f.id}"><canvas width="110" height="110"></canvas><b>${known ? f.name : '???'}</b>${f.boss ? '<em>БОСС</em>' : ''}</div>`; }).join('')}</div><div class="info"></div></div>`
            : `<div class="achs">${ACHIEVEMENTS.map(a => `<div class="card ac ${this.s.achievements.includes(a.id) ? 'done' : ''}"><b>${a.name}</b><span>${a.desc}</span><small>+${a.reward} ◆</small></div>`).join('')}</div><div class="stats">Побед: ${this.s.stats.wins} · Поражений: ${this.s.stats.losses} · Лучшее комбо: ${this.s.stats.bestCombo} · Рекорд выживания: ${this.s.stats.survivalBest} · Турниров: ${this.s.stats.tournaments}</div>`}
          <div class="foot"><span class="wallet">◆ ${this.s.coins}</span><button data-a="back">Назад</button></div>`);
        this.on(d, '[data-t]', b => this.characters(b.dataset.t as any)); this.on(d, '[data-a=back]', () => this.menu());
        if (tab === 'a') return;
        d.querySelectorAll<HTMLElement>('.card').forEach(c => { const f = BY_ID[c.dataset.id!]; drawPortrait(c.querySelector('canvas')!, f); if (c.classList.contains('unknown')) c.querySelector('canvas')!.style.filter = 'brightness(0)'; });
        const show = () => {
            const f = BY_ID[sel], known = !f.boss || beaten(f.id); d.querySelectorAll('.card').forEach(c => c.classList.toggle('on', (c as HTMLElement).dataset.id === sel));
            const info = d.querySelector('.info')!;
            if (!known) { info.innerHTML = '<h3>???</h3><p>Победите этого босса в сюжете, чтобы узнать о нём.</p>'; return; }
            const locked = !this.s.unlocked.includes(f.id) && !f.boss;
            info.innerHTML = this.infoHtml(f) + (locked ? (f.unlock === 'coins' ? `<button class="pri" data-buy>Открыть за ◆ ${f.price}</button>` : '<div class="kv dim">Открывается в сюжете.</div>') : '');
            info.querySelector('[data-buy]')?.addEventListener('click', () => { if (this.s.coins >= f.price!) { this.s.coins -= f.price!; this.s.unlocked.push(f.id); this.persist(); audio.play('coin'); this.characters('f'); } else alert('Недостаточно монет'); });
        };
        this.on(d, '.card', c => { sel = c.dataset.id!; show(); }); show();
    }

    // ================================================================ armory
    armory(fid: string) {
        if (!this.s.unlocked.includes(fid)) fid = 'shadow'; this.s.lastFighter = fid;
        const L = loadout(this.s, fid), f = BY_ID[fid];
        const slots: [string, string][] = [['armor', 'Броня'], ['helmet', 'Шлем'], ['mask', 'Маска'], ['gloves', 'Перчатки'], ['cape', 'Плащ']];
        const d = this.view(`<h2 class="ttl">ОРУЖЕЙНАЯ</h2><div class="arm">
          <div class="who">${FIGHTERS.filter(x => this.s.unlocked.includes(x.id)).map(x => `<button data-f="${x.id}" class="${x.id === fid ? 'on' : ''}">${x.name}</button>`).join('')}</div>
          <div class="prev"><canvas width="420" height="460"></canvas><div class="pn">${f.name} · ${WEAPONS[L.weapon as keyof typeof WEAPONS].name}</div></div>
          <div class="shop"><h4>Оружие</h4><div class="items">${SHOP_WEAPONS.map(w => { const W = WEAPONS[w], own = this.s.weapons.includes(w), eq = L.weapon === w; return `<div class="card it ${eq ? 'on' : ''}" data-w="${w}"><b>${W.name}</b><small>урон ×${W.dmg} · скорость ×${W.speed} · дальность +${W.reach}м</small><span>${W.desc}</span><em>${eq ? 'ЭКИПИРОВАНО' : own ? 'Экипировать' : '◆ ' + W.price}</em></div>`; }).join('')}</div>
          <h4>Экипировка</h4><div class="items">${slots.map(([sl, nm]) => GEAR.filter(g => g.slot === sl).map(g => { const own = this.s.gear.includes(g.id), eq = L.gear.includes(g.id); return `<div class="card it ${eq ? 'on' : ''}" data-g="${g.id}"><b>${g.name}</b><small>${nm} · +${g.hp} HP · защита +${Math.round(g.def * 100)}%</small><span>${g.desc}</span><em>${eq ? 'Снять' : own ? 'Надеть' : '◆ ' + g.price}</em></div>`; }).join('')).join('')}</div></div></div>
          <div class="foot"><span class="wallet">◆ ${this.s.coins}</span><button data-a="back">Назад</button></div>`);
        this.on(d, '[data-f]', b => this.armory(b.dataset.f!)); this.on(d, '[data-a=back]', () => this.menu());
        this.on(d, '[data-w]', c => { const w = c.dataset.w!; if (!this.s.weapons.includes(w)) { if (!buy(this.s, 'weapon', w)) return alert('Недостаточно монет'); audio.play('coin'); } equip(this.s, fid, 'weapon', w); this.persist(); this.armory(fid); });
        this.on(d, '[data-g]', c => { const g = c.dataset.g!; if (!this.s.gear.includes(g)) { if (!buy(this.s, 'gear', g)) return alert('Недостаточно монет'); audio.play('coin'); equip(this.s, fid, 'gear', g); } else if (L.gear.includes(g)) unequip(this.s, fid, g); else equip(this.s, fid, 'gear', g); this.persist(); this.armory(fid); });
        // animated preview: idle with a weapon flourish
        const cv = d.querySelector<HTMLCanvasElement>('.prev canvas')!, g = cv.getContext('2d')!, rig = new Rig(f, L.weapon, L.gear); let t = 0;
        const loop = () => { t++; g.clearRect(0, 0, cv.width, cv.height); const gr = g.createRadialGradient(210, 260, 10, 210, 260, 260); gr.addColorStop(0, f.look.accent + '55'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 420, 460);
            g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.ellipse(210, 430, 110, 14, 0, 0, 7); g.fill();
            const k = (Math.sin(t * 0.03) + 1) / 2, P = { ...POSE.idle }; for (const key of Object.keys(P) as (keyof typeof P)[]) (P as any)[key] = (POSE.idle as any)[key] * (1 - k * 0.3) + ((t % 400 > 300 ? POSE.jab3S : POSE.idle2) as any)[key] * k * 0.3;
            rig.render(P, 0, 0, 1, 1, true, 0, canvasPen(g), canvasPen(g), (x, y) => [210 + x * 230, 430 - y * 230], 230, { rim: hex(f.look.accent), dx: 0.7, dy: -0.7 }, { attacking: t % 400 > 300 });
            this.previewRAF = requestAnimationFrame(loop); };
        loop();
    }

    // ================================================================ settings
    settings() {
        const S = this.s.settings, names: Record<string, string> = { left: 'Влево', right: 'Вправо', up: 'Прыжок', down: 'Присед', punch: 'Удар рукой', kick: 'Удар ногой', heavy: 'Сильная атака', block: 'Блок', dash: 'Рывок', special: 'Способность' };
        const d = this.view(`<h2 class="ttl">НАСТРОЙКИ</h2><div class="set">
          <label>Музыка <input type="range" min="0" max="1" step="0.05" data-k="music" value="${S.music}"></label>
          <label>Эффекты <input type="range" min="0" max="1" step="0.05" data-k="sfx" value="${S.sfx}"></label>
          <label>Сложность по умолчанию <select data-k="diff">${DIFFS.map((x, i) => `<option value="${i}" ${i === S.diff ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>
          <label>Графика <select data-k="fx"><option value="high" ${S.fx === 'high' ? 'selected' : ''}>Высокая (bloom, лучи, искажения)</option><option value="low" ${S.fx === 'low' ? 'selected' : ''}>Низкая (для слабых телефонов)</option></select></label>
          <label>Тряска камеры <select data-k="shake"><option value="1" ${S.shake ? 'selected' : ''}>Вкл</option><option value="0" ${!S.shake ? 'selected' : ''}>Выкл</option></select></label>
          <label>Сенсорное управление <select data-k="touch"><option value="auto">Авто</option><option value="on">Всегда</option><option value="off">Выкл</option></select></label>
          <h4>Клавиши (нажмите, чтобы переназначить)</h4><div class="keys">${Object.keys(names).map(k => `<button data-key="${k}"><span>${names[k]}</span><kbd>${S.keys[k].replace('Key', '')}</kbd></button>`).join('')}</div>
          <div class="row"><button data-a="defkeys">Сбросить клавиши</button><button data-a="wipe" class="danger">Сбросить весь прогресс</button></div></div>
          <div class="foot"><button class="pri" data-a="back">Готово</button></div>`);
        (d.querySelector('[data-k=touch]') as HTMLSelectElement).value = S.touch;
        d.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-k]').forEach(el => el.addEventListener('change', () => {
            const k = el.dataset.k!; const v = el.value;
            if (k === 'music' || k === 'sfx') (S as any)[k] = +v; else if (k === 'diff') S.diff = +v; else if (k === 'shake') S.shake = v === '1'; else (S as any)[k] = v;
            audio.setVol(S.music, S.sfx); this.persist();
        }));
        this.on(d, '[data-key]', b => { b.querySelector('kbd')!.textContent = '…'; this.input.capture = code => { S.keys[b.dataset.key!] = code; this.input.map = S.keys; this.persist(); this.settings(); }; });
        this.on(d, '[data-a=defkeys]', () => { S.keys = { ...DEFAULT_KEYS }; this.input.map = S.keys; this.persist(); this.settings(); });
        this.on(d, '[data-a=wipe]', async () => { if (!confirm('Удалить весь прогресс?')) return; await wipe(); this.s = fresh(); this.existed = false; this.input.map = this.s.settings.keys; this.persist(); this.menu(); });
        this.on(d, '[data-a=back]', () => this.menu());
    }
}
