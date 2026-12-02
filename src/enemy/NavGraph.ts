import * as pc from 'playcanvas';
import { ROOMS, OPENINGS, LEVELS, roomAt, type LevelId } from '../level/LevelData';
import type { Physics } from '../physics/Physics';

export interface NavNode { id: number; p: pc.Vec3; level: LevelId; room: string; edges: { to: number; cost: number; door?: string }[]; }

/** Waypoint graph generated from LevelData: room points + both sides of every doorway + stair links. Edges inside a room are kept only when a physics ray says the way is clear (furniture-aware). */
export class NavGraph {
    nodes: NavNode[] = [];
    constructor(private physics: Physics) {}

    private add(p: pc.Vec3, level: LevelId, room: string) { const n: NavNode = { id: this.nodes.length, p, level, room, edges: [] }; this.nodes.push(n); return n; }
    private link(a: NavNode, b: NavNode, door?: string) { const c = a.p.distance(b.p); a.edges.push({ to: b.id, cost: c, door }); b.edges.push({ to: a.id, cost: c, door }); }

    clear(a: pc.Vec3, b: pc.Vec3, heights = [0.35, 1.25], pad = 0.05) {
        for (const h of heights) {
            const d = b.clone().sub(a); d.y = 0; const len = d.length(); if (len < 1e-3) continue; d.mulScalar(1 / len);
            // three parallel rays (centre and +-0.22 m) approximate the body width
            const side = new pc.Vec3(-d.z, 0, d.x).mulScalar(0.22);
            for (const o of [new pc.Vec3(), side, side.clone().mulScalar(-1)]) {
                const hit = this.physics.ray({ x: a.x + o.x, y: a.y + h, z: a.z + o.z }, { x: d.x, y: 0, z: d.z }, len);
                if (hit !== null && hit < len - pad) return false;
            }
        }
        return true;
    }

    private free(p: pc.Vec3) {
        const R = this.physics.R; let hit = false;
        this.physics.world.intersectionsWithShape({ x: p.x, y: p.y + 0.95, z: p.z }, { x: 0, y: 0, z: 0, w: 1 }, new R.Capsule(0.55, 0.3), () => { hit = true; return false; });
        return !hit;
    }

    build() {
        const byRoom = new Map<string, NavNode[]>();
        const put = (n: NavNode) => { if (!byRoom.has(n.room)) byRoom.set(n.room, []); byRoom.get(n.room)!.push(n); };
        for (const r of ROOMS) {
            const y = LEVELS[r.level].y, w = r.x1 - r.x0, d = r.z1 - r.z0;
            const pts: [number, number][] = [[(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]];
            if (w > 2.2 && d > 2.2) for (const fx of [0.27, 0.73]) for (const fz of [0.27, 0.73]) pts.push([r.x0 + w * fx, r.z0 + d * fz]);
            if (w > 5 && d < 3) for (let x = r.x0 + 1; x < r.x1 - 0.5; x += 1.8) pts.push([x, (r.z0 + r.z1) / 2]);
            if (d > 5 && w < 4) for (let z = r.z0 + 1; z < r.z1 - 0.5; z += 1.8) pts.push([(r.x0 + r.x1) / 2 - (r.id === 'G2' ? 0.5 : 0), z]);
            for (const [x, z] of pts) { const p = new pc.Vec3(x, y, z); if (this.free(p)) put(this.add(p, r.level, r.id)); }
        }
        for (const o of OPENINGS) {
            if (!['door', 'double', 'low_door', 'arch'].includes(o.kind)) continue;
            const y = LEVELS[o.level].y;
            const n = o.axis === 'h' ? new pc.Vec3(0, 0, 1) : new pc.Vec3(1, 0, 0);
            const c = o.axis === 'h' ? new pc.Vec3(o.c, y, o.at) : new pc.Vec3(o.at, y, o.c);
            const a = c.clone().add(n.clone().mulScalar(-0.6)), b = c.clone().add(n.clone().mulScalar(0.6));
            const ra = o.id === 'door_basement' ? 'G2' : roomAt(o.level, a.x, a.z)?.id ?? '?';
            const rb = o.id === 'door_basement' ? 'STAIR_B' : roomAt(o.level, b.x, b.z)?.id ?? '?';
            const na = this.add(a, o.level, ra), nb = this.add(b, o.level, rb);
            put(na); put(nb);
            this.link(na, nb, o.kind === 'arch' ? undefined : o.id);
        }
        // stairs (straight 3D segments follow the ramp)
        const sBot = this.add(new pc.Vec3(10, 0, 9.6), 'G', 'G2'), sTop = this.add(new pc.Vec3(10, 3.05, 3.55), 'F', 'F1');
        put(sBot); put(sTop); this.link(sBot, sTop);
        const bTop = this.add(new pc.Vec3(10, 0, 5.1), 'G', 'STAIR_B'), bBot = this.add(new pc.Vec3(10, -2.5, 9.6), 'B', 'B1');
        put(bBot); this.link(bTop, bBot);
        for (const n of byRoom.get('STAIR_B') ?? []) this.link(n, bTop);
        byRoom.delete('STAIR_B');
        for (const list of byRoom.values()) {
            for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
                if (list[i].level !== list[j].level) continue;
                if (this.clear(list[i].p, list[j].p)) this.link(list[i], list[j]);
            }
        }
        return this;
    }

    nearest(p: pc.Vec3, needClear = true) {
        let best: NavNode | null = null, bd = Infinity;
        for (const n of this.nodes) {
            if (Math.abs(n.p.y - p.y) > 1.2) continue;
            const d = n.p.distance(p);
            if (d < bd && (!needClear || d < 0.4 || this.clear(p, n.p, [0.6], 0.1))) { bd = d; best = n; }
        }
        return best ?? this.nodes.reduce((a, b) => (a.p.distance(p) < b.p.distance(p) ? a : b));
    }

    /** A* over node ids. doorPenalty adds cost for closed doors (used for sound propagation). */
    path(from: number, to: number, doorCost?: (id: string) => number): { ids: number[]; cost: number } | null {
        const g = new Map<number, number>([[from, 0]]), came = new Map<number, number>();
        const open = new Set<number>([from]);
        const h = (i: number) => this.nodes[i].p.distance(this.nodes[to].p);
        while (open.size) {
            let cur = -1, bf = Infinity;
            for (const i of open) { const f = g.get(i)! + h(i); if (f < bf) { bf = f; cur = i; } }
            if (cur === to) {
                const ids = [cur]; while (came.has(ids[0])) ids.unshift(came.get(ids[0])!);
                return { ids, cost: g.get(to)! };
            }
            open.delete(cur);
            for (const e of this.nodes[cur].edges) {
                const t = g.get(cur)! + e.cost + (e.door && doorCost ? doorCost(e.door) : 0);
                if (t < (g.get(e.to) ?? Infinity)) { g.set(e.to, t); came.set(e.to, cur); open.add(e.to); }
            }
        }
        return null;
    }
}
