import * as THREE from 'three';
/** Procedural sci-fi models: heroes (mech-soldiers), alien robots, minions, cores and mothership. */
const std = (c: string, e = 0, rough = 0.4, metal = 0.7) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, emissive: e ? c : '#000000', emissiveIntensity: e });
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, p?: THREE.Object3D) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; p?.add(o); return o; };
const cyl = (r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, p?: THREE.Object3D, rx = 0) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; p?.add(o); return o; };
export interface Rig { root: THREE.Group; legs: THREE.Object3D[]; arms: THREE.Object3D[]; gun: THREE.Group; head?: THREE.Object3D; muzzle: THREE.Object3D; parts: THREE.Mesh[] }
export function heroModel(hero: string, color: string): Rig {
    const root = new THREE.Group(), armor = std('#2a2e3a', 0, 0.35, 0.8), team = std(color, 0.6), dark = std('#12141a', 0, 0.6, 0.5), visor = std(color, 2.5);
    const s = hero === 'bulwark' ? 1.2 : hero === 'striker' ? 0.9 : 1;
    const body = new THREE.Group(); body.position.y = 1.15 * s; root.add(body);
    box(0.8 * s, 0.75 * s, 0.5 * s, armor, 0, 0.25 * s, 0, body); box(0.82 * s, 0.12 * s, 0.52 * s, team, 0, 0.45 * s, 0, body); box(0.5 * s, 0.3 * s, 0.1, team, 0, 0.2 * s, 0.27 * s, body);
    box(0.4 * s, 0.25 * s, 0.4, dark, 0, -0.2 * s, 0, body);
    const head = new THREE.Group(); head.position.y = 0.8 * s; body.add(head); box(0.38 * s, 0.36 * s, 0.4 * s, armor, 0, 0, 0, head); box(0.3 * s, 0.08 * s, 0.05, visor, 0, 0.02, 0.21 * s, head);
    if (hero === 'bulwark') { box(0.5, 0.25, 0.5, team, -0.6, 0.55, 0, body); box(0.5, 0.25, 0.5, team, 0.6, 0.55, 0, body); }
    if (hero === 'specter') { const c = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 4), team); c.position.set(0, 0.35, -0.1); head.add(c); }
    if (hero === 'striker') { box(0.06, 0.5, 0.06, visor, 0.18, 0.3, -0.1, head); }
    const legs: THREE.Object3D[] = [], arms: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) { const l = new THREE.Group(); l.position.set(sx * 0.22 * s, 0.95 * s, 0); root.add(l); box(0.24 * s, 0.55 * s, 0.28 * s, armor, 0, -0.27 * s, 0, l); box(0.22 * s, 0.5 * s, 0.26 * s, dark, 0, -0.75 * s, 0.02, l); box(0.26 * s, 0.1, 0.4 * s, team, 0, -0.98 * s, 0.06, l); legs.push(l);
        const a = new THREE.Group(); a.position.set(sx * 0.52 * s, 0.4 * s, 0); body.add(a); box(0.2 * s, 0.5 * s, 0.22 * s, armor, 0, -0.2 * s, 0, a); box(0.22 * s, 0.14 * s, 0.24 * s, team, 0, 0.05, 0, a); arms.push(a); }
    const gun = new THREE.Group(); gun.position.set(0.32 * s, 0.15 * s, 0.35); body.add(gun); box(0.14, 0.18, 0.75, dark, 0, 0, 0.2, gun); box(0.08, 0.08, 0.3, team, 0, 0.08, 0.35, gun);
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, 0.62); gun.add(muzzle);
    arms.forEach(a => a.rotation.x = -1.2);
    return { root, legs, arms, gun, head, muzzle, parts: [] };
}
export function botModel(id: string, color: string, ally = false): Rig {
    const root = new THREE.Group(), metal = std(ally ? '#2a3a4a' : '#2a2224', 0, 0.4, 0.8), glow = std(color, 2.2), legs: THREE.Object3D[] = [], arms: THREE.Object3D[] = [];
    const gun = new THREE.Group(), muzzle = new THREE.Object3D(); let head: THREE.Object3D | undefined;
    switch (id) {
        case 'spider': { const b = box(1.0, 0.45, 1.2, metal, 0, 0.6, 0, root); box(0.4, 0.15, 0.1, glow, 0, 0.65, 0.62, root); void b; for (let i = 0; i < 6; i++) { const l = new THREE.Group(), sx = i % 2 ? 1 : -1; l.position.set(sx * 0.45, 0.6, -0.4 + Math.floor(i / 2) * 0.4); root.add(l); const s = box(0.9, 0.08, 0.08, metal, sx * 0.45, -0.15, 0, l); s.rotation.z = sx * 0.6; legs.push(l); } break; }
        case 'trooper': case 'sniper': case 'assault': case 'guard': { box(0.7, 0.8, 0.5, metal, 0, 1.4, 0, root); head = box(0.4, 0.3, 0.4, metal, 0, 2.0, 0, root); box(0.3, 0.07, 0.05, glow, 0, 2.02, 0.21, root); box(0.72, 0.1, 0.52, glow, 0, 1.75, 0, root);
            for (const sx of [-1, 1]) { const l = new THREE.Group(); l.position.set(sx * 0.2, 1.0, 0); root.add(l); box(0.18, 1.0, 0.22, metal, 0, -0.5, 0, l); legs.push(l); }
            gun.position.set(0.45, 1.45, 0.3); root.add(gun); box(0.12, 0.14, id === 'sniper' ? 1.4 : 0.7, metal, 0, 0, 0.2, gun); muzzle.position.set(0, 0, id === 'sniper' ? 0.9 : 0.55); gun.add(muzzle); box(0.06, 0.06, 0.2, glow, 0, 0.08, 0.3, gun); break; }
        case 'drone': case 'medic': { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), metal); c.position.y = 2.2; root.add(c); const e = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), glow); e.position.set(0, 2.2, 0.45); root.add(e);
            for (const a of [0, 1, 2, 3]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 16), glow); r.rotation.x = Math.PI / 2; r.position.set(Math.cos(a * 1.57) * 0.75, 2.4, Math.sin(a * 1.57) * 0.75); root.add(r); arms.push(r); } muzzle.position.set(0, 2.2, 0.6); root.add(muzzle); break; }
        case 'bomber': { const s = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), metal); s.position.y = 0.7; root.add(s); const g2 = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), glow); g2.position.set(0, 0.85, 0.45); root.add(g2); head = g2; for (let i = 0; i < 3; i++) { const l = new THREE.Group(); l.position.set(Math.cos(i * 2.1) * 0.4, 0.5, Math.sin(i * 2.1) * 0.4); root.add(l); box(0.08, 0.5, 0.08, metal, 0, -0.25, 0, l); legs.push(l); } break; }
        case 'tank': { box(2.6, 0.9, 3.2, metal, 0, 0.8, 0, root); box(2.7, 0.5, 3.4, std('#18181c'), 0, 0.35, 0, root); const tur = new THREE.Group(); tur.position.y = 1.45; root.add(tur); box(1.5, 0.6, 1.5, metal, 0, 0, 0, tur); box(1.52, 0.1, 1.52, glow, 0, 0.3, 0, tur); cyl(0.18, 2.2, metal, 0, 0, 1.4, tur, Math.PI / 2); muzzle.position.set(0, 0, 2.5); tur.add(muzzle); gun.add(tur); root.add(gun); head = tur; break; }
        case 'overlord': { box(5, 2.5, 6, metal, 0, 4.5, 0, root); const core = new THREE.Mesh(new THREE.SphereGeometry(1.2, 20, 14), glow); core.position.set(0, 5, 3); root.add(core); head = core; box(5.2, 0.3, 6.2, glow, 0, 5.8, 0, root);
            for (let i = 0; i < 4; i++) { const l = new THREE.Group(), sx = i % 2 ? 1 : -1, sz = i < 2 ? 1 : -1; l.position.set(sx * 2.4, 4, sz * 2.5); root.add(l); const s = box(0.6, 4.4, 0.6, metal, sx * 0.8, -2, sz * 0.4, l); s.rotation.z = sx * 0.35; legs.push(l); }
            for (const sx of [-1, 1]) { const g2 = new THREE.Group(); g2.position.set(sx * 2.9, 5, 1); root.add(g2); cyl(0.35, 3, metal, 0, 0, 1.2, g2, Math.PI / 2); arms.push(g2); } muzzle.position.set(0, 5, 4); root.add(muzzle); break; }
    }
    if (!gun.parent && id !== 'tank') root.add(gun);
    root.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    return { root, legs, arms, gun, head, muzzle, parts: [] };
}
export function coreModel(color: string, mothership = false) {
    const g = new THREE.Group(), m = std('#1a1e28', 0, 0.3, 0.9), glow = std(color, 2.5);
    if (mothership) { box(10, 3, 14, m, 0, 6, 0, g); box(10.2, 0.3, 14.2, glow, 0, 7.6, 0, g); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { cyl(0.8, 6, m, sx * 4, 3, sz * 5, g); } const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 1), glow); c.position.y = 3.2; g.add(c); g.userData.spin = c; }
    else { cyl(3, 1, m, 0, 0.5, 0, g); const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), glow); c.position.y = 3; g.add(c); g.userData.spin = c; for (let i = 0; i < 4; i++) { const p = box(0.4, 4, 0.4, m, Math.cos(i * 1.57) * 2.4, 2, Math.sin(i * 1.57) * 2.4, g); void p; } const r = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.08, 8, 40), glow); r.rotation.x = Math.PI / 2; r.position.y = 4; g.add(r); }
    g.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; }); return g;
}
