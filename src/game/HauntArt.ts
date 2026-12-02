import * as pc from 'playcanvas';
import type { PropSystem } from '../world/Props';
import type { LevelId } from '../level/LevelData';

type V3 = [number, number, number];

/**
 * Procedural art for the haunting: Ida's figure, the peeking face, the hand under the bed,
 * and canvas-drawn decals (writing, handprints, tally marks, drawings, photos, stains).
 * Everything is generated at runtime: no extra downloads, crisp at any resolution.
 */
export class HauntArt {
    private M: Record<string, pc.StandardMaterial> = {};
    private black: pc.StandardMaterial;
    private texCache = new Map<string, pc.Texture>();

    constructor(private app: pc.AppBase) {
        const m = (c: V3, gloss: number, em: V3 = [0, 0, 0], ei = 1) => {
            const x = new pc.StandardMaterial(); x.diffuse = new pc.Color(...c); x.gloss = gloss; x.useMetalness = true; x.metalness = 0;
            x.emissive = new pc.Color(...em); x.emissiveIntensity = ei; x.update(); return x;
        };
        // a faint self-glow so she reads as a pale shape even outside the torch beam
        this.M.skin = m([0.74, 0.74, 0.7], 0.35, [0.05, 0.055, 0.06]);
        this.M.dirt = m([0.36, 0.33, 0.3], 0.2, [0.02, 0.02, 0.02]);
        this.M.gown = m([0.62, 0.6, 0.55], 0.12, [0.03, 0.03, 0.03]);
        this.M.hair = m([0.012, 0.011, 0.012], 0.55);
        this.M.void = m([0, 0, 0], 0);
        this.M.pin = m([0, 0, 0], 0.9, [0.9, 0.9, 0.85], 2);
        this.M.blood = m([0.22, 0.015, 0.015], 0.7);
        this.black = m([0.004, 0.004, 0.005], 0.05);
    }

    private shape(parent: pc.Entity, type: 'box' | 'capsule' | 'cone' | 'cylinder' | 'plane' | 'sphere' | 'torus', mat: pc.Material, sc: V3, at: V3 = [0, 0, 0], rot?: V3) {
        const e = new pc.Entity(type); e.addComponent('render', { type, material: mat, castShadows: true, receiveShadows: false });
        e.setLocalScale(...sc); e.setLocalPosition(...at); if (rot) e.setLocalEulerAngles(...rot); parent.addChild(e); return e;
    }

    /** Pale gaunt head: black eye hollows with pin-point pupils, mouth hanging open, bloody tears, long wet hair. */
    private head(parent: pc.Entity, shade: boolean) {
        const M = shade ? { skin: this.black, void: this.black, pin: this.black, blood: this.black, hair: this.black } : this.M;
        const h = new pc.Entity('head'); parent.addChild(h);
        this.shape(h, 'sphere', M.skin, [0.155, 0.215, 0.17], [0, 0.1, 0]);
        for (const sx of [-1, 1]) {
            this.shape(h, 'sphere', M.void, [0.045, 0.036, 0.03], [sx * 0.034, 0.125, 0.074]);
            this.shape(h, 'sphere', M.pin, [0.0065, 0.0065, 0.004], [sx * 0.034, 0.124, 0.088]);
            this.shape(h, 'box', M.blood, [0.007, 0.085, 0.004], [sx * 0.036, 0.072, 0.081], [0, 0, sx * 4]);
        }
        this.shape(h, 'sphere', M.void, [0.034, 0.088, 0.022], [0, 0.03, 0.074]);
        this.shape(h, 'sphere', M.hair, [0.172, 0.2, 0.18], [0, 0.138, -0.014]);
        // strands all around, a few hanging in front of the face
        for (let i = 0; i < 26; i++) {
            const a = (i / 26) * Math.PI * 2, x = Math.sin(a) * 0.088, z = Math.cos(a) * 0.088;
            if (z > 0.05 && Math.abs(x) < 0.03 && i % 2 === 0) continue;
            const len = 0.5 + ((i * 37) % 11) / 60;
            this.shape(h, 'box', M.hair, [0.03, len, 0.012], [x, 0.2 - len / 2, z * 0.98], [z > 0 ? -4 : 6, a * 57.3, ((i * 13) % 7) - 3]);
        }
        return h;
    }

    private hand(parent: pc.Entity, mat: pc.Material, flatOnFloor = false) {
        const h = new pc.Entity('hand'); parent.addChild(h);
        if (flatOnFloor) {
            this.shape(h, 'box', mat, [0.075, 0.018, 0.085], [0, 0, 0.03]);
            for (let f = 0; f < 4; f++) this.shape(h, 'capsule', mat, [0.012, 0.085, 0.012], [-0.027 + f * 0.018, 0.0, 0.15 + (f === 1 || f === 2 ? 0.01 : 0)], [90, 0, (f - 1.5) * 4]);
            this.shape(h, 'capsule', mat, [0.013, 0.05, 0.013], [0.05, 0, 0.06], [90, 0, -40]);
        } else {
            this.shape(h, 'box', mat, [0.055, 0.085, 0.022], [0, -0.04, 0]);
            for (let f = 0; f < 4; f++) this.shape(h, 'capsule', mat, [0.0095, 0.085, 0.0095], [-0.02 + f * 0.0135, -0.15 - (f === 1 || f === 2 ? 0.012 : 0), 0.004], [8, 0, 0]);
        }
        return h;
    }

    /** Ida: a thin girl in a long, dirty nightgown. Too-long arms, head tilted. shade = a black silhouette. */
    girl(shade: boolean) {
        const S = shade ? this.black : this.M.skin, G = shade ? this.black : this.M.gown, D = shade ? this.black : this.M.dirt;
        const root = new pc.Entity(shade ? 'shade' : 'ida');
        for (const sx of [-1, 1]) {
            this.shape(root, 'capsule', S, [0.05, 0.16, 0.05], [sx * 0.06, 0.17, 0.0]);
            this.shape(root, 'box', D, [0.06, 0.03, 0.15], [sx * 0.06, 0.015, 0.04]);
        }
        this.shape(root, 'cone', G, [0.46, 1.02, 0.34], [0, 0.64, 0]);
        this.shape(root, 'capsule', G, [0.3, 0.22, 0.2], [0, 1.04, 0]);
        this.shape(root, 'cylinder', S, [0.05, 0.12, 0.05], [0, 1.22, 0.01]);
        const neck = new pc.Entity('neck'); neck.setLocalPosition(0, 1.25, 0.01); root.addChild(neck);
        this.head(neck, shade);
        for (const sx of [-1, 1]) {
            const sh = new pc.Entity(sx < 0 ? 'armL' : 'armR'); sh.setLocalPosition(sx * 0.165, 1.13, 0); root.addChild(sh);
            this.shape(sh, 'capsule', sx < 0 ? S : S, [0.042, 0.36, 0.042], [0, -0.35, 0]);
            const hd = this.hand(sh, S); hd.setLocalPosition(0, -0.7, 0.01);
            this.shape(sh, 'capsule', G, [0.08, 0.1, 0.08], [0, -0.05, 0]); // sleeve
        }
        return root;
    }

    /** Just a head and one hand gripping the door jamb: what leans out of the doorway. */
    peekingFace() {
        const root = new pc.Entity('peek');
        const neck = new pc.Entity('neck'); root.addChild(neck); neck.setLocalPosition(0, -0.1, 0);
        this.head(neck, false);
        const hd = this.hand(root, this.M.skin); hd.setLocalPosition(0.12, 0.12, 0.06); hd.setLocalEulerAngles(0, 0, 180);
        return root;
    }

    /** Forearm and hand that slide along the floor out from under a bed. Local +Z = reaching direction. */
    reachingHand() {
        const root = new pc.Entity('bed_hand');
        this.shape(root, 'capsule', this.M.skin, [0.05, 0.35, 0.05], [0, 0.0, -0.32], [90, 0, 0]);
        const h = this.hand(root, this.M.skin, true); h.setLocalPosition(0, 0, 0.02);
        this.shape(root, 'capsule', this.M.gown, [0.08, 0.15, 0.08], [0, 0, -0.62], [90, 0, 0]);
        return root;
    }

    /** Two pin-point eyes floating in the dark (glow without lighting the room). */
    eyes() {
        const root = new pc.Entity('eyes');
        const m = new pc.StandardMaterial(); m.diffuse = new pc.Color(0, 0, 0); m.emissive = new pc.Color(1, 0.86, 0.62); m.emissiveIntensity = 3; m.update();
        for (const sx of [-1, 1]) this.shape(root, 'sphere', m, [0.014, 0.011, 0.01], [sx * 0.034, 0, 0]);
        return root;
    }

    /** Rope from the ceiling for the hanging figure. */
    rope() {
        const root = new pc.Entity('rope');
        const m = new pc.StandardMaterial(); m.diffuse = new pc.Color(0.28, 0.22, 0.15); m.gloss = 0.1; m.update();
        this.shape(root, 'cylinder', m, [0.018, 1, 0.018], [0, 0.5, 0]);
        this.shape(root, 'torus', m, [0.09, 0.05, 0.09], [0, 0, 0]);
        return root;
    }

    /** Small idle motion: breathing sway, twitching head, slow finger curl. fast = running shade. */
    animate(e: pc.Entity, t: number, fast = false) {
        const neck = e.findByName('neck') as pc.Entity | null;
        if (neck) {
            const tw = Math.sin(t * 23) > 0.97 ? 9 : 0; // the occasional jerk of the head
            neck.setLocalEulerAngles(4 + Math.sin(t * 0.7) * 2, Math.sin(t * 0.4) * 6 + tw, 16 + Math.sin(t * 0.9) * 3);
        }
        for (const n of ['armL', 'armR']) {
            const a = e.findByName(n) as pc.Entity | null; if (!a) continue;
            const s = n === 'armL' ? 1 : -1;
            a.setLocalEulerAngles(fast ? Math.sin(t * 9) * 35 * s : Math.sin(t * 0.8 + s) * 2, 0, s * 3);
        }
        if (e.name === 'bed_hand') { const h = e.findByName('hand') as pc.Entity | null; h?.setLocalEulerAngles(Math.sin(t * 2.2) * 8, 0, 0); }
    }

    // ------------------------------------------------------------------ decals
    private tex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
        const k = key; const hit = this.texCache.get(k); if (hit) return hit;
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d')!; draw(g);
        const t = new pc.Texture(this.app.graphicsDevice, { width: w, height: h, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, anisotropy: 4, name: 'haunt_' + key });
        t.setSource(cv); this.texCache.set(k, t); return t;
    }

    private material(tex: pc.Texture, gloss: number) {
        const m = new pc.StandardMaterial();
        m.diffuseMap = tex; m.opacityMap = tex; m.opacityMapChannel = 'a'; m.blendType = pc.BLEND_NORMAL; m.depthWrite = false;
        m.gloss = gloss; m.useMetalness = true; m.metalness = 0; m.update();
        return m;
    }

    /** Decal on a wall at p, facing along `out`. */
    wallDecal(tex: pc.Texture, p: pc.Vec3, out: pc.Vec3, w: number, h: number, level: LevelId, props: PropSystem, gloss = 0.35) {
        const holder = new pc.Entity('decal');
        holder.setPosition(p); holder.lookAt(p.clone().sub(out)); // -Z into the wall, +Z towards the viewer
        const q = new pc.Entity('decal_plane');
        q.addComponent('render', { type: 'plane', material: this.material(tex, gloss), castShadows: false, receiveShadows: true });
        q.setLocalEulerAngles(90, 0, 0); q.setLocalScale(w, 1, h);
        holder.addChild(q); this.app.root.addChild(holder);
        props.byLevel[level].push(holder);
        return holder;
    }

    floorDecal(kind: string, p: pc.Vec3, yaw: number, w: number, l: number, mirror: boolean, level: LevelId, props: PropSystem) {
        const tex = kind.startsWith('foot') ? this.footTex(kind === 'foot_blood') : kind === 'drag' ? this.dragTex() : this.stainTex();
        const e = new pc.Entity('floor_decal');
        e.addComponent('render', { type: 'plane', material: this.material(tex, kind === 'foot_wet' ? 0.85 : 0.55), castShadows: false, receiveShadows: true });
        e.setPosition(p.x, p.y + 0.008 + Math.random() * 0.002, p.z); e.setEulerAngles(0, yaw + 180, 0); e.setLocalScale(mirror ? -w : w, 1, l);
        // a negative scale flips winding; keep both faces visible for mirrored prints
        if (mirror) (e.render!.meshInstances[0].material as pc.StandardMaterial).cull = pc.CULLFACE_NONE, (e.render!.meshInstances[0].material as pc.StandardMaterial).update();
        this.app.root.addChild(e); props.byLevel[level].push(e);
        return e;
    }

    // ------------------------------------------------------------------ canvas art
    writingTex(text: string, style: 'blood' | 'scratch' = 'blood') {
        return this.tex('w_' + style + text, 1024, 512, g => {
            const words = text.split(' '); const lines: string[] = [];
            let cur = ''; for (const w of words) { if ((cur + ' ' + w).trim().length > 11 && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } lines.push(cur);
            const size = Math.min(150, 900 / Math.max(...lines.map(l => l.length)) * 1.6, 420 / lines.length);
            g.textBaseline = 'middle'; g.textAlign = 'center';
            lines.forEach((ln, li) => {
                const y = 256 + (li - (lines.length - 1) / 2) * size * 1.05;
                const total = ln.length * size * 0.62; let x = 512 - total / 2 + size * 0.31;
                for (const ch of ln) {
                    g.save(); g.translate(x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 10); g.rotate((Math.random() - 0.5) * 0.18);
                    g.font = `${style === 'scratch' ? '' : 'bold '}${size * (0.9 + Math.random() * 0.2)}px Georgia, "Times New Roman", serif`;
                    if (style === 'blood') {
                        g.fillStyle = 'rgba(70,6,4,0.92)'; g.fillText(ch, 0, 0);
                        g.fillStyle = 'rgba(120,14,8,0.55)'; g.fillText(ch, -2, -2);
                        // drips
                        if (Math.random() < 0.45) { g.fillStyle = 'rgba(70,6,4,0.85)'; const dl = 20 + Math.random() * 90; g.fillRect(-2 + (Math.random() - 0.5) * size * 0.4, size * 0.3, 3 + Math.random() * 3, dl); g.beginPath(); g.arc(0, size * 0.3 + dl, 4, 0, 7); g.fill(); }
                    } else {
                        g.strokeStyle = 'rgba(20,14,10,0.85)'; g.lineWidth = 2; g.strokeText(ch, 0, 0);
                        g.strokeStyle = 'rgba(200,190,170,0.35)'; g.lineWidth = 1; g.strokeText(ch, 1.5, 1.5);
                    }
                    g.restore(); x += size * 0.62;
                }
            });
        });
    }

    tallyTex(n: number) {
        return this.tex('tally' + n, 512, 256, g => {
            g.lineCap = 'round';
            let x = 20, y = 60;
            for (let i = 0; i < n * 5 + 3; i++) {
                const k = i % 5;
                g.strokeStyle = `rgba(25,18,12,${0.6 + Math.random() * 0.3})`; g.lineWidth = 3;
                g.beginPath();
                if (k < 4) { const xx = x + k * 14; g.moveTo(xx + (Math.random() - 0.5) * 4, y - 34); g.lineTo(xx + (Math.random() - 0.5) * 4, y + 34); }
                else { g.moveTo(x - 8, y + 26); g.lineTo(x + 52, y - 26); x += 85; if (x > 460) { x = 20; y += 95; } }
                g.stroke();
            }
        });
    }

    handTex(kind: 'child' | 'adult') {
        return this.tex('hand' + kind, 256, 320, g => {
            const s = kind === 'child' ? 0.85 : 1;
            g.fillStyle = kind === 'child' ? 'rgba(40,30,25,0.75)' : 'rgba(85,10,6,0.85)';
            g.translate(128, 190); g.scale(s, s);
            g.beginPath(); g.ellipse(0, 20, 62, 72, 0, 0, 7); g.fill();
            for (const [x, len, a] of [[-48, 70, -0.25], [-18, 95, -0.08], [12, 100, 0.04], [40, 85, 0.16]] as const) { g.save(); g.translate(x, -30); g.rotate(a); g.beginPath(); g.ellipse(0, -len / 2, 13, len / 2, 0, 0, 7); g.fill(); g.restore(); }
            g.save(); g.translate(65, 30); g.rotate(0.9); g.beginPath(); g.ellipse(0, -30, 15, 40, 0, 0, 7); g.fill(); g.restore();
            // smudges dragged downwards
            for (let i = 0; i < 4; i++) { g.globalAlpha = 0.35; g.fillRect(-50 + i * 30, 60, 10, 40 + Math.random() * 60); }
        });
    }

    drawingTex(i: number) {
        return this.tex('draw' + i, 512, 360, g => {
            g.fillStyle = '#e9e2cf'; g.fillRect(8, 8, 496, 344);
            g.fillStyle = 'rgba(90,70,40,0.15)'; for (let k = 0; k < 30; k++) g.fillRect(Math.random() * 500, Math.random() * 350, 30, 2);
            const cray = (c: string, w = 5) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; };
            const stick = (x: number, y: number, s: number, c: string) => { cray(c); g.beginPath(); g.arc(x, y, 18 * s, 0, 7); g.moveTo(x, y + 18 * s); g.lineTo(x, y + 90 * s); g.moveTo(x - 30 * s, y + 45 * s); g.lineTo(x + 30 * s, y + 45 * s); g.moveTo(x, y + 90 * s); g.lineTo(x - 22 * s, y + 140 * s); g.moveTo(x, y + 90 * s); g.lineTo(x + 22 * s, y + 140 * s); g.stroke(); };
            // house, a small girl, and a very tall man with huge round glasses
            cray('#3d2a1a', 4); g.strokeRect(300, 150, 170, 150); g.beginPath(); g.moveTo(290, 150); g.lineTo(385, 70); g.lineTo(480, 150); g.stroke();
            if (i === 0) {
                stick(110, 170, 0.8, '#b0302a');
                stick(210, 40, 1.9, '#141414'); cray('#141414', 6); g.beginPath(); g.arc(200, 40, 10, 0, 7); g.arc(222, 40, 10, 0, 7); g.stroke();
                g.fillStyle = '#141414'; g.font = 'bold 34px Georgia'; g.fillText('ПАПА СЛУШАЕТ', 30, 335);
            } else if (i === 1) {
                stick(140, 150, 0.8, '#b0302a'); cray('#141414', 26); g.beginPath(); g.moveTo(60, 60); g.lineTo(240, 60); g.lineTo(240, 300); g.lineTo(60, 300); g.closePath(); g.stroke();
                g.fillStyle = '#141414'; g.font = 'bold 34px Georgia'; g.fillText('Я В КОМНАТЕ ТИШИНЫ', 30, 340);
            } else {
                for (let k = 0; k < 7; k++) stick(50 + k * 62, 160, 0.55, k === 6 ? '#b0302a' : '#5a5a5a');
                cray('#141414', 8); g.beginPath(); g.moveTo(40, 60); g.lineTo(470, 300); g.moveTo(470, 60); g.lineTo(40, 300); g.stroke();
                g.fillStyle = '#141414'; g.font = 'bold 30px Georgia'; g.fillText('СЕДЬМОЙ ТОЖЕ', 120, 335);
            }
        });
    }

    photoTex() {
        return this.tex('photo', 320, 400, g => {
            g.fillStyle = '#2a1d12'; g.fillRect(0, 0, 320, 400);
            g.fillStyle = '#c9b48d'; g.fillRect(22, 22, 276, 356);
            const grd = g.createLinearGradient(0, 30, 0, 370); grd.addColorStop(0, '#8f7a58'); grd.addColorStop(1, '#5d4a32'); g.fillStyle = grd; g.fillRect(34, 34, 252, 300);
            const person = (x: number, y: number, s: number) => { g.fillStyle = '#3a2c1d'; g.beginPath(); g.arc(x, y, 22 * s, 0, 7); g.fill(); g.fillRect(x - 30 * s, y + 22 * s, 60 * s, 150 * s); g.fillStyle = '#b8a07a'; g.beginPath(); g.arc(x, y + 2, 15 * s, 0, 7); g.fill(); };
            person(100, 110, 1.2); person(200, 115, 1.05); person(160, 200, 0.7);
            // the girl's face is scratched out with something sharp
            g.strokeStyle = 'rgba(240,235,220,0.9)'; g.lineWidth = 2;
            for (let k = 0; k < 40; k++) { g.beginPath(); g.moveTo(145 + Math.random() * 30, 185 + Math.random() * 30); g.lineTo(145 + Math.random() * 30, 185 + Math.random() * 30); g.stroke(); }
            g.fillStyle = '#3a2c1d'; g.font = 'italic 20px Georgia'; g.fillText('Х., М. и Ида, 1961', 70, 362);
        });
    }

    smearTex() {
        return this.tex('smear', 512, 256, g => {
            g.fillStyle = 'rgba(60,8,5,0.6)';
            for (let f = 0; f < 4; f++) { const y0 = 70 + f * 32; g.beginPath(); g.moveTo(40, y0); for (let x = 40; x < 480; x += 20) g.lineTo(x, y0 + Math.sin(x * 0.02 + f) * 8 + x * 0.05); g.lineTo(480, y0 + 30); g.lineTo(40, y0 + 14); g.fill(); }
        });
    }

    private footTex(blood: boolean) {
        return this.tex('foot' + blood, 128, 256, g => {
            g.fillStyle = blood ? 'rgba(70,6,4,0.85)' : 'rgba(12,12,14,0.55)';
            g.beginPath(); g.ellipse(64, 165, 34, 72, 0.05, 0, 7); g.fill();
            g.beginPath(); g.ellipse(64, 215, 30, 30, 0, 0, 7); g.fill();
            for (const [x, y, r] of [[42, 72, 12], [62, 64, 10], [79, 68, 9], [93, 76, 8], [104, 88, 7]] as const) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
            g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(88, 160, 14, 40, 0, 0, 7); g.fill();
        });
    }
    private stainTex() {
        return this.tex('stain', 512, 512, g => {
            for (let i = 0; i < 40; i++) {
                const x = 256 + (Math.random() - 0.5) * 260, y = 256 + (Math.random() - 0.5) * 260, r = 20 + Math.random() * 90;
                const grd = g.createRadialGradient(x, y, 0, x, y, r); grd.addColorStop(0, 'rgba(55,10,6,0.35)'); grd.addColorStop(1, 'rgba(55,10,6,0)');
                g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
            }
            g.fillStyle = 'rgba(40,6,4,0.7)'; for (let i = 0; i < 25; i++) { g.beginPath(); g.arc(256 + (Math.random() - 0.5) * 400, 256 + (Math.random() - 0.5) * 400, 2 + Math.random() * 6, 0, 7); g.fill(); }
        });
    }
    private dragTex() {
        return this.tex('drag', 128, 1024, g => {
            for (let s = 0; s < 6; s++) {
                const x = 30 + s * 13 + Math.random() * 6;
                const grd = g.createLinearGradient(0, 0, 0, 1024); grd.addColorStop(0, 'rgba(50,8,5,0)'); grd.addColorStop(0.15, 'rgba(50,8,5,0.55)'); grd.addColorStop(0.85, 'rgba(50,8,5,0.4)'); grd.addColorStop(1, 'rgba(50,8,5,0)');
                g.fillStyle = grd; g.fillRect(x, 0, 5 + Math.random() * 5, 1024);
            }
        });
    }

    /** Full-screen subliminal face used for split-second flashes at high fear. */
    screamerDataUrl() {
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const g = cv.getContext('2d')!;
        g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
        const grd = g.createRadialGradient(256, 250, 20, 256, 250, 230); grd.addColorStop(0, '#d8d4c8'); grd.addColorStop(0.55, '#8d897e'); grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd; g.beginPath(); g.ellipse(256, 250, 150, 205, 0, 0, 7); g.fill();
        g.fillStyle = '#000';
        for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(256 + sx * 58, 205, 40, 50, sx * 0.2, 0, 7); g.fill(); }
        g.fillStyle = '#fff'; for (const sx of [-1, 1]) { g.beginPath(); g.arc(256 + sx * 58, 208, 3.5, 0, 7); g.fill(); }
        g.fillStyle = '#000'; g.beginPath(); g.ellipse(256, 360, 34, 82, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(90,5,3,0.9)'; for (const sx of [-1, 1]) g.fillRect(256 + sx * 58 - 3, 250, 6, 120);
        g.fillStyle = '#050505'; for (let i = 0; i < 60; i++) { const x = 100 + Math.random() * 312; g.fillRect(x, 20 + Math.random() * 60, 6, 200 + Math.random() * 280); }
        return cv.toDataURL('image/png');
    }
}
