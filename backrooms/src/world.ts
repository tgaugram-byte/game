import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TEX } from './textures';

/**
 * Infinite, deterministic, chunked levels. Each cell is CELL metres; walls sit on cell edges and are decided by a hash,
 * with open "halls", pillars and a start room carved out. Chunks are built/destroyed around the player.
 */
export const CELL = 3, CH = 12, CHM = CELL * CH;
export interface Level { id: number; name: string; sub: string; wallP: number; hallP: number; pillarP: number; height: number; fog: string; fogNear: number; fogFar: number; ambient: number; light: string; lightP: number; brokenP: number;
    wall: () => THREE.Texture; floor: () => THREE.Texture; ceil: () => THREE.Texture | null; floorRep: number; entity: 'wanderer' | 'smiler' | 'hound'; entityDelay: number; pipes?: boolean; crates?: boolean; drain: number }
export const LEVELS: Level[] = [
    { id: 0, name: 'LEVEL 0', sub: 'Лобби — бесконечные жёлтые комнаты', wallP: 0.33, hallP: 0.22, pillarP: 0.08, height: 3.0, fog: '#b9a65e', fogNear: 3, fogFar: 42, ambient: 1.05, light: '#fff4d2', lightP: 0.5, brokenP: 0.06,
      wall: TEX.wallpaper, floor: TEX.carpet, ceil: TEX.ceiling, floorRep: 2.0, entity: 'wanderer', entityDelay: 70, drain: 0.22 },
    { id: 1, name: 'LEVEL 1', sub: 'Жилая зона — бетон, лужи и мигающий свет', wallP: 0.24, hallP: 0.35, pillarP: 0.22, height: 4.2, fog: '#16181a', fogNear: 2, fogFar: 30, ambient: 0.32, light: '#e8f0ff', lightP: 0.28, brokenP: 0.25,
      wall: TEX.concrete, floor: TEX.floorConcrete, ceil: TEX.concrete, floorRep: 4, entity: 'smiler', entityDelay: 40, crates: true, drain: 0.32 },
    { id: 2, name: 'LEVEL 2', sub: 'Трубные туннели — жарко, тесно, темно', wallP: 0.5, hallP: 0.06, pillarP: 0.02, height: 2.6, fog: '#140b07', fogNear: 1, fogFar: 22, ambient: 0.16, light: '#ff8a4a', lightP: 0.16, brokenP: 0.35,
      wall: TEX.metal, floor: TEX.floorConcrete, ceil: TEX.metal, floorRep: 3, entity: 'hound', entityDelay: 25, pipes: true, drain: 0.45 }
];
const h3 = (a: number, b: number, c: number, s: number) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647 + s * 1442695041) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return (h >>> 0) / 4294967295; };
export interface Box { x0: number; x1: number; z0: number; z1: number }
export interface Item { key: string; kind: 'water' | 'battery'; x: number; z: number; mesh?: THREE.Object3D }
interface Chunk { cx: number; cz: number; group: THREE.Group; boxes: Box[]; lights: THREE.Vector3[]; flick: number[]; items: Item[]; exit: THREE.Vector3 | null }

export class World {
    chunks = new Map<string, Chunk>(); mats: Record<string, THREE.Material> = {}; taken = new Set<string>(); seed = 1;
    panelGeo = new THREE.PlaneGeometry(1.2, 1.2).rotateX(Math.PI / 2);
    constructor(public scene: THREE.Scene, public L: Level, seed: number) {
        this.seed = seed;
        const wt = L.wall(), ft = L.floor(), ct = L.ceil();
        this.mats.wall = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.92, metalness: L.pipes ? 0.3 : 0 });
        ft.repeat.set(CHM / L.floorRep, CHM / L.floorRep); this.mats.floor = new THREE.MeshStandardMaterial({ map: ft, roughness: L.id === 1 ? 0.35 : 1, metalness: L.id === 1 ? 0.15 : 0 });
        if (ct) { ct.repeat.set(CHM / 1.5, CHM / 1.5); this.mats.ceil = new THREE.MeshStandardMaterial({ map: ct, roughness: 1 }); }
        const pt = TEX.panel(); this.mats.panel = new THREE.MeshBasicMaterial({ map: pt, color: new THREE.Color(L.light).multiplyScalar(1.6) });
        this.mats.panelOff = new THREE.MeshStandardMaterial({ color: '#4a4740', roughness: 0.6 });
        this.mats.pipe = new THREE.MeshStandardMaterial({ map: TEX.metal(), roughness: 0.6, metalness: 0.6 });
        this.mats.crate = new THREE.MeshStandardMaterial({ color: '#6a5a40', roughness: 0.9 });
        this.mats.exitFrame = new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.8 }); this.mats.void = new THREE.MeshBasicMaterial({ color: '#000' });
        this.mats.exitSign = new THREE.MeshBasicMaterial({ map: TEX.exit(), color: '#ffffff' });
        this.mats.water = new THREE.MeshStandardMaterial({ color: '#cfe8ff', roughness: 0.1, transparent: true, opacity: 0.75 }); this.mats.label = new THREE.MeshBasicMaterial({ map: TEX.label() });
        this.mats.battery = new THREE.MeshStandardMaterial({ color: '#c8a020', roughness: 0.4, metalness: 0.6 });
    }
    // --- layout rules (pure functions of coordinates) ---
    private hall(cx: number, cz: number) { const hx = Math.floor(cx / 6), hz = Math.floor(cz / 6); return h3(hx, hz, 7, this.seed) < this.L.hallP; }
    private start(cx: number, cz: number) { return Math.abs(cx) <= 1 && Math.abs(cz) <= 1; }
    /** Wall on the east edge of cell (between cx and cx+1). */
    wallE(cx: number, cz: number) { if (this.start(cx, cz) || this.start(cx + 1, cz)) return false; if (this.hall(cx, cz) && this.hall(cx + 1, cz)) return false; return h3(cx, cz, 1, this.seed) < this.L.wallP; }
    wallS(cx: number, cz: number) { if (this.start(cx, cz) || this.start(cx, cz + 1)) return false; if (this.hall(cx, cz) && this.hall(cx, cz + 1)) return false; return h3(cx, cz, 2, this.seed) < this.L.wallP; }
    pillar(cx: number, cz: number) { return !this.start(cx, cz) && h3(cx, cz, 3, this.seed) < this.L.pillarP; }
    canMove(cx: number, cz: number, dx: number, dz: number) { if (dx === 1) return !this.wallE(cx, cz); if (dx === -1) return !this.wallE(cx - 1, cz); if (dz === 1) return !this.wallS(cx, cz); return !this.wallS(cx, cz - 1); }
    lightAt(cx: number, cz: number) { return h3(cx, cz, 4, this.seed) < this.L.lightP || (this.L.id === 0 && (cx + cz) % 2 === 0 && h3(cx, cz, 9, this.seed) < 0.8); }
    update(px: number, pz: number) {
        const ccx = Math.floor(px / CHM), ccz = Math.floor(pz / CHM), need = new Set<string>();
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const k = `${ccx + dx},${ccz + dz}`; need.add(k); if (!this.chunks.has(k)) this.build(ccx + dx, ccz + dz); }
        for (const [k, c] of this.chunks) if (!need.has(k)) { this.scene.remove(c.group); c.group.traverse(o => { if ((o as THREE.Mesh).geometry && o !== c.group) (o as THREE.Mesh).geometry.dispose(); }); this.chunks.delete(k); }
    }
    private build(ccx: number, ccz: number) {
        const L = this.L, H = L.height, group = new THREE.Group(), boxes: Box[] = [], walls: THREE.BufferGeometry[] = [], extra: THREE.BufferGeometry[] = [], lights: THREE.Vector3[] = [], flick: number[] = [], items: Item[] = [];
        const ox = ccx * CHM, oz = ccz * CHM, T = 0.22;
        for (let i = 0; i < CH; i++) for (let j = 0; j < CH; j++) {
            const cx = ccx * CH + i, cz = ccz * CH + j, x = cx * CELL, z = cz * CELL;
            if (this.wallE(cx, cz)) { const g = new THREE.BoxGeometry(T, H, CELL + T).translate(x + CELL, H / 2, z + CELL / 2); walls.push(g); boxes.push({ x0: x + CELL - T / 2, x1: x + CELL + T / 2, z0: z - T / 2, z1: z + CELL + T / 2 }); }
            if (this.wallS(cx, cz)) { const g = new THREE.BoxGeometry(CELL + T, H, T).translate(x + CELL / 2, H / 2, z + CELL); walls.push(g); boxes.push({ x0: x - T / 2, x1: x + CELL + T / 2, z0: z + CELL - T / 2, z1: z + CELL + T / 2 }); }
            if (this.pillar(cx, cz)) { const s = 0.6; walls.push(new THREE.BoxGeometry(s, H, s).translate(x, H / 2, z)); boxes.push({ x0: x - s / 2, x1: x + s / 2, z0: z - s / 2, z1: z + s / 2 }); }
            if (L.crates && h3(cx, cz, 11, this.seed) < 0.05 && !this.start(cx, cz)) { const s = 0.9 + h3(cx, cz, 12, this.seed) * 0.5; extra.push(new THREE.BoxGeometry(s, s, s).translate(x + CELL / 2, s / 2, z + CELL / 2)); boxes.push({ x0: x + CELL / 2 - s / 2, x1: x + CELL / 2 + s / 2, z0: z + CELL / 2 - s / 2, z1: z + CELL / 2 + s / 2 }); }
            if (this.lightAt(cx, cz)) { lights.push(new THREE.Vector3(x + CELL / 2, H - 0.02, z + CELL / 2)); const b = h3(cx, cz, 5, this.seed); flick.push(b < L.brokenP * 0.4 ? -1 : b < L.brokenP ? 1 : 0); }
            const ir = h3(cx, cz, 13, this.seed); const key = `${L.id}:${cx},${cz}`;
            if (ir < 0.012 && !this.start(cx, cz) && !this.taken.has(key)) items.push({ key, kind: h3(cx, cz, 14, this.seed) < 0.6 ? 'water' : 'battery', x: x + CELL / 2, z: z + CELL / 2 });
        }
        if (walls.length) { const m = new THREE.Mesh(mergeGeometries(walls), this.mats.wall); m.castShadow = false; group.add(m); walls.forEach(g => g.dispose()); }
        if (extra.length) { group.add(new THREE.Mesh(mergeGeometries(extra), this.mats.crate)); extra.forEach(g => g.dispose()); }
        if (L.pipes) { // pipes running along the ceiling
            const pg: THREE.BufferGeometry[] = []; for (let k = 0; k < 4; k++) { const z = oz + (k + 0.5) * CHM / 4; pg.push(new THREE.CylinderGeometry(0.12, 0.12, CHM, 8).rotateZ(Math.PI / 2).translate(ox + CHM / 2, H - 0.3 - (k % 2) * 0.25, z)); }
            for (let k = 0; k < 4; k++) { const x = ox + (k + 0.25) * CHM / 4; pg.push(new THREE.CylinderGeometry(0.08, 0.08, CHM, 8).rotateX(Math.PI / 2).translate(x, H - 0.55, oz + CHM / 2)); }
            group.add(new THREE.Mesh(mergeGeometries(pg), this.mats.pipe)); pg.forEach(g => g.dispose());
        }
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(CHM, CHM).rotateX(-Math.PI / 2).translate(ox + CHM / 2, 0, oz + CHM / 2), this.mats.floor); group.add(floor);
        if (this.mats.ceil) group.add(new THREE.Mesh(new THREE.PlaneGeometry(CHM, CHM).rotateX(Math.PI / 2).translate(ox + CHM / 2, H, oz + CHM / 2), this.mats.ceil));
        const on = lights.filter((_, i) => flick[i] >= 0), off = lights.filter((_, i) => flick[i] < 0);
        const mk = (arr: THREE.Vector3[], mat: THREE.Material) => { if (!arr.length) return null; const im = new THREE.InstancedMesh(this.panelGeo, mat, arr.length); const m4 = new THREE.Matrix4(); arr.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(i, m4); }); group.add(im); return im; };
        mk(on, this.mats.panel); mk(off, this.mats.panelOff);
        // exit: rare, far from the start
        let exit: THREE.Vector3 | null = null;
        if (Math.max(Math.abs(ccx), Math.abs(ccz)) >= 2 && h3(ccx, ccz, 21, this.seed) < 0.3) {
            const cx = ccx * CH + 6, cz = ccz * CH + 6, x = cx * CELL + CELL / 2, z = cz * CELL + CELL / 2; exit = new THREE.Vector3(x, 0, z);
            const fr = new THREE.Group(); const fm = this.mats.exitFrame;
            const post = (dx: number) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.3, 0.3), fm); p.position.set(dx, 1.15, 0); fr.add(p); }; post(-0.65); post(0.65);
            const top = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.15, 0.3), fm); top.position.y = 2.3; fr.add(top);
            const v = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.2), this.mats.void); v.position.y = 1.1; fr.add(v); const v2 = v.clone(); v2.rotation.y = Math.PI; fr.add(v2);
            const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.26), this.mats.exitSign); sign.position.set(0, 2.6, 0.16); fr.add(sign); const s2 = sign.clone(); s2.rotation.y = Math.PI; s2.position.z = -0.16; fr.add(s2);
            fr.position.copy(exit); group.add(fr);
        }
        for (const it of items) { const g = new THREE.Group(); if (it.kind === 'water') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 12), this.mats.water); b.position.y = 0.15; const lb = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.12, 12, 1, true), this.mats.label); lb.position.y = 0.14; const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 8), this.mats.battery); cap.position.y = 0.32; g.add(b, lb, cap); } else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.08), this.mats.battery); b.position.y = 0.1; g.add(b); }
            g.position.set(it.x, 0, it.z); group.add(g); it.mesh = g; }
        this.scene.add(group);
        this.chunks.set(`${ccx},${ccz}`, { cx: ccx, cz: ccz, group, boxes, lights: on, flick: flick.filter(f => f >= 0), items, exit });
    }
    /** Circle-vs-boxes collision; returns corrected position. */
    collide(x: number, z: number, r: number): [number, number] {
        for (const c of this.chunks.values()) { if (x < c.cx * CHM - 2 || x > (c.cx + 1) * CHM + 2 || z < c.cz * CHM - 2 || z > (c.cz + 1) * CHM + 2) continue;
            for (const b of c.boxes) { const nx = Math.max(b.x0, Math.min(x, b.x1)), nz = Math.max(b.z0, Math.min(z, b.z1)), dx = x - nx, dz = z - nz, d2 = dx * dx + dz * dz;
                if (d2 < r * r) { const d = Math.sqrt(d2) || 1e-4; if (d2 < 1e-8) { x += r; continue; } x = nx + dx / d * r; z = nz + dz / d * r; } } }
        return [x, z];
    }
    nearestLights(x: number, z: number, n: number) { const all: { p: THREE.Vector3; f: number; d: number }[] = []; for (const c of this.chunks.values()) c.lights.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < 900) all.push({ p, f: c.flick[i], d }); }); return all.sort((a, b) => a.d - b.d).slice(0, n); }
    exits() { const e: THREE.Vector3[] = []; for (const c of this.chunks.values()) if (c.exit) e.push(c.exit); return e; }
    items() { const a: Item[] = []; for (const c of this.chunks.values()) for (const it of c.items) if (!this.taken.has(it.key)) a.push(it); return a; }
    take(it: Item) { this.taken.add(it.key); if (it.mesh) it.mesh.visible = false; }
    dispose() { for (const c of this.chunks.values()) this.scene.remove(c.group); this.chunks.clear(); }
}
