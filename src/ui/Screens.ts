import type { Settings, QualityLevel, TouchMode } from '../core/GameConfig';

export class LoadingScreen {
    readonly el = document.createElement('div');
    private bar: HTMLElement;
    private prompt: HTMLElement;
    constructor(root: HTMLElement) {
        this.el.className = 'screen';
        this.el.innerHTML = `<h1>The Last Resident</h1><div class="sub">Дом №9, Рябиновый спуск</div><div class="progress"><i></i></div><div class="prompt" style="visibility:hidden">Нажмите, чтобы войти</div>`;
        this.bar = this.el.querySelector('.progress > i') as HTMLElement;
        this.prompt = this.el.querySelector('.prompt') as HTMLElement;
        root.appendChild(this.el);
    }
    progress(f: number) { this.bar.style.width = `${Math.round(f * 100)}%`; }
    error(msg: string) { const e = document.createElement('div'); e.className = 'err'; e.textContent = msg; this.el.appendChild(e); }
    /** Resolves on the first tap/click (needed for audio unlock and fullscreen on mobile). */
    waitForTap(): Promise<void> {
        this.prompt.style.visibility = 'visible';
        return new Promise(res => this.el.addEventListener('pointerdown', () => res(), { once: true }));
    }
    hide() { this.el.classList.add('hidden'); setTimeout(() => this.el.remove(), 900); }
}

export class PauseMenu {
    readonly el = document.createElement('div');
    constructor(root: HTMLElement, private settings: Settings, handlers: { resume: () => void; apply: (s: Settings) => void; editLayout: () => void }) {
        this.el.className = 'pause hidden';
        const q: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];
        const names: Record<QualityLevel, string> = { low: 'Низкое', medium: 'Среднее', high: 'Высокое', ultra: 'Ультра' };
        this.el.innerHTML = `
          <h2>Пауза</h2>
          <button class="mbtn" data-a="resume">Продолжить</button>
          <label class="mrow">Чувствительность <input type="range" min="0.3" max="2.5" step="0.05" data-s="sensitivity"></label>
          <label class="mrow">Покачивание камеры <input type="range" min="0" max="1" step="0.1" data-s="bob"></label>
          <label class="mrow">Графика <select data-s="quality">${q.map(v => `<option value="${v}">${names[v]}</option>`).join('')}</select></label>
          <div class="mhead">Управление для телефона</div>
          <label class="mrow">Сенсорное управление <select data-s="touch"><option value="auto">Авто</option><option value="on">Включено</option><option value="off">Выключено</option></select></label>
          <label class="mrow">Размер кнопок <input type="range" min="0.7" max="1.5" step="0.05" data-s="btnScale"></label>
          <label class="mrow">Прозрачность кнопок <input type="range" min="0.3" max="1" step="0.05" data-s="btnOpacity"></label>
          <button class="mbtn" data-a="layout">Расположение кнопок</button>
          <button class="mbtn" data-a="fullscreen">Полный экран</button>`;
        const sens = this.el.querySelector('[data-s=sensitivity]') as HTMLInputElement;
        const bob = this.el.querySelector('[data-s=bob]') as HTMLInputElement;
        const qual = this.el.querySelector('[data-s=quality]') as HTMLSelectElement;
        const touch = this.el.querySelector('[data-s=touch]') as HTMLSelectElement;
        const bsc = this.el.querySelector('[data-s=btnScale]') as HTMLInputElement;
        const bop = this.el.querySelector('[data-s=btnOpacity]') as HTMLInputElement;
        this.sync = (st: Settings) => {
            this.settings = st;
            sens.value = String(st.sensitivity); bob.value = String(st.bob); qual.value = st.quality;
            touch.value = st.touch; bsc.value = String(st.btnScale); bop.value = String(st.btnOpacity);
        };
        this.sync(settings);
        const emit = () => { this.settings = { ...this.settings, sensitivity: +sens.value, bob: +bob.value, quality: qual.value as QualityLevel, touch: touch.value as TouchMode, btnScale: +bsc.value, btnOpacity: +bop.value }; handlers.apply(this.settings); };
        sens.oninput = emit; bob.oninput = emit; qual.onchange = emit; touch.onchange = emit; bsc.oninput = emit; bop.oninput = emit;
        (this.el.querySelector('[data-a=layout]') as HTMLElement).onclick = () => handlers.editLayout();
        (this.el.querySelector('[data-a=resume]') as HTMLElement).onclick = () => handlers.resume();
        (this.el.querySelector('[data-a=fullscreen]') as HTMLElement).onclick = () => { void document.documentElement.requestFullscreen?.().catch(() => undefined); };
        root.appendChild(this.el);
    }
    sync: (s: Settings) => void = () => undefined;
    show(v: boolean) { this.el.classList.toggle('hidden', !v); }
}
