import * as pc from 'playcanvas';
import { LEVELS, ROOMS, WALL_EXT, WALL_INT, type LevelId } from '../level/LevelData';
import type { Physics } from '../physics/Physics';
import type { BoxCollider } from '../level/ArchitectureBuilder';

/** CC0 furniture from Poly Haven (see CREDITS.md). Positions follow docs/LEVEL_DESIGN.md rooms. */
/**
 * Furniture layout. Models are CC0 (Poly Haven, see CREDITS.md) at real-world scale unless `fit` is given.
 * `wall` + `at`: the piece stands with its back flush against that wall of `room`, facing into the room
 * (model front = +Z), centred at `at` along the wall. Otherwise `x`/`z` place it freely.
 */
export interface Placement {
    model: string; room: string;
    wall?: 'N' | 'S' | 'E' | 'W'; at?: number;
    x?: number; z?: number; rot?: number; turn?: number;
    fit?: number; id?: string; noCollide?: boolean; movable?: boolean; y?: number; on?: string;
}

const W = (model: string, room: string, wall: 'N' | 'S' | 'E' | 'W', at: number, o: Partial<Placement> = {}): Placement => ({ model, room, wall, at, ...o });
const F = (model: string, room: string, x: number, z: number, rot: number, o: Partial<Placement> = {}): Placement => ({ model, room, x, z, rot, ...o });

export const PLACEMENTS: Placement[] = [
    // F10 tenant room: narrow single bed, nightstand with lamp, wardrobe hiding the loose panel, the tenant's suitcase
    W('GothicCabinet_01', 'F10', 'W', 12.2, { fit: 1.1, id: 'wardrobe_tenant', movable: true }),
    W('old_bed_frame', 'F10', 'E', 11.95, { fit: 1.85, id: 'bed_tenant' }),
    W('ClassicNightstand_01', 'F10', 'E', 11.08, { id: 'nightstand_tenant' }),
    F('vintage_suitcase', 'F10', 8.65, 12.3, 20, { fit: 0.7, noCollide: true }),
    W('fancy_picture_frame_01', 'F10', 'E', 11.95, { y: 1.5, fit: 0.5, noCollide: true }),
    // F11 guest room: resident 6 left in a hurry
    W('GothicBed_01', 'F11', 'E', 11.75, { id: 'bed_guest' }),
    W('ClassicNightstand_01', 'F11', 'N', 17.45, { id: 'nightstand_guest' }),
    W('GothicCabinet_01', 'F11', 'W', 11.75, { fit: 1.35, id: 'wardrobe_guest' }),
    F('vintage_suitcase', 'F11', 12.9, 12.25, -15, { fit: 0.7 }),
    F('dining_chair_02', 'F11', 13.7, 11.2, 160),
    // F3 master bedroom
    W('GothicBed_01', 'F3', 'N', 16.4, { id: 'bed_master' }),
    W('ClassicNightstand_01', 'F3', 'N', 17.5, { id: 'nightstand_master' }),
    W('ClassicNightstand_01', 'F3', 'N', 15.3),
    W('GothicCabinet_01', 'F3', 'W', 4.6, { fit: 1.35, id: 'wardrobe_master' }),
    W('vintage_cabinet_01', 'F3', 'E', 4.85, { fit: 1.2, id: 'dresser_master' }),
    F('mantel_clock_01', 'F3', 0, 0, -90, { on: 'dresser_master', noCollide: true }),
    W('ornate_mirror_01', 'F3', 'S', 13.4, { y: 1.15, noCollide: true }),
    F('ArmChair_01', 'F3', 12.7, 0.9, 150),
    // F2 nursery: kept as if Ida still lives here
    W('old_bed_frame', 'F2', 'N', 1.3, { fit: 1.7, id: 'bed_child' }),
    W('wooden_bookshelf_worn', 'F2', 'S', 1.2, { fit: 1.0 }),
    F('Rockingchair_01', 'F2', 5.3, 3.5, -130, { id: 'rocking_child' }),
    F('rubber_duck_toy', 'F2', 2.25, 2.4, 40, { fit: 0.12, noCollide: true }),
    // F7 archive: filing cabinets of the residents
    W('drawer_cabinet', 'F7', 'N', 0.75, { fit: 0.85 }),
    W('drawer_cabinet', 'F7', 'N', 1.65, { fit: 0.85 }),
    W('drawer_cabinet', 'F7', 'N', 2.55, { fit: 0.85 }),
    W('wooden_bookshelf_worn', 'F7', 'E', 7.0, { fit: 1.2 }),
    F('cardboard_box_01', 'F7', 3.9, 8.25, 15),
    // F9 box room: six suitcases of six residents
    W('vintage_suitcase', 'F9', 'S', 0.95, { fit: 0.7 }),
    W('vintage_suitcase', 'F9', 'S', 1.8, { fit: 0.7 }),
    W('vintage_suitcase', 'F9', 'S', 2.65, { fit: 0.7 }),
    W('vintage_suitcase', 'F9', 'W', 11.0, { fit: 0.7 }),
    W('wooden_crate_01', 'F9', 'N', 5.6),
    W('cardboard_box_01', 'F9', 'S', 4.6),
    W('cardboard_box_01', 'F9', 'S', 5.3),
    // F5 linen closet / F6 corridor
    W('steel_frame_shelves_01', 'F5', 'W', 7.0, { fit: 1.0 }),
    W('side_table_01', 'F6', 'N', 13.7),
    W('fancy_picture_frame_01', 'F6', 'N', 5.0, { y: 1.5, fit: 0.45, noCollide: true }),
    // G2 hall
    W('vintage_grandfather_clock_01', 'G2', 'N', 7.65),
    W('painted_wooden_cabinet', 'G2', 'W', 4.3),
    W('side_table_01', 'G2', 'W', 8.3, { id: 'table_hall' }),
    F('vintage_oil_lamp', 'G2', 0, 0, 0, { on: 'table_hall', fit: 0.14, noCollide: true }),
    // G8 living room (Orrin's territory): TV corner, sofa facing it, his armchair and radio
    W('side_table_01', 'G8', 'W', 7.3, { id: 'tv_table' }),
    F('Television_01', 'G8', 0, 0, 90, { on: 'tv_table', noCollide: true }),
    F('Sofa_01', 'G8', 15.0, 7.3, -90),
    F('CoffeeTable_01', 'G8', 13.3, 7.3, 0),
    F('ArmChair_01', 'G8', 16.3, 11.35, -140),
    W('side_table_01', 'G8', 'E', 10.4, { id: 'radio_table' }),
    F('vintage_radio_transceiver', 'G8', 0, 0, -90, { on: 'radio_table', fit: 0.45, noCollide: true }),
    F('Rockingchair_01', 'G8', 11.65, 12.15, 135),
    W('fancy_picture_frame_01', 'G8', 'W', 12.0, { y: 1.5, fit: 0.6, noCollide: true }),
    // G7 dining room: table laid for three, the third chair is a child's
    F('dining_table', 'G7', 14.25, 2.3, 0),
    F('dining_chair_02', 'G7', 12.75, 2.3, 90),
    F('dining_chair_02', 'G7', 15.75, 2.3, -90),
    F('dining_chair_02', 'G7', 14.25, 3.35, 180, { fit: 0.42 }),
    W('vintage_cabinet_01', 'G7', 'E', 2.3, { fit: 1.4, id: 'sideboard' }),
    F('mantel_clock_01', 'G7', 0, 0, -90, { on: 'sideboard', noCollide: true }),
    // G3 kitchen
    W('electric_stove', 'G3', 'W', 1.3),
    W('painted_wooden_cabinet', 'G3', 'N', 5.6, { id: 'cupboard_kitchen' }),
    F('wine_bottles_01', 'G3', 0, 0, 0, { on: 'cupboard_kitchen', noCollide: true }),
    F('dining_table', 'G3', 3.6, 2.9, 0, { fit: 1.8, id: 'table_kitchen' }),
    F('dining_chair_02', 'G3', 3.6, 3.85, 180),
    F('dining_chair_02', 'G3', 2.3, 2.9, 90),
    // G4 pantry
    W('steel_frame_shelves_01', 'G4', 'E', 6.8, { fit: 1.0 }),
    W('wooden_crate_01', 'G4', 'W', 7.45),
    // G6 study (listening room)
    F('dining_table', 'G6', 3.5, 12.25, 0, { fit: 1.7, id: 'desk_study' }),
    F('dining_chair_02', 'G6', 3.5, 11.3, 0),
    F('cassette_player', 'G6', 0, 0, 180, { on: 'desk_study', noCollide: true }),
    F('desk_lamp_arm_01', 'G6', 0, 0, 200, { on: 'desk_study', fit: 0.4, noCollide: true }),
    F('ArmChair_01', 'G6', 1.0, 8.95, 135),
    W('wooden_bookshelf_worn', 'G6', 'W', 12.15, { fit: 1.2 }),
    W('GothicCabinet_01', 'G6', 'E', 12.0, { fit: 1.35, id: 'wardrobe_study' }),
    // Basement
    W('steel_frame_shelves_01', 'B3', 'W', 1.6, { fit: 1.0 }),
    W('steel_frame_shelves_01', 'B3', 'W', 4.2, { fit: 1.0 }),
    W('wooden_crate_01', 'B3', 'S', 6.1, { id: 'crate_cellar' }),
    F('wine_bottles_01', 'B3', 0, 0, 0, { on: 'crate_cellar', noCollide: true }),
    W('power_box_01', 'B4', 'N', 9.75, { y: 1.2, fit: 0.45, id: 'fusebox', noCollide: true }),
    W('metal_tool_chest', 'B4', 'N', 10.55),
    F('barrel_stove', 'B5', 13.0, 1.6, 0, { fit: 0.9 }),
    W('wooden_crate_01', 'B6', 'S', 14.3),
    W('steel_frame_shelves_01', 'B2', 'W', 9.0, { fit: 1.0, id: 'shelf_secret', movable: true }),
    F('dining_chair_02', 'B7', 5.0, 9.0, 0),
    W('side_table_01', 'B7', 'W', 10.4, { id: 'table_b7' }),
    F('cassette_player', 'B7', 0, 0, 90, { on: 'table_b7', noCollide: true }),
    F('caged_hanging_light', 'B7', 5.0, 9.0, 0, { y: 1.8, fit: 0.25, noCollide: true })
];

/** Offsets of items/lamps placed on top of a prop: where on the top surface (centre-relative, metres). */
export const TOP_OFFSETS: Record<string, [number, number]> = {
    cassette_player: [-0.35, 0.1], desk_lamp_arm_01: [0.55, 0.25], wine_bottles_01: [0.2, 0], Television_01: [0, 0],
    vintage_radio_transceiver: [0, 0], mantel_clock_01: [0, 0], vintage_oil_lamp: [0, 0]
};

export class PropSystem {
    readonly colliders: BoxCollider[] = [];
    readonly entities = new Map<string, { entity: pc.Entity; half: pc.Vec3; center: pc.Vec3 }>();
    /** Prop holders per level, for per-floor culling. */
    readonly byLevel: Record<LevelId, pc.Entity[]> = { B: [], G: [], F: [] };
    assets = new Map<string, pc.Asset>();
    constructor(private app: pc.AppBase, private physics: Physics) {}

    async load(base: string, onProgress?: (f: number) => void) {
        if (new URLSearchParams(location.search).has('noprops')) { onProgress?.(1); return; }
        const models = [...new Set(PLACEMENTS.map(p => p.model))];
        const assets = new Map<string, pc.Asset>();
        let done = 0;
        await Promise.all(models.map(m => new Promise<void>(res => {
            const url = `${base}models/props/${m}.glb`;
            const a = new pc.Asset(m, 'container', { url });
            a.once('load', () => { assets.set(m, a); done++; onProgress?.(done / models.length); res(); });
            a.once('error', (e: unknown) => { console.warn('prop failed', m, e); done++; res(); });
            this.app.assets.add(a); this.app.assets.load(a);
        })));
        this.assets = assets;
        for (const p of PLACEMENTS) {
            const a = assets.get(p.model);
            if (!a) continue;
            const room = ROOMS.find(r => r.id === p.room);
            if (!room) { console.warn('placement: unknown room', p.room); continue; }
            const e = (a.resource as any).instantiateRenderEntity() as pc.Entity;
            const holder = new pc.Entity(p.id ?? p.model);
            holder.addChild(e);
            this.app.root.addChild(holder);
            const aabb = this.aabbOf(e);
            const size = Math.max(aabb.halfExtents.x, aabb.halfExtents.z) * 2;
            const s = p.fit && !new URLSearchParams(location.search).has('native') ? p.fit / size : 1;
            e.setLocalScale(s, s, s);
            e.setLocalPosition(-aabb.center.x * s, -(aabb.center.y - aabb.halfExtents.y) * s, -aabb.center.z * s);
            const facing: Record<string, number> = { N: 0, S: 180, W: 90, E: -90 };
            const rot = (p.wall ? facing[p.wall] : (p.rot ?? 0)) + (p.turn ?? 0);
            holder.setEulerAngles(0, rot, 0);
            const floorY = LEVELS[room.level].y;
            const onTop = p.on ? this.entities.get(p.on) : undefined;
            let x = p.x ?? 0, z = p.z ?? 0;
            let y = onTop ? onTop.center.y + onTop.half.y : floorY + (p.y ?? 0);
            if (onTop) { const off = TOP_OFFSETS[p.model] ?? [0, 0]; x = onTop.center.x + off[0]; z = onTop.center.z + off[1]; }
            else if (p.wall) {
                holder.setPosition(0, y, 0);
                const box = this.aabbOf(holder);
                const hx = box.halfExtents.x, hz = box.halfExtents.z;
                const T = (axis: 'h' | 'v', at: number) => { const f = LEVELS[room.level].footprint; const ext = axis === 'h' ? (at === f.z0 || at === f.z1) : (at === f.x0 || at === f.x1); return (ext ? WALL_EXT : WALL_INT) / 2 + 0.012; };
                if (p.wall === 'N') { x = p.at!; z = room.z0 + T('h', room.z0) + hz; }
                if (p.wall === 'S') { x = p.at!; z = room.z1 - T('h', room.z1) - hz; }
                if (p.wall === 'W') { z = p.at!; x = room.x0 + T('v', room.x0) + hx; }
                if (p.wall === 'E') { z = p.at!; x = room.x1 - T('v', room.x1) - hx; }
                x -= box.center.x; z -= box.center.z;
            }
            holder.setPosition(x, y, z);
            this.byLevel[room.level].push(holder);
            const w = this.aabbOf(holder);
            for (const r of holder.findComponents('render') as pc.RenderComponent[]) { r.castShadows = true; r.receiveShadows = true; }
            const half = w.halfExtents.clone(), center = w.center.clone();
            if (p.id) this.entities.set(p.id, { entity: holder, half, center });
            if (!p.noCollide && !p.movable && !p.on && !p.y) this.colliders.push({ center: [center.x, center.y, center.z], half: [Math.max(half.x - 0.03, 0.05), half.y, Math.max(half.z - 0.03, 0.05)] });
        }
        this.physics.addStaticBoxes(this.colliders);
    }

    /** Free-standing instance (used for rooms outside LevelData, e.g. the attic). Returns its world box. */
    spawn(model: string, x: number, y: number, z: number, rot: number, fit?: number, collide = true) {
        const a = this.assets.get(model); if (!a) return null;
        const e = (a.resource as any).instantiateRenderEntity() as pc.Entity;
        const holder = new pc.Entity(model); holder.addChild(e); this.app.root.addChild(holder);
        const bb = this.aabbOf(e); const size = Math.max(bb.halfExtents.x, bb.halfExtents.z) * 2; const s = fit ? fit / size : 1;
        e.setLocalScale(s, s, s); e.setLocalPosition(-bb.center.x * s, -(bb.center.y - bb.halfExtents.y) * s, -bb.center.z * s);
        holder.setPosition(x, y, z); holder.setEulerAngles(0, rot, 0);
        for (const r of holder.findComponents('render') as pc.RenderComponent[]) { r.castShadows = true; r.receiveShadows = true; }
        const w = this.aabbOf(holder);
        if (collide) this.physics.addStaticBoxes([{ center: [w.center.x, w.center.y, w.center.z], half: [Math.max(w.halfExtents.x - 0.03, 0.05), w.halfExtents.y, Math.max(w.halfExtents.z - 0.03, 0.05)] }]);
        this.byLevel.F.push(holder);
        return { entity: holder, center: w.center.clone(), half: w.halfExtents.clone() };
    }

    private aabbOf(e: pc.Entity) {
        const box = new pc.BoundingBox();
        let first = true;
        for (const r of e.findComponents('render') as pc.RenderComponent[]) {
            for (const mi of r.meshInstances) {
                if (first) { box.copy(mi.aabb); first = false; } else box.add(mi.aabb);
            }
        }
        return box;
    }
}
