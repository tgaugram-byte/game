import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import * as THREE from 'three';
/** VHS camcorder look: barrel distortion, chromatic aberration, scanlines, tape noise, tracking wobble, vignette. Strength rises as sanity falls. */
export const VHS = () => new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, insanity: { value: 0 }, hurt: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time, insanity, hurt; uniform vec2 res; varying vec2 vUv;
        float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        void main(){
            vec2 uv = vUv - 0.5; float r2 = dot(uv, uv); uv *= 1.0 + r2 * (0.08 + insanity * 0.15); uv += 0.5;
            float wob = sin(uv.y * 40.0 + time * 3.0) * 0.0008 + (rnd(vec2(floor(time * 8.0), floor(uv.y * 60.0))) - 0.5) * 0.004 * (0.3 + insanity * 2.0) * step(0.97 - insanity * 0.2, rnd(vec2(floor(time * 4.0), 1.0)));
            uv.x += wob;
            float ca = 0.0015 + insanity * 0.006 + hurt * 0.01;
            vec3 c = vec3(texture2D(tDiffuse, uv + vec2(ca, 0.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - vec2(ca, 0.0)).b);
            c *= 0.92 + 0.08 * sin(uv.y * res.y * 1.6);
            c += (rnd(uv * res + time) - 0.5) * (0.06 + insanity * 0.12);
            float l = dot(c, vec3(0.3,0.59,0.11)); c = mix(c, vec3(l), insanity * 0.5); c = mix(c, vec3(l * 1.2, l * 0.2, l * 0.2), hurt * 0.6);
            c *= 1.0 - r2 * 1.4; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) c = vec3(0.0);
            gl_FragColor = vec4(c, 1.0);
        }`
});
