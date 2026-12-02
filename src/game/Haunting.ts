import * as pc from 'playcanvas';
import type { Physics } from '../physics/Physics';
import type { DoorSystem, Door } from '../world/Doors';
import type { AudioManager } from '../audio/AudioManager';
import type { Hud } from '../ui/Hud';
import type { PropSystem } from '../world/Props';
import type { NavGraph } from '../enemy/NavGraph';
import type { PlayerController } from '../player/PlayerController';
import type { Story } from './Story';
import type { Enemy } from '../enemy/Enemy';
import { bus } from '../core/EventBus';
import { ROOMS, LEVELS, levelOfY, roomAt, type LevelId } from '../level/LevelData';
import { HauntArt } from './HauntArt';

type V3 = [number, number, number];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const flat = (v: pc.Vec3) => { const r = new pc.Vec3(v.x, 0, v.z); const l = r.length(); return l > 1e-4 ? r.mulScalar(1 / l) : new pc.Vec3(0, 0, 1); };
const arr = (v: pc.Vec3): V3 => [v.x, v.y, v.z];

export interface HauntHooks {
    player: () => PlayerController;
    story: () => Story;
    enemy: () => Enemy | undefined;
    lamps: () => { light: pc.Entity; level: LevelId }[];
}

/** A running scripted scare. Returns false when it has finished. */
type Active = { name: string; update: (dt: number) => boolean; end?: () => void };

/**
 * The haunting: everything that is NOT Orrin but makes the house feel wrong.
 * Ida (his dead daughter) shows herself, the house reacts to the tenant, and a fear level
 * drives heartbeat, vignette, grain and hallucinations. See docs/HORROR_DESIGN.md.
 */
export class Haunting {
    fear = 0;
    private art: HauntArt;
    private girl: pc.Entity; private shade: pc.Entity; private face: pc.Entity; private hand: pc.Entity; private tvGlow: pc.Entity;
    private active: Active | null = null;
    private timers: { t: number; fn: () => void }[] = [];
    private next = 25;
    private cool = new Map<string, number>();
    private t = 0;
    private lastDoorFace = -999;
    private lastChaseSting = -999;
    private eyesE!: pc.Entity; private ropeE!: pc.Entity;
    private knockedDoor: { door: Door; t: number } | null = null;
    private visited = new Set<string>();
    private room = '';
    private rocking = { amp: 0, ph: 0, base: new pc.Quat(), done: false };
    private beat = 0;
    private ui: { vig: HTMLDivElement; grain: HTMLDivElement; flash: HTMLDivElement; red: HTMLDivElement };
    private baseFov = 75;

    constructor(app: pc.AppBase, private physics: Physics, private doors: DoorSystem, private audio: AudioManager,
        private hud: Hud, private props: PropSystem, private nav: NavGraph, private h: HauntHooks, uiRoot: HTMLElement) {
        this.art = new HauntArt(app);
        this.girl = this.art.girl(false); this.shade = this.art.girl(true); this.face = this.art.peekingFace(); this.hand = this.art.reachingHand();
        for (const e of [this.girl, this.shade, this.face, this.hand]) { e.enabled = false; app.root.addChild(e); }
        this.eyesE = this.art.eyes(); this.ropeE = this.art.rope(); for (const e of [this.eyesE, this.ropeE]) { e.enabled = false; app.root.addChild(e); }
        this.tvGlow = new pc.Entity('tv_glow');
        this.tvGlow.addComponent('light', { type: 'omni', color: new pc.Color(0.55, 0.68, 1), intensity: 0, range: 4.5, castShadows: false });
        this.tvGlow.enabled = false; app.root.addChild(this.tvGlow);
        this.ui = this.buildOverlay(uiRoot);
        this.baseFov = h.player().camera.camera!.fov;
        // physics scene queries only see new colliders after the first world step: place details a moment later
        this.after(0.4, () => this.placeDetails());
        const rc = props.entities.get('rocking_child'); if (rc) this.rocking.base.copy(rc.entity.getRotation());
        bus.on('door:state', e => this.onDoor(e.id, e.open));
        bus.on('player:room', e => this.onRoom(e.id));
        bus.on('enemy:state', e => { if (e.state === 'Chase' && this.t - this.lastChaseSting > 20) { this.lastChaseSting = this.t; this.addFear(0.5); this.sfx('sting', undefined, 1.1); this.jolt(0.3); const ep = this.h.enemy()?.pos; if (ep) this.sfx('scream_far', [ep.x, ep.y + 1.7, ep.z], 1.4); } });
        const forced = new URLSearchParams(location.search).get('scare');
        if (forced) this.next = 3, this.cool.set('__force', 0), (this as any).forced = forced;
        (window as any).__haunt = this;
    }

    // ------------------------------------------------------------------ helpers
    private get P() { return this.h.player(); }
    private get cam() { return this.P.camera; }
    private camPos() { return this.cam.getPosition().clone(); }
    private fwd() { return this.cam.forward.clone(); }
    private level(): LevelId { return levelOfY(this.P.position.y + 0.1); }
    private floorY() { return LEVELS[this.level()].y; }
    /** How directly the camera looks at p (1 = dead centre). */
    private look(p: pc.Vec3) { const d = p.clone().sub(this.camPos()); const l = d.length(); return l < 1e-3 ? 1 : d.mulScalar(1 / l).dot(this.cam.forward); }
    /** Unobstructed line from the eye to p. */
    private clear(p: pc.Vec3, slack = 0.3) { const o = this.camPos(); const d = p.clone().sub(o); const l = d.length(); d.mulScalar(1 / l); const hit = this.physics.ray(o, d, l, this.P.collider); return hit === null || hit > l - slack; }
    private sees(p: pc.Vec3, dot = 0.8) { return this.look(p) > dot && this.clear(p); }
    private after(t: number, fn: () => void) { this.timers.push({ t, fn }); }
    private sfx(name: string, pos?: pc.Vec3 | V3, gain = 1) { this.audio.play(name, pos ? (Array.isArray(pos) ? pos : arr(pos)) : undefined, gain); }
    addFear(v: number) { this.fear = Math.min(1, this.fear + v); }
    private ready(name: string, cd: number) { const c = this.cool.get(name) ?? -1e9; return this.t - c > cd; }
    private used(name: string) { this.cool.set(name, this.t); }
    private whisperLine(text: string, ms = 2200) { this.hud.toast(`<i>${text}</i>`, ms); }
    private enemyNear(r: number) { const e = this.h.enemy(); return !!e && (e.isChasing || e.pos.distance(this.P.position) < r); }
    private calm() { const s = this.h.story(); return !s.ended && !this.P.hidden && !this.hud.noteOpen && !this.enemyNear(9); }
    private night() { return this.h.story().night; }

    /** Brief torch failure. Works with PlayerController.flashMul. */
    private flick(dur: number, then?: () => void) {
        let k = 0; const P = this.P;
        const seq = () => { P.flashMul = Math.random() < 0.5 ? 0 : 0.25 + Math.random() * 0.5; k += 0.06; if (k < dur) this.after(0.06, seq); else { P.flashMul = 1; then?.(); } };
        seq(); this.sfx('flicker_buzz', undefined, 0.5);
    }
    private flashFace(ms = 90, op = 0.55) {
        const f = this.ui.flash; f.style.opacity = String(op);
        setTimeout(() => { f.style.opacity = '0'; }, ms);
    }
    private jolt(v = 0.4) { this.addFear(v); this.ui.red.style.transition = 'none'; this.ui.red.style.opacity = '0.35'; requestAnimationFrame(() => { this.ui.red.style.transition = 'opacity 1.2s'; this.ui.red.style.opacity = '0'; }); }

    // ------------------------------------------------------------------ overlay
    private buildOverlay(root: HTMLElement) {
        const mk = (css: string) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;inset:0;pointer-events:none;${css}`; root.appendChild(d); return d; };
        const vig = mk('z-index:18;opacity:0;transition:opacity .4s;background:radial-gradient(ellipse at center, rgba(0,0,0,0) 38%, rgba(0,0,0,.55) 70%, rgba(0,0,0,.92) 100%)');
        const red = mk('z-index:19;opacity:0;background:radial-gradient(ellipse at center, rgba(90,0,0,0) 30%, rgba(90,0,0,.7) 100%)');
        const g = document.createElement('canvas'); g.width = g.height = 128; const gx = g.getContext('2d')!; const id = gx.createImageData(128, 128);
        for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 40; }
        gx.putImageData(id, 0, 0);
        const grain = mk(`z-index:20;opacity:0;background-image:url(${g.toDataURL()});mix-blend-mode:overlay`);
        const flash = mk(`z-index:21;opacity:0;background:#000 center/contain no-repeat url(${this.art.screamerDataUrl()})`);
        return { vig, grain, flash, red };
    }

    // ------------------------------------------------------------------ update
    update(dt: number) {
        this.t += dt;
        for (let i = this.timers.length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= dt; if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); } }
        this.updateFear(dt);
        this.updateRocking(dt);
        if (this.h.story().ended) { this.stopActive(); return; }
        if (this.active) { if (!this.active.update(dt)) this.stopActive(); return; }
        if (this.P.hidden) { if (this.ready('hidden', 70) && Math.random() < dt / 20) this.run('hidden'); return; }
        this.next -= dt * (1 + this.fear * 0.5);
        if (this.next <= 0) {
            const forced = (this as any).forced as string | undefined;
            if (forced) { (this as any).forced = undefined; this.run(forced); this.next = 20; return; }
            if (!this.calm()) { this.next = 6; return; }
            const ok = this.pickEvent();
            this.next = ok ? rnd(14, 30) / (1 + 0.22 * (this.night() - 1)) : 4;
        }
    }

    private stopActive() { if (this.active) { this.active.end?.(); this.active = null; } }

    private updateFear(dt: number) {
        const P = this.P, e = this.h.enemy();
        let target = 0;
        if (e) { const d = e.pos.distance(P.position); target = Math.max(target, e.isChasing ? 0.9 : Math.max(0, 1 - d / 10) * 0.7); }
        const room = roomAt(this.level(), P.position.x, P.position.z);
        if (!P.flashlightOn && !room?.lamp) target = Math.max(target, 0.35);
        if (P.hidden) target = Math.max(target, 0.3);
        this.fear += (target > this.fear ? (target - this.fear) * Math.min(1, dt * 1.5) : -dt * 0.022);
        this.fear = Math.max(0, Math.min(1, this.fear));
        const f = this.fear;
        this.ui.vig.style.opacity = String(Math.min(1, 0.15 + f * 0.95));
        this.ui.grain.style.opacity = String(0.12 + f * 0.5);
        this.ui.grain.style.backgroundPosition = `${(Math.random() * 128) | 0}px ${(Math.random() * 128) | 0}px`;
        // heartbeat you can feel: thump + a tiny FOV pulse
        if (f > 0.4) {
            this.beat -= dt;
            if (this.beat <= 0) { this.beat = 1.05 - f * 0.55; this.sfx('heartbeat', undefined, 0.4 + f * 0.8); this.pulse = 1; }
        }
        this.pulse = Math.max(0, this.pulse - dt * 5);
        this.cam.camera!.fov = this.baseFov - this.pulse * f * 1.6;
        // hallucinations when terrified
        if (f > 0.6 && !this.active && this.ready('halluc', 25) && Math.random() < dt / 6 && !this.P.hidden) this.run('peripheral');
    }
    private pulse = 0;

    private updateRocking(dt: number) {
        const rc = this.props.entities.get('rocking_child'); if (!rc || this.rocking.amp <= 0.01) return;
        const R = this.rocking; R.ph += dt * 2.4; R.amp *= Math.pow(0.93, dt);
        const prev = Math.sin(R.ph - dt * 2.4);
        const q = new pc.Quat().setFromEulerAngles(Math.sin(R.ph) * R.amp, 0, 0);
        rc.entity.setRotation(R.base.clone().mul(q));
        if (prev < 0 && Math.sin(R.ph) >= 0) this.sfx('furniture', rc.center, 0.25 * R.amp / 8);
        // stops dead the moment you look straight at it
        if (this.sees(rc.center, 0.97) && R.amp < 5) { R.amp = 0; rc.entity.setRotation(R.base); }
    }

    // ------------------------------------------------------------------ triggers
    private onRoom(id: string) {
        const prev = this.room; this.room = id;
        const first = !this.visited.has(id); this.visited.add(id);
        if (id === 'F2' && !this.rocking.done) { this.rocking.done = true; this.rocking.amp = 9; this.sfx('laugh', [3.5, 4.3, 2.5], 0.6); this.addFear(0.15); }
        if (!first && prev && this.calm() && this.ready('writing', 90) && Math.random() < 0.18 + 0.05 * this.night()) this.after(rnd(2, 5), () => { if (this.room === id && !this.active) this.run('writing'); });
        if (['G5', 'F4', 'F8'].includes(id) && this.ready('drip', 30)) { this.used('drip'); const r = ROOMS.find(x => x.id === id)!; for (let i = 0; i < 6; i++) this.after(i * rnd(0.8, 1.6), () => this.sfx('drip', [(r.x0 + r.x1) / 2, LEVELS[r.level].y + 0.9, r.z0 + 0.6], 0.8)); }
    }

    private onDoor(id: string, open: boolean) {
        if (!open) return;
        const d = this.doors.get(id); if (!d) return;
        const pp = this.P.position;
        if (d.center.distance(new pc.Vec3(pp.x, d.center.y, pp.z)) > 2.4) return;
        if (this.active || this.h.story().ended || this.enemyNear(8)) return;
        const knocked = this.knockedDoor && this.knockedDoor.door === d && this.t - this.knockedDoor.t < 25;
        const chance = knocked ? 1 : (this.t - this.lastDoorFace > 45 ? 0.35 + 0.07 * this.night() : 0);
        if (Math.random() < chance) { this.knockedDoor = null; this.lastDoorFace = this.t; this.after(0.45, () => { if (!this.active) this.doorFace(d); }); }
    }

    /** Pick a random eligible scare. Weighted, with per-event cooldowns. */
    private pickEvent() {
        const n = this.night();
        const table: [string, number, number][] = [ // name, weight, cooldown
            ['corridor', 5, 90], ['slam', 4, 60], ['knock', 4, 50], ['steps_above', 3, 70], ['steps_behind', 3, 80],
            ['lights_out', 3, 80], ['fall', 3, 45], ['whisper_behind', 4, 60], ['laugh', 2, 90], ['cry', 2, 120],
            ['shade_dash', 3, 70], ['footprints', 3, 120], ['bed_hand', 3, 100], ['door_creep', 3, 70], ['tv', 2, 150],
            ['radio', 2, 150], ['clock13', 1, 400], ['scream', 1, 300], ['hum', 2, 160], ['scratch', 2, 80],
            ['approach', n >= 2 ? 3 : 1.5, 200], ['writing', 2, 90], ['rush', 3, 110], ['eyes', 4, 60], ['hanging', 2, 180]
        ];
        const ok = table.filter(([name, w, cd]) => w > 0 && this.ready(name, cd) && this.can(name));
        let sum = ok.reduce((a, b) => a + b[1], 0);
        if (!ok.length) return false;
        let r = Math.random() * sum;
        for (const [name, w] of ok) { r -= w; if (r <= 0) { return this.run(name); } }
        return this.run(ok[0][0]);
    }

    private can(name: string): boolean {
        const lv = this.level();
        switch (name) {
            case 'tv': case 'radio': case 'clock13': return lv === 'G';
            case 'bed_hand': return !!this.bedInRoom();
            case 'laugh': case 'hum': return lv !== 'B' || true;
            default: return true;
        }
    }

    /** Run a scare by name (also used by tests: window.__haunt.run('corridor')). */
    run(name: string): boolean {
        const fn = (this as any)['ev_' + name] as (() => boolean) | undefined;
        if (!fn) { console.warn('no scare', name); return false; }
        const ok = fn.call(this);
        if (ok) { this.used(name); if (['corridor', 'peripheral', 'approach', 'shade_dash'].includes(name)) this.used('halluc'); }
        return ok;
    }

    // ------------------------------------------------------------------ apparitions
    /** Points along open floor in front of the player, at least `min` away, visible from the eye. */
    private sightSpot(min: number, max: number, cone = 0.85): pc.Vec3 | null {
        const lv = this.level(), cp = this.camPos(), f = flat(this.fwd());
        const cands = this.nav.nodes.filter(n => n.level === lv).map(n => n.p).filter(p => {
            const d = new pc.Vec3(p.x - cp.x, 0, p.z - cp.z); const l = d.length();
            return l > min && l < max && d.mulScalar(1 / l).dot(f) > cone;
        });
        for (let i = 0; i < 12 && cands.length; i++) {
            const p = cands.splice(Math.floor(Math.random() * cands.length), 1)[0];
            const head = new pc.Vec3(p.x, LEVELS[lv].y + 1.3, p.z);
            if (this.clear(head, 0.4) && this.clear(new pc.Vec3(p.x, LEVELS[lv].y + 0.4, p.z), 0.4)) return new pc.Vec3(p.x, LEVELS[lv].y, p.z);
        }
        return null;
    }
    private faceTo(e: pc.Entity, at: pc.Vec3) { const p = e.getPosition(); e.lookAt(new pc.Vec3(at.x, p.y, at.z)); e.rotateLocal(0, 180, 0); }
    private show(e: pc.Entity, p: pc.Vec3, look?: pc.Vec3) { e.setPosition(p); if (look) this.faceTo(e, look); e.enabled = true; this.art.animate(e, 0); }
    private hide(...es: pc.Entity[]) { for (const e of es) e.enabled = false; }

    /** The face from the user's request: it leans out from behind the jamb of the door you just opened, and is gone when you come close. */
    private doorFace(d: Door) {
        const pp = this.P.position;
        const side = Math.sign(new pc.Vec3(pp.x - d.center.x, 0, pp.z - d.center.z).dot(d.normal)) || 1;
        const along = d.o.axis === 'h' ? new pc.Vec3(1, 0, 0) : new pc.Vec3(0, 0, 1);
        // peek from the jamb opposite the hinge, on the far side of the doorway
        const hinge = d.leaves[0]?.pivot.getPosition() ?? d.center;
        const hs = Math.sign(hinge.clone().sub(d.center).dot(along)) || 1;
        const edge = d.o.w / 2;
        const p = d.center.clone().add(along.clone().mulScalar(-hs * (edge + 0.06))).add(d.normal.clone().mulScalar(-side * 0.32));
        p.y = LEVELS[d.o.level].y + (Math.random() < 0.3 ? 0.55 : 1.32); // sometimes low, as if crouching
        this.face.setPosition(p);
        this.faceTo(this.face, this.camPos());
        this.face.rotateLocal(0, 0, hs * side * 22);
        this.face.enabled = true;
        let seen = false, lookT = 0, life = 0;
        this.active = {
            name: 'door_face',
            update: dt => {
                life += dt;
                const head = this.face.getPosition();
                this.art.animate(this.face, life);
                const dist = head.distance(this.camPos());
                const looking = this.look(head) > 0.9;
                if (looking && !seen) { seen = true; this.sfx('sting', undefined, 0.9); this.jolt(0.45); }
                if (looking) lookT += dt;
                // run at it -> gone; stare at it -> it slips back behind the wall
                if (dist < 2.3 || lookT > 1.4 || life > 7) {
                    this.hide(this.face);
                    if (seen) { this.sfx('whoosh', head, 0.8); this.flick(0.4); }
                    if (seen && Math.random() < 0.35 && dist > 1.8) this.after(1.2, () => { if (d.open && d.center.distance(this.P.position) > 1.6) { d.setOpen(false, null, 'fast'); this.sfx('slam', d.center); } });
                    return false;
                }
                return true;
            },
            end: () => this.hide(this.face)
        };
    }

    ev_corridor() {
        const p = this.sightSpot(5.5, 13, 0.9); if (!p) return false;
        const g = this.Math_random_girl();
        this.show(g, p, this.camPos());
        let life = 0, seen = false, lookT = 0;
        this.active = {
            name: 'corridor',
            update: dt => {
                life += dt; this.art.animate(g, life);
                const head = g.getPosition().clone().add(new pc.Vec3(0, 1.3, 0));
                const lk = this.look(head);
                if (lk > 0.93 && this.clear(head)) { if (!seen) { seen = true; this.sfx('sting_soft', undefined, 0.8); this.addFear(0.3); } lookT += dt; }
                const dist = head.distance(this.camPos());
                if (dist < 4 || lookT > 1.6 || (seen && lk < 0.4) || life > 12) {
                    if (seen && lookT > 1.6) { this.flick(0.35, () => this.hide(g)); return false; }
                    this.hide(g); if (seen) this.sfx('whoosh', head, 0.4);
                    return false;
                }
                return true;
            },
            end: () => this.hide(this.girl, this.shade)
        };
        return true;
    }
    private Math_random_girl() { return Math.random() < 0.7 ? this.girl : this.shade; }

    /** Three torch failures; each time it comes back she is closer. The last time she is right there. */
    ev_approach() {
        const p = this.sightSpot(7, 12, 0.92); if (!p) return false;
        const g = this.girl, cp = this.camPos();
        this.show(g, p, cp);
        let stage = 0, life = 0, seen = false;
        const step = () => {
            stage++;
            this.flick(0.45, () => {
                const eye = this.camPos(); const f = flat(eye.clone().sub(g.getPosition()));
                const dist = [0, 4.2, 2.2, 0.85][stage];
                const at = new pc.Vec3(eye.x, this.floorY(), eye.z).sub(f.mulScalar(dist));
                if (stage === 3) { const ff = flat(this.fwd()); at.set(eye.x + ff.x * 0.8, this.floorY(), eye.z + ff.z * 0.8); }
                g.setPosition(at); this.faceTo(g, eye);
                if (stage === 3) { this.sfx('sting', undefined, 1.2); this.flashFace(110, 0.6); this.jolt(0.6); this.after(0.35, () => { this.flick(0.3, () => this.hide(g)); }); }
                else this.sfx('whisper', at.clone().add(new pc.Vec3(0, 1.3, 0)), 0.9);
            });
        };
        this.active = {
            name: 'approach',
            update: dt => {
                life += dt; this.art.animate(g, life);
                const head = g.getPosition().clone().add(new pc.Vec3(0, 1.3, 0));
                if (!seen && this.sees(head, 0.9)) { seen = true; life = 0; this.addFear(0.2); }
                if (!seen && life > 8) { this.hide(g); return false; }
                if (seen && stage < 3 && life > 1.3 + stage * 1.6) step();
                return g.enabled || stage < 3;
            },
            end: () => this.hide(g)
        };
        return true;
    }

    /** A dark shape crosses the corridor ahead of you. */
    ev_shade_dash() {
        const p = this.sightSpot(4, 9, 0.93); if (!p) return false;
        const f = flat(this.fwd()), side = new pc.Vec3(-f.z, 0, f.x).mulScalar(Math.random() < 0.5 ? 1 : -1);
        // find how far it can run sideways
        const o = p.clone().add(new pc.Vec3(0, 1, 0));
        const lA = Math.min(this.physics.ray(o, side.clone().mulScalar(-1), 3) ?? 3, 3) - 0.3, lB = Math.min(this.physics.ray(o, side, 3) ?? 3, 3) - 0.3;
        const a = p.clone().sub(side.clone().mulScalar(Math.max(0.3, lA))), b = p.clone().add(side.clone().mulScalar(Math.max(0.3, lB)));
        const s = this.shade; this.show(s, a, b); s.setLocalScale(1.25, 1.25, 1.25);
        let k = 0;
        this.sfx('whoosh', p, 0.9);
        this.active = {
            name: 'shade_dash',
            update: dt => { k += dt / 0.45; const q = new pc.Vec3().lerp(a, b, Math.min(1, k)); s.setPosition(q); this.art.animate(s, k * 3, true); if (k >= 1) { this.hide(s); s.setLocalScale(1, 1, 1); this.addFear(0.2); return false; } return true; },
            end: () => { this.hide(s); s.setLocalScale(1, 1, 1); }
        };
        return true;
    }

    /** At high fear: a figure stands at the edge of your vision. When you turn to it, nothing. */
    ev_peripheral() {
        const cp = this.camPos(), f = flat(this.fwd());
        const ang = (Math.random() < 0.5 ? -1 : 1) * rnd(55, 75) * Math.PI / 180;
        const dir = new pc.Vec3(f.x * Math.cos(ang) - f.z * Math.sin(ang), 0, f.x * Math.sin(ang) + f.z * Math.cos(ang));
        const dist = Math.min(4, (this.physics.ray(new pc.Vec3(cp.x, this.floorY() + 1.2, cp.z), dir, 5, this.P.collider) ?? 5) - 0.4);
        if (dist < 1.5) return false;
        const p = new pc.Vec3(cp.x + dir.x * dist, this.floorY(), cp.z + dir.z * dist);
        const s = this.shade; this.show(s, p, cp);
        let life = 0;
        this.active = { name: 'peripheral', update: dt => { life += dt; this.art.animate(s, life); const head = p.clone().add(new pc.Vec3(0, 1.3, 0)); if (this.look(head) > 0.75 || life > 4) { this.hide(s); if (life < 4) this.sfx('whisper', head, 0.5); return false; } return true; }, end: () => this.hide(s) };
        return true;
    }

    /** A whisper just behind your head. Turn around fast enough and you catch her for a fraction of a second. */
    ev_whisper_behind() {
        const cp = this.camPos(), f = flat(this.fwd());
        const behind = cp.clone().sub(f.clone().mulScalar(0.7));
        this.sfx('whisper', behind, 1.3); this.sfx('breath', behind, 0.5);
        this.whisperLine(pick(['…обернись…', '…ты седьмой…', '…тише, он слушает…', '…я здесь…', '…не спи…']));
        const f0 = f.clone(); let life = 0, done = false;
        this.active = {
            name: 'whisper_behind',
            update: dt => {
                life += dt;
                if (!done && flat(this.fwd()).dot(f0) < -0.2) {
                    done = true;
                    const room = this.physics.ray(new pc.Vec3(cp.x, this.floorY() + 1.2, cp.z), f0.clone().mulScalar(-1), 3, this.P.collider) ?? 3;
                    if (room > 1.3) {
                        const g = this.girl; this.show(g, new pc.Vec3(cp.x - f0.x * 1.1, this.floorY(), cp.z - f0.z * 1.1), cp);
                        this.sfx('sting', undefined, 1); this.jolt(0.5); if (this.fear > 0.5) this.flashFace(80, 0.4);
                        this.after(0.22, () => this.flick(0.25, () => this.hide(g)));
                    }
                    return false;
                }
                return life < 3;
            }
        };
        this.addFear(0.15);
        return true;
    }

    /** Hiding in a wardrobe: breathing right outside the doors, then a scratch on the wood. */
    ev_hidden() {
        const h = this.P.hidden; if (!h) return false;
        this.sfx('breath', h.exit, 1.1); this.addFear(0.35);
        this.after(5.6, () => { if (this.P.hidden) { this.sfx('scratch', h.exit, 0.9); this.whisperLine('…я знаю, где ты…', 2000); } });
        return true;
    }

    private bedInRoom() {
        const r = roomAt(this.level(), this.P.position.x, this.P.position.z); if (!r) return null;
        for (const id of ['bed_tenant', 'bed_guest', 'bed_master', 'bed_child']) {
            const b = this.props.entities.get(id); if (!b) continue;
            if (b.center.x > r.x0 && b.center.x < r.x1 && b.center.z > r.z0 && b.center.z < r.z1 && Math.abs(b.center.y - (LEVELS[r.level].y + b.half.y)) < 1.2) return b;
        }
        return null;
    }

    /** A pale hand slides out from under the bed. Approach and it snaps back with a scrape. */
    ev_bed_hand() {
        const b = this.bedInRoom(); if (!b) return false;
        const pp = this.P.position;
        if (b.center.distance(new pc.Vec3(pp.x, b.center.y, pp.z)) < 2.2) return false;
        // edge of the bed facing the player
        const dx = pp.x - b.center.x, dz = pp.z - b.center.z;
        const useX = Math.abs(dx) / b.half.x > Math.abs(dz) / b.half.z;
        const out = useX ? new pc.Vec3(Math.sign(dx), 0, 0) : new pc.Vec3(0, 0, Math.sign(dz));
        const edge = b.center.clone().add(new pc.Vec3(out.x * (b.half.x - 0.25), 0, out.z * (b.half.z - 0.25)));
        edge.y = LEVELS[this.level()].y + 0.035;
        if (useX) edge.z += rnd(-0.3, 0.3) * b.half.z; else edge.x += rnd(-0.3, 0.3) * b.half.x;
        const hd = this.hand; hd.setPosition(edge); hd.lookAt(edge.clone().add(out)); hd.rotateLocal(0, 180, 0); hd.enabled = true;
        const start = edge.clone(); let k = 0, back = false, life = 0, seen = false;
        this.active = {
            name: 'bed_hand',
            update: dt => {
                life += dt;
                if (!back) k = Math.min(1, k + dt / 2.2);
                const tip = start.clone().add(out.clone().mulScalar(k * 0.55));
                hd.setPosition(tip); this.art.animate(hd, life);
                if (!seen && this.sees(tip.clone().add(new pc.Vec3(0, 0.1, 0)), 0.88)) { seen = true; this.sfx('sting_soft', undefined, 0.7); this.addFear(0.3); }
                const near = tip.distance(this.P.position) < 1.9;
                if ((seen && near) || life > 12) back = true;
                if (back) { k -= dt / 0.12; if (k <= 0) { this.hide(hd); this.sfx('scratch', tip, 0.7); this.sfx('thud_fall', tip, 0.3); return false; } }
                return true;
            },
            end: () => this.hide(hd)
        };
        return true;
    }

    // ------------------------------------------------------------------ the house itself
    private nearDoors(min: number, max: number, pred: (d: Door) => boolean) {
        const pp = this.P.position, lv = this.level();
        return [...this.doors.doors.values()].filter(d => d.o.level === lv && pred(d)).filter(d => { const dd = d.center.distance(new pc.Vec3(pp.x, d.center.y, pp.z)); return dd > min && dd < max; });
    }
    ev_slam() {
        const f = flat(this.fwd()), pp = this.P.position;
        const ds = this.nearDoors(2.5, 10, d => d.open && !d.moving && d.o.kind !== 'front');
        const behind = ds.filter(d => flat(d.center.clone().sub(pp)).dot(f) < 0.2);
        const d = pick(behind.length ? behind : ds); if (!d) return false;
        d.setOpen(false, null, 'fast'); this.sfx('slam', d.center, 1.2); this.addFear(0.35); this.jolt(0.2);
        this.after(0.9, () => this.sfx('laugh', d.center, 0.4));
        return true;
    }
    ev_door_creep() {
        const pp = this.P.position;
        const d = pick(this.nearDoors(3, 9, x => !x.open && !x.locked && !x.moving && x.o.kind === 'door'));
        if (!d) return false;
        // swings towards you, slowly, by itself
        const far = d.center.clone().add(d.normal.clone().mulScalar(Math.sign(new pc.Vec3(pp.x - d.center.x, 0, pp.z - d.center.z).dot(d.normal)) || 1));
        d.setOpen(true, far, 'slow');
        this.sfx('furniture', d.center, 0.3);
        this.addFear(0.2);
        return true;
    }
    ev_knock() {
        const ds = this.nearDoors(1.5, 7, d => !d.open && d.o.kind !== 'front');
        const d = pick(ds);
        if (d) { this.sfx(Math.random() < 0.3 ? 'knock_fast' : 'knock', d.center, 1); this.knockedDoor = { door: d, t: this.t }; this.addFear(0.2); return true; }
        // no door: knocking from inside the wardrobe in this room
        for (const id of ['wardrobe_tenant', 'wardrobe_guest', 'wardrobe_master']) {
            const w = this.props.entities.get(id); if (w && w.center.distance(this.P.position) < 5) { this.sfx('knock', w.center, 0.9); this.addFear(0.2); return true; }
        }
        return false;
    }
    /** Steps on the floor above you crossing the room, then stopping right over your head. */
    ev_steps_above() {
        const lv = this.level(); if (lv === 'F') return false;
        const pp = this.P.position, up = lv === 'B' ? LEVELS.G.y : LEVELS.F.y;
        const ang = Math.random() * Math.PI * 2;
        const a = new pc.Vec3(pp.x + Math.cos(ang) * 6, up, pp.z + Math.sin(ang) * 6), b = new pc.Vec3(pp.x, up, pp.z);
        for (let i = 0; i <= 9; i++) this.after(i * 0.62, () => this.sfx('orrin_step:wood_creaky', new pc.Vec3().lerp(a, b, i / 9), 1.6));
        this.after(9 * 0.62 + 2.5, () => this.sfx('scratch', b, 0.5));
        this.addFear(0.15);
        return true;
    }
    /** Steps behind you keep pace with yours, and stop when you stop. */
    ev_steps_behind() {
        let life = 0, n = 0, acc = 0;
        this.active = {
            name: 'steps_behind',
            update: dt => {
                life += dt;
                const P = this.P; const moving = P.speed > 0.5;
                if (moving) { acc += dt; if (acc > 0.62) { acc = 0; n++; const b = P.position.clone().sub(flat(this.fwd()).mulScalar(2.2)); this.sfx('orrin_step:' + (roomAt(this.level(), b.x, b.z)?.surface ?? 'wood'), b, 1.2); } }
                if (n >= 8 || life > 12) { if (n >= 3) this.after(0.6, () => { this.sfx('breath', P.position.clone().sub(flat(this.fwd()).mulScalar(0.8)), 0.7); }); return false; }
                return true;
            }
        };
        this.addFear(0.1);
        return true;
    }
    ev_lights_out() {
        const pp = this.P.position, lv = this.level();
        const lamps = this.h.lamps().filter(l => l.level === lv && l.light.enabled && l.light.getPosition().distance(pp) < 7);
        const L = pick(lamps); if (!L) return false;
        const lc = L.light.light!; const base = lc.intensity;
        let k = 0;
        const fl = () => { lc.intensity = base * (Math.random() < 0.5 ? 0.05 : 0.6); k++; if (k < 14) this.after(0.05 + Math.random() * 0.08, fl); else { lc.intensity = 0; this.after(rnd(5, 9), () => { lc.intensity = base; this.sfx('switch', L.light.getPosition(), 0.6); }); } };
        fl(); this.sfx('flicker_buzz', L.light.getPosition(), 1);
        this.after(0.9, () => this.flick(0.6));
        this.after(2.5, () => this.sfx('breath', this.camPos().sub(flat(this.fwd()).mulScalar(1.2)), 0.5));
        this.addFear(0.3);
        return true;
    }
    ev_fall() {
        const pp = this.P.position, ang = Math.random() * Math.PI * 2;
        const at = new pc.Vec3(pp.x + Math.cos(ang) * rnd(3, 6), this.floorY() + 0.3, pp.z + Math.sin(ang) * rnd(3, 6));
        this.sfx('thud_fall', at, 1); this.addFear(0.15);
        return true;
    }
    ev_laugh() { this.sfx('laugh', [3.5, LEVELS.F.y + 1.0, 2.5], 1.1); this.after(2.2, () => this.sfx('laugh', [rnd(0, 18), this.floorY() + 1, rnd(0, 13)], 0.5)); this.addFear(0.15); return true; }
    ev_cry() { this.sfx('cry', [rnd(3, 15), LEVELS.B.y + 1, rnd(1, 11)], 1.2); this.addFear(0.1); return true; }
    ev_hum() { this.sfx('hum_song', [3.5, LEVELS.F.y + 1.1, 2.4], 1); this.whisperLine('…кто-то напевает колыбельную…', 2500); this.addFear(0.1); return true; }
    ev_scream() { this.sfx('scream_far', [rnd(4, 14), LEVELS.B.y + 1, rnd(1, 11)], 1); this.addFear(0.3); return true; }
    ev_scratch() {
        const cp = this.camPos(), f = flat(this.fwd()), side = new pc.Vec3(-f.z, 0, f.x).mulScalar(Math.random() < 0.5 ? 1 : -1);
        const d = this.physics.ray(cp, side, 4, this.P.collider) ?? 3;
        this.sfx('scratch', cp.clone().add(side.mulScalar(d)), 1); this.addFear(0.2); return true;
    }
    ev_tv() {
        const t = this.props.entities.get('tv_table'); if (!t) return false;
        const p = t.center.clone().add(new pc.Vec3(0.7, 0.5, 0));
        this.tvGlow.setPosition(p); this.tvGlow.enabled = true; const L = this.tvGlow.light!;
        this.sfx('static', p, 1.2);
        let life = 0;
        this.active = { name: 'tv', update: dt => { life += dt; L.intensity = 0.4 + Math.random() * 0.9; if (life > 2.6) { this.tvGlow.enabled = false; this.sfx('switch', p, 0.6); return false; } return true; }, end: () => { this.tvGlow.enabled = false; } };
        this.addFear(0.2);
        return true;
    }
    ev_radio() {
        const r = this.props.entities.get('radio_table'); if (!r) return false;
        const p = r.center.clone().add(new pc.Vec3(0, 0.5, 0));
        this.sfx('static', p, 1); this.after(0.9, () => { this.sfx('whisper', p, 1.2); this.whisperLine('Радио: «…папа, здесь кто-то есть…»', 2600); });
        this.addFear(0.2);
        return true;
    }
    ev_clock13() {
        for (let i = 0; i < 13; i++) this.after(i * 1.6, () => this.sfx('chime', [7.65, 1.9, 0.5], 1));
        this.after(2, () => this.whisperLine('Часы бьют… тринадцать раз.', 3000));
        this.addFear(0.15);
        return true;
    }
    /** Wet footprints appear one by one in front of you, walking away into the dark. */
    ev_footprints() {
        const cp = this.camPos(), f = flat(this.fwd()), y = this.floorY();
        const o = new pc.Vec3(cp.x, y + 0.25, cp.z);
        const len = Math.min(7, (this.physics.ray(o, f, 8, this.P.collider) ?? 8) - 0.5);
        if (len < 3) return false;
        const side = new pc.Vec3(-f.z, 0, f.x), yaw = Math.atan2(f.x, f.z) * 180 / Math.PI;
        const n = Math.floor((len - 1.2) / 0.38);
        const lv = this.level(), wet = Math.random() < 0.6;
        for (let i = 0; i < n; i++) this.after(0.4 + i * 0.36, () => {
            const s = i % 2 ? 1 : -1;
            const p = new pc.Vec3(cp.x, y, cp.z).add(f.clone().mulScalar(1.2 + i * 0.38)).add(side.clone().mulScalar(s * 0.09));
            this.art.floorDecal(wet ? 'foot_wet' : 'foot_blood', p, yaw, 0.11, 0.25, s < 0, lv, this.props);
            this.sfx('wet_step', p, 0.9);
        });
        this.addFear(0.25);
        return true;
    }
    /** Words on the wall behind you. They were not there a moment ago. */
    ev_writing() {
        const cp = this.camPos(), f = flat(this.fwd()).mulScalar(-1), lv = this.level();
        const o = new pc.Vec3(cp.x, LEVELS[lv].y + 1.45, cp.z);
        const d = this.physics.ray(o, f, 7, this.P.collider);
        if (d === null || d < 1.4) return false;
        const p = o.clone().add(f.clone().mulScalar(d - 0.015));
        const text = pick(['ОБЕРНИСЬ', 'Я ВИЖУ ТЕБЯ', 'ТЫ СЕДЬМОЙ', 'ОН СЛЫШИТ', 'НЕ ДЫШИ', 'ТИШЕ', 'ОНА ЗДЕСЬ', 'УХОДИ', 'ПАПА НЕ ЗЛИСЬ']);
        const e = this.art.wallDecal(this.art.writingTex(text), p, f.clone().mulScalar(-1), 1.6, 0.8, lv, this.props);
        let life = 0;
        this.active = {
            name: 'writing',
            update: dt => { life += dt; if (this.sees(p, 0.88) && p.distance(cp) < 8) { this.sfx('sting_soft', undefined, 0.8); this.addFear(0.35); return false; } if (life > 25) { e.destroy(); return false; } return true; }
        };
        this.sfx('scratch', p, 0.6);
        return true;
    }

    /** She sprints at you out of the dark, screaming, and is gone a metre from your face. */
    ev_rush() {
        const p = this.sightSpot(7, 12, 0.9); if (!p) return false;
        const g = this.girl; this.show(g, p, this.camPos());
        let life = 0, seen = false, run = false;
        this.active = {
            name: 'rush',
            update: dt => {
                life += dt; this.art.animate(g, life * (run ? 4 : 1), run);
                const head = g.getPosition().clone().add(new pc.Vec3(0, 1.3, 0));
                if (!seen && this.sees(head, 0.9)) { seen = true; life = 0; }
                if (!seen) { if (life > 8) { this.hide(g); return false; } return true; }
                if (!run && life > 0.6) { run = true; this.sfx('scream_far', head, 1.6); this.sfx('whoosh', head, 1); }
                if (run) {
                    const eye = this.camPos(), gp = g.getPosition();
                    const d = new pc.Vec3(eye.x - gp.x, 0, eye.z - gp.z); const l = d.length();
                    if (l < 1.0) { this.hide(g); this.sfx('sting', undefined, 1.3); this.flashFace(120, 0.7); this.jolt(0.7); this.flick(0.5); return false; }
                    g.setPosition(gp.add(d.mulScalar(Math.min(1, dt * 9 / l)))); this.faceTo(g, eye);
                }
                return life < 6;
            },
            end: () => this.hide(g)
        };
        return true;
    }

    /** Two pin-point eyes in a dark doorway or corner. Light them or come closer and they blink out. */
    ev_eyes() {
        const p = this.sightSpot(4, 10, 0.75); if (!p) return false;
        const e = this.eyesE; const at = p.clone().add(new pc.Vec3(0, rnd(0.5, 1.9), 0));
        e.setPosition(at); this.faceTo(e, this.camPos()); e.enabled = true;
        let life = 0, seen = false, lit = 0;
        this.active = {
            name: 'eyes',
            update: dt => {
                life += dt;
                const lk = this.look(at);
                if (lk > 0.9 && !seen) { seen = true; this.sfx('breath', at, 0.6); this.addFear(0.3); }
                if (lk > 0.97 && this.P.flashlightOn) lit += dt;
                // a slow blink
                e.enabled = Math.sin(life * 2.1) > -0.97;
                if (lit > 0.35 || at.distance(this.camPos()) < 3 || life > 14) { e.enabled = false; if (seen) this.sfx('whoosh', at, 0.5); return false; }
                return true;
            },
            end: () => { e.enabled = false; }
        };
        return true;
    }

    /** A small figure hanging from the ceiling, turning slowly on the rope. Gone the moment the torch fails. */
    ev_hanging() {
        const p = this.sightSpot(4.5, 9, 0.85); if (!p) return false;
        const g = this.girl, r = this.ropeE, y = this.floorY();
        const top = y + 2.75, feet = y + 0.75;
        g.setPosition(p.x, feet, p.z); this.faceTo(g, this.camPos()); g.enabled = true;
        r.setPosition(p.x, feet + 1.42, p.z + 0.01); r.setLocalScale(1, top - (feet + 1.42), 1); r.enabled = true;
        let life = 0, seen = false;
        this.active = {
            name: 'hanging',
            update: dt => {
                life += dt;
                g.setEulerAngles(Math.sin(life * 0.9) * 2, g.getEulerAngles().y + dt * 9, 0);
                if (Math.floor(life * 0.8) !== Math.floor((life - dt) * 0.8)) this.sfx('furniture', [p.x, top, p.z], 0.25);
                const head = new pc.Vec3(p.x, feet + 1.3, p.z);
                if (!seen && this.sees(head, 0.9)) { seen = true; life = 0; this.sfx('sting_soft', undefined, 0.9); this.addFear(0.4); }
                if (seen && life > 2.2) { this.flick(0.5, () => { this.hide(g, r); }); return false; }
                if (!seen && life > 9) { this.hide(g, r); return false; }
                return true;
            },
            end: () => this.hide(g, r)
        };
        return true;
    }

    // ------------------------------------------------------------------ fixed environment details
    /** Story details placed once: tally marks, child handprints, drawings, scratched photos, stains, messages. */
    private placeDetails() {
        const A = this.art, Pp = this.props;
        type Dir = 'N' | 'S' | 'E' | 'W';
        const dv: Record<Dir, pc.Vec3> = { N: new pc.Vec3(0, 0, -1), S: new pc.Vec3(0, 0, 1), E: new pc.Vec3(1, 0, 0), W: new pc.Vec3(-1, 0, 0) };
        const wall = (room: string, dir: Dir, along: number, h: number, tex: pc.Texture, w: number, ht: number) => {
            const r = ROOMS.find(x => x.id === room); if (!r) return;
            const d = dv[dir], cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
            const perp = dir === 'N' || dir === 'S' ? new pc.Vec3((r.x1 - r.x0) / 2 * along, 0, 0) : new pc.Vec3(0, 0, (r.z1 - r.z0) / 2 * along);
            // start half a metre from the target wall so furniture in the middle of the room does not catch the ray
            const halfSpan = dir === 'N' || dir === 'S' ? (r.z1 - r.z0) / 2 : (r.x1 - r.x0) / 2;
            const o = new pc.Vec3(cx, LEVELS[r.level].y + h, cz).add(perp).add(d.clone().mulScalar(Math.max(0, halfSpan - 0.6)));
            const hit = this.physics.ray(o, d, 1.5);
            if (hit === null || hit < 0.05) return;
            A.wallDecal(tex, o.clone().add(d.clone().mulScalar(hit - 0.012)), d.clone().mulScalar(-1), w, ht, r.level, Pp);
        };
        const floor = (room: string, fx: number, fz: number, kind: string, yaw: number, w: number, l: number) => {
            const r = ROOMS.find(x => x.id === room); if (!r) return;
            A.floorDecal(kind, new pc.Vec3(r.x0 + (r.x1 - r.x0) * fx, LEVELS[r.level].y, r.z0 + (r.z1 - r.z0) * fz), yaw, w, l, false, r.level, Pp);
        };
        // F10 tenant room: the previous six tenants counted their nights on the wall by the bed
        wall('F10', 'N', -0.55, 1.05, A.tallyTex(6), 0.75, 0.38);
        wall('F10', 'W', 0.5, 0.75, A.writingTex('ЖИЛЕЦ №6 БЫЛ ЗДЕСЬ', 'scratch'), 0.9, 0.3);
        wall('F10', 'N', 0.6, 0.35, A.handTex('adult'), 0.22, 0.26);
        // F2 nursery: small handprints low on the walls, crayon drawings
        for (const [dir, a, h] of [['N', -0.2, 0.75], ['N', 0.1, 0.62], ['E', -0.4, 0.7], ['W', 0.3, 0.55], ['E', 0.2, 0.8]] as [Dir, number, number][]) wall('F2', dir, a, h, A.handTex('child'), 0.13, 0.16);
        wall('F2', 'E', 0.55, 1.2, A.drawingTex(0), 0.42, 0.3);
        wall('F2', 'W', -0.35, 1.15, A.drawingTex(1), 0.42, 0.3);
        wall('F2', 'S', -0.6, 1.25, A.drawingTex(2), 0.42, 0.3);
        // F6 corridor
        wall('F6', 'N', -0.35, 1.5, A.writingTex('ОН СЛЫШИТ'), 1.3, 0.55);
        wall('F6', 'S', 0.4, 0.5, A.handTex('child'), 0.13, 0.16);
        wall('F6', 'S', 0.43, 0.42, A.handTex('child'), 0.13, 0.16);
        wall('F6', 'N', 0.7, 1.0, A.smearTex(), 0.9, 0.5);
        // halls: family photos with one face scratched out
        wall('G2', 'E', -0.3, 1.55, A.photoTex(), 0.32, 0.4);
        wall('F1', 'W', 0.2, 1.5, A.photoTex(), 0.32, 0.4);
        wall('G6', 'S', -0.4, 1.5, A.photoTex(), 0.32, 0.4);
        // bathrooms and kitchen
        wall('G5', 'N', 0.2, 1.55, A.writingTex('НЕ ДЫШИ'), 0.9, 0.42);
        floor('G5', 0.4, 0.6, 'stain', 30, 1.1, 0.8);
        floor('G3', 0.3, 0.5, 'stain', -15, 0.9, 0.7);
        floor('F4', 0.5, 0.5, 'stain', 70, 0.8, 0.6);
        // basement: drag marks to the recording room, apologies on the padding
        floor('B2', 0.5, 0.45, 'drag', 0, 0.5, 3.2);
        floor('B2', 0.5, 0.8, 'drag', 4, 0.5, 2.0);
        wall('B2', 'W', 0.1, 1.3, A.writingTex('ПРОСТИ МЕНЯ ИДА'), 1.4, 0.45);
        wall('B7', 'E', 0.0, 1.4, A.writingTex('ТИШЕ ТИШЕ ТИШЕ', 'scratch'), 1.5, 0.45);
        wall('B3', 'N', 0.0, 1.2, A.tallyTex(23), 1.0, 0.45);
        floor('B6', 0.3, 0.3, 'stain', 10, 1.4, 1.0);
    }
}
