import type { Input } from '../combat/fighter';
import { NOIN } from '../combat/fighter';
/**
 * Keyboard (remappable) + touch controls (joystick: move / up = jump / down = crouch; buttons: punch, kick,
 * heavy, block, jump, dash, ability). Produces the Input struct the combat core consumes each step.
 */
export class InputManager {
    keys = new Set<string>(); map: Record<string, string>; touch = { l: false, r: false, u: false, d: false, J: false, K: false, L: false, U: false, D: false, I: false, jump: false };
    pad: HTMLElement | null = null; capture: ((code: string) => void) | null = null;
    constructor(map: Record<string, string>) {
        this.map = map;
        addEventListener('keydown', e => { if (this.capture) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; } this.keys.add(e.code); if (Object.values(this.map).includes(e.code)) e.preventDefault(); });
        addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    }
    read(): Input {
        const k = this.keys, m = this.map, t = this.touch, i = NOIN();
        i.l = k.has(m.left) || k.has('ArrowLeft') || t.l; i.r = k.has(m.right) || k.has('ArrowRight') || t.r; i.u = k.has(m.up) || k.has('ArrowUp') || t.u || t.jump; i.d = k.has(m.down) || k.has('ArrowDown') || t.d;
        i.J = k.has(m.punch) || t.J; i.K = k.has(m.kick) || t.K; i.L = k.has(m.heavy) || t.L; i.U = k.has(m.block) || t.U; i.D = k.has(m.dash) || k.has('ShiftRight') || t.D; i.I = k.has(m.special) || t.I;
        return i;
    }
    /** Build the on-screen touch layout (joystick + 7 buttons) inside the given element. */
    buildTouch(root: HTMLElement) {
        root.innerHTML = `<div class="joy"><div class="joy-ring"><div class="joy-knob"></div></div></div>
        <div class="tbtns"><button data-b="J" class="tb tb-j">✊</button><button data-b="K" class="tb tb-k">🦶</button><button data-b="L" class="tb tb-l">⚔</button><button data-b="U" class="tb tb-u">🛡</button><button data-b="jump" class="tb tb-w">⤒</button><button data-b="D" class="tb tb-d">»</button><button data-b="I" class="tb tb-i">✦</button></div>`;
        root.querySelectorAll('.tb').forEach(b => { b.innerHTML = { J: 'РУКА', K: 'НОГА', L: 'СИЛА', U: 'БЛОК', jump: 'ПРЫЖОК', D: 'РЫВОК', I: 'СПОСОБН.' }[(b as HTMLElement).dataset.b!]!; });
        const t = this.touch as any;
        root.querySelectorAll<HTMLElement>('.tb').forEach(b => {
            const k = b.dataset.b!; const on = (e: Event) => { e.preventDefault(); t[k] = true; b.classList.add('on'); navigator.vibrate?.(8); }; const off = (e: Event) => { e.preventDefault(); t[k] = false; b.classList.remove('on'); };
            b.addEventListener('touchstart', on, { passive: false }); b.addEventListener('touchend', off); b.addEventListener('touchcancel', off); b.addEventListener('mousedown', on); b.addEventListener('mouseup', off); b.addEventListener('mouseleave', off);
        });
        const joy = root.querySelector<HTMLElement>('.joy')!, ring = root.querySelector<HTMLElement>('.joy-ring')!, knob = root.querySelector<HTMLElement>('.joy-knob')!;
        let id: number | null = null, cx = 0, cy = 0;
        const move = (x: number, y: number) => { let dx = x - cx, dy = y - cy; const l = Math.hypot(dx, dy), R = 50; if (l > R) { dx *= R / l; dy *= R / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; t.l = dx < -16; t.r = dx > 16; t.u = dy < -30; t.d = dy > 26; };
        joy.addEventListener('touchstart', e => { const T = e.changedTouches[0]; id = T.identifier; const r = ring.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(T.clientX, T.clientY); e.preventDefault(); }, { passive: false });
        joy.addEventListener('touchmove', e => { for (const T of Array.from(e.changedTouches)) if (T.identifier === id) move(T.clientX, T.clientY); e.preventDefault(); }, { passive: false });
        const end = (e: TouchEvent) => { for (const T of Array.from(e.changedTouches)) if (T.identifier === id) { id = null; knob.style.transform = ''; t.l = t.r = t.u = t.d = false; } };
        joy.addEventListener('touchend', end); joy.addEventListener('touchcancel', end);
        this.pad = root;
    }
    clearTouch() { for (const k in this.touch) (this.touch as any)[k] = false; }
}
