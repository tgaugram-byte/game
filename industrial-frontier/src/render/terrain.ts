import * as THREE from 'three';
import type { World } from '../sim/world';
import { CHUNK } from '../data/defs';
import { hash2 } from '../core/noise';
import { tex, nature, NatureKit } from './models';

/**
 * Terrain: one mesh per 16×16 chunk. Each vertex carries splat weights for four photo-scanned
 * ground textures (grass, dirt, rock, sand — CC0 ambientCG), a tint (forest, swamp, snow, ash)
 * and a lava mask. The fragment shader samples the textures in world space at two scales to
 * hide tiling and blends them; lava glows (feeds the bloom). Water tiles sink below the water plane.
 * Trees, rocks and ore lumps are InstancedMeshes per chunk.
 */
// [grass, dirt, rock, sand], tint, lava
const SPLAT: [number[], number[], number][] = [
    [[1, 0, 0, 0], [1, 1, 1], 0],                 // grass
    [[0, 0.1, 0, 0.9], [1.08, 1.0, 0.92], 0],      // desert
    [[0.75, 0.25, 0, 0], [0.72, 0.85, 0.7], 0],    // forest
    [[0, 0.3, 0.7, 0], [1, 1, 1], 0],              // rock
    [[0.4, 0.6, 0, 0], [0.55, 0.62, 0.45], 0],     // swamp
    [[0, 0.15, 0.85, 0], [0.34, 0.31, 0.32], 0],   // volcanic
    [[0, 0, 0.15, 0.85], [2.3, 2.4, 2.55], 0],     // snow (sand tinted white)
    [[0, 0.8, 0.2, 0], [0.55, 0.55, 0.5], 0],      // water bed
    [[0, 0.8, 0.2, 0], [0.4, 0.42, 0.4], 0],       // deep water bed
    [[0, 0, 1, 0], [0.45, 0.25, 0.18], 1]          // lava
];

let mat: THREE.MeshStandardMaterial | null = null;
export function terrainMaterial() {
    if (mat) return mat;
    const g = tex('grass_color', true), d = tex('dirt_color', true), r = tex('rock_color', true), s = tex('sand_color', true);
    const n = tex('grass_normal', false);
    mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0, normalMap: n, normalScale: new THREE.Vector2(0.9, 0.9) });
    mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, { tG: { value: g }, tD: { value: d }, tR: { value: r }, tS: { value: s } });
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aSplat; attribute vec3 aTint; attribute float aLava;\nvarying vec4 vSplat; varying vec3 vTint; varying float vLava; varying vec2 vWXZ;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vTint = aTint; vLava = aLava; vWXZ = (modelMatrix * vec4(position, 1.0)).xz;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform sampler2D tG; uniform sampler2D tD; uniform sampler2D tR; uniform sampler2D tS;\nvarying vec4 vSplat; varying vec3 vTint; varying float vLava; varying vec2 vWXZ;\nvec3 tri(sampler2D t, float k) { return mix(texture2D(t, vWXZ * k).rgb, texture2D(t, vWXZ * k * 0.23 + 0.37).rgb, 0.35); }')
            .replace('#include <map_fragment>', `
                vec4 w = vSplat / max(0.001, vSplat.x + vSplat.y + vSplat.z + vSplat.w);
                vec3 tc = tri(tG, 0.33) * w.x + tri(tD, 0.3) * w.y + tri(tR, 0.22) * w.z + tri(tS, 0.3) * w.w;
                diffuseColor.rgb *= tc * vTint;`)
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.32, 0.05) * vLava * 2.5;');
    };
    return mat;
}

export interface ChunkMesh { group: THREE.Group; geo: THREE.BufferGeometry; inst: THREE.InstancedMesh[] }

export function buildChunk(w: World, cx: number, cy: number, rockMat: THREE.Material): ChunkMesh {
    const N = CHUNK + 1, seed = w.seed;
    const pos = new Float32Array(N * N * 3), splat = new Float32Array(N * N * 4), tint = new Float32Array(N * N * 3), lava = new Float32Array(N * N), uv = new Float32Array(N * N * 2);
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i, wx = x0 + i, wy = y0 + j;
        let water = 0, deep = 0, sp = [0, 0, 0, 0], ti = [0, 0, 0], lv = 0, ore = 0;
        for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
            const t = w.tile(wx + dx, wy + dy), S = SPLAT[t.g];
            if (t.g === 7 || t.g === 8) water++; if (t.g === 8) deep++;
            for (let q = 0; q < 4; q++) sp[q] += S[0][q]; for (let q = 0; q < 3; q++) ti[q] += S[1][q]; lv += S[2];
            if (t.ore && t.amount > 0) ore++;
        }
        sp[1] += ore * 0.5;   // bare earth under deposits
        const n = hash2(wx, wy, seed);
        const y = water === 4 ? (deep >= 2 ? -1.1 : -0.75) : water >= 2 ? -0.38 : water === 1 ? -0.1 : lv > 2 ? -0.12 : n * 0.07;
        pos.set([wx, y, wy], k * 3); splat.set(sp.map(v => v / 4 + 0.0001), k * 4);
        const shade = 0.9 + n * 0.2; tint.set(ti.map(v => v / 4 * shade), k * 3); lava[k] = lv / 4; uv.set([wx * 0.33, wy * 0.33], k * 2);
    }
    const idx: number[] = [];
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splat, 4)); geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 3)); geo.setAttribute('aLava', new THREE.BufferAttribute(lava, 1));
    geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, terrainMaterial()); mesh.receiveShadow = true;
    const group = new THREE.Group(); group.add(mesh);

    // ------------------------------------------------------------ instances: trees, rocks, ores
    const kits = nature(rockMat), lists = new Map<string, THREE.Matrix4[]>();
    const push = (kit: string, x: number, y: number, z: number, s: number, ry: number, rx = 0) => { let l = lists.get(kit); if (!l) { l = []; lists.set(kit, l); } l.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(s, s * (kit.startsWith('tree') ? 1.1 : 0.8), s))); };
    const c = w.chunk(cx, cy);
    for (let i = 0; i < CHUNK * CHUNK; i++) {
        const tx = i % CHUNK, ty = Math.floor(i / CHUNK), wx = x0 + tx, wy = y0 + ty, h = hash2(wx * 3, wy * 7, seed), h2 = hash2(wy, wx * 5, seed + 1);
        const d = c.decor[i];
        if (d) {
            const kit = d === 1 ? (h < 0.62 ? 'tree1' : 'tree1b') : d === 2 ? 'rock' : 'tree' + d;
            const range = kits[kit][0].scale; push(kit, wx + 0.3 + h2 * 0.4, 0, wy + 0.3 + h * 0.4, range[0] + h * (range[1] - range[0]), h2 * 6.28);
            if (d === 1 && h2 > 0.55) push(h < 0.5 ? 'tree1' : 'tree1b', wx + 0.75, 0, wy + 0.2 + h2 * 0.3, 0.7 + h2 * 0.4, h * 6);
        }
        const o = c.ore[i];
        if (o && c.amount[i] > 0) {
            if (o === 6) push('ore6', wx + 0.5, 0.02, wy + 0.5, 0.8 + h * 0.5, h2 * 6);
            else { const n = Math.min(6, 2 + Math.floor(c.amount[i] / 300)); for (let q = 0; q < n; q++) { const a = hash2(wx + q * 13, wy - q * 7, seed + 9), b = hash2(wy + q * 17, wx + q, seed + 4); push('ore' + o, wx + 0.15 + a * 0.7, 0.04, wy + 0.15 + b * 0.7, 0.8 + a * 0.9, b * 6.28, a * 3); } }
        }
    }
    const inst: THREE.InstancedMesh[] = [];
    for (const [kit, mats] of lists) for (const part of kits[kit] as NatureKit[]) {
        const im = new THREE.InstancedMesh(part.geo, part.mat, mats.length);
        mats.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = !kit.startsWith('ore'); im.receiveShadow = true;
        im.computeBoundingSphere(); group.add(im); inst.push(im);
    }
    return { group, geo, inst };
}
