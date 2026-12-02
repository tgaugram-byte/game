import type { Battle } from '../combat/battle';
import type { FightScene } from '../scenes/FightScene';
import { drawPortrait } from '../characters/rig';
import { ABILITIES } from '../config/abilities';
import { MOVES } from '../combat/moves';
/** In-fight HUD (DOM over the canvas): portraits, health with delayed damage bar, energy, timer, round pips, combos, ability, boss bar, banners. */
export class HUD {
    el: HTMLElement; lag = [1, 1]; lastText = 0; texts: HTMLElement;
    constructor(root: HTMLElement, b: Battle, opts: { touch: boolean; training: boolean; label?: string; onPause(): void; onDummy?(m: string): void }) {
        const [a, c] = b.f, boss = c.d.boss;
        root.insertAdjacentHTML('beforeend', `<div id="hud">
          <div class="hbar l"><canvas class="pt" width="96" height="96"></canvas><div class="bars"><div class="nm">${a.d.name}<small>${a.d.title}</small></div><div class="hp"><i class="lag"></i><i class="cur"></i></div><div class="en"><i></i></div><div class="pips"></div></div></div>
          <div class="mid"><div class="timer">99</div><button class="pause" title="Пауза (Esc)">II</button>${opts.label ? `<div class="lbl">${opts.label}</div>` : ''}</div>
          <div class="hbar r ${boss ? 'boss' : ''}"><canvas class="pt" width="96" height="96"></canvas><div class="bars"><div class="nm">${c.d.name}<small>${c.d.title}</small></div><div class="hp"><i class="lag"></i><i class="cur"></i></div><div class="en"><i></i></div><div class="pips"></div></div></div>
          ${boss ? `<div class="bossbar"><div class="bn">${c.d.name} <small>${c.d.title}</small></div><div class="bhp"><i class="lag"></i><i class="cur"></i><span class="ph"></span></div></div>` : ''}
          <div class="combo l"></div><div class="combo r"></div><div class="banner"></div><div class="texts"></div>
          <div class="abil"><b>${ABILITIES[a.d.ability].name}</b><span></span></div>
          ${opts.training ? `<div class="train"><div class="tt">ТРЕНИРОВКА</div><div class="dm"><button data-dm="stand" class="on">Стоит</button><button data-dm="block">Блок</button><button data-dm="crouch">Низкий блок</button><button data-dm="ai">Бой</button></div><div class="ml">${moveList(a.d.combos)}</div></div>` : ''}
          <div class="touch"></div></div>`);
        this.el = root.querySelector('#hud')!; this.texts = this.el.querySelector('.texts')!;
        const pts = this.el.querySelectorAll<HTMLCanvasElement>('.pt'); drawPortrait(pts[0], a.d, a.gear); drawPortrait(pts[1], c.d, c.gear); pts[1].style.transform = 'scaleX(-1)';
        this.el.querySelector('.pause')!.addEventListener('click', () => opts.onPause());
        this.el.querySelectorAll<HTMLElement>('[data-dm]').forEach(bt => bt.addEventListener('click', () => { this.el.querySelectorAll('[data-dm]').forEach(x => x.classList.toggle('on', x === bt)); opts.onDummy?.(bt.dataset.dm!); bt.blur(); }));
        if (!opts.touch) this.el.querySelector('.touch')!.remove();
    }
    update(b: Battle, _s: FightScene) {
        const q = (s: string) => this.el.querySelector<HTMLElement>(s)!;
        b.f.forEach((f, i) => {
            const side = i ? '.r' : '.l', k = Math.max(0, f.hp / f.maxHp); this.lag[i] = Math.max(k, this.lag[i] - 0.004);
            q(`.hbar${side} .hp .cur`).style.width = k * 100 + '%'; q(`.hbar${side} .hp .lag`).style.width = this.lag[i] * 100 + '%';
            q(`.hbar${side} .en i`).style.width = f.energy + '%'; q(`.hbar${side} .en`).classList.toggle('full', f.energy >= 100);
            q(`.hbar${side} .pips`).innerHTML = Array.from({ length: b.opts.roundsToWin ?? 2 }, (_, n) => `<i class="${n < b.wins[i] ? 'on' : ''}"></i>`).join('');
            const o = b.f[1 - i], cb = q(`.combo${side}`);
            if (o.comboTaken > 1) { cb.innerHTML = `<b>${o.comboTaken}</b> УДАРОВ<small>x${(1 + o.comboTaken * 0.1).toFixed(1)} · ${o.comboDmg} урона</small>`; cb.classList.add('on'); } else cb.classList.remove('on');
        });
        const boss = this.el.querySelector<HTMLElement>('.bossbar');
        if (boss) { const f = b.f[1], k = f.hp / f.maxHp; q('.bossbar .cur').style.width = k * 100 + '%'; q('.bossbar .lag').style.width = this.lag[1] * 100 + '%'; q('.bossbar .ph').textContent = `ФАЗА ${f.phase}/${f.d.boss!.phases}`; }
        q('.timer').textContent = b.opts.training || b.opts.survival ? '∞' : String(Math.max(0, Math.ceil(b.timer / 60)));
        const a = b.f[0], A = ABILITIES[a.d.ability], cd = a.cds[A.id] || 0, ab = q('.abil');
        ab.classList.toggle('ready', a.energy >= A.cost && cd <= 0); ab.classList.toggle('ult', a.energy >= 100);
        q('.abil span').textContent = a.energy >= 100 ? 'УЛЬТИМЕЙТ ГОТОВ — I' : cd > 0 ? `перезарядка ${cd.toFixed(1)} с` : a.energy < A.cost ? `энергия ${Math.floor(a.energy)}/${A.cost}` : 'готово — I';
    }
    banner(t: string, cls = '') { const b = this.el.querySelector<HTMLElement>('.banner')!; b.className = 'banner ' + cls; b.textContent = t; void b.offsetWidth; b.classList.add('show'); }
    text(s: string, kind: number) {
        const d = document.createElement('div'); d.className = 'pop k' + kind; d.textContent = s; d.style.top = 32 + ((this.lastText++ % 3) * 7) + '%'; this.texts.appendChild(d); setTimeout(() => d.remove(), 1400);
    }
    destroy() { this.el.remove(); }
}
export function moveList(combos: string[]) {
    const rows: [string, string][] = [['J', MOVES.jab.name + ' (J J J — серия)'], ['K', MOVES.kick.name + ' (K K — высокий)'], ['L', MOVES.heavy.name], ['S + J / K / L', 'Низ: удар / подножка / подсечка'], ['W', 'Прыжок (двойной у некоторых)'], ['W → J / K → L', 'Атака в воздухе → удар о землю'], ['SHIFT', 'Рывок · SHIFT+назад — уклон · SHIFT+S — перекат'], ['SHIFT → J → L', 'Рывок с разрезом → сильный'], ['U', 'Блок (S+U — низкий)'], ['U точно в момент удара', 'Идеальный блок → J контратака → L бросок'], ['вперёд + L вплотную', 'Захват и бросок'], ['I / S+I', 'Способность / вторая способность'], ['I при 100% энергии', 'УЛЬТИМЕЙТ']];
    return `<table>${rows.map(r => `<tr><td><kbd>${r[0]}</kbd></td><td>${r[1]}</td></tr>`).join('')}</table>${combos.length ? `<div class="sig">Фирменные комбо: ${combos.map(c => `<kbd>${c}</kbd>`).join(' ')}</div>` : ''}`;
}
