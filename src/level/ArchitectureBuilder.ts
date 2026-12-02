import {
    LEVELS, ROOMS, OPENINGS, STAIRS, FLOOR_HOLES, CEILING_HOLES, PARTITIONS, WALL_EXT, WALL_INT, SLAB,
    roomAt, type LevelId, type Rect, type Opening, type Stair, type WallAxis
} from './LevelData';
import { MeshBuilder, type V3 } from './MeshBuilder';

/** Static collider: axis-aligned box, optionally rotated about X (ramps). */
export interface BoxCollider { center: V3; half: V3; rotX?: number; tag?: string; }

export interface LightSpec { pos: V3; color: [number, number, number]; intensity: number; range: number; room: string; on?: string; standing?: boolean; }

export interface ArchitectureResult { colliders: BoxCollider[]; lights: LightSpec[]; stats: { walls: number; openings: number } }

const TRIM = 'wood_trim';
const EPS = 1e-6;

/** Union of 1D intervals. */
export function mergeIntervals(iv: [number, number][]): [number, number][] {
    const s = iv.slice().sort((a, b) => a[0] - b[0]);
    const out: [number, number][] = [];
    for (const [a, b] of s) {
        const last = out[out.length - 1];
        if (last && a <= last[1] + EPS) last[1] = Math.max(last[1], b);
        else out.push([a, b]);
    }
    return out;
}

/** Rect minus rect -> up to 4 rects. */
export function subtractRect(r: Rect, h: Rect): Rect[] {
    if (h.x1 <= r.x0 || h.x0 >= r.x1 || h.z1 <= r.z0 || h.z0 >= r.z1) return [r];
    const out: Rect[] = [];
    if (h.z0 > r.z0) out.push({ x0: r.x0, z0: r.z0, x1: r.x1, z1: h.z0 });
    if (h.z1 < r.z1) out.push({ x0: r.x0, z0: h.z1, x1: r.x1, z1: r.z1 });
    const z0 = Math.max(r.z0, h.z0), z1 = Math.min(r.z1, h.z1);
    if (h.x0 > r.x0) out.push({ x0: r.x0, z0, x1: h.x0, z1 });
    if (h.x1 < r.x1) out.push({ x0: h.x1, z0, x1: r.x1, z1 });
    return out;
}

export class ArchitectureBuilder {
    readonly colliders: BoxCollider[] = [];
    readonly lights: LightSpec[] = [];
    private wallCount = 0;

    constructor(private mb: MeshBuilder) {}

    build(): ArchitectureResult {
        for (const id of ['B', 'G', 'F'] as LevelId[]) {
            this.mb.group = id;
            this.buildWalls(id);
            this.buildFloorsAndCeilings(id);
        }
        this.mb.group = 'G';
        for (const p of PARTITIONS) this.buildPartition(p);
        for (const s of STAIRS) { this.mb.group = s.id === 'stair_basement' ? 'B' : 'G'; this.buildStair(s); }
        this.mb.group = 'F';
        this.buildStairwellRailing();
        this.mb.group = 'X';
        this.buildRoof();
        this.buildGround();
        this.buildLights();
        return { colliders: this.colliders, lights: this.lights, stats: { walls: this.wallCount, openings: OPENINGS.length } };
    }

    // ------------------------------------------------------------------ walls
    private isExterior(level: LevelId, axis: WallAxis, at: number) {
        const f = LEVELS[level].footprint;
        return axis === 'h' ? (Math.abs(at - f.z0) < EPS || Math.abs(at - f.z1) < EPS) : (Math.abs(at - f.x0) < EPS || Math.abs(at - f.x1) < EPS);
    }

    private buildWalls(level: LevelId) {
        const rooms = ROOMS.filter(r => r.level === level);
        const lines = new Map<string, { axis: WallAxis; at: number; iv: [number, number][]; breaks: number[] }>();
        const add = (axis: WallAxis, at: number, a: number, b: number) => {
            const key = `${axis}:${at.toFixed(3)}`;
            let l = lines.get(key);
            if (!l) { l = { axis, at, iv: [], breaks: [] }; lines.set(key, l); }
            l.iv.push([a, b]); l.breaks.push(a, b);
        };
        for (const r of rooms) {
            add('h', r.z0, r.x0, r.x1); add('h', r.z1, r.x0, r.x1);
            add('v', r.x0, r.z0, r.z1); add('v', r.x1, r.z0, r.z1);
        }
        const L = LEVELS[level];
        const y0 = L.y, y1 = L.y + L.wallHeight;
        for (const line of lines.values()) {
            const ext = this.isExterior(level, line.axis, line.at);
            const t = ext ? WALL_EXT : WALL_INT;
            const ops = OPENINGS.filter(o => o.level === level && o.axis === line.axis && Math.abs(o.at - line.at) < EPS);
            const breaks = new Set(line.breaks);
            for (const o of ops) { breaks.add(o.c - o.w / 2); breaks.add(o.c + o.w / 2); }
            for (const [a0, b0] of mergeIntervals(line.iv)) {
                // extend ends to close corners / T-junctions
                const endExt = (s: number) => {
                    const perpExt = this.isExterior(level, line.axis === 'h' ? 'v' : 'h', s);
                    return (perpExt ? WALL_EXT : WALL_INT) / 2;
                };
                const a = a0 - endExt(a0), b = b0 + endExt(b0);
                const cuts = [a, ...[...breaks].filter(x => x > a0 + EPS && x < b0 - EPS).sort((p, q) => p - q), b];
                for (let i = 0; i < cuts.length - 1; i++) {
                    const s0 = cuts[i], s1 = cuts[i + 1];
                    if (s1 - s0 < EPS) continue;
                    const mid = (s0 + s1) / 2;
                    const op = ops.find(o => mid > o.c - o.w / 2 && mid < o.c + o.w / 2);
                    const [matA, matB] = this.sideMaterials(level, line.axis, line.at, mid, t);
                    const nearOp = (x: number) => ops.some(o => Math.abs(x - (o.c - o.w / 2)) < 1e-4 || Math.abs(x - (o.c + o.w / 2)) < 1e-4);
                    const caps = { start: nearOp(s0), end: nearOp(s1) };
                    if (!op) {
                        this.wallPiece(line.axis, line.at, t, s0, s1, y0, y1, matA, matB, caps);
                    } else {
                        const top = y0 + (op.sill ?? 0) + op.h;
                        this.wallPiece(line.axis, line.at, t, s0, s1, top, y1, matA, matB, { start: false, end: false }, true);
                        if (op.sill) this.wallPiece(line.axis, line.at, t, s0, s1, y0, y0 + op.sill, matA, matB, { start: false, end: false }, false, true);
                    }
                }
            }
            for (const o of ops) this.buildOpening(o, t, ext);
        }
    }

    /** Material on the "negative" side (north/west) and "positive" side (south/east). */
    private sideMaterials(level: LevelId, axis: WallAxis, at: number, along: number, t: number): [string, string] {
        const off = t / 2 + 0.05;
        const pick = (sign: number) => {
            const r = axis === 'h' ? roomAt(level, along, at + sign * off) : roomAt(level, at + sign * off, along);
            return r ? r.wall : 'bricks_ext';
        };
        return [pick(-1), pick(1)];
    }

    private wallPiece(axis: WallAxis, at: number, t: number, s0: number, s1: number, y0: number, y1: number, neg: string, pos: string,
        caps = { start: false, end: false }, bottomVisible = false, topVisible = false) {
        if (y1 - y0 < EPS) return;
        this.wallCount++;
        // 4 mm overlap with neighbours: no sub-pixel cracks (sparkling dots) between pieces
        if (!caps.start) s0 -= 0.004;
        if (!caps.end) s1 += 0.004;
        const capS = caps.start ? neg : null, capE = caps.end ? neg : null;
        const top = topVisible ? neg : null, bot = bottomVisible ? neg : null;
        if (axis === 'h') {
            this.mb.box([s0, y0, at - t / 2], [s1, y1, at + t / 2], { nz: neg, pz: pos, px: capE, nx: capS, py: top, ny: bot });
            this.colliders.push({ center: [(s0 + s1) / 2, (y0 + y1) / 2, at], half: [(s1 - s0) / 2, (y1 - y0) / 2, t / 2] });
        } else {
            this.mb.box([at - t / 2, y0, s0], [at + t / 2, y1, s1], { nx: neg, px: pos, pz: capE, nz: capS, py: top, ny: bot });
            this.colliders.push({ center: [at, (y0 + y1) / 2, (s0 + s1) / 2], half: [t / 2, (y1 - y0) / 2, (s1 - s0) / 2] });
        }
    }

    // --------------------------------------------------------------- openings
    /** Helper: box in "wall space" (along, y, across) converted to world. */
    private wbox(o: Opening, a0: number, a1: number, y0: number, y1: number, c0: number, c1: number, mat: string, collide = false) {
        const min: V3 = o.axis === 'h' ? [a0, y0, o.at + c0] : [o.at + c0, y0, a0];
        const max: V3 = o.axis === 'h' ? [a1, y1, o.at + c1] : [o.at + c1, y1, a1];
        this.mb.boxAll(min, max, mat);
        if (collide) this.colliders.push({ center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2], half: [(max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2], tag: o.id });
    }

    private buildOpening(o: Opening, t: number, _ext: boolean) {
        const y = LEVELS[o.level].y;
        const a0 = o.c - o.w / 2, a1 = o.c + o.w / 2;
        const sill = y + (o.sill ?? 0), top = sill + o.h;
        const cw = 0.075, proud = 0.022;
        if (o.kind === 'window') {
            // frame (jambs, head, sill board), mullion + transom, glass
            const fd = 0.06;
            this.wbox(o, a0, a0 + 0.06, sill, top, -fd, fd, TRIM);
            this.wbox(o, a1 - 0.06, a1, sill, top, -fd, fd, TRIM);
            this.wbox(o, a0, a1, top - 0.06, top, -fd, fd, TRIM);
            this.wbox(o, a0, a1, sill, sill + 0.05, -fd, fd, TRIM);
            if (o.w > 0.7) this.wbox(o, o.c - 0.025, o.c + 0.025, sill, top, -0.03, 0.03, TRIM);
            if (o.h > 1.0) this.wbox(o, a0, a1, sill + o.h * 0.68, sill + o.h * 0.68 + 0.04, -0.03, 0.03, TRIM);
            this.wbox(o, a0, a1, sill, top, -0.004, 0.004, 'glass', true);
            // interior sill board on the room side(s)
            this.wbox(o, a0 - 0.08, a1 + 0.08, sill - 0.03, sill, -t / 2 - 0.06, t / 2 + 0.06, TRIM);
            return;
        }
        // Door casings on both faces
        for (const side of [-1, 1]) {
            const c0 = side < 0 ? -t / 2 - proud : t / 2 + 0.002, c1 = side < 0 ? -t / 2 - 0.002 : t / 2 + proud;
            this.wbox(o, a0 - cw, a0, y, top + cw, c0, c1, TRIM);
            this.wbox(o, a1, a1 + cw, y, top + cw, c0, c1, TRIM);
            this.wbox(o, a0 - cw, a1 + cw, top, top + cw, c0, c1, TRIM);
        }
        // Reveal lining
        this.wbox(o, a0, a0 + 0.02, y, top, -t / 2, t / 2, TRIM);
        this.wbox(o, a1 - 0.02, a1, y, top, -t / 2, t / 2, TRIM);
        this.wbox(o, a0, a1, top - 0.02, top, -t / 2, t / 2, TRIM);
        // Threshold
        this.wbox(o, a0, a1, y, y + 0.015, -t / 2, t / 2, 'wood_dark');
    }

    // --------------------------------------------------------- floors/ceilings
    private buildFloorsAndCeilings(level: LevelId) {
        const L = LEVELS[level];
        const holes = FLOOR_HOLES.filter(h => h.level === level).map(h => h.rect);
        const upperLevel: LevelId | null = level === 'B' ? 'G' : level === 'G' ? 'F' : null;
        const ceilHoles = [...(upperLevel ? FLOOR_HOLES.filter(h => h.level === upperLevel).map(h => h.rect) : []), ...CEILING_HOLES.filter(h => h.level === level).map(h => h.rect)];
        for (const r of ROOMS.filter(x => x.level === level)) {
            let parts: Rect[] = [r];
            for (const h of holes) parts = parts.flatMap(p => subtractRect(p, h));
            for (const p of parts) {
                this.mb.polygon(r.floor, [[p.x0, L.y, p.z1], [p.x1, L.y, p.z1], [p.x1, L.y, p.z0], [p.x0, L.y, p.z0]], [0, 1, 0]);
                this.colliders.push({ center: [(p.x0 + p.x1) / 2, L.y - SLAB / 2, (p.z0 + p.z1) / 2], half: [(p.x1 - p.x0) / 2, SLAB / 2, (p.z1 - p.z0) / 2] });
            }
            let cparts: Rect[] = [r];
            for (const h of ceilHoles) cparts = cparts.flatMap(p => subtractRect(p, h));
            const cy = L.y + L.wallHeight;
            for (const p of cparts) this.mb.polygon(r.ceiling, [[p.x0, cy, p.z0], [p.x1, cy, p.z0], [p.x1, cy, p.z1], [p.x0, cy, p.z1]], [0, -1, 0]);
            this.buildRoomTrim(r, L.y, cy);
        }
        // Slab edges around holes in this level's floor
        for (const h of holes) {
            // Solid fascia boards that overlap floor and ceiling by a few mm, so the hole edge has no cracks.
            const yb = L.y - SLAB - 0.01, yt = L.y + 0.003, k = 0.03;
            this.mb.box([h.x0 - k, yb, h.z0 - k], [h.x0 + 0.004, yt, h.z1 + k], { px: 'wood_trim', ny: 'wood_trim', py: 'wood_trim' });
            this.mb.box([h.x0, yb, h.z0 - k], [h.x1, yt, h.z0 + 0.004], { pz: 'wood_trim', ny: 'wood_trim', py: 'wood_trim' });
            this.mb.box([h.x0, yb, h.z1 - 0.004], [h.x1, yt, h.z1 + k], { nz: 'wood_trim', ny: 'wood_trim', py: 'wood_trim' });
        }
    }

    /** Skirting boards and cornice along the room perimeter, interrupted at door openings. */
    private buildRoomTrim(r: (typeof ROOMS)[number], y0: number, y1: number) {
        const half = (axis: WallAxis, at: number) => (this.isExterior(r.level, axis, at) ? WALL_EXT : WALL_INT) / 2;
        const skH = r.level === 'B' ? 0 : 0.12, skD = 0.018, coH = r.level === 'B' ? 0 : 0.07;
        const edges: { axis: WallAxis; at: number; from: number; to: number; inward: number }[] = [
            { axis: 'h', at: r.z0, from: r.x0, to: r.x1, inward: 1 },
            { axis: 'h', at: r.z1, from: r.x0, to: r.x1, inward: -1 },
            { axis: 'v', at: r.x0, from: r.z0, to: r.z1, inward: 1 },
            { axis: 'v', at: r.x1, from: r.z0, to: r.z1, inward: -1 }
        ];
        for (const e of edges) {
            const face = e.at + e.inward * half(e.axis, e.at);
            const doors = OPENINGS.filter(o => o.level === r.level && o.axis === e.axis && Math.abs(o.at - e.at) < EPS && o.kind !== 'window')
                .map(o => [o.c - o.w / 2 - 0.075, o.c + o.w / 2 + 0.075] as [number, number]);
            // perpendicular wall half-thickness at ends
            const s0 = e.from + half(e.axis === 'h' ? 'v' : 'h', e.from), s1 = e.to - half(e.axis === 'h' ? 'v' : 'h', e.to);
            let segs: [number, number][] = [[s0, s1]];
            for (const [d0, d1] of doors) segs = segs.flatMap(([a, b]) => (d1 <= a || d0 >= b) ? [[a, b] as [number, number]] : ([[a, d0], [d1, b]] as [number, number][]).filter(([p, q]) => q - p > 0.02));
            const f1 = face + e.inward * 0.002; const c0 = Math.min(f1, f1 + e.inward * skD), c1 = Math.max(f1, f1 + e.inward * skD);
            for (const [a, b] of segs) {
                if (skH > 0) {
                    const min: V3 = e.axis === 'h' ? [a, y0, c0] : [c0, y0, a];
                    const max: V3 = e.axis === 'h' ? [b, y0 + skH, c1] : [c1, y0 + skH, b];
                    this.mb.boxAll(min, max, TRIM);
                }
            }
            if (coH > 0) {
                const f2 = face + e.inward * 0.002; const k0 = Math.min(f2, f2 + e.inward * 0.05), k1 = Math.max(f2, f2 + e.inward * 0.05);
                const min: V3 = e.axis === 'h' ? [s0, y1 - coH, k0] : [k0, y1 - coH, s0];
                const max: V3 = e.axis === 'h' ? [s1, y1, k1] : [k1, y1, s1];
                this.mb.boxAll(min, max, r.ceiling);
            }
        }
    }

    // ------------------------------------------------------------ partitions
    private buildPartition(p: (typeof PARTITIONS)[number]) {
        const L = LEVELS[p.level];
        const y0 = L.y, y1 = L.y + L.wallHeight;
        const t = p.thickness;
        if (!p.underStair) {
            const min: V3 = p.axis === 'h' ? [p.from, y0, p.at - t / 2] : [p.at - t / 2, y0, p.from];
            const max: V3 = p.axis === 'h' ? [p.to, y1, p.at + t / 2] : [p.at + t / 2, y1, p.to];
            const mat = ROOMS.find(r => r.id === 'G2')!.wall;
            this.mb.boxAll(min, max, mat);
            this.colliders.push({ center: [(min[0] + max[0]) / 2, (y0 + y1) / 2, (min[2] + max[2]) / 2], half: [(max[0] - min[0]) / 2, (y1 - y0) / 2, (max[2] - min[2]) / 2] });
            return;
        }
        // Under-stair wall (axis 'v'): follows the stair line, with the basement door gap.
        const s = STAIRS.find(x => x.id === p.underStair)!;
        const door = OPENINGS.find(o => o.id === 'door_basement')!;
        const lineY = (z: number) => s.yLow + (s.yHigh - s.yLow) * (s.fromZ - z) / (s.fromZ - s.toZ);
        const clampY = (z: number) => Math.min(y1, lineY(z));
        const d0 = door.c - door.w / 2, d1 = door.c + door.w / 2, dTop = y0 + door.h;
        const mat = ROOMS.find(r => r.id === 'G2')!.wall;
        const x0 = p.at - t / 2, x1 = p.at + t / 2;
        // north strip
        this.mb.extrudeX(mat, [[d0, y0], [p.from, y0], [p.from, y1], [d0, y1]], x0, x1);
        // above door
        this.mb.extrudeX(mat, [[d1, dTop], [d0, dTop], [d0, y1], [d1, clampY(d1)]], x0, x1);
        // main sloped panel
        const zc = s.fromZ - (y1 - s.yLow) / (s.yHigh - s.yLow) * (s.fromZ - s.toZ); // where stair line crosses ceiling
        const prof: [number, number][] = [[p.to, y0], [d1, y0], [d1, clampY(d1)]];
        if (zc > d1) prof.push([zc, y1]);
        prof.push([p.to, y0 + 0.001]);
        this.mb.extrudeX(mat, prof.filter((v, i, arr) => i === 0 || Math.hypot(v[0] - arr[i - 1][0], v[1] - arr[i - 1][1]) > 1e-4), x0, x1);
        // colliders (full-height boxes; the stair itself is east of this wall)
        this.colliders.push({ center: [p.at, (y0 + y1) / 2, (p.from + d0) / 2], half: [t / 2, (y1 - y0) / 2, (d0 - p.from) / 2] });
        this.colliders.push({ center: [p.at, (dTop + y1) / 2, (d0 + d1) / 2], half: [t / 2, (y1 - dTop) / 2, (d1 - d0) / 2] });
        this.colliders.push({ center: [p.at, (y0 + y1) / 2, (d1 + p.to) / 2], half: [t / 2, (y1 - y0) / 2, (p.to - d1) / 2] });
    }

    // ---------------------------------------------------------------- stairs
    private buildStair(s: Stair) {
        const dir = Math.sign(s.toZ - s.fromZ);
        const run = Math.abs(s.toZ - s.fromZ) / s.steps;
        const rise = (s.yHigh - s.yLow) / s.steps;
        const solid = s.id === 'stair_basement';
        const tread = solid ? 'concrete' : 'parquet';
        for (let i = 0; i < s.steps; i++) {
            const za = s.fromZ + dir * i * run, zb = s.fromZ + dir * (i + 1) * run;
            const top = s.yLow + (i + 1) * rise;
            const bottom = solid ? s.yLow : top - rise - 0.05;
            const z0 = Math.min(za, zb), z1 = Math.max(za, zb);
            // tread with a small nosing overhang
            const nose = 0.025;
            this.mb.box([s.x0, top - 0.035, dir < 0 ? z0 : z0 - nose], [s.x1, top, dir < 0 ? z1 + nose : z1], { py: tread, px: TRIM, nx: TRIM, pz: TRIM, nz: TRIM, ny: TRIM });
            this.mb.box([s.x0 + 0.01, bottom, z0], [s.x1 - 0.01, top - 0.035, z1], { px: TRIM, nx: TRIM, pz: TRIM, nz: TRIM, ny: TRIM });
            if (s.railWest && i % 1 === 0) {
                const bz = (z0 + z1) / 2;
                this.mb.boxAll([s.x0 + 0.03, top, bz - 0.02], [s.x0 + 0.07, top + 0.86, bz + 0.02], 'wood_rail');
            }
        }
        // stringer on the open (west) side
        const rail = (y0: number, y1: number, xa: number, xb: number, mat: string) =>
            this.mb.extrudeX(mat, [[s.fromZ, s.yLow + y0], [s.toZ, s.yHigh + y0], [s.toZ, s.yHigh + y1], [s.fromZ, s.yLow + y1]], xa, xb);
        rail(-0.3, 0.07, s.x0 - 0.006, s.x0 + 0.045, TRIM);
        if (s.railWest) {
            rail(0.86, 0.93, s.x0 + 0.01, s.x0 + 0.09, 'wood_rail');
            // newel post at the bottom
            this.mb.boxAll([s.x0, s.yLow, s.fromZ - 0.1], [s.x0 + 0.1, s.yLow + 1.05, s.fromZ], 'wood_rail');
            this.mb.boxAll([s.x0 - 0.01, s.yLow + 1.05, s.fromZ - 0.11], [s.x0 + 0.11, s.yLow + 1.1, s.fromZ + 0.01], 'wood_rail');
        }
        // wall-mounted handrail on the east wall
        rail(0.88, 0.93, s.x1 - 0.08, s.x1 - 0.03, 'wood_rail');
        // ramp collider (smooth walking on stairs)
        const L = Math.hypot(s.toZ - s.fromZ, s.yHigh - s.yLow);
        const ang = Math.atan2(s.yHigh - s.yLow, Math.abs(s.toZ - s.fromZ));
        const th = 0.05;
        const nY = Math.cos(ang), nZ = -dir * Math.sin(ang) * -1; // normal tilts towards the low end
        const cz = (s.fromZ + s.toZ) / 2, cy = (s.yLow + s.yHigh) / 2;
        this.colliders.push({ center: [(s.x0 + s.x1) / 2, cy - nY * th, cz - Math.sign(s.fromZ - s.toZ) * -1 * nZ * th * 0], half: [(s.x1 - s.x0) / 2, th, L / 2 + 0.05], rotX: dir < 0 ? ang : -ang, tag: s.id });
        if (solid) {
            // side wall so the solid basement flight can only be entered from its foot
            this.colliders.push({ center: [s.x0 - 0.03, (s.yLow + s.yHigh) / 2, (s.toZ + s.fromZ - run * 3) / 2], half: [0.04, (s.yHigh - s.yLow) / 2, Math.abs(s.fromZ - run * 3 - s.toZ) / 2] });
        }
    }

    /** Balustrade around the stairwell hole on the first floor (west edge). */
    private buildStairwellRailing() {
        const h = FLOOR_HOLES.find(x => x.level === 'F')!.rect;
        const y = LEVELS.F.y;
        const x = h.x0;
        for (let z = h.z0 + 0.12; z < h.z1 - 0.05; z += 0.13) this.mb.boxAll([x + 0.02, y, z - 0.02], [x + 0.06, y + 0.9, z + 0.02], 'wood_rail');
        this.mb.boxAll([x - 0.01, y + 0.9, h.z0], [x + 0.09, y + 0.96, h.z1], 'wood_rail');
        this.mb.boxAll([x - 0.02, y, h.z0 - 0.05], [x + 0.1, y + 1.05, h.z0 + 0.07], 'wood_rail');
        this.colliders.push({ center: [x + 0.04, y + 0.5, (h.z0 + h.z1) / 2], half: [0.05, 0.5, (h.z1 - h.z0) / 2] });
    }

    // ------------------------------------------------------------ exterior
    private buildRoof() {
        const yE = LEVELS.F.y + LEVELS.F.wallHeight + 0.25, yR = yE + 2.6, zR = 6.5, o = 0.45;
        const x0 = -o, x1 = 18 + o, z0 = -o, z1 = 13 + o;
        const slopeN: V3 = [0, 1, -1], slopeS: V3 = [0, 1, 1];
        this.mb.polygon('roof', [[x0, yE - 0.2, z0], [x0, yR, zR], [x1, yR, zR], [x1, yE - 0.2, z0]], slopeN);
        this.mb.polygon('roof', [[x1, yE - 0.2, z1], [x1, yR, zR], [x0, yR, zR], [x0, yE - 0.2, z1]], slopeS);
        // gables
        this.mb.polygon('bricks_ext', [[0, yE - 0.25, 0], [0, yE - 0.25, 13], [0, yR - 0.1, zR]], [-1, 0, 0]);
        this.mb.polygon('bricks_ext', [[18, yE - 0.25, 13], [18, yE - 0.25, 0], [18, yR - 0.1, zR]], [1, 0, 0]);
        // attic floor slab top edge (eaves band)
        this.mb.box([-0.2, yE - 0.25, -0.2], [18.2, yE, 13.2], { px: 'wood_dark', nx: 'wood_dark', pz: 'wood_dark', nz: 'wood_dark' });
    }

    private buildGround() {
        const g = 60;
        this.mb.polygon('ground', [[-g, -0.02, g], [g, -0.02, g], [g, -0.02, -g], [-g, -0.02, -g]], [0, 1, 0]);
        // porch step in front of the door
        this.mb.boxAll([7.9, -0.02, 13.2], [9.6, 0.0, 14.1], 'concrete');
    }

    private buildLights() {
        for (const r of ROOMS) {
            if (!r.lamp) continue;
            const L = LEVELS[r.level];
            const [x, z] = r.lamp.offset ?? [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
            const y = L.y + (r.lamp.height ?? L.wallHeight - 0.45);
            const diag = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
            this.lights.push({ pos: [x, r.lamp.height === 0 ? L.y : y, z], color: r.lamp.color, intensity: r.lamp.intensity, range: r.lamp.on ? 4.2 : Math.min(7.5, Math.max(3.5, diag * 0.75)), room: r.id, on: r.lamp.on, standing: r.lamp.height === 0 });
        }
    }
}
