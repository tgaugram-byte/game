import type { SaveData } from '../save/save';
/** XP / levels per fighter, coins and achievements. */
export const ACHIEVEMENTS: { id: string; name: string; desc: string; reward: number }[] = [
    { id: 'first_win', name: 'Первая кровь', desc: 'Выиграть первый бой.', reward: 100 },
    { id: 'combo5', name: 'Мастер связок', desc: 'Комбо из 5 ударов.', reward: 150 },
    { id: 'combo10', name: 'Танец клинков', desc: 'Комбо из 10 ударов.', reward: 400 },
    { id: 'perfect', name: 'Без единой царапины', desc: 'Выиграть раунд без урона.', reward: 300 },
    { id: 'parry10', name: 'Стальная воля', desc: '10 идеальных блоков.', reward: 200 },
    { id: 'boss_iron', name: 'Сломанная клятва', desc: 'Победить Железного Самурая.', reward: 300 },
    { id: 'boss_demon', name: 'Пепел демона', desc: 'Победить Кровавого Демона.', reward: 300 },
    { id: 'boss_void', name: 'Свет в пустоте', desc: 'Победить Мастера Пустоты.', reward: 300 },
    { id: 'boss_reaper', name: 'Мост пройден', desc: 'Победить Жнеца.', reward: 300 },
    { id: 'boss_king', name: 'Врата закрыты', desc: 'Победить Короля Теней.', reward: 1000 },
    { id: 'survival10', name: 'Несокрушимый', desc: 'Пережить 10 волн в выживании.', reward: 500 },
    { id: 'tournament', name: 'Чемпион арены', desc: 'Выиграть турнир.', reward: 500 },
    { id: 'collector', name: 'Оружейник', desc: 'Собрать 5 видов оружия.', reward: 300 }
];
export function xpFor(lvl: number) { return 100 + lvl * 80; }
export function addXp(s: SaveData, id: string, xp: number): boolean {
    const L = s.levels[id] ||= { lvl: 1, xp: 0 }; L.xp += xp; let up = false;
    while (L.lvl < 20 && L.xp >= xpFor(L.lvl)) { L.xp -= xpFor(L.lvl); L.lvl++; up = true; }
    return up;
}
export function grant(s: SaveData, id: string): { name: string; reward: number } | null {
    if (s.achievements.includes(id)) return null; const a = ACHIEVEMENTS.find(x => x.id === id); if (!a) return null;
    s.achievements.push(id); s.coins += a.reward; return a;
}
