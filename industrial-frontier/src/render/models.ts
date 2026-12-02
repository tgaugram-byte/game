import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDING } from '../data/defs';

/**
 * Physically based materials (photo-scanned CC0 textures from ambientCG for metal and concrete)
 * and procedural 3D models. Every static part of a model is merged into one mesh per material,
 * so a building costs only a few draw calls; moving parts stay separate named objects
 * (spin, arm, beam, head, dish, rotor, fly, glow) that the view animates.
 */
const loader = new THREE.TextureLoader();
const BASE = import.meta.env.BASE_URL + 'tex/';
export function tex(name: string, srgb = true, rep = 1) {
    const t = loader.load(BASE + name + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}

type Std = THREE.MeshStandardMaterial;
export const M = {} as Record<string, Std>;
export let beltTex: THREE.Texture;
export function initMaterials() {
    const metalC = tex('metal_color', true, 1), metalN = tex('metal_normal', false, 1), metalR = tex('metal_roughness', false, 1);
    const concC = tex('concrete_color', true, 1), concN = tex('concrete_normal', false, 1), concR = tex('concrete_roughness', false, 1);
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
    M.steel = std({ color: '#5a6170', map: metalC, normalMap: metalN, roughnessMap: metalR, metalness: 0.85, roughness: 0.75 });
    M.steelDark = std({ color: '#2b3038', map: metalC, normalMap: metalN, roughnessMap: metalR, metalness: 0.8, roughness: 0.8 });
    M.chrome = std({ color: '#b8c0ca', metalness: 1, roughness: 0.25 });
    M.yellow = std({ color: '#e0a21a', map: metalC, normalMap: metalN, metalness: 0.35, roughness: 0.5 });
    M.orange = std({ color: '#d2601c', metalness: 0.3, roughness: 0.5 });
    M.concrete = std({ color: '#b9b4ab', map: concC, normalMap: concN, roughnessMap: concR, roughness: 1 });
    M.brick = std({ color: '#9a5a44', map: concC, normalMap: concN, roughnessMap: concR, roughness: 1 });
    M.stone = std({ color: '#8c8478', map: concC, normalMap: concN, roughness: 0.95 });
    M.copper = std({ color: '#c8743a', metalness: 1, roughness: 0.32 });
    M.rubber = std({ color: '#18191c', roughness: 0.9 });
    M.wood = std({ color: '#6b4a2c', roughness: 0.85 });
    M.white = std({ color: '#dfe3e8', metalness: 0.2, roughness: 0.4 });
    M.glass = std({ color: '#0e141c', metalness: 0.6, roughness: 0.08 });
    const em = (c: string, i: number) => std({ color: '#111', emissive: c, emissiveIntensity: i, roughness: 0.4 });
    M.eCyan = em('#4ad8ff', 4); M.eOrange = em('#ff7a1a', 5); M.eGreen = em('#5aff6a', 4); M.eRed = em('#ff2a2a', 5); M.eWarm = em('#ffcf7a', 6); M.ePurple = em('#ff7a3a', 4);
    M.hazard = std({ map: canvasTex(64, 64, g => { g.fillStyle = '#e0a21a'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#16161a'; for (let i = -64; i < 64; i += 16) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 8, 64); g.lineTo(i + 72, 0); g.lineTo(i + 64, 0); g.fill(); } }), roughness: 0.55, metalness: 0.3 });
    M.solar = std({ map: canvasTex(256, 256, g => { const gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#2a4c9a'); gr.addColorStop(1, '#101e44'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(200,220,255,.35)'; g.lineWidth = 2; for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } }), metalness: 0.7, roughness: 0.12 });
    beltTex = canvasTex(128, 64, g => { g.fillStyle = '#1c1d21'; g.fillRect(0, 0, 128, 64); for (let x = 0; x < 128; x += 16) { g.fillStyle = '#2c2e34'; g.fillRect(x, 0, 8, 64); g.fillStyle = '#121316'; g.fillRect(x + 8, 0, 2, 64); } });
    M.belt = std({ map: beltTex, roughness: 0.85, metalness: 0.2 });
    M.chitin = std({ color: '#4a2240', roughness: 0.35, metalness: 0.15 }); M.chitinG = std({ color: '#2f5a24', roughness: 0.35, metalness: 0.1 }); M.chitinR = std({ color: '#5a1e22', roughness: 0.4, metalness: 0.2 });
    M.flesh = std({ color: '#5a2a4a', roughness: 0.55 });
    M.suit = std({ color: '#e07a1a', roughness: 0.6 }); M.helmet = std({ color: '#f0c03a', roughness: 0.3, metalness: 0.2 }); M.pants = std({ color: '#2a3442', roughness: 0.8 });
    M.ghostOk = std({ color: '#5aff8a', transparent: true, opacity: 0.4, emissive: '#2a8a4a', emissiveIntensity: 0.6, depthWrite: false });
    M.ghostBad = std({ color: '#ff5a5a', transparent: true, opacity: 0.4, emissive: '#8a2a2a', emissiveIntensity: 0.6, depthWrite: false });
    return M;
}

// ------------------------------------------------------------------ model builder
type V3 = [number, number, number];
class MB {
    parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
    dyn = new THREE.Group();
    add(geo: THREE.BufferGeometry, mat: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        let l = this.parts.get(mat); if (!l) { l = []; this.parts.set(mat, l); } l.push(g); return this;
    }
    box(w: number, h: number, d: number, mat: THREE.Material, p: V3, r: V3 = [0, 0, 0], round = 0.04) { return this.add(round > 0 && Math.min(w, h, d) > round * 2.5 ? new RoundedBoxGeometry(w, h, d, 2, round) : new THREE.BoxGeometry(w, h, d), mat, p, r); }
    cyl(rt: number, rb: number, h: number, mat: THREE.Material, p: V3, r: V3 = [0, 0, 0], seg = 16) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, p, r); }
    sph(rad: number, mat: THREE.Material, p: V3, s: V3 = [1, 1, 1], half = false) { return this.add(new THREE.SphereGeometry(rad, 20, 12, 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI), mat, p, [0, 0, 0], s); }
    mesh(name: string, parent: THREE.Object3D = this.dyn) { const g = new THREE.Group(); g.name = name; parent.add(g); return g; }
    build(): THREE.Group {
        const root = new THREE.Group();
        for (const [mat, list] of this.parts) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = true; m.receiveShadow = true; root.add(m); }
        root.add(this.dyn); return root;
    }
}
/** Quick mesh for dynamic parts. */
function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], name = '') { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r); m.castShadow = true; m.receiveShadow = true; if (name) m.name = name; parent.add(m); return m; }
const slab = (b: MB, w: number, d: number, mat = M.concrete) => b.box(w - 0.06, 0.12, d - 0.06, mat, [0, 0.06, 0], [0, 0, 0], 0.03);
const hazard = (b: MB, w: number, y: number, z: number) => b.box(w, 0.12, 0.04, M.hazard, [0, y, z], [0, 0, 0], 0);
function pipe(b: MB, from: V3, to: V3, r = 0.07, mat: THREE.Material = M.copper) {
    const a = new THREE.Vector3(...from), c = new THREE.Vector3(...to), len = a.distanceTo(c), mid = a.clone().add(c).multiplyScalar(0.5);
    const g = new THREE.CylinderGeometry(r, r, len, 10); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize())); g.translate(mid.x, mid.y, mid.z);
    b.add(g, mat);
}

/** Model per building id, built facing EAST (+x). Footprint w (x) × h (z) tiles centred on the origin. */
const BUILDERS: Record<string, (b: MB, w: number, d: number) => void> = {
    belt: b => {
        b.box(1, 0.05, 0.76, M.belt, [0, 0.22, 0], [0, 0, 0], 0);
        for (const z of [-0.43, 0.43]) { b.box(1, 0.2, 0.1, M.steelDark, [0, 0.17, z], [0, 0, 0], 0.02); b.box(1, 0.03, 0.1, M.yellow, [0, 0.28, z], [0, 0, 0], 0); }
        for (const x of [-0.35, 0.35]) b.box(0.08, 0.12, 0.9, M.steel, [x, 0.06, 0], [0, 0, 0], 0);
    },
    underground_in: b => { BUILDERS.belt(b, 1, 1); b.box(0.5, 0.55, 0.96, M.yellow, [0.24, 0.32, 0], [0, 0, 0], 0.05); b.box(0.06, 0.32, 0.6, M.rubber, [-0.02, 0.32, 0]); hazard(b, 0.5, 0.62, 0.49); },
    underground_out: b => { BUILDERS.belt(b, 1, 1); b.box(0.5, 0.55, 0.96, M.yellow, [-0.24, 0.32, 0], [0, 0, 0], 0.05); b.box(0.06, 0.32, 0.6, M.rubber, [0.02, 0.32, 0]); hazard(b, 0.5, 0.62, 0.49); },
    splitter: b => {
        for (const z of [-0.5, 0.5]) { b.box(1, 0.05, 0.76, M.belt, [0, 0.22, z], [0, 0, 0], 0); for (const zz of [-0.43, 0.43]) b.box(1, 0.2, 0.08, M.steelDark, [0, 0.17, z + zz], [0, 0, 0], 0.02); }
        b.box(0.42, 0.62, 1.96, M.yellow, [0, 0.36, 0], [0, 0, 0], 0.06); b.box(0.44, 0.08, 1.2, M.steelDark, [0, 0.7, 0]); b.box(0.1, 0.1, 0.1, M.eGreen, [0.22, 0.6, 0], [0, 0, 0], 0);
    },
    inserter: b => {
        b.cyl(0.26, 0.32, 0.14, M.steelDark, [0, 0.07, 0]); b.cyl(0.16, 0.2, 0.14, M.yellow, [0, 0.2, 0]);
        const arm = b.mesh('arm'); arm.position.y = 0.3;
        part(arm, new THREE.CylinderGeometry(0.07, 0.07, 0.16, 12), M.steel);
        part(arm, new THREE.BoxGeometry(0.62, 0.07, 0.08), M.yellow, [0.31, 0.12, 0], [0, 0, 0.35]);
        part(arm, new THREE.BoxGeometry(0.12, 0.12, 0.14), M.steelDark, [0.6, 0.28, 0]);
        const hand = new THREE.Group(); hand.name = 'hand'; hand.position.set(0.62, 0.14, 0); arm.add(hand);
    },
    pole: b => {
        b.box(0.34, 0.1, 0.34, M.concrete, [0, 0.05, 0], [0, 0, 0], 0.02);
        b.add(new THREE.CylinderGeometry(0.05, 0.16, 3.0, 4, 1), M.steel, [0, 1.6, 0], [0, Math.PI / 4, 0]);
        for (let y = 0.6; y < 2.9; y += 0.55) b.box(0.3 - y * 0.06, 0.03, 0.03, M.steel, [0, y, 0], [0, 0, 0.6], 0);
        b.box(1.2, 0.07, 0.07, M.steel, [0, 3.0, 0], [0, 0, 0], 0);
        for (const x of [-0.55, 0.55]) b.cyl(0.035, 0.035, 0.14, M.white, [x, 2.95, 0], [0, 0, 0], 8);
    },
    chest: b => { b.box(0.78, 0.6, 0.78, M.wood, [0, 0.32, 0], [0, 0, 0], 0.04); for (const z of [-0.2, 0.2]) b.box(0.8, 0.62, 0.06, M.steelDark, [0, 0.32, z], [0, 0, 0], 0.01); b.box(0.12, 0.12, 0.04, M.yellow, [0.4, 0.42, 0], [0, Math.PI / 2, 0], 0); },
    tank: b => { slab(b, 3, 3); b.cyl(1.25, 1.25, 1.6, M.steel, [0, 0.95, 0], [0, 0, 0], 28); b.sph(1.25, M.steel, [0, 1.75, 0], [1, 0.35, 1], true); for (const y of [0.4, 1.0, 1.6]) b.add(new THREE.TorusGeometry(1.27, 0.035, 6, 32), M.steelDark, [0, y, 0], [Math.PI / 2, 0, 0]); b.box(0.1, 1.9, 0.3, M.yellow, [1.27, 1.0, 0], [0, 0, 0], 0.02); pipe(b, [1.2, 0.3, 0.8], [1.45, 0.3, 1.2]); },
    'burner-miner': b => {
        slab(b, 2, 2, M.steelDark); b.box(1.6, 0.5, 1.6, M.steelDark, [0, 0.35, 0], [0, 0, 0], 0.06); b.box(1.0, 0.7, 1.1, M.yellow, [-0.15, 0.95, 0], [0, 0, 0], 0.08);
        b.cyl(0.12, 0.15, 0.9, M.steelDark, [-0.5, 1.6, -0.35]); b.box(0.3, 0.2, 0.05, M.eOrange, [0.36, 0.8, 0], [0, Math.PI / 2, 0], 0); hazard(b, 1.6, 0.62, 0.81);
        const spin = b.mesh('spin'); spin.position.set(0.55, 0.62, 0); part(spin, new THREE.ConeGeometry(0.28, 0.5, 6), M.chrome, [0, -0.15, 0], [Math.PI, 0, 0]); part(spin, new THREE.CylinderGeometry(0.1, 0.1, 0.4, 8), M.steel, [0, 0.2, 0]);
        b.mesh('smoke').position.set(-0.5, 2.1, -0.35);
    },
    miner: b => {
        slab(b, 2, 2, M.steelDark); b.box(1.7, 0.45, 1.7, M.steel, [0, 0.33, 0], [0, 0, 0], 0.06); hazard(b, 1.7, 0.58, 0.86);
        for (const [x, z] of [[-0.55, -0.55], [-0.55, 0.55]]) b.box(0.14, 1.7, 0.14, M.yellow, [x, 1.3, z], [0, 0, 0], 0.03);
        b.box(0.18, 0.14, 1.3, M.yellow, [-0.55, 2.1, 0], [0, 0, 0], 0.03); b.box(0.75, 0.75, 0.9, M.yellow, [0.25, 0.95, 0], [0, 0, 0], 0.08);
        b.box(0.05, 0.25, 0.5, M.glass, [0.63, 1.05, 0], [0, 0, 0], 0); b.box(0.08, 0.08, 0.08, M.eCyan, [0.4, 1.35, 0.4], [0, 0, 0], 0);
        const spin = b.mesh('spin'); spin.position.set(-0.55, 0.9, 0); part(spin, new THREE.CylinderGeometry(0.2, 0.2, 0.9, 10), M.chrome); for (let i = 0; i < 3; i++) part(spin, new THREE.BoxGeometry(0.5, 0.06, 0.1), M.steelDark, [0, -0.2 + i * 0.25, 0], [0, i, 0.3]);
    },
    furnace: b => {
        slab(b, 2, 2, M.stone); b.box(1.7, 1.1, 1.7, M.stone, [0, 0.62, 0], [0, 0, 0], 0.18); b.box(1.5, 0.12, 1.5, M.brick, [0, 1.2, 0], [0, 0, 0], 0.05);
        b.box(0.5, 0.35, 0.08, M.rubber, [0.86, 0.45, 0], [0, Math.PI / 2, 0], 0); b.cyl(0.2, 0.26, 1.1, M.brick, [-0.45, 1.7, -0.45]);
        const glow = b.mesh('glow'); part(glow, new THREE.BoxGeometry(0.06, 0.28, 0.42), M.eOrange, [0.88, 0.45, 0]); b.mesh('smoke').position.set(-0.45, 2.3, -0.45);
    },
    'e-furnace': b => { slab(b, 2, 2, M.steelDark); b.box(1.7, 1.1, 1.7, M.steelDark, [0, 0.62, 0], [0, 0, 0], 0.1); b.box(0.06, 0.5, 1.0, M.glass, [0.86, 0.65, 0], [0, 0, 0], 0); for (const z of [-0.6, 0.6]) b.box(1.72, 0.1, 0.1, M.yellow, [0, 1.15, z], [0, 0, 0], 0); const glow = b.mesh('glow'); for (let i = 0; i < 4; i++) part(glow, new THREE.BoxGeometry(0.04, 0.04, 0.9), M.eOrange, [0.88, 0.45 + i * 0.1, 0]); },
    assembler: b => {
        slab(b, 3, 3, M.steelDark); b.box(2.6, 1.25, 2.6, M.steelDark, [0, 0.72, 0], [0, 0, 0], 0.12);
        for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) b.box(0.32, 1.55, 0.32, M.yellow, [x, 0.78, z], [0, 0, 0], 0.05);
        b.cyl(0.85, 0.95, 0.22, M.steel, [0, 1.45, 0], [0, 0, 0], 24); b.box(0.06, 0.4, 1.0, M.eCyan, [1.31, 0.8, 0], [0, 0, 0], 0); b.box(1.0, 0.4, 0.06, M.eCyan, [0, 0.8, 1.31], [0, 0, 0], 0);
        pipe(b, [-1.3, 0.3, 0.6], [-1.3, 1.2, 0.6]); pipe(b, [-1.3, 1.2, 0.6], [-0.6, 1.2, 0.6]); hazard(b, 2.6, 0.18, 1.31);
        const spin = b.mesh('spin'); spin.position.set(0, 1.58, 0); part(spin, new THREE.CylinderGeometry(0.15, 0.15, 0.14, 12), M.chrome); for (let i = 0; i < 5; i++) part(spin, new THREE.BoxGeometry(0.75, 0.04, 0.16), M.steel, [0, 0, 0], [0.3, i * 1.2566, 0]).geometry.translate(0.38, 0, 0);
    },
    'chem-plant': b => {
        slab(b, 3, 3, M.concrete); b.box(2.6, 0.5, 2.6, M.steelDark, [0, 0.35, 0], [0, 0, 0], 0.08);
        for (const [x, z] of [[-0.6, -0.55], [0.6, -0.55]]) { b.cyl(0.5, 0.5, 1.6, M.white, [x, 1.4, z], [0, 0, 0], 24); b.sph(0.5, M.white, [x, 2.2, z], [1, 0.5, 1], true); b.add(new THREE.TorusGeometry(0.52, 0.03, 6, 24), M.steelDark, [x, 1.0, z], [Math.PI / 2, 0, 0]); }
        b.box(1.2, 0.8, 0.7, M.steel, [0, 1.0, 0.7], [0, 0, 0], 0.06); pipe(b, [-0.6, 1.8, -0.05], [0.6, 1.8, -0.05], 0.06, M.steel); pipe(b, [0, 1.8, -0.05], [0, 1.4, 0.45], 0.06, M.steel);
        const glow = b.mesh('glow'); part(glow, new THREE.BoxGeometry(0.5, 0.3, 0.04), M.eGreen, [0, 1.1, 1.06]); for (const x of [-0.6, 0.6]) part(glow, new THREE.CylinderGeometry(0.51, 0.51, 0.14, 24, 1, true), M.eGreen, [x, 1.6, -0.55]);
    },
    refinery: b => {
        slab(b, 3, 3, M.concrete); b.box(2.6, 0.4, 2.6, M.steelDark, [0, 0.3, 0], [0, 0, 0], 0.08);
        b.cyl(0.45, 0.5, 2.6, M.steel, [-0.6, 1.8, -0.6], [0, 0, 0], 20); for (let y = 0.9; y < 3; y += 0.45) b.add(new THREE.TorusGeometry(0.5, 0.03, 6, 20), M.yellow, [-0.6, y, -0.6], [Math.PI / 2, 0, 0]);
        b.cyl(0.35, 0.4, 1.8, M.steel, [0.6, 1.4, -0.5], [0, 0, 0], 20); b.box(1.2, 0.9, 0.9, M.steelDark, [0.3, 0.9, 0.7], [0, 0, 0], 0.06); b.cyl(0.08, 0.1, 3.2, M.steelDark, [1.1, 1.9, 1.1], [0, 0, 0], 8);
        pipe(b, [-0.6, 2.4, -0.6], [0.6, 2.2, -0.5], 0.07, M.steel); pipe(b, [-0.6, 0.6, -0.1], [0.2, 0.6, 0.4], 0.08);
        const glow = b.mesh('glow'); part(glow, new THREE.SphereGeometry(0.12, 10, 8), M.eOrange, [1.1, 3.55, 1.1]); part(glow, new THREE.BoxGeometry(0.8, 0.12, 0.04), M.eOrange, [0.3, 1.0, 1.16]); b.mesh('smoke').position.set(1.1, 3.7, 1.1);
    },
    pumpjack: b => {
        slab(b, 3, 3, M.concrete); b.box(2.4, 0.3, 1.2, M.steelDark, [0, 0.25, 0], [0, 0, 0], 0.06);
        for (const z of [-0.35, 0.35]) { b.box(0.12, 1.9, 0.12, M.steel, [0.1, 1.2, z], [0, 0, z > 0 ? -0.18 : 0.18], 0.02); }
        b.cyl(0.18, 0.22, 0.6, M.steel, [1.05, 0.6, 0]); b.box(0.5, 0.5, 0.5, M.orange, [-1.0, 0.8, 0], [0, 0, 0], 0.05);
        const beam = b.mesh('beam'); beam.position.set(0.1, 2.15, 0);
        part(beam, new THREE.BoxGeometry(2.6, 0.18, 0.22), M.yellow); part(beam, new THREE.BoxGeometry(0.3, 0.7, 0.26), M.yellow, [1.35, -0.2, 0], [0, 0, 0.3]); part(beam, new THREE.BoxGeometry(0.5, 0.5, 0.3), M.steelDark, [-1.2, -0.25, 0]);
    },
    'offshore-pump': b => { b.box(1.6, 0.2, 0.9, M.concrete, [0, 0.1, 0], [0, 0, 0], 0.03); b.box(0.8, 0.7, 0.7, M.steel, [0.3, 0.55, 0], [0, 0, 0], 0.08); b.cyl(0.3, 0.3, 0.3, M.yellow, [0.3, 1.05, 0]); pipe(b, [-0.2, 0.4, 0], [-0.9, -0.4, 0], 0.12, M.steel); b.box(0.06, 0.08, 0.08, M.eCyan, [0.71, 0.75, 0], [0, 0, 0], 0); },
    lab: b => {
        slab(b, 3, 3, M.concrete); b.add(new THREE.CylinderGeometry(1.25, 1.35, 0.9, 8), M.steelDark, [0, 0.55, 0], [0, Math.PI / 8, 0]);
        b.add(new THREE.CylinderGeometry(1.0, 1.25, 0.2, 8), M.yellow, [0, 1.1, 0], [0, Math.PI / 8, 0]); b.sph(0.95, M.glass, [0, 1.15, 0], [1, 0.9, 1], true);
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; b.box(0.25, 0.35, 0.25, [M.eRed, M.eGreen, M.eCyan, M.white][i], [Math.cos(a) * 1.15, 0.3, Math.sin(a) * 1.15], [0, 0, 0], 0.03); }
        const glow = b.mesh('glow'); part(glow, new THREE.SphereGeometry(0.55, 16, 10), M.eCyan, [0, 1.25, 0]);
    },
    generator: b => {
        slab(b, 3, 3, M.concrete); b.box(2.5, 1.5, 2.1, M.brick, [-0.1, 0.85, 0], [0, 0, 0], 0.06); b.box(2.7, 0.18, 2.3, M.steelDark, [-0.1, 1.65, 0], [0, 0, 0], 0.04);
        b.cyl(0.32, 0.42, 3.6, M.brick, [0.85, 1.9, -0.75], [0, 0, 0], 16); b.add(new THREE.TorusGeometry(0.33, 0.05, 6, 16), M.steelDark, [0.85, 3.68, -0.75], [Math.PI / 2, 0, 0]);
        b.box(0.5, 0.4, 0.5, M.steel, [-0.8, 1.95, 0.5], [0, 0, 0], 0.04); pipe(b, [1.2, 0.4, 0.6], [1.45, 0.4, 0.6], 0.1, M.steel);
        const glow = b.mesh('glow'); for (const z of [-0.5, 0, 0.5]) part(glow, new THREE.BoxGeometry(0.04, 0.35, 0.25), M.eOrange, [1.16, 0.8, z]);
        b.mesh('smoke').position.set(0.85, 3.8, -0.75);
    },
    'steam-engine': b => {
        slab(b, 3, 3, M.concrete); for (const x of [-0.8, 0.5]) b.box(0.4, 0.6, 1.2, M.steelDark, [x, 0.42, 0], [0, 0, 0], 0.04);
        b.add(new THREE.CylinderGeometry(0.62, 0.62, 2.0, 24), M.steel, [-0.15, 1.05, 0], [0, 0, Math.PI / 2]); for (const x of [-1.05, 0.75]) b.add(new THREE.CylinderGeometry(0.66, 0.66, 0.08, 24), M.steelDark, [x, 1.05, 0], [0, 0, Math.PI / 2]);
        pipe(b, [0.9, 1.05, 0], [1.25, 1.05, 0], 0.07, M.chrome);
        const fly = b.mesh('fly'); fly.position.set(1.3, 1.05, 0.0); part(fly, new THREE.TorusGeometry(0.55, 0.07, 8, 28), M.steelDark, [0, 0, 0], [0, Math.PI / 2, 0]); for (let i = 0; i < 3; i++) part(fly, new THREE.BoxGeometry(0.05, 1.1, 0.06), M.steel, [0, 0, 0], [i * 1.047, 0, 0]);
        b.mesh('smoke').position.set(-0.15, 1.8, 0);
    },
    solar: b => { for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) b.box(0.08, 0.7, 0.08, M.steel, [x, 0.35, z], [0, 0, 0], 0); b.box(2.8, 0.06, 2.8, M.solar, [0, 0.82, 0], [0, 0, -0.32], 0); b.box(2.86, 0.08, 0.06, M.steel, [0, 0.82, 1.42], [0, 0, -0.32], 0); },
    'wind-turbine': b => {
        slab(b, 2, 2); b.cyl(0.12, 0.26, 6.2, M.white, [0, 3.2, 0], [0, 0, 0], 16); b.box(0.9, 0.36, 0.36, M.white, [0.05, 6.35, 0], [0, 0, 0], 0.12); b.box(0.06, 0.06, 0.06, M.eRed, [-0.25, 6.56, 0], [0, 0, 0], 0);
        const rotor = b.mesh('rotor'); rotor.position.set(0.55, 6.35, 0); part(rotor, new THREE.SphereGeometry(0.16, 12, 8), M.white, [0, 0, 0], [0, 0, 0]).scale.set(1.5, 1, 1);
        for (let i = 0; i < 3; i++) { const bl = new THREE.Group(); bl.rotation.x = i * 2.094; rotor.add(bl); part(bl, new THREE.BoxGeometry(0.05, 2.6, 0.22), M.white, [0, 1.35, 0], [0, 0.25, 0]); }
    },
    accumulator: b => { slab(b, 2, 2, M.concrete); for (const z of [-0.42, 0.42]) { b.cyl(0.34, 0.34, 1.3, M.steelDark, [0, 0.8, z], [0, 0, 0], 20); b.cyl(0.18, 0.18, 0.12, M.steel, [0, 1.5, z]); } const glow = b.mesh('glow'); for (const z of [-0.42, 0.42]) part(glow, new THREE.BoxGeometry(0.04, 0.9, 0.12), M.eCyan, [0.35, 0.75, z]); },
    reactor: b => {
        slab(b, 4, 4, M.concrete); b.box(3.7, 0.5, 3.7, M.concrete, [0, 0.3, 0], [0, 0, 0], 0.1); b.cyl(1.45, 1.6, 1.6, M.concrete, [0, 1.3, 0], [0, 0, 0], 32); b.sph(1.45, M.steel, [0, 2.1, 0], [1, 0.45, 1], true);
        for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { b.cyl(0.25, 0.25, 1.4, M.steel, [x, 1.2, z]); pipe(b, [x, 1.6, z], [x * 0.6, 1.8, z * 0.6], 0.09, M.steel); }
        hazard(b, 3.7, 0.6, 1.86); const glow = b.mesh('glow'); part(glow, new THREE.BoxGeometry(0.06, 0.5, 1.0), M.eGreen, [1.58, 1.3, 0]); part(glow, new THREE.CylinderGeometry(0.4, 0.4, 0.1, 20), M.eGreen, [0, 2.75, 0]);
    },
    turret: b => {
        slab(b, 2, 2, M.steelDark); b.add(new THREE.CylinderGeometry(0.75, 0.85, 0.4, 8), M.steelDark, [0, 0.3, 0], [0, Math.PI / 8, 0]); b.cyl(0.45, 0.55, 0.3, M.steel, [0, 0.62, 0]);
        const head = b.mesh('head'); head.position.y = 0.95; part(head, new THREE.BoxGeometry(0.75, 0.42, 0.6), M.yellow); part(head, new THREE.BoxGeometry(0.3, 0.3, 0.3), M.steelDark, [-0.2, 0, 0.42]);
        for (const z of [-0.1, 0.1]) part(head, new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8), M.steelDark, [0.75, 0.05, z], [0, 0, Math.PI / 2]);
    },
    'laser-turret': b => {
        slab(b, 2, 2, M.steelDark); b.add(new THREE.CylinderGeometry(0.75, 0.85, 0.4, 8), M.steelDark, [0, 0.3, 0], [0, Math.PI / 8, 0]); b.cyl(0.45, 0.55, 0.3, M.steel, [0, 0.62, 0]);
        const head = b.mesh('head'); head.position.y = 0.98; part(head, new THREE.SphereGeometry(0.42, 16, 12), M.steel).scale.set(1.2, 0.8, 1); part(head, new THREE.CylinderGeometry(0.1, 0.14, 0.7, 12), M.steelDark, [0.55, 0, 0], [0, 0, Math.PI / 2]); part(head, new THREE.SphereGeometry(0.09, 10, 8), M.eRed, [0.92, 0, 0]);
    },
    'rocket-turret': b => {
        slab(b, 2, 2, M.steelDark); b.add(new THREE.CylinderGeometry(0.8, 0.9, 0.42, 8), M.steelDark, [0, 0.3, 0], [0, Math.PI / 8, 0]); b.cyl(0.5, 0.6, 0.3, M.steel, [0, 0.64, 0]);
        const head = b.mesh('head'); head.position.y = 1.05; part(head, new THREE.BoxGeometry(0.5, 0.35, 0.5), M.steelDark);
        for (const z of [-0.36, 0.36]) { part(head, new THREE.BoxGeometry(0.9, 0.5, 0.36), M.yellow, [0.2, 0.1, z]); for (const [yy, zz] of [[0.0, -0.08], [0.0, 0.08], [0.2, -0.08], [0.2, 0.08]]) part(head, new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10), M.eRed, [0.66, yy, z + zz], [0, 0, Math.PI / 2]); }
        part(head, new THREE.BoxGeometry(0.2, 0.12, 0.12), M.steel, [0.1, 0.32, 0]);
    },
    flamethrower: b => {
        slab(b, 2, 2, M.steelDark); b.add(new THREE.CylinderGeometry(0.75, 0.85, 0.4, 8), M.steelDark, [0, 0.3, 0], [0, Math.PI / 8, 0]);
        for (const z of [-0.55, 0.55]) b.cyl(0.22, 0.22, 0.9, M.copper, [-0.45, 0.85, z], [0, 0, 0], 16);
        pipe(b, [-0.45, 1.25, -0.55], [0, 1.0, 0], 0.05, M.copper); pipe(b, [-0.45, 1.25, 0.55], [0, 1.0, 0], 0.05, M.copper);
        const head = b.mesh('head'); head.position.y = 0.95; part(head, new THREE.CylinderGeometry(0.32, 0.36, 0.3, 14), M.steel);
        part(head, new THREE.CylinderGeometry(0.09, 0.12, 0.9, 10), M.steelDark, [0.55, 0.05, 0], [0, 0, Math.PI / 2]); part(head, new THREE.SphereGeometry(0.07, 8, 6), M.eWarm, [1.0, 0.05, 0]);
    },
    'shield-gen': b => {
        slab(b, 2, 2, M.concrete); b.cyl(0.8, 0.9, 0.35, M.steelDark, [0, 0.3, 0], [0, 0, 0], 8);
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; b.box(0.12, 1.3, 0.12, M.steel, [Math.cos(a) * 0.6, 0.95, Math.sin(a) * 0.6], [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2], 0.02); }
        const glow = b.mesh('glow'); part(glow, new THREE.SphereGeometry(0.3, 18, 12), M.eCyan, [0, 1.55, 0]);
        const spin = b.mesh('spin'); spin.position.y = 1.55; part(spin, new THREE.TorusGeometry(0.5, 0.035, 8, 32), M.steel, [0, 0, 0], [Math.PI / 2, 0, 0]); part(spin, new THREE.TorusGeometry(0.42, 0.03, 8, 32), M.eCyan, [0, 0, 0], [0.4, 0, 0]);
    },
    wall: b => { b.box(1, 1.1, 1, M.concrete, [0, 0.55, 0], [0, 0, 0], 0.05); b.box(1.02, 0.1, 1.02, M.steelDark, [0, 1.12, 0], [0, 0, 0], 0.02); },
    'repair-station': b => { slab(b, 2, 2, M.steelDark); b.cyl(0.8, 0.85, 0.12, M.steel, [0, 0.18, 0], [0, 0, 0], 24); b.cyl(0.06, 0.08, 1.4, M.steel, [0, 0.9, 0]); for (const r of [0, Math.PI / 2]) b.box(0.7, 0.04, 0.2, M.eGreen, [0, 0.26, 0], [0, r, 0], 0); const spin = b.mesh('spin'); spin.position.y = 1.65; part(spin, new THREE.BoxGeometry(0.6, 0.05, 0.12), M.white); part(spin, new THREE.SphereGeometry(0.07, 8, 6), M.eGreen, [0, 0.08, 0]); },
    radar: b => {
        slab(b, 3, 3, M.concrete); b.box(1.6, 0.6, 1.6, M.steelDark, [0, 0.4, 0], [0, 0, 0], 0.08); b.cyl(0.15, 0.25, 1.4, M.steel, [0, 1.3, 0]); b.box(0.08, 0.08, 0.08, M.eRed, [0.6, 0.75, 0.6], [0, 0, 0], 0);
        const dish = b.mesh('dish'); dish.position.y = 2.1; const d = part(dish, new THREE.SphereGeometry(1.0, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3), M.white, [0.2, 0, 0], [0, 0, Math.PI / 2]); d.scale.set(1, 0.45, 1); part(dish, new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), M.steel, [0.55, 0, 0], [0, 0, Math.PI / 2]);
    },
    lamp: b => { b.box(0.3, 0.1, 0.3, M.concrete, [0, 0.05, 0], [0, 0, 0], 0.02); b.cyl(0.04, 0.06, 2.2, M.steelDark, [0, 1.1, 0], [0, 0, 0], 8); b.box(0.5, 0.05, 0.08, M.steelDark, [0.22, 2.2, 0], [0, 0, 0], 0); b.cyl(0.16, 0.1, 0.12, M.steelDark, [0.45, 2.15, 0]); const glow = b.mesh('glow'); part(glow, new THREE.SphereGeometry(0.1, 10, 8), M.eWarm, [0.45, 2.08, 0]); }
};

const cache = new Map<string, THREE.Group>();
/** Shared template per building id (geometry/materials shared by every clone). */
export function buildingModel(id: string): THREE.Group {
    let t = cache.get(id);
    if (!t) {
        const def = BUILDING[id.replace(/_(in|out)$/, '')] || BUILDING.chest;
        let w = def.w, d = def.h; if (def.kind === 'splitter') { w = 1; d = 2; } if (def.kind === 'offshore') { w = 2; d = 1; }
        const b = new MB(); (BUILDERS[id] || BUILDERS[def.id] || BUILDERS.chest)(b, w, d); t = b.build(); cache.set(id, t);
    }
    return t.clone(true);
}

// ------------------------------------------------------------------ units
export function playerModel(): THREE.Group {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.name = 'body';
    part(body, new THREE.CapsuleGeometry(0.17, 0.32, 6, 12), M.suit, [0, 0.62, 0]);
    part(body, new THREE.BoxGeometry(0.2, 0.32, 0.3), M.steelDark, [-0.18, 0.66, 0]);
    part(body, new THREE.SphereGeometry(0.15, 16, 12), M.helmet, [0.02, 0.98, 0]);
    part(body, new THREE.BoxGeometry(0.05, 0.08, 0.18), M.glass, [0.14, 0.98, 0]);
    part(body, new THREE.BoxGeometry(0.03, 0.03, 0.03), M.eCyan, [0.16, 1.06, 0]);
    for (const s of [-1, 1]) {
        const leg = new THREE.Group(); leg.name = s < 0 ? 'legL' : 'legR'; leg.position.set(0, 0.38, s * 0.09); body.add(leg); part(leg, new THREE.BoxGeometry(0.1, 0.36, 0.1), M.pants, [0, -0.18, 0]); part(leg, new THREE.BoxGeometry(0.16, 0.06, 0.11), M.steelDark, [0.03, -0.36, 0]);
        const arm = new THREE.Group(); arm.name = s < 0 ? 'armL' : 'armR'; arm.position.set(0, 0.78, s * 0.21); body.add(arm); part(arm, new THREE.BoxGeometry(0.08, 0.32, 0.08), M.suit, [0, -0.15, 0]);
    }
    return g;
}
export function bugModel(type: string): THREE.Group {
    const g = new THREE.Group(), k = type === 'brute' ? 1.9 : type === 'spitter' ? 1.15 : 1;
    const mat = type === 'spitter' ? M.chitinG : type === 'brute' ? M.chitinR : M.chitin;
    part(g, new THREE.SphereGeometry(0.22 * k, 14, 10), mat, [-0.12 * k, 0.28 * k, 0]).scale.set(1.4, 0.8, 1);
    part(g, new THREE.SphereGeometry(0.15 * k, 12, 8), mat, [0.18 * k, 0.27 * k, 0]);
    for (const s of [-1, 1]) part(g, new THREE.SphereGeometry(0.03 * k, 6, 4), M.eOrange, [0.3 * k, 0.32 * k, s * 0.06 * k]);
    if (type === 'spitter') part(g, new THREE.SphereGeometry(0.13, 10, 8), M.eGreen, [-0.3, 0.38, 0]);
    if (type === 'brute') for (let i = 0; i < 4; i++) part(g, new THREE.ConeGeometry(0.06 * k, 0.2 * k, 6), M.steelDark, [-0.3 * k + i * 0.12 * k, 0.48 * k, 0]);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
        const leg = new THREE.Group(); leg.name = 'leg'; leg.userData.ph = i + (s > 0 ? 0.5 : 0); leg.position.set((-0.2 + i * 0.16) * k, 0.25 * k, s * 0.12 * k); g.add(leg);
        part(leg, new THREE.BoxGeometry(0.035 * k, 0.035 * k, 0.32 * k), mat, [0, 0.03 * k, s * 0.16 * k], [s * 0.6, 0, 0]);
        part(leg, new THREE.BoxGeometry(0.03 * k, 0.3 * k, 0.03 * k), mat, [0, -0.1 * k, s * 0.3 * k]);
    }
    return g;
}
export function nestModel(): THREE.Group {
    const b = new MB();
    for (const [x, z, r] of [[0, 0, 0.9], [-0.6, 0.4, 0.55], [0.6, -0.3, 0.6], [0.2, 0.6, 0.45], [-0.4, -0.5, 0.5]] as const) b.sph(r, M.flesh, [x, r * 0.35, z], [1, 0.7, 1]);
    for (const [x, z] of [[0.3, 0.2], [-0.3, -0.1], [0.5, 0.5], [-0.6, 0.5], [0.1, -0.6]]) b.sph(0.12, M.ePurple, [x, 0.55, z]);
    for (let i = 0; i < 6; i++) { const a = i; b.add(new THREE.ConeGeometry(0.08, 0.7, 6), M.chitin, [Math.cos(a) * 0.9, 0.35, Math.sin(a) * 0.9], [Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5]); }
    return b.build();
}
export function droneModel(): THREE.Group { const g = new THREE.Group(); part(g, new THREE.SphereGeometry(0.14, 12, 8), M.steel).scale.set(1, 0.6, 1); part(g, new THREE.SphereGeometry(0.05, 8, 6), M.eCyan, [0.12, 0, 0]); for (const [x, z] of [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) part(g, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 12), M.steelDark, [x, 0.05, z]); return g; }

// ------------------------------------------------------------------ nature & deposits (instanced)
function displaced(geo: THREE.BufferGeometry, amt: number, seed: number) {
    const g = geo.index ? geo.toNonIndexed() : geo; const p = g.attributes.position as THREE.BufferAttribute;
    const map = new Map<string, number>();
    for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; let f = map.get(k); if (f === undefined) { f = 1 + (Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453 % 1) * amt; map.set(k, f); } p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); }
    g.computeVertexNormals(); return g;
}
export interface NatureKit { geo: THREE.BufferGeometry; mat: THREE.Material; scale: [number, number] }
let NATURE: Record<string, NatureKit[]> | null = null;
/** Geometries/materials for trees (per decor code), rocks and ore lumps (per ore code). */
export function nature(rockMat: THREE.Material) {
    if (NATURE) return NATURE;
    const leaf = new THREE.MeshStandardMaterial({ color: '#2f5a2a', roughness: 0.85, flatShading: true });
    const leaf2 = new THREE.MeshStandardMaterial({ color: '#4a7a32', roughness: 0.85, flatShading: true });
    const snowLeaf = new THREE.MeshStandardMaterial({ color: '#c8d6d0', roughness: 0.8, flatShading: true });
    const trunk = new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.9 });
    const cactus = new THREE.MeshStandardMaterial({ color: '#4f7f3a', roughness: 0.7 });
    const pine = mergeGeometries([0, 1, 2].map(i => { const c = new THREE.ConeGeometry(0.55 - i * 0.13, 0.9, 7).toNonIndexed(); c.translate(0, 0.9 + i * 0.5, 0); return c; }));
    const bush = mergeGeometries([[0, 1.1, 0, 0.5], [0.25, 0.9, 0.15, 0.38], [-0.2, 0.95, -0.15, 0.4], [0, 1.45, 0.05, 0.36]].map(([x, y, z, r]) => { const s = new THREE.IcosahedronGeometry(r, 1).toNonIndexed(); s.translate(x, y, z); return s; }));
    const trunkG = new THREE.CylinderGeometry(0.07, 0.11, 0.9, 7); trunkG.translate(0, 0.45, 0);
    const dead = mergeGeometries([new THREE.CylinderGeometry(0.05, 0.1, 1.6, 6).translate(0, 0.8, 0).toNonIndexed(), new THREE.CylinderGeometry(0.03, 0.05, 0.6, 5).rotateZ(0.8).translate(0.2, 1.1, 0).toNonIndexed(), new THREE.CylinderGeometry(0.03, 0.05, 0.5, 5).rotateZ(-0.7).translate(-0.15, 1.3, 0).toNonIndexed()]);
    const cac = mergeGeometries([new THREE.CylinderGeometry(0.12, 0.14, 1.2, 8).translate(0, 0.6, 0).toNonIndexed(), new THREE.CylinderGeometry(0.07, 0.07, 0.45, 8).translate(0.2, 0.75, 0).toNonIndexed()]);
    const rock = displaced(new THREE.DodecahedronGeometry(0.45, 1), 0.35, 3);
    const lump = displaced(new THREE.IcosahedronGeometry(0.16, 0), 0.5, 7);
    const ore = (c: string, metal: number, rough: number, e?: string) => new THREE.MeshStandardMaterial({ color: c, metalness: metal, roughness: rough, flatShading: true, emissive: e || '#000', emissiveIntensity: e ? 1.2 : 0 });
    const oilMat = new THREE.MeshStandardMaterial({ color: '#06040a', metalness: 0.4, roughness: 0.05 });
    const oil = new THREE.CircleGeometry(0.42, 18).rotateX(-Math.PI / 2);
    NATURE = {
        tree1: [{ geo: trunkG, mat: trunk, scale: [0.9, 1.4] }, { geo: pine, mat: leaf, scale: [0.9, 1.4] }],
        tree1b: [{ geo: trunkG, mat: trunk, scale: [0.8, 1.2] }, { geo: bush, mat: leaf2, scale: [0.8, 1.2] }],
        tree3: [{ geo: dead, mat: trunk, scale: [0.8, 1.2] }],
        tree4: [{ geo: trunkG, mat: trunk, scale: [0.9, 1.3] }, { geo: pine, mat: snowLeaf, scale: [0.9, 1.3] }],
        tree5: [{ geo: cac, mat: cactus, scale: [0.8, 1.3] }],
        rock: [{ geo: rock, mat: rockMat, scale: [0.7, 1.4] }],
        ore1: [{ geo: lump, mat: ore('#6f7f90', 0.75, 0.45), scale: [0.8, 1.5] }],
        ore2: [{ geo: lump, mat: ore('#c26a2e', 0.9, 0.35), scale: [0.8, 1.5] }],
        ore3: [{ geo: lump, mat: ore('#141416', 0.2, 0.25), scale: [0.8, 1.5] }],
        ore4: [{ geo: lump, mat: ore('#a39b8e', 0.05, 0.9), scale: [0.9, 1.6] }],
        ore5: [{ geo: lump, mat: ore('#3a8a2a', 0.3, 0.4, '#3aff2a'), scale: [0.8, 1.4] }],
        ore6: [{ geo: oil, mat: oilMat, scale: [0.8, 1.3] }]
    };
    return NATURE;
}

/** Items on belts: a few shapes; colour per item from the item table. */
export function itemGeometries() {
    return {
        lump: displaced(new THREE.IcosahedronGeometry(0.11, 0), 0.4, 11),
        plate: new THREE.BoxGeometry(0.26, 0.05, 0.2),
        gear: new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10),
        chip: new THREE.BoxGeometry(0.22, 0.04, 0.18),
        can: new THREE.CylinderGeometry(0.09, 0.09, 0.24, 12),
        box: new THREE.BoxGeometry(0.2, 0.18, 0.2)
    };
}
export function itemShape(id: string): keyof ReturnType<typeof itemGeometries> {
    if (id.endsWith('-ore') || id === 'coal' || id === 'stone' || id === 'sulfur' || id === 'wood') return 'lump';
    if (id.endsWith('-plate') || id === 'steel' || id === 'plastic' || id === 'brick') return 'plate';
    if (id === 'gear' || id === 'cable') return 'gear';
    if (id.includes('circuit')) return 'chip';
    if (id === 'crude-oil' || id === 'water' || id === 'petroleum' || id === 'battery' || id === 'uranium-cell' || id.startsWith('sci-')) return 'can';
    return 'box';
}
