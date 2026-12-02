import * as THREE from 'three';
import { curved } from '../utils/Curve.js';

/**
 * The yard inspector and his dog. They stay off-screen until the player stumbles, then run
 * right behind for a few seconds; a second stumble while they are close ends the run.
 */
export class Chaser {
    constructor(scene, shadows = true) {
        this.g = new THREE.Group(); scene.add(this.g); this.dist = 30; this.phase = 0;
        const m = c => curved(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
        const box = new THREE.BoxGeometry(1, 1, 1), sph = new THREE.SphereGeometry(0.5, 14, 10), cap = new THREE.CapsuleGeometry(0.5, 1, 4, 10);
        const add = (geo, mat, p, s, pos) => { const x = new THREE.Mesh(geo, mat); x.scale.set(...s); x.position.set(...pos); x.castShadow = shadows; p.add(x); return x; };
        const P = this.P = {};
        const man = this.man = new THREE.Group(); this.g.add(man); man.rotation.y = Math.PI;
        const blue = m('#1f4fa8'), navy = m('#14244f'), skin = m('#e8b08a'), black = m('#111117'), gold = m('#ffcb4d');
        const hips = new THREE.Group(); hips.position.y = 0.95; man.add(hips); P.hips = hips;
        add(box, navy, hips, [0.5, 0.26, 0.32], [0, 0, 0]);
        const torso = new THREE.Group(); torso.position.y = 0.12; hips.add(torso); P.torso = torso;
        add(cap, blue, torso, [0.62, 0.32, 0.4], [0, 0.34, 0]); add(box, black, torso, [0.62, 0.08, 0.4], [0, 0.06, 0]); add(box, gold, torso, [0.1, 0.12, 0.03], [0.15, 0.5, -0.2]);
        const head = new THREE.Group(); head.position.y = 0.74; torso.add(head);
        add(sph, skin, head, [0.42, 0.46, 0.42], [0, 0.18, 0]); add(box, m('#4a2c18'), head, [0.26, 0.05, 0.05], [0, 0.1, -0.2]);
        add(new THREE.CylinderGeometry(0.5, 0.5, 1, 16), navy, head, [0.48, 0.16, 0.48], [0, 0.4, 0]); add(box, black, head, [0.42, 0.04, 0.22], [0, 0.34, -0.24]); add(box, gold, head, [0.1, 0.06, 0.02], [0, 0.42, -0.24]);
        for (const s of [-1, 1]) {
            const a = new THREE.Group(); a.position.set(s * 0.38, 0.58, 0); torso.add(a); P[s < 0 ? 'armL' : 'armR'] = a;
            add(cap, blue, a, [0.17, 0.32, 0.17], [0, -0.3, 0]); add(sph, skin, a, [0.15, 0.15, 0.15], [0, -0.62, 0]);
            const l = new THREE.Group(); l.position.set(s * 0.14, -0.06, 0); hips.add(l); P[s < 0 ? 'legL' : 'legR'] = l;
            add(cap, navy, l, [0.2, 0.36, 0.2], [0, -0.4, 0]); add(box, black, l, [0.22, 0.12, 0.38], [0, -0.84, -0.06]);
        }
        // dog
        const dog = this.dog = new THREE.Group(); this.g.add(dog); dog.position.x = -1.1;
        const fur = m('#8a5a32'), dk = m('#3a2414');
        add(cap, fur, dog, [0.34, 0.35, 0.34], [0, 0.56, 0]).rotation.x = Math.PI / 2;
        add(box, fur, dog, [0.3, 0.3, 0.34], [0, 0.82, -0.56]); add(box, dk, dog, [0.2, 0.16, 0.24], [0, 0.76, -0.8]);
        for (const s of [-1, 1]) add(box, dk, dog, [0.08, 0.18, 0.06], [s * 0.12, 1.02, -0.5]);
        const tail = add(box, fur, dog, [0.07, 0.07, 0.38], [0, 0.72, 0.52]); P.tail = tail;
        for (const [n, x, z] of [['fl', -0.12, -0.32], ['fr', 0.12, -0.32], ['bl', -0.12, 0.32], ['br', 0.12, 0.32]]) { const l = new THREE.Group(); l.position.set(x, 0.44, z); dog.add(l); add(box, fur, l, [0.1, 0.44, 0.1], [0, -0.21, 0]); P[n] = l; }
    }
    /** close: 0 = far away, 1 = right behind the player. */
    update(dt, player, close, speed) {
        const target = close > 0 ? 2.6 + (1 - close) * 1.6 : 34;
        this.dist += (target - this.dist) * Math.min(1, dt * 2.5);
        this.phase += dt * speed * 0.6;
        this.g.position.set(player.x * 0.85 + 0.35, 0, player.z + this.dist);
        this.g.visible = this.dist < 22;
        const s = Math.sin(this.phase), P = this.P;
        P.legL.rotation.x = s * 0.9; P.legR.rotation.x = -s * 0.9; P.armL.rotation.x = -s * 0.9; P.armR.rotation.x = s * 0.9 - (close > 0 ? 1.2 : 0); // reaching out
        P.hips.position.y = 0.95 + Math.abs(Math.cos(this.phase)) * 0.08; P.torso.rotation.x = -0.25;
        const d = Math.sin(this.phase * 1.4); P.fl.rotation.x = d; P.br.rotation.x = d; P.fr.rotation.x = -d; P.bl.rotation.x = -d; P.tail.rotation.y = Math.sin(this.phase * 3) * 0.6;
        this.dog.position.y = Math.abs(d) * 0.06;
    }
}
