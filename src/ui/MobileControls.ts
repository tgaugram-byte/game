import type { InputManager } from '../input/InputManager';

/**
 * Touch controls for phones (landscape).
 * Left half: joystick. It always sits visible in the bottom-left corner; touching anywhere in the
 * left half moves it under the finger. Right half: swipe to look. Buttons on the right edge:
 * big ACTION (open, take, hide, read), RUN, CROUCH, LIGHT; pause in the top-right corner.
 * Multi-touch safe: each finger is tracked by pointerId, so you can walk, look and press at once.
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
    private actLabel = document.createElement('span');

    constructor(root: HTMLElement, private input: InputManager, private onPause: () => void) {
        this.el.className = 'touch-layer';
        this.joyBase.className = 'joy-base';
        this.joyKnob.className = 'joy-knob';
        this.joyBase.appendChild(this.joyKnob);
        this.el.appendChild(this.joyBase);
        root.appendChild(this.el);
        this.resetJoy();

        this.el.addEventListener('pointerdown', e => this.down(e));
        this.el.addEventListener('pointermove', e => this.move(e));
        this.el.addEventListener('pointerup', e => this.up(e));
        this.el.addEventListener('pointercancel', e => this.up(e));
        this.el.addEventListener('contextmenu', e => e.preventDefault());
        window.addEventListener('resize', () => { if (this.joyId === null) this.resetJoy(); });

        const pad = document.createElement('div');
        pad.className = 'tpad';
        const mk = (id: string, label: string, cls: string, fn: () => void) => {
            const b = document.createElement('button');
            b.className = 'tbtn ' + cls; b.setAttribute('aria-label', label);
            const s = document.createElement('span'); s.textContent = label; b.appendChild(s);
            b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); b.classList.add('down'); fn(); if (navigator.vibrate) navigator.vibrate(12); });
            const release = (e: PointerEvent) => { e.stopPropagation(); b.classList.remove('down'); };
            b.addEventListener('pointerup', release); b.addEventListener('pointercancel', release); b.addEventListener('pointerleave', release);
            b.addEventListener('contextmenu', e => e.preventDefault());
            pad.appendChild(b); this.btn[id] = b; return b;
        };
        const act = mk('act', 'Действие', 'b-act', () => { this.input.interact = true; });
        act.firstChild!.remove(); this.actLabel.textContent = 'Действие'; act.appendChild(this.actLabel);
        mk('run', 'Бег', 'b-run', () => { this.runLatched = !this.runLatched; this.input.touchRun = this.runLatched; this.btn.run.classList.toggle('on', this.runLatched); });
        mk('crouch', 'Присесть', 'b-crouch', () => { this.input.crouchToggle = true; });
        mk('light', 'Фонарь', 'b-light', () => { this.input.flashlightToggle = true; });
        root.appendChild(pad);

        const top = document.createElement('div');
        top.className = 'top-right';
        const p = document.createElement('button'); p.className = 'tbtn b-pause'; p.setAttribute('aria-label', 'Пауза');
        p.innerHTML = '<i></i><i></i>';
        p.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); this.onPause(); });
        top.appendChild(p); root.appendChild(top);
        document.body.classList.add('touch-mode');
    }

    /** Called every frame by Game. prompt = what the action button will do right now (null = nothing in reach). */
    setState(s: { crouched: boolean; light: boolean; prompt?: string | null }) {
        this.btn.crouch.classList.toggle('on', s.crouched);
        this.btn.light.classList.toggle('on', s.light);
        if (s.prompt !== undefined) {
            const has = !!s.prompt;
            this.btn.act.classList.toggle('ready', has);
            const label = has ? s.prompt!.split(' ')[0] : 'Действие';
            if (this.actLabel.textContent !== label) this.actLabel.textContent = label;
        }
    }

    private restPos() {
        const sl = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sal')) || 0;
        const h = window.innerHeight;
        const r = Math.max(56, Math.min(80, h * 0.16));
        return { x: sl + 36 + r, y: h - 30 - r };
    }
    private resetJoy() {
        const p = this.restPos();
        this.joyBase.style.left = `${p.x}px`; this.joyBase.style.top = `${p.y}px`;
        this.joyKnob.style.transform = 'translate(0px, 0px)';
        this.joyBase.classList.remove('active');
    }
    private radius() { return this.joyBase.offsetWidth / 2 || 60; }

    private down(e: PointerEvent) {
        e.preventDefault();
        const leftZone = e.clientX < window.innerWidth * 0.45;
        if (leftZone && this.joyId === null) {
            this.joyId = e.pointerId;
            // if you touch the stick itself, keep it where it is; otherwise it jumps under your thumb
            const rest = this.restPos();
            const onStick = Math.hypot(e.clientX - rest.x, e.clientY - rest.y) < this.radius();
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
            const R = this.radius() * 0.8;
            let dx = e.clientX - this.joyOrigin.x, dy = e.clientY - this.joyOrigin.y;
            const len = Math.hypot(dx, dy);
            if (len > R) { dx *= R / len; dy *= R / len; }
            this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
            const dead = 0.1;
            const nx = dx / R, ny = -dy / R;
            const m = Math.hypot(nx, ny);
            const scale = m < dead ? 0 : (m - dead) / (1 - dead) / (m || 1);
            this.input.touchMove.x = nx * scale; this.input.touchMove.y = ny * scale;
            // pushing the stick all the way forward also runs
            this.input.touchRun = this.runLatched || (ny > 0.92 && len >= R * 0.97);
        } else if (e.pointerId === this.lookId) {
            const k = 1.5 * (360 / Math.max(320, Math.min(window.innerWidth, window.innerHeight))); // same feel on any screen size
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
            this.resetJoy();
        } else if (e.pointerId === this.lookId) this.lookId = null;
    }
}
