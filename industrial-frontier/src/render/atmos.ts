import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';
import { tex } from './models';

/**
 * Atmosphere: drifting volumetric-looking clouds, a ring of hazy mountains on the horizon,
 * a lens flare on the sun, floating dust/pollen motes, and two screen passes:
 *  - GodRays: radial light-shaft blur from the sun's screen position over bright sky pixels;
 *  - TiltShift: mild depth-of-field (top/bottom of the screen softly blurred, miniature look).
 */
function cloudTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d')!;
    for (let i = 0; i < 40; i++) { const x = 40 + Math.random() * 176, y = 40 + Math.random() * 50, r = 18 + Math.random() * 30; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function flareTex(kind: 'sun' | 'ring' | 'hex') {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    if (kind === 'sun') { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.15, 'rgba(255,220,160,.8)'); gr.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
    else if (kind === 'ring') { g.strokeStyle = 'rgba(255,200,140,.35)'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke(); }
    else { g.fillStyle = 'rgba(160,200,255,.25)'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); } g.fill(); }
    return new THREE.CanvasTexture(c);
}

export class Atmosphere {
    clouds: THREE.Sprite[] = []; mountains = new THREE.Group(); dust: THREE.Points; sunLight: THREE.PointLight;
    godrays: ShaderPass; tilt: ShaderPass;
    constructor(scene: THREE.Scene) {
        const ct = cloudTex();
        for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, opacity: 0.75, fog: false })); s.scale.set(90 + Math.random() * 80, 30 + Math.random() * 20, 1); s.userData.o = new THREE.Vector3((Math.random() - 0.5) * 900, 70 + Math.random() * 40, (Math.random() - 0.5) * 900); s.renderOrder = -1; scene.add(s); this.clouds.push(s); }
        // hazy mountain silhouettes on the horizon (fog-free, tinted by the sky)
        const rock = new THREE.MeshStandardMaterial({ map: tex('rock_color', true, 6), color: '#8a7a8a', roughness: 1, fog: false, flatShading: true });
        for (let i = 0; i < 28; i++) {
            const a = i / 28 * Math.PI * 2 + Math.random() * 0.1, r = 420 + Math.random() * 60, h = 40 + Math.random() * 70, w = 60 + Math.random() * 60;
            const g = new THREE.ConeGeometry(w, h, 9, 4); const p = g.attributes.position as THREE.BufferAttribute;
            for (let k = 0; k < p.count; k++) { const y = p.getY(k); if (y < h / 2 - 1) { p.setX(k, p.getX(k) * (0.8 + Math.random() * 0.4)); p.setZ(k, p.getZ(k) * (0.8 + Math.random() * 0.4)); p.setY(k, y + (Math.random() - 0.5) * h * 0.12); } }
            g.computeVertexNormals(); const m = new THREE.Mesh(g, rock); m.position.set(Math.cos(a) * r, h / 2 - 8, Math.sin(a) * r); this.mountains.add(m);
        }
        scene.add(this.mountains);
        // dust & pollen motes catching the light
        const N = 500, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) pos.set([(Math.random() - 0.5) * 80, Math.random() * 10, (Math.random() - 0.5) * 80], i * 3);
        const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: new THREE.Color(2.2, 1.8, 1.2), size: 0.07, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        this.dust.frustumCulled = false; scene.add(this.dust);
        // lens flare on a light parked far along the sun direction
        this.sunLight = new THREE.PointLight('#ffffff', 0, 1); const lf = new Lensflare();
        lf.addElement(new LensflareElement(flareTex('sun'), 420, 0, new THREE.Color(1, 0.85, 0.6)));
        lf.addElement(new LensflareElement(flareTex('hex'), 60, 0.5)); lf.addElement(new LensflareElement(flareTex('ring'), 90, 0.7)); lf.addElement(new LensflareElement(flareTex('hex'), 40, 0.9));
        this.sunLight.add(lf); scene.add(this.sunLight);
        this.godrays = new ShaderPass({
            uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector2(0.5, 0.5) }, strength: { value: 0.0 }, tint: { value: new THREE.Color(1, 0.75, 0.45) } },
            vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 sun; uniform float strength; uniform vec3 tint; varying vec2 vUv;
                void main(){
                    vec4 base = texture2D(tDiffuse, vUv);
                    if (strength <= 0.001) { gl_FragColor = base; return; }
                    vec2 d = (vUv - sun) / 48.0 * 0.85; vec2 uv = vUv; float decay = 1.0; vec3 acc = vec3(0.0);
                    for (int i = 0; i < 48; i++) { uv -= d; vec3 c = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb; float l = max(0.0, dot(c, vec3(0.3, 0.59, 0.11)) - 0.9); acc += c * l * decay; decay *= 0.955; }
                    gl_FragColor = vec4(base.rgb + acc * tint * strength / 48.0, base.a);
                }`
        });
        this.tilt = new ShaderPass({
            uniforms: { tDiffuse: { value: null }, amount: { value: 1.0 }, res: { value: new THREE.Vector2(1, 1) } },
            vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `uniform sampler2D tDiffuse; uniform float amount; uniform vec2 res; varying vec2 vUv;
                void main(){
                    float b = smoothstep(0.22, 0.5, abs(vUv.y - 0.55)) * amount * 2.2;
                    if (b < 0.05) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
                    vec3 c = vec3(0.0); float w = 0.0;
                    for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { float k = 1.0 / (1.0 + float(x * x + y * y)); c += texture2D(tDiffuse, vUv + vec2(float(x), float(y)) * b / res).rgb * k; w += k; }
                    gl_FragColor = vec4(c / w, 1.0);
                }`
        });
    }
    update(t: number, cam: THREE.Camera, target: THREE.Vector3, sunDir: THREE.Vector3, day: number, size: THREE.Vector2) {
        for (const c of this.clouds) { const o = c.userData.o as THREE.Vector3; const x = ((o.x + t * 3 - target.x) % 900 + 1350) % 900 - 450; c.position.set(target.x + x, o.y, target.z + o.z); (c.material as THREE.SpriteMaterial).color.setRGB(0.45 + 0.6 * day, 0.4 + 0.5 * day, 0.42 + 0.4 * day); }
        this.mountains.position.set(target.x, 0, target.z);
        const tint = new THREE.Color('#2a2440').lerp(new THREE.Color('#b08a8a'), day); (this.mountains.children[0] as THREE.Mesh).material && ((this.mountains.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).color.copy(tint);
        this.dust.position.set(target.x, 0, target.z); this.dust.rotation.y = t * 0.01; (this.dust.material as THREE.PointsMaterial).opacity = 0.25 + 0.5 * day;
        this.sunLight.position.copy(cam.position).addScaledVector(sunDir, 500); this.sunLight.visible = sunDir.y > -0.02;
        // god-ray strength: strongest when the sun is low and on screen
        const sp = this.sunLight.position.clone().project(cam); const on = sp.z < 1 && Math.abs(sp.x) < 1.6 && Math.abs(sp.y) < 1.6;
        this.godrays.uniforms.sun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); this.godrays.uniforms.strength.value = on && sunDir.y > 0 ? 1.4 * Math.max(0, 1 - sunDir.y * 1.5) : 0;
        this.tilt.uniforms.res.value.copy(size);
    }
}
