import Phaser from 'phaser';
import { TILE } from '../data/defs';
import { groundTile } from '../art/sprites';

/**
 * Animated main-menu backdrop: a huge industrial complex at dusk. Rows of smelters and
 * assemblers, belts streaming items, smoking chimneys, blinking lamps, slow camera drift.
 */
export class MenuScene extends Phaser.Scene {
    private movers: { s: Phaser.GameObjects.Image; x0: number; len: number; v: number }[] = [];
    private gears: Phaser.GameObjects.Image[] = [];
    private chimneys: [number, number][] = [];
    private smoke!: Phaser.GameObjects.Particles.ParticleEmitter;
    constructor() { super('menu'); }
    create() {
        const W = 70, H = 40;
        // ground
        const c = document.createElement('canvas'); c.width = W * TILE; c.height = H * TILE; const g = c.getContext('2d')!;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.drawImage(groundTile((x * 7 + y * 3) % 11 < 9 ? 0 : 3, (x * 31 + y * 17) % 4), x * TILE, y * TILE);
        if (this.textures.exists('menu_ground')) this.textures.remove('menu_ground');
        this.textures.addCanvas('menu_ground', c); this.add.image(0, 0, 'menu_ground').setOrigin(0);
        this.smoke = this.add.particles(0, 0, 'smoke', { lifespan: 3200, speedY: { min: -34, max: -18 }, speedX: { min: 4, max: 20 }, scale: { start: 0.6, end: 2.6 }, alpha: { start: 0.5, end: 0 }, emitting: false }).setDepth(500);
        const items = ['i_iron-ore', 'i_iron-plate', 'i_copper-plate', 'i_gear', 'i_circuit', 'i_coal', 'i_copper-ore'];
        // production blocks: [belt row y, building row y]
        for (let block = 0; block < 4; block++) {
            const by = 3 + block * 9;
            for (let x = 0; x < W; x++) { this.add.sprite(x * TILE + 16, by * TILE + 16, 'belt', x % 8).setDepth(2).play(this.anims.exists('beltrun') ? 'beltrun' : '') ; }
            for (let k = 0; k < 14; k++) { const s = this.add.image(0, by * TILE + 16, items[(k + block) % items.length]).setScale(0.4).setDepth(3); this.movers.push({ s, x0: k * 160, len: W * TILE, v: 60 }); }
            for (let x = 1; x < W - 4; x += 5) {
                const kind = (x + block) % 3, px = x * TILE, py = (by + 1.6) * TILE;
                if (kind === 0) { this.add.image(px + 48, py + 48, 'b_assembler').setDepth(10 + by); this.gears.push(this.add.image(px + 48, py + 48, 'ov_gear').setScale(0.8).setDepth(11 + by)); }
                else if (kind === 1) { this.add.image(px + 32, py + 32, 'b_furnace').setDepth(10 + by); this.add.image(px + 32, py + 40, 'ov_fire').setBlendMode(Phaser.BlendModes.ADD).setDepth(11 + by); this.chimneys.push([px + 47, py + 8]); this.add.image(px + 80, py + 32, 'b_furnace').setDepth(10 + by); this.chimneys.push([px + 95, py + 8]); }
                else { this.add.image(px + 48, py + 48, 'b_generator').setDepth(10 + by); this.chimneys.push([px + 70, py + 22]); }
                this.add.image(px + 16, (by + 1) * TILE + 16, 'b_inserter').setDepth(9 + by);
                if (x % 10 === 1) this.add.image(px + 140, py + 80, 'b_pole').setDepth(20 + by);
            }
        }
        if (!this.anims.exists('beltrun')) this.anims.create({ key: 'beltrun', frames: this.anims.generateFrameNumbers('belt', { start: 0, end: 7 }), frameRate: 15, repeat: -1 });
        this.children.list.forEach(o => { if (o instanceof Phaser.GameObjects.Sprite && o.texture.key === 'belt') o.play('beltrun'); });
        // dusk tint
        this.add.rectangle(0, 0, W * TILE, H * TILE, 0x1a0f2a, 0.35).setOrigin(0).setDepth(900);
        const cam = this.cameras.main; cam.setZoom(1.15); cam.setScroll(200, 120);
        this.tweens.add({ targets: cam, scrollX: W * TILE - this.scale.width / 1.15 - 200, scrollY: 380, duration: 90000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    update(_t: number, dms: number) {
        const dt = dms / 1000;
        for (const m of this.movers) { m.x0 = (m.x0 + m.v * dt) % m.len; m.s.x = m.x0; }
        for (const g of this.gears) g.rotation += dt * 2;
        for (const [x, y] of this.chimneys) if (Math.random() < dt * 1.5) this.smoke.emitParticleAt(x, y);
    }
}
