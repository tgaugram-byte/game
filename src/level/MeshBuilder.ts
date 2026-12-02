import * as pc from 'playcanvas';

export type V3 = [number, number, number];

/** Accumulates triangles per material key; UVs are world-planar so textures stay continuous across pieces. */
export class MeshBuilder {
    private buckets = new Map<string, { p: number[]; n: number[]; uv: number[]; i: number[] }>();
    /** Current group (level id or 'X' for exterior); geometry is bucketed per group+material so whole floors can be hidden. */
    group = 'X';
    constructor(private uvScale: (mat: string) => number) {}

    private bucket(mat: string) {
        const key = `${this.group}|${mat}`;
        let b = this.buckets.get(key);
        if (!b) { b = { p: [], n: [], uv: [], i: [] }; this.buckets.set(key, b); }
        return b;
    }

    /** Planar convex polygon (CCW when seen from the side `normal` points to). UV axes: right/up of that view. */
    polygon(mat: string, pts: V3[], normal: V3, up?: V3) {
        const b = this.bucket(mat);
        const n = normalize(normal);
        const u = up ?? (Math.abs(n[1]) > 0.9 ? [0, 0, -1] as V3 : [0, 1, 0] as V3);
        const f: V3 = [-n[0], -n[1], -n[2]];
        const r = normalize(cross(f, u));
        const vUp = normalize(cross(r, f));
        const s = 1 / this.uvScale(mat.split('|').pop()!);
        // Robust winding: ensure the polygon faces `normal`.
        if (pts.length >= 3) {
            const e1: V3 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]];
            const e2: V3 = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]];
            if (dot(cross(e1, e2), n) < 0) pts = pts.slice().reverse();
        }
        const base = b.p.length / 3;
        for (const p of pts) {
            b.p.push(p[0], p[1], p[2]);
            b.n.push(n[0], n[1], n[2]);
            b.uv.push(dot(p, r) * s, dot(p, vUp) * s);
        }
        for (let k = 1; k < pts.length - 1; k++) b.i.push(base, base + k, base + k + 1);
    }

    /** Axis-aligned box. `mats` per face; null/undefined skips a face. */
    box(min: V3, max: V3, mats: { px?: string | null; nx?: string | null; py?: string | null; ny?: string | null; pz?: string | null; nz?: string | null }) {
        const [x0, y0, z0] = min, [x1, y1, z1] = max;
        if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
        if (mats.px) this.polygon(mats.px, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]);
        if (mats.nx) this.polygon(mats.nx, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
        if (mats.pz) this.polygon(mats.pz, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
        if (mats.nz) this.polygon(mats.nz, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]);
        if (mats.py) this.polygon(mats.py, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]);
        if (mats.ny) this.polygon(mats.ny, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
    }

    boxAll(min: V3, max: V3, mat: string) { this.box(min, max, { px: mat, nx: mat, py: mat, ny: mat, pz: mat, nz: mat }); }

    /** Extrude a convex 2D profile drawn in the (z, y) plane along X from x0 to x1. Profile must be CCW seen from +X. */
    extrudeX(mat: string, profile: [number, number][], x0: number, x1: number, capMat = mat) {
        const n = profile.length;
        this.polygon(capMat, profile.map(([z, y]) => [x1, y, z] as V3), [1, 0, 0]);
        this.polygon(capMat, profile.slice().reverse().map(([z, y]) => [x0, y, z] as V3), [-1, 0, 0]);
        for (let k = 0; k < n; k++) {
            const [za, ya] = profile[k], [zb, yb] = profile[(k + 1) % n];
            // outward normal of edge a->b for a CCW (seen from +X: right = -Z) profile
            const ez = zb - za, ey = yb - ya;
            const nz = -ey, ny = ez; // outward normal for a CCW profile (seen from +X)
            const len = Math.hypot(nz, ny) || 1;
            const nrm: V3 = [0, ny / len, nz / len];
            this.polygon(mat, [[x0, ya, za], [x0, yb, zb], [x1, yb, zb], [x1, ya, za]], nrm, [1, 0, 0]);
        }
    }

    build(device: pc.GraphicsDevice, materials: (key: string) => pc.Material): pc.MeshInstance[] {
        return [...this.buildGroups(device, materials).values()].flat();
    }

    buildGroups(device: pc.GraphicsDevice, materials: (key: string) => pc.Material): Map<string, pc.MeshInstance[]> {
        const groups = new Map<string, pc.MeshInstance[]>();
        for (const [bkey, b] of this.buckets) {
            const [group, key] = bkey.split('|');
            if (!groups.has(group)) groups.set(group, []);
            const out = groups.get(group)!;
            if (!b.i.length) continue;
            const mesh = new pc.Mesh(device);
            mesh.setPositions(b.p);
            mesh.setNormals(b.n);
            mesh.setUvs(0, b.uv);
            mesh.setVertexStream(pc.SEMANTIC_TANGENT, pc.calculateTangents(b.p, b.n, b.uv, b.i), 4);
            mesh.setIndices(b.p.length / 3 > 65535 ? new Uint32Array(b.i) : new Uint16Array(b.i));
            mesh.update(pc.PRIMITIVE_TRIANGLES);
            out.push(new pc.MeshInstance(mesh, materials(key)));
        }
        return groups;
    }

    get triangleCount() { let t = 0; for (const b of this.buckets.values()) t += b.i.length / 3; return t; }
}

export function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
export function dot(a: V3, b: V3) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function normalize(a: V3): V3 { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
