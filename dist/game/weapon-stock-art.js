// Existing pixel-art sources, inspected by weapon shape. Order is basic/refined/rare.
// Families with only one suitable source retain it instead of showing unrelated gear.
const item = number => `./assets/icon-db/items/item${number}.png`;
const farm = file => `./assets/icon-db/farming/${file}.png`;
const potion = number => `./assets/icon-db/potions/item_${String(number).padStart(2, '0')}.png`;
const qualityIndex = Object.freeze({basic:0, refined:1, rare:2});

export const WEAPON_STOCK_ART = Object.freeze(Object.fromEntries([
  ['단궁', [item(147), item(148), item(148)]],
  ['단검', [item(812), item(813), item(830)]],
  ['장창', [item(118), item(120), item(119)]],
  ['한손검', [item(4), item(8), item(4)]],
  ['쌍단검', [item(814), item(829), item(920)]],
  ['지팡이', [item(887), item(881), item(884)]],
  ['마법봉', [item(886), item(882), item(885)]],
  ['대검', [item(9), item(13), item(11)]],
  ['레이피어', [item(923), item(923), item(923)]],
  ['세이버', [item(19), item(13), item(12)]],
  ['철퇴', [item(134), item(135), item(136)]],
  ['사슬낫', [item(110), item(111), item(112)]],
  ['건틀릿', [item(294), item(292), item(291)]],
  ['톤파', [item(921), item(921), item(921)]],
  ['양손망치', [item(71), item(68), item(70)]],
  ['양손도끼', [item(57), item(49), item(56)]],
  ['석궁', [item(149), item(151), item(151)]],
  ['장궁', [item(148), item(152), item(152)]],
  ['중석궁', [item(151), item(151), item(151)]],
  ['손쇠뇌', [item(149), item(149), item(151)]],
  ['전투망치', [item(62), item(64), item(69)]],
  ['전투인형', [item(705), item(704), item(818)]],
  ['한손도끼', [item(41), item(43), item(45)]],
  ['투척 단검', [item(924), item(925), item(819)]],
  ['마도서', [item(627), item(626), item(648)]],
  ['수정구', [item(880), item(548), item(1195)]],
  ['봉', [item(1002), item(887), item(1)]],
  ['치유 지팡이', [item(883), item(881), item(886)]],
  ['투척 약병', [potion(29), potion(38), potion(45)]],
  ['낫', [item(108), item(109), item(107)]],
  ['마력 수정', [item(542), item(546), item(553)]],
  ['마력 건틀릿', [item(291), item(291), item(291)]],
  ['마법 류트', [item(836), item(839), item(855)]],
  ['소환서', [item(628), item(625), item(627)]],
  ['마법 카드', [item(793), item(793), item(793)]],
  ['곤봉', [item(131), item(137), item(133)]],
  ['철제 프라이팬', [farm('130_FryingPan'), farm('130_FryingPan'), farm('130_FryingPan')]],
  ['식칼', [farm('135_Knife'), farm('135_Knife'), farm('135_Knife')]],
  ['창', [item(116), item(117), item(115)]],
].map(([type, icons]) => [type, Object.freeze(icons)])));

export function weaponStockIcon(weaponType, weaponQuality = 'basic') {
  if (!Object.hasOwn(WEAPON_STOCK_ART, weaponType) || !Object.hasOwn(qualityIndex, weaponQuality)) return null;
  return WEAPON_STOCK_ART[weaponType][qualityIndex[weaponQuality]];
}
