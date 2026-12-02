import * as pc from 'playcanvas';
import type RAPIER from '@dimforge/rapier3d-compat';
import { OPENINGS, LEVELS, WALL_EXT, WALL_INT, type Opening } from '../level/LevelData';
import { MeshBuilder } from '../level/MeshBuilder';
import type { MaterialLibrary } from '../level/MaterialLibrary';
import type { Physics } from '../physics/Physics';
import { bus } from '../core/EventBus';

const DOOR_KINDS = new Set(['door', 'double', 'low_door', 'front']);

interface Leaf { pivot: pc.Entity; base: number; sign: number; dir: number; w: number; h: number; t: number; body: RAPIER.RigidBody; }

export class Door {
    open = false;
    angle = 0;          // 0..1 open amount
    target = 0;
    swing = 1;          // +1/-1: which side it opens to
    speed = 1.6;
    locked: boolean;
    keyId: string | null = null;
    lockedMessage = 'Заперто';
    leaves: Leaf[] = [];
    constructor(public o: Opening, public center: pc.Vec3, public normal: pc.Vec3) { this.locked = !!o.locked; }

    get moving() { return Math.abs(this.angle - this.target) > 1e-3; }

    /** Opens away from `from` (world position). */
    setOpen(open: boolean, from: pc.Vec3 | null, speed: 'slow' | 'normal' | 'fast' = 'normal') {
        if (open === this.open) return;
        if (open && from) {
            const d = from.clone().sub(this.center);
            // swing = side of the wall the leaves move to: always the side away from whoever opens it
            this.swing = d.dot(this.normal) > 0 ? -1 : 1;
        }
        this.open = open;
        this.target = open ? 1 : 0;
        this.speed = speed === 'slow' ? 0.5 : speed === 'fast' ? 2.6 : 1.1;
        bus.emit('door:state', { id: this.o.id, open, pos: [this.center.x, this.center.y, this.center.z], speed });
        const radius = speed === 'slow' ? 2.5 : speed === 'fast' ? 12 : 6;
        bus.emit('noise', { pos: [this.center.x, this.center.y, this.center.z], radius, source: 'door' });
    }
}

export class DoorSystem {
    doors = new Map<string, Door>();
    constructor(private app: pc.AppBase, private physics: Physics, private lib: MaterialLibrary) {}

    build() {
        for (const o of OPENINGS) if (DOOR_KINDS.has(o.kind)) this.create(o);
    }

    private create(o: Opening) {
        const L = LEVELS[o.level];
        const isExt = o.kind === 'front';
        const wallT = isExt ? WALL_EXT : WALL_INT;
        const center = o.axis === 'h' ? new pc.Vec3(o.c, L.y + 1, o.at) : new pc.Vec3(o.at, L.y + 1, o.c);
        const normal = o.axis === 'h' ? new pc.Vec3(0, 0, 1) : new pc.Vec3(1, 0, 0);
        const door = new Door(o, center, normal);
        const leafCount = o.kind === 'double' ? 2 : 1;
        const w = (o.w - 0.04) / leafCount, h = o.h - 0.035, t = isExt ? 0.07 : 0.042;
        const yawBase = o.axis === 'h' ? 0 : -90;
        for (let i = 0; i < leafCount; i++) {
            const pivot = new pc.Entity(`door_${o.id}_${i}`);
            const a = i === 0 ? o.c - o.w / 2 + 0.02 : o.c + o.w / 2 - 0.02;
            // hinge sits on the room-side face line of the wall centre (leaf centred in the wall)
            if (o.axis === 'h') pivot.setPosition(a, L.y + 0.015, o.at); else pivot.setPosition(o.at, L.y + 0.015, a);
            const base = yawBase + (i === 1 ? 180 : 0);
            pivot.setEulerAngles(0, base, 0);
            const leafEnt = new pc.Entity('leaf');
            leafEnt.addComponent('render', { meshInstances: this.leafMesh(w, h, t, o.kind), castShadows: true, receiveShadows: true });
            pivot.addChild(leafEnt);
            // knob
            const knob = new pc.Entity('knob');
            const km = new pc.StandardMaterial(); km.diffuse = new pc.Color(0.55, 0.42, 0.2); km.metalness = 1; km.useMetalness = true; km.gloss = 0.7; km.update();
            knob.addComponent('render', { type: 'sphere', material: km, castShadows: false });
            knob.setLocalScale(0.055, 0.055, 0.055);
            knob.setLocalPosition(w - 0.07, 0.98, 0);
            const knob2 = knob.clone(); knob.setLocalPosition(w - 0.07, 0.98, t / 2 + 0.03); knob2.setLocalPosition(w - 0.07, 0.98, -t / 2 - 0.03);
            pivot.addChild(knob); pivot.addChild(knob2);
            this.app.root.addChild(pivot);
            const { body } = this.physics.createKinematicBox(w / 2, h / 2, Math.max(t / 2, 0.03));
            // Which yaw direction moves this leaf's free edge towards +normal?
            const br = base * Math.PI / 180;
            const dir = Math.sign(-(Math.sin(br) * normal.x + Math.cos(br) * normal.z)) || 1;
            door.leaves.push({ pivot, base, sign: i === 1 ? -1 : 1, dir, w, h, t, body });
        }
        void wallT;
        this.syncBodies(door, true);
        this.doors.set(o.id, door);
    }

    private leafMesh(w: number, h: number, t: number, kind: string) {
        const mb = new MeshBuilder(this.lib.uvScale);
        const frame = kind === 'front' ? 'wood_dark' : 'wood_trim', panel = 'wood_dark';
        const z0 = -t / 2, z1 = t / 2;
        // stiles & rails
        const s = 0.11;
        mb.boxAll([0, 0, z0], [s, h, z1], frame);
        mb.boxAll([w - s, 0, z0], [w, h, z1], frame);
        mb.boxAll([s, h - s, z0], [w - s, h, z1], frame);
        mb.boxAll([s, 0, z0], [w - s, 0.22, z1], frame);
        mb.boxAll([s, h * 0.47, z0], [w - s, h * 0.47 + 0.1, z1], frame);
        mb.boxAll([w / 2 - 0.035, 0.22, z0], [w / 2 + 0.035, h - s, z1], frame);
        // recessed raised panels
        const pz0 = -t / 2 + 0.012, pz1 = t / 2 - 0.012;
        const cols = [[s, w / 2 - 0.035], [w / 2 + 0.035, w - s]];
        for (const [a, b] of cols) {
            mb.boxAll([a, 0.22, pz0], [b, h * 0.47, pz1], panel);
            mb.boxAll([a, h * 0.47 + 0.1, pz0], [b, h - s, pz1], panel);
            mb.boxAll([a + 0.04, 0.26, pz0 - 0.006], [b - 0.04, h * 0.47 - 0.04, pz1 + 0.006], frame);
            mb.boxAll([a + 0.04, h * 0.47 + 0.14, pz0 - 0.006], [b - 0.04, h - s - 0.04, pz1 + 0.006], frame);
        }
        return mb.build(this.app.graphicsDevice, k => this.lib.get(k));
    }

    private syncBodies(d: Door, force = false) {
        const ease = d.angle * d.angle * (3 - 2 * d.angle);
        const maxAng = d.o.kind === 'double' ? 88 : 96;
        for (const l of d.leaves) {
            const yaw = l.base + d.swing * l.dir * ease * maxAng;
            l.pivot.setEulerAngles(0, yaw, 0);
            if (!force && !d.moving) continue;
            const m = l.pivot.getWorldTransform();
            const c = new pc.Vec3(); m.transformPoint(new pc.Vec3(l.w / 2, l.h / 2, 0), c);
            const q = l.pivot.getRotation();
            l.body.setNextKinematicTranslation({ x: c.x, y: c.y, z: c.z });
            l.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
            if (force) { l.body.setTranslation({ x: c.x, y: c.y, z: c.z }, true); l.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); }
        }
    }

    update(dt: number) {
        for (const d of this.doors.values()) {
            if (!d.moving) continue;
            const step = dt * d.speed;
            d.angle = d.target > d.angle ? Math.min(d.target, d.angle + step) : Math.max(d.target, d.angle - step);
            this.syncBodies(d, true);
            if (!d.moving && !d.open) bus.emit('sfx', { name: 'door_close', pos: [d.center.x, d.center.y, d.center.z] });
        }
    }

    get(id: string) { return this.doors.get(id); }

    /** Nearest door to a point within `r` metres. */
    nearest(p: pc.Vec3, r: number) {
        let best: Door | null = null, bd = r;
        for (const d of this.doors.values()) { const dist = d.center.distance(p); if (dist < bd) { bd = dist; best = d; } }
        return best;
    }
}
