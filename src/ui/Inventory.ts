import type { Story } from '../game/Story';
import { ITEMS } from '../game/Story';
import type { Hud } from './Hud';

const DESC: Record<string, string> = {
    fuse: 'Старый фарфоровый предохранитель. Подходит к щитку в подвале.',
    hook: 'Длинный железный крюк. Им можно открыть люк на чердак.',
    tape_final: 'Катушка с надписью «Жилец 7». Это про тебя.',
    key_basement: 'Тяжёлый ключ. На картонной бирке: «Подвал».',
    key_study: 'Маленький ключ от кабинета хозяина.',
    key_nursery: 'Ключ с выцветшей розовой лентой. Детская.',
    key_brass: 'Латунный ключ. Подходит к навесному замку на входной двери.'
};
const ICON: Record<string, string> = {
    key: '<circle cx="7.5" cy="12" r="3.5"/><path d="M11 12h10M17 12v3M20 12v2"/>',
    fuse: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M10 4V2M14 4V2M10 22v-2M14 22v-2M10 9h4M10 15h4"/>',
    hook: '<path d="M12 2v13a4 4 0 1 1-4-4"/>',
    tape: '<circle cx="8" cy="12" r="3"/><circle cx="16" cy="12" r="3"/><rect x="2.5" y="6" width="19" height="12" rx="1.5"/>',
    note: '<path d="M6 3h9l4 4v14H6z M15 3v4h4 M9 11h7M9 14h7M9 17h5"/>',
    light: '<path d="M3 9.5h8l4-3v11l-4-3H3z M18 8l2.5-1.5M18 12h3M18 16l2.5 1.5"/>'
};
const iconFor = (id: string) => id === 'fuse' ? ICON.fuse : id === 'hook' ? ICON.hook : id === 'tape_final' ? ICON.tape : ICON.key;

/** Inventory: what you carry (with descriptions) and every note you have read, which can be re-read. Opens with I / Tab or the BAG button. */
export class Inventory {
    readonly el = document.createElement('div');
    open = false;
    private tab: 'items' | 'notes' = 'items';

    constructor(root: HTMLElement, private story: () => Story | undefined, private hud: Hud, private battery: () => number, private onClose: () => void) {
        this.el.className = 'inv hidden';
        root.appendChild(this.el);
        this.el.addEventListener('pointerdown', e => e.stopPropagation());
    }

    toggle() { this.open ? this.close() : this.show(); }
    show() { this.open = true; this.render(); this.el.classList.remove('hidden'); }
    close() { this.open = false; this.el.classList.add('hidden'); this.onClose(); }

    private render() {
        const st = this.story();
        const owned = ITEMS.filter(i => i.kind === 'key' && st?.items.has(i.id));
        const notes = ITEMS.filter(i => i.kind === 'note' && st?.flags.has('read_' + i.id));
        const bat = Math.round(this.battery() * 100);
        const items = [`<div class="inv-it"><svg viewBox="0 0 24 24">${ICON.light}</svg><div><b>Фонарик</b><p>Батарея: ${bat}%. Свет видно издалека, но хозяин почти слеп.</p></div></div>`]
            .concat(owned.map(i => `<div class="inv-it"><svg viewBox="0 0 24 24">${iconFor(i.id)}</svg><div><b>${i.name}</b><p>${DESC[i.id] ?? ''}</p></div></div>`));
        const noteHtml = notes.length ? notes.map(i => `<button class="inv-it inv-note" data-n="${i.id}"><svg viewBox="0 0 24 24">${ICON.note}</svg><div><b>${i.title ?? i.name}</b><p>Нажмите, чтобы перечитать</p></div></button>`).join('')
            : '<p class="inv-empty">Вы ещё не нашли ни одной записки.</p>';
        this.el.innerHTML = `
          <div class="inv-card">
            <div class="inv-head"><h2>Сумка</h2><button class="inv-x" aria-label="Закрыть">×</button></div>
            <div class="inv-tabs"><button data-t="items" class="${this.tab === 'items' ? 'on' : ''}">Предметы · ${owned.length + 1}</button><button data-t="notes" class="${this.tab === 'notes' ? 'on' : ''}">Записки · ${notes.length}</button></div>
            <div class="inv-list">${this.tab === 'items' ? items.join('') : noteHtml}</div>
          </div>`;
        this.el.querySelector('.inv-x')!.addEventListener('click', () => this.close());
        this.el.querySelectorAll<HTMLElement>('[data-t]').forEach(b => b.addEventListener('click', () => { this.tab = b.dataset.t as 'items' | 'notes'; this.render(); }));
        this.el.querySelectorAll<HTMLElement>('[data-n]').forEach(b => b.addEventListener('click', () => {
            const it = ITEMS.find(i => i.id === b.dataset.n)!; const code = st?.code ?? '0000';
            this.close();
            this.hud.showNote(it.title ?? it.name, (it.text ?? '').replace('{DATE}', `${code.slice(0, 2)}.${code.slice(2)}.1986`));
        }));
    }
}
