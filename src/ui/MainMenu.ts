import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import type { Settings, QualityLevel } from '../core/GameConfig';

/**
 * Title menu drawn over the live 3D house (the camera drifts through the hall behind it).
 * Resolves with the player's choice. Settings are applied live through `onSettings`.
 */
export class MainMenu {
    private el = document.createElement('div');
    private panel = document.createElement('div');

    constructor(private root: HTMLElement, private settings: Settings, private canContinue: boolean,
        private onSettings: (s: Settings) => void, private onFirstGesture: () => void, private onHover: () => void) {}

    open(): Promise<'continue' | 'new'> {
        return new Promise(resolve => {
            const el = this.el;
            el.className = 'mm';
            const title = 'THE LAST RESIDENT';
            const letters = [...title].map((c, i) => `<span style="animation-delay:${0.6 + i * 0.07}s">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
            const items: [string, string][] = [];
            if (this.canContinue) items.push(['continue', 'Продолжить']);
            items.push(['new', 'Новая игра'], ['settings', 'Настройки'], ['about', 'Об игре']);
            const roman = ['I', 'II', 'III', 'IV'];
            el.innerHTML = `
              <div class="mm-shade"></div>
              <div class="mm-left">
                <div class="mm-kicker">Дом №9 &nbsp;·&nbsp; Рябиновый спуск &nbsp;·&nbsp; 1986</div>
                <h1 class="mm-title">${letters}</h1>
                <div class="mm-rule"><i></i></div>
                <div class="mm-tag">Он слышит лучше, чем видит.</div>
                <nav class="mm-nav">${items.map(([k, t], i) => `<button class="mm-item" data-k="${k}"><em>${roman[i]}</em><span>${t}</span><b></b></button>`).join('')}</nav>
              </div>
              <div class="mm-foot"><span>Играйте в наушниках</span><span class="mm-dot"></span><span>v0.6</span></div>`;
            this.panel.className = 'mm-panel hidden';
            el.appendChild(this.panel);
            this.root.appendChild(el);
            requestAnimationFrame(() => el.classList.add('in'));
            let gestured = false;
            el.addEventListener('pointerdown', () => { if (!gestured) { gestured = true; this.onFirstGesture(); } }, true);
            el.querySelectorAll<HTMLButtonElement>('.mm-item').forEach(b => {
                b.addEventListener('pointerenter', () => this.onHover());
                b.addEventListener('click', () => {
                    const k = b.dataset.k!;
                    if (k === 'settings') return this.showSettings();
                    if (k === 'about') return this.showAbout();
                    el.classList.add('out');
                    setTimeout(() => el.remove(), 1400);
                    resolve(k as 'continue' | 'new');
                });
            });
        });
    }

    private showPanel(html: string) {
        this.panel.innerHTML = `<div class="mm-card">${html}<button class="mm-back">Назад</button></div>`;
        this.panel.classList.remove('hidden');
        this.panel.querySelector('.mm-back')!.addEventListener('click', () => this.panel.classList.add('hidden'));
    }

    private showSettings() {
        const q: [QualityLevel, string][] = [['low', 'Низкое'], ['medium', 'Среднее'], ['high', 'Высокое'], ['ultra', 'Ультра']];
        const s = this.settings;
        this.showPanel(`
          <h2>Настройки</h2>
          <label class="mm-row"><span>Графика</span><select data-s="quality">${q.map(([v, t]) => `<option value="${v}" ${v === s.quality ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="mm-row"><span>Чувствительность</span><input type="range" min="0.3" max="2.5" step="0.05" value="${s.sensitivity}" data-s="sensitivity"></label>
          <label class="mm-row"><span>Громкость</span><input type="range" min="0" max="1" step="0.05" value="${s.volume ?? 0.9}" data-s="volume"></label>
          <label class="mm-row"><span>Покачивание камеры</span><input type="range" min="0" max="1" step="0.1" value="${s.bob}" data-s="bob"></label>
          <label class="mm-row"><span>Управление для телефона</span><select data-s="touch">${[['auto', 'Авто'], ['on', 'Включено'], ['off', 'Выключено']].map(([v, t]) => `<option value="${v}" ${v === s.touch ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="mm-row"><span>Размер кнопок</span><input type="range" min="0.7" max="1.5" step="0.05" value="${s.btnScale}" data-s="btnScale"></label>
          <label class="mm-row"><span>Прозрачность кнопок</span><input type="range" min="0.3" max="1" step="0.05" value="${s.btnOpacity}" data-s="btnOpacity"></label>
          <p class="mm-note">Расположение кнопок настраивается в игре: Пауза, затем «Расположение кнопок».</p>
          <p class="mm-note">Смена качества графики перезапускает игру. Прогресс сохраняется.</p>`);
        this.panel.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-s]').forEach(inp => {
            inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
                const k = inp.dataset.s as keyof Settings;
                this.settings = { ...this.settings, [k]: inp.tagName === 'SELECT' ? inp.value : +inp.value } as unknown as Settings;
                this.onSettings(this.settings);
            });
        });
    }

    private showAbout() {
        this.showPanel(`
          <h2>Об игре</h2>
          <p>Вы седьмой жилец. Вы сняли комнату в тихом доме и проснулись ночью за запертой дверью.</p>
          <p>Хозяин дома, Халвард Оррин, почти ничего не видит. Зато слышит всё: шаги, скрип половиц, дверь, открытую слишком быстро.</p>
          <p class="mm-credits">Движок PlayCanvas · Физика Rapier · Мебель и материалы Poly Haven, ambientCG (CC0) · Весь звук синтезирован в игре · Шрифты Cormorant Garamond, IBM Plex (OFL)</p>`);
    }
}
