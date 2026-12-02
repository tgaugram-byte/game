import * as pc from 'playcanvas';
import type { Physics } from '../physics/Physics';
import type { DoorSystem, Door } from '../world/Doors';
import { NavGraph } from './NavGraph';
import { bus } from '../core/EventBus';
import { latheMesh } from '../world/Lamps';
import { roomAt, levelOfY } from '../level/LevelData';

export interface PlayerView { pos: pc.Vec3; eye: pc.Vec3; crouched: boolean; hidden: boolean; lit: boolean; collider: unknown; }
export type EnemyState = 'Idle' | 'Patrol' | 'Suspicious' | 'Investigate' | 'Search' | 'Chase' | 'LostTarget' | 'ReturnToPatrol' | 'Caught';

/** Patrol stops for night 1 (docs/LEVEL_DESIGN.md section 10): position + what he does there. */
const PATROL: { p: [number, number, number]; idle: [number, number] }[] = [
    { p: [13.4, 0, 10.6], idle: [12, 22] }, // living room, by the radio
    { p: [16.4, 0, 2.6], idle: [5, 9] },    // dining room, the clock
    { p: [1.6, 0, 1.8], idle: [6, 10] },    // kitchen, the stove
    { p: [8.6, 0, 10.4], idle: [4, 7] },    // checks the front door
    { p: [8.2, 3.05, 6.5], idle: [5, 9] },  // upstairs, listening over the rail
    { p: [13.2, 3.05, 3.4], idle: [10, 18] }, // his bedroom
    { p: [9.0, 3.05, 9.75], idle: [5, 10] }, // outside the tenant's door
    { p: [4.0, 3.05, 9.75], idle: [3, 6] }  // second corridor
];

const EYE = 1.74;

export class Enemy {
    readonly root = new pc.Entity('orrin');
    pos = new pc.Vec3();
    yaw = 0;
    state: EnemyState = 'Idle';
    private parts: Record<string, pc.Entity> = {};
    private path: number[] = [];
    private pathI = 0;
    private goal = new pc.Vec3();
    private speed = 0;
    private moving = false;
    private stateT = 0;
    private waitT = 0;
    private patrolI = 0;
    private suspicion = 0;
    private lastSeen: pc.Vec3 | null = null;
    private lastSeenVel = new pc.Vec3();
    private searchLeft = 0;
    private lookTarget: pc.Vec3 | null = null;
    private headYaw = 0; private headPitch = 0;
    private walkPhase = 0; private stepDist = 0;
    private openingDoor: { door: Door; t: number } | null = null;
    private relock: { door: Door; until: number }[] = [];
    private senseT = 0;
    private replanT = 0;
    private visibleNow = false;
    seenHiding = false;
    hidePos: pc.Vec3 | null = null;
    hearMult = 1;
    /** Extra patrol stops unlocked on later nights. */
    extraStops: { p: [number, number, number]; idle: [number, number] }[] = [];
    speedMult = 1;
    lastContact = 0;
    private time = 0;
    private mutterT = 6;
    private snapT = 2; private snapDur = 0; private snapRoll = 0; private snapYaw = 0;
    private static LINES: Record<string, string[]> = {
        calm: ['Тише... я тебя слышу.', 'Ида, ты спишь?', 'Седьмой опять не спит.', 'Все окна закрыты. Все.', 'Хороший голос. Очень хороший.'],
        search: ['Я знаю, ты здесь.', 'Выходи. Я не сержусь.', 'Скрипнула... третья доска.', 'Дыши тише. Я слышу, как ты дышишь.'],
        chase: ['Стой!', 'Не убегай от меня!', 'Вернись в свою комнату!']
    };

    constructor(app: pc.AppBase, private physics: Physics, readonly nav: NavGraph, private doors: DoorSystem, private player: () => PlayerView) {
        this.buildFigure(app);
        this.root.setLocalScale(0.94, 1.12, 0.94); // too tall and too thin
        app.root.addChild(this.root);
        bus.on('noise', e => this.hear(new pc.Vec3(...e.pos), e.radius, e.source));
    }

    // ------------------------------------------------------------ figure
    private buildFigure(app: pc.AppBase) {
        const dev = app.graphicsDevice;
        const m = (c: [number, number, number], gloss = 0.25, em?: [number, number, number], ei = 1) => {
            const x = new pc.StandardMaterial(); x.diffuse = new pc.Color(...c); x.gloss = gloss; x.useMetalness = true; x.metalness = 0; x.cull = pc.CULLFACE_NONE;
            if (em) { x.emissive = new pc.Color(...em); x.emissiveIntensity = ei; } x.update(); return x;
        };
        const wool = m([0.16, 0.14, 0.1], 0.08), shirt = m([0.3, 0.29, 0.26], 0.15), trousers = m([0.1, 0.1, 0.11], 0.12);
        const skin = m([0.46, 0.45, 0.43], 0.5, [0.025, 0.026, 0.028]), skinDark = m([0.2, 0.12, 0.12], 0.3), hair = m([0.62, 0.62, 0.6], 0.2);
        const sclera = m([0.0, 0.0, 0.0], 0.9), pupil = m([0, 0, 0], 0.9, [1.0, 0.92, 0.75], 4);
        const voidM = m([0, 0, 0], 0), teeth = m([0.62, 0.56, 0.42], 0.6), blood = m([0.2, 0.01, 0.01], 0.75);
        const glint = m([0, 0, 0], 0.9, [0.9, 0.95, 1.0], 1.6);
        const frame = m([0.05, 0.04, 0.03], 0.6), wood = m([0.3, 0.19, 0.1], 0.5), led = m([0.1, 0.02, 0], 0.5, [1.0, 0.45, 0.1], 5), slipper = m([0.22, 0.07, 0.06], 0.1);
        const P = this.parts;
        const node = (name: string, parent: pc.Entity, x: number, y: number, z: number) => { const e = new pc.Entity(name); e.setLocalPosition(x, y, z); parent.addChild(e); P[name] = e; return e; };
        const shape = (parent: pc.Entity, type: any, mat: pc.Material, sc: [number, number, number], at: [number, number, number] = [0, 0, 0], rot?: [number, number, number]) => {
            const e = new pc.Entity(type); e.addComponent('render', { type, material: mat, castShadows: true });
            e.setLocalScale(...sc); e.setLocalPosition(...at); if (rot) e.setLocalEulerAngles(...rot); parent.addChild(e); return e;
        };
        const lathe = (parent: pc.Entity, prof: [number, number][], mat: pc.Material, sc: [number, number, number] = [1, 1, 1], at: [number, number, number] = [0, 0, 0]) => {
            const e = new pc.Entity('lathe');
            e.addComponent('render', { meshInstances: [new pc.MeshInstance(latheMesh(dev, prof, 20), mat)], castShadows: true });
            e.setLocalScale(...sc); e.setLocalPosition(...at); parent.addChild(e); return e;
        };
        const hips = node('hips', this.root, 0, 0.98, 0);
        lathe(hips, [[0.0, -0.08], [0.15, -0.07], [0.17, 0.0], [0.16, 0.1], [0.0, 0.11]], trousers, [1, 1, 0.68]);
        const spine = node('spine', hips, 0, 0.08, 0);
        // sunken, narrow chest under a long sagging cardigan
        lathe(spine, [[0.0, -0.05], [0.17, -0.04], [0.16, 0.12], [0.145, 0.26], [0.17, 0.42], [0.2, 0.53], [0.14, 0.6], [0.06, 0.63], [0.0, 0.63]], wool, [1, 1, 0.62]);
        lathe(spine, [[0.0, -0.18], [0.185, -0.17], [0.175, -0.04], [0.0, -0.03]], wool, [1, 1, 0.66]);        // cardigan hem
        shape(spine, 'box', shirt, [0.07, 0.16, 0.02], [0, 0.52, 0.112], [-12, 0, 0]);
        for (let i = 0; i < 4; i++) shape(spine, 'sphere', frame, [0.012, 0.012, 0.008], [0.012, 0.42 - i * 0.11, 0.115]); // buttons
        // home-made hearing amplifier: wooden box, valve glow, wire to the ear
        shape(spine, 'box', wood, [0.15, 0.1, 0.065], [0.05, 0.32, 0.135]);
        shape(spine, 'sphere', led, [0.024, 0.024, 0.024], [0.1, 0.345, 0.17]);
        shape(spine, 'cylinder', frame, [0.006, 0.4, 0.006], [0.1, 0.56, 0.11], [6, 0, -14]);
        const glow = new pc.Entity('valve_glow');
        glow.addComponent('light', { type: 'omni', color: new pc.Color(1, 0.45, 0.12), intensity: 0.5, range: 1.4, castShadows: false });
        glow.setLocalPosition(0.1, 0.36, 0.25); spine.addChild(glow);
        const neck = node('neck', spine, 0, 0.6, 0.04);
        lathe(neck, [[0.045, 0], [0.034, 0.1], [0.032, 0.17], [0.042, 0.23]], skin);
        const head = node('head', neck, 0, 0.22, 0.015);
        // long, gaunt skull
        lathe(head, [[0.0, -0.02], [0.04, -0.015], [0.058, 0.02], [0.07, 0.07], [0.082, 0.13], [0.092, 0.19], [0.094, 0.24], [0.08, 0.29], [0.045, 0.32], [0.0, 0.33]], skin, [0.95, 1.08, 1.08]);
        lathe(head, [[0.0, 0.2], [0.097, 0.205], [0.098, 0.25], [0.08, 0.3], [0.0, 0.31]], hair, [0.97, 1.1, 1.1], [0, 0, -0.012]); // thin grey hair
        shape(head, 'box', skinDark, [0.14, 0.025, 0.03], [0, 0.205, 0.085]);   // heavy brow shadow
        shape(head, 'cone', skin, [0.03, 0.06, 0.035], [0, 0.155, 0.1], [80, 0, 0]); // nose
        // the mouth: hangs open far too wide, a dark hole with yellow teeth; it opens further when he hunts
        const jaw = node('jaw', head, 0, 0.11, 0.07);
        shape(jaw, 'sphere', voidM, [0.06, 0.15, 0.04], [0, -0.06, 0.012]);
        for (let k = 0; k < 7; k++) shape(jaw, 'box', teeth, [0.007, 0.016, 0.006], [-0.024 + k * 0.008, -0.0, 0.03]);
        for (let k = 0; k < 6; k++) shape(jaw, 'box', teeth, [0.007, 0.014, 0.006], [-0.02 + k * 0.008, -0.125, 0.026]);
        shape(jaw, 'box', blood, [0.05, 0.05, 0.004], [0, -0.16, 0.03]);
        for (const sx of [-1, 1]) shape(jaw, 'box', blood, [0.006, 0.09, 0.004], [sx * 0.022, -0.2, 0.032]);
        for (const sx of [-1, 1]) {
            shape(head, 'sphere', skinDark, [0.05, 0.035, 0.03], [sx * 0.036, 0.18, 0.078]);  // sunken sockets
            // eyes magnified by the thick lenses: too big, unblinking, tiny pupils
            shape(head, 'sphere', sclera, [0.042, 0.042, 0.03], [sx * 0.036, 0.182, 0.092]);
            shape(head, 'sphere', pupil, [0.009, 0.009, 0.006], [sx * 0.036, 0.181, 0.107]);
            shape(head, 'sphere', glint, [0.008, 0.008, 0.004], [sx * 0.037 + 0.012, 0.194, 0.118]); // light caught in the thick lens
            shape(head, 'torus', frame, [0.07, 0.03, 0.07], [sx * 0.037, 0.182, 0.112], [90, 0, 0]);
            shape(head, 'sphere', skin, [0.025, 0.055, 0.035], [sx * 0.093, 0.165, 0.0]);      // ears
        }
        shape(head, 'box', frame, [0.03, 0.006, 0.006], [0, 0.19, 0.114]);
        shape(head, 'box', m([0.08, 0.07, 0.06]), [0.025, 0.035, 0.022], [0.1, 0.16, 0.01]);  // ear piece
        for (const side of [-1, 1]) {
            const sd = side < 0 ? 'L' : 'R';
            const sh = node('shoulder' + sd, spine, side * 0.21, 0.53, 0);
            lathe(sh, [[0.055, 0.02], [0.045, -0.16], [0.036, -0.42]], wool);
            const el = node('elbow' + sd, sh, 0, -0.43, 0);
            lathe(el, [[0.036, 0.0], [0.028, -0.22], [0.022, -0.42]], skin);
            const hand = node('hand' + sd, el, 0, -0.43, 0);
            shape(hand, 'box', skin, [0.06, 0.08, 0.022], [0, -0.04, 0]);
            // long thin fingers
            for (let f = 0; f < 4; f++) { const fy = -0.19 - (f === 1 || f === 2 ? 0.02 : 0); shape(hand, 'capsule', skin, [0.01, 0.17, 0.01], [-0.022 + f * 0.0145, fy, 0.004], [6, 0, 0]); shape(hand, 'cone', skinDark, [0.009, 0.03, 0.009], [-0.022 + f * 0.0145, fy - 0.17, -0.004], [186, 0, 0]); }
            shape(hand, 'capsule', skin, [0.012, 0.07, 0.012], [side * -0.035, -0.07, 0.012], [20, 0, side * 35]);
            const hp = node('hip' + sd, hips, side * 0.095, -0.03, 0);
            lathe(hp, [[0.075, 0.02], [0.068, -0.2], [0.05, -0.45]], trousers);
            const kn = node('knee' + sd, hp, 0, -0.46, 0);
            lathe(kn, [[0.05, 0.0], [0.045, -0.2], [0.038, -0.45]], trousers);
            const an = node('ankle' + sd, kn, 0, -0.47, 0);
            shape(an, 'box', slipper, [0.1, 0.07, 0.27], [0, -0.01, 0.06]);
        }
    }

    /** Catch: he grabs and leans into the player's face (camera is turned by the game). */
    lunge(towards: pc.Vec3) {
        const d = towards.clone().sub(this.pos); d.y = 0;
        const len = d.length() || 1;
        this.yaw = Math.atan2(d.x, d.z) * pc.math.RAD_TO_DEG;
        if (len > 0.7) this.pos.add(d.mulScalar((len - 0.7) / len));
        this.lookTarget = towards.clone().add(new pc.Vec3(0, 1.5, 0));
        this.headYaw = 0; this.headPitch = 0;
        this.animate(0.016);
    }

    // ------------------------------------------------------------ control
    spawn(p: pc.Vec3, state: EnemyState = 'Idle', wait = 20) {
        this.pos.copy(p); this.setState(state); this.waitT = wait; this.path = []; this.suspicion = 0; this.lastSeen = null; this.seenHiding = false;
        this.openingDoor = null;
    }

    private setState(s: EnemyState) {
        if (s === this.state) return;
        this.state = s; this.stateT = 0;
        bus.emit('enemy:state', { state: s });
    }

    private goTo(target: pc.Vec3) {
        const a = this.nav.nearest(this.pos, false), b = this.nav.nearest(target, false);
        const r = this.nav.path(a.id, b.id);
        this.goal.copy(target);
        this.path = r ? r.ids : [];
        this.pathI = 0;
        this.moving = true;
    }

    /** Effective distance a sound travels to him: path length + closed doors + floors. */
    private soundDistance(src: pc.Vec3) {
        const a = this.nav.nearest(this.pos, false), b = this.nav.nearest(src, false);
        const r = this.nav.path(a.id, b.id, id => { const d = this.doors.get(id); return d && !d.open ? 4 : 0; });
        return (r ? r.cost : this.pos.distance(src) * 2) + a.p.distance(this.pos) + b.p.distance(src);
    }

    private hear(src: pc.Vec3, radius: number, source: string) {
        if (this.state === 'Chase' || this.state === 'Caught' || source === 'enemy') return;
        const eff = this.soundDistance(src);
        const r = radius * this.hearMult;
        if (eff > r) return;
        // he gets an approximate position: error grows with distance
        const err = Math.min(2.5, eff * 0.12);
        const guess = src.clone().add(new pc.Vec3((Math.random() - 0.5) * err, 0, (Math.random() - 0.5) * err));
        this.lookTarget = guess.clone().add(new pc.Vec3(0, 1.2, 0));
        if (eff < r * 0.5 || this.state === 'Suspicious' || this.state === 'Search' || this.state === 'Investigate') {
            this.setState('Investigate'); this.goTo(guess);
            bus.emit('sfx', { name: 'orrin_alert', pos: [this.pos.x, this.pos.y + 1.6, this.pos.z] });
        } else {
            this.setState('Suspicious'); this.moving = false; this.waitT = 2.5 + Math.random() * 2; this.goal.copy(guess);
        }
    }

    private see(dt: number) {
        const pl = this.player();
        const eye = this.pos.clone().add(new pc.Vec3(0, EYE, 0));
        this.visibleNow = false;
        if (!pl.hidden) {
            const to = pl.eye.clone().sub(eye); const dist = to.length();
            const fwd = new pc.Vec3(Math.sin(this.yaw * pc.math.DEG_TO_RAD), 0, Math.cos(this.yaw * pc.math.DEG_TO_RAD));
            const flat = to.clone(); flat.y = 0; flat.normalize();
            const inCone = flat.dot(fwd) > Math.cos(37 * pc.math.DEG_TO_RAD) || dist < 1.5;
            const range = (pl.lit ? 11 : 6) * (pl.crouched ? 0.75 : 1);
            if (inCone && dist < range) {
                let clear = 0;
                for (const tgt of [pl.eye, pl.pos.clone().add(new pc.Vec3(0, pl.crouched ? 0.6 : 1.0, 0))]) {
                    const d = tgt.clone().sub(eye); const len = d.length(); d.mulScalar(1 / len);
                    const hit = this.physics.ray({ x: eye.x, y: eye.y, z: eye.z }, d, len, undefined);
                    if (hit === null || hit > len - 0.4) clear++;
                }
                this.visibleNow = clear > 0;
            }
            if (this.visibleNow) {
                const k = (dist < 4 ? 2.6 : 1.3) * (pl.crouched ? 0.6 : 1) * (pl.lit ? 1.4 : 1);
                this.suspicion = Math.min(1.2, this.suspicion + dt * k);
                if (this.lastSeen) this.lastSeenVel.copy(pl.pos).sub(this.lastSeen).mulScalar(1 / Math.max(dt, 0.05));
                this.lastSeen = pl.pos.clone();
                this.lookTarget = pl.eye.clone();
            } else this.suspicion = Math.max(0, this.suspicion - dt * 0.35);
        }
        if (this.suspicion >= 1 && this.state !== 'Chase') {
            this.setState('Chase');
            bus.emit('sfx', { name: 'chase_start' });
        } else if (this.visibleNow && this.suspicion > 0.35 && (this.state === 'Patrol' || this.state === 'Idle')) {
            this.setState('Suspicious'); this.moving = false; this.waitT = 2; this.goal.copy(pl.pos);
        }
    }

    /** Climbs up after the player (attic): appears at `p` already chasing. */
    chaseFrom(p: pc.Vec3) { this.pos.copy(p); this.path = []; this.moving = true; this.lastContact = 0; this.setState('Chase'); this.suspicion = 1.2; bus.emit('sfx', { name: 'chase_start' }); }

    /** Called by the game when the player enters a hiding spot. */
    playerHid(spot: pc.Vec3) { this.seenHiding = this.visibleNow && this.state === 'Chase'; this.hidePos = spot.clone(); }

    update(dt: number) {
        this.time += dt;
        const pl = this.player();
        this.senseT -= dt;
        if (this.senseT <= 0 && this.state !== 'Caught') { this.see(0.1); this.senseT = 0.1; }
        this.stateT += dt;
        this.lastContact += dt;
        if (this.visibleNow) this.lastContact = 0;

        switch (this.state) {
            case 'Idle':
                this.moving = false; this.waitT -= dt;
                if (this.waitT <= 0) { this.setState('Patrol'); this.nextPatrol(); }
                break;
            case 'Patrol':
                if (!this.moving) {
                    this.waitT -= dt;
                    if (this.waitT <= 0) this.nextPatrol();
                }
                break;
            case 'Suspicious':
                this.lookTarget = this.goal.clone().add(new pc.Vec3(0, 1.2, 0));
                this.waitT -= dt;
                if (this.waitT <= 0) { this.setState('Patrol'); this.waitT = 1; }
                break;
            case 'Investigate':
                if (!this.moving) { this.setState('Search'); this.searchLeft = 3; this.waitT = 2.5; }
                break;
            case 'Search':
                if (!this.moving) {
                    this.waitT -= dt;
                    this.lookTarget = this.pos.clone().add(new pc.Vec3(Math.sin(this.time * 0.9) * 3, 1.3, Math.cos(this.time * 0.9) * 3));
                    if (this.waitT <= 0) {
                        if (this.searchLeft-- <= 0) { this.setState('ReturnToPatrol'); this.nextPatrol(); break; }
                        const near = this.nav.nearest(this.pos, false);
                        const opts = near.edges.map(e => this.nav.nodes[e.to]);
                        const pick = opts[Math.floor(Math.random() * opts.length)] ?? near;
                        this.goTo(pick.p); this.waitT = 2 + Math.random() * 2;
                    }
                }
                break;
            case 'Chase': {
                if (pl.hidden) {
                    if (this.seenHiding && this.hidePos) { this.goTo(this.hidePos); this.setState('LostTarget'); }
                    else { this.setState('LostTarget'); if (this.lastSeen) this.goTo(this.lastSeen); }
                    break;
                }
                this.replanT -= dt;
                const direct = (this.pos.y > 5.5 && pl.pos.y > 5.5) || (this.visibleNow && Math.abs(pl.pos.y - this.pos.y) < 0.8 && this.pos.distance(pl.pos) < 5);
                if (direct) { this.path = []; this.goal.copy(pl.pos); this.moving = true; }
                else if (this.replanT <= 0) { this.replanT = 0.5; this.goTo(this.lastSeen ?? pl.pos); }
                if (!this.visibleNow && this.lastContact > 2.5 && this.pos.y < 5.5) {
                    this.setState('LostTarget');
                    const ahead = (this.lastSeen ?? pl.pos).clone().add(this.lastSeenVel.clone().mulScalar(1.2));
                    this.goTo(ahead);
                }
                const flatD = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
                if (flatD < 0.9 && Math.abs(pl.pos.y - this.pos.y) < 1) this.catchPlayer();
                break;
            }
            case 'LostTarget':
                if (this.seenHiding && pl.hidden && this.hidePos && this.pos.distance(this.hidePos) < 1.3) { this.catchPlayer(); break; }
                if (!this.moving) { this.setState('Search'); this.searchLeft = 3; this.waitT = 2; this.seenHiding = false; }
                break;
            case 'ReturnToPatrol':
                if (!this.moving) { this.setState('Patrol'); this.waitT = 2; }
                break;
            case 'Caught':
                this.moving = false;
                break;
        }
        // he talks to himself: whispered lines when the player is close enough to hear
        this.mutterT -= dt;
        if (this.mutterT <= 0 && this.state !== 'Caught' && this.state !== 'Idle') {
            const d = this.pos.distance(pl.pos);
            const kind = this.state === 'Chase' ? 'chase' : (this.state === 'Search' || this.state === 'Investigate' || this.state === 'LostTarget') ? 'search' : 'calm';
            this.mutterT = kind === 'chase' ? 5 + Math.random() * 3 : 9 + Math.random() * 9;
            if (d < 8) {
                const list = Enemy.LINES[kind];
                bus.emit('sfx', { name: 'whisper', pos: [this.pos.x, this.pos.y + 1.6, this.pos.z], gain: kind === 'chase' ? 1.6 : 1 });
                bus.emit('toast', { text: `«${list[Math.floor(Math.random() * list.length)]}»`, ms: 2600 });
            }
        }
        this.move(dt);
        this.relockDoors();
        this.animate(dt);
    }

    private catchPlayer() {
        if (this.state === 'Caught') return;
        this.setState('Caught');
        bus.emit('player:caught', {});
    }

    private nextPatrol() {
        this.patrolI = (this.patrolI + 1 + Math.floor(Math.random() * 2)) % PATROL.length;
        // tension director: if the player has not met him for a long time, choose a stop on the player's floor
        if (this.lastContact > 150) {
            const py = this.player().pos.y;
            const same = PATROL.map((p, i) => ({ p, i })).filter(x => Math.abs(x.p.p[1] - py) < 1.5);
            if (same.length) this.patrolI = same[Math.floor(Math.random() * same.length)].i;
        }
        const all = [...PATROL, ...this.extraStops];
        this.patrolI = this.patrolI % all.length;
        if (this.extraStops.length && Math.random() < 0.4) this.patrolI = PATROL.length + Math.floor(Math.random() * this.extraStops.length);
        const s = all[this.patrolI];
        this.goTo(new pc.Vec3(...s.p));
        this.waitT = s.idle[0] + Math.random() * (s.idle[1] - s.idle[0]);
    }

    private speedFor() {
        const base = { Idle: 0, Patrol: 0.75, Suspicious: 0, Investigate: 1.2, Search: 0.9, Chase: 2.55, LostTarget: 1.6, ReturnToPatrol: 0.7, Caught: 0 }[this.state];
        return base * this.speedMult;
    }

    private move(dt: number) {
        let target: pc.Vec3 | null = null;
        if (this.openingDoor) {
            this.openingDoor.t -= dt; this.speed = Math.max(0, this.speed - dt * 6);
            if (this.openingDoor.t <= 0) this.openingDoor = null; else return;
        }
        if (this.moving) {
            if (this.pathI < this.path.length) target = this.nav.nodes[this.path[this.pathI]].p;
            else target = this.goal;
            // doors on the next edge
            if (this.pathI < this.path.length && this.pathI > 0) {
                const from = this.nav.nodes[this.path[this.pathI - 1]];
                const edge = from.edges.find(e => e.to === this.path[this.pathI]);
                if (edge?.door) {
                    const d = this.doors.get(edge.door);
                    if (d && !d.open && from.p.distance(this.pos) < 0.35) {
                        if (d.locked) { d.locked = false; this.relock.push({ door: d, until: this.time + 4 }); bus.emit('sfx', { name: 'unlock', pos: [d.center.x, d.center.y, d.center.z] }); }
                        d.setOpen(true, this.pos, this.state === 'Chase' ? 'fast' : 'normal');
                        this.openingDoor = { door: d, t: this.state === 'Chase' ? 0.25 : 0.7 };
                        return;
                    }
                }
            }
        }
        const want = target ? this.speedFor() : 0;
        this.speed += (want - this.speed) * Math.min(1, dt * 4);
        if (!target) return;
        const d = target.clone().sub(this.pos);
        const len = d.length();
        const reach = this.pathI < this.path.length ? 0.25 : 0.4;
        if (len < reach) {
            if (this.pathI < this.path.length) this.pathI++;
            else { this.moving = false; }
            return;
        }
        d.mulScalar(1 / len);
        const stepLen = Math.min(len, this.speed * dt);
        this.pos.add(d.clone().mulScalar(stepLen));
        const desiredYaw = Math.atan2(d.x, d.z) * pc.math.RAD_TO_DEG;
        let dy = ((desiredYaw - this.yaw + 540) % 360) - 180;
        const turn = (this.state === 'Chase' ? 420 : 220) * dt;
        dy = pc.math.clamp(dy, -turn, turn);
        this.yaw += dy;
        this.stepDist += stepLen;
        this.walkPhase += stepLen / (this.speed > 2.2 ? 1.25 : 0.72) * Math.PI;
        const stride = this.speed > 2.2 ? 1.25 : 0.72;
        if (this.stepDist >= stride) {
            this.stepDist = 0;
            const surf = roomAt(levelOfY(this.pos.y + 0.1), this.pos.x, this.pos.z)?.surface ?? 'wood';
            bus.emit('sfx', { name: `orrin_step:${surf}`, pos: [this.pos.x, this.pos.y + 0.05, this.pos.z], gain: this.speed > 2.2 ? 1.8 : 1 });
        }
    }

    private relockDoors() {
        for (let i = this.relock.length - 1; i >= 0; i--) {
            const r = this.relock[i];
            if (this.time > r.until && r.door.center.distance(this.pos) > 1.6 && r.door.center.distance(this.player().pos) > 1.2) {
                r.door.setOpen(false, null, 'normal'); r.door.locked = true; this.relock.splice(i, 1);
            }
        }
    }

    // ------------------------------------------------------------ procedural animation
    private animate(dt: number) {
        const P = this.parts, t = this.time;
        this.root.setPosition(this.pos);
        this.root.setEulerAngles(0, this.yaw, 0);
        const v = this.speed, run = v > 2.2;
        const amp = Math.min(1, v / 1.1);
        const s = Math.sin(this.walkPhase), c = Math.cos(this.walkPhase);
        const legA = (run ? 38 : 24) * amp, armA = (run ? 40 : 16) * amp;
        const chase = this.state === 'Chase';
        const listen = this.state === 'Suspicious';
        // legs (thigh swing + knee bend only on the forward-swinging leg: feet do not slide)
        P.hipL.setLocalEulerAngles(-s * legA, 0, 0); P.hipR.setLocalEulerAngles(s * legA, 0, 0);
        P.kneeL.setLocalEulerAngles(Math.max(0, c) * legA * 1.5, 0, 0); P.kneeR.setLocalEulerAngles(Math.max(0, -c) * legA * 1.5, 0, 0);
        P.ankleL.setLocalEulerAngles(-Math.max(0, -s) * 10 * amp, 0, 0); P.ankleR.setLocalEulerAngles(-Math.max(0, s) * 10 * amp, 0, 0);
        // body: stooped, leans into a run, breathes when still
        const breath = Math.sin(t * 1.7) * 0.012 * (1 - amp);
        P.hips.setLocalPosition(0, 0.98 - Math.abs(s) * 0.035 * amp, 0);
        P.spine.setLocalEulerAngles((chase ? 16 : 8) + breath * 60, Math.sin(this.walkPhase) * 4 * amp, 0);
        P.spine.setLocalScale(1, 1 + breath, 1 + breath);
        // arms: counter swing; reaching forward in a chase; hand to the ear when listening
        if (chase) {
            P.shoulderL.setLocalEulerAngles(-70 + s * 12, 0, -8); P.shoulderR.setLocalEulerAngles(-70 - s * 12, 0, 8);
            P.elbowL.setLocalEulerAngles(-15, 0, 0); P.elbowR.setLocalEulerAngles(-15, 0, 0);
        } else {
            P.shoulderL.setLocalEulerAngles(s * armA, 0, -6); P.elbowL.setLocalEulerAngles(-12 - Math.max(0, s) * 18 * amp, 0, 0);
            if (listen) { P.shoulderR.setLocalEulerAngles(-150, 0, 20); P.elbowR.setLocalEulerAngles(-110, 0, 0); }
            else { P.shoulderR.setLocalEulerAngles(-s * armA, 0, 6); P.elbowR.setLocalEulerAngles(-12 - Math.max(0, -s) * 18 * amp, 0, 0); }
        }
        // head: procedural look-at with limits (docs/ANIMATION_GUIDE.md: yaw 70, pitch 35)
        let ty = 0, tp = 0;
        if (this.lookTarget) {
            const head = P.head.getPosition();
            const d = this.lookTarget.clone().sub(head);
            ty = ((Math.atan2(d.x, d.z) * pc.math.RAD_TO_DEG - this.yaw + 540) % 360) - 180;
            tp = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * pc.math.RAD_TO_DEG;
            if (this.state === 'Patrol' && !this.visibleNow && this.stateT > 3) this.lookTarget = null;
        } else if (!this.moving) { ty = Math.sin(t * 0.5) * 45; tp = 5; }
        ty = pc.math.clamp(ty, -70, 70); tp = pc.math.clamp(tp, -35, 35);
        const k = Math.min(1, dt * 5);
        this.headYaw += (ty - this.headYaw) * k; this.headPitch += (tp - this.headPitch) * k;
        // nervous twitches: a sudden small jerk of the head every few seconds, an unnatural tilt while listening
        const tw = Math.sin(t * 0.37) > 0.985 ? Math.sin(t * 60) * 9 : 0;
        const tilt = listen ? 26 + Math.sin(t * 0.8) * 4 : 0;
        P.neck.setLocalEulerAngles(this.headPitch * 0.4 - 10, this.headYaw * 0.4 + tw, tilt * 0.6);
        P.head.setLocalEulerAngles(this.headPitch * 0.6, this.headYaw * 0.6 + tw * 0.5, tilt * 0.4);
        // unnatural motion: the head snaps sideways at an impossible angle and back; the jaw hangs and works
        this.snapT -= dt;
        if (this.snapT <= 0) { this.snapT = (chase ? 0.8 : 2.2) + Math.random() * (chase ? 1.2 : 3.5); this.snapDur = 0.25 + Math.random() * 0.5; this.snapRoll = (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 50); this.snapYaw = (Math.random() - 0.5) * 70; }
        if (this.snapDur > 0) { this.snapDur -= dt; P.head.setLocalEulerAngles(this.headPitch * 0.6 + 10, this.headYaw * 0.6 + this.snapYaw, this.snapRoll); }
        if (P.jaw) { const open = chase ? 1.45 + Math.sin(t * 17) * 0.15 : listen ? 1.15 : 0.9 + Math.sin(t * 1.3) * 0.08; P.jaw.setLocalScale(1, open, 1); }
        if (this.state === 'Caught') {
            P.shoulderL.setLocalEulerAngles(-95, 0, 15); P.shoulderR.setLocalEulerAngles(-95, 0, -15);
            P.elbowL.setLocalEulerAngles(-25, 0, 0); P.elbowR.setLocalEulerAngles(-25, 0, 0);
            P.spine.setLocalEulerAngles(24, 0, 0);
        }
    }

    get isChasing() { return this.state === 'Chase' || this.state === 'LostTarget'; }
}
