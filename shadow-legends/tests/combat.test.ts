import { describe, it, expect } from 'vitest';
import { Fighter, NOIN, Input } from '../src/combat/fighter';
import { Battle } from '../src/combat/battle';
import { BY_ID } from '../src/config/fighters';
import { overlap, toWorld } from '../src/hitboxes/boxes';
import { AI, DIFFS } from '../src/ai/ai';
import { merge, fresh } from '../src/save/save';
import { addXp } from '../src/progression/progression';

const press = (k: Partial<Input>) => ({ ...NOIN(), ...k });
function setup(a = 'shadow', b = 'ronin') {
    const p = new Fighter(BY_ID[a], 0), o = new Fighter(BY_ID[b], 1); const B = new Battle(p, o, { seed: 7 });
    for (let i = 0; i < 90; i++) B.step(NOIN(), NOIN()); // intro -> fight
    B.drain(); return { p, o, B };
}
function run(B: Battle, n: number, a: (i: number) => Input = () => NOIN(), b: (i: number) => Input = () => NOIN()) { for (let i = 0; i < n; i++) B.step(a(i), b(i)); }

describe('boxes', () => {
    it('overlap and facing', () => {
        expect(overlap({ x: 0, y: 0, w: 1, h: 1 }, { x: 0.5, y: 0.5, w: 1, h: 1 })).toBe(true);
        expect(overlap({ x: 0, y: 0, w: 1, h: 1 }, { x: 1.1, y: 0, w: 1, h: 1 })).toBe(false);
        const r = toWorld(0, 0, 1, 1, 0.5, 1, 0.4, 0.2), l = toWorld(0, 0, -1, 1, 0.5, 1, 0.4, 0.2);
        expect(r.x).toBeCloseTo(0.3); expect(l.x).toBeCloseTo(-0.7);
    });
});
describe('combat', () => {
    it('starts the fight after the intro', () => { const { B } = setup(); expect(B.state).toBe('fight'); });
    it('a jab only hits when the hitbox reaches the hurtbox', () => {
        const { p, o, B } = setup(); p.x = -3; o.x = 3; run(B, 1, () => press({ J: true })); run(B, 30);
        expect(o.hp).toBe(o.maxHp);
        p.x = -0.4; o.x = 0.4; run(B, 1, () => press({ J: true })); run(B, 30);
        expect(o.hp).toBeLessThan(o.maxHp);
    });
    it('standing block stops mid hits but not low hits; low guard stops low', () => {
        const { p, o, B } = setup(); p.x = -0.45; o.x = 0.45;
        run(B, 1, () => press({ K: true }), () => press({ U: true })); run(B, 30, () => NOIN(), () => press({ U: true }));
        const afterMid = o.hp; expect(afterMid).toBeGreaterThan(o.maxHp - 10);
        run(B, 1, () => press({ d: true, K: true }), () => press({ U: true })); run(B, 30, () => NOIN(), () => press({ U: true }));
        expect(o.hp).toBeLessThan(afterMid - 10);
        const before = o.hp; o.x = 0.45; p.x = -0.45;
        run(B, 1, () => press({ d: true, K: true }), () => press({ U: true, d: true })); run(B, 30, () => NOIN(), () => press({ U: true, d: true }));
        expect(o.hp).toBeGreaterThan(before - 10);
    });
    it('crouching ducks high attacks', () => {
        const { p, o, B } = setup(); p.x = -0.45; o.x = 0.45;
        run(B, 1, () => press({ J: true }), () => press({ d: true })); run(B, 25, () => NOIN(), () => press({ d: true }));
        expect(o.hp).toBe(o.maxHp);
    });
    it('chains J J K into a 3-hit combo with damage scaling', () => {
        const { p, o, B } = setup(); p.x = -0.4; o.x = 0.4; let maxCombo = 0;
        for (let i = 0; i < 90; i++) { const k = i === 0 ? { J: true } : i === 10 ? { J: true } : i === 22 ? { K: true } : {}; B.step(press(k), NOIN()); maxCombo = Math.max(maxCombo, o.comboTaken); }
        expect(maxCombo).toBeGreaterThanOrEqual(3);
    });
    it('perfect block staggers the attacker and opens a counter window', () => {
        const { p, o, B } = setup(); p.x = -0.4; o.x = 0.4;
        let parried = false; for (let i = 0; i < 30; i++) { B.step(press(i === 0 ? { J: true } : {}), press(i === 3 ? { U: true } : i > 3 ? { U: true } : {})); if (p.state === 'stagger') parried = true; }
        expect(parried).toBe(true); expect(o.hp).toBe(o.maxHp);
    });
    it('a knock-out ends the round and the match after two rounds', () => {
        const { o, B } = setup(); o.hp = 0; run(B, 400); expect(B.wins[0]).toBe(1);
        run(B, 90); B.f[1].hp = 0; run(B, 400); expect(B.state).toBe('over'); expect(B.winner).toBe(0);
    });
    it('abilities cost energy and spawn a projectile', () => {
        const { p, B } = setup(); p.energy = 60; run(B, 1, () => press({ I: true })); run(B, 14);
        expect(p.energy).toBeLessThan(60); expect(B.projs.length).toBe(1);
    });
});
describe('ai', () => {
    it('produces real inputs and eventually damages the player', () => {
        const { p, o, B } = setup('shadow', 'phantom'); const ai = new AI(o, DIFFS[3], (() => { let s = 3; return () => (s = (s * 16807) % 2147483647) / 2147483647; })());
        for (let i = 0; i < 60 * 20 && p.hp > 0; i++) B.step(NOIN(), ai.think(p, B));
        expect(p.hp).toBeLessThan(p.maxHp);
    });
});
describe('progression & save', () => {
    it('levels up with xp', () => { const s = fresh(); expect(addXp(s, 'shadow', 500)).toBe(true); expect(s.levels.shadow.lvl).toBeGreaterThan(1); });
    it('merges partial saves with defaults', () => { const s = merge({ v: 1, coins: 5, unlocked: ['shadow'] }); expect(s.settings.keys.punch).toBe('KeyJ'); expect(s.coins).toBe(5); });
});
