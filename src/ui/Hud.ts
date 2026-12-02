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
        if (touch) root.appendChild(this.actBtn);
        bus.on('toast', e => this.toast(e.text, e.ms));
    }

    setPrompt(text: string | null) {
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

    fadeTo(opacity: number, ms = 800) { this.fade.style.transition = `opacity ${ms}ms`; this.fade.style.opacity = String(opacity); }
}
