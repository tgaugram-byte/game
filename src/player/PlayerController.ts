import * as pc from 'playcanvas';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Physics } from '../physics/Physics';
import type { InputManager } from '../input/InputManager';
import { roomAt, levelOfY, ROOMS } from '../level/LevelData';
import { bus } from '../core/EventBus';

/** Tuning from docs/ANIMATION_GUIDE.md section 1. */
export const PLAYER = {
    radius: 0.28, height: 1.75, crouchHeight: 1.15,
    eye: 1.62, eyeCrouch: 1.0,
    walk: 1.6, run: 3.4, crouch: 0.9,
    accel: 8, accelRun: 6, decel: 10,
    stride: { walk: 0.7, run: 1.1, crouch: 0.5 },
    bob: { walk: [0.022, 0.012, 0.3], run: [0.045, 0.025, 0.8], crouch: [0.012, 0.008, 0.15] } as Record<string, [number, number, number]>,
    staminaMax: 6, staminaRegen: 1.2, staminaMinToRun: 1.5
};

export class PlayerController {
    readonly root = new pc.Entity('player');
    readonly camera = new pc.Entity('camera');
    readonly flashlight = new pc.Entity('flashlight');
    private body!: RAPIER.RigidBody;
    collider!: RAPIER.Collider;
    private cc!: RAPIER.KinematicCharacterController;
    private yaw = 0; pitch = 0;
    private vel = new pc.Vec3();
    private vy = 0;
    crouched = false;
    private eyeH: number = PLAYER.eye;
    private stepPhase = 0;
    private stepDist = 0;
    private lastStepSide = 1;
    stamina = PLAYER.staminaMax;
    private exhausted = false;
    flashlightOn = true;
    battery = 1;
    /** Multiplier driven by scripted scares (flicker, dying torch). 1 = normal. */
    flashMul = 1;
    bobAmount = 1;
    roomId = '';
    grounded = false;
    speed = 0;
    private tmp = new pc.Vec3();
    private stuckTime = 0;
    /** When set, the player is inside a hiding spot: no movement, camera at this pose. */
    hidden: { pos: pc.Vec3; yaw: number; exit: pc.Vec3 } | null = null;
    frozen = false;
    private idleT = 0;

    constructor(private app: pc.AppBase, private physics: Physics, private input: InputManager, private quality: { flashShadowRes: number; flashShadowType: number }) {}

    spawn(x: number, y: number, z: number, yaw: number) {
        const R = this.physics.R;
        this.body = this.physics.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + PLAYER.height / 2, z));
        this.collider = this.physics.world.createCollider(this.capsuleDesc(PLAYER.height), this.body);
        this.cc = this.physics.world.createCharacterController(0.02);
        this.cc.enableAutostep(0.22, 0.15, false);
        this.cc.enableSnapToGround(0.35);
        this.cc.setMaxSlopeClimbAngle(50 * Math.PI / 180);
        this.cc.setMinSlopeSlideAngle(55 * Math.PI / 180);
        this.cc.setSlideEnabled(true);
        this.yaw = yaw;

        this.app.root.addChild(this.root);
        this.root.addChild(this.camera);
        this.camera.addComponent('camera', {
            fov: matchMedia('(pointer: coarse)').matches ? 70 : 75,
            nearClip: 0.05, farClip: 120,
            clearColor: new pc.Color(0.01, 0.012, 0.018)
        });
        this.camera.addChild(this.flashlight);
        this.flashlight.setLocalPosition(0.18, -0.22, -0.1);
        this.flashlight.setLocalEulerAngles(90 + 2, 0, 0); // spot lights point down -Y
        this.flashlight.addComponent('light', {
            type: 'spot', color: new pc.Color(1.0, 0.92, 0.8), intensity: 2.6, range: 15,
            innerConeAngle: 14, outerConeAngle: 30, falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED,
            castShadows: true, shadowResolution: this.quality.flashShadowRes, shadowType: this.quality.flashShadowType,
            shadowBias: 0.2, normalOffsetBias: 0.05
        });
        this.syncCamera(0);
    }

    private capsuleDesc(h: number) {
        const R = this.physics.R;
        return R.ColliderDesc.capsule(h / 2 - PLAYER.radius, PLAYER.radius);
    }

    /** Turn the view to look at a point (used by the catch sequence). */
    faceTowards(p: pc.Vec3) {
        const c = this.camera.getPosition(); const d = p.clone().sub(c);
        this.yaw = Math.atan2(-d.x, -d.z) * pc.math.RAD_TO_DEG;
        this.pitch = pc.math.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)) * pc.math.RAD_TO_DEG, -60, 60);
        this.syncCamera(0.016);
    }

    hide(pos: pc.Vec3, yaw: number, exit: pc.Vec3) { this.hidden = { pos, yaw, exit }; this.yaw = yaw; this.pitch = 0; if (this.crouched) this.setCrouch(false); }
    unhide() { if (!this.hidden) return; const e = this.hidden.exit; this.hidden = null; this.teleport(e.x, e.y, e.z); }

    teleport(x: number, y: number, z: number, yaw?: number, pitch?: number) {
        this.body.setTranslation({ x, y: y + this.currentHeight() / 2 + 0.02, z }, true);
        this.body.setNextKinematicTranslation({ x, y: y + this.currentHeight() / 2 + 0.02, z });
        if (yaw !== undefined) this.yaw = yaw;
        if (pitch !== undefined) this.pitch = pitch;
        this.vy = 0; this.vel.set(0, 0, 0);
    }

    private currentHeight() { return this.crouched ? PLAYER.crouchHeight : PLAYER.height; }

    get position() { const t = this.body.translation(); return new pc.Vec3(t.x, t.y - this.currentHeight() / 2, t.z); }

    update(dt: number) {
        const inp = this.input;
        // --- look
        const sens = 0.12 * inp.lookSensitivity;
        this.yaw -= inp.look.x * sens;
        this.pitch = pc.math.clamp(this.pitch - inp.look.y * sens, -85, 85);

        if (this.hidden || this.frozen) {
            this.speed = 0; this.vel.set(0, 0, 0);
            if (this.hidden) { this.yaw = pc.math.clamp(this.yaw, this.hidden.yaw - 60, this.hidden.yaw + 60); }
            this.syncCamera(dt, 'walk');
            return;
        }
        // --- crouch toggle (stand only if there is head room)
        if (inp.crouchToggle) this.setCrouch(!this.crouched);

        // --- stamina / run
        const wantsRun = inp.run && !this.crouched && inp.move.y > 0.3;
        if (this.stamina < 0.05) this.exhausted = true;
        if (this.exhausted && this.stamina > PLAYER.staminaMinToRun) this.exhausted = false;
        const running = wantsRun && !this.exhausted;
        this.stamina = pc.math.clamp(this.stamina + (running ? -dt : dt * PLAYER.staminaRegen * (this.crouched ? 1.3 : 1)), 0, PLAYER.staminaMax);

        // --- horizontal velocity with acceleration
        const maxSpeed = this.crouched ? PLAYER.crouch : running ? PLAYER.run : PLAYER.walk;
        const fwd = new pc.Vec3(-Math.sin(this.yaw * pc.math.DEG_TO_RAD), 0, -Math.cos(this.yaw * pc.math.DEG_TO_RAD));
        const right = new pc.Vec3(-fwd.z, 0, fwd.x);
        const target = this.tmp.set(0, 0, 0).add(fwd.mulScalar(inp.move.y)).add(right.mulScalar(inp.move.x)).mulScalar(maxSpeed);
        const accel = target.length() > this.vel.length() ? (running ? PLAYER.accelRun : PLAYER.accel) : PLAYER.decel;
        const dv = target.clone().sub(this.vel);
        const maxDv = accel * dt;
        if (dv.length() > maxDv) dv.normalize().mulScalar(maxDv);
        this.vel.add(dv);

        // --- gravity + character controller
        this.vy = this.grounded ? -0.5 : Math.max(this.vy - 9.81 * dt, -20);
        const desired = { x: this.vel.x * dt, y: this.vy * dt, z: this.vel.z * dt };
        this.cc.computeColliderMovement(this.collider, desired);
        const mv = this.cc.computedMovement();
        this.grounded = this.cc.computedGrounded();
        const t = this.body.translation();
        this.body.setNextKinematicTranslation({ x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z });
        const moved = Math.hypot(mv.x, mv.z);
        this.speed = dt > 0 ? moved / dt : 0;
        // Stuck guard: pushing the stick but not moving for a while -> check for overlap and step out.
        if (Math.hypot(inp.move.x, inp.move.y) > 0.3 && moved < 0.002) {
            this.stuckTime += dt;
            if (this.stuckTime > 0.7) { this.stuckTime = 0; this.unstuck(); }
        } else this.stuckTime = 0;

        // --- footsteps (stride based) & bob phase
        const mode = this.crouched ? 'crouch' : running ? 'run' : 'walk';
        if (this.grounded && moved > 1e-4) {
            this.stepDist += moved;
            this.stepPhase += moved / PLAYER.stride[mode] * Math.PI;
            if (this.stepDist >= PLAYER.stride[mode]) {
                this.stepDist = 0;
                this.lastStepSide *= -1;
                const p = this.position;
                const room = roomAt(levelOfY(p.y + 0.1), p.x, p.z);
                bus.emit('player:footstep', { pos: [p.x, p.y, p.z], mode, surface: room?.surface ?? 'wood', side: this.lastStepSide });
            }
        } else {
            this.stepPhase *= Math.max(0, 1 - dt * 6);
        }

        // --- flashlight
        if (inp.flashlightToggle) {
            this.flashlightOn = !this.flashlightOn;
            bus.emit('player:flashlight', { on: this.flashlightOn });
        }
        if (this.flashlightOn) this.battery = Math.max(0, this.battery - dt / 1800);
        const fl = this.flashlight.light!;
        fl.enabled = this.flashlightOn && this.battery > 0 && this.flashMul > 0.02;
        fl.intensity = 2.6 * this.flashMul * (this.battery < 0.15 ? (0.6 + 0.4 * Math.random()) : 1);

        // --- room tracking
        const p = this.position;
        const room = roomAt(levelOfY(p.y + 0.1), p.x, p.z);
        if (room && room.id !== this.roomId) { this.roomId = room.id; bus.emit('player:room', { id: room.id }); }

        this.syncCamera(dt, mode);
    }

    /** True if the capsule currently overlaps any collider except itself. */
    private overlapsAt(x: number, y: number, z: number) {
        const R = this.physics.R;
        const h = this.currentHeight();
        const shape = new R.Capsule(h / 2 - PLAYER.radius - 0.02, PLAYER.radius - 0.02);
        let hit = false;
        this.physics.world.intersectionsWithShape({ x, y, z }, { x: 0, y: 0, z: 0, w: 1 }, shape, () => { hit = true; return false; }, undefined, undefined, this.collider);
        return hit;
    }

    /** Move the player to the nearest free spot if something (furniture, a door) ended up inside the capsule. */
    unstuck() {
        const t = this.body.translation();
        if (!this.overlapsAt(t.x, t.y, t.z)) return false;
        for (let r = 0.25; r <= 1.6; r += 0.15) {
            for (let k = 0; k < 16; k++) {
                const a = (k / 16) * Math.PI * 2;
                const x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r;
                if (this.overlapsAt(x, t.y, z)) continue;
                // keep the new spot reachable: no wall between old and new position at chest height
                const dx = x - t.x, dz = z - t.z, len = Math.hypot(dx, dz);
                const wall = this.physics.ray({ x: t.x, y: t.y + 0.3, z: t.z }, { x: dx / len, y: 0, z: dz / len }, len, this.collider);
                if (wall !== null && wall < len - 0.05 && r > 0.4) continue;
                this.body.setTranslation({ x, y: t.y, z }, true);
                this.body.setNextKinematicTranslation({ x, y: t.y, z });
                this.vel.set(0, 0, 0);
                return true;
            }
        }
        return false;
    }

    /** Shift the player horizontally (used when a pushed object reaches them). */
    nudge(dx: number, dz: number) {
        const t = this.body.translation();
        this.body.setTranslation({ x: t.x + dx, y: t.y, z: t.z + dz }, true);
        this.body.setNextKinematicTranslation({ x: t.x + dx, y: t.y, z: t.z + dz });
    }

    setCrouch(c: boolean) {
        if (c === this.crouched) return;
        if (!c) {
            const t = this.body.translation();
            const head = this.physics.ray({ x: t.x, y: t.y + PLAYER.crouchHeight / 2 - 0.05, z: t.z }, { x: 0, y: 1, z: 0 }, PLAYER.height - PLAYER.crouchHeight + 0.1, this.collider);
            if (head !== null) return; // no head room
        }
        const t = this.body.translation();
        const oldH = this.currentHeight();
        this.crouched = c;
        const newH = this.currentHeight();
        this.physics.world.removeCollider(this.collider, false);
        this.collider = this.physics.world.createCollider(this.capsuleDesc(newH), this.body);
        const ny = t.y - oldH / 2 + newH / 2;
        this.body.setTranslation({ x: t.x, y: ny, z: t.z }, true);
        this.body.setNextKinematicTranslation({ x: t.x, y: ny, z: t.z });
    }

    private syncCamera(dt: number, mode = 'walk') {
        const targetEye = this.crouched ? PLAYER.eyeCrouch : PLAYER.eye;
        this.eyeH += (targetEye - this.eyeH) * Math.min(1, dt * 8);
        const p = this.position;
        const [bv, bh, br] = PLAYER.bob[mode] ?? PLAYER.bob.walk;
        const amt = this.bobAmount * Math.min(1, this.speed / 1.2);
        const bobY = -Math.abs(Math.sin(this.stepPhase)) * bv * amt + bv * amt * 0.5;
        const bobX = Math.sin(this.stepPhase) * bh * amt;
        const roll = Math.sin(this.stepPhase) * br * amt;
        if (this.hidden) this.root.setPosition(this.hidden.pos.x, this.hidden.pos.y - this.eyeH + 1.45, this.hidden.pos.z);
        else this.root.setPosition(p.x, p.y, p.z);
        this.root.setEulerAngles(0, this.yaw, 0);
        // subtle breathing sway when standing still (stronger when out of breath)
        this.idleT += dt;
        const still = 1 - Math.min(1, this.speed / 0.6);
        const tired = 1 + (1 - this.stamina / PLAYER.staminaMax) * 2.5;
        const swayY = Math.sin(this.idleT * 1.6 * Math.min(tired, 2)) * 0.006 * still * tired * this.bobAmount;
        const swayP = Math.sin(this.idleT * 0.9) * 0.25 * still * this.bobAmount;
        this.camera.setLocalPosition(bobX, this.eyeH + bobY + swayY, 0);
        this.camera.setLocalEulerAngles(this.pitch + swayP, 0, roll);
    }

    roomName() { return ROOMS.find(r => r.id === this.roomId)?.name ?? ''; }
}
