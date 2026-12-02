import * as THREE from 'three';
import { World, CELL } from './world';
/**
 * Entities. They roam the grid, hear the player (louder when running), and chase along the shortest path
 * found by BFS through the maze walls. Variants: wanderer (Level 0), smiler (Level 1, only eyes and grin in the dark), hound (Level 2, fast).
 */
export class Entity {
    g = new THREE.Group(); x = 0; z = 0; path: [number, number][] = []; repath = 0; chase = 0; speed: number; t = 0; limbs: THREE.Object3D[] = []; target: [number, number] | null = null;
    constructor(public kind: 'wanderer' | 'smiler' | 'hound', scene: THREE.Scene) {
        this.speed = kind === 'hound' ? 4.6 : kind === 'smiler' ? 3.7 : 3.3;
        const black = new THREE.MeshStandardMaterial({ color: '#050505', roughness: 0.9 }), glow = new THREE.MeshBasicMaterial({ color: kind === 'hound' ? '#ff3a2a' : '#ffffff' });
        const cap = (r: number, l: number, x: number, y: number, z: number, parent: THREE.Object3D = this.g) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 8), black); m.position.set(x, y, z); parent.add(m); return m; };
        if (kind === 'hound') {
            cap(0.22, 1.0, 0, 0.75, 0).rotation.x = Math.PI / 2; const head = cap(0.17, 0.25, 0, 0.95, 0.75); head.rotation.x = Math.PI / 2;
            for (const [x, z] of [[-0.18, 0.4], [0.18, 0.4], [-0.18, -0.4], [0.18, -0.4]]) { const p = new THREE.Group(); p.position.set(x, 0.75, z); this.g.add(p); cap(0.06, 0.6, 0, -0.38, 0, p); this.limbs.push(p); }
            for (const x of [-0.07, 0.07]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), glow); e.position.set(x, 1.0, 0.92); this.g.add(e); }
        } else {
            const H = kind === 'smiler' ? 2.4 : 2.5; cap(0.2, H * 0.32, 0, H * 0.62, 0); const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), black); head.position.y = H * 0.92; head.scale.y = 1.25; this.g.add(head);
            for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * 0.26, H * 0.8, 0); this.g.add(a); cap(0.05, H * 0.42, 0, -H * 0.24, 0, a); this.limbs.push(a); const l = new THREE.Group(); l.position.set(s * 0.12, H * 0.45, 0); this.g.add(l); cap(0.07, H * 0.38, 0, -H * 0.22, 0, l); this.limbs.push(l); }
            for (const x of [-0.08, 0.08]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), glow); e.position.set(x, H * 0.95, 0.19); this.g.add(e); }
            if (kind === 'smiler') { const sm = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 16, Math.PI), glow); sm.rotation.z = Math.PI; sm.position.set(0, H * 0.87, 0.19); this.g.add(sm); black.transparent = true; black.opacity = 0.0; }
        }
        scene.add(this.g);
    }
    place(x: number, z: number) { this.x = x; this.z = z; this.g.position.set(x, 0, z); }
    private bfs(w: World, from: [number, number], to: [number, number]) {
        const key = (a: number, b: number) => a * 100003 + b, prev = new Map<number, number>(), q: [number, number][] = [from]; prev.set(key(...from), -1); let n = 0;
        while (q.length && n++ < 900) { const [cx, cz] = q.shift()!; if (cx === to[0] && cz === to[1]) break;
            for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, nz = cz + dz, k = key(nx, nz); if (prev.has(k) || Math.abs(nx - from[0]) > 14 || Math.abs(nz - from[1]) > 14 || !w.canMove(cx, cz, dx, dz)) continue; prev.set(k, key(cx, cz)); q.push([nx, nz]); } }
        const path: [number, number][] = []; let k = key(...to); if (!prev.has(k)) return path;
        while (k !== -1 && path.length < 60) { const cx = Math.round(k / 100003), cz = k - cx * 100003; path.unshift([cx, cz]); k = prev.get(k)!; }
        return path;
    }
    /** Returns distance to the player. */
    update(dt: number, w: World, px: number, pz: number, noise: number) {
        this.t += dt; const d = Math.hypot(px - this.x, pz - this.z);
        if (d < 14 + noise * 14) this.chase = 8; else this.chase -= dt;
        const me: [number, number] = [Math.floor(this.x / CELL), Math.floor(this.z / CELL)];
        if ((this.repath -= dt) <= 0) {
            this.repath = this.chase > 0 ? 0.5 : 3;
            const goal: [number, number] = this.chase > 0 ? [Math.floor(px / CELL), Math.floor(pz / CELL)] : [me[0] + Math.round((Math.random() - 0.5) * 10), me[1] + Math.round((Math.random() - 0.5) * 10)];
            this.path = this.bfs(w, me, goal); this.path.shift();
        }
        let tx = px, tz = pz;
        if (this.path.length) { const [cx, cz] = this.path[0]; tx = cx * CELL + CELL / 2; tz = cz * CELL + CELL / 2; if (Math.hypot(tx - this.x, tz - this.z) < 0.3) this.path.shift(); }
        else if (this.chase <= 0 || d > 4) { tx = this.x; tz = this.z; }
        const sp = (this.chase > 0 ? this.speed : this.speed * 0.35) * dt, dx = tx - this.x, dz = tz - this.z, l = Math.hypot(dx, dz);
        if (l > 0.01) { this.x += dx / l * Math.min(sp, l); this.z += dz / l * Math.min(sp, l); this.g.rotation.y = Math.atan2(dx, dz); }
        this.g.position.set(this.x, this.kind === 'smiler' ? Math.sin(this.t * 2) * 0.08 : 0, this.z);
        const ph = this.t * (this.chase > 0 ? 9 : 4); this.limbs.forEach((o, i) => o.rotation.x = Math.sin(ph + i * Math.PI) * (this.chase > 0 ? 0.8 : 0.35));
        return d;
    }
    dispose(scene: THREE.Scene) { scene.remove(this.g); }
}
