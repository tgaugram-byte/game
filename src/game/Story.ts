import * as pc from 'playcanvas';
import { LEVELS, type LevelId } from '../level/LevelData';
import type { DoorSystem, Door } from '../world/Doors';
import type { InteractionSystem } from '../world/Interaction';
import type { PropSystem } from '../world/Props';
import type { Physics } from '../physics/Physics';
import type { Hud } from '../ui/Hud';
import { bus } from '../core/EventBus';

interface ItemDef { id: string; name: string; level: LevelId; x: number; y: number; z: number; kind: 'key' | 'note'; title?: string; text?: string; }

/** Notes are original writing (docs/GAME_DESIGN.md, section 2). */
const ITEMS: ItemDef[] = [
    { id: 'note_rules', name: 'Правила дома', level: 'F', x: 9.0, y: 0.01, z: 10.9, kind: 'note', title: 'Правила дома',
        text: '1. После десяти вечера в доме тишина.\n2. Не ходить по второму коридору без необходимости. Половицы старые.\n3. Подвал, кабинет и детская закрыты для жильцов.\n4. Если ночью услышите, что я хожу по дому, оставайтесь в комнате. Я просто проверяю окна.\n5. Дверь вашей комнаты я запираю сам. Так спокойнее нам обоим.\n\nХ. Оррин' },
    { id: 'note_diary6', name: 'Дневник жильца №6', level: 'F', x: 2.6, y: 0.01, z: 12.1, kind: 'note', title: 'Страница из дневника',
        text: '...третью ночь он стоит у моей двери и слушает. Не стучит. Просто дышит, а в коробке на груди гудит лампа.\n\nЗа шкафом в моей комнате отходит задняя стенка, я нашёл щель в чулан. Если он снова запрёт дверь, уйду через неё.\n\nВходная дверь заперта на три замка. Один навесной, ключ он носит с собой или держит у кровати. Второй кодовый, работает от электричества. Свет в подвале он выключил. Третий...\n\nОн говорит, что у меня красивый голос.' },
    { id: 'note_study', name: 'Записка из кабинета', level: 'G', x: 3.0, y: 0.8, z: 12.35, kind: 'note', title: 'Рабочий журнал, лист 41',
        text: 'Запись шестая не годится. Слишком низкий тембр, Ида так не говорила.\n\nНужен новый жилец. Объявление то же: «Сдаётся комната. Тихий дом. Недорого.»\n\nКод на двери поменять на дату заезда седьмого. Её я не забуду.' },
    { id: 'key_basement', name: 'Ключ от подвала', level: 'G', x: 3.75, y: 0.79, z: 2.8, kind: 'key' },
    { id: 'key_study', name: 'Ключ от кабинета', level: 'F', x: 15.5, y: 0.6, z: 12.6, kind: 'key' },
    { id: 'key_nursery', name: 'Ключ от детской', level: 'G', x: 3.9, y: 0.8, z: 12.1, kind: 'key' },
    { id: 'key_brass', name: 'Латунный ключ', level: 'F', x: 15.75, y: 0.6, z: 0.55, kind: 'key' }
];

const DOOR_KEYS: Record<string, string> = { door_basement: 'key_basement', door_study: 'key_study', door_nursery: 'key_nursery' };

interface SaveData { v: 1; items: string[]; flags: string[]; doors: Record<string, { locked: boolean; open: boolean }>; night: number; }
const SAVE_KEY = 'tlr.save.v1';

export class Story {
    items = new Set<string>();
    flags = new Set<string>();
    night = 1;
    private itemEntities = new Map<string, pc.Entity>();
    private wardrobe?: { entity: pc.Entity; body: ReturnType<Physics['createKinematicBox']>['body']; start: pc.Vec3; t: number; moving: boolean; center: pc.Vec3; half: pc.Vec3 };

    /** Set by Game: moves the player by (dx, dz) and frees them if stuck. */
    pushPlayer: (dx: number, dz: number) => void = () => undefined;
    unstuckPlayer: () => void = () => undefined;

    constructor(private app: pc.AppBase, private doors: DoorSystem, private ix: InteractionSystem, private props: PropSystem,
        private physics: Physics, private hud: Hud, private playerPos: () => pc.Vec3, private playerCrouched: () => boolean, private playerRunning: () => boolean) {}

    static hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } }
    static clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } }

    init(load: boolean) {
        for (const [id, key] of Object.entries(DOOR_KEYS)) { const d = this.doors.get(id); if (d) d.keyId = key; }
        if (load) this.load();
        this.spawnItems();
        this.setupDoors();
        this.setupWardrobe();
        this.updateObjective();
        this.refreshInventory();
    }

    private spawnItems() {
        const paper = new pc.StandardMaterial(); paper.diffuse = new pc.Color(0.82, 0.78, 0.68); paper.gloss = 0.2; paper.update();
        const brass = new pc.StandardMaterial(); brass.diffuse = new pc.Color(0.7, 0.52, 0.22); brass.useMetalness = true; brass.metalness = 1; brass.gloss = 0.65; brass.update();
        for (const it of ITEMS) {
            if (this.items.has(it.id) || (it.kind === 'note' && this.flags.has('read_' + it.id) && false)) continue;
            const e = new pc.Entity(it.id);
            const y = LEVELS[it.level].y + it.y;
            e.setPosition(it.x, y, it.z);
            if (it.kind === 'note') {
                e.addComponent('render', { type: 'box', material: paper, castShadows: false });
                e.setLocalScale(0.21, 0.003, 0.29); e.setEulerAngles(0, Math.random() * 40 - 20, 0);
            } else {
                const bow = new pc.Entity('bow'); bow.addComponent('render', { type: 'torus', material: brass }); bow.setLocalScale(0.035, 0.035, 0.035); bow.setLocalPosition(-0.04, 0.006, 0);
                const shaft = new pc.Entity('shaft'); shaft.addComponent('render', { type: 'box', material: brass }); shaft.setLocalScale(0.07, 0.008, 0.01); shaft.setLocalPosition(0.02, 0.006, 0);
                const bit = new pc.Entity('bit'); bit.addComponent('render', { type: 'box', material: brass }); bit.setLocalScale(0.012, 0.008, 0.022); bit.setLocalPosition(0.05, 0.006, 0.012);
                e.addChild(bow); e.addChild(shaft); e.addChild(bit);
                e.setEulerAngles(0, Math.random() * 360, 0);
            }
            this.app.root.addChild(e);
            this.itemEntities.set(it.id, e);
            const pos = new pc.Vec3(it.x, y + 0.02, it.z);
            this.ix.add({
                id: 'item_' + it.id, pos: () => pos, radius: 0.18,
                label: () => (this.items.has(it.id) && it.kind === 'key') ? null : it.kind === 'note' ? 'Прочитать' : `Взять: ${it.name.toLowerCase()}`,
                act: () => this.pick(it)
            });
        }
    }

    private pick(it: ItemDef) {
        if (it.kind === 'note') {
            bus.emit('sfx', { name: 'paper' });
            this.hud.showNote(it.title ?? it.name, it.text ?? '');
            this.flags.add('read_' + it.id);
        } else {
            this.items.add(it.id);
            this.itemEntities.get(it.id)?.destroy();
            this.ix.remove('item_' + it.id);
            bus.emit('sfx', { name: 'pickup' });
            bus.emit('toast', { text: `Найдено: ${it.name}` });
            this.refreshInventory();
        }
        this.updateObjective();
        this.save();
    }

    private refreshInventory() {
        this.hud.setInventory(ITEMS.filter(i => i.kind === 'key' && this.items.has(i.id)).map(i => i.name));
    }

    private setupDoors() {
        for (const d of this.doors.doors.values()) {
            this.ix.add({ id: 'door_' + d.o.id, pos: () => d.center, radius: Math.min(0.55, d.o.w / 2), label: () => this.doorLabel(d), act: () => this.useDoor(d) });
        }
    }

    private sideOf(d: Door) { return this.playerPos().clone().sub(d.center).dot(d.normal); }

    private doorLabel(d: Door): string | null {
        if (d.moving) return null;
        const id = d.o.id;
        if (id === 'door_front') return this.flags.has('padlock_off') ? 'Осмотреть замки' : this.items.has('key_brass') ? 'Снять навесной замок' : 'Осмотреть дверь';
        if (id === 'door_tenant' && d.locked) return this.sideOf(d) > 0 ? 'Заперто снаружи' : 'Отодвинуть засов';
        if (d.locked) {
            if (d.keyId && this.items.has(d.keyId)) return 'Отпереть';
            return 'Заперто';
        }
        return d.open ? 'Закрыть' : 'Открыть';
    }

    private useDoor(d: Door) {
        const id = d.o.id;
        const p = [d.center.x, d.center.y, d.center.z] as [number, number, number];
        if (id === 'door_front') {
            if (this.items.has('key_brass') && !this.flags.has('padlock_off')) {
                this.flags.add('padlock_off'); bus.emit('sfx', { name: 'unlock', pos: p });
                bus.emit('toast', { text: 'Навесной замок снят. Осталось ещё два: кодовый и засов.', ms: 4500 });
            } else {
                bus.emit('door:locked', { id, pos: p });
                bus.emit('toast', { text: this.flags.has('padlock_off') ? 'Кодовая панель без питания. Тяжёлый засов не поддаётся.' : 'Три замка: навесной, кодовая панель и тяжёлый засов.', ms: 4500 });
                this.flags.add('seen_front');
            }
            this.updateObjective(); this.save();
            return;
        }
        if (id === 'door_tenant' && d.locked) {
            if (this.sideOf(d) > 0) { bus.emit('door:locked', { id, pos: p }); bus.emit('toast', { text: 'Дверь заперта снаружи на засов.' }); return; }
            d.locked = false; bus.emit('sfx', { name: 'unlock', pos: p }); this.save(); return;
        }
        if (d.locked) {
            if (d.keyId && this.items.has(d.keyId)) { d.locked = false; bus.emit('sfx', { name: 'unlock', pos: p }); bus.emit('toast', { text: 'Отперто.' }); this.save(); return; }
            bus.emit('door:locked', { id, pos: p });
            bus.emit('toast', { text: id === 'door_archive' ? 'Металлическая дверь с электронным замком. Панель не горит.' : 'Заперто.' });
            return;
        }
        const speed = this.playerCrouched() ? 'slow' : this.playerRunning() ? 'fast' : 'normal';
        d.setOpen(!d.open, this.playerPos(), speed);
        this.save();
    }

    /** The tenant's wardrobe hides the loose panel to the box room (tutorial escape). */
    private setupWardrobe() {
        const w = this.props.entities.get('wardrobe_tenant');
        if (w) {
            const { body } = this.physics.createKinematicBox(Math.max(w.half.x - 0.02, 0.1), w.half.y, Math.max(w.half.z - 0.02, 0.1));
            this.wardrobe = { entity: w.entity, body, start: w.entity.getPosition().clone(), t: this.flags.has('wardrobe_moved') ? 1 : 0, moving: false, center: w.center, half: w.half };
            this.syncWardrobe();
            const pos = new pc.Vec3(w.center.x + w.half.x, w.center.y, w.center.z);
            const label = this.flags.has('wardrobe_seen') ? 'Сдвинуть шкаф' : 'Осмотреть шкаф';
            void label;
            this.ix.add({
                id: 'wardrobe', pos: () => pos, radius: 0.5,
                label: () => this.flags.has('wardrobe_moved') ? null : this.flags.has('wardrobe_seen') ? 'Сдвинуть шкаф' : 'Осмотреть шкаф',
                act: () => {
                    if (!this.flags.has('wardrobe_seen')) { this.flags.add('wardrobe_seen'); bus.emit('toast', { text: 'Из-за шкафа тянет холодом. Его можно сдвинуть вдоль стены.' }); return; }
                    this.flags.add('wardrobe_moved'); this.wardrobe!.moving = true;
                    bus.emit('sfx', { name: 'furniture', pos: [pos.x, pos.y, pos.z] });
                    bus.emit('noise', { pos: [pos.x, pos.y, pos.z], radius: 9, source: 'furniture' });
                    this.updateObjective(); this.save();
                }
            });
        }
    }

    private syncWardrobe() {
        const w = this.wardrobe!;
        const e = w.t * w.t * (3 - 2 * w.t);
        const p = w.start.clone().add(new pc.Vec3(0, 0, -1.05 * e)); // slides along the wall, stays flush
        w.entity.setPosition(p);
        const off = w.center.clone().sub(w.start);
        const c = p.clone().add(off);
        w.body.setNextKinematicTranslation({ x: c.x, y: c.y, z: c.z });
        w.body.setTranslation({ x: c.x, y: c.y, z: c.z }, true);
    }

    update(dt: number) {
        if (this.wardrobe?.moving) {
            this.wardrobe.t = Math.min(1, this.wardrobe.t + dt / 1.4);
            this.syncWardrobe();
            // If the player stands where the wardrobe is going, push them along instead of clipping into them.
            const w = this.wardrobe;
            const c = w.entity.getPosition().clone().add(w.center.clone().sub(w.start));
            const p = this.playerPos();
            const r = 0.3;
            const inX = p.x > c.x - w.half.x - r && p.x < c.x + w.half.x + r;
            const lead = c.z - w.half.z; // north edge, the side it moves towards
            if (inX && p.z < c.z && p.z > lead - r) this.pushPlayer(0, lead - r - 0.02 - p.z);
            if (w.t >= 1) { w.moving = false; this.unstuckPlayer(); }
        }
    }

    updateObjective() {
        let o = 'Выбраться из комнаты';
        if (this.flags.has('wardrobe_moved')) o = 'Осмотреть дом и найти выход';
        if (this.flags.has('seen_front')) o = 'Входная дверь: найти ключ от навесного замка';
        if (this.flags.has('padlock_off')) o = 'Входная дверь: включить питание и узнать код';
        this.hud.setObjective(`Ночь ${this.night} · ${o}`);
    }

    save() {
        const doors: SaveData['doors'] = {};
        for (const d of this.doors.doors.values()) doors[d.o.id] = { locked: d.locked, open: d.open };
        const data: SaveData = { v: 1, items: [...this.items], flags: [...this.flags], doors, night: this.night };
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* storage unavailable */ }
    }

    private load() {
        try {
            const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as SaveData | null;
            if (!d || d.v !== 1) return;
            d.items.forEach(i => this.items.add(i)); d.flags.forEach(f => this.flags.add(f)); this.night = d.night;
            for (const [id, s] of Object.entries(d.doors)) {
                const door = this.doors.get(id); if (!door) continue;
                door.locked = s.locked;
                if (s.open) { door.open = true; door.angle = door.target = 1; }
            }
        } catch { /* corrupted save: start fresh */ }
    }
}
