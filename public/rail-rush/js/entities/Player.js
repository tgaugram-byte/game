import * as THREE from 'three';
import { curved } from '../utils/Curve.js';
import { LANES } from '../world/WorldGenerator.js';

/** Character skins and hoverboard decks sold in the shop. */
export const SKINS = [
    { name: 'Тимур', price: 0, hood: '#ff2e88', pants: '#26306e', cap: '#19c8d6', skin: '#e0a77a', shoe: '#ffffff', sole: '#ffd23f', pack: '#3a2a6b', hair: null },
    { name: 'Лейла', price: 2500, hood: '#ffd23f', pants: '#1b1033', cap: '#8b5cff', skin: '#c98a62', shoe: '#ff2e88', sole: '#ffffff', pack: '#19c8d6', hair: '#2a1a12' },
    { name: 'Макс', price: 6000, hood: '#2fd36a', pants: '#2a2a33', cap: '#ff7a2e', skin: '#f0c09a', shoe: '#ffd23f', sole: '#1b1033', pack: '#ff2e88', hair: null },
    { name: 'Нур', price: 12000, hood: '#16122b', pants: '#19c8d6', cap: '#ffd23f', skin: '#8d5a3c', shoe: '#19f0e0', sole: '#ff2e88', pack: '#ffd23f', hair: null }
];
export const DECKS = [
    { name: 'Бриз', price: 0, top: '#19c8d6', glow: [0.1, 0.9, 1.0] },
    { name: 'Закат', price: 1500, top: '#ff7a2e', glow: [1.0, 0.45, 0.1] },
    { name: 'Неон', price: 4000, top: '#ff2e88', glow: [1.0, 0.15, 0.6] },
    { name: 'Золото', price: 9000, top: '#ffcb4d', glow: [1.0, 0.8, 0.25] }
];

const GRAV = 46;              // m/s^2 (snappier than real gravity: arcade feel)
const JUMP_V = 14.2;          // apex ~2.2 m, clears low barriers (1.1 m)
const SUPER_V = 19.6;         // apex ~4.2 m, lands on train roofs (3.4 m)
const ROLL_T = 0.62;          // seconds of reduced hitbox
const LANE_K = 15;            // lane change stiffness (exponential lerp)
const COYOTE = 0.1, BUFFER = 0.16;

/**
 * The runner: stylised model built from primitives (cap, hoodie, sneakers, backpack, hoverboard),
 * arcade physics and procedural animation (run cycle, lean, flip, roll, jetpack pose,
 * squash & stretch driven by a damped spring).
 */
export class Player {
    constructor(scene, skin = 0, deck = 0, shadows = true) {
        this.scene = scene; this.shadows = shadows;
        this.root = new THREE.Group(); scene.add(this.root);
        this.build(skin, deck);
        this.reset();
    }

    build(skin, deck) {
        if (this.model) this.root.remove(this.model);
        const sk = SKINS[skin] || SKINS[0], dk = DECKS[deck] || DECKS[0];
        const m = c => curved(new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, metalness: 0.05 }));
        const box = new THREE.BoxGeometry(1, 1, 1), sph = new THREE.SphereGeometry(0.5, 18, 12), cap = new THREE.CapsuleGeometry(0.5, 1, 6, 12);
        const P = this.P = {};
        const model = this.model = new THREE.Group(); this.root.add(model);
        const body = this.body = new THREE.Group(); model.add(body);            // body: flips/rolls rotate this
        const add = (geo, mat, p, s, pos, rot) => { const x = new THREE.Mesh(geo, mat); x.scale.set(...s); x.position.set(...pos); if (rot) x.rotation.set(...rot); x.castShadow = this.shadows; p.add(x); return x; };
        const node = (n, p, pos) => { const g = new THREE.Group(); g.position.set(...pos); p.add(g); P[n] = g; return g; };
        const hood = m(sk.hood), pants = m(sk.pants), skinM = m(sk.skin), capM = m(sk.cap), shoe = m(sk.shoe), sole = m(sk.sole), pack = m(sk.pack), dark = m('#16122b');
        const hips = node('hips', body, [0, 0.95, 0]);
        add(box, pants, hips, [0.46, 0.24, 0.3], [0, 0, 0]);
        const torso = node('torso', hips, [0, 0.12, 0]);
        add(cap, hood, torso, [0.56, 0.3, 0.36], [0, 0.32, 0]);
        add(box, hood, torso, [0.5, 0.12, 0.34], [0, 0.04, 0]);
        add(box, dark, torso, [0.2, 0.16, 0.02], [0, 0.26, -0.18]);                  // hoodie pocket
        add(box, pack, torso, [0.42, 0.5, 0.22], [0, 0.36, 0.27]);                   // backpack
        add(box, m('#ffffff'), torso, [0.3, 0.06, 0.02], [0, 0.5, 0.39]);
        const neon = curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(...dk.glow).multiplyScalar(2.5), toneMapped: false }));
        add(box, neon, torso, [0.04, 0.4, 0.02], [0.17, 0.36, 0.39]);              // glowing strip (bloom)
        // jetpack nozzles + flames (shown only while flying)
        this.jet = new THREE.Group(); torso.add(this.jet); this.jet.visible = false;
        const flameM = curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.6), toneMapped: false, transparent: true, opacity: 0.9 }));
        for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.08, 0.1, 0.3, 10), m('#9aa5b3'), this.jet, [1, 1, 1], [s * 0.13, 0.15, 0.4]); const f = add(new THREE.ConeGeometry(0.1, 0.6, 10), flameM, this.jet, [1, 1, 1], [s * 0.13, -0.25, 0.4], [Math.PI, 0, 0]); f.castShadow = false; f.userData.flame = true; }
        const head = node('head', torso, [0, 0.72, 0]);
        add(sph, skinM, head, [0.42, 0.46, 0.42], [0, 0.18, 0]);
        for (const s of [-1, 1]) { add(sph, dark, head, [0.06, 0.08, 0.04], [s * 0.09, 0.22, -0.2]); add(sph, skinM, head, [0.08, 0.12, 0.08], [s * 0.21, 0.18, 0]); }
        add(box, m('#b5513c'), head, [0.1, 0.03, 0.02], [0, 0.08, -0.205]);
        add(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), capM, head, [0.23, 0.2, 0.23], [0, 0.29, 0]);
        add(box, capM, head, [0.34, 0.035, 0.26], [0, 0.3, -0.25]);                 // brim
        if (sk.hair) { add(cap, m(sk.hair), head, [0.14, 0.24, 0.12], [0, 0.0, 0.25]); }
        // headphones
        add(new THREE.TorusGeometry(0.23, 0.025, 8, 20, Math.PI), dark, head, [1, 1, 1], [0, 0.2, 0], [0, Math.PI / 2, 0]);
        for (const s of [-1, 1]) {
            const arm = node(s < 0 ? 'armL' : 'armR', torso, [s * 0.36, 0.56, 0]);
            add(cap, hood, arm, [0.17, 0.2, 0.17], [0, -0.2, 0]);
            const fore = node(s < 0 ? 'foreL' : 'foreR', arm, [0, -0.36, 0]);
            add(cap, hood, fore, [0.15, 0.16, 0.15], [0, -0.14, 0]); add(sph, skinM, fore, [0.15, 0.15, 0.15], [0, -0.34, 0]);
            const leg = node(s < 0 ? 'legL' : 'legR', hips, [s * 0.13, -0.06, 0]);
            add(cap, pants, leg, [0.2, 0.2, 0.2], [0, -0.22, 0]);
            const shin = node(s < 0 ? 'shinL' : 'shinR', leg, [0, -0.44, 0]);
            add(cap, pants, shin, [0.18, 0.18, 0.18], [0, -0.18, 0]);
            add(box, shoe, shin, [0.22, 0.13, 0.38], [0, -0.42, -0.06]); add(box, sole, shin, [0.23, 0.05, 0.4], [0, -0.5, -0.06]);
        }
        // hoverboard (deck colour from the shop) with an under-glow
        this.board = new THREE.Group(); model.add(this.board); this.board.visible = false;
        const topM = curved(new THREE.MeshStandardMaterial({ color: dk.top, roughness: 0.3, metalness: 0.4 }));
        const glowM = curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(...dk.glow).multiplyScalar(3), toneMapped: false }));
        add(new THREE.CapsuleGeometry(0.36, 0.9, 4, 12), topM, this.board, [1, 0.12, 1], [0, 0.1, 0], [Math.PI / 2, 0, 0]);
        add(box, glowM, this.board, [0.55, 0.03, 1.2], [0, 0.03, 0]).castShadow = false;
        add(box, m('#ffffff'), this.board, [0.6, 0.02, 0.12], [0, 0.17, -0.45]);
    }

    reset() {
        Object.assign(this, {
            lane: 1, prevLane: 1, x: 0, y: 0, z: 0, vy: 0, grounded: true, airT: 0,
            roll: 0, rollQueued: false, jumpBuf: 0, coyote: 0, flip: 0, flipping: false,
            sq: 1, sqV: 0, lean: 0, phase: 0, prevX: 0, invuln: 0, chaser: 0, dead: false,
            power: { jet: 0, shoes: 0, magnet: 0, board: 0 }
        });
        this.root.position.set(0, 0, 0); this.body.rotation.set(0, 0, 0); this.model.rotation.set(0, 0, 0);
    }
    get height() { return this.roll > 0 ? 0.85 : 1.75; }

    /** Input -> intent. Returns a sound name for the caller to play, or null. */
    action(a) {
        if (this.dead) return null;
        if (a === 'left' || a === 'right') {
            const nl = Math.max(0, Math.min(2, this.lane + (a === 'left' ? -1 : 1)));
            if (nl === this.lane) return 'bump';
            this.prevLane = this.lane; this.lane = nl; return 'swipe';
        }
        if (this.power.jet > 0) return null;
        if (a === 'up') {
            if (this.grounded || this.coyote > 0) return this.doJump();
            this.jumpBuf = BUFFER; return null;                    // buffered: fires on landing
        }
        if (a === 'down') {
            if (!this.grounded) { this.vy = Math.min(this.vy, -34); this.rollQueued = true; this.jumpBuf = 0; return 'roll'; } // slam down
            this.roll = ROLL_T; return 'roll';
        }
        return null;
    }
    doJump() {
        const sup = this.power.shoes > 0;
        this.vy = sup ? SUPER_V : JUMP_V; this.grounded = false; this.coyote = 0; this.roll = 0; this.jumpBuf = 0;
        this.sqV = 7;                                            // stretch impulse
        this.flipping = sup || Math.random() < 0.18; this.flip = 0;
        return sup ? 'superJump' : 'jump';
    }

    /**
     * Physics step. surface(x,z,y) gives the floor height under the player.
     * Returns events: { landed: impactSpeed, jumped: soundName }
     */
    update(dt, speed, surface) {
        const ev = {};
        for (const k in this.power) if (this.power[k] > 0) this.power[k] = Math.max(0, this.power[k] - dt);
        this.invuln = Math.max(0, this.invuln - dt); this.chaser = Math.max(0, this.chaser - dt);
        this.roll = Math.max(0, this.roll - dt); this.jumpBuf = Math.max(0, this.jumpBuf - dt); this.coyote = Math.max(0, this.coyote - dt);
        // lanes: exponential lerp is frame-rate independent: x += (target - x) * (1 - e^(-k dt))
        this.prevX = this.x;
        this.x += (LANES[this.lane] - this.x) * (1 - Math.exp(-LANE_K * dt));
        const latV = (this.x - this.prevX) / Math.max(dt, 1e-4);
        // vertical: parabolic jump under constant gravity, or hover at altitude with the jetpack
        const floor = surface(this.x, this.z, this.y);
        if (this.power.jet > 0) {
            this.y += (10 - this.y) * (1 - Math.exp(-3 * dt)); this.vy = 0; this.grounded = false; this.flipping = false;
        } else {
            this.vy -= GRAV * dt; this.y += this.vy * dt;
            if (this.y <= floor) {
                if (!this.grounded) {
                    ev.landed = -this.vy; this.sqV = -Math.min(9, 2 + -this.vy * 0.35); // squash on impact
                    if (this.rollQueued) { this.roll = ROLL_T; this.rollQueued = false; }
                    if (this.jumpBuf > 0) { this.y = floor; ev.jumped = this.doJump(); }
                }
                if (!ev.jumped) { this.y = floor; this.vy = 0; this.grounded = true; }
            } else if (this.grounded && this.y > floor + 0.05) { this.grounded = false; this.coyote = COYOTE; }  // ran off a roof
        }
        if (!this.grounded) this.airT += dt; else this.airT = 0;
        // squash & stretch: damped spring on vertical scale around 1, volume-preserving in X/Z
        const k = 260, c = 16; this.sqV += (-k * (this.sq - 1) - c * this.sqV) * dt; this.sq += this.sqV * dt;
        this.sq = Math.max(0.6, Math.min(1.4, this.sq));
        // animation
        this.phase += dt * speed * 0.62;
        this.animate(dt, latV);
        this.root.position.set(this.x, this.y, this.z);
        return ev;
    }

    animate(dt, latV) {
        const P = this.P, s = Math.sin(this.phase), c = Math.cos(this.phase);
        const flying = this.power.jet > 0, boarding = this.power.board > 0 && this.grounded && !flying;
        this.jet.visible = flying;
        if (flying) for (const ch of this.jet.children) if (ch.userData.flame) ch.scale.y = 0.8 + Math.random() * 0.6;
        this.board.visible = this.power.board > 0;
        // lean into lane changes (rotation around the running axis), slight yaw
        this.lean += (-latV * 0.045 - this.lean) * Math.min(1, dt * 10);
        this.model.rotation.set(0, Math.PI + latV * 0.02, this.lean);
        const sx = 1 / Math.sqrt(this.sq);
        if (this.roll > 0) {
            // tuck and roll forward: full turn over the roll
            const k = 1 - this.roll / ROLL_T;
            this.body.rotation.x = -k * Math.PI * 2; this.body.position.y = 0.45; this.body.scale.set(1, 0.62, 1);
            P.legL.rotation.x = P.legR.rotation.x = -1.6; P.shinL.rotation.x = P.shinR.rotation.x = 2.2; P.armL.rotation.x = P.armR.rotation.x = -1.2;
            return;
        }
        this.body.position.y = 0; this.body.scale.set(sx, this.sq, sx);
        if (flying) {
            P.legL.rotation.x = 0.3 + s * 0.08; P.legR.rotation.x = 0.4 - s * 0.08; P.shinL.rotation.x = P.shinR.rotation.x = 0.6;
            P.armL.rotation.set(0.5, 0, -0.35); P.armR.rotation.set(0.5, 0, 0.35); P.foreL.rotation.x = P.foreR.rotation.x = -0.4;
            P.torso.rotation.x = -0.45; this.body.rotation.x = 0; return;
        }
        if (!this.grounded) {
            // airborne pose; optional 360 flip spread over the expected air time
            P.legL.rotation.x = 0.9; P.legR.rotation.x = -0.4; P.shinL.rotation.x = 1.4; P.shinR.rotation.x = 0.4;
            P.armL.rotation.set(-2.5, 0, -0.2); P.armR.rotation.set(-2.3, 0, 0.2); P.foreL.rotation.x = P.foreR.rotation.x = 0;
            P.torso.rotation.x = -0.05;
            if (this.flipping) { const T = 2 * (this.power.shoes > 0 ? SUPER_V : JUMP_V) / GRAV; this.flip = Math.min(1, this.airT / (T * 0.9)); this.body.rotation.x = -this.flip * Math.PI * 2; }
            else this.body.rotation.x = 0;
            return;
        }
        this.body.rotation.x = 0;
        if (boarding) {
            P.legL.rotation.x = 0.45; P.legR.rotation.x = -0.25; P.shinL.rotation.x = P.shinR.rotation.x = 0.5;
            P.armL.rotation.set(-0.4, 0, -0.9); P.armR.rotation.set(0.3, 0, 0.9); P.foreL.rotation.x = P.foreR.rotation.x = -0.3;
            P.torso.rotation.x = -0.28; P.hips.position.y = 0.86 + Math.sin(this.phase * 0.5) * 0.03; return;
        }
        // run cycle: thighs and arms counter-swing, knees bend on the back-swing, body bobs twice per cycle
        P.legL.rotation.x = s * 0.95; P.legR.rotation.x = -s * 0.95;
        P.shinL.rotation.x = Math.max(0, -s) * 1.5 + 0.2; P.shinR.rotation.x = Math.max(0, s) * 1.5 + 0.2;
        P.armL.rotation.set(-s * 0.95, 0, -0.1); P.armR.rotation.set(s * 0.95, 0, 0.1); P.foreL.rotation.x = P.foreR.rotation.x = -1.2;
        P.hips.position.y = 0.95 + Math.abs(c) * 0.09; P.torso.rotation.x = -0.2; P.torso.rotation.y = s * 0.12;
    }
}
