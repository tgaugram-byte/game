/** Desktop (pointer lock + WASD) and touch (left joystick, right-side look drag, action buttons). */
export class Input {
    keys = new Set<string>(); look = { x: 0, y: 0 }; move = { x: 0, y: 0 }; touch = false; btn = { run: false, crouch: false }; onAction: (a: string) => void = () => {}; sens = 1;
    constructor(public el: HTMLElement) {
        addEventListener('keydown', e => { this.keys.add(e.code); if (e.code === 'KeyF') this.onAction('flash'); if (e.code === 'KeyE') this.onAction('use'); if (e.code === 'Escape') this.onAction('pause'); });
        addEventListener('keyup', e => this.keys.delete(e.code));
        addEventListener('mousemove', e => { if (document.pointerLockElement === el) { this.look.x += e.movementX * 0.0022 * this.sens; this.look.y += e.movementY * 0.0022 * this.sens; } });
    }
    lock() { if (!this.touch) this.el.requestPointerLock?.(); }
    buildTouch(root: HTMLElement) {
        this.touch = true; root.innerHTML = `<div class="tz tl"><div class="jr"><div class="jk"></div></div></div><div class="tz tr"></div><div class="tbs"><button data-a="run">БЕГ</button><button data-a="crouch">ПРИСЕСТЬ</button><button data-a="flash">ФОНАРЬ</button><button data-a="use">ВЗЯТЬ</button></div>`;
        const jr = root.querySelector<HTMLElement>('.jr')!, jk = root.querySelector<HTMLElement>('.jk')!, tl = root.querySelector<HTMLElement>('.tl')!, tr = root.querySelector<HTMLElement>('.tr')!;
        let jid: number | null = null, lid: number | null = null, cx = 0, cy = 0, lx = 0, ly = 0;
        tl.addEventListener('touchstart', e => { const t = e.changedTouches[0]; jid = t.identifier; cx = t.clientX; cy = t.clientY; jr.style.left = cx - 60 + 'px'; jr.style.top = cy - 60 + 'px'; jr.style.opacity = '1'; e.preventDefault(); }, { passive: false });
        tl.addEventListener('touchmove', e => { for (const t of Array.from(e.changedTouches)) if (t.identifier === jid) { let dx = t.clientX - cx, dy = t.clientY - cy; const l = Math.hypot(dx, dy); if (l > 55) { dx *= 55 / l; dy *= 55 / l; } jk.style.transform = `translate(${dx}px,${dy}px)`; this.move.x = dx / 55; this.move.y = dy / 55; } e.preventDefault(); }, { passive: false });
        const je = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) if (t.identifier === jid) { jid = null; this.move.x = this.move.y = 0; jk.style.transform = ''; jr.style.opacity = '0.35'; } };
        tl.addEventListener('touchend', je); tl.addEventListener('touchcancel', je);
        tr.addEventListener('touchstart', e => { const t = e.changedTouches[0]; lid = t.identifier; lx = t.clientX; ly = t.clientY; e.preventDefault(); }, { passive: false });
        tr.addEventListener('touchmove', e => { for (const t of Array.from(e.changedTouches)) if (t.identifier === lid) { this.look.x += (t.clientX - lx) * 0.006 * this.sens; this.look.y += (t.clientY - ly) * 0.006 * this.sens; lx = t.clientX; ly = t.clientY; } e.preventDefault(); }, { passive: false });
        root.querySelectorAll<HTMLElement>('.tbs button').forEach(b => { const a = b.dataset.a!;
            b.addEventListener('touchstart', e => { e.preventDefault(); if (a === 'run' || a === 'crouch') { (this.btn as any)[a] = !(this.btn as any)[a]; b.classList.toggle('on', (this.btn as any)[a]); } else this.onAction(a); navigator.vibrate?.(10); }, { passive: false }); });
    }
    axes() { const k = this.keys; let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), y = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0); x += this.move.x; y += this.move.y; const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; }
    running() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.btn.run; }
    crouching() { return this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.btn.crouch; }
}
