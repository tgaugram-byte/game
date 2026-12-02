import * as pc from 'playcanvas';

/** Surface of revolution around Y. profile: [radius, y] from bottom to top. */
export function latheMesh(device: pc.GraphicsDevice, profile: [number, number][], seg = 28): pc.Mesh {
    const p: number[] = [], n: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i < profile.length; i++) {
        const prev = profile[Math.max(0, i - 1)], next = profile[Math.min(profile.length - 1, i + 1)];
        const dr = next[0] - prev[0], dy = next[1] - prev[1];
        const l = Math.hypot(dr, dy) || 1;
        const nr = dy / l, ny = -dr / l;
        for (let j = 0; j <= seg; j++) {
            const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
            p.push(profile[i][0] * c, profile[i][1], profile[i][0] * s);
            n.push(nr * c, ny, nr * s);
            uv.push(j / seg, i / (profile.length - 1));
        }
    }
    for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < seg; j++) {
        const a = i * (seg + 1) + j, b = a + seg + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const m = new pc.Mesh(device);
    m.setPositions(p); m.setNormals(n); m.setUvs(0, uv); m.setIndices(idx);
    m.update(pc.PRIMITIVE_TRIANGLES);
    return m;
}

function mat(diffuse: [number, number, number], opts: { gloss?: number; metal?: boolean; emissive?: [number, number, number]; ei?: number; twoSided?: boolean } = {}) {
    const m = new pc.StandardMaterial();
    m.diffuse = new pc.Color(...diffuse);
    m.useMetalness = true; m.metalness = opts.metal ? 1 : 0; m.gloss = opts.gloss ?? 0.4;
    if (opts.emissive) { m.emissive = new pc.Color(...opts.emissive); m.emissiveIntensity = opts.ei ?? 1; }
    if (opts.twoSided) m.cull = pc.CULLFACE_NONE;
    m.update();
    return m;
}

function part(device: pc.GraphicsDevice, parent: pc.Entity, profile: [number, number][], material: pc.Material, y = 0) {
    const e = new pc.Entity('part');
    e.addComponent('render', { meshInstances: [new pc.MeshInstance(latheMesh(device, profile), material)], castShadows: false, receiveShadows: true });
    e.setLocalPosition(0, y, 0);
    parent.addChild(e);
    return e;
}

export type LampKind = 'table' | 'floor' | 'pendant' | 'bare';

/**
 * Builds a lamp fixture at `base` (the surface it stands on, or the ceiling for pendants).
 * Returns the fixture entity and where the light source (bulb) sits.
 */
export function buildLamp(app: pc.AppBase, kind: LampKind, base: pc.Vec3, color: [number, number, number]) {
    const d = app.graphicsDevice;
    const root = new pc.Entity('lamp_fixture');
    root.setPosition(base);
    app.root.addChild(root);
    const fabric = mat([0.82, 0.72, 0.56], { gloss: 0.15, emissive: [color[0], color[1] * 0.75, color[2] * 0.5], ei: 0.45, twoSided: true });
    const brass = mat([0.62, 0.46, 0.22], { metal: true, gloss: 0.62 });
    const ceramic = mat([0.36, 0.13, 0.1], { gloss: 0.78 });
    const cord = mat([0.08, 0.07, 0.06], { gloss: 0.3 });
    let bulbY = 0;
    if (kind === 'table') {
        // turned ceramic body, brass neck, pleated-look fabric shade
        part(d, root, [[0.0, 0], [0.065, 0], [0.07, 0.012], [0.085, 0.06], [0.08, 0.12], [0.055, 0.17], [0.025, 0.2], [0.018, 0.215], [0.0, 0.215]], ceramic);
        part(d, root, [[0.008, 0], [0.008, 0.16]], brass, 0.21);
        part(d, root, [[0.15, 0], [0.135, 0.06], [0.115, 0.13], [0.095, 0.19]], fabric, 0.27);
        bulbY = 0.36;
    } else if (kind === 'floor') {
        part(d, root, [[0, 0], [0.15, 0], [0.155, 0.015], [0.12, 0.03], [0.02, 0.04], [0, 0.04]], brass);
        part(d, root, [[0.012, 0], [0.012, 1.32]], brass, 0.04);
        part(d, root, [[0.24, 0], [0.21, 0.1], [0.17, 0.2], [0.14, 0.27]], fabric, 1.22);
        bulbY = 1.36;
    } else if (kind === 'pendant') {
        part(d, root, [[0.005, 0], [0.005, 0.42]], cord, -0.42);
        part(d, root, [[0.24, 0], [0.2, 0.08], [0.12, 0.15], [0.05, 0.19], [0.02, 0.2]], fabric, -0.62);
        bulbY = -0.5;
    } else {
        part(d, root, [[0.004, 0], [0.004, 0.42]], cord, -0.42);
        part(d, root, [[0.0, 0], [0.018, 0.0], [0.02, 0.05], [0.0, 0.05]], brass, -0.47);
        bulbY = -0.52;
    }
    const bulbMat = mat([0, 0, 0], { emissive: [color[0], color[1] * 0.95, color[2] * 0.85], ei: 3 });
    const bulb = new pc.Entity('bulb');
    bulb.addComponent('render', { type: 'sphere', material: bulbMat, castShadows: false });
    bulb.setLocalScale(0.055, 0.075, 0.055);
    bulb.setLocalPosition(0, bulbY, 0);
    root.addChild(bulb);
    return { root, lightPos: new pc.Vec3(base.x, base.y + bulbY, base.z), bulbMat, shadeMat: fabric };
}
