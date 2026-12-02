import * as THREE from 'three';
import { curved, CURVE } from '../utils/Curve.js';

/**
 * Endless environment built from a fixed pool of 40 m chunks (object pooling: no geometry is
 * created after start). When a chunk falls behind the camera it is moved to the front and
 * re-dressed at random: city block (houses with arch windows, domes, minarets, awnings,
 * trees, street lamps, graffiti walls, bridges) or a tunnel with lit strips and stone portals.
 * Also owns the sky, distant skyline, sun disc, fog and the sun/hemisphere lights that follow the player.
 */
export const CHUNK = 40;
export const LANES = [-2.7, 0, 2.7];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

export class WorldGenerator {
    constructor(scene, T, { shadows = true, count = 8 } = {}) {
        this.scene = scene; this.T = T;
        // ---------------------------------------------------------------- materials (all bent by the curved-world patch)
        T.track.repeat.set(1, CHUNK / 3.2);
        const std = (o) => curved(new THREE.MeshStandardMaterial(o));
        const lam = (o) => curved(new THREE.MeshLambertMaterial(o));
        this.M = {
            gravel: lam({ map: T.gravel }),
            track: lam({ map: T.track }),
            rail: std({ color: '#d7dbe2', metalness: 0.9, roughness: 0.28 }),
            pole: std({ color: '#3d4250', metalness: 0.7, roughness: 0.45 }),
            wire: curved(new THREE.MeshBasicMaterial({ color: '#1d1626' })),
            stone: lam({ color: '#ead6b8' }),
            roof: lam({ color: '#a77d63' }),
            dome: std({ map: T.tiles, roughness: 0.3, metalness: 0.25 }),
            gold: std({ color: '#ffcb4d', roughness: 0.25, metalness: 0.9, emissive: '#5a3500', emissiveIntensity: 0.4 }),
            trunk: lam({ color: '#6b4a32' }),
            leaf: [lam({ color: '#3f8f47' }), lam({ color: '#2b7044' }), lam({ color: '#5aa04a' })],
            awning: [lam({ color: '#ff2e88' }), lam({ color: '#19c8d6' }), lam({ color: '#ffd23f' })],
            bulb: curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, 1.8), toneMapped: false })),   // >1 => bloom
            neon: ['#ff2e88', '#19f0e0', '#ffd23f', '#8b5cff'].map(c => curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3.2), toneMapped: false }))),
            tunnel: lam({ map: T.tunnel, side: THREE.DoubleSide }),
            strip: curved(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.6, 3.2), toneMapped: false }))
        };
        this.M.facades = T.facades.map(t => lam({ map: t }));
        this.M.graffiti = T.graffiti.map(t => lam({ map: t }));
        this.G = {
            box: new THREE.BoxGeometry(1, 1, 1), plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
            cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14), cone: new THREE.ConeGeometry(0.5, 1, 14),
            dome: new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), sphere: new THREE.SphereGeometry(0.5, 12, 8),
            // tunnel arch: half-cylinder lying along Z (see Chunk)
            arch: new THREE.CylinderGeometry(7.4, 7.4, CHUNK, 28, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
            portal: new THREE.RingGeometry(7.4, 9.6, 28, 1, 0, Math.PI)
        };
        this.shadows = shadows;
        this.sky(); this.lights();
        this.chunks = []; for (let i = 0; i < count; i++) this.chunks.push(new Chunk(this));
        this.front = 0; this.tunnelLeft = 0; this.sinceTunnel = 0;
    }

    sky() {
        const T = this.T;
        this.skyGroup = new THREE.Group(); this.scene.add(this.skyGroup);
        const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16), new THREE.MeshBasicMaterial({ map: T.sky, side: THREE.BackSide, fog: false, depthWrite: false }));
        sky.renderOrder = -2; this.skyGroup.add(sky);
        // sun disc brighter than 1.0 so the bloom pass makes it glow
        const sun = new THREE.Mesh(new THREE.CircleGeometry(26, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.4, 1.6), fog: false, toneMapped: false, depthWrite: false }));
        sun.position.set(-30, 16, -300); sun.lookAt(0, 0, 0); sun.renderOrder = -1; this.skyGroup.add(sun);
        T.skyline.repeat.set(3, 1);
        const sl = new THREE.Mesh(new THREE.CylinderGeometry(290, 290, 70, 48, 1, true), new THREE.MeshBasicMaterial({ map: T.skyline, side: THREE.BackSide, transparent: true, fog: false, depthWrite: false }));
        sl.position.y = 18; sl.renderOrder = -1; this.skyGroup.add(sl);
        this.scene.fog = new THREE.FogExp2('#d9837e', 0.0105);
        this.scene.background = new THREE.Color('#d9837e');
    }

    lights() {
        this.hemi = new THREE.HemisphereLight('#ffd9b8', '#4b2f5e', 1.15); this.scene.add(this.hemi);
        const s = this.sun = new THREE.DirectionalLight('#ffcf9e', 2.6);
        s.castShadow = this.shadows;
        s.shadow.mapSize.set(2048, 2048);
        Object.assign(s.shadow.camera, { left: -14, right: 14, top: 26, bottom: -26, near: 1, far: 80 });
        s.shadow.bias = -0.0006; s.shadow.normalBias = 0.02; s.shadow.radius = 3;   // soft PCF edges
        this.scene.add(s); this.scene.add(s.target);
    }

    setShadows(on) { this.shadows = on; this.sun.castShadow = on; }

    /** Place all chunks from z=+CHUNK forward. */
    reset() {
        this.tunnelLeft = 0; this.sinceTunnel = 0;
        let z = CHUNK;
        for (const c of this.chunks) { c.dress(z, this.nextKind(true)); z -= CHUNK; }
        this.front = z;
    }
    nextKind(start) {
        if (start) return 'city';
        if (this.tunnelLeft > 0) { this.tunnelLeft--; return this.tunnelLeft === 0 ? 'tunnelEnd' : 'tunnel'; }
        this.sinceTunnel++;
        if (this.sinceTunnel > 6 && Math.random() < 0.18) { this.sinceTunnel = 0; this.tunnelLeft = 1 + (Math.random() * 2 | 0); return 'tunnelStart'; }
        return 'city';
    }

    /** Recycle chunks that are behind the camera; keep lights and sky with the player. */
    update(playerZ, camera, t) {
        for (const c of this.chunks) {
            if (c.z - CHUNK > playerZ + 25) { c.dress(this.front, this.nextKind(false)); this.front -= CHUNK; }
        }
        this.skyGroup.position.set(camera.position.x, 0, camera.position.z);
        this.sun.position.set(camera.position.x - 16, 26, playerZ + 12); this.sun.target.position.set(camera.position.x, 0, playerZ - 10);
        // gentle S-bend of the whole world: the track seems to swing left and right ahead of you
        CURVE.value.x = Math.sin(t * 0.07) * 0.0005;
        // inside a tunnel: darker, cooler ambient
        const inT = this.chunks.some(c => c.isTunnel && playerZ < c.z + 2 && playerZ > c.z - CHUNK - 2);
        const k = inT ? 0.35 : 1;
        this.hemi.intensity += (1.15 * k - this.hemi.intensity) * 0.08;
        this.sun.intensity += (2.6 * k - this.sun.intensity) * 0.08;
    }
}

/** One recyclable 40 m slice of world. All meshes are created once and re-used. */
class Chunk {
    constructor(w) {
        this.w = w; const M = w.M, G = w.G;
        this.g = new THREE.Group(); w.scene.add(this.g);
        const add = (geo, mat, parent = this.g, cast = false, recv = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast && w.shadows; m.receiveShadow = recv; parent.add(m); return m; };
        // ground, 3 tracks, 6 rails
        const gr = add(G.plane, M.gravel); gr.scale.set(44, 1, CHUNK); gr.position.set(0, 0, -CHUNK / 2);
        for (const x of LANES) {
            const t = add(G.plane, M.track); t.scale.set(2.4, 1, CHUNK); t.position.set(x, 0.012, -CHUNK / 2);
            for (const s of [-1, 1]) { const r = add(G.box, M.rail); r.scale.set(0.1, 0.15, CHUNK); r.position.set(x + s * 0.72, 0.075, -CHUNK / 2); }
        }
        // overhead line gantries and wires
        this.city = new THREE.Group(); this.g.add(this.city);
        for (const pz of [-6, -26]) {
            for (const s of [-1, 1]) { const p = add(G.box, M.pole, this.city, true); p.scale.set(0.3, 6.6, 0.3); p.position.set(s * 5.4, 3.3, pz); }
            const b = add(G.box, M.pole, this.city); b.scale.set(11.2, 0.26, 0.26); b.position.set(0, 6.4, pz);
        }
        for (const x of LANES) { const wr = add(G.box, M.wire, this.city, false, false); wr.scale.set(0.035, 0.035, CHUNK); wr.position.set(x, 6.0, -CHUNK / 2); }
        // graffiti walls along the track
        this.walls = [-1, 1].map(s => { const m = add(G.box, M.stone, this.city, true); m.userData.s = s; return m; });
        // street lamps (emissive bulbs feed the bloom)
        this.lamps = [0, 1].map(i => {
            const lg = new THREE.Group(); this.city.add(lg);
            const p = add(G.cyl, M.pole, lg); p.scale.set(0.16, 5.2, 0.16); p.position.y = 2.6;
            const a = add(G.box, M.pole, lg); a.scale.set(1.2, 0.1, 0.1); a.position.set(0.55, 5.15, 0);
            const b = add(G.sphere, M.bulb, lg, false, false); b.scale.set(0.42, 0.26, 0.42); b.position.set(1.1, 5.0, 0);
            return lg;
        });
        // building slots: 4 per side
        this.slots = [];
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
            const sl = { s, g: new THREE.Group() }; this.city.add(sl.g);
            sl.body = add(G.box, M.facades[0], sl.g); sl.cornice = add(G.box, M.stone, sl.g);
            sl.drum = add(G.cyl, M.stone, sl.g); sl.dome = add(G.dome, M.dome, sl.g); sl.spike = add(G.cone, M.gold, sl.g);
            sl.mina = add(G.cyl, M.stone, sl.g); sl.minaB = add(G.cyl, M.dome, sl.g); sl.minaC = add(G.cone, M.dome, sl.g);
            sl.awn = add(G.box, M.awning[0], sl.g); sl.neon = add(G.box, M.neon[0], sl.g, false, false);
            sl.trunk = add(G.cyl, M.trunk, sl.g); sl.crown = add(G.cone, M.leaf[0], sl.g, true);
            this.slots.push(sl);
        }
        // arch bridge over the tracks
        this.bridge = new THREE.Group(); this.city.add(this.bridge);
        { const d = add(G.box, M.stone, this.bridge, true); d.scale.set(16, 1.3, 4.6); d.position.y = 7.8;
          const t = add(G.box, M.dome, this.bridge); t.scale.set(16.2, 0.4, 4.8); t.position.y = 8.65;
          for (const s of [-1, 1]) { const p = add(G.box, M.stone, this.bridge, true); p.scale.set(1.5, 7.8, 4); p.position.set(s * 6.2, 3.9, 0); }
          const n = add(G.box, M.neon[1], this.bridge, false, false); n.scale.set(14, 0.12, 0.1); n.position.set(0, 7.1, 2.32); }
        // tunnel
        this.tunnel = new THREE.Group(); this.g.add(this.tunnel);
        const sh = add(G.arch, M.tunnel, this.tunnel, true); sh.position.set(0, 0, -CHUNK / 2);
        for (const s of [-1, 1]) for (const y of [4.2, 6.4]) { const st = add(G.box, M.strip, this.tunnel, false, false); st.scale.set(0.12, 0.12, CHUNK); st.position.set(s * Math.sqrt(7.3 * 7.3 - y * y) * 0.995, y, -CHUNK / 2); }
        this.portals = [0, -CHUNK].map(pz => {
            const pg = new THREE.Group(); pg.position.z = pz; this.tunnel.add(pg);
            add(G.portal, M.stone, pg, true).material = M.stone;
            for (const s of [-1, 1]) { const b = add(G.box, M.stone, pg, true); b.scale.set(5, 9.6, 1.2); b.position.set(s * 9.9, 4.8, 0); }
            const top = add(G.box, M.stone, pg, true); top.scale.set(24.8, 1.6, 1.4); top.position.y = 10.3;
            const nn = add(G.box, M.neon[2], pg, false, false); nn.scale.set(12, 0.16, 0.16); nn.position.set(0, 9.8, 0.75);
            return pg;
        });
        M.stone.side = THREE.DoubleSide;
    }

    dress(z, kind) {
        const M = this.w.M; this.z = z; this.g.position.z = z;
        this.isTunnel = kind.startsWith('tunnel');
        this.city.visible = !this.isTunnel; this.tunnel.visible = this.isTunnel;
        if (this.isTunnel) {
            this.portals[0].visible = kind === 'tunnelStart'; this.portals[1].visible = kind === 'tunnelEnd';
            this.g.updateMatrixWorld(true); return;
        }
        // walls
        for (const wl of this.walls) {
            wl.visible = Math.random() < 0.85;
            const len = rnd(14, 30), gm = pick(M.graffiti);
            wl.material = [gm, gm, M.stone, M.stone, M.stone, M.stone];
            wl.scale.set(0.5, rnd(2.2, 3.2), len); wl.position.set(wl.userData.s * 6.1, wl.scale.y / 2, -rnd(len / 2, CHUNK - len / 2));
            wl.rotation.y = wl.userData.s > 0 ? Math.PI : 0;
        }
        this.lamps.forEach((lg, i) => { const s = i ? 1 : -1; lg.position.set(s * 5.0, 0, -10 - i * 20); lg.rotation.y = s > 0 ? Math.PI : 0; });
        // buildings
        const zs = { '-1': -1, '1': -1 };
        for (const sl of this.slots) {
            const s = sl.s, zz = zs[s];
            const wz = rnd(7, 10.5), h = rnd(7, 17), d = rnd(6, 10), x = s * (9.6 + d / 2 + rnd(0, 2.5));
            const cz = zz - wz / 2; zs[s] = zz - wz - rnd(0.4, 2);
            const fm = pick(M.facades); sl.body.material = [fm, fm, M.roof, M.roof, fm, fm];
            sl.body.scale.set(d, h, wz); sl.body.position.set(x, h / 2, cz);
            sl.cornice.scale.set(d + 0.5, 0.45, wz + 0.5); sl.cornice.position.set(x, h + 0.22, cz);
            const r = Math.random();
            const dome = r < 0.32, mina = r >= 0.32 && r < 0.46;
            for (const m of [sl.drum, sl.dome, sl.spike]) m.visible = dome;
            for (const m of [sl.mina, sl.minaB, sl.minaC]) m.visible = mina;
            if (dome) { const R = Math.min(d, wz) * 0.36; sl.drum.scale.set(R * 2, 1.4, R * 2); sl.drum.position.set(x, h + 1.15, cz); sl.dome.scale.set(R, R * 1.35, R); sl.dome.position.set(x, h + 1.85, cz); sl.spike.scale.set(0.28, 1.4, 0.28); sl.spike.position.set(x, h + 1.85 + R * 1.35 + 0.6, cz); }
            if (mina) { const mx = x + s * (d / 2 - 1), mh = h + rnd(8, 13); sl.mina.scale.set(1.3, mh, 1.3); sl.mina.position.set(mx, mh / 2, cz + wz / 2 - 1.2); sl.minaB.scale.set(2, 0.6, 2); sl.minaB.position.set(mx, mh - 1.6, cz + wz / 2 - 1.2); sl.minaC.scale.set(1.5, 2.6, 1.5); sl.minaC.position.set(mx, mh + 1.3, cz + wz / 2 - 1.2); }
            sl.awn.visible = Math.random() < 0.45; if (sl.awn.visible) { sl.awn.material = pick(M.awning); sl.awn.scale.set(2.4, 0.14, wz * 0.75); sl.awn.position.set(x - s * (d / 2 + 1.1), 3.3, cz); sl.awn.rotation.z = s * 0.28; }
            sl.neon.visible = Math.random() < 0.35; if (sl.neon.visible) { sl.neon.material = pick(M.neon); sl.neon.scale.set(0.12, rnd(2, 5), 0.12); sl.neon.position.set(x - s * (d / 2 + 0.08), rnd(4, h - 2), cz + rnd(-wz / 3, wz / 3)); }
            const tree = Math.random() < 0.55; sl.trunk.visible = sl.crown.visible = tree;
            if (tree) { const tx = s * rnd(6.9, 8.6), tz = cz + rnd(-wz / 2, wz / 2), th = rnd(4, 6.5); sl.trunk.scale.set(0.26, 2.2, 0.26); sl.trunk.position.set(tx, 1.1, tz); sl.crown.material = pick(M.leaf); sl.crown.scale.set(1.5, th, 1.5); sl.crown.position.set(tx, 2 + th / 2, tz); }
        }
        this.bridge.visible = Math.random() < 0.2; this.bridge.position.z = -rnd(10, 30);
        this.g.updateMatrixWorld(true);
    }
}
