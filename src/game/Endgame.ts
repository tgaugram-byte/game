import * as pc from 'playcanvas';
import { HATCH, LEVELS } from '../level/LevelData';
import { MeshBuilder, type V3 } from '../level/MeshBuilder';
import type { MaterialLibrary } from '../level/MaterialLibrary';
import type { Physics } from '../physics/Physics';
import type { PropSystem } from '../world/Props';
import type { InteractionSystem } from '../world/Interaction';
import type { AudioManager } from '../audio/AudioManager';
import type { Story } from './Story';
import { bus } from '../core/EventBus';

const YA = LEVELS.F.y + LEVELS.F.wallHeight + 0.25;   // attic floor 5.9
const RIDGE = YA + 2.48;
/** Inner roof height above the attic floor at depth z (gable roof, ridge along X at z = 6.5). */
const roofY = (z: number) => YA + 0.02 + Math.max(0, 6.25 - Math.abs(z - 6.5)) * 0.394;

export interface EndgameHooks {
    teleport: (x: number, y: number, z: number, yaw: number) => void;
    playerPos: () => pc.Vec3;
    crouched: () => boolean;
    enemyChaseFrom: (p: pc.Vec3) => void;
    caughtCount: () => number;
}

/**
 * The second half of the house: attic (hatch, music box, transmitter), the pipe melody that opens the
 * hidden recording room in the basement, the "Signal" ending, and night-to-night sound traps (glass).
 */
export class Endgame {
    private hatchOpen = false;
    private lid!: pc.Entity;
    private ladder!: pc.Entity;
    private tube!: pc.StandardMaterial;
    private shelf?: { entity: pc.Entity; body: ReturnType<Physics['createKinematicBox']>['body']; start: pc.Vec3; center: pc.Vec3; t: number; moving: boolean };
    private hits: number[] = [];
    private broadcast = -1;
    private broadcastCaught = 0;
    private glass: { e: pc.Entity; p: pc.Vec3 }[] = [];

    constructor(private app: pc.AppBase, private lib: MaterialLibrary, private physics: Physics, private props: PropSystem,
        private ix: InteractionSystem, private audio: AudioManager, private story: Story, private hooks: EndgameHooks) {}

    build() {
        this.buildAttic();
        this.buildHatch();
        this.buildMusicBox();
        this.buildTransmitter();
        this.buildPipes();
        this.buildShelf();
    }

    // ---------------------------------------------------------------- attic
    private buildAttic() {
        const mb = new MeshBuilder(this.lib.uvScale);
        const x0 = 0.2, x1 = 17.8, z0 = 0.25, z1 = 12.75;
        const h = { x0: 5.55, z0: 5.6, x1: 6.65, z1: 6.7 };
        // floor boards with the hatch hole
        const floor = (a: number, b: number, c: number, d: number) => mb.polygon('planks_dark', [[a, YA, d], [b, YA, d], [b, YA, c], [a, YA, c]], [0, 1, 0]);
        floor(x0, x1, z0, h.z0); floor(x0, x1, h.z1, z1); floor(x0, h.x0, h.z0, h.z1); floor(h.x1, x1, h.z0, h.z1);
        // underside of the roof (inner faces), gables
        mb.polygon('roof_inner', [[x0, YA, z0], [x1, YA, z0], [x1, RIDGE, 6.5], [x0, RIDGE, 6.5]], [0, -0.85, 0.53]);
        mb.polygon('roof_inner', [[x1, YA, z1], [x0, YA, z1], [x0, RIDGE, 6.5], [x1, RIDGE, 6.5]], [0, -0.85, -0.53]);
        mb.polygon('bricks_raw', [[x0, YA, z1], [x0, YA, z0], [x0, RIDGE, 6.5]], [1, 0, 0]);
        mb.polygon('bricks_raw', [[x1, YA, z0], [x1, YA, z1], [x1, RIDGE, 6.5]], [-1, 0, 0]);
        // timber: ridge beam, collar ties and king posts every 2.4 m
        mb.boxAll([x0, RIDGE - 0.2, 6.42], [x1, RIDGE - 0.02, 6.58], 'wood_dark');
        for (let x = 1.4; x < x1; x += 2.4) {
            mb.boxAll([x - 0.05, roofY(4.0) - 0.05, 4.0], [x + 0.05, roofY(4.0) + 0.07, 9.0], 'wood_dark');
            mb.boxAll([x - 0.05, YA, 6.43], [x + 0.05, RIDGE - 0.2, 6.57], 'wood_dark');
        }
        // hatch frame
        mb.box([h.x0 - 0.05, YA, h.z0 - 0.05], [h.x1 + 0.05, YA + 0.05, h.z1 + 0.05], { py: 'wood_trim', px: 'wood_trim', nx: 'wood_trim', pz: 'wood_trim', nz: 'wood_trim' });
        const e = new pc.Entity('attic');
        e.addComponent('render', { meshInstances: mb.build(this.app.graphicsDevice, k => this.lib.get(k === 'roof_inner' ? 'planks_dark' : k)), castShadows: true, receiveShadows: true });
        this.app.root.addChild(e);
        this.props.byLevel.F.push(e);
        // floor colliders around the hole + invisible walls where the roof gets too low to stand
        const slab = (a: number, b: number, c: number, d: number) => ({ center: [(a + b) / 2, YA - 0.125, (c + d) / 2] as V3, half: [(b - a) / 2, 0.125, (d - c) / 2] as V3 });
        this.physics.addStaticBoxes([slab(x0, x1, z0, h.z0), slab(x0, x1, h.z1, z1), slab(x0, h.x0, h.z0, h.z1), slab(h.x1, x1, h.z0, h.z1),
            { center: [9, YA + 1.2, 4.3], half: [8.8, 1.2, 0.05] }, { center: [9, YA + 1.2, 8.7], half: [8.8, 1.2, 0.05] },
            { center: [0.35, YA + 1.2, 6.5], half: [0.05, 1.2, 2.3] }, { center: [17.65, YA + 1.2, 6.5], half: [0.05, 1.2, 2.3] }]);
        // moonlight from the round gable window, a cold shaft across the dust
        const moon = new pc.Entity('attic_moon');
        moon.addComponent('light', { type: 'spot', color: new pc.Color(0.55, 0.65, 0.85), intensity: 1.4, range: 12, innerConeAngle: 6, outerConeAngle: 18, castShadows: false });
        moon.setPosition(17.6, YA + 1.9, 6.5); moon.lookAt(9, YA, 6.3); moon.rotateLocal(-90, 0, 0);
        this.app.root.addChild(moon);
        // six suitcases of six residents along the low side
        for (let i = 0; i < 6; i++) this.props.spawn('vintage_suitcase', 1.4 + i * 0.75, YA, 4.75 + (i % 2) * 0.05, 90 + (i % 3) * 7, 0.7);
        this.props.spawn('cardboard_box_01', 12.5, YA, 8.3, 20);
        this.props.spawn('wooden_crate_01', 9.2, YA, 4.85, 0);
    }

    private buildHatch() {
        const wood = this.lib.get('wood_trim');
        this.lid = new pc.Entity('hatch_lid');
        const panel = new pc.Entity('panel'); panel.addComponent('render', { type: 'box', material: wood });
        panel.setLocalScale(1.06, 0.04, 1.06); panel.setLocalPosition(0, -0.02, 0.53);
        this.lid.addChild(panel);
        this.lid.setPosition(HATCH.x, YA - 0.25, 5.62);
        this.app.root.addChild(this.lid);
        this.ladder = new pc.Entity('ladder');
        const mb = new MeshBuilder(this.lib.uvScale);
        const top = YA - 0.25, bot = LEVELS.F.y, za = 6.6, zb = 7.75;
        for (const dx of [-0.22, 0.22]) mb.extrudeX('wood_trim', [[za, top], [zb, bot], [zb - 0.05, bot], [za - 0.05, top]], HATCH.x + dx - 0.025, HATCH.x + dx + 0.025);
        for (let i = 1; i < 9; i++) { const t = i / 9, y = top + (bot - top) * t, z = za + (zb - za) * t; mb.boxAll([HATCH.x - 0.22, y - 0.015, z - 0.04], [HATCH.x + 0.22, y + 0.015, z + 0.02], 'wood_trim'); }
        this.ladder.addComponent('render', { meshInstances: mb.build(this.app.graphicsDevice, k => this.lib.get(k)) });
        this.ladder.enabled = false;
        this.app.root.addChild(this.ladder);
        if (this.story.flags.has('hatch_open')) this.openHatch(false);
        const below = new pc.Vec3(HATCH.x, YA - 0.3, HATCH.z), above = new pc.Vec3(HATCH.x, YA + 0.05, HATCH.z);
        this.ix.add({
            id: 'hatch_below', pos: () => below, radius: 0.5,
            label: () => this.hooks.playerPos().y > 4 ? null : this.hatchOpen ? 'Подняться на чердак' : this.story.items.has('hook') ? 'Открыть люк крюком' : 'Люк на чердак',
            act: () => {
                if (!this.hatchOpen) {
                    if (!this.story.items.has('hook')) { bus.emit('toast', { text: 'Люк высоко, за кольцо не достать. Нужен крюк.' }); return; }
                    this.openHatch(true); return;
                }
                this.hooks.teleport(HATCH.above.x, YA, HATCH.above.z, -90);
                bus.emit('sfx', { name: 'hatch', pos: [above.x, above.y, above.z] });
                if (!this.story.flags.has('attic_seen')) { this.story.flags.add('attic_seen'); bus.emit('toast', { text: 'Чердак. Пыль, чемоданы, и в дальнем конце что-то тихо гудит.', ms: 4500 }); this.story.save(); }
            }
        });
        this.ix.add({ id: 'hatch_above', pos: () => above, radius: 0.55, label: () => this.hooks.playerPos().y > 4.5 ? 'Спуститься' : null,
            act: () => { this.hooks.teleport(HATCH.below.x, LEVELS.F.y, HATCH.below.z, 0); bus.emit('sfx', { name: 'hatch', pos: [below.x, below.y, below.z] }); } });
    }

    private openHatch(withSound: boolean) {
        this.hatchOpen = true;
        this.lid.setEulerAngles(-100, 0, 0);
        this.ladder.enabled = true;
        if (withSound) {
            this.story.flags.add('hatch_open'); this.story.save();
            bus.emit('sfx', { name: 'hatch', pos: [HATCH.x, YA - 0.3, HATCH.z] });
            bus.emit('noise', { pos: [HATCH.x, LEVELS.F.y, HATCH.z], radius: 10, source: 'hatch' });
        }
    }

    // ------------------------------------------------------------ music box
    private buildMusicBox() {
        const box = new pc.Entity('music_box');
        const wood = this.lib.get('wood_rail');
        const body = new pc.Entity('b'); body.addComponent('render', { type: 'box', material: wood }); body.setLocalScale(0.2, 0.09, 0.13); body.setLocalPosition(0, 0.045, 0);
        const lidE = new pc.Entity('l'); lidE.addComponent('render', { type: 'box', material: wood }); lidE.setLocalScale(0.2, 0.02, 0.13); lidE.setLocalPosition(0, 0.1, -0.05); lidE.setLocalEulerAngles(-70, 0, 0);
        const brass = new pc.StandardMaterial(); brass.diffuse = new pc.Color(0.7, 0.55, 0.25); brass.useMetalness = true; brass.metalness = 1; brass.gloss = 0.7; brass.update();
        const drum = new pc.Entity('d'); drum.addComponent('render', { type: 'cylinder', material: brass }); drum.setLocalScale(0.035, 0.12, 0.035); drum.setLocalEulerAngles(0, 0, 90); drum.setLocalPosition(0, 0.1, 0.01);
        box.addChild(body); box.addChild(lidE); box.addChild(drum);
        const crateTop = YA + 0.36;
        box.setPosition(9.2, crateTop, 4.95); box.setEulerAngles(0, 8, 0);
        this.app.root.addChild(box); this.props.byLevel.F.push(box);
        const pos = new pc.Vec3(9.2, crateTop + 0.08, 4.95);
        this.ix.add({ id: 'music_box', pos: () => pos, radius: 0.22, label: () => 'Завести шкатулку',
            act: () => {
                this.audio.melody(this.story.melody.map(i => 4 - i), [pos.x, pos.y, pos.z]);
                bus.emit('noise', { pos: [pos.x, pos.y, pos.z], radius: 7, source: 'musicbox' });
                const strip = this.story.melody.map(i => i + 1).join(' · ');
                setTimeout(() => this.story.showNote('Бумажная лента в шкатулке', `Мелодия из пяти нот. На ленте пробиты дорожки:\n\n${strip}\n\nНа обороте карандашом: «Ида: от толстой трубы к тонкой. Дверь откроется на песню».`), 2600);
                this.story.flags.add('heard_melody'); this.story.updateObjective(); this.story.save();
            } });
    }

    // ----------------------------------------------------------- transmitter
    private buildTransmitter() {
        const root = new pc.Entity('transmitter');
        const mb = new MeshBuilder(this.lib.uvScale);
        mb.boxAll([-0.5, 0, -0.28], [0.5, 1.15, 0.28], 'wood_dark');
        mb.boxAll([-0.44, 0.55, 0.28], [0.44, 1.05, 0.3], 'wood_trim');
        root.addComponent('render', { meshInstances: mb.build(this.app.graphicsDevice, k => this.lib.get(k)), castShadows: true });
        this.tube = new pc.StandardMaterial(); this.tube.diffuse = new pc.Color(0.1, 0.05, 0.02); this.tube.emissive = new pc.Color(1, 0.45, 0.12); this.tube.emissiveIntensity = 0.05; this.tube.update();
        const knobM = new pc.StandardMaterial(); knobM.diffuse = new pc.Color(0.05, 0.05, 0.05); knobM.gloss = 0.6; knobM.update();
        for (let i = 0; i < 3; i++) { const t = new pc.Entity('tube'); t.addComponent('render', { type: 'capsule', material: this.tube }); t.setLocalScale(0.06, 0.16, 0.06); t.setLocalPosition(-0.25 + i * 0.25, 1.24, 0); root.addChild(t); }
        for (let i = 0; i < 4; i++) { const k = new pc.Entity('knob'); k.addComponent('render', { type: 'cylinder', material: knobM }); k.setLocalScale(0.07, 0.03, 0.07); k.setLocalEulerAngles(90, 0, 0); k.setLocalPosition(-0.3 + i * 0.2, 0.4, 0.3); root.addChild(k); }
        root.setPosition(16.6, YA, 6.5); root.setEulerAngles(0, -90, 0);
        this.app.root.addChild(root); this.props.byLevel.F.push(root);
        this.physics.addStaticBoxes([{ center: [16.6, YA + 0.6, 6.5], half: [0.3, 0.6, 0.52] }]);
        const pos = new pc.Vec3(16.25, YA + 0.9, 6.5);
        this.ix.add({ id: 'transmitter', pos: () => pos, radius: 0.5,
            label: () => this.broadcast >= 0 ? null : !this.story.flags.has('power') ? 'Радиопередатчик' : this.story.items.has('tape_final') ? 'Включить передатчик с плёнкой' : 'Радиопередатчик',
            act: () => {
                if (!this.story.flags.has('power')) { bus.emit('toast', { text: 'Самодельный передатчик. Лампы холодные: в доме нет питания.' }); return; }
                if (!this.story.items.has('tape_final')) { bus.emit('toast', { text: 'Передатчик ждёт плёнку. Если пустить записи в эфир, их услышит весь город.', ms: 4500 }); return; }
                this.startBroadcast();
            } });
    }

    private startBroadcast() {
        this.broadcast = 0;
        this.broadcastCaught = this.hooks.caughtCount();
        this.tube.emissiveIntensity = 3; this.tube.update();
        bus.emit('sfx', { name: 'power_on', pos: [16.6, YA + 1, 6.5] });
        const lines = ['Лампы разгораются. Плёнка пошла.', 'В эфир уходят голоса: первый жилец, второй, третий...', 'Внизу хлопнула дверь. Он понял.', 'Шаги на лестнице. Ещё немного.', 'Последняя запись — ваш собственный голос.'];
        lines.forEach((l, i) => setTimeout(() => { if (this.broadcast >= 0) bus.emit('toast', { text: l, ms: 3800 }); }, i * 5000));
        bus.emit('noise', { pos: [16.6, YA, 6.5], radius: 60, source: 'transmitter' });
        setTimeout(() => { if (this.broadcast >= 0) this.hooks.enemyChaseFrom(new pc.Vec3(HATCH.above.x, YA, HATCH.above.z)); }, 9000);
    }

    // -------------------------------------------------------- basement pipes
    private buildPipes() {
        const metal = new pc.StandardMaterial(); metal.diffuse = new pc.Color(0.32, 0.27, 0.22); metal.useMetalness = true; metal.metalness = 0.85; metal.gloss = 0.45; metal.update();
        const chalk = new pc.StandardMaterial(); chalk.diffuse = new pc.Color(0.9, 0.9, 0.85); chalk.emissive = new pc.Color(0.25, 0.25, 0.22); chalk.update();
        const yb = LEVELS.B.y;
        for (let i = 0; i < 5; i++) {
            const z = 5.6 + i * 0.7, r = 0.075 - i * 0.012;
            const p = new pc.Entity('pipe' + i);
            p.addComponent('render', { type: 'cylinder', material: metal });
            p.setLocalScale(r * 2, 2.25, r * 2); p.setPosition(8.3, yb + 1.125, z);
            this.app.root.addChild(p); this.props.byLevel.B.push(p);
            for (let d = 0; d <= i; d++) {
                const dot = new pc.Entity('chalk'); dot.addComponent('render', { type: 'sphere', material: chalk });
                dot.setLocalScale(0.025, 0.025, 0.006); dot.setPosition(8.415, yb + 1.45 - d * 0.06, z + 0.2); dot.setEulerAngles(0, 90, 0);
                this.app.root.addChild(dot); this.props.byLevel.B.push(dot);
            }
            const pos = new pc.Vec3(8.3, yb + 1.2, z);
            this.ix.add({ id: 'pipe' + i, pos: () => pos, radius: 0.2, label: () => this.story.flags.has('shelf_open') ? null : 'Ударить по трубе',
                act: () => {
                    this.audio.pipe(i, [pos.x, pos.y, pos.z]);
                    bus.emit('noise', { pos: [pos.x, pos.y, pos.z], radius: 11, source: 'pipe' });
                    this.hits.push(i); if (this.hits.length > 5) this.hits.shift();
                    if (this.hits.join() === this.story.melody.join()) this.openShelf();
                } });
        }
    }

    private buildShelf() {
        const s = this.props.entities.get('shelf_secret');
        if (!s) return;
        const { body } = this.physics.createKinematicBox(Math.max(s.half.x - 0.02, 0.1), s.half.y, Math.max(s.half.z - 0.02, 0.1));
        this.shelf = { entity: s.entity, body, start: s.entity.getPosition().clone(), center: s.center.clone(), t: this.story.flags.has('shelf_open') ? 1 : 0, moving: false };
        this.syncShelf();
    }

    private openShelf() {
        if (!this.shelf || this.story.flags.has('shelf_open')) return;
        this.story.flags.add('shelf_open'); this.shelf.moving = true;
        bus.emit('sfx', { name: 'furniture', pos: [7.3, LEVELS.B.y + 1, 9] });
        bus.emit('toast', { text: 'Последняя нота отозвалась в стене. Стеллаж со скрипом поехал в сторону.', ms: 4500 });
        this.story.updateObjective(); this.story.save();
    }

    private syncShelf() {
        const s = this.shelf!; const e = s.t * s.t * (3 - 2 * s.t);
        const p = s.start.clone().add(new pc.Vec3(0, 0, -1.15 * e));
        s.entity.setPosition(p);
        const c = p.clone().add(s.center.clone().sub(s.start));
        s.body.setNextKinematicTranslation({ x: c.x, y: c.y, z: c.z }); s.body.setTranslation({ x: c.x, y: c.y, z: c.z }, true);
    }

    // ------------------------------------------------------------- glass traps
    /** From night 2 on he scatters broken glass in passages: stepping on it is loud. */
    scatterGlass(nodes: pc.Vec3[], night: number, spawn: pc.Vec3) {
        for (const g of this.glass) g.e.destroy();
        this.glass = [];
        if (night < 2) return;
        const glassM = new pc.StandardMaterial(); glassM.diffuse = new pc.Color(0.6, 0.7, 0.72); glassM.gloss = 0.95; glassM.opacity = 0.55; glassM.blendType = pc.BLEND_NORMAL; glassM.emissive = new pc.Color(0.05, 0.06, 0.07); glassM.update();
        const pool = nodes.filter(n => n.distance(spawn) > 4).sort(() => Math.random() - 0.5).slice(0, 2 + night * 2);
        for (const p of pool) {
            const e = new pc.Entity('glass');
            for (let k = 0; k < 7; k++) {
                const sh = new pc.Entity('shard'); sh.addComponent('render', { type: 'box', material: glassM, castShadows: false });
                sh.setLocalScale(0.03 + Math.random() * 0.06, 0.004, 0.02 + Math.random() * 0.05);
                sh.setLocalPosition((Math.random() - 0.5) * 0.45, 0.003, (Math.random() - 0.5) * 0.45); sh.setLocalEulerAngles(0, Math.random() * 180, 0);
                e.addChild(sh);
            }
            e.setPosition(p.x + (Math.random() - 0.5) * 0.3, p.y + 0.002, p.z + (Math.random() - 0.5) * 0.3);
            this.app.root.addChild(e);
            this.glass.push({ e, p: e.getPosition().clone() });
        }
    }

    update(dt: number) {
        if (this.shelf?.moving) { this.shelf.t = Math.min(1, this.shelf.t + dt / 2.2); this.syncShelf(); if (this.shelf.t >= 1) this.shelf.moving = false; }
        const pp = this.hooks.playerPos();
        for (let i = this.glass.length - 1; i >= 0; i--) {
            const g = this.glass[i];
            if (Math.abs(g.p.y - pp.y) < 0.5 && Math.hypot(g.p.x - pp.x, g.p.z - pp.z) < 0.38) {
                const quiet = this.hooks.crouched();
                bus.emit('sfx', { name: 'glass', pos: [g.p.x, g.p.y, g.p.z], gain: quiet ? 0.4 : 1 });
                bus.emit('noise', { pos: [g.p.x, g.p.y, g.p.z], radius: quiet ? 5 : 17, source: 'glass' });
                g.e.destroy(); this.glass.splice(i, 1);
            }
        }
        if (this.broadcast >= 0) {
            if (this.hooks.caughtCount() !== this.broadcastCaught) { this.broadcast = -1; this.tube.emissiveIntensity = 0.05; this.tube.update(); return; }
            this.broadcast += dt;
            if (this.broadcast > 26) { this.broadcast = -1; this.story.ending('signal'); }
        }
    }
}
