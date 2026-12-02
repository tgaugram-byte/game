import type { Fighter } from '../combat/fighter';
import type { FighterDef, WeaponId } from '../config/fighters';
import { POSE, Pose, lerpPose, walkPose, clonePose } from '../animations/poses';
import { WEAPONS } from '../config/weapons';

/** Minimal drawing surface so the same rig draws into Phaser Graphics (game) or Canvas2D (portraits, menus). */
export interface Pen { poly(pts: number[], color: number, alpha?: number): void; circle(x: number, y: number, r: number, color: number, alpha?: number): void; line(x1: number, y1: number, x2: number, y2: number, w: number, color: number, alpha?: number): void }
export const hex = (s: string) => parseInt(s.replace('#', ''), 16);
export function canvasPen(g: CanvasRenderingContext2D): Pen {
    const css = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
    return {
        poly(p, c, a = 1) { g.fillStyle = css(c, a); g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); },
        circle(x, y, r, c, a = 1) { g.fillStyle = css(c, a); g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); g.fill(); },
        line(x1, y1, x2, y2, w, c, a = 1) { g.strokeStyle = css(c, a); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    };
}
type Shape = { k: 'p'; pts: number[] } | { k: 'c'; x: number; y: number; r: number };
interface Chain { p: number[]; o: number[]; n: number; len: number }
const dir = (a: number): [number, number] => [Math.sin(a), -Math.cos(a)];

/** Visual state per fighter: blended pose, cloth chains, weapon trail. */
export class Rig {
    pose: Pose = clonePose(POSE.idle); trail: { a: [number, number]; b: [number, number]; t: number }[] = [];
    chains: Record<string, Chain> = {}; nun = 0; t = 0; ghost = 0;
    constructor(public d: FighterDef, public weaponId: WeaponId, public gear: string[] = []) {}
    /** Target pose from fighter state; returns blend rate per frame (never snaps). */
    target(f: Fighter): [Pose, number] {
        const s = f.state, m = f.move;
        switch (s) {
            case 'attack': {
                const ph = f.phaseName, st = f.F(m!.st, m!), ac = f.F(m!.ac, m!), rc = f.F(m!.rc, m!);
                if (ph === 'st') return [POSE[m!.pose[0]], Math.min(0.9, 2.8 / st)];
                if (ph === 'ac') return [POSE[m!.pose[1]], 0.75];
                return f.mf - st - ac < rc * 0.4 ? [POSE[m!.pose[1]], 0.3] : [f.ground ? POSE.idle : POSE.jump, Math.min(0.4, 2.5 / rc)];
            }
            case 'walk': case 'run': return [walkPose(POSE.idle, f.walkPh, s === 'run', f.vx * f.face < 0), 0.35];
            case 'idle': { const k = (Math.sin(this.t * 0.05) + 1) / 2; return [lerpPose(POSE.idle, POSE.idle2, k, { ...POSE.idle }), 0.15]; }
            case 'intro': return [lerpPose(POSE.idle, POSE.idle2, (Math.sin(this.t * 0.04) + 1) / 2, { ...POSE.idle }), 0.1];
            case 'crouch': return [POSE.crouch, 0.35];
            case 'block': case 'blockstun': return [f.blockLow ? POSE.blockLow : POSE.blockHigh, 0.5];
            case 'jump': return [f.vy > 1 ? POSE.jump : POSE.fall, 0.2];
            case 'land': return [POSE.land, 0.45];
            case 'dash': return [POSE.dash, 0.4]; case 'dodge': return [POSE.dodge, 0.4]; case 'roll': return [POSE.roll, 0.35];
            case 'hitstun': return [f.reaction === 'head' ? POSE.hitHead : f.reaction === 'leg' ? POSE.hitLeg : POSE.hitBody, 0.55];
            case 'stagger': return [POSE.stagger, 0.3];
            case 'fall': return [POSE.knock, 0.25];
            case 'down': return [POSE.down, 0.3]; case 'dead': return [POSE.dead, 0.2];
            case 'getup': return [POSE.getup, 0.18]; case 'grabbed': return [POSE.grabbed, 0.4]; case 'win': return [POSE.win, 0.1];
        }
        return [POSE.idle, 0.2];
    }
    /** Advance animation one render frame and draw. W(x,y) maps metres to screen. */
    draw(f: Fighter, body: Pen, glow: Pen, W: (x: number, y: number) => [number, number], ppm: number, light: { rim: number; dx: number; dy: number }, opts: { ghost?: boolean; alpha?: number } = {}) {
        this.t++;
        const [tp, rate] = this.target(f); lerpPose(this.pose, tp, rate, this.pose);
        this.render(this.pose, f.x, f.y, f.face, f.scale, f.ground, f.vx, body, glow, W, ppm, light, { attacking: f.state === 'attack' && f.phaseName !== 'rc', kick: !!f.move && !f.move.wpn && !f.move.cast, flash: f.hitFlash > 0, ghost: opts.ghost, alpha: opts.alpha, energy: f.energy >= 100 });
    }
    render(P: Pose, X: number, Y: number, face: number, scale: number, ground: boolean, vx: number, body: Pen, glow: Pen, W: (x: number, y: number) => [number, number], ppm: number,
        light: { rim: number; dx: number; dy: number }, o: { attacking?: boolean; kick?: boolean; flash?: boolean; ghost?: boolean; alpha?: number; energy?: boolean } = {}) {
        const d = this.d, L = d.look, h = L.height, b = L.build, s = scale;
        const TH = 0.46 * h, SH = 0.46 * h, TOR = 0.56 * h, UA = 0.3 * h, FA = 0.28 * h;
        // forward kinematics in local metres (x forward), hip at origin
        const hip: [number, number] = [0, 0];
        const add = (p: [number, number], a: number, l: number): [number, number] => { const v = dir(a); return [p[0] + v[0] * l, p[1] + v[1] * l]; };
        const neck: [number, number] = [Math.sin(P.t) * TOR, Math.cos(P.t) * TOR];
        const head: [number, number] = [neck[0] + Math.sin(P.t + P.h) * 0.17 * h, neck[1] + Math.cos(P.t + P.h) * 0.17 * h];
        const sh1: [number, number] = [neck[0] - 0.05, neck[1] - 0.05], sh2: [number, number] = [neck[0] + 0.03, neck[1] - 0.05];
        const el1 = add(sh1, P.a1, UA), ha1 = add(el1, P.a1 + P.e1, FA), el2 = add(sh2, P.a2, UA), ha2 = add(el2, P.a2 + P.e2, FA);
        const kn1 = add(hip, P.l1, TH), ft1 = add(kn1, P.l1 - P.k1, SH), kn2 = add(hip, P.l2, TH), ft2 = add(kn2, P.l2 - P.k2, SH);
        // ground solve: lowest joint touches the floor when grounded
        const pts = [hip, neck, head, el1, ha1, el2, ha2, kn1, ft1, kn2, ft2]; let minY = Infinity; for (const p of pts) minY = Math.min(minY, p[1] - (p === head ? 0.12 : 0.03));
        const hipY = ground ? -minY : Math.max(0.95 * h, -minY);
        const T = (p: [number, number]): [number, number] => W(X + face * p[0] * s, Y + (p[1] + hipY) * s);
        const shapes: Shape[] = [], back: Shape[] = [];
        const limb = (arr: Shape[], a: [number, number], c: [number, number], wa: number, wb: number) => {
            const A = T(a), B = T(c), dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
            const ra = wa * s * ppm / 2, rb = wb * s * ppm / 2, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, bulge = Math.max(ra, rb) * 1.12;
            arr.push({ k: 'p', pts: [A[0] + nx * ra, A[1] + ny * ra, mx + nx * bulge, my + ny * bulge, B[0] + nx * rb, B[1] + ny * rb, B[0] - nx * rb, B[1] - ny * rb, mx - nx * bulge * 0.9, my - ny * bulge * 0.9, A[0] - nx * ra, A[1] - ny * ra] });
            arr.push({ k: 'c', x: A[0], y: A[1], r: ra }, { k: 'c', x: B[0], y: B[1], r: rb });
        };
        const circ = (arr: Shape[], p: [number, number], r: number) => { const q = T(p); arr.push({ k: 'c', x: q[0], y: q[1], r: r * s * ppm }); };
        const poly = (arr: Shape[], loc: number[]) => { const out: number[] = []; for (let i = 0; i < loc.length; i += 2) { const q = T([loc[i], loc[i + 1]]); out.push(q[0], q[1]); } arr.push({ k: 'p', pts: out }); };
        const gl = this.gear, armor = Math.max(L.armor || 0, gl.includes('armor_shadow') ? 3 : gl.includes('armor_lamellar') ? 2 : gl.includes('armor_leather') ? 1 : 0);
        const headType = gl.includes('helmet_kabuto') ? 'helmet' : gl.includes('helmet_hood') ? 'hood' : L.head;
        const hasCape = L.cape || gl.includes('cape_crimson') || gl.includes('cape_royal');
        // cloth: cape from shoulders, scarf from head, sash from hips (verlet chains in local space with wind and inertia)
        const wind = 0.004 + Math.sin(this.t * 0.03) * 0.002, inert = -vx * 0.0012 * face;
        const chain = (key: string, anchor: [number, number], n: number, len: number, drag: number) => {
            let c = this.chains[key]; if (!c) { c = this.chains[key] = { p: [], o: [], n, len }; for (let i = 0; i < n; i++) { c.p.push(anchor[0] - i * len * 0.7, anchor[1] - i * len * 0.7); c.o.push(anchor[0] - i * len * 0.7, anchor[1] - i * len * 0.7); } }
            c.p[0] = anchor[0]; c.p[1] = anchor[1];
            for (let i = 1; i < n; i++) { const x = c.p[i * 2], y = c.p[i * 2 + 1], vx2 = (x - c.o[i * 2]) * drag, vy2 = (y - c.o[i * 2 + 1]) * drag; c.o[i * 2] = x; c.o[i * 2 + 1] = y; c.p[i * 2] = x + vx2 - wind * 0.7 + inert; c.p[i * 2 + 1] = y + vy2 - 0.006 + Math.sin(this.t * 0.15 + i) * 0.0012; }
            for (let it = 0; it < 3; it++) for (let i = 1; i < n; i++) { const ax = c.p[i * 2 - 2], ay = c.p[i * 2 - 1], bx = c.p[i * 2], by = c.p[i * 2 + 1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1e-4, k = (l - len) / l; c.p[i * 2] -= dx * k; c.p[i * 2 + 1] -= dy * k; if (i === 1 && it === 2) { c.p[2] = ax + dx * (len / l); c.p[3] = ay + dy * (len / l); } }
            return c;
        };
        const strip = (arr: Shape[], c: Chain, w0: number, w1: number) => {
            const L2: number[] = [], R2: number[] = [];
            for (let i = 0; i < c.n; i++) { const j = Math.min(c.n - 1, i + 1), k2 = Math.max(0, i - 1), dx = c.p[j * 2] - c.p[k2 * 2], dy = c.p[j * 2 + 1] - c.p[k2 * 2 + 1], l = Math.hypot(dx, dy) || 1, w = (w0 + (w1 - w0) * i / (c.n - 1)) / 2; L2.push(c.p[i * 2] - dy / l * w, c.p[i * 2 + 1] + dx / l * w); R2.unshift(c.p[i * 2] + dy / l * w, c.p[i * 2 + 1] - dx / l * w); }
            const loc = [...L2]; for (let i = 0; i < R2.length; i += 2) loc.push(R2[i], R2[i + 1]); poly(arr, loc);
        };
        if (hasCape) { const c = chain('cape', [neck[0] - 0.06, neck[1] - 0.02], 7, 0.17 * h, 0.9); strip(back, c, 0.34 * b, 0.5 * b); }
        // back limbs (slightly dimmer, behind body)
        limb(back, sh1, el1, 0.11 * b, 0.09 * b); limb(back, el1, ha1, 0.09 * b, 0.07 * b); circ(back, ha1, 0.055 * b);
        limb(back, hip, kn1, 0.17 * b, 0.12 * b); limb(back, kn1, ft1, 0.12 * b, 0.075 * b); poly(back, [ft1[0] - 0.05, ft1[1] + 0.03, ft1[0] + 0.15, ft1[1] - 0.01, ft1[0] + 0.14, ft1[1] - 0.04, ft1[0] - 0.06, ft1[1] - 0.04]);
        // torso (hips -> chest -> shoulders) + robe skirt
        const tx = Math.sin(P.t), ty = Math.cos(P.t), px = ty, py = -tx; // torso axis and perpendicular
        const at = (u: number, v: number): [number, number] => [tx * u + px * v, ty * u + py * v];
        const tor = [at(-0.04, -0.15 * b), at(0.2, -0.17 * b), at(TOR - 0.06, -0.21 * b), at(TOR, -0.07), at(TOR, 0.07), at(TOR - 0.06, 0.22 * b), at(0.25, 0.18 * b), at(-0.04, 0.15 * b)];
        poly(shapes, tor.flat());
        if (L.robe) poly(shapes, [...at(0.05, -0.17 * b), ...at(0.05, 0.17 * b), ft2[0] * 0.55 + 0.12, Math.min(kn2[1], kn1[1]) - 0.15, ft1[0] * 0.55 - 0.12, Math.min(kn2[1], kn1[1]) - 0.12]);
        if (armor >= 2) poly(shapes, [...at(TOR - 0.02, 0.24 * b), ...at(TOR + 0.06, 0.12 * b), ...at(TOR - 0.12, 0.32 * b), ...at(TOR - 0.2, 0.25 * b)]);
        // head + headwear
        circ(shapes, head, 0.115);
        const hp = (u: number, v: number): [number, number] => { const a = P.t + P.h; return [head[0] + Math.sin(a) * u + Math.cos(a) * v, head[1] + Math.cos(a) * u - Math.sin(a) * v]; };
        const hpoly = (arr: Shape[], uv: number[]) => { const loc: number[] = []; for (let i = 0; i < uv.length; i += 2) loc.push(...hp(uv[i], uv[i + 1])); poly(arr, loc); };
        switch (headType) {
            case 'hood': case 'cowl': hpoly(shapes, [0.16, -0.02, 0.1, -0.17, -0.12, -0.16, -0.2, -0.04, -0.12, 0.08, 0.05, 0.13]); break;
            case 'topknot': circ(shapes, hp(0.15, -0.04), 0.05); hpoly(shapes, [0.15, -0.04, 0.2, -0.12, 0.13, -0.08]); break;
            case 'strawhat': hpoly(shapes, [0.07, -0.34, 0.2, 0, 0.07, 0.34, 0.04, 0]); break;
            case 'spiky': for (let i = 0; i < 5; i++) hpoly(shapes, [0.08, -0.1 + i * 0.05, 0.22 - Math.abs(i - 2) * 0.03, -0.14 + i * 0.05, 0.1, -0.06 + i * 0.05]); break;
            case 'helmet': hpoly(shapes, [0.15, -0.13, 0.15, 0.13, -0.03, 0.15, -0.1, 0.12, -0.1, -0.13]); hpoly(shapes, [0.12, -0.02, 0.32, -0.16, 0.2, 0.02, 0.32, 0.18, 0.12, 0.05]); break;
            case 'horns': hpoly(shapes, [0.08, -0.06, 0.26, -0.2, 0.32, -0.08, 0.14, -0.02]); hpoly(shapes, [0.08, 0.04, 0.22, 0.14, 0.28, 0.02, 0.12, 0.0]); break;
            case 'crown': hpoly(shapes, [0.1, -0.11, 0.22, -0.12, 0.17, -0.06, 0.25, -0.02, 0.17, 0.02, 0.22, 0.08, 0.1, 0.11]); break;
            case 'mask': hpoly(shapes, [0.12, -0.1, 0.03, 0.15, -0.12, 0.1, -0.08, -0.12]); break;
        }
        if (L.scarf || gl.includes('helmet_hood')) { const c = chain('scarf', hp(0.02, -0.11), 6, 0.11, 0.86); strip(shapes, c, 0.07, 0.025); }
        if (L.sash) { const c = chain('sash', at(0.02, -0.15 * b), 5, 0.09, 0.85); strip(shapes, c, 0.06, 0.03); }
        // front leg, front arm
        limb(shapes, hip, kn2, 0.18 * b, 0.13 * b); limb(shapes, kn2, ft2, 0.13 * b, 0.08 * b); poly(shapes, [ft2[0] - 0.05, ft2[1] + 0.03, ft2[0] + 0.16, ft2[1] - 0.01, ft2[0] + 0.15, ft2[1] - 0.04, ft2[0] - 0.06, ft2[1] - 0.04]);
        if (armor >= 1) { const sp = at(TOR - 0.04, 0.2 * b); poly(shapes, [sp[0] - 0.13, sp[1] + 0.04, sp[0] + 0.12, sp[1] + 0.05, sp[0] + 0.14, sp[1] - 0.1, sp[0] - 0.1, sp[1] - 0.12]); }
        limb(shapes, sh2, el2, 0.12 * b, 0.095 * b); limb(shapes, el2, ha2, 0.095 * b, 0.075 * b); circ(shapes, ha2, (gl.includes('gloves_iron') ? 0.075 : 0.058) * b);
        // weapon
        const wid = this.weaponId, wd = WEAPONS[wid], wa = P.a2 + P.e2 + P.w, wv = dir(wa), wl = wd.length * h;
        const wpts: number[][] = []; let tip: [number, number] = ha2, base: [number, number] = ha2;
        const wpoly = (loc: number[]) => wpts.push(loc);
        const along = (u: number, v: number, from = ha2, av = wv): [number, number] => [from[0] + av[0] * u - av[1] * v, from[1] + av[1] * u + av[0] * v];
        const blade = (from: [number, number], av: [number, number], len: number, w: number, curve: number) => { const l: number[] = []; for (let i = 0; i <= 6; i++) { const u = i / 6; l.push(...along(len * u, w * (1 - u * 0.6) + curve * Math.sin(u * Math.PI), from, av)); } for (let i = 6; i >= 0; i--) { const u = i / 6; l.push(...along(len * u, -w * 0.25 + curve * Math.sin(u * Math.PI), from, av)); } wpoly(l); };
        switch (wid) {
            case 'katana': case 'greatsword': { const g = along(0.1, 0); wpoly([...along(-0.12, 0.022), ...along(0.1, 0.022), ...along(0.1, -0.022), ...along(-0.12, -0.022)]); wpoly([...along(0.09, 0.07), ...along(0.12, 0.07), ...along(0.12, -0.07), ...along(0.09, -0.07)]); blade(g, wv, wl * 0.9, wid === 'greatsword' ? 0.06 : 0.032, wid === 'katana' ? 0.035 : 0); base = g; tip = along(wl * 0.98, 0); break; }
            case 'daggers': { blade(ha2, wv, wl, 0.03, 0.01); const v1 = dir(P.a1 + P.e1 + P.w); blade(ha1, v1, wl, 0.03, 0.01); base = ha2; tip = along(wl, 0); break; }
            case 'spear': case 'staff': { const st = along(-wl * 0.35, 0); wpoly([...along(-wl * 0.35, 0.022), ...along(wl * 0.65, 0.022), ...along(wl * 0.65, -0.022), ...along(-wl * 0.35, -0.022)]); if (wid === 'spear') wpoly([...along(wl * 0.63, 0.05), ...along(wl * 0.85, 0), ...along(wl * 0.63, -0.05)]); base = st; tip = along(wl * 0.8, 0); break; }
            case 'axe': case 'hammer': { wpoly([...along(-0.15, 0.025), ...along(wl, 0.025), ...along(wl, -0.025), ...along(-0.15, -0.025)]); if (wid === 'axe') wpoly([...along(wl * 0.78, 0.02), ...along(wl * 0.7, 0.22), ...along(wl * 1.02, 0.2), ...along(wl * 0.95, 0.02)]); else wpoly([...along(wl * 0.8, 0.14), ...along(wl * 1.02, 0.14), ...along(wl * 1.02, -0.14), ...along(wl * 0.8, -0.14)]); base = ha2; tip = along(wl, 0.12); break; }
            case 'scythe': { wpoly([...along(-wl * 0.3, 0.022), ...along(wl * 0.7, 0.022), ...along(wl * 0.7, -0.022), ...along(-wl * 0.3, -0.022)]); const top = along(wl * 0.7, 0); const bv = dir(wa - 1.9); blade(top, bv, 0.75 * h, 0.08, 0.12); base = top; tip = along(0.7 * h, 0, top, bv); break; }
            case 'nunchaku': { this.nun += (wa + 1.2 - this.nun) * 0.25; const e = along(0.3, 0); wpoly([...along(0, 0.02), ...along(0.3, 0.02), ...along(0.3, -0.02), ...along(0, -0.02)]); const v2 = dir(this.nun); const e2 = along(0.06, 0, e, v2); const e3 = along(0.36, 0, e2, v2); wpoly([...along(0, 0.02, e2, v2), ...along(0.3, 0.02, e2, v2), ...along(0.3, -0.02, e2, v2), ...along(0, -0.02, e2, v2)]); base = e2; tip = e3; break; }
            case 'fists': base = el2; tip = ha2; break;
        }
        if (o.kick) { base = kn2; tip = ft2; }
        // weapon trail (glow pen, additive)
        const TB = T(base), TT = T(tip);
        if (o.attacking) this.trail.push({ a: TB, b: TT, t: 10 }); for (const q of this.trail) q.t--; this.trail = this.trail.filter(q => q.t > 0);
        // draw: rim light pass (offset toward the light), then the silhouette
        const alpha = o.alpha ?? 1, rim = light.rim, ox = light.dx * ppm * 0.022 * s, oy = light.dy * ppm * 0.022 * s;
        const bodyC = o.flash ? 0x3a3e4a : o.ghost ? 0x1a2a5a : 0x07080c, backC = o.flash ? 0x2a2e38 : o.ghost ? 0x142048 : 0x0b0c11;
        const drawSet = (arr: Shape[], c: number, a: number, dx = 0, dy = 0) => { for (const sh of arr) { if (sh.k === 'p') { const q = dx || dy ? sh.pts.map((v, i) => v + (i % 2 ? dy : dx)) : sh.pts; body.poly(q, c, a); } else body.circle(sh.x + dx, sh.y + dy, sh.r, c, a); } };
        if (!o.ghost) { drawSet(back, rim, 0.45 * alpha, ox, oy); }
        drawSet(back, backC, alpha);
        if (!o.ghost) { drawSet(shapes, rim, 0.85 * alpha, ox, oy); for (const w of wpts) body.poly(w.map((v, i) => v + 0), 0, 0); }
        drawSet(shapes, bodyC, alpha);
        // weapon: dark steel with a bright edge; energy-coloured when the ultimate is charged
        const wmapped = wpts.map(w => { const out: number[] = []; for (let i = 0; i < w.length; i += 2) out.push(...T([w[i], w[i + 1]])); return out; });
        const accent = hex(L.accent);
        for (const w of wmapped) { body.poly(w.map((v, i) => v + (i % 2 ? oy : ox) * 0.6), o.energy ? accent : 0xb8c4d4, 0.7 * alpha); body.poly(w, 0x15171d, alpha); }
        // details: armour plate seams, mask, glowing eyes
        if (armor >= 1 && !o.ghost) { const a1 = T(at(TOR * 0.75, -0.17 * b)), a2 = T(at(TOR * 0.75, 0.19 * b)), b1 = T(at(TOR * 0.45, -0.16 * b)), b2 = T(at(TOR * 0.45, 0.17 * b)); body.line(a1[0], a1[1], a2[0], a2[1], 1.4, 0x2a2f3a, alpha); if (armor >= 2) body.line(b1[0], b1[1], b2[0], b2[1], 1.4, 0x2a2f3a, alpha); }
        if (gl.includes('cape_royal') && back.length) { /* gold trim drawn as glow below */ }
        const eye = T(hp(0.02, 0.075)), eye2 = T(hp(0.02, 0.035)), ec = hex(gl.includes('mask_void') ? '#e05aff' : gl.includes('mask_oni') ? '#ff3a2a' : L.eye), er = 0.018 * s * ppm;
        glow.circle(eye[0], eye[1], er * 3.2, ec, 0.25 * alpha); glow.circle(eye[0], eye[1], er, ec, alpha); glow.circle(eye2[0], eye2[1], er * 0.8, ec, 0.7 * alpha);
        if (gl.includes('mask_oni') || gl.includes('mask_void')) { const m1 = T(hp(-0.03, 0.12)), m2 = T(hp(-0.07, 0.02)); body.line(m1[0], m1[1], m2[0], m2[1], 0.025 * s * ppm, gl.includes('mask_oni') ? 0x5a1a14 : 0x3a2a4a, alpha); }
        if (armor >= 3 && !o.ghost) { const c1 = T(at(TOR * 0.62, 0.0)); glow.circle(c1[0], c1[1], 0.03 * s * ppm, accent, 0.5 * alpha); glow.circle(c1[0], c1[1], 0.012 * s * ppm, accent, alpha); }
        if (wid === 'fists' && !o.ghost) { const q = T(ha2); glow.circle(q[0], q[1], 0.05 * s * ppm, accent, 0.25 * alpha); }
        // trail ribbon
        const tc = hex(o.kick ? L.accent : wd.trail);
        for (let i = 1; i < this.trail.length; i++) { const p0 = this.trail[i - 1], p1 = this.trail[i], a = (p1.t / 10) * 0.55 * alpha; glow.poly([p0.a[0], p0.a[1], p0.b[0], p0.b[1], p1.b[0], p1.b[1], p1.a[0], p1.a[1]], tc, a); }
        return { head: T(head), hand: T(ha2), tip: TT, chest: T(at(TOR * 0.6, 0)) };
    }
}
/** Portrait (bust) for HUD / select screens drawn into a canvas. */
export function drawPortrait(c: HTMLCanvasElement, d: FighterDef, gear: string[] = [], bg = true) {
    const g = c.getContext('2d')!, w = c.width, h = c.height; g.clearRect(0, 0, w, h);
    if (bg) { const gr = g.createRadialGradient(w * 0.55, h * 0.4, 2, w / 2, h / 2, w * 0.7); gr.addColorStop(0, d.look.accent); gr.addColorStop(0.45, shade(d.look.accent, 0.35)); gr.addColorStop(1, '#05060a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    const rig = new Rig(d, d.weapon, gear), pen = canvasPen(g), ppm = h * 0.95;
    const P = { ...POSE.idle, a2: 0.4, e2: 0.6, a1: 0.3, e1: 0.5, t: 0.05, h: 0.1, w: 1.2 };
    for (let i = 0; i < 30; i++) rig.render(P, 0, 0, 1, 1, true, 0, { poly() {}, circle() {}, line() {} }, { poly() {}, circle() {}, line() {} }, () => [0, 0], ppm, { rim: 0, dx: 0, dy: 0 });
    g.save(); g.globalCompositeOperation = 'source-over';
    rig.render(P, -0.02, -1.0 * d.look.height, 1, 1, false, 0, pen, pen, (x, y) => [w * 0.48 + x * ppm, h * 1.02 - y * ppm + h * 0.05], ppm, { rim: hex(d.look.accent), dx: 1, dy: -0.5 });
    g.restore();
}
export function shade(c: string, k: number) { const n = hex(c); const r = ((n >> 16) & 255) * k, gg = ((n >> 8) & 255) * k, b = (n & 255) * k; return `rgb(${r | 0},${gg | 0},${b | 0})`; }
