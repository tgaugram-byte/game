import RAPIER from '@dimforge/rapier3d-compat';
import type { BoxCollider } from '../level/ArchitectureBuilder';

/**
 * Rapier world. Chosen over Ammo.js for its built-in kinematic character controller
 * (autostep, slopes, snap-to-ground) - see docs/TECH_ARCHITECTURE.md section 4.
 */
export class Physics {
    world!: RAPIER.World;
    R = RAPIER;

    async init() {
        await RAPIER.init();
        this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    }

    addStaticBoxes(boxes: BoxCollider[]) {
        const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
        for (const b of boxes) {
            const d = RAPIER.ColliderDesc.cuboid(b.half[0], b.half[1], b.half[2]).setTranslation(b.center[0], b.center[1], b.center[2]);
            if (b.rotX) {
                const h = b.rotX / 2;
                d.setRotation({ x: Math.sin(h), y: 0, z: 0, w: Math.cos(h) });
            }
            this.world.createCollider(d, body);
        }
    }

    /** Ray against static world; returns hit distance or null. */
    ray(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, maxDist: number, exclude?: RAPIER.Collider): number | null {
        const hit = this.world.castRay(new RAPIER.Ray(o, d), maxDist, true, undefined, undefined, exclude);
        return hit ? hit.timeOfImpact : null;
    }

    /** Kinematic box (door leaves, movable furniture). Pose is driven by the owner each frame. */
    createKinematicBox(hx: number, hy: number, hz: number) {
        const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
        const collider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);
        return { body, collider };
    }

    step(dt: number) {
        this.world.timestep = dt;
        this.world.step();
    }
}
