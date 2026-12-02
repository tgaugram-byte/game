/** Normalised input shared by keyboard/mouse and touch. Consumers read and the manager resets deltas each frame. */
export class InputManager {
    move = { x: 0, y: 0 };          // -1..1, y forward
    look = { x: 0, y: 0 };          // accumulated pixels-equivalent this frame
    run = false;
    crouchToggle = false;           // edge
    flashlightToggle = false;       // edge
    pauseToggle = false;            // edge
    interact = false;               // edge
    invToggle = false;              // edge
    touchMove = { x: 0, y: 0 };
    touchRun = false;
    private keys = new Set<string>();
    pointerLocked = false;
    lookSensitivity = 1;

    constructor(private canvas: HTMLCanvasElement) {
        window.addEventListener('keydown', e => {
            if (e.repeat) return;
            this.keys.add(e.code);
            if (e.code === 'KeyC' || e.code === 'ControlLeft') this.crouchToggle = true;
            if (e.code === 'KeyF') this.flashlightToggle = true;
            if (e.code === 'Escape' || e.code === 'KeyP') this.pauseToggle = true;
            if (e.code === 'KeyE') this.interact = true;
            if (e.code === 'KeyI' || e.code === 'Tab') { this.invToggle = true; e.preventDefault(); }
        });
        window.addEventListener('keyup', e => this.keys.delete(e.code));
        window.addEventListener('blur', () => this.keys.clear());
        document.addEventListener('pointerlockchange', () => { this.pointerLocked = document.pointerLockElement === this.canvas; });
        window.addEventListener('mousedown', e => { if (this.pointerLocked && e.button === 0) this.interact = true; });
        window.addEventListener('mousemove', e => {
            if (!this.pointerLocked) return;
            this.look.x += e.movementX * 0.9;
            this.look.y += e.movementY * 0.9;
        });
    }

    requestPointerLock() {
        if (!('ontouchstart' in window)) this.canvas.requestPointerLock?.();
    }

    /** Called once per frame before gameplay reads input. */
    sample() {
        const k = (c: string) => this.keys.has(c) ? 1 : 0;
        let x = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
        let y = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
        x += this.touchMove.x; y += this.touchMove.y;
        const len = Math.hypot(x, y);
        if (len > 1) { x /= len; y /= len; }
        this.move.x = x; this.move.y = y;
        this.run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchRun;
    }

    endFrame() {
        this.look.x = 0; this.look.y = 0;
        this.crouchToggle = false; this.flashlightToggle = false; this.pauseToggle = false; this.interact = false; this.invToggle = false;
    }
}
