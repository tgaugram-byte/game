import * as THREE from 'three';

/**
 * Combat and industry effects, all pooled (no allocations during play):
 *  - sprite particles: smoke, fire, sparks, dirt, goo (additive or alpha);
 *  - debris: one InstancedMesh of rock/metal chunks with gravity, bounce and spin;
 *  - shockwave rings, ground decals (scorch, acid, cracks) that fade out;
 *  - energy beams (lasers) as glowing cylinders, projectiles drawn by the view.
 * Every effect is triggered by a real simulation event (World hooks.fx).
 */
type Kind = 'smoke' | 'fire' | 'spark' | 'dirt' | 'goo' | 'acid' | 'flame' | 'glow';
interface P { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; size: number; grow: number; kind: Kind; g: number }
function softTex(stops: [number, string][], size = 64) {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); for (const [o, col] of stops) gr.addColorStop(o, col);
    g.fillStyle = gr; g.fillRect(0, 0, size, size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function decalTex(kind: 'scorch' | 'acid' | 'oil' | 'crack') {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    const col = { scorch: '20,16,14', acid: '60,140,20', oil: '10,8,12', crack: '25,20,18' }[kind];
    if (kind === 'crack') { g.strokeStyle = `rgba(${col},.85)`; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(64, 64); let x = 64, y = 64, a = i * 0.7; for (let k = 0; k < 6; k++) { a += (Math.random() - 0.5) * 0.8; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); } }
    for (let i = 0; i < 26; i++) { const x = 64 + (Math.random() - 0.5) * 70, y = 64 + (Math.random() - 0.5) * 70, r = 8 + Math.random() * 26; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},${kind === 'crack' ? 0.15 : 0.55})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class VFX {
    private parts: P[] = []; private mats: Record<Kind, THREE.SpriteMaterial>;
    private debris: THREE.InstancedMesh; private deb: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; life: number; s: number }[] = []; private debI = 0;
    private rings: { m: THREE.Mesh; t: number; max: number; size: number }[] = [];
    private decals: { m: THREE.Mesh; t: number; max: number }[] = []; private decalMats: Record<string, THREE.MeshBasicMaterial> = {}; private decI = 0;
    private beams: { m: THREE.Mesh; t: number; max: number }[] = [];
    trauma = 0; flashes: { p: THREE.Vector3; t: number; c: THREE.Color; i: number }[] = [];
    private tmp = new THREE.Matrix4(); private q = new THREE.Quaternion();
    constructor(private scene: THREE.Scene) {
        const add = (map: THREE.Texture, color: THREE.Color | string, additive: boolean) => new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !additive });
        const smoke = softTex([[0, 'rgba(150,145,140,.7)'], [0.6, 'rgba(120,115,110,.35)'], [1, 'rgba(100,100,100,0)']]);
        const hot = softTex([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,220,150,.9)'], [1, 'rgba(255,90,20,0)']]);
        this.mats = {
            smoke: add(smoke, '#ffffff', false), dirt: add(smoke, '#7a6248', false), goo: add(hot, new THREE.Color(1.2, 0.3, 1.4), true),
            fire: add(hot, new THREE.Color(5, 2.2, 0.6), true), spark: add(hot, new THREE.Color(6, 3.5, 1.4), true), acid: add(hot, new THREE.Color(1.5, 5, 0.6), true),
            flame: add(hot, new THREE.Color(5, 1.8, 0.4), true), glow: add(hot, new THREE.Color(3, 3, 3), true)
        };
        const dg = new THREE.DodecahedronGeometry(0.09, 0);
        this.debris = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ color: '#4a4440', roughness: 0.7, metalness: 0.4 }), 400);
        this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.debris.count = 0; this.debris.castShadow = true; this.debris.frustumCulled = false; scene.add(this.debris);
        const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 1.2), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
        for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2), ringMat.clone()); m.visible = false; scene.add(m); this.rings.push({ m, t: 0, max: 1, size: 1 }); }
        for (const k of ['scorch', 'acid', 'oil', 'crack'] as const) this.decalMats[k] = new THREE.MeshBasicMaterial({ map: decalTex(k), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
        for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.decalMats.scorch); m.visible = false; m.renderOrder = 1; scene.add(m); this.decals.push({ m, t: 0, max: 1 }); }
        const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3.5, 7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        for (let i = 0; i < 30; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2), beamMat.clone()); m.visible = false; scene.add(m); this.beams.push({ m, t: 0, max: 1 }); }
    }
    emit(kind: Kind, x: number, y: number, z: number, n: number, spd = 1, size = 1) {
        for (let i = 0; i < n; i++) {
            let p = this.parts.find(q => q.life <= 0 && q.kind === kind);
            if (!p) { if (this.parts.length > 1400) return; const s = new THREE.Sprite(this.mats[kind]); s.renderOrder = 3; this.scene.add(s); p = { s, v: new THREE.Vector3(), life: 0, max: 1, size: 1, grow: 0, kind, g: 0 }; this.parts.push(p); }
            const a = Math.random() * 6.28, u = Math.random();
            p.s.visible = true; p.s.position.set(x + (Math.random() - 0.5) * 0.2 * size, y, z + (Math.random() - 0.5) * 0.2 * size);
            switch (kind) {
                case 'smoke': case 'dirt': p.v.set((Math.random() - 0.4) * 0.6 * spd, (0.6 + u * 0.8) * spd, (Math.random() - 0.5) * 0.6 * spd); p.max = 2.5 + u * 2; p.size = 0.5 * size; p.grow = 2.2 * size; p.g = -0.1; break;
                case 'fire': p.v.set(Math.cos(a) * 2 * spd * u, (1 + u * 2) * spd, Math.sin(a) * 2 * spd * u); p.max = 0.45 + u * 0.35; p.size = 0.9 * size; p.grow = 1.4 * size; p.g = -1; break;
                case 'spark': p.v.set(Math.cos(a) * (3 + u * 7) * spd, (2 + u * 6) * spd, Math.sin(a) * (3 + u * 7) * spd); p.max = 0.35 + u * 0.4; p.size = 0.12 * size; p.grow = -0.1; p.g = 16; break;
                case 'goo': case 'acid': p.v.set(Math.cos(a) * (1 + u * 3) * spd, (2 + u * 3) * spd, Math.sin(a) * (1 + u * 3) * spd); p.max = 0.5 + u * 0.4; p.size = 0.2 * size; p.grow = 0; p.g = 12; break;
                case 'flame': p.v.set(0, 0.3, 0); p.max = 0.45; p.size = 0.35; p.grow = 1.6; p.g = -1.5; break;
                case 'glow': p.v.set(0, 0, 0); p.max = 0.25; p.size = 0.5 * size; p.grow = 1.5 * size; p.g = 0; break;
            }
            p.life = p.max; p.s.scale.setScalar(p.size);
        }
    }
    /** Flame jet: particles travelling from a to b. */
    flame(a: THREE.Vector3, b: THREE.Vector3) { for (let i = 0; i < 3; i++) { this.emit('flame', a.x, a.y, a.z, 1); const p = this.parts[this.parts.length - 1]; const p2 = this.parts.find(q => q.kind === 'flame' && q.life === q.max) || p; p2.v.copy(b).sub(a).multiplyScalar((1 + Math.random() * 0.4) / 0.45).add(new THREE.Vector3((Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2)); } }
    debrisBurst(x: number, y: number, z: number, n: number, spd = 1) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * 6.28, u = Math.random(); const d = { p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(Math.cos(a) * (2 + u * 6) * spd, (3 + u * 6) * spd, Math.sin(a) * (2 + u * 6) * spd), r: new THREE.Euler(), w: new THREE.Vector3(u * 10, u * 8, u * 6), life: 3 + u * 2, s: 0.6 + u * 1.6 };
            if (this.deb.length < 400) this.deb.push(d); else { this.deb[this.debI] = d; this.debI = (this.debI + 1) % 400; }
        }
    }
    ring(x: number, z: number, size: number, max = 0.6, col?: THREE.Color) {
        const r = this.rings.find(q => q.t <= 0) || this.rings[0]; r.t = r.max = max; r.size = size; r.m.position.set(x, 0.12, z); r.m.visible = true;
        (r.m.material as THREE.MeshBasicMaterial).color.copy(col || new THREE.Color(3, 2, 1.2));
    }
    decal(kind: 'scorch' | 'acid' | 'oil' | 'crack', x: number, z: number, size: number, life = 40) {
        const d = this.decals[this.decI]; this.decI = (this.decI + 1) % this.decals.length;
        d.m.material = this.decalMats[kind]; d.m.position.set(x, 0.035 + Math.random() * 0.01, z); d.m.rotation.y = Math.random() * 6; d.m.scale.set(size, 1, size); d.m.visible = true; d.t = d.max = life;
    }
    beam(a: THREE.Vector3, b: THREE.Vector3, col: THREE.Color, life = 0.15, width = 0.06) {
        const B = this.beams.find(q => q.t <= 0) || this.beams[0];
        const len = a.distanceTo(b); B.m.position.copy(a).add(b).multiplyScalar(0.5); B.m.lookAt(b); B.m.scale.set(width, width, len);
        (B.m.material as THREE.MeshBasicMaterial).color.copy(col); B.t = B.max = life; B.m.visible = true;
    }
    explosion(x: number, z: number, size = 1) {
        this.emit('fire', x, 0.4, z, Math.round(10 * size), 1, size); this.emit('spark', x, 0.5, z, Math.round(24 * size), 1.2); this.emit('smoke', x, 0.6, z, Math.round(8 * size), 1.3, size);
        this.debrisBurst(x, 0.4, z, Math.round(10 * size), 1); this.ring(x, z, 3 * size, 0.55); this.decal('scorch', x, z, 2.4 * size);
        this.flashes.push({ p: new THREE.Vector3(x, 1.5, z), t: 0.4, c: new THREE.Color('#ffa050'), i: 60 * size });
    }
    update(dt: number, day: number) {
        for (const p of this.parts) {
            if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; }
            const k = p.life / p.max;
            p.v.y -= p.g * dt; p.s.position.addScaledVector(p.v, dt);
            if (p.s.position.y < 0.05) { p.s.position.y = 0.05; p.v.y *= -0.3; p.v.x *= 0.6; p.v.z *= 0.6; }
            if (p.kind === 'smoke' || p.kind === 'dirt') { p.v.multiplyScalar(1 - dt * 0.4); p.s.position.x += 0.25 * dt; }
            p.s.scale.setScalar(Math.max(0.01, p.size + (1 - k) * p.grow));
            p.s.material.opacity = 1; (p.s as any).__k = k;
        }
        // per-particle fade via scale for additive, colour via shared material for smoke (day/night tint)
        this.mats.smoke.color.setScalar(0.3 + 0.7 * day); this.mats.dirt.color.setRGB(0.48 * (0.4 + 0.6 * day), 0.38 * (0.4 + 0.6 * day), 0.28 * (0.4 + 0.6 * day));
        let n = 0;
        for (const d of this.deb) {
            if (d.life <= 0) continue; d.life -= dt;
            d.v.y -= 18 * dt; d.p.addScaledVector(d.v, dt); d.r.x += d.w.x * dt; d.r.y += d.w.y * dt;
            if (d.p.y < 0.05) { d.p.y = 0.05; d.v.y *= -0.35; d.v.x *= 0.55; d.v.z *= 0.55; d.w.multiplyScalar(0.6); }
            this.q.setFromEuler(d.r); this.tmp.compose(d.p, this.q, new THREE.Vector3(d.s, d.s, d.s).multiplyScalar(Math.min(1, d.life))); this.debris.setMatrixAt(n++, this.tmp);
        }
        this.debris.count = n; this.debris.instanceMatrix.needsUpdate = true;
        for (const r of this.rings) { if (r.t <= 0) continue; r.t -= dt; const k = 1 - r.t / r.max; r.m.scale.setScalar(0.3 + k * r.size); (r.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85; if (r.t <= 0) r.m.visible = false; }
        for (const d of this.decals) { if (d.t <= 0) continue; d.t -= dt; if (d.t <= 0) d.m.visible = false; }
        for (const b of this.beams) { if (b.t <= 0) continue; b.t -= dt; const k = b.t / b.max; (b.m.material as THREE.MeshBasicMaterial).opacity = k; if (b.t <= 0) b.m.visible = false; }
        this.flashes = this.flashes.filter(f => (f.t -= dt) > 0);
        this.trauma = Math.max(0, this.trauma - dt * 1.4);
    }
}
