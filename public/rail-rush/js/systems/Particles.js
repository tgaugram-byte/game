import * as THREE from 'three';
import { CURVE, CURVE_START } from '../utils/Curve.js';

/**
 * GPU point-sprite particles with a fixed-size ring buffer (object pooling at the attribute level:
 * no allocations after start). One instance per blend mode: additive for sparks/fire, normal for dust.
 * The vertex shader applies the same curved-world bend as the scene materials.
 */
export class Particles {
    constructor(scene, max = 800, additive = true) {
        this.max = max; this.i = 0;
        const g = new THREE.BufferGeometry();
        this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
        this.size = new Float32Array(max); this.alpha = new Float32Array(max);
        this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
        this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.size0 = new Float32Array(max); this.grow = new Float32Array(max);
        g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
        this.geo = g;
        this.mat = new THREE.ShaderMaterial({
            uniforms: { uCurve: CURVE, uScale: { value: 400 } },
            vertexShader: /* glsl */`
                uniform vec2 uCurve; uniform float uScale;
                attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
                varying vec3 vC; varying float vA;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    float cd = max(0.0, cameraPosition.z - wp.z - ${CURVE_START.toFixed(1)});
                    wp.y -= uCurve.y * cd * cd; wp.x += uCurve.x * cd * cd;
                    vec4 mv = viewMatrix * wp;
                    gl_Position = projectionMatrix * mv;
                    gl_PointSize = aSize * uScale / max(0.1, -mv.z);   // perspective size attenuation
                    vC = aColor; vA = aAlpha;
                }`,
            fragmentShader: /* glsl */`
                varying vec3 vC; varying float vA;
                void main() {
                    float d = length(gl_PointCoord - 0.5);
                    if (d > 0.5) discard;
                    float a = smoothstep(0.5, 0.0, d) * vA;     // soft round sprite
                    gl_FragColor = vec4(vC * (1.0 + (1.0 - d * 2.0) * 0.6), a);
                }`,
            transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
        });
        this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; scene.add(this.points);
    }
    setScale(h) { this.mat.uniforms.uScale.value = h * 0.5; }

    /**
     * Emit `n` particles at p. o: { color:[r,g,b] | [[r,g,b],...], speed, spread, up, life, size, grow, gravity, drag, dir:[x,y,z] }
     */
    emit(p, n, o) {
        for (let k = 0; k < n; k++) {
            const i = this.i; this.i = (this.i + 1) % this.max;
            const c = Array.isArray(o.color[0]) ? o.color[(Math.random() * o.color.length) | 0] : o.color;
            this.pos[i * 3] = p.x + (Math.random() - 0.5) * (o.jitter ?? 0.2);
            this.pos[i * 3 + 1] = p.y + (Math.random() - 0.5) * (o.jitter ?? 0.2);
            this.pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * (o.jitter ?? 0.2);
            // random direction in a cone around dir (default: sphere), scaled by speed
            let vx = Math.random() * 2 - 1, vy = Math.random() * 2 - 1, vz = Math.random() * 2 - 1;
            const l = Math.hypot(vx, vy, vz) || 1; const sp = o.speed * (0.4 + Math.random() * 0.6) / l;
            const d = o.dir || [0, 0, 0], spr = o.spread ?? 1;
            this.vel[i * 3] = d[0] * o.speed + vx * sp * spr; this.vel[i * 3 + 1] = d[1] * o.speed + vy * sp * spr + (o.up ?? 0); this.vel[i * 3 + 2] = d[2] * o.speed + vz * sp * spr;
            this.col[i * 3] = c[0]; this.col[i * 3 + 1] = c[1]; this.col[i * 3 + 2] = c[2];
            this.maxLife[i] = this.life[i] = o.life * (0.6 + Math.random() * 0.6);
            this.size0[i] = o.size * (0.6 + Math.random() * 0.8); this.size[i] = this.size0[i];
            this.grow[i] = o.grow ?? 0; this.grav[i] = o.gravity ?? 0; this.drag[i] = o.drag ?? 1.5; this.alpha[i] = o.alpha ?? 1;
        }
    }
    update(dt) {
        for (let i = 0; i < this.max; i++) {
            if (this.life[i] <= 0) { if (this.alpha[i] !== 0) { this.alpha[i] = 0; this.size[i] = 0; } continue; }
            this.life[i] -= dt;
            const k = Math.max(0, this.life[i] / this.maxLife[i]), dr = Math.exp(-this.drag[i] * dt);
            this.vel[i * 3] *= dr; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt; this.vel[i * 3 + 2] *= dr;
            this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
            this.alpha[i] = k * k; this.size[i] = this.size0[i] * (1 + this.grow[i] * (1 - k));
        }
        const a = this.geo.attributes; a.position.needsUpdate = a.aColor.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = true;
    }
    clear() { this.life.fill(0); }
}

/** Ready-made effects used by the game. */
export class FX {
    constructor(scene) { this.add = new Particles(scene, 900, true); this.dust = new Particles(scene, 500, false); }
    setScale(h) { this.add.setScale(h); this.dust.setScale(h); }
    update(dt) { this.add.update(dt); this.dust.update(dt); }
    clear() { this.add.clear(); this.dust.clear(); }
    runDust(p) { this.dust.emit(p, 1, { color: [[0.55, 0.47, 0.4], [0.45, 0.38, 0.33]], speed: 1.2, up: 1.2, life: 0.45, size: 0.35, grow: 1.5, gravity: 2, dir: [0, 0, 1], jitter: 0.3, alpha: 0.6 }); }
    landDust(p, k = 1) { this.dust.emit(p, (10 * k) | 0, { color: [[0.6, 0.52, 0.45], [0.5, 0.43, 0.38]], speed: 3.5 * k, up: 0.8, life: 0.6, size: 0.5, grow: 2, gravity: 1, drag: 4, jitter: 0.4, alpha: 0.7 }); }
    coin(p) { this.add.emit(p, 8, { color: [[1, 0.85, 0.3], [1, 0.95, 0.6], [1, 0.7, 0.15]], speed: 4, up: 2, life: 0.4, size: 0.18, gravity: 6, drag: 2, jitter: 0.1 }); }
    jet(p) { this.add.emit(p, 3, { color: [[1, 0.75, 0.25], [1, 0.45, 0.1], [1, 0.25, 0.05]], speed: 2, dir: [0, -3, 1.5], spread: 0.6, life: 0.35, size: 0.45, grow: 1.2, drag: 1, jitter: 0.15 }); this.dust.emit(p, 1, { color: [0.35, 0.33, 0.35], speed: 1, dir: [0, -1, 2], life: 0.9, size: 0.6, grow: 3, jitter: 0.2, alpha: 0.35 }); }
    crash(p) {
        this.add.emit(p, 50, { color: [[1, 0.9, 0.5], [1, 0.5, 0.2], [1, 1, 1]], speed: 9, up: 3, life: 0.6, size: 0.25, gravity: 12, drag: 1.5, jitter: 0.4 });
        this.dust.emit(p, 30, { color: [[0.4, 0.36, 0.34], [0.55, 0.5, 0.46]], speed: 5, up: 1, life: 1.1, size: 0.8, grow: 2.5, gravity: -0.5, drag: 3, jitter: 0.6, alpha: 0.6 });
    }
    power(p, color) { this.add.emit(p, 36, { color, speed: 6, life: 0.6, size: 0.3, drag: 3, jitter: 0.3 }); }
    boardBreak(p) { this.add.emit(p, 40, { color: [[0.1, 0.8, 1], [0.6, 1, 1], [1, 1, 1]], speed: 8, up: 2, life: 0.6, size: 0.25, gravity: 10, drag: 1.5, jitter: 0.4 }); }
}
