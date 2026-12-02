/** Story campaign: 6 chapters (5 clans + the King). Each mission = one fight; the last mission of a chapter is its boss. */
export interface Line { who: string; text: string }
export interface Mission { opp: string; arena: string; diff: number; intro?: Line[]; reward: number }
export interface Chapter { id: string; title: string; clan: string; arena: string; intro: Line[]; missions: Mission[]; outro: Line[]; unlock?: string[] }
export const STORY: Chapter[] = [
    { id: 'c1', title: 'Глава I. Пробуждение', clan: 'Орден Луны', arena: 'moon_temple',
      intro: [{ who: 'narrator', text: 'Тысячу лет Врата Теней молчали. Этой ночью они открылись — и из них вышел воин без имени.' }, { who: 'ronin', text: 'Ещё одна тень из Врат? Я убил десятки таких. Обнажи клинок.' }, { who: 'shadow', text: 'Я не враг тебе, самурай. Но если ты не оставишь выбора…' }],
      missions: [{ opp: 'ronin', arena: 'moon_temple', diff: 0, reward: 150 }, { opp: 'phantom', arena: 'cherry_garden', diff: 1, intro: [{ who: 'phantom', text: 'Самурай проиграл? Значит, контракт на тебя стоит дороже.' }], reward: 200 }],
      outro: [{ who: 'ronin', text: 'Ты дерёшься, как воин, а не как демон. Пять кланов ищут силу Врат. Если ты хочешь их закрыть — начни с Севера.' }] },
    { id: 'c2', title: 'Глава II. Северный клан', clan: 'Стальные Стражи', arena: 'frozen_peak',
      intro: [{ who: 'narrator', text: 'На заснеженной вершине стоит монастырь Стальных Стражей. Их предводитель давно перестал быть человеком.' }, { who: 'storm', text: 'Гроза знает твоё имя, путник. Докажи, что ты достоин подняться выше.' }],
      missions: [{ opp: 'storm', arena: 'frozen_peak', diff: 1, reward: 220 }, { opp: 'titan', arena: 'frozen_peak', diff: 1, reward: 250 }, { opp: 'b_iron', arena: 'frozen_peak', diff: 2, intro: [{ who: 'b_iron', text: 'Ни шагу дальше. Врата принадлежат Северу.' }], reward: 500 }],
      outro: [{ who: 'storm', text: 'Доспех пал. Молния покажет тебе путь к Алому клану. Я пойду с тобой.' }], unlock: ['storm'] },
    { id: 'c3', title: 'Глава III. Алое пламя', clan: 'Алый клан', arena: 'fire_kingdom',
      intro: [{ who: 'narrator', text: 'Королевство огня пылает уже сто дней. Алый клан призвал из трещины у Врат демона.' }, { who: 'blaze', text: 'Ты пришёл потушить наш огонь? Сначала попробуй не сгореть сам!' }],
      missions: [{ opp: 'blaze', arena: 'fire_kingdom', diff: 2, reward: 260 }, { opp: 'bloodknight', arena: 'fire_kingdom', diff: 2, reward: 280 }, { opp: 'b_demon', arena: 'volcanic_arena', diff: 2, intro: [{ who: 'b_demon', text: 'Наконец-то достойная жертва!' }], reward: 600 }],
      outro: [{ who: 'blaze', text: 'Демон исчез… а пламя внутри меня наконец спокойно. Пустота следующая — и она уже знает о тебе.' }], unlock: ['blaze'] },
    { id: 'c4', title: 'Глава IV. Клан Пустоты', clan: 'Пустота', arena: 'demon_throne',
      intro: [{ who: 'narrator', text: 'В тронном зале под кровавой луной Мастер Пустоты держит Врата открытыми силой воли.' }, { who: 'void', text: 'Ты — ошибка Врат. Я её исправлю.' }],
      missions: [{ opp: 'void', arena: 'bamboo_forest', diff: 2, reward: 300 }, { opp: 'phantom', arena: 'dark_castle', diff: 3, reward: 300 }, { opp: 'b_void', arena: 'demon_throne', diff: 3, intro: [{ who: 'b_void', text: 'Ты видишь меня? Нет. Ты видишь лишь отражение.' }], reward: 700 }],
      outro: [{ who: 'void', text: 'Мой учитель пал… Я вижу теперь: за Вратами ждёт не сила, а Он. Жнец охраняет последний мост.' }], unlock: ['void'] },
    { id: 'c5', title: 'Глава V. Мост душ', clan: 'Жнецы', arena: 'ancient_bridge',
      intro: [{ who: 'narrator', text: 'Древний мост над бездной — единственная дорога к Небесному дворцу. На нём не возвращаются назад.' }, { who: 'reaper', text: 'Я провожаю души. Твою — провожу лично.' }],
      missions: [{ opp: 'reaper', arena: 'ancient_bridge', diff: 3, reward: 320 }, { opp: 'monk', arena: 'bamboo_forest', diff: 3, reward: 320 }, { opp: 'b_reaper', arena: 'ancient_bridge', diff: 3, intro: [{ who: 'b_reaper', text: 'Мост длиннее твоей жизни, смертный.' }], reward: 800 }],
      outro: [{ who: 'reaper', text: 'Ты прошёл мост, на котором умирали боги. Иди. Король ждёт.' }], unlock: ['reaper'] },
    { id: 'c6', title: 'Глава VI. Король Теней', clan: 'Король Теней', arena: 'sky_palace',
      intro: [{ who: 'narrator', text: 'Над облаками, в Небесном дворце, Король Теней пробуждается от тысячелетнего сна.' }, { who: 'b_king', text: 'Ты — моя тень, мальчик. Ты вышел из Врат, потому что я тебя отпустил.' }, { who: 'shadow', text: 'Тогда я закрою Врата вместе с тобой.' }],
      missions: [{ opp: 'bloodknight', arena: 'dark_castle', diff: 3, reward: 350 }, { opp: 'b_king', arena: 'sky_palace', diff: 4, reward: 1500 }],
      outro: [{ who: 'narrator', text: 'Король Теней пал. Врата закрылись с тихим звоном, похожим на вздох. Воин без имени впервые увидел рассвет.' }, { who: 'shadow', text: 'Теперь у меня есть имя. Тень, которая выбрала свет.' }], unlock: ['eternal'] }
];
