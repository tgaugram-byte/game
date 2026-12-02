import * as THREE from 'three';
import { curved } from '../utils/Curve.js';
import { LANES } from '../world/WorldGenerator.js';
import { powerIcon, shade } from '../utils/Textures.js';

/**
 * Obstacles, coins and power-ups with object pooling.
 *
 *  - Every visual (train car, ramp, barrier, power-up) is a THREE.Group created once and parked
 *    invisible in a free list when it leaves the screen; the generator takes from the pools.
 *  - Coins are ONE InstancedMesh (700 instances) with an index free list: a coin is just a matrix.
 *  - The number of PointLights in the scene never changes (3 headlights + 2 power-up lights are
 *    created up front and re-assigned), so three.js never has to recompile shaders mid-run.
 *
 * Coordinates: the player runs towards -Z. An obstacle spans [z1, z0] with z0 the end nearest the player.
 */
export const CAR = 10, CAR_GAP = 0.45, TOP = 3.4, RAMP_L = 8;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Pool {
    constructor(make) { this.make = make; this.free = []; }
    get() { const o = this.free.pop() || this.make(); o.visible = true; return o; }
    put(o) { o.visible = false; this.free.push(o); }
}

export const POWER_KINDS = ['jet', 'shoes', 'magnet', 'board'];
export const POWER_COLORS = { jet: [1, 0.55, 0.15], shoes: [0.2, 1, 0.45], magnet: [1, 0.25, 0.35], board: [0.1, 0.8, 1] };

export class Obstacles {
    constructor(scene, T, shadows) {
        this.scene = scene; this.list = []; this.pickups = []; this.coins = [];
        const std = o => curved(new THREE.MeshStandardMaterial(o));
        const G = this.G = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 16), sphere: new THREE.SphereGeometry(0.5, 16, 10) };
        const M = this.M = {
            sides: T.trains.map(t => std({ map: t, roughness: 0.45, metalness: 0.35 })),
            front: std({ map: T.trainFront, roughness: 0.4, metalness: 0.4 }),
            roof: std({ color: '#b9c2cf', roughness: 0.5, metalness: 0.6 }),
            under: std({ color: '#26262e', roughness: 0.8 }),
            head: curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.4), toneMapped: false })),
            tail: curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.2), toneMapped: false })),
            ramp: std({ color: '#9aa5b3', metalness: 0.7, roughness: 0.35 }),
            stripes: std({ map: T.stripes, roughness: 0.6 }),
            post: std({ color: '#3a3f4b', metalness: 0.7, roughness: 0.4 }),
            sign: std({ map: T.sign, roughness: 0.5, emissive: '#2a2000', emissiveIntensity: 0.5 }),
            lampRed: curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.4, 0.3), toneMapped: false })),
            coin: std({ color: '#ffc531', metalness: 1, roughness: 0.22, emissive: '#ff9d00', emissiveIntensity: 0.55 })
        };
        this.shadows = shadows;
        const mk = (geo, mat, g, sx, sy, sz, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = cast && shadows; m.receiveShadow = true; g.add(m); return m; };
        // ---------------------------------------------------------------- pools
        this.carPool = new Pool(() => {
            const g = new THREE.Group(); g.visible = false; scene.add(g);
            const body = mk(G.box, M.roof, g, 2.36, TOP - 0.42, CAR, 0, 0.42 + (TOP - 0.42) / 2, -CAR / 2); g.userData.body = body;
            mk(G.box, M.under, g, 2.0, 0.44, CAR - 1.4, 0, 0.22, -CAR / 2, false);
            for (const z of [-1.6, -CAR + 1.6]) for (const s of [-1, 1]) mk(G.cyl, M.under, g, 0.5, 0.18, 0.5, s * 0.72, 0.3, z, false).rotation.z = Math.PI / 2;
            mk(G.box, M.roof, g, 1.3, 0.2, CAR * 0.55, 0, TOP + 0.05, -CAR / 2, false);
            const lights = new THREE.Group(); g.add(lights); g.userData.lights = lights;
            for (const s of [-1, 1]) mk(G.sphere, M.head, lights, 0.36, 0.36, 0.1, s * 0.74, 0.86, 0.02, false);
            mk(G.box, M.lampRed, lights, 1.2, 0.08, 0.06, 0, TOP - 0.2, 0.02, false);
            return g;
        });
        this.rampPool = new Pool(() => {
            const g = new THREE.Group(); g.visible = false; scene.add(g);
            const ang = Math.atan2(TOP, RAMP_L), hyp = Math.hypot(TOP, RAMP_L);
            const deck = mk(G.box, M.ramp, g, 2.25, 0.2, hyp, 0, TOP / 2 - 0.06, -RAMP_L / 2); deck.rotation.x = ang;
            for (const s of [-1, 1]) { const r = mk(G.box, M.stripes, g, 0.12, 0.5, hyp, s * 1.1, TOP / 2 + 0.1, -RAMP_L / 2, false); r.rotation.x = ang; }
            for (const z of [-RAMP_L * 0.5, -RAMP_L + 0.3]) mk(G.box, M.post, g, 1.9, (-z / RAMP_L) * TOP, 0.25, 0, (-z / RAMP_L) * TOP / 2, z);
            return g;
        });
        this.lowPool = new Pool(() => {
            const g = new THREE.Group(); g.visible = false; scene.add(g);
            for (const s of [-1, 1]) { mk(G.box, M.post, g, 0.14, 1.1, 0.14, s * 1.02, 0.55, 0); mk(G.sphere, M.lampRed, g, 0.16, 0.16, 0.16, s * 1.02, 1.16, 0, false); }
            mk(G.box, M.stripes, g, 2.3, 0.46, 0.14, 0, 0.84, 0); mk(G.box, M.stripes, g, 2.3, 0.22, 0.14, 0, 0.3, 0);
            return g;
        });
        this.highPool = new Pool(() => {
            const g = new THREE.Group(); g.visible = false; scene.add(g);
            for (const s of [-1, 1]) mk(G.box, M.post, g, 0.16, 2.9, 0.16, s * 1.1, 1.45, 0);
            mk(G.box, M.sign, g, 2.36, 1.05, 0.16, 0, 2.1, 0);
            mk(G.box, M.lampRed, g, 2.2, 0.06, 0.18, 0, 1.55, 0, false);
            return g;
        });
        // power-ups: billboard icon + glowing ring
        this.puPools = {};
        for (const k of POWER_KINDS) {
            const tex = new THREE.CanvasTexture(powerIcon(k)); tex.colorSpace = THREE.SRGBColorSpace;
            const iconMat = curved(new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, color: new THREE.Color(1.25, 1.25, 1.25) }));
            const c = POWER_COLORS[k], ringMat = curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0] * 3, c[1] * 3, c[2] * 3), toneMapped: false }));
            const plane = new THREE.PlaneGeometry(1.35, 1.35), ring = new THREE.TorusGeometry(0.85, 0.05, 8, 40);
            this.puPools[k] = new Pool(() => {
                const g = new THREE.Group(); g.visible = false; scene.add(g);
                const ic = new THREE.Mesh(plane, iconMat); g.add(ic); g.userData.icon = ic;
                const r = new THREE.Mesh(ring, ringMat); g.add(r); g.userData.ring = r;
                return g;
            });
        }
        // fixed light pools
        this.headLights = [0, 1, 2].map(() => { const l = new THREE.PointLight('#fff1c8', 0, 22, 1.6); scene.add(l); l.userData.busy = false; return l; });
        this.puLights = [0, 1].map(() => { const l = new THREE.PointLight('#ffffff', 0, 6, 2); scene.add(l); return l; });
        // instanced coins
        this.COIN_MAX = 700;
        const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.09, 26).rotateZ(Math.PI / 2);
        this.coinMesh = new THREE.InstancedMesh(coinGeo, M.coin, this.COIN_MAX);
        this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.coinMesh.frustumCulled = false; this.coinMesh.castShadow = false;
        scene.add(this.coinMesh);
        this.freeIdx = []; for (let i = this.COIN_MAX - 1; i >= 0; i--) this.freeIdx.push(i);
        this.ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
        for (let i = 0; i < this.COIN_MAX; i++) this.coinMesh.setMatrixAt(i, this.ZERO);
        this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
        this.genZ = -45; this.laneEnd = [0, 0, 0];
        this.onHorn = null;
    }

    // ---------------------------------------------------------------- spawning
    addCoin(x, y, z) { if (!this.freeIdx.length) return; this.coins.push({ i: this.freeIdx.pop(), x, y, z, fly: false }); }
    removeCoin(k) { const c = this.coins[k]; this.coinMesh.setMatrixAt(c.i, this.ZERO); this.freeIdx.push(c.i); this.coins[k] = this.coins[this.coins.length - 1]; this.coins.pop(); }
    coinLine(lane, a, b, y = 1.0) { for (let z = a; z > b; z -= 2.5) this.addCoin(LANES[lane], y, z); }
    /** Parabolic arc of coins that matches the jump trajectory over a low barrier. */
    coinArc(lane, zc, h = 2.0) { for (let i = -3; i <= 3; i++) this.addCoin(LANES[lane], 1 + h * (1 - (i / 3.6) ** 2), zc - i * 1.7); }

    addTrain(lane, z0, cars, moving) {
        const side = pick(this.M.sides), list = [];
        for (let i = 0; i < cars; i++) {
            const c = this.carPool.get(); c.userData.body.material = [side, side, this.M.roof, this.M.under, this.M.front, this.M.front];
            c.userData.lights.visible = i === 0 && moving; list.push(c);
        }
        const len = cars * (CAR + CAR_GAP) - CAR_GAP;
        const o = { kind: 'train', lane, x: LANES[lane], z0, z1: z0 - len, len, top: TOP, cars: list, vz: moving ? rnd(9, 12) : 0, horn: false, light: null };
        if (moving) { const l = this.headLights.find(h => !h.userData.busy); if (l) { l.userData.busy = true; l.intensity = 40; o.light = l; } }
        this.place(o); this.list.push(o); return o.z1;
    }
    addRamp(lane, z0) { const g = this.rampPool.get(); const o = { kind: 'ramp', lane, x: LANES[lane], z0, z1: z0 - RAMP_L, len: RAMP_L, top: TOP, g }; this.place(o); this.list.push(o); return o.z1; }
    addBarrier(lane, z0, high) {
        const g = (high ? this.highPool : this.lowPool).get();
        const o = { kind: high ? 'high' : 'low', lane, x: LANES[lane], z0: z0 + 0.12, z1: z0 - 0.12, len: 0.24, top: high ? 2.62 : 1.1, g };
        this.place(o); this.list.push(o); return o.z1;
    }
    addPickup(kind, lane, z) { const g = this.puPools[kind].get(); const o = { kind, x: LANES[lane], y: 1.35, z, g }; g.position.set(o.x, o.y, z); this.pickups.push(o); }
    place(o) {
        if (o.cars) o.cars.forEach((c, i) => { c.position.set(o.x, 0, o.z0 - i * (CAR + CAR_GAP)); c.updateMatrixWorld(true); });
        else { o.g.position.set(o.x, 0, o.z0 - (o.kind === 'ramp' ? 0 : 0.12)); if (o.kind !== 'ramp') o.g.position.z = (o.z0 + o.z1) / 2; o.g.updateMatrixWorld(true); }
        if (o.light) o.light.position.set(o.x, 1.4, o.z0 + 1.5);
    }
    release(o) {
        if (o.cars) { for (const c of o.cars) this.carPool.put(c); if (o.light) { o.light.intensity = 0; o.light.userData.busy = false; } }
        else ({ ramp: this.rampPool, low: this.lowPool, high: this.highPool })[o.kind].put(o.g);
    }

    /**
     * One "row" of the level. Rules that keep it fair:
     *  - at least one lane is never blocked by a train at the row start;
     *  - a moving train needs ~110 m of empty lane ahead of it (it drives into that space);
     *  - coins show the safe line: arcs over low barriers, low lines under high barriers, lines on roofs after ramps.
     */
    spawnRow(speed, distance) {
        const hard = clamp(distance / 4000, 0, 1);
        const gap = 14 + speed * 0.62 - hard * 3;
        const z0 = this.genZ - gap;
        const t = [null, null, null];
        const r = Math.random(), L = () => (Math.random() * 3) | 0;
        if (r < 0.12) { /* breather */ }
        else if (r < 0.34) { const l = L(); t[l] = 'train'; if (Math.random() < 0.45 + hard * 0.35) t[(l + 1 + (Math.random() * 2 | 0)) % 3] = pick(['low', 'high', 'train']); }
        else if (r < 0.54) { const free = L(); for (let l = 0; l < 3; l++) if (l !== free) t[l] = 'train'; if (Math.random() < 0.35 + hard * 0.3) t[free] = pick(['low', 'high']); }
        else if (r < 0.7) { const l = L(); t[l] = 'ramp'; for (let k = 0; k < 3; k++) if (k !== l) t[k] = Math.random() < 0.7 ? 'train' : pick(['low', 'high']); }
        else if (r < 0.86) { for (let l = 0; l < 3; l++) t[l] = pick(['low', 'high', 'low', null]); }
        else { const l = L(); t[l] = 'moving'; if (Math.random() < 0.6) t[(l + 1 + (Math.random() * 2 | 0)) % 3] = 'train'; }
        for (let l = 0; l < 3; l++) if (t[l] === 'moving' && this.laneEnd[l] - z0 < 110) t[l] = 'train';
        if (t.every(x => x === 'train' || x === 'moving')) t[L()] = null;
        let minZ = z0;
        for (let l = 0; l < 3; l++) {
            const k = t[l]; let end = z0;
            const cars = 2 + Math.floor(Math.random() * (2 + hard * 2));
            if (k === 'train') { end = this.addTrain(l, z0, cars, false); if (Math.random() < 0.35) this.coinLine(l, z0 - 2, end + 1, TOP + 1); }
            else if (k === 'moving') end = this.addTrain(l, z0, cars, true);
            else if (k === 'ramp') { const e = this.addRamp(l, z0); end = this.addTrain(l, e, cars + 1, false); for (let z = z0 - 0.6; z > e; z -= 1.7) this.addCoin(LANES[l], (z0 - z) / RAMP_L * TOP + 1, z); this.coinLine(l, e - 1, end + 2, TOP + 1); }
            else if (k === 'low') { end = this.addBarrier(l, z0, false); this.coinArc(l, z0); }
            else if (k === 'high') { end = this.addBarrier(l, z0, true); for (let i = -2; i <= 2; i++) this.addCoin(LANES[l], 0.55, z0 - i * 1.6); }
            else if (Math.random() < 0.65) this.coinLine(l, z0 + 4, z0 - 26);
            if (k) this.laneEnd[l] = end;
            minZ = Math.min(minZ, end);
        }
        if (Math.random() < 0.17) { const fl = t.findIndex(x => !x); if (fl >= 0) this.addPickup(pick(['magnet', 'magnet', 'jet', 'shoes', 'board']), fl, z0 - 14); }
        this.genZ = Math.min(minZ, z0 - 8);
    }

    reset() {
        for (const o of this.list) this.release(o); this.list.length = 0;
        for (const p of this.pickups) this.puPools[p.kind].put(p.g); this.pickups.length = 0;
        while (this.coins.length) this.removeCoin(this.coins.length - 1);
        this.genZ = -45; this.laneEnd = [0, 0, 0];
    }
    fill(playerZ, speed, distance) { while (this.genZ > playerZ - 230) this.spawnRow(speed, distance); }
    /** Revive: remove everything dangerous just ahead. */
    clearAhead(z, dist) {
        for (let k = this.list.length - 1; k >= 0; k--) { const o = this.list[k]; if (o.z1 < z + 4 && o.z0 > z - dist) { this.release(o); this.list.splice(k, 1); } }
    }
    /** Jetpack coin rain: a long weaving line high in the air. */
    skyCoins(z, n) { let lane = 1; for (let i = 0; i < n; i++) { if (i % 12 === 0) lane = (lane + (Math.random() < 0.5 ? 1 : 2)) % 3; this.addCoin(LANES[lane], 10.6, z - 14 - i * 2.4); } }

    // ---------------------------------------------------------------- per frame
    update(dt, P, t, camZ) {
        // moving trains drive towards the player; horn once when close in the same lane
        for (const o of this.list) if (o.vz) {
            o.z0 += o.vz * dt; o.z1 += o.vz * dt; this.place(o);
            if (!o.horn && o.z0 > P.z - 70 && Math.abs(o.x - P.x) < 3) { o.horn = true; this.onHorn?.(o); }
        }
        // recycle everything behind the camera
        for (let k = this.list.length - 1; k >= 0; k--) if (this.list[k].z1 > P.z + 14) { this.release(this.list[k]); this.list.splice(k, 1); }
        // pick-ups: bob, spin ring, face the camera; the two nearest get the point lights
        let li = 0;
        for (let k = this.pickups.length - 1; k >= 0; k--) {
            const p = this.pickups[k];
            if (p.z > P.z + 8) { this.puPools[p.kind].put(p.g); this.pickups.splice(k, 1); continue; }
            p.g.position.y = p.y + Math.sin(t * 3 + k) * 0.18;
            p.g.userData.ring.rotation.set(t * 2, t * 3, 0);
            p.g.rotation.y = 0;
        }
        const near = [...this.pickups].sort((a, b) => b.z - a.z).slice(0, 2);
        this.puLights.forEach((l, i) => { const p = near[i]; if (p && p.z < P.z + 5 && p.z > P.z - 60) { const c = POWER_COLORS[p.kind]; l.color.setRGB(c[0], c[1], c[2]); l.intensity = 12; l.position.set(p.x, p.g.position.y, p.z + 0.6); } else l.intensity = 0; });
        // coins: spin, recycle
        this._e.set(0, t * 3.2, 0); this._q.setFromEuler(this._e);
        for (let k = this.coins.length - 1; k >= 0; k--) {
            const c = this.coins[k];
            if (c.z > P.z + 6) { this.removeCoin(k); continue; }
            this._p.set(c.x, c.y, c.z); this._m.compose(this._p, this._q, this._s); this.coinMesh.setMatrixAt(c.i, this._m);
        }
        this.coinMesh.instanceMatrix.needsUpdate = true;
    }

    /** Highest surface under the player's feet (train roofs, ramp slope). Only counts if the player is above it. */
    surfaceAt(x, z, y) {
        let s = 0;
        for (const o of this.list) {
            if (Math.abs(x - o.x) > 1.15 || z > o.z0 + 0.3 || z < o.z1 - 0.3) continue;
            if (o.kind === 'train' && y >= o.top - 0.65) s = Math.max(s, o.top);
            else if (o.kind === 'ramp') { const ry = clamp((o.z0 - z) / o.len, 0, 1) * o.top; if (y >= ry - 0.75) s = Math.max(s, ry); }
        }
        return s;
    }

    /**
     * Hitbox test. Player box: half-width 0.42, half-depth 0.35, height h (0.85 when rolling).
     * Returns { type: 'front' | 'side', o } or null. 'side' means we slid into the flank of a train
     * while changing lanes: that is a stumble, not a crash.
     */
    collide(P, prevZ, h) {
        for (const o of this.list) {
            if (Math.abs(P.x - o.x) > 1.18 + 0.42 - 0.35) continue;
            if (P.z - 0.35 > o.z0 || P.z + 0.35 < o.z1) continue;
            let hit = false;
            if (o.kind === 'train') hit = P.y < o.top - 0.65;
            else if (o.kind === 'low') hit = P.y < o.top - 0.08;
            else if (o.kind === 'high') hit = P.y + h > 1.52 && P.y < 2.62;
            if (!hit) continue;
            const relPrev = prevZ - 0.35 - (o.vz ? o.vz * 0.05 : 0);
            const front = o.kind !== 'train' || relPrev > o.z0 - 0.25;
            return { type: front ? 'front' : 'side', o };
        }
        return null;
    }

    /** Coins in reach (magnet pulls them first). Calls onCoin(x,y,z) per coin. */
    collectCoins(P, magnet, dt, onCoin) {
        let n = 0; const f = 1 - Math.exp(-dt * 14);
        for (let k = this.coins.length - 1; k >= 0; k--) {
            const c = this.coins[k];
            const dz = c.z - P.z, dx = c.x - P.x, dy = c.y - (P.y + 1);
            if (magnet && dz < 16 && dz > -2 && !c.fly) c.fly = true;
            if (c.fly) { c.x -= dx * f; c.y -= dy * f; c.z -= dz * f; }
            if (Math.abs(dz) < 0.85 && Math.abs(dx) < 0.85 && Math.abs(dy) < 1.25) { onCoin(c.x, c.y, c.z); this.removeCoin(k); n++; }
        }
        return n;
    }
    collectPickup(P) {
        for (let k = this.pickups.length - 1; k >= 0; k--) {
            const p = this.pickups[k];
            if (Math.abs(p.z - P.z) < 1 && Math.abs(p.x - P.x) < 1 && Math.abs(p.g.position.y - (P.y + 1)) < 1.7) { this.puPools[p.kind].put(p.g); this.pickups.splice(k, 1); return p.kind; }
        }
        return null;
    }
    /** Billboards face the camera (called after the camera moved). */
    faceCamera(cam) { for (const p of this.pickups) p.g.userData.icon.quaternion.copy(cam.quaternion); }
}
