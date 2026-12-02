import * as THREE from 'three';
import type { Enemy, Corpse, EType } from '../sim/world';
import { ENEMY } from '../sim/world';

/**
 * Alien creatures: one procedural model per type with real anatomy (segmented abdomen, thorax,
 * head with mandibles, multi-jointed legs, carapace plates, spikes, glowing red eyes and vents).
 * Templates are built once and cloned (shared geometry/materials). The animator drives a gait
 * (alternating tripod for six legs), body bob and sway, head tracking, mandible bites and lunges
 * on attack, recoil and flash on hits, flapping wings, and a death fall with curling legs.
 */
const std = (c: string, rough = 0.38, metal = 0.25, e?: string, ei = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, emissive: e || '#000000', emissiveIntensity: ei });
let MAT: Record<string, THREE.MeshStandardMaterial> | null = null;
function mats() {
    if (MAT) return MAT;
    // carapace with a subtle procedural pattern (normal-ish bumps via a canvas roughness/colour map)
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) { const v = 90 + Math.random() * 120; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 7, 2 + Math.random() * 4, Math.random() * 3, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    const shell = (col: string, rough = 0.32) => { const m = std(col, rough, 0.35); m.map = t; return m; };
    MAT = {
        purple: shell('#5a2a52'), red: shell('#6a1e26'), green: shell('#2f5a28'), dark: shell('#2a1a2a', 0.25), bone: shell('#b8a48a', 0.5), blue: shell('#2a3a5a'), rust: shell('#6a3a22'), titan: shell('#3a3036', 0.3),
        flesh: std('#7a3a5a', 0.6, 0.05), membrane: new THREE.MeshStandardMaterial({ color: '#c06a8a', roughness: 0.5, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
        eye: std('#300', 0.2, 0, '#ff1a1a', 6), glowO: std('#300', 0.3, 0, '#ff6a1a', 4), glowG: std('#130', 0.3, 0, '#7aff2a', 2), glowP: std('#3a1030', 0.4, 0, '#ff3a8a', 0.8)
    };
    return MAT;
}
type P3 = [number, number, number];
function m(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: P3, s: P3 = [1, 1, 1], r: P3 = [0, 0, 0], name = '') {
    const o = new THREE.Mesh(geo, mat); o.position.set(...p); o.scale.set(...s); o.rotation.set(...r); o.castShadow = true; if (name) o.name = name; parent.add(o); return o;
}
const SPH = new THREE.SphereGeometry(1, 18, 12), CAP = new THREE.CapsuleGeometry(1, 1, 4, 10), CONE = new THREE.ConeGeometry(1, 1, 8), BOX = new THREE.BoxGeometry(1, 1, 1);

interface Spec { body: string; scale: number; legs: number; legLen: number; abdomen: number; spikes: number; plates: boolean; eyes: number; wings?: boolean; sac?: string; claws?: boolean; horn?: boolean; drill?: boolean }
const SPEC: Record<EType, Spec> = {
    scout: { body: 'bone', scale: 0.55, legs: 6, legLen: 1.25, abdomen: 0.8, spikes: 0, plates: false, eyes: 4 },
    crawler: { body: 'purple', scale: 0.75, legs: 6, legLen: 1.0, abdomen: 1.0, spikes: 3, plates: false, eyes: 2 },
    spitter: { body: 'green', scale: 0.8, legs: 6, legLen: 0.95, abdomen: 1.3, spikes: 0, plates: false, eyes: 2, sac: 'glowG' },
    flyer: { body: 'blue', scale: 0.7, legs: 4, legLen: 0.6, abdomen: 1.1, spikes: 0, plates: false, eyes: 2, wings: true },
    stalker: { body: 'dark', scale: 0.9, legs: 6, legLen: 1.5, abdomen: 0.9, spikes: 5, plates: false, eyes: 6, claws: true },
    brute: { body: 'red', scale: 1.4, legs: 6, legLen: 0.9, abdomen: 1.1, spikes: 6, plates: true, eyes: 2, horn: true },
    burrower: { body: 'rust', scale: 1.05, legs: 6, legLen: 0.8, abdomen: 1.2, spikes: 0, plates: true, eyes: 2, drill: true },
    queen: { body: 'purple', scale: 2.3, legs: 6, legLen: 1.1, abdomen: 2.2, spikes: 8, plates: true, eyes: 6, sac: 'glowP', claws: true },
    titan: { body: 'titan', scale: 3.2, legs: 6, legLen: 1.25, abdomen: 1.2, spikes: 12, plates: true, eyes: 4, horn: true, claws: true }
};

const templates = new Map<EType, THREE.Group>();
function build(type: EType): THREE.Group {
    const M = mats(), S = SPEC[type], body = M[S.body];
    const root = new THREE.Group(), rig = new THREE.Group(); rig.name = 'rig'; root.add(rig); rig.scale.setScalar(S.scale);
    const torso = new THREE.Group(); torso.name = 'torso'; torso.position.y = 0.55; rig.add(torso);
    // thorax + segmented abdomen (behind, -x)
    m(torso, SPH, body, [0, 0, 0], [0.42, 0.3, 0.34]);
    const abd = new THREE.Group(); abd.name = 'abd'; abd.position.set(-0.35, 0.05, 0); torso.add(abd);
    for (let i = 0; i < 4; i++) { const k = 1 - i * 0.16; m(abd, SPH, i % 2 ? M.dark : body, [-i * 0.22 * S.abdomen - 0.1, 0.04 * i, 0], [0.28 * k * S.abdomen, 0.24 * k * S.abdomen, 0.27 * k * S.abdomen]); }
    if (S.sac) { const sac = m(abd, SPH, M[S.sac], [-0.55 * S.abdomen, 0.2, 0], [0.3 * S.abdomen, 0.26 * S.abdomen, 0.28 * S.abdomen], [0, 0, 0], 'sac'); void sac; }
    // head with mandibles and glowing eyes
    const head = new THREE.Group(); head.name = 'head'; head.position.set(0.42, 0.05, 0); torso.add(head);
    m(head, SPH, body, [0.08, 0, 0], [0.22, 0.18, 0.2]);
    for (let i = 0; i < S.eyes; i++) { const row = Math.floor(i / 2), side = i % 2 ? 1 : -1; m(head, SPH, M.eye, [0.24 - row * 0.05, 0.08 + row * 0.04, side * (0.08 + row * 0.03)], [0.035, 0.035, 0.035]); }
    for (const side of [-1, 1]) { const mand = new THREE.Group(); mand.name = side < 0 ? 'mandL' : 'mandR'; mand.position.set(0.24, -0.06, side * 0.08); head.add(mand); m(mand, CONE, M.bone, [0.1, 0, 0], [0.04, 0.22, 0.04], [0, 0, -Math.PI / 2 + side * 0.2]); }
    if (S.horn) m(head, CONE, M.bone, [0.2, 0.18, 0], [0.07, 0.35, 0.07], [0, 0, -1.0]);
    if (S.drill) { const d = new THREE.Group(); d.name = 'drill'; d.position.set(0.32, 0, 0); head.add(d); m(d, CONE, M.bone, [0.15, 0, 0], [0.13, 0.45, 0.13], [0, 0, -Math.PI / 2]); }
    if (S.claws) for (const side of [-1, 1]) { const cl = new THREE.Group(); cl.name = side < 0 ? 'clawL' : 'clawR'; cl.position.set(0.3, 0, side * 0.25); torso.add(cl); m(cl, CAP, body, [0.15, 0, 0], [0.05, 0.15, 0.05], [0, 0, -1.2]); m(cl, CONE, M.bone, [0.38, -0.05, 0], [0.06, 0.3, 0.06], [0, 0, -2.0]); }
    // carapace plates and spikes along the back
    if (S.plates) for (let i = 0; i < 4; i++) m(torso, BOX, M.dark, [0.25 - i * 0.2, 0.26, 0], [0.18, 0.06, 0.4 - i * 0.04], [0, 0, 0.15]);
    for (let i = 0; i < S.spikes; i++) { const t = i / Math.max(1, S.spikes - 1); m(torso, CONE, M.bone, [0.25 - t * 0.9, 0.28 + Math.sin(t * 3) * 0.05, (i % 2 ? 1 : -1) * 0.08], [0.035, 0.22, 0.035], [(i % 2 ? 1 : -1) * 0.3, 0, 0.4]); }
    if (type === 'queen') { m(torso, SPH, M.glowP, [-0.9, 0.25, 0], [0.1, 0.1, 0.1]); m(torso, SPH, M.glowP, [-1.2, 0.3, 0.15], [0.08, 0.08, 0.08]); m(torso, SPH, M.glowP, [-1.1, 0.28, -0.18], [0.09, 0.09, 0.09]); }
    if (type === 'titan') for (const side of [-1, 1]) m(torso, SPH, M.glowO, [0.1, 0.1, side * 0.33], [0.06, 0.06, 0.06]);
    // wings
    if (S.wings) for (const side of [-1, 1]) { const w = new THREE.Group(); w.name = side < 0 ? 'wingL' : 'wingR'; w.position.set(0, 0.2, side * 0.15); torso.add(w); m(w, new THREE.PlaneGeometry(0.9, 0.35), M.membrane, [-0.1, 0, side * 0.45], [1, 1, 1], [Math.PI / 2, 0, 0]); }
    // legs: hip -> femur -> tibia, alternating tripod phases
    const n = S.legs;
    for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), x = 0.22 - row * (0.44 / Math.max(1, n / 2 - 1));
        const hip = new THREE.Group(); hip.name = 'leg'; hip.userData = { ph: (row % 2 ? 0.5 : 0) + (side > 0 ? 0.5 : 0), side }; hip.position.set(x, -0.02, side * 0.24); torso.add(hip);
        const L = 0.32 * S.legLen;
        const femur = new THREE.Group(); femur.name = 'femur'; femur.rotation.x = side * -0.9; hip.add(femur);
        m(femur, CAP, body, [0, 0, side * L / 2], [0.035, L / 2, 0.035], [Math.PI / 2, 0, 0]);
        const knee = new THREE.Group(); knee.name = 'tibia'; knee.position.z = side * L; knee.rotation.x = side * 1.9; femur.add(knee);
        m(knee, CAP, M.dark, [0, 0, side * L * 0.6], [0.028, L * 0.6, 0.028], [Math.PI / 2, 0, 0]);
        m(knee, CONE, M.bone, [0, 0, side * L * 1.25], [0.03, 0.12, 0.03], [side * Math.PI / 2, 0, 0]);
    }
    root.traverse(o => { o.castShadow = true; });
    return root;
}
export function creature(type: EType): THREE.Group {
    let t = templates.get(type); if (!t) { t = build(type); templates.set(type, t); }
    const c = t.clone(true); const parts: Record<string, THREE.Object3D[]> = {};
    c.traverse(o => { if (o.name) (parts[o.name] ||= []).push(o); });
    c.userData.parts = parts; return c;
}

/** Per-frame animation of a live creature. */
export function animate(g: THREE.Group, e: Enemy, t: number) {
    const P = g.userData.parts as Record<string, THREE.Object3D[]>, S = ENEMY[e.type];
    const rig = P.rig[0], torso = P.torso[0], head = P.head[0];
    const moving = e.state !== 'attack' && e.atkT <= 0, gait = e.anim * (e.type === 'titan' || e.type === 'queen' ? 0.6 : 1.4);
    // legs: tripod gait; lift + swing
    for (const leg of P.leg || []) {
        const ph = gait * Math.PI + leg.userData.ph * Math.PI * 2, side = leg.userData.side;
        leg.rotation.y = moving ? Math.sin(ph) * 0.45 : 0;
        const fem = leg.children[0]; fem.rotation.x = side * (-0.9 + (moving ? Math.max(0, Math.cos(ph)) * -0.45 : 0));
    }
    const bob = moving ? Math.abs(Math.sin(gait * Math.PI)) * 0.04 : 0;
    torso.position.y = 0.55 + bob + (e.type === 'flyer' ? Math.sin(t * 6 + e.id) * 0.05 : 0);
    torso.rotation.z = moving ? Math.sin(gait * Math.PI) * 0.04 : 0;
    // attack: lunge + bite; hit: recoil
    const atk = e.atkT > 0 ? Math.sin((0.45 - e.atkT) / 0.45 * Math.PI) : 0;
    torso.position.x = atk * 0.18 - e.hitT * 0.6;
    head.rotation.z = atk * -0.35 + Math.sin(t * 2 + e.id) * 0.05; head.rotation.y = Math.sin(t * 1.3 + e.id) * 0.15;
    for (const n of ['mandL', 'mandR']) for (const o of P[n] || []) o.rotation.y = (n === 'mandL' ? 1 : -1) * (0.2 + atk * 0.6 + Math.sin(t * 9 + e.id) * 0.05);
    for (const n of ['clawL', 'clawR']) for (const o of P[n] || []) o.rotation.z = atk * -0.9 + Math.sin(t * 2) * 0.1;
    for (const o of P.drill || []) o.rotation.x += 0.4;
    for (const n of ['wingL', 'wingR']) for (const o of P[n] || []) o.rotation.x = (n === 'wingL' ? -1 : 1) * Math.sin(t * 28 + e.id) * 0.7;
    for (const o of P.sac || []) o.scale.setScalar(0.14 * SPEC[e.type].abdomen * (1 + Math.sin(t * 4 + e.id) * 0.12));
    rig.scale.setScalar(SPEC[e.type].scale * (1 + e.hitT * 0.5));
    void S;
}
/** Death: topple onto the back, legs curl in, then sink into the ground. */
export function animateDeath(g: THREE.Group, c: Corpse) {
    const P = g.userData.parts as Record<string, THREE.Object3D[]>, k = Math.min(1, c.t / 0.6);
    const torso = P.torso[0]; torso.rotation.x = k * Math.PI * 0.95; torso.position.y = 0.55 - k * 0.2 - Math.max(0, c.t - 1.2) * 0.6;
    for (const leg of P.leg || []) { const fem = leg.children[0]; fem.rotation.x = leg.userData.side * (-0.9 - k * 0.9 + Math.sin(c.t * 25) * 0.3 * (1 - k)); }
}
