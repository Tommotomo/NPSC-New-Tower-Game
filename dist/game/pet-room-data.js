// 멍냥이 방 꾸미기 소품 32종(고양이 방 8슬롯×2 · 강아지 방 8슬롯×2)과 포근함 · 기분 최고 상수.
// 순환 참조를 피하기 위해 다른 게임 모듈을 불러오지 않는 순수 데이터·검증 모듈이다.

export const PET_HAPPY_MINUTES = 24 * 60;
export const PET_ROOM_COZY_MAX = 16;

export const PET_COZY_TIERS = Object.freeze([
  Object.freeze({min:0,  key:'plain', label:'소박함',         combatPct:0,  playBonus:0}),
  Object.freeze({min:3,  key:'cozy',  label:'아늑함',         combatPct:15, playBonus:0}),
  Object.freeze({min:6,  key:'warm',  label:'포근함 가득',    combatPct:30, playBonus:1}),
  Object.freeze({min:10, key:'best',  label:'최고의 보금자리', combatPct:50, playBonus:1}),
]);

export function cozyTier(score = 0) {
  const n = Number(score) || 0;
  return [...PET_COZY_TIERS].reverse().find(t => n >= t.min) || PET_COZY_TIERS[0];
}

const CLOTH_IDS = Object.freeze([
  'item.ranch.cloth.white',
  'item.ranch.cloth.lightbrown',
  'item.ranch.cloth.brown',
  'item.ranch.cloth.grey',
  'item.ranch.cloth.black',
]);
const MIST_HERB_IDS = Object.freeze(['item.yard.crop.z01', 'item.yard.ripe.z01']);

// 552×336 표시 좌표 기준. 바닥 소품은 발끝(x, y), 벽걸이는 중심(x, y).
// w·h는 1:1 픽셀아트 원본의 정확히 2배 크기다.
export const PET_ROOM_SLOTS = Object.freeze({
  cat: Object.freeze([
    Object.freeze({id:'tower',   label:'큰방 놀이터',   x:296, y:168, wall:false, spot:[280,148]}),
    Object.freeze({id:'hideout', label:'큰방 아지트',   x:70,  y:188, wall:false, spot:[54,166]}),
    Object.freeze({id:'rug',     label:'큰방 러그 앞',  x:122, y:238, wall:false, spot:[106,216]}),
    Object.freeze({id:'window',  label:'쪽방 창가',     x:446, y:224, wall:false, spot:[430,196]}),
    Object.freeze({id:'lounge',  label:'쪽방 아래 자리', x:446, y:312, wall:false, spot:[430,274]}),
    Object.freeze({id:'hearth',  label:'큰방 아래 자리', x:224, y:316, wall:false, spot:[208,274]}),
    Object.freeze({id:'wall',    label:'큰방 벽면',     x:316, y:36,  wall:true,  spot:null}),
    Object.freeze({id:'dish',    label:'밥그릇 옆',     x:144, y:308, wall:false, spot:[128,274]}),
  ]),
  dog: Object.freeze([
    Object.freeze({id:'rug',     label:'큰방 러그 앞',   x:342, y:308, wall:false, spot:[326,274]}),
    Object.freeze({id:'house',   label:'큰방 아지트',    x:478, y:310, wall:false, spot:[462,274]}),
    Object.freeze({id:'play',    label:'큰방 위쪽 마루', x:342, y:158, wall:false, spot:[326,140]}),
    Object.freeze({id:'window',  label:'쪽방 볕자리',    x:112, y:158, wall:false, spot:[96,136]}),
    Object.freeze({id:'corner',  label:'큰방 놀이 구석', x:468, y:214, wall:false, spot:[452,190]}),
    Object.freeze({id:'side',    label:'쪽방 러그 위',   x:112, y:228, wall:false, spot:[96,204]}),
    Object.freeze({id:'wall',    label:'현관 옆 벽면',   x:527, y:48,  wall:true,  spot:null}),
    Object.freeze({id:'dish',    label:'밥그릇 옆',      x:268, y:308, wall:false, spot:[252,274]}),
  ]),
});

export const PET_ROOM_PROPS = Object.freeze([
  // 고양이 방 16종
  Object.freeze({id:'cat-tower',     species:'cat', slot:'tower',   name:'2단 캣타워',         file:'cat-tower.png',     w:48, h:56, cozy:2, defaultOwned:false, coins:35, material:null,                                               bossFloor:null, note:'고양이가 꼭대기에 올라가 쉬기 좋다.'}),
  Object.freeze({id:'cat-scratcher', species:'cat', slot:'tower',   name:'스크래쳐 기둥',      file:'cat-scratcher.png', w:36, h:44, cozy:2, defaultOwned:false, coins:15, material:{ids:['loot.Z01.2'],qty:1,label:'송진덩이'},          bossFloor:null, note:'삼줄을 감아 발톱을 갈 수 있는 기둥.'}),
  Object.freeze({id:'cat-house',     species:'cat', slot:'hideout', name:'원목 숨숨집',        file:'cat-house.png',     w:48, h:44, cozy:2, defaultOwned:false, coins:30, material:{ids:CLOTH_IDS,qty:1,label:'양모 옷감'},            bossFloor:null, note:'고양이 귀 지붕 위에 방석이 얹힌 아늑한 원목 숨숨집.'}),
  Object.freeze({id:'cat-wheel',     species:'cat', slot:'hideout', name:'원목 캣휠',          file:'cat-wheel.png',     w:48, h:52, cozy:2, defaultOwned:false, coins:40, material:{ids:['loot.Z01.2'],qty:1,label:'송진덩이'},          bossFloor:null, note:'방 안에서도 신나게 달릴 수 있는 튼튼한 원목 쳇바퀴.'}),
  Object.freeze({id:'cat-yarn',      species:'cat', slot:'rug',     name:'털실 바구니',        file:'cat-yarn.png',      w:36, h:36, cozy:1, defaultOwned:true,  coins:0,  material:null,                                               bossFloor:null, note:'알록달록 털실이 담긴 등나무 바구니.'}),
  Object.freeze({id:'cat-tunnel',    species:'cat', slot:'rug',     name:'종이 터널',          file:'cat-tunnel.png',    w:44, h:32, cozy:2, defaultOwned:false, coins:20, material:{ids:CLOTH_IDS,qty:1,label:'양모 옷감'},            bossFloor:null, note:'숨바꼭질하며 뛰어노는 줄무늬 터널.'}),
  Object.freeze({id:'cat-hammock',   species:'cat', slot:'window',  name:'창가 해먹',          file:'cat-hammock.png',   w:48, h:36, cozy:2, defaultOwned:false, coins:25, material:null,                                               bossFloor:null, note:'쪽방 러그 위에서 볕을 쬐는 작은 해먹.'}),
  Object.freeze({id:'cat-fishbowl',  species:'cat', slot:'window',  name:'유리 어항',          file:'cat-fishbowl.png',  w:32, h:40, cozy:2, defaultOwned:false, coins:25, material:{ids:['loot.Z02.2'],qty:1,label:'강진주'},            bossFloor:null, note:'주황 물고기가 헤엄쳐 시선을 끈다.'}),
  Object.freeze({id:'cat-teaser',    species:'cat', slot:'lounge',  name:'깃털 낚시대 꽂이',   file:'cat-teaser.png',    w:36, h:48, cozy:2, defaultOwned:false, coins:20, material:null,                                               bossFloor:null, note:'형형색색 깃털과 방울 낚시대를 가지런히 꽂아 둔 통.'}),
  Object.freeze({id:'cat-cabinet',   species:'cat', slot:'lounge',  name:'간식·캣닢 찬장',     file:'cat-cabinet.png',   w:48, h:40, cozy:2, defaultOwned:false, coins:25, material:{ids:MIST_HERB_IDS,qty:1,label:'안개 약초'},          bossFloor:null, note:'생선 간식병과 향긋한 캣닢 통을 정리해 둔 작은 찬장.'}),
  Object.freeze({id:'cat-cushion',   species:'cat', slot:'hearth',  name:'분홍 방석',          file:'cat-cushion.png',   w:44, h:36, cozy:1, defaultOwned:true,  coins:0,  material:null,                                               bossFloor:null, note:'러그 아래 볕이 드는 푹신한 방석.'}),
  Object.freeze({id:'cat-stove',     species:'cat', slot:'hearth',  name:'작은 난로',          file:'cat-stove.png',     w:36, h:44, cozy:2, defaultOwned:false, coins:35, material:{ids:['loot.Z05.1'],qty:1,label:'재먹은 철편'},       bossFloor:null, note:'추위를 타는 고양이들의 인기 자리.'}),
  Object.freeze({id:'cat-shelf',     species:'cat', slot:'wall',    name:'벽면 캣워크 선반',   file:'cat-shelf.png',     w:48, h:28, cozy:2, defaultOwned:false, coins:30, material:null,                                               bossFloor:null, note:'벽 높은 곳에서 방을 내려다보는 선반.'}),
  Object.freeze({id:'cat-trophy',    species:'cat', slot:'wall',    name:'구역 기념 액자',     file:'cat-trophy.png',    w:36, h:32, cozy:2, defaultOwned:false, coins:0,  material:null,                                               bossFloor:10,   note:'구역 보스 격퇴 기념 발바닥 액자.'}),
  Object.freeze({id:'cat-bowl',      species:'cat', slot:'dish',    name:'도자기 밥그릇 세트', file:'cat-bowl.png',      w:44, h:32, cozy:1, defaultOwned:true,  coins:0,  material:null,                                               bossFloor:null, note:'사료와 맑은 물을 나란히 담는 식기.'}),
  Object.freeze({id:'cat-catnip',    species:'cat', slot:'dish',    name:'캣닢 화분',          file:'cat-catnip.png',    w:32, h:44, cozy:2, defaultOwned:false, coins:15, material:{ids:MIST_HERB_IDS,qty:2,label:'안개 약초'},          bossFloor:null, note:'향긋한 캣닢 향기가 방에 퍼진다.'}),

  // 강아지 방 16종
  Object.freeze({id:'dog-cushion',   species:'dog', slot:'rug',     name:'대형 쿠션 방석',     file:'dog-cushion.png',   w:48, h:38, cozy:1, defaultOwned:true,  coins:0,  material:null,                                               bossFloor:null, note:'큰 강아지도 편히 눕는 뼈다귀 자수 방석.'}),
  Object.freeze({id:'dog-blanket',   species:'dog', slot:'rug',     name:'담요 바구니',        file:'dog-blanket.png',   w:40, h:36, cozy:2, defaultOwned:false, coins:20, material:{ids:CLOTH_IDS,qty:1,label:'양모 옷감'},            bossFloor:null, note:'포근한 체크 담요를 쌓아 둔 바구니.'}),
  Object.freeze({id:'dog-house',     species:'dog', slot:'house',   name:'원목 강아지 집',     file:'dog-house.png',     w:52, h:48, cozy:2, defaultOwned:false, coins:40, material:{ids:['loot.Z01.2'],qty:1,label:'송진덩이'},          bossFloor:null, note:'박공 기와지붕과 뼈다귀 문패가 달린 포근한 실내 집.'}),
  Object.freeze({id:'dog-tent',      species:'dog', slot:'house',   name:'강아지 티피 텐트',   file:'dog-tent.png',      w:48, h:52, cozy:2, defaultOwned:false, coins:30, material:{ids:CLOTH_IDS,qty:1,label:'양모 옷감'},            bossFloor:null, note:'천막 안에 두툼한 방석을 깔아 둔 강아지 전용 아지트.'}),
  Object.freeze({id:'dog-hurdle',    species:'dog', slot:'play',    name:'어질리티 허들',      file:'dog-hurdle.png',    w:52, h:40, cozy:2, defaultOwned:false, coins:25, material:null,                                               bossFloor:null, note:'실내에서도 폴짝 뛰어놀 수 있는 알록달록 미니 허들.'}),
  Object.freeze({id:'dog-treats',    species:'dog', slot:'play',    name:'뼈다귀 간식 항아리', file:'dog-treats.png',    w:44, h:40, cozy:2, defaultOwned:false, coins:20, material:{ids:['loot.Z02.1'],qty:1,label:'물먹은 삼실'},       bossFloor:null, note:'바삭한 뼈다귀 비스킷과 육포를 담아 둔 간식 받침.'}),
  Object.freeze({id:'dog-sunmat',    species:'dog', slot:'window',  name:'햇살 볕자리 매트',   file:'dog-sunmat.png',    w:48, h:34, cozy:2, defaultOwned:false, coins:25, material:null,                                               bossFloor:null, note:'창가 햇살 아래 낮잠 자기 좋은 직조 매트.'}),
  Object.freeze({id:'dog-planter',   species:'dog', slot:'window',  name:'나무 화분',          file:'dog-planter.png',   w:36, h:44, cozy:2, defaultOwned:false, coins:15, material:{ids:MIST_HERB_IDS,qty:2,label:'안개 약초'},          bossFloor:null, note:'노란 꽃이 핀 싱그러운 실내 화분.'}),
  Object.freeze({id:'dog-toybox',    species:'dog', slot:'corner',  name:'장난감 상자',        file:'dog-toybox.png',    w:40, h:36, cozy:1, defaultOwned:true,  coins:0,  material:null,                                               bossFloor:null, note:'빨간 공과 뼈다귀가 가득 담긴 나무 상자.'}),
  Object.freeze({id:'dog-rope',      species:'dog', slot:'corner',  name:'터그 로프 걸이',     file:'dog-rope.png',      w:36, h:44, cozy:2, defaultOwned:false, coins:20, material:{ids:['loot.Z02.1'],qty:1,label:'물먹은 삼실'},       bossFloor:null, note:'힘차게 당기며 노는 튼튼한 로프 걸이.'}),
  Object.freeze({id:'dog-nosework',  species:'dog', slot:'side',    name:'노즈워크 매트',      file:'dog-nosework.png',  w:48, h:34, cozy:2, defaultOwned:false, coins:30, material:null,                                               bossFloor:null, note:'간식을 숨겨 두고 코로 찾는 알록달록 코담요.'}),
  Object.freeze({id:'dog-stove',     species:'dog', slot:'side',    name:'황동 작은 난로',     file:'dog-stove.png',     w:36, h:44, cozy:2, defaultOwned:false, coins:35, material:{ids:['loot.Z05.1'],qty:1,label:'재먹은 철편'},       bossFloor:null, note:'은은한 온기로 방을 데우는 황동 테두리 난로.'}),
  Object.freeze({id:'dog-leash',     species:'dog', slot:'wall',    name:'산책 목줄 걸이',     file:'dog-leash.png',     w:34, h:30, cozy:2, defaultOwned:false, coins:25, material:null,                                               bossFloor:null, note:'언제든 산책 나갈 수 있게 정리한 목줄 걸이.'}),
  Object.freeze({id:'dog-trophy',    species:'dog', slot:'wall',    name:'구역 기념 액자',     file:'dog-trophy.png',    w:32, h:30, cozy:2, defaultOwned:false, coins:0,  material:null,                                               bossFloor:10,   note:'구역 보스 격퇴 기념 리본 액자.'}),
  Object.freeze({id:'dog-bowl',      species:'dog', slot:'dish',    name:'원목 식기 세트',     file:'dog-bowl.png',      w:48, h:32, cozy:1, defaultOwned:true,  coins:0,  material:null,                                               bossFloor:null, note:'높이가 편안한 원목 사료·물그릇 세트.'}),
  Object.freeze({id:'dog-fountain',  species:'dog', slot:'dish',    name:'도자기 물 분수대',   file:'dog-fountain.png',  w:40, h:38, cozy:2, defaultOwned:false, coins:25, material:{ids:['loot.Z02.2'],qty:1,label:'강진주'},            bossFloor:null, note:'시원한 물이 졸졸 흐르는 도자기 분수대.'}),
]);

export const petPropById = new Map(PET_ROOM_PROPS.map(p => [p.id, p]));
export const DEFAULT_OWNED_PET_PROPS = Object.freeze(PET_ROOM_PROPS.filter(p => p.defaultOwned).map(p => p.id));

const DEFAULT_PLACED = Object.freeze({
  cat: Object.freeze({tower:null, hideout:null, rug:'cat-yarn', window:null, lounge:null, hearth:'cat-cushion', wall:null, dish:'cat-bowl'}),
  dog: Object.freeze({rug:'dog-cushion', house:null, play:null, window:null, corner:'dog-toybox', side:null, wall:null, dish:'dog-bowl'}),
});

export function defaultPlacedFor(species) {
  return {...(DEFAULT_PLACED[species] || DEFAULT_PLACED.cat)};
}

export const PET_ROOM_WALLPAPERS = Object.freeze([
  Object.freeze({id:'cream',    label:'크림',       swatch:'#DECDAA', sub:'#D3BC99', isDefault:true}),
  Object.freeze({id:'peach',    label:'살구 블러쉬', swatch:'#ECCAC0', sub:'#DFB6AA'}),
  Object.freeze({id:'sage',     label:'세이지 민트', swatch:'#CFE0CC', sub:'#BCD1B9'}),
  Object.freeze({id:'sky',      label:'맑은 하늘',   swatch:'#C9DCE8', sub:'#B5CCE0'}),
  Object.freeze({id:'lavender', label:'라벤더',     swatch:'#DAD0E8', sub:'#C7BADA'}),
  Object.freeze({id:'butter',   label:'버터 옐로',   swatch:'#EDE0B2', sub:'#DEC994'}),
  Object.freeze({id:'slate',    label:'딥 슬레이트', swatch:'#586370', sub:'#4A5461'}),
]);
export const PET_ROOM_ACCENTS = Object.freeze([
  Object.freeze({id:'sage',     label:'세이지 그린',   swatch:'#8AC290', sub:'#4D8A7E', isDefault:true}),
  Object.freeze({id:'rose',     label:'로즈 핑크',     swatch:'#F48FB1', sub:'#B54771'}),
  Object.freeze({id:'sky',      label:'파우더 블루',   swatch:'#9CCAE8', sub:'#5A8CB3'}),
  Object.freeze({id:'honey',    label:'허니 머스타드', swatch:'#F4C44E', sub:'#B5781A'}),
  Object.freeze({id:'lavender', label:'라벤더',       swatch:'#B49CD4', sub:'#6E5896'}),
  Object.freeze({id:'orange',   label:'오렌지',       swatch:'#F29849', sub:'#B05418'}),
  Object.freeze({id:'cream',    label:'바닐라 크림',   swatch:'#E5D9C3', sub:'#A19077'}),
]);
export const wallpaperById = new Map(PET_ROOM_WALLPAPERS.map(w => [w.id, w]));
export const accentById = new Map(PET_ROOM_ACCENTS.map(a => [a.id, a]));

export function defaultThemeFor() {
  return {wallpaper: 'cream', accent: 'sage'};
}

export function initialPetRoom() {
  return {
    v: 1,
    owned: [...DEFAULT_OWNED_PET_PROPS],
    placed: {
      cat: defaultPlacedFor('cat'),
      dog: defaultPlacedFor('dog'),
    },
  };
}

const plain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

export function validPetRoom(pr) {
  if (!plain(pr) || pr.v !== 1) return false;
  if (!Array.isArray(pr.owned) || new Set(pr.owned).size !== pr.owned.length) return false;
  if (!pr.owned.every(id => typeof id === 'string' && petPropById.has(id))) return false;
  if (!plain(pr.placed)) return false;
  for (const species of ['cat', 'dog']) {
    const map = pr.placed[species];
    if (!plain(map)) return false;
    const validSlots = new Set(PET_ROOM_SLOTS[species].map(s => s.id));
    for (const [slotId, propId] of Object.entries(map)) {
      if (!validSlots.has(slotId)) return false;
      if (propId === null) continue;
      const prop = petPropById.get(propId);
      if (!prop || prop.species !== species || prop.slot !== slotId) return false;
    }
  }
  if (!Object.keys(pr.placed).every(sp => sp === 'cat' || sp === 'dog')) return false;
  if (pr.theme !== undefined) {
    if (!plain(pr.theme) || !Object.keys(pr.theme).every(sp => sp === 'cat' || sp === 'dog')) return false;
    for (const sp of Object.keys(pr.theme)) {
      const t = pr.theme[sp];
      if (!plain(t)) return false;
      if (t.wallpaper !== undefined && !wallpaperById.has(t.wallpaper)) return false;
      if (t.accent !== undefined && !accentById.has(t.accent)) return false;
    }
  }
  return true;
}

export function petRoomTheme(state, species = 'cat') {
  const sp = species === 'dog' ? 'dog' : 'cat';
  const saved = state?.tower?.yard?.petRoom?.theme?.[sp];
  return {
    wallpaper: saved && wallpaperById.has(saved.wallpaper) ? saved.wallpaper : 'cream',
    accent: saved && accentById.has(saved.accent) ? saved.accent : 'sage',
  };
}

export function petRoomPlaced(state, species = 'cat') {
  const sp = species === 'dog' ? 'dog' : 'cat';
  const saved = state?.tower?.yard?.petRoom?.placed?.[sp];
  const base = defaultPlacedFor(sp);
  if (!plain(saved)) return base;
  const out = {};
  for (const slot of PET_ROOM_SLOTS[sp]) {
    const v = Object.hasOwn(saved, slot.id) ? saved[slot.id] : base[slot.id];
    const prop = typeof v === 'string' ? petPropById.get(v) : null;
    out[slot.id] = prop && prop.species === sp && prop.slot === slot.id ? prop.id : null;
  }
  return out;
}

export function petRoomCozy(state, species = 'cat') {
  const sp = species === 'dog' ? 'dog' : 'cat';
  const placed = petRoomPlaced(state, sp);
  let score = 0;
  let placedCount = 0;
  for (const slot of PET_ROOM_SLOTS[sp]) {
    const id = placed[slot.id];
    const prop = id ? petPropById.get(id) : null;
    if (prop) {
      score += prop.cozy;
      placedCount++;
    }
  }
  const tier = cozyTier(score);
  return {
    score,
    max: PET_ROOM_COZY_MAX,
    tier: tier.key,
    label: tier.label,
    combatBonusPct: tier.combatPct,
    playBonus: tier.playBonus,
    placedCount,
    slotCount: PET_ROOM_SLOTS[sp].length,
  };
}
