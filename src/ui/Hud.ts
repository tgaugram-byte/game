import { bus } from '../core/EventBus';

/** In-game HUD: interaction prompt (+ touch button), toasts, objective, inventory, note reader, fade. */
export class Hud {
    private prompt = document.createElement('div');
    private actBtn = document.createElement('button');
    private toastEl = document.createElement('div');
    private objEl = document.createElement('div');
    private invEl = document.createElement('div');
    private note = document.createElement('div');
    private fade = document.createElement('div');
    private toastTimer = 0;
    onAct: () => void = () => undefined;
    noteOpen = false;

    constructor(root: HTMLElement, touch: boolean) {
        this.prompt.className = 'hud-prompt';
        this.actBtn.className = 'tbtn act-btn hidden';
        this.actBtn.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); this.onAct(); });
        this.toastEl.className = 'hud-toast';
        this.objEl.className = 'hud-obj';
        this.invEl.className = 'hud-inv';
        this.note.className = 'note hidden';
        this.note.addEventListener('pointerdown', e => { e.stopPropagation(); this.closeNote(); });
        this.fade.className = 'fade';
        root.append(this.prompt, this.toastEl, this.objEl, this.invEl, this.note, this.fade);
        void touch; // the touch action button lives in MobileControls now
        bus.on('toast', e => this.toast(e.text, e.ms));
    }

    promptText: string | null = null;
    setPrompt(text: string | null) {
        this.promptText = text;
        this.prompt.textContent = text ?? '';
        this.prompt.style.opacity = text ? '1' : '0';
        this.actBtn.classList.toggle('hidden', !text);
        if (text) this.actBtn.textContent = text.split(' ')[0];
    }

    toast(text: string, ms = 3500) {
        this.toastEl.textContent = text;
        this.toastEl.style.opacity = '1';
        clearTimeout(this.toastTimer);
        this.toastTimer = window.setTimeout(() => { this.toastEl.style.opacity = '0'; }, ms);
    }

    setObjective(text: string) { this.objEl.textContent = text; }
    setInventory(items: string[]) { this.invEl.innerHTML = items.map(i => `<span>${i}</span>`).join(''); }

    showNote(title: string, body: string) {
        this.note.innerHTML = `<div class="paper"><h3>${title}</h3><p>${body.replace(/\n/g, '<br>')}</p><div class="close">Коснитесь, чтобы закрыть</div></div>`;
        this.note.classList.remove('hidden');
        this.noteOpen = true;
        if (document.pointerLockElement) document.exitPointerLock();
    }
    closeNote() { this.note.classList.add('hidden'); this.noteOpen = false; }

    /** 4-digit keypad overlay. Resolves with the entered code or null if cancelled. */
    keypad(onBeep: () => void): Promise<string | null> {
        return new Promise(res => {
            const el = document.createElement('div'); el.className = 'note';
            let code = '';
            el.innerHTML = `<div class="keypad"><div class="kp-screen">____</div>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'OK'].map(k => `<button class="kp-key" data-k="${k}">${k}</button>`).join('')}<button class="kp-close">Отойти</button></div>`;
            const screen = el.querySelector('.kp-screen') as HTMLElement;
            const done = (v: string | null) => { el.remove(); this.noteOpen = false; res(v); };
            el.querySelectorAll('.kp-key').forEach(b => b.addEventListener('pointerdown', e => {
                e.stopPropagation(); onBeep();
                const k = (b as HTMLElement).dataset.k!;
                if (k === 'C') code = ''; else if (k === 'OK') { done(code); return; } else if (code.length < 4) code += k;
                screen.textContent = code.padEnd(4, '_');
            }));
            el.querySelector('.kp-close')!.addEventListener('pointerdown', e => { e.stopPropagation(); done(null); });
            el.querySelector('.keypad')!.addEventListener('pointerdown', e => e.stopPropagation());
            el.addEventListener('pointerdown', () => done(null));
            this.noteOpen = true;
            if (document.pointerLockElement) document.exitPointerLock();
            this.note.parentElement!.appendChild(el);
        });
    }

    /** Title menu. Resolves 'continue' | 'new'. */
    static menu(root: HTMLElement, canContinue: boolean): Promise<'continue' | 'new'> {
        return new Promise(res => {
            const el = document.createElement('div'); el.className = 'screen';
            el.innerHTML = `<h1>The Last Resident</h1><div class="sub">Дом №9, Рябиновый спуск</div><div class="menu-col">${canContinue ? '<button class="mbtn" data-a="continue">Продолжить</button>' : ''}<button class="mbtn" data-a="new">Новая игра</button></div><div class="hint">Наушники рекомендуются. Он слышит лучше, чем видит.</div>`;
            el.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { el.classList.add('hidden'); setTimeout(() => el.remove(), 900); res((b as HTMLElement).dataset.a as 'continue' | 'new'); }));
            root.appendChild(el);
        });
    }

    ending(title: string, text: string, onRestart: () => void) {
        const el = document.createElement('div'); el.className = 'screen ending';
        el.innerHTML = `<h1>${title}</h1><p class="end-text">${text.replace(/\n/g, '<br>')}</p><button class="mbtn">Начать заново</button>`;
        el.querySelector('button')!.addEventListener('click', onRestart);
        this.note.parentElement!.appendChild(el);
        if (document.pointerLockElement) document.exitPointerLock();
    }

    fadeTo(opacity: number, ms = 800) { this.fade.style.transition = `opacity ${ms}ms`; this.fade.style.opacity = String(opacity); }
}
