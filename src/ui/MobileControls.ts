import type { InputManager } from '../input/InputManager';

/**
 * Touch controls (docs/GAME_DESIGN.md section 8): floating joystick on the left 45% of the screen,
 * swipe-look on the rest, buttons bottom-right. Multi-touch safe (tracks pointerId per role).
 */
export class MobileControls {
    readonly el = document.createElement('div');
    private joyBase = document.createElement('div');
    private joyKnob = document.createElement('div');
    private joyId: number | null = null;
    private joyOrigin = { x: 0, y: 0 };
    private lookId: number | null = null;
    private lookLast = { x: 0, y: 0 };
    private btn: Record<string, HTMLButtonElement> = {};
    private runLatched = false;

    constructor(root: HTMLElement, private input: InputManager, private onPause: () => void) {
        this.el.className = 'touch-layer';
        this.joyBase.className = 'joy-base';
        this.joyKnob.className = 'joy-knob';
        this.joyBase.appendChild(this.joyKnob);
        this.el.appendChild(this.joyBase);
        root.appendChild(this.el);

        this.el.addEventListener('pointerdown', e => this.down(e));
        this.el.addEventListener('pointermove', e => this.move(e));
        this.el.addEventListener('pointerup', e => this.up(e));
        this.el.addEventListener('pointercancel', e => this.up(e));

        const col = document.createElement('div');
        col.className = 'btn-col';
        const mk = (id: string, label: string, parent: HTMLElement, fn: () => void) => {
            const b = document.createElement('button');
            b.className = 'tbtn'; b.textContent = label; b.setAttribute('aria-label', label);
            b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); fn(); });
            parent.appendChild(b); this.btn[id] = b; return b;
        };
        mk('light', 'Свет', col, () => { this.input.flashlightToggle = true; });
        mk('crouch', 'Присесть', col, () => { this.input.crouchToggle = true; });
        mk('run', 'Бег', col, () => { this.runLatched = !this.runLatched; this.input.touchRun = this.runLatched; this.btn.run.classList.toggle('on', this.runLatched); });
        root.appendChild(col);
        const top = document.createElement('div');
        top.className = 'top-right';
        mk('pause', 'II', top, () => this.onPause());
        root.appendChild(top);
    }

    setState(s: { crouched: boolean; light: boolean }) {
        this.btn.crouch.classList.toggle('on', s.crouched);
        this.btn.light.classList.toggle('on', s.light);
    }

    private down(e: PointerEvent) {
        e.preventDefault();
        const leftZone = e.clientX < window.innerWidth * 0.45;
        if (leftZone && this.joyId === null) {
            this.joyId = e.pointerId;
            this.joyOrigin = { x: e.clientX, y: e.clientY };
            this.joyBase.style.left = `${e.clientX}px`; this.joyBase.style.top = `${e.clientY}px`;
            this.joyBase.classList.add('active');
            this.joyKnob.style.transform = 'translate(0px, 0px)';
        } else if (!leftZone && this.lookId === null) {
            this.lookId = e.pointerId;
            this.lookLast = { x: e.clientX, y: e.clientY };
        } else return;
        this.el.setPointerCapture(e.pointerId);
    }

    private move(e: PointerEvent) {
        if (e.pointerId === this.joyId) {
            const R = 52;
            let dx = e.clientX - this.joyOrigin.x, dy = e.clientY - this.joyOrigin.y;
            const len = Math.hypot(dx, dy);
            if (len > R) { dx *= R / len; dy *= R / len; }
            this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
            const dead = 0.12;
            const nx = dx / R, ny = -dy / R;
            const m = Math.hypot(nx, ny);
            const scale = m < dead ? 0 : (m - dead) / (1 - dead) / (m || 1);
            this.input.touchMove.x = nx * scale; this.input.touchMove.y = ny * scale;
            // pushing the stick fully forward also runs (docs: "move stick to the edge")
            this.input.touchRun = this.runLatched || (ny > 0.95 && len >= R * 0.98);
        } else if (e.pointerId === this.lookId) {
            const k = 1.35; // touch pixels -> look units
            this.input.look.x += (e.clientX - this.lookLast.x) * k;
            this.input.look.y += (e.clientY - this.lookLast.y) * k;
            this.lookLast = { x: e.clientX, y: e.clientY };
        }
    }

    private up(e: PointerEvent) {
        if (e.pointerId === this.joyId) {
            this.joyId = null;
            this.joyBase.classList.remove('active');
            this.input.touchMove.x = 0; this.input.touchMove.y = 0;
            this.input.touchRun = this.runLatched;
        } else if (e.pointerId === this.lookId) this.lookId = null;
    }
}
