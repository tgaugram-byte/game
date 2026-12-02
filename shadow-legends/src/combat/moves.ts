/**
 * Move table. Frames at 60 Hz: st = startup, ac = active, rc = recovery.
 * hb = [forward centre, centre height, width, height] in metres (scaled by fighter size; weapon moves add reach).
 * lvl: high (ducked by crouching, blocked standing), mid (blocked any guard), low (blocked only by low guard).
 * cancel: button -> follow-up move (combo chains). kd = knockdown. wpn = uses weapon reach/damage.
 */
export type Btn = 'J' | 'K' | 'L' | 'I';
export interface Move {
    id: string; name: string; st: number; ac: number; rc: number; dmg: number; hb: [number, number, number, number];
    lvl: 'high' | 'mid' | 'low'; kb: [number, number]; hs: number; bs: number; kd?: boolean; wpn?: boolean; air?: boolean; crouch?: boolean;
    cancel?: Partial<Record<Btn, string>>; pose: [string, string]; dash?: [number, number]; sfx?: 'light' | 'heavy'; throw?: boolean; slam?: boolean;
    multi?: number; guardBreak?: boolean; cast?: boolean; ult?: boolean; ender?: boolean;
}
const M = (m: Move) => m;
export const MOVES: Record<string, Move> = {
    jab: M({ id: 'jab', name: 'Удар', st: 5, ac: 3, rc: 10, dmg: 30, hb: [0.55, 1.35, 0.6, 0.35], lvl: 'high', kb: [1.2, 0], hs: 16, bs: 10, wpn: true, cancel: { J: 'jab2', K: 'kick', L: 'heavy' }, pose: ['jabW', 'jabS'], sfx: 'light' }),
    jab2: M({ id: 'jab2', name: 'Двойной удар', st: 5, ac: 3, rc: 11, dmg: 34, hb: [0.58, 1.3, 0.6, 0.4], lvl: 'high', kb: [1.3, 0], hs: 17, bs: 10, wpn: true, cancel: { J: 'jab3', K: 'kickH', L: 'heavy' }, pose: ['jab2W', 'jab2S'], sfx: 'light' }),
    jab3: M({ id: 'jab3', name: 'Тройной удар', st: 7, ac: 4, rc: 15, dmg: 46, hb: [0.65, 1.15, 0.75, 0.6], lvl: 'mid', kb: [3, 0], hs: 20, bs: 12, wpn: true, cancel: { K: 'spin', L: 'upper' }, pose: ['jab3W', 'jab3S'], sfx: 'light' }),
    kick: M({ id: 'kick', name: 'Удар ногой', st: 7, ac: 4, rc: 13, dmg: 44, hb: [0.78, 0.95, 0.72, 0.35], lvl: 'mid', kb: [2, 0], hs: 18, bs: 11, cancel: { K: 'kickH', J: 'jab' }, pose: ['kickW', 'kickS'], sfx: 'light' }),
    kickH: M({ id: 'kickH', name: 'Высокий удар ногой', st: 8, ac: 4, rc: 15, dmg: 54, hb: [0.8, 1.45, 0.68, 0.42], lvl: 'high', kb: [2.6, 0], hs: 20, bs: 12, cancel: { K: 'spin', L: 'heavy' }, pose: ['kickHW', 'kickHS'], sfx: 'light' }),
    spin: M({ id: 'spin', name: 'Удар с разворота', st: 10, ac: 5, rc: 18, dmg: 72, hb: [0.85, 1.25, 0.9, 0.55], lvl: 'high', kb: [4.5, 3], hs: 24, bs: 14, kd: true, pose: ['spinW', 'spinS'], sfx: 'heavy', ender: true }),
    heavy: M({ id: 'heavy', name: 'Сильный удар', st: 14, ac: 5, rc: 20, dmg: 92, hb: [0.7, 1.15, 0.9, 0.8], lvl: 'mid', kb: [4.2, 0], hs: 26, bs: 18, wpn: true, guardBreak: true, pose: ['heavyW', 'heavyS'], sfx: 'heavy', ender: true }),
    upper: M({ id: 'upper', name: 'Апперкот', st: 8, ac: 4, rc: 18, dmg: 66, hb: [0.5, 1.45, 0.55, 0.9], lvl: 'mid', kb: [1.4, 8.2], hs: 30, bs: 14, kd: true, cancel: { K: 'fly' }, pose: ['upW', 'upS'], sfx: 'heavy' }),
    fly: M({ id: 'fly', name: 'Удар в прыжке', st: 6, ac: 7, rc: 16, dmg: 64, hb: [0.75, 1.2, 0.8, 0.6], lvl: 'high', kb: [5, 3], hs: 26, bs: 14, kd: true, dash: [5.5, 6.5], pose: ['flyW', 'flyS'], sfx: 'heavy', ender: true }),
    lowk: M({ id: 'lowk', name: 'Низкий удар ногой', st: 6, ac: 3, rc: 11, dmg: 32, hb: [0.82, 0.2, 0.75, 0.32], lvl: 'low', kb: [1.4, 0], hs: 17, bs: 10, crouch: true, cancel: { J: 'upper', K: 'sweep' }, pose: ['lowkW', 'lowkS'], sfx: 'light' }),
    sweep: M({ id: 'sweep', name: 'Подсечка', st: 10, ac: 4, rc: 20, dmg: 52, hb: [0.88, 0.15, 1.0, 0.3], lvl: 'low', kb: [1.5, 2.5], hs: 26, bs: 14, crouch: true, kd: true, pose: ['sweepW', 'sweepS'], sfx: 'heavy', ender: true }),
    lowp: M({ id: 'lowp', name: 'Удар из приседа', st: 5, ac: 3, rc: 10, dmg: 26, hb: [0.62, 0.8, 0.55, 0.32], lvl: 'mid', kb: [1, 0], hs: 15, bs: 9, crouch: true, wpn: true, cancel: { J: 'upper', K: 'lowk' }, pose: ['lowpW', 'lowpS'], sfx: 'light' }),
    airp: M({ id: 'airp', name: 'Удар в воздухе', st: 5, ac: 7, rc: 8, dmg: 40, hb: [0.55, 0.85, 0.65, 0.65], lvl: 'high', kb: [2, 0], hs: 18, bs: 10, air: true, wpn: true, cancel: { L: 'slam' }, pose: ['airPW', 'airPS'], sfx: 'light' }),
    airk: M({ id: 'airk', name: 'Ногой в воздухе', st: 5, ac: 9, rc: 8, dmg: 48, hb: [0.65, 0.45, 0.75, 0.55], lvl: 'high', kb: [2.5, 0], hs: 19, bs: 10, air: true, cancel: { L: 'slam' }, pose: ['airKW', 'airKS'], sfx: 'light' }),
    slam: M({ id: 'slam', name: 'Удар о землю', st: 6, ac: 40, rc: 18, dmg: 78, hb: [0.45, 0.3, 1.1, 0.8], lvl: 'high', kb: [3, 5], hs: 28, bs: 16, air: true, kd: true, slam: true, wpn: true, pose: ['slamW', 'slamS'], sfx: 'heavy', ender: true }),
    dashslash: M({ id: 'dashslash', name: 'Рывок с разрезом', st: 4, ac: 5, rc: 12, dmg: 54, hb: [0.6, 1.1, 0.8, 0.7], lvl: 'mid', kb: [2.5, 0], hs: 20, bs: 12, wpn: true, dash: [6, 0], cancel: { L: 'heavy', J: 'jab2' }, pose: ['jab3W', 'jab3S'], sfx: 'light' }),
    counter: M({ id: 'counter', name: 'Контратака', st: 3, ac: 4, rc: 12, dmg: 80, hb: [0.65, 1.15, 0.85, 0.8], lvl: 'mid', kb: [3, 0], hs: 26, bs: 12, wpn: true, cancel: { L: 'throw', K: 'spin' }, pose: ['jab2W', 'jab2S'], sfx: 'heavy' }),
    throw: M({ id: 'throw', name: 'Бросок', st: 6, ac: 3, rc: 22, dmg: 90, hb: [0.5, 1.0, 0.55, 1.2], lvl: 'mid', kb: [-4, 6], hs: 30, bs: 0, throw: true, kd: true, pose: ['throwW', 'throwS'], sfx: 'heavy', ender: true }),
    cast: M({ id: 'cast', name: 'Способность', st: 12, ac: 6, rc: 18, dmg: 0, hb: [0, 0, 0, 0], lvl: 'mid', kb: [0, 0], hs: 0, bs: 0, cast: true, pose: ['castW', 'castS'] }),
    ult: M({ id: 'ult', name: 'УЛЬТИМЕЙТ', st: 24, ac: 36, rc: 24, dmg: 52, hb: [0.6, 1.0, 1.6, 2.0], lvl: 'mid', kb: [1.2, 1.5], hs: 20, bs: 12, multi: 6, ult: true, wpn: true, pose: ['heavyW', 'jab3S'], sfx: 'heavy' })
};
