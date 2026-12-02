import * as pc from 'playcanvas';
import { LEVELS, ROOMS, type LevelId } from '../level/LevelData';
import type { DoorSystem, Door } from '../world/Doors';
import type { InteractionSystem } from '../world/Interaction';
import type { PropSystem } from '../world/Props';
import type { Physics } from '../physics/Physics';
import type { Hud } from '../ui/Hud';
import { bus } from '../core/EventBus';

export interface ItemDef { id: string; name: string; level: LevelId; x: number; y: number; z: number; kind: 'key' | 'note'; title?: string; text?: string; on?: string; ox?: number; oz?: number; }

/** Notes are original writing (docs/GAME_DESIGN.md, section 2). */
export const ITEMS: ItemDef[] = [
    { id: 'note_rules', name: 'Правила дома', level: 'F', x: 9.0, y: 0.01, z: 10.9, kind: 'note', title: 'Правила дома',
        text: '1. После десяти вечера в доме тишина.\n2. Не ходить по второму коридору без необходимости. Половицы старые.\n3. Подвал, кабинет и детская закрыты для жильцов.\n4. Если ночью услышите, что я хожу по дому, оставайтесь в комнате. Я просто проверяю окна.\n5. Дверь вашей комнаты я запираю сам. Так спокойнее нам обоим.\n\nХ. Оррин' },
    { id: 'note_diary6', name: 'Дневник жильца №6', level: 'F', x: 2.6, y: 0.01, z: 12.1, kind: 'note', title: 'Страница из дневника',
        text: '...третью ночь он стоит у моей двери и слушает. Не стучит. Просто дышит, а в коробке на груди гудит лампа.\n\nЗа шкафом в моей комнате отходит задняя стенка, я нашёл щель в чулан. Если он снова запрёт дверь, уйду через неё.\n\nВходная дверь заперта на три замка. Один навесной, ключ он носит с собой или держит у кровати. Второй кодовый, работает от электричества. Свет в подвале он выключил. Третий...\n\nОн говорит, что у меня красивый голос.' },
    { id: 'note_study', name: 'Записка из кабинета', level: 'G', x: 0, y: 0, z: 0, kind: 'note', on: 'desk_study', ox: 0.1, oz: -0.15, title: 'Рабочий журнал, лист 41',
        text: 'Запись шестая не годится. Слишком низкий тембр, Ида так не говорила.\n\nНужен новый жилец. Объявление то же: «Сдаётся комната. Тихий дом. Недорого.»\n\nКод на двери поменять на дату заезда седьмого. Её я не забуду.' },
    { id: 'note_receipt', name: 'Квитанция', level: 'F', x: 0, y: 0, z: 0, kind: 'note', on: 'nightstand_tenant', oz: 0.17, title: 'Квитанция об оплате',
        text: 'Дом №9, Рябиновый спуск.\nКомната на втором этаже, с мебелью.\n\nЖилец №7.\nДата заезда: {DATE}.\nОплачено за месяц вперёд.\n\nПодпись хозяина: Х. Оррин' },
    { id: 'note_tape', name: 'Записка у щитка', level: 'B', x: 10.2, y: 0.01, z: 1.2, kind: 'note', title: 'Записка у щитка',
        text: 'Второй предохранитель держу в погребе, на стеллаже. Без него наверху не работает дверная панель и магнитофон в кабинете.\nСвет в подвале не включать без нужды. Она не любила яркий свет.' },
    { id: 'fuse', name: 'Предохранитель', level: 'B', x: 0, y: 0, z: 0, kind: 'key', on: 'crate_cellar', ox: -0.18 },
    { id: 'hook', name: 'Крюк для люка', level: 'F', x: 4.6, y: 0.01, z: 3.0, kind: 'key' },
    { id: 'tape_final', name: 'Плёнка «Жилец 7»', level: 'B', x: 0, y: 0, z: 0, kind: 'key', on: 'table_b7', ox: 0.12, oz: 0.12 },
    { id: 'note_b7', name: 'Список на стене', level: 'B', x: 0, y: 0, z: 0, kind: 'note', on: 'table_b7', ox: -0.12, oz: -0.12, title: 'Список, приколотый над столом',
        text: '1. Учитель музыки — тембр низкий, не подошёл.\n2. Студентка — хорошее дыхание.\n3. Почтальон — только гласные.\n4. Медсестра — интонация.\n5. Мальчик с вокзала — смех.\n6. Тот, что писал дневник, — шёпот.\n7. ...\n\nЕсли включить всё сразу, она почти говорит. Почти.' },
    { id: 'key_basement', name: 'Ключ от подвала', level: 'G', x: 0, y: 0, z: 0, kind: 'key', on: 'table_kitchen', ox: 0.35, oz: -0.1 },
    { id: 'key_study', name: 'Ключ от кабинета', level: 'F', x: 0, y: 0, z: 0, kind: 'key', on: 'nightstand_guest', ox: 0.1 },
    { id: 'key_nursery', name: 'Ключ от детской', level: 'G', x: 0, y: 0, z: 0, kind: 'key', on: 'desk_study', ox: -0.65, oz: -0.2 },
    { id: 'key_brass', name: 'Латунный ключ', level: 'F', x: 0, y: 0, z: 0, kind: 'key', on: 'nightstand_master', ox: 0.17 }
];

const DOOR_KEYS: Record<string, string> = { door_basement: 'key_basement', door_study: 'key_study', door_nursery: 'key_nursery' };

interface SaveData { v: 1; items: string[]; flags: string[]; doors: Record<string, { locked: boolean; open: boolean }>; night: number; code: string; melody?: number[]; }
const SAVE_KEY = 'tlr.save.v1';

export class Story {
    items = new Set<string>();
    flags = new Set<string>();
    night = 1;
    /** Front-door code = the tenant's arrival date (DDMM), generated per new game. */
    code = (() => { const d = 3 + Math.floor(Math.random() * 25), m = 1 + Math.floor(Math.random() * 11); return String(d).padStart(2, '0') + String(m).padStart(2, '0'); })();
    /** Pipe melody (indices 0..4, thick to thin), generated per new game. */
    melody: number[] = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
    onHide: (spot: pc.Vec3) => void = () => undefined;
    hidePlayer: (pos: pc.Vec3, yaw: number, exit: pc.Vec3) => void = () => undefined;
    ended = false;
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
        this.setupPuzzles();
        this.setupHiding();
        this.updateObjective();
        this.refreshInventory();
    }

    private spawnItems() {
        const paper = new pc.StandardMaterial(); paper.diffuse = new pc.Color(0.82, 0.78, 0.68); paper.gloss = 0.2; paper.update();
        const brass = new pc.StandardMaterial(); brass.diffuse = new pc.Color(0.7, 0.52, 0.22); brass.useMetalness = true; brass.metalness = 1; brass.gloss = 0.65; brass.update();
        for (const it of ITEMS) {
            if (this.items.has(it.id) || (it.kind === 'note' && this.flags.has('read_' + it.id) && false)) continue;
            const e = new pc.Entity(it.id);
            const host = it.on ? this.props.entities.get(it.on) : undefined;
            const y = host ? host.center.y + host.half.y + 0.005 : LEVELS[it.level].y + it.y;
            if (host) { it.x = host.center.x + (it.ox ?? 0); it.z = host.center.z + (it.oz ?? 0); }
            e.setPosition(it.x, y, it.z);
            if (it.id === 'fuse') {
                const fm = new pc.StandardMaterial(); fm.diffuse = new pc.Color(0.85, 0.82, 0.75); fm.gloss = 0.6; fm.update();
                e.addComponent('render', { type: 'cylinder', material: fm }); e.setLocalScale(0.035, 0.08, 0.035); e.setEulerAngles(0, 0, 90); e.translate(0, 0.02, 0);
            } else if (it.kind === 'note') {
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
            this.hud.showNote(it.title ?? it.name, (it.text ?? '').replace('{DATE}', `${this.code.slice(0, 2)}.${this.code.slice(2)}.1986`));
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
        if (id === 'door_front') {
            if (this.flags.has('door_open')) return null;
            if (!this.flags.has('padlock_off')) return this.items.has('key_brass') ? 'Снять навесной замок' : 'Осмотреть дверь';
            if (!this.flags.has('keypad_ok')) return this.flags.has('power') ? 'Ввести код' : 'Кодовая панель';
            return 'Отодвинуть засов';
        }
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
            } else if (this.flags.has('padlock_off') && this.flags.has('power') && !this.flags.has('keypad_ok')) {
                void this.hud.keypad(() => bus.emit('sfx', { name: 'beep', pos: p })).then(code => {
                    if (code === null) return;
                    if (code === this.code) { this.flags.add('keypad_ok'); bus.emit('sfx', { name: 'unlock', pos: p }); bus.emit('toast', { text: 'Панель мигнула зелёным. Остался засов.' }); }
                    else { bus.emit('door:locked', { id, pos: p }); bus.emit('toast', { text: 'Панель коротко пискнула. Неверно.' }); bus.emit('noise', { pos: p, radius: 6, source: 'keypad' }); }
                    this.updateObjective(); this.save();
                });
                return;
            } else if (this.flags.has('keypad_ok')) {
                this.flags.add('door_open'); d.locked = false;
                bus.emit('sfx', { name: 'bolt', pos: p });
                bus.emit('noise', { pos: p, radius: 16, source: 'bolt' });
                bus.emit('toast', { text: 'Засов поддался. Дверь открыта. Бегите.' });
                setTimeout(() => d.setOpen(true, this.playerPos(), 'slow'), 1100);
            } else {
                bus.emit('door:locked', { id, pos: p });
                bus.emit('toast', { text: this.flags.has('padlock_off') ? 'Кодовая панель не горит: в доме нет питания. Засов без кода не сдвинуть.' : 'Три замка: навесной, кодовая панель и тяжёлый засов.', ms: 4500 });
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

    private setupPuzzles() {
        // Fuse box in the basement
        const fb = this.props.entities.get('fusebox');
        const fpos = fb ? fb.center.clone().add(new pc.Vec3(0, 0, 0.15)) : new pc.Vec3(9.75, -1.3, 0.3);
        this.ix.add({
            id: 'fusebox', pos: () => fpos, radius: 0.3,
            label: () => this.flags.has('power') ? null : this.items.has('fuse') ? 'Вставить предохранитель' : 'Щиток',
            act: () => {
                if (!this.items.has('fuse')) { bus.emit('toast', { text: 'В щитке пустое гнездо. Не хватает предохранителя.' }); return; }
                this.flags.add('power'); this.items.delete('fuse'); this.refreshInventory();
                bus.emit('sfx', { name: 'power_on', pos: [fpos.x, fpos.y, fpos.z] });
                bus.emit('noise', { pos: [fpos.x, fpos.y, fpos.z], radius: 30, source: 'power' });
                bus.emit('power', { on: true });
                bus.emit('toast', { text: 'Щелчок. Где-то наверху загудела проводка. Он это услышал.', ms: 4500 });
                this.updateObjective(); this.save();
            }
        });
        // Tape recorder in the study
        const tp = this.props.entities.get('desk_study');
        const tpos = tp ? new pc.Vec3(3.1, tp.center.y + tp.half.y + 0.1, 12.3) : new pc.Vec3(3.1, 0.9, 12.3);
        const lines = [
            'Голос Оррина, запись: «Сеанс двенадцатый. Тише... вот так.»',
            '«Ида говорила тише. Слушай, как она говорила.»',
            '«Седьмой приехал сегодня. Хороший голос. Я записал дату, как всегда.»',
            '«Код двери будет его датой. Число и месяц. Чтобы не забыть, кого я жду.»',
            '«Квитанция у него на тумбочке. Он даже не прочитал её.»'
        ];
        this.ix.add({
            id: 'tape', pos: () => tpos, radius: 0.25,
            label: () => this.flags.has('power') ? 'Включить магнитофон' : 'Магнитофон',
            act: () => {
                if (!this.flags.has('power')) { bus.emit('toast', { text: 'Магнитофон молчит. В доме нет питания.' }); return; }
                bus.emit('noise', { pos: [tpos.x, tpos.y, tpos.z], radius: 8, source: 'tape' });
                lines.forEach((l, i) => setTimeout(() => bus.emit('toast', { text: l, ms: 3600 }), i * 3800));
                this.flags.add('heard_tape'); this.updateObjective(); this.save();
            }
        });
    }

    /** Wardrobes you can hide in. He only checks one if he saw you get in. */
    private setupHiding() {
        for (const id of ['wardrobe_master', 'wardrobe_guest', 'wardrobe_study', 'wardrobe_tenant']) {
            const w = this.props.entities.get(id);
            if (!w) continue;
            const level = w.center.y < -0.3 ? 'B' : w.center.y < 2.9 ? 'G' : 'F';
            const room = ROOMS.find(r => r.level === level && w.center.x > r.x0 && w.center.x < r.x1 && w.center.z > r.z0 && w.center.z < r.z1);
            const rc = room ? new pc.Vec3((room.x0 + room.x1) / 2, 0, (room.z0 + room.z1) / 2) : w.center;
            const depthX = w.half.x < w.half.z;
            const dir = depthX ? new pc.Vec3(Math.sign(rc.x - w.center.x) || 1, 0, 0) : new pc.Vec3(0, 0, Math.sign(rc.z - w.center.z) || 1);
            const depth = depthX ? w.half.x : w.half.z;
            const floorY = LEVELS[level as LevelId].y;
            const front = () => { const c = this.currentCenter(id, w); const v = c.clone().add(dir.clone().mulScalar(depth + 0.05)); v.y = floorY + 1.0; return v; };
            this.ix.add({
                id: 'hide_' + id, pos: front, radius: 0.45,
                label: () => (id === 'wardrobe_tenant' && !this.flags.has('wardrobe_moved')) ? null : 'Спрятаться в шкаф',
                act: () => {
                    const c = this.currentCenter(id, w);
                    const inside = new pc.Vec3(c.x, floorY + 1.45, c.z);
                    const exit = c.clone().add(dir.clone().mulScalar(depth + 0.45)); exit.y = floorY;
                    const yaw = Math.atan2(-dir.x, -dir.z) * pc.math.RAD_TO_DEG;
                    this.hidePlayer(inside, yaw, exit);
                    this.onHide(inside);
                    bus.emit('sfx', { name: 'door_close', pos: [c.x, floorY + 1, c.z], gain: 0.4 });
                    bus.emit('noise', { pos: [c.x, floorY, c.z], radius: 3, source: 'hide' });
                }
            });
        }
    }

    private currentCenter(id: string, w: { entity: pc.Entity; center: pc.Vec3 }) {
        if (id === 'wardrobe_tenant' && this.wardrobe) return this.wardrobe.entity.getPosition().clone().add(this.wardrobe.center.clone().sub(this.wardrobe.start));
        return w.center;
    }

    showNote(title: string, text: string) { bus.emit('sfx', { name: 'paper' }); this.hud.showNote(title, text); }

    ending(kind: 'dawn' | 'bad' | 'signal') {
        if (this.ended) return;
        this.ended = true;
        Story.clearSave();
        const restart = () => { location.href = location.pathname + '?new'; };
        if (kind === 'dawn') this.hud.ending('Рассвет', `Вы выходите во двор. Туман, мокрая трава, где-то за забором первый трамвай.\n\nЗа спиной в доме щёлкает радиоприёмник, и чей-то голос, очень похожий на ваш, тихо говорит: «Тише... я тебя слышу».\n\nНочей пережито: ${this.night}.`, restart);
        else if (kind === 'signal') this.hud.ending('Сигнал', `Над городом в ночном эфире звучат семь голосов. Их слышат таксисты, дежурные, бессонные.\n\nК утру у дома №9 стоят машины с мигалками. Халвард Оррин сидит в кресле у радио и слушает, как говорит его дочь. Он не сопротивляется.\n\nНочей пережито: ${this.night}.`, restart);
        else this.hud.ending('Седьмой голос', 'Пятая ночь. Вы больше не просыпаетесь в своей комнате.\n\nВ кабинете крутится новая бобина. На ней девочка говорит вашим голосом.', restart);
    }

    update(dt: number) {
        if (!this.ended && this.flags.has('door_open')) {
            const p = this.playerPos();
            if (p.z > 13.25 && p.y > -0.5 && p.y < 1.5) this.ending('dawn');
        }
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
        if (this.flags.has('padlock_off')) o = this.flags.has('power') ? 'Входная дверь: узнать код' : 'Входная дверь: включить питание (подвал)';
        if (this.flags.has('keypad_ok')) o = 'Отодвинуть засов и уйти';
        if (this.flags.has('door_open')) o = 'Бежать';
        if (this.items.has('tape_final') && !this.flags.has('door_open')) o += ' · или пустить плёнку в эфир с чердака';
        this.hud.setObjective(`Ночь ${this.night} · ${o}`);
    }

    save() {
        const doors: SaveData['doors'] = {};
        for (const d of this.doors.doors.values()) doors[d.o.id] = { locked: d.locked, open: d.open };
        const data: SaveData = { v: 1, items: [...this.items], flags: [...this.flags], doors, night: this.night, code: this.code, melody: this.melody };
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* storage unavailable */ }
    }

    private load() {
        try {
            const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as SaveData | null;
            if (!d || d.v !== 1) return;
            d.items.forEach(i => this.items.add(i)); d.flags.forEach(f => this.flags.add(f)); this.night = d.night; if (d.code) this.code = d.code; if (d.melody?.length === 5) this.melody = d.melody;
            for (const [id, s] of Object.entries(d.doors)) {
                const door = this.doors.get(id); if (!door) continue;
                door.locked = s.locked;
                if (s.open) { door.open = true; door.angle = door.target = 1; }
            }
        } catch { /* corrupted save: start fresh */ }
    }
}
