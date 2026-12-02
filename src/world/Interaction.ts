import * as pc from 'playcanvas';
import type { Physics } from '../physics/Physics';

export interface Interactable {
    id: string;
    pos: () => pc.Vec3;
    radius: number;
    /** Prompt text, or null when not interactable right now. */
    label: () => string | null;
    act: () => void;
}

export class InteractionSystem {
    private items = new Map<string, Interactable>();
    current: Interactable | null = null;
    constructor(private physics: Physics) {}

    add(i: Interactable) { this.items.set(i.id, i); }
    remove(id: string) { this.items.delete(id); }

    update(camPos: pc.Vec3, camFwd: pc.Vec3, exclude?: unknown) {
        let best: Interactable | null = null, bestScore = Infinity;
        for (const it of this.items.values()) {
            const p = it.pos();
            const d = p.clone().sub(camPos);
            const dist = d.length();
            if (dist > 2.3 + it.radius) continue;
            d.mulScalar(1 / (dist || 1));
            const cos = d.dot(camFwd);
            const angTol = Math.atan2(it.radius + 0.12, Math.max(dist, 0.3));
            const ang = Math.acos(pc.math.clamp(cos, -1, 1));
            if (ang > angTol + 0.12) continue;
            if (!it.label()) continue;
            const hit = this.physics.ray({ x: camPos.x, y: camPos.y, z: camPos.z }, { x: d.x, y: d.y, z: d.z }, dist, exclude as any);
            if (hit !== null && hit < dist - it.radius - 0.15) continue;
            const score = ang * 2 + dist * 0.15;
            if (score < bestScore) { bestScore = score; best = it; }
        }
        this.current = best;
        return best;
    }
}
