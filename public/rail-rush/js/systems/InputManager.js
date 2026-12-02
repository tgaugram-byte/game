/**
 * Keyboard + touch/mouse swipes with minimal latency and input buffering.
 *
 * - Swipes fire on pointermove as soon as the finger travels past a small threshold
 *   (no need to lift the finger), so a quick flick registers in ~1 frame.
 * - After a swipe the gesture re-arms from the current point, so one long drag can chain
 *   "left then up" without lifting.
 * - Actions go into a queue with timestamps; the game consumes them each frame and the
 *   Player keeps short buffers (e.g. a jump pressed 0.15 s before landing still happens).
 * - Double tap / double click = hoverboard. Space = hoverboard too.
 */
export class InputManager {
    constructor(target) {
        this.queue = []; this.enabled = true; this.onPause = null;
        this.start = null; this.lastTap = 0;
        const keys = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'board' };
        addEventListener('keydown', e => {
            if (e.repeat) return;
            if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause?.(); return; }
            const a = keys[e.code]; if (a) { e.preventDefault(); this.push(a); }
        });
        target.addEventListener('pointerdown', e => { this.start = { x: e.clientX, y: e.clientY, t: performance.now(), swiped: false, id: e.pointerId }; this.onFirstGesture?.(); });
        target.addEventListener('pointermove', e => {
            const s = this.start; if (!s || s.id !== e.pointerId) return;
            const dx = e.clientX - s.x, dy = e.clientY - s.y;
            const th = Math.max(18, Math.min(innerWidth, innerHeight) * 0.04);
            if (Math.hypot(dx, dy) < th) return;
            this.push(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
            s.x = e.clientX; s.y = e.clientY; s.swiped = true; // re-arm for chained swipes
        });
        const end = e => {
            const s = this.start; if (!s || s.id !== e.pointerId) return;
            if (!s.swiped && performance.now() - s.t < 260) {
                const now = performance.now();
                if (now - this.lastTap < 330) { this.push('board'); this.lastTap = 0; } else this.lastTap = now;
            }
            this.start = null;
        };
        target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end);
        target.addEventListener('contextmenu', e => e.preventDefault());
    }
    push(a) { if (this.enabled) this.queue.push({ a, t: performance.now() }); }
    /** Returns queued actions (oldest first) and clears the queue. Stale actions (>250 ms) are dropped. */
    drain() { const now = performance.now(); const q = this.queue.filter(x => now - x.t < 250); this.queue.length = 0; return q; }
    clear() { this.queue.length = 0; }
}
