import type { InputManager } from '../input/InputManager';
import type { BtnLayout } from '../core/GameConfig';

/** Inline SVG icons (stroke style, 24x24), drawn in the brass accent colour. */
const ICON: Record<string, string> = {
    act: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4.5a1.5 1.5 0 0 1 3 0V12M14 11.5V6a1.5 1.5 0 0 1 3 0v7.5M8 13v-1.5a1.5 1.5 0 0 0-3 0V14c0 4 3 7 7 7h1c3 0 5-2.5 5-5.5V10a1.5 1.5 0 0 0-3 0"/>',
    run: '<circle cx="15" cy="4.5" r="1.6"/><path d="M7 21l3-5 3 2v4M10 16l1.5-5 3.5 3h3M11.5 11l-3 1-2 3"/>',
    crouch: '<circle cx="12" cy="5" r="1.6"/><path d="M12 8v5l-4 2v5M12 13l4 1 1 6M5 22h14"/>',
    light: '<path d="M3 9.5h8l4-3v11l-4-3H3z M18 8l2.5-1.5M18 12h3M18 16l2.5 1.5"/>',
    inv: '<path d="M5 8h14l-1.2 12.5H6.2zM9 8V6.5a3 3 0 0 1 6 0V8M9 12h6"/>',
    pause: '<path d="M9 5v14M15 5v14"/>'
};
const LABEL: Record<string, string> = { act: 'Действие', run: 'Бег', crouch: 'Присесть', light: 'Фонарь', inv: 'Сумка' };
const IDS = ['act', 'run', 'crouch', 'light', 'inv'];

/**
 * Touch controls for phones (landscape), styled to match the main menu (dark glass, brass rims).
 * Left half: joystick (always visible; jumps under your thumb anywhere in the left half). Right half: swipe to look.
 * Buttons: ACTION (shows what it will do), RUN, CROUCH, LIGHT, BAG (inventory), PAUSE.
 * Size, opacity and the position of every control are set in Settings; positions are dragged in the layout editor.
 */
export class MobileControls {
    readonly el = document.createElement('div');
    private ctl = document.createElement('div');
    private joyBase = document.createElement('div');
    private joyKnob = document.createElement('div');
    private joyId: number | null = null;
    private joyOrigin = { x: 0, y: 0 };
    private lookId: number | null = null;
    private lookLast = { x: 0, y: 0 };
    private btn: Record<string, HTMLButtonElement> = {};
    private runLatched = false;
    private actLabel!: HTMLElement;
    private scale = 1;
    private layout: BtnLayout = {};
    private editing = false;
    visible = true;

    constructor(root: HTMLElement, private input: InputManager, private onPause: () => void, private onInventory: () => void) {
        this.el.className = 'touch-layer';
        this.ctl.className = 'tctl';
        this.joyBase.className = 'joy-base';
        this.joyKnob.className = 'joy-knob';
        this.joyBase.innerHTML = '<div class="joy-ring"></div><div class="joy-arrows"><i></i><i></i><i></i><i></i></div>';
        this.joyBase.appendChild(this.joyKnob);
        this.ctl.appendChild(this.joyBase);
        root.appendChild(this.el);

        this.el.addEventListener('pointerdown', e => this.down(e));
        this.el.addEventListener('pointermove', e => this.move(e));
        this.el.addEventListener('pointerup', e => this.up(e));
        this.el.addEventListener('pointercancel', e => this.up(e));
        this.el.addEventListener('contextmenu', e => e.preventDefault());
        window.addEventListener('resize', () => this.place());

        const actions: Record<string, () => void> = {
            act: () => { this.input.interact = true; },
            run: () => { this.runLatched = !this.runLatched; this.input.touchRun = this.runLatched; this.btn.run.classList.toggle('on', this.runLatched); },
            crouch: () => { this.input.crouchToggle = true; },
            light: () => { this.input.flashlightToggle = true; },
            inv: () => this.onInventory()
        };
        for (const id of IDS) {
            const b = document.createElement('button');
            b.className = 'tbtn b-' + id; b.dataset.id = id; b.setAttribute('aria-label', LABEL[id]);
            b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg><span>${LABEL[id]}</span>`;
            b.addEventListener('pointerdown', e => {
                e.stopPropagation(); e.preventDefault();
                if (this.editing) return this.startDrag(e, b, id);
                b.classList.add('down'); actions[id](); if (navigator.vibrate) navigator.vibrate(12);
            });
            const release = (e: PointerEvent) => { e.stopPropagation(); b.classList.remove('down'); };
            b.addEventListener('pointerup', release); b.addEventListener('pointercancel', release); b.addEventListener('pointerleave', release);
            b.addEventListener('contextmenu', e => e.preventDefault());
            this.ctl.appendChild(b); this.btn[id] = b;
        }
        this.actLabel = this.btn.act.querySelector('span')!;
        // joystick can be dragged in the editor too
        this.joyBase.addEventListener('pointerdown', e => { if (this.editing) { e.stopPropagation(); e.preventDefault(); this.startDrag(e, this.joyBase, 'joy'); } });
        root.appendChild(this.ctl);

        const top = document.createElement('div');
        top.className = 'top-right';
        const p = document.createElement('button'); p.className = 'tbtn b-pause'; p.setAttribute('aria-label', 'Пауза');
        p.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON.pause}</svg>`;
        p.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (!this.editing) this.onPause(); });
        top.appendChild(p); root.appendChild(top);
        this.top = top;
        document.body.classList.add('touch-mode');
        this.place();
    }
    private top: HTMLElement;

    setVisible(v: boolean) {
        this.visible = v;
        for (const e of [this.el, this.ctl, this.top]) e.style.display = v ? '' : 'none';
        document.body.classList.toggle('touch-mode', v);
        if (!v) { this.input.touchMove.x = 0; this.input.touchMove.y = 0; this.joyId = null; this.lookId = null; }
    }

    /** Size, opacity and custom positions from Settings. */
    applyStyle(scale: number, opacity: number, layout: BtnLayout) {
        this.scale = scale; this.layout = { ...layout };
        document.documentElement.style.setProperty('--tscale', String(scale));
        this.ctl.style.opacity = String(opacity); this.top.style.opacity = String(Math.max(0.5, opacity));
        this.place();
    }

    /** Called every frame. prompt = what the action button will do right now (null = nothing in reach). */
    setState(s: { crouched: boolean; light: boolean; prompt?: string | null }) {
        this.btn.crouch.classList.toggle('on', s.crouched);
        this.btn.light.classList.toggle('on', s.light);
        if (s.prompt !== undefined) {
            const has = !!s.prompt;
            this.btn.act.classList.toggle('ready', has);
            const label = has ? s.prompt!.split(/[ :]/)[0] : 'Действие';
            if (this.actLabel.textContent !== label) this.actLabel.textContent = label;
        }
    }

    // ------------------------------------------------------------ layout
    private unit() { return Math.max(0.8, Math.min(1.3, window.innerHeight / 400)) * this.scale; }
    /** Default positions (centre, px). */
    private defaults(): Record<string, { x: number; y: number }> {
        const W = window.innerWidth, H = window.innerHeight, u = this.unit();
        const sr = 20, sb = 20;
        const act = { x: W - sr - 50 * u, y: H - sb - 50 * u };
        const R = 72 * u;
        return {
            act, run: { x: act.x - 104 * u, y: act.y + 14 * u }, crouch: { x: act.x - 86 * u, y: act.y - 86 * u },
            light: { x: act.x, y: act.y - 108 * u }, inv: { x: act.x - 186 * u, y: act.y - 36 * u },
            joy: { x: 34 + R, y: H - 26 - R }
        };
    }
    private pos(id: string) {
        const c = this.layout[id];
        if (c) return { x: c.x * window.innerWidth, y: c.y * window.innerHeight };
        return this.defaults()[id];
    }
    private place() {
        for (const id of [...IDS, 'joy']) {
            const e = id === 'joy' ? this.joyBase : this.btn[id];
            const p = this.pos(id);
            if (id === 'joy' && this.joyId !== null) continue;
            e.style.left = `${p.x}px`; e.style.top = `${p.y}px`;
        }
        if (this.joyId === null) this.joyKnob.style.transform = 'translate(-50%, -50%)';
    }

    /** Layout editor: drag any control, then Save / Reset / Cancel. */
    editLayout(onDone: (layout: BtnLayout | null) => void) {
        this.editing = true; this.setVisible(true);
        document.body.classList.add('touch-edit');
        const bar = document.createElement('div'); bar.className = 'tedit-bar';
        bar.innerHTML = `<div class="tedit-title">Расположение кнопок</div><div class="tedit-hint">Перетащите джойстик и кнопки пальцем</div>
          <div class="tedit-row"><button data-a="reset">Сбросить</button><button data-a="cancel">Отмена</button><button data-a="save" class="pri">Сохранить</button></div>`;
        this.el.parentElement!.appendChild(bar);
        const before = { ...this.layout };
        const finish = (res: BtnLayout | null) => {
            this.editing = false; document.body.classList.remove('touch-edit'); bar.remove();
            if (!res) { this.layout = before; this.place(); }
            onDone(res);
        };
        bar.querySelectorAll('button').forEach(b => b.addEventListener('pointerdown', e => {
            e.stopPropagation(); e.preventDefault();
            const a = (b as HTMLElement).dataset.a;
            if (a === 'reset') { this.layout = {}; this.place(); }
            else if (a === 'cancel') finish(null);
            else finish({ ...this.layout });
        }));
    }
    private startDrag(e: PointerEvent, el: HTMLElement, id: string) {
        const id0 = e.pointerId;
        const start = this.pos(id), ox = e.clientX - start.x, oy = e.clientY - start.y;
        el.classList.add('dragging');
        const mv = (ev: PointerEvent) => {
            if (ev.pointerId !== id0) return;
            const half = el.offsetWidth / 2;
            const x = Math.max(half, Math.min(window.innerWidth - half, ev.clientX - ox)), y = Math.max(half, Math.min(window.innerHeight - half, ev.clientY - oy));
            this.layout[id] = { x: x / window.innerWidth, y: y / window.innerHeight };
            el.style.left = `${x}px`; el.style.top = `${y}px`;
        };
        const upf = (ev: PointerEvent) => { if (ev.pointerId !== id0) return; el.classList.remove('dragging'); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', upf); window.removeEventListener('pointercancel', upf); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', upf); window.addEventListener('pointercancel', upf);
    }

    // ------------------------------------------------------------ touch handling
    private radius() { return this.joyBase.offsetWidth / 2 || 70; }

    private down(e: PointerEvent) {
        e.preventDefault();
        if (this.editing || !this.visible) return;
        const rest = this.pos('joy');
        const leftZone = e.clientX < Math.max(window.innerWidth * 0.45, rest.x + this.radius() * 1.3);
        if (leftZone && this.joyId === null) {
            this.joyId = e.pointerId;
            // touching the stick keeps it in place; anywhere else in the left half it jumps under the thumb
            const onStick = Math.hypot(e.clientX - rest.x, e.clientY - rest.y) < this.radius() * 1.15;
            this.joyOrigin = onStick ? rest : { x: e.clientX, y: e.clientY };
            this.joyBase.style.left = `${this.joyOrigin.x}px`; this.joyBase.style.top = `${this.joyOrigin.y}px`;
            this.joyBase.classList.add('active');
            this.move(e);
        } else if (!leftZone && this.lookId === null) {
            this.lookId = e.pointerId;
            this.lookLast = { x: e.clientX, y: e.clientY };
        } else return;
        try { this.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }

    private move(e: PointerEvent) {
        if (e.pointerId === this.joyId) {
            const R = this.radius() * 0.72;
            let dx = e.clientX - this.joyOrigin.x, dy = e.clientY - this.joyOrigin.y;
            const len = Math.hypot(dx, dy);
            if (len > R) { dx *= R / len; dy *= R / len; }
            this.joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
            const dead = 0.1;
            const nx = dx / R, ny = -dy / R;
            const m = Math.hypot(nx, ny);
            const scale = m < dead ? 0 : (m - dead) / (1 - dead) / (m || 1);
            this.input.touchMove.x = nx * scale; this.input.touchMove.y = ny * scale;
            this.input.touchRun = this.runLatched || (ny > 0.92 && len >= R * 0.97);
            this.joyBase.classList.toggle('edge', len >= R * 0.97);
        } else if (e.pointerId === this.lookId) {
            const k = 1.5 * (360 / Math.max(320, Math.min(window.innerWidth, window.innerHeight)));
            this.input.look.x += (e.clientX - this.lookLast.x) * k;
            this.input.look.y += (e.clientY - this.lookLast.y) * k;
            this.lookLast = { x: e.clientX, y: e.clientY };
        }
    }

    private up(e: PointerEvent) {
        if (e.pointerId === this.joyId) {
            this.joyId = null;
            this.input.touchMove.x = 0; this.input.touchMove.y = 0;
            this.input.touchRun = this.runLatched;
            this.joyBase.classList.remove('active', 'edge');
            this.place();
        } else if (e.pointerId === this.lookId) this.lookId = null;
    }
}
