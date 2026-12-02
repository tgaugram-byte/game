import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
/**
 * Original map "Крепость" (Fortress): a desert compound with two bombsites. Grid of 4 m cells:
 * # wall · . floor · c low crate (jumpable) · C tall crate · a/b bombsite floor · t T spawn · s CT spawn
 */
export const CELL = 4;
const RAW = [
    '####################################',
    '#aaaaaaa#......#######.....#bbbbbbb#',
    '#aaCaaca#......#######.....#bbcbbCb#',
    '#aaaaaaa...............C...bbbbbbbb#',
    '#acaaaaa#......####.##.....#bbbbcbb#',
    '#aaaaaCa#..ss..####.##..c..#bbbbbbb#',
    '###..####.ssss.####.##.....####..###',
    '#.......#.ssss.......c.....#.......#',
    '#.c.....#..ss..#####.......#.....c.#',
    '#.......#......#####..##...#.......#',
    '#...C...####.#######..##.###...C...#',
    '#.......#....#...........#.........#',
    '#.......#....#...c....c..#.........#',
    '#....c.....c.....................c.#',
    '#.......#....#...........#.........#',
    '#.......#....#....C......#.........#',
    '#.......######...........######....#',
    '#..c..........######.#####.....c...#',
    '#.......c.....######.#####.........#',
    '###.#######...######.......#######.#',
    '#.........#.................#......#',
    '#....c....#......tttt.......#..c...#',
    '#.........#.....tttttt......#......#',
    '#.........#.....tttttt......#......#',
    '#..........................c.......#',
    '####################################'
].map(r => (r + '#'.repeat(36)).slice(0, 36));
export const MW = 36, MH = RAW.length;
export const grid = RAW.map(r => r.split(''));
export const WALL_H = 7, LOW = 1.0, TALL = 2.3;
export function cellAt(x: number, z: number) { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); if (cx < 0 || cz < 0 || cx >= MW || cz >= MH) return '#'; return grid[cz][cx]; }
export function heightOf(ch: string) { return ch === '#' ? WALL_H : ch === 'C' ? TALL : ch === 'c' ? LOW : 0; }
export function heightAt(x: number, z: number) { return heightOf(cellAt(x, z)); }
export const walkable = (ch: string) => ch !== '#' && ch !== 'c' && ch !== 'C';
export function cells(ch: string) { const out: THREE.Vector3[] = []; for (let z = 0; z < MH; z++) for (let x = 0; x < MW; x++) if (grid[z][x] === ch) out.push(new THREE.Vector3(x * CELL + CELL / 2, 0, z * CELL + CELL / 2)); return out; }
export const siteOf = (x: number, z: number) => { const c = cellAt(x, z); return c === 'a' ? 'A' : c === 'b' ? 'B' : null; };
/** Line of sight through the grid at a given height range (walls and crates taller than the ray block it). */
export function los(a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a), len = d.length(), steps = Math.ceil(len / 0.5); for (let i = 1; i < steps; i++) { const p = a.clone().addScaledVector(d, i / steps); if (heightAt(p.x, p.z) > p.y) return false; } return true;
}
/** Distance along a ray until it hits geometry (for bullets, tracers, decals). */
export function rayHit(o: THREE.Vector3, dir: THREE.Vector3, max: number) { for (let t = 0.2; t < max; t += 0.12) { const p = o.clone().addScaledVector(dir, t); if (p.y <= 0.01) return t; if (heightAt(p.x, p.z) > p.y) return t; } return max; }
/** A* on the cell grid (8 directions, no corner cutting). Returns world waypoints. */
export function path(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    const sx = Math.floor(from.x / CELL), sz = Math.floor(from.z / CELL), tx = Math.floor(to.x / CELL), tz = Math.floor(to.z / CELL);
    const key = (x: number, z: number) => z * MW + x, open: number[] = [key(sx, sz)], g = new Map<number, number>([[key(sx, sz), 0]]), came = new Map<number, number>(), h = (k: number) => Math.hypot(k % MW - tx, Math.floor(k / MW) - tz);
    const f = new Map<number, number>([[key(sx, sz), h(key(sx, sz))]]); let n = 0;
    while (open.length && n++ < 2500) {
        let bi = 0; for (let i = 1; i < open.length; i++) if ((f.get(open[i]) ?? 1e9) < (f.get(open[bi]) ?? 1e9)) bi = i; const cur = open.splice(bi, 1)[0]; const cx = cur % MW, cz = Math.floor(cur / MW);
        if (cx === tx && cz === tz) { const out: THREE.Vector3[] = []; let k: number | undefined = cur; while (k !== undefined) { out.unshift(new THREE.Vector3((k % MW) * CELL + CELL / 2, 0, Math.floor(k / MW) * CELL + CELL / 2)); k = came.get(k); } out[out.length - 1] = to.clone(); return out; }
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= MW || nz >= MH || !walkable(grid[nz][nx])) continue; if (dx && dz && (!walkable(grid[cz][nx]) || !walkable(grid[nz][cx]))) continue;
            const nk = key(nx, nz), ng = (g.get(cur) ?? 0) + (dx && dz ? 1.414 : 1); if (ng < (g.get(nk) ?? 1e9)) { came.set(nk, cur); g.set(nk, ng); f.set(nk, ng + h(nk)); if (!open.includes(nk)) open.push(nk); } } }
    return [to.clone()];
}
// ---------------------------------------------------------------- visuals
let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
function tex(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, rep = 1) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(rep, rep); return t; }
const noise = (g: CanvasRenderingContext2D, w: number, h: number, n: number, col: () => string, sz = 3) => { for (let i = 0; i < n; i++) { g.fillStyle = col(); g.fillRect(r() * w, r() * h, sz * (0.5 + r()), sz * (0.5 + r())); } };
export function buildMap(scene: THREE.Scene, shadows: boolean) {
    const sand = tex(512, 512, g => { g.fillStyle = '#c8a874'; g.fillRect(0, 0, 512, 512); noise(g, 512, 512, 30000, () => `rgba(${r() < 0.5 ? '120,90,50' : '230,210,170'},${r() * 0.25})`, 2); for (let i = 0; i < 20; i++) { g.fillStyle = `rgba(90,70,40,${r() * 0.12})`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 40 + r() * 80, 20 + r() * 40, r() * 3, 0, 7); g.fill(); } });
    sand.repeat.set(MW * CELL / 8, MH * CELL / 8);
    const wall = tex(512, 512, g => { g.fillStyle = '#d4b688'; g.fillRect(0, 0, 512, 512); noise(g, 512, 512, 12000, () => `rgba(${r() < 0.5 ? '130,100,60' : '240,220,180'},${r() * 0.2})`, 3); g.strokeStyle = 'rgba(110,85,50,.35)'; g.lineWidth = 2; for (let y = 0; y < 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); for (let x = (y / 64) % 2 ? 64 : 0; x < 512; x += 128) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); } } const gr = g.createLinearGradient(0, 380, 0, 512); gr.addColorStop(0, 'rgba(80,60,30,0)'); gr.addColorStop(1, 'rgba(80,60,30,.4)'); g.fillStyle = gr; g.fillRect(0, 380, 512, 132); });
    const crate = tex(256, 256, g => { g.fillStyle = '#8a6438'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 32) { g.fillStyle = y % 64 ? '#7a5630' : '#946c3e'; g.fillRect(0, y, 256, 30); } noise(g, 256, 256, 3000, () => `rgba(60,40,20,${r() * 0.3})`, 2); g.strokeStyle = '#4a3018'; g.lineWidth = 14; g.strokeRect(7, 7, 242, 242); g.beginPath(); g.moveTo(10, 10); g.lineTo(246, 246); g.stroke(); });
    const site = (letter: string) => tex(256, 256, g => { g.clearRect(0, 0, 256, 256); g.strokeStyle = 'rgba(200,40,30,.85)'; g.lineWidth = 10; g.strokeRect(20, 20, 216, 216); g.fillStyle = 'rgba(200,40,30,.85)'; g.font = 'bold 170px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 128, 140); });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(MW * CELL, MH * CELL), new THREE.MeshStandardMaterial({ map: sand, roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.position.set(MW * CELL / 2, 0, MH * CELL / 2); floor.receiveShadow = true; scene.add(floor);
    const walls: THREE.BufferGeometry[] = [], crates: THREE.BufferGeometry[] = [];
    for (let z = 0; z < MH; z++) for (let x = 0; x < MW; x++) { const ch = grid[z][x], cx = x * CELL + CELL / 2, cz = z * CELL + CELL / 2;
        if (ch === '#') { const h = WALL_H + ((x * 7 + z * 3) % 3) * 0.4; walls.push(new THREE.BoxGeometry(CELL, h, CELL).translate(cx, h / 2, cz)); }
        if (ch === 'c' || ch === 'C') { const h = heightOf(ch); for (const [ox, oz, sc] of ch === 'c' ? [[-0.9, -0.9, 1], [0.9, 0.9, 1], [0.9, -0.9, 1], [-0.9, 0.9, 1]] : [[0, 0, 2]]) { const sz = ch === 'c' ? 1.98 : CELL - 0.02; void sc; for (let k = 0; k < (ch === 'C' ? 1 : 1); k++) crates.push(new THREE.BoxGeometry(sz, h, sz).translate(cx + ox, h / 2, cz + oz)); } } }
    const wm = new THREE.Mesh(mergeGeometries(walls), new THREE.MeshStandardMaterial({ map: wall, roughness: 0.9 })); wm.castShadow = wm.receiveShadow = shadows; scene.add(wm);
    const cm = new THREE.Mesh(mergeGeometries(crates), new THREE.MeshStandardMaterial({ map: crate, roughness: 0.8 })); cm.castShadow = cm.receiveShadow = shadows; scene.add(cm);
    for (const [L, ch] of [['A', 'a'], ['B', 'b']] as const) { const cs = cells(ch); const c = cs.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / cs.length); const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: site(L), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(c.x, 0.02, c.z); scene.add(m); }
    // sky + sun
    const sky = tex(512, 256, g => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#3a7ad0'); gr.addColorStop(0.7, '#a8d0f0'); gr.addColorStop(1, '#f0e0c0'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(r() * 512, 40 + r() * 100, 40 + r() * 60, 10 + r() * 10, 0, 0, 7); g.fill(); } });
    sky.repeat.set(1, 1); const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false })); dome.position.set(MW * CELL / 2, 0, MH * CELL / 2); scene.add(dome);
    scene.add(new THREE.HemisphereLight('#cfe4ff', '#a08050', 1.1)); const sun = new THREE.DirectionalLight('#fff0d8', 2.4); sun.position.set(MW * CELL / 2 + 60, 120, MH * CELL / 2 + 40); sun.target.position.set(MW * CELL / 2, 0, MH * CELL / 2); scene.add(sun.target);
    sun.castShadow = shadows; sun.shadow.mapSize.set(4096, 4096); const sc = sun.shadow.camera as THREE.OrthographicCamera; sc.left = -90; sc.right = 90; sc.top = 70; sc.bottom = -70; sc.far = 400; sun.shadow.bias = -0.0005; scene.add(sun);
    scene.fog = new THREE.Fog('#e8dcc0', 60, 220);
}
/** Procedural soldier: team uniforms (T: desert fatigues + red scarf, CT: navy armour + helmet). */
export function soldier(team: 'T' | 'CT') {
    const g = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color: team === 'T' ? '#8a7450' : '#2a3a5a', roughness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: team === 'T' ? '#4a3a28' : '#1a2234', roughness: 0.8 }),
        skin = new THREE.MeshStandardMaterial({ color: '#c8a080', roughness: 0.8 }), acc = new THREE.MeshStandardMaterial({ color: team === 'T' ? '#a02a20' : '#3a4a6a', roughness: 0.7 }), gun = new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: 0.4, metalness: 0.7 });
    const B = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
    const torso = new THREE.Group(); torso.position.y = 0.95; g.add(torso); B(0.48, 0.62, 0.28, cloth, 0, 0.3, 0, torso); B(0.5, 0.42, 0.3, team === 'CT' ? dark : acc, 0, 0.36, 0.01, torso);
    const head = new THREE.Group(); head.position.y = 0.72; torso.add(head); B(0.22, 0.26, 0.24, skin, 0, 0, 0, head); if (team === 'CT') B(0.27, 0.14, 0.28, dark, 0, 0.11, 0, head); else B(0.24, 0.1, 0.26, acc, 0, 0.12, 0, head); B(0.2, 0.06, 0.02, new THREE.MeshStandardMaterial({ color: '#111' }), 0, 0.03, 0.125, head);
    const legs: THREE.Object3D[] = []; for (const sx of [-1, 1]) { const l = new THREE.Group(); l.position.set(sx * 0.12, 0.95, 0); g.add(l); B(0.18, 0.5, 0.2, dark, 0, -0.25, 0, l); B(0.16, 0.45, 0.18, cloth, 0, -0.7, 0, l); B(0.18, 0.1, 0.28, new THREE.MeshStandardMaterial({ color: '#222' }), 0, -0.93, 0.05, l); legs.push(l); }
    const arms = new THREE.Group(); arms.position.set(0, 0.5, 0.05); torso.add(arms); B(0.12, 0.12, 0.45, cloth, -0.18, 0, 0.22, arms); B(0.12, 0.12, 0.45, cloth, 0.18, 0, 0.22, arms); B(0.08, 0.14, 0.7, gun, 0.05, 0.02, 0.5, arms); B(0.06, 0.18, 0.08, gun, 0.05, -0.1, 0.38, arms);
    g.userData = { legs, torso, head, arms }; return g;
}
