import {placeById, PRACTICE} from './data.js';
import {derivedView,withDerivedCache} from './derived-cache.js';
import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {changePlayResource} from './play-resources.js';
import {manaRecoveryDescription} from './mana-recovery.js';
import {validInventoryAcquisitions} from './inventory-acquisitions.js';
import {formatMoney} from './currency.js';
import {transactBank,validBank} from './bank.js';
import {spendMailCoupon,usableMailCoupon} from './random-mail.js';
import {cityMarkets,isSpecialtyItem,townLocalExtras,townShops,townShopItems,townShopPrice,townSpecialtySellPrice} from './city-markets.js';
import {townBlacksmithView} from './town-blacksmith.js';
import {dungeonGoods,dungeonKnot,dungeonShopView,dungeonSupplyBlock} from './dungeon-shop.js';
import {dungeonTravelItemUse,useDungeonTravelSupply} from './dungeon-travel-supplies.js';
import {dungeonExplorationItemUse,useDungeonExplorationSupply} from './dungeon-exploration-supplies.js';
import {captureTurnDomain,recordTurnCheckpoint} from './turn-rewind.js';
import {WORLD_EVENT_ACTIONS,performWorldEventAction,registerWorldEventItemNames,validWorldEvents} from './world-events.js';
import {validMail} from './mail.js';
import {GUILD_ACTIONS,performGuildAction,validGuild} from './guild.js';
import {STONE_FUSE_ACTION,fuseManaStones} from './mana-stone-fuse.js';
import {createItemSellPrice,itemResaleBasePrice} from './item-sale-price.js';
import {GUILD_KEEPSAKE_ITEMS} from './guild-data.js';
import {EXPEDITION_ACTIONS,performExpeditionAction} from './guild-expedition.js';
import {EXPEDITION_KEEPSAKE_ITEMS} from './guild-expedition-data.js';
import {GAZETTE_ACTIONS,GAZETTE_ITEMS,performGazetteAction} from './guild-gazette.js';
import {GUILD_HALL_ACTIONS,performGuildHallAction} from './guild-hall.js';
import {validChronicle} from './chapter-memory.js';
import {syncWorldFootprint, validWorldFootprint, worldScopeOf} from './account-world.js';
import {
  dungeonOreItems,
  enhanceEquipment,
  enhanceOptionsForItem,
  floorOreVein,
  itemEnhancement,
  mineFloorOre,
  validEnhancements,
  validMinedFloors,
} from './equipment-enhance.js';
import {
  parseCustomItemStats,
  sameCustomItemStats,
  validCustomItemStats,
} from './gear-stats.js';
import {
  claimGuildDailySupply,
  craftedSupplyItems,
  craftRecipesView,
  giftBonusForItem,
  giftTargets,
  guildSupplyView,
  performCraft,
  specialtyItemUse,
  useSpecialtyItem,
  useUtilityItem,
  utilityItemUse,
} from './field-crafting.js';
import {
  giftBlockForTarget,
  giftKindLabel,
  giftsGivenToday,
  MAX_GIFTS_PER_DAY,
  resolveGiftPresentation,
  validCompanionBonuses,
} from './gift-system.js';
import {PATRONAGE_KEEPSAKE_ITEMS, validPatronage} from './companion-patronage-data.js';
import {
  PATRONAGE_ACTIONS,
  patronageAlbumFor,
  patronageBagQuantity,
  performPatronageActionDetail,
} from './companion-patronage.js';
import {
  formatGearStats,
  GUILD_FACILITIES,
  validElixirs,
  validFacilities,
  validSupplyDay,
  validTraining,
} from './specialty-catalog.js';
import {
  BOARD_WORK_MINUTES,
  boardWorkCoins,
  ensureBoardQuestStored,
  findBoardQuest,
  isGeneratedBoardQuestId,
  MAX_BOARD_OFFERS,
  MAX_DAILY_WORK_QUESTS,
  resolveBoardWork,
  storedBoardQuests,
  storeBoardQuests,
  validBoardQuest,
  visibleBoardQuests,
} from './board-quests.js';
import {advanceWorldClock,adventureDay,worldTime} from './world-clock.js';
import {settleLabResearch} from './yard.js';
import {hasBorrowedBottle,performStrollAction} from './city-exploration.js';
import {STROLL_ACTIONS,validStroll} from './stroll.js';
import {expeditionItems,isReservedExpeditionReward} from './expedition.js';
import {JOB_WEAPONS,getJobView,promoteAfterJobQuest,syncCharacterLevel} from './job-system.js';
import {wearSlot,weaponTypeLabel,validEquipment,equippedSlots,changeEquipment,slotKind,equipmentHolders,pruneExcessEquipped,totalEquippedCount} from './equipment.js';
import {changeCompanionEquipment,companionEquipmentRoster} from './companion-equipment.js';
import {MANA_STONES} from './mana-stones.js';
import {equipmentIcon} from './equipment-art.js';
import {resolveItemIcon, resolveQuestIcon} from './icon-db.js';
import {companionHealAmount,itemRecovery,recoveryAction} from './item-recovery.js';
import {changeCompanionHp,clampCompanionHealth,companionHealth,injuredCompanions} from './party-health.js';
import {travellingParty,validPartyName} from './party.js';
import {npcGrowthProfile} from './npc-growth-data.js';
import {shareNpcExperience} from './npc-rewards.js';
import {applyCompanionHealBonus,applyShopBuyDiscount,applyShopSellBonus,partyAffinityPerks} from './affinity-perks.js';
import {homePerksForState,leaveHomeCity,settleHomeCity} from './home-city.js';
import {
  affiliationSpecialtySellMultiplier,
  affiliationTownShopRate,
  applyMidGameAffiliation,
  canaanCoreCityDetourMinutes,
  validAffiliationState,
} from './affiliations.js';
import {personalArcSellBonusRate, validPersonalArcState} from './personal-arcs.js';
import {validFlawState} from './flaw-triggers.js';
import {validRivalState} from './rival-routes.js';
import {isMarketSurgeTown, MARKET_SURGE_MULTIPLIER, validEnterpriseState} from './home-enterprise.js';
import {validAnomalyState} from './tower-anomalies.js';
import {townStanding} from './town-standing.js';
import {expeditionUse,useExpeditionItem,workshopItems,chooseFirstRain,firstRainItemId} from './expedition-tools.js';
import {floorCraftItems,passiveRewardUses} from './floor-reward-actions.js';
// 층 보상 분해는 탑 자료(tower-db.js)를 쓰므로 원정 모듈 뒤에서 가져온다.
import {DISMANTLE_ACTION,dismantleFloorReward,dismantleView} from './floor-dismantle.js';
import {magoBell,magoMarket,performMagoTrade} from './mago-trade.js';
import {dotomMarket,performDotomTrade} from './porch-dotom.js';
import {npcServiceItems,npcItemUse,useNpcItem,reservedNpcItem} from './tower-npc-services.js';
import {specialRoomItems} from './special-room-data.js';
import {catItems} from './cat-data.js';
import {yardItems} from './yard-data.js';
import {ranchItems} from './ranch-data.js';
import {labItems} from './lab-data.js';
import {kitchenItems} from './kitchen-data.js';
import {eatKitchenDish,kitchenDishUse} from './kitchen.js';
import {mealGiftBonus} from './kitchen-meal.js';
import {bossCraftItems,bossItemUse,useBossItem} from './boss-relics.js';
import {BOND_STORIES} from './bond-stories.js';
import {BOND_CHAPTERS} from './bond-chapters.js';
import {bondQuestId} from './bond-progress.js';
import {jobKeepsakeItems} from './job-quest-data.js';
import {endReached,insideOuterDungeon,validOuterDungeons} from './outer-dungeon-state.js';
import {OD1_ITEMS,OUTER_DUNGEON_ITEMS} from './outer-dungeon-data.js';
import {ROOT_TEMPLE_COMMISSION,ROOT_TEMPLE_QUEST,ROOT_TEMPLE_REPORT,ROOT_TEMPLE_WARDEN} from './outer-dungeon-sarawa-data.js';
import {ICE_POST,TIDE_ARCHIVE} from './outer-dungeon-svalen-data.js';
import {JOB_QUESTS,jobQuestById,jobQuestView,performJobQuestAction} from './job-quests.js';
import {
  isValidStoredCategory,
  isValidSubcategory,
  itemCategoryMeta,
  itemIconForCategory,
  normalizeItemCategory,
} from './item-categories.js';

const prefix = 'item.field.';
export const MAX_DAILY_SPECIALTY_BUY = 5;
const dungeonItems = [...dungeonGoods,dungeonKnot];
const dungeonItemIds = new Set(dungeonItems.map(item=>item.id));
const towerBagItems = [...expeditionItems, magoBell,...workshopItems,...floorCraftItems,...JOB_WEAPONS,...npcServiceItems,...bossCraftItems,...townShopItems,...dungeonOreItems,...craftedSupplyItems,...dungeonItems,...specialRoomItems,...catItems,...yardItems,...ranchItems,...labItems,...kitchenItems,...MANA_STONES,...jobKeepsakeItems,...GUILD_KEEPSAKE_ITEMS,...EXPEDITION_KEEPSAKE_ITEMS,...GAZETTE_ITEMS,...PATRONAGE_KEEPSAKE_ITEMS,...OUTER_DUNGEON_ITEMS];
const towerItemsById = new Map(towerBagItems.map(item=>[item.id,item]));
const itemSellPrice = createItemSellPrice(towerItemsById);
function decorateItem(item) {
  const meta = itemCategoryMeta(item);
  return {
    ...item,
    category: meta.category,
    categoryId: meta.categoryId,
    categoryCode: meta.categoryCode,
    categoryTone: meta.categoryTone,
    categoryOrder: meta.categoryOrder,
    categorySummary: meta.categorySummary,
    usageLabel: passiveRewardUses[item.id] || meta.usageLabel,
    consumable: meta.consumable,
    subcategory: meta.subcategory,
    categoryLabel: meta.categoryLabel,
  };
}
const trainingItems = [
  ['scroll','탁본 두루마리',2,'소모품','조사·기록용','준비실 도면을 읽은 뒤 통로 문지방에 대면 홈의 무늬가 종이에 남는다.'],
  ['candle','밀랍 양초',2,'소모품','조명·탐지','통로 입구에 세워 불꽃이 기우는 쪽을 본다. 숨은 바람길을 찾으면 문지방 조사에 +1.'],
  ['bell','신호 방울',4,'도구','신호·탐사','통로 입구에서 울린 뒤 중앙 홀에서 응답음을 맞춘다. 두 곳의 울림이 기록된다.'],
  ['hammer','세공 망치',5,'도구','공예·수리','준비실에서 구리 광석을 리벳으로 가공하고, 중앙 홀에서 헐거운 길표를 고정한다.'],
  ['ore','구리 광석',3,'재료','광물·금속','준비실에서 세공 망치와 함께 사용하면 길표에 맞는 리벳 하나를 만든다.'],
  ['herb','푸른 약초',2,'재료','식물·약재','준비실에서 무늬 알의 받침을 엮는다. 약초를 깐 자리에는 온기를 고르게 전할 수 있다.'],
  ['potion',PRACTICE.rewardName,3,'소모품','물약·비약','통로에서 마시면 다음 문지방 판정에 +1. 준비실에서는 알 받침을 데우는 데 쓴다.'],
  ['egg','무늬 알',6,'영물·알','마물의 알','준비실에서 약초와 물약으로 자리를 데운 뒤 알을 품으면 껍질의 주인이 깨어난다.'],
].map(([key,name,price,category,subcategory,description]) => decorateItem({
  id:key === 'potion' ? PRACTICE.rewardId : prefix+key, key, name, price, category, subcategory, description, place:'prep',
  icon:key === 'potion' ? './assets/potion.png' : './assets/field-kit/'+key+'.png',
}));
const cityItems = Object.entries(cityMarkets).flatMap(([place,market]) => market.items.map(item => decorateItem({
  ...item, place, id:prefix+item.key, icon:'./assets/field-kit/'+item.key+'.png',
})));
const items = [...trainingItems,...cityItems];
const byId = new Map(items.map(item => [item.id,item]));
const townItemsById = new Map([...townShopItems,...dungeonOreItems,...craftedSupplyItems,...OUTER_DUNGEON_ITEMS].map(item=>[item.id,decorateItem(item)]));
const fixedItems = [...items,...townItemsById.values()];
// 소식 근거 길에서 내미는 물건의 이름.
registerWorldEventItemNames(id => townItemsById.get(id)?.name);
const at = (s,place) => s.place === place;
const found = (s,key) => s.field.discoveries.includes(key);
const quantity = (s,key) => s.items[key === 'potion' ? PRACTICE.rewardId : prefix+key] || 0;
const discoveryKeys = new Set(['tracing','wick','gateBell','hallBell','rivet','mended','bedding','warmed','hatched']);
const quests = [
  {id:ICE_POST.quest,name:'북빙해 옛 역참 조사',place:'kaliska',returnTo:'kaliska',coins:18,issuer:'칼리스카 약재상',
    when:s=>s.log.some(row=>row.role==='system' && row.cityEvent===ICE_POST.commission),
    description:'칼리스카 약재상이 투르나에 보낸 급한 약재 주문서를 위해 옛 역참의 통행 상태를 물었다.',
    objective:'투르나 썰매 우편대를 만나 옛 역참 문까지 조사하고 칼리스카에 결과를 전한다.',
    steps:[['투르나 썰매 우편대와 이야기하기',(s,records)=>records.events.has(ICE_POST.warden)],
      ['북빙해 쪽 마지막 역참 문 확인',s=>endReached(s,'s1')],
      ['칼리스카 약재상에게 돌아가 보고',(s,records)=>records.events.has(ICE_POST.report)]]},
  {id:TIDE_ARCHIVE.quest,name:'밀물 서고 희귀 항해기 대여 의뢰',place:'montpetra',returnTo:'montpetra',coins:18,issuer:'몬트페트라 학자 사절',
    when:s=>s.log.some(row=>row.role==='system' && row.cityEvent===TIDE_ARCHIVE.commission),
    description:'몬트페트라 학자 사절이 보크홀름 아래 서고에 있는 희귀 항해기 원본을 빌리고 싶어 한다.',
    objective:'보크홀름에서 항해기 원본의 대여 여부를 정하고 몬트페트라에 그 답을 전한다.',
    steps:[['보크홀름 사서에게 아래 서고 열람 허락받기',(s,records)=>records.events.has(TIDE_ARCHIVE.warden)],
      ['깊은 선반에 닿아 항해기 확인',s=>endReached(s,'s2')],
      ['몬트페트라 학자 사절에게 돌아가 답 전하기',(s,records)=>records.events.has(TIDE_ARCHIVE.loanReport) || records.events.has(TIDE_ARCHIVE.keepReport)]]},
  {id:ROOT_TEMPLE_QUEST,name:'폭포 뒤 뿌리 신전 조사',place:'montpetra',returnTo:'montpetra',coins:18,issuer:'몬트페트라 고고학자',
    when:s=>s.log.some(row=>row.role==='system' && row.cityEvent===ROOT_TEMPLE_COMMISSION),
    description:'몬트페트라 고고학자가 사라와 프라사트 물라의 뿌리 신전 조사를 맡겼다.',
    objective:'신전 수호자의 길 안내를 받아 폭포 뒤 문양을 보고 몬트페트라로 돌아와 결과를 전한다.',
    steps:[['프라사트 물라 수호자의 안내 받기',(s,records)=>records.events.has(ROOT_TEMPLE_WARDEN)],
      ['폭포 뒤 회랑 문양 확인',s=>endReached(s,'r1')],
      ['몬트페트라 고고학자에게 돌아가 보고',(s,records)=>records.events.has(ROOT_TEMPLE_REPORT)]]},
  {id:'tracing',name:'겹쳐 보는 두 도면',place:'hall',returnTo:'hall',coins:6,item:'ore',
    description:'중앙 홀 게시판에 도면 모서리의 반달과 실제 문지방의 홈을 비교할 탁본을 구한다는 의뢰가 걸려 있다.',
    objective:'준비실 도면을 읽고, 통로 입구에서 탁본 두루마리를 사용한 뒤 중앙 홀로 돌아간다.',
    steps:[['준비실 도면 확인',s=>s.practice.prepared],['문지방 탁본',s=>found(s,'tracing')]]},
  {id:'courier',name:'작업대의 배달 꾸러미',place:'prep',returnTo:'hall',coins:3,
    description:'보급 상인이 황동 쐐기 꾸러미를 묶어 두었다. 중앙 홀의 인계함까지 옮기는 짧은 일거리다.',
    objective:'준비실에서 꾸러미를 받아 중앙 홀 인계함에서 보상을 받는다. 다시 준비실로 오면 새 꾸러미를 받을 수 있다.',
    steps:[['중앙 홀 인계함에 도착',s=>s.field.quests.courier === 'active' && at(s,'hall')]]},
  {id:'echo',name:'꺼지지 않는 메아리',place:'gate',returnTo:'hall',coins:10,item:'egg',
    description:'통로의 닫힌 쪽문에서 새는 바람이 아치 안을 돈다. 중앙 홀까지 같은 소리가 닿는지 알아봐 달라는 의뢰다.',
    objective:'통로 입구에서 양초와 신호 방울을 사용한다. 중앙 홀에서 다시 방울을 울린 뒤 보고한다.',
    steps:[['촛불로 통풍구 찾기',s=>found(s,'wick')],['입구 신호음 기록',s=>found(s,'gateBell')],['중앙 홀 응답음 기록',s=>found(s,'hallBell')]]},
  {id:'rivets',name:'손끝에 흔들리는 길표',place:'prep',returnTo:'hall',coins:9,item:'herb',
    when:s=>s.completed || found(s,'tracing'),
    description:'수레가 지날 때마다 중앙 홀의 길표가 흔들린다. 작업대 홈에 딱 맞는 구리 리벳이 필요하다.',
    objective:'준비실에서 구리 광석과 세공 망치로 리벳을 만들고, 중앙 홀에서 망치로 길표를 고친다.',
    steps:[['구리 리벳 가공',s=>found(s,'rivet')],['중앙 홀 길표 수리',s=>found(s,'mended')]]},
  {id:'hatch',name:'껍질 너머의 박자',place:'prep',returnTo:'prep',coins:12,
    when:s=>quantity(s,'egg')>0 || found(s,'hatched'),
    description:'작업대 위 무늬 알이 쇳소리에 맞춰 떨린다. 어린 마물이 제 발로 나올 수 있게 자리를 마련한다.',
    objective:'알을 가진 채 준비실에서 푸른 약초, 물약 01, 무늬 알 순서로 사용한다.',
    steps:[['약초 받침 엮기',s=>found(s,'bedding')],['물약으로 받침 데우기',s=>found(s,'warmed')],['알의 주인 깨우기',s=>found(s,'hatched')]]},
];
// Story receipts and item use are already saved in the journal. The board credits
// completed local work even when the player opens or accepts the contract later.
function cityRecords(s) {
  return derivedView(s,'city-records',computeCityRecords);
}
function computeCityRecords(s) {
  const events=new Set(), used=new Set(), questSteps=new Set(), completedQuests=new Set();
  const bondOffers=new Map(), bondTasks=new Set(), boardDone=new Set();
  const magoJournal=[],itemSources=new Map(),gearFinishes=new Map();
  for (const entry of s.log) {
    if (entry.itemChange?.action==='add') {
      const key=entry.place+'\0'+entry.itemChange.id;
      if (!itemSources.has(key)) itemSources.set(key,entry.turn);
    }
    if (entry.role==='system' && entry.finishGear) gearFinishes.set(entry.finishGear,entry);
    if (entry.role!=='system') continue;
    if (entry.bondEvent === 'offer' && entry.bondId && questById.get(entry.bondOffer)?.bondId === entry.bondId &&
        Object.hasOwn(placeById,entry.place)) bondOffers.set(entry.bondOffer,entry.place);
    if (entry.fieldAction==='bond-task') bondTasks.add(entry.fieldId);
    if (entry.boardQuestDone) boardDone.add(entry.boardQuestDone);
    if (entry.magoTrade || entry.magoReservation) magoJournal.push(entry);
    if (entry.cityEvent) events.add(entry.cityEvent);
    if (entry.fieldAction==='use') used.add(entry.fieldId);
    if ((entry.fieldAction==='accept' || entry.fieldAction==='claim') && entry.fieldId==='courier') {
      completedQuests.delete('courier');
      for (const key of [...questSteps]) if (key.startsWith('courier:')) questSteps.delete(key);
    }
    if (entry.fieldAction==='cancel' && entry.fieldId) {
      bondTasks.delete(entry.fieldId);
      boardDone.delete(entry.fieldId);
      completedQuests.delete(entry.fieldId);
      for (const key of [...questSteps]) if (key.startsWith(entry.fieldId+':')) questSteps.delete(key);
    }
    if (entry.questProgress?.questId) {
      const {questId, stepIndex, completed} = entry.questProgress;
      if (completed) completedQuests.add(questId);
      else if (Number.isInteger(stepIndex)) questSteps.add(questId+':'+stepIndex);
    }
  }
  return {events,used,questSteps,completedQuests,magoJournal,bondOffers,bondTasks,boardDone,itemSources,gearFinishes};
}

for (const [place,{visit,supply,items:stock}] of Object.entries(cityMarkets)) {
  const steps = visit.steps
    ? visit.steps.map(([label,event])=>[label,(_state,records)=>records.events.has(event)])
    : [[visit.step,(_state,records)=>visit.events.some(event=>records.events.has(event))]];
  quests.push(
    {...visit,place,returnTo:place,steps},
    {...supply,place,returnTo:place,steps:stock.map(item=>[item.name+' 사용',(_state,records)=>records.used.has(prefix+item.key)])},
  );
}

for (const story of BOND_STORIES) {
  for (const [followup,quest] of [[false,story.quest],[true,BOND_CHAPTERS[story.id]?.quest]]) {
    if (!quest) continue;
    quests.push({
      id:bondQuestId(story.id,followup), name:quest.title, description:quest.offer, objective:quest.objective,
      issuer:story.people.join(' · '), place:quest.place, returnTo:quest.place, coins:8,
      bondId:story.id, bond:true, followup, taskLabel:quest.action, result:quest.complete, steps:[[quest.action]],
    });
  }
}
// 직업 이야기는 진행 판정과 보기가 따로 있다(job-quests.js). 저장 상태 검사를 위해 같은 목록에 둔다.
quests.push(...JOB_QUESTS.map(jq=>({...jq, name:jq.title})));
const questById = new Map(quests.map(q=>[q.id,q]));
const whole = n => Number.isSafeInteger(n) && n>=0;
const DYNAMIC_QUEST_PREFIX = 'rpq.';
const DYNAMIC_ITEM_PREFIX = 'item.rp.';
const MAX_DYNAMIC_QUESTS = 40;
const MAX_DYNAMIC_ITEMS = 60;
export const MAX_ITEM_OPTION_TEXT = 160;
const cleanText = (value, max) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, max)
  : '';
const normKey = value => cleanText(value, 80).replace(/\s+/gu, '').toLowerCase();
const reservedRewardKeys = new Set([...workshopItems,...floorCraftItems,...bossCraftItems,...dungeonItems,...specialRoomItems,...yardItems,...labItems,...kitchenItems,...MANA_STONES,...OUTER_DUNGEON_ITEMS].flatMap(item=>[normKey(item.id),normKey(item.name)]));

export function dynamicItemIcon(category, subcategory = '', item = null) {
  if (category && typeof category === 'object') return resolveItemIcon(category);
  return itemIconForCategory(category, subcategory, item);
}

export function resolvePlaceId(input, fallback = 'bellgate') {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (Object.hasOwn(placeById, trimmed)) return trimmed;
    const match = Object.values(placeById).find(place => place.name === trimmed || trimmed.includes(place.name));
    if (match) return match.id;
  }
  return Object.hasOwn(placeById, fallback) ? fallback : 'bellgate';
}

export function findFixedItem(nameOrId) {
  if (typeof nameOrId !== 'string') return null;
  const trimmed = nameOrId.trim();
  if (!trimmed) return null;
  const fixed=byId.get(trimmed) || townItemsById.get(trimmed);
  if (fixed) return fixed;
  if (towerItemsById.has(trimmed) && townShopPrice(trimmed)!==undefined) return decorateItem(towerItemsById.get(trimmed));
  const needle = normKey(trimmed);
  return fixedItems.find(item => normKey(item.name) === needle || item.key === trimmed) || null;
}

// A narrow compatibility view repairs old placeholder potions without rewriting
// their IDs, saved prose, quantities or acquisition receipts. Custom story objects
// and items with explicit effects keep their own rules.
function playableDynamicItem(item) {
  if (!['기념품','장면 소지품','소모품','식료품'].includes(item.category) || item.effect || item.usable===false || item.description!==item.name+' · 장면에서 얻은 소지품이다.') return item;
  if (!['마력포션','마나포션','mp포션'].includes(normKey(item.name))) return item;
  const fixed=findFixedItem('작은 마력 포션');
  return fixed?.effect ? {...item,category:fixed.category,subcategory:fixed.subcategory,effect:fixed.effect} : item;
}

function normalizeDynamicRewardItem(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const name = cleanText(raw, 40);
    if (!name) return null;
    const meta = normalizeItemCategory({name, fallbackCategory:'기념품'});
    return {name, category:meta.category, subcategory:meta.subcategory, description:name+' (의뢰 보상)'};
  }
  if (typeof raw !== 'object') return null;
  const name = cleanText(raw.name, 40);
  if (!name) return null;
  const description = cleanText(raw.description, 240) || name+' (의뢰 보상)';
  const meta = normalizeItemCategory({
    category:raw.category,
    subcategory:raw.subcategory,
    name,
    description,
    fallbackCategory:'기념품',
  });
  const effect=itemRecovery({...raw,description},meta.consumable);
  return {name, category:meta.category, subcategory:meta.subcategory, description, ...(effect ? {effect} : {})};
}

function validDynamicQuest(q) {
  if (!q || typeof q !== 'object' || Array.isArray(q)) return false;
  if (typeof q.id !== 'string' || !q.id.startsWith(DYNAMIC_QUEST_PREFIX) || q.id.length > 64) return false;
  if (!cleanText(q.name, 60) || !cleanText(q.objective, 220)) return false;
  if (!Object.hasOwn(placeById, q.place) || !Object.hasOwn(placeById, q.returnTo)) return false;
  if (!whole(q.coins) || q.coins > 1000) return false;
  if (!Array.isArray(q.steps) || q.steps.length < 1 || q.steps.length > 6) return false;
  if (!q.steps.every(step => typeof step === 'string' && cleanText(step, 120).length > 0)) return false;
  if (q.rewardItem != null && !normalizeDynamicRewardItem(q.rewardItem)) return false;
  return true;
}

function validDynamicItem(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  if (typeof item.id !== 'string' || !item.id.startsWith(DYNAMIC_ITEM_PREFIX) || item.id.length > 64) return false;
  if (!cleanText(item.name, 40)) return false;
  if (!isValidStoredCategory(item.category)) return false;
  if (!isValidSubcategory(item.subcategory)) return false;
  if (!whole(item.quantity) || item.quantity < 1 || item.quantity > 999) return false;
  if (!validCustomItemStats(item.customStats)) return false;
  if (item.optionText !== undefined && (!item.optionText || item.optionText !== cleanText(item.optionText, MAX_ITEM_OPTION_TEXT))) return false;
  return true;
}

function dynamicQuestList(s) {
  return Array.isArray(s.field?.dynamicQuests) ? s.field.dynamicQuests : [];
}

function dynamicItemList(s) {
  return Array.isArray(s.field?.dynamicItems) ? s.field.dynamicItems : [];
}

function itemGrantBlock(s,spec,quantity=1) {
  const name = cleanText(typeof spec === 'string' ? spec : spec.name,40);
  const fixed = findFixedItem(spec.id || name);
  if (fixed) return whole((s.items[fixed.id] || 0)+quantity) ? '' : '아이템 수량이 저장 한도에 도달했어.';
  const list = dynamicItemList(s);
  const existing = list.find(item=>normKey(item.name)===normKey(name) || item.id===spec.id);
  if (existing) return existing.quantity+quantity<=999 ? '' : '한 종류는 999개까지 보관할 수 있어.';
  return list.length<MAX_DYNAMIC_ITEMS ? '' : '가방의 장면 소지품이 가득 찼어. 한 종류를 비우면 받을 수 있어.';
}

function reservedReward(raw) {
  const keys = typeof raw === 'string' ? [raw] : [raw?.name,raw?.id];
  return keys.some(key=>isReservedExpeditionReward(key) || reservedNpcItem(key) || reservedRewardKeys.has(normKey(key)));
}

function dynamicQuestAsDefinition(dq) {
  return {
    id: dq.id,
    name: dq.name,
    description: dq.description || dq.objective,
    objective: dq.objective,
    place: dq.place,
    returnTo: dq.returnTo,
    coins: dq.coins,
    rewardItemSpec: reservedReward(dq.rewardItem) ? null : normalizeDynamicRewardItem(dq.rewardItem),
    createdTurn: dq.createdTurn,
    issuer: dq.issuer || '',
    dynamic: true,
    steps: dq.steps.map(label => [label, () => false]),
  };
}

function boardQuestAsDefinition(bq) {
  const rewardItem = bq.rewardItemId ? findFixedItem(bq.rewardItemId) : null;
  const stepCheck = (s, records) => {
    if (bq.category === 'courier' && bq.targetPlace) {
      return s.field.quests[bq.id] === 'active' && at(s, bq.targetPlace);
    }
    return records.boardDone.has(bq.id);
  };
  return {
    id: bq.id,
    name: bq.name,
    description: bq.description || bq.objective,
    objective: bq.objective,
    place: bq.place,
    returnTo: bq.returnTo,
    coins: bq.coins,
    rewardItemSpec: rewardItem ? {id: rewardItem.id, name: rewardItem.name} : null,
    createdTurn: bq.createdTurn,
    issuer: bq.issuer || '',
    board: true,
    boardKind: bq.boardKind,
    boardCategory: bq.category,
    reqItemId: bq.reqItemId || null,
    reqItemName: bq.reqItemName || null,
    reqQty: bq.reqQty || null,
    targetPlace: bq.targetPlace || null,
    affinityTarget: bq.affinityTarget || null,
    checkStat: bq.checkStat || null,
    reasonTag: bq.reasonTag || '',
    steps: bq.steps.map(label => [label, stepCheck]),
  };
}

export function cancelActiveQuest(state, quest) {
  delete state.field.quests[quest.id];
  if (quest.board) storeBoardQuests(state);
}

function findQuestDefinition(s, id) {
  if (questById.has(id)) return questById.get(id);
  const dq = dynamicQuestList(s).find(entry => entry.id === id);
  if (dq) return dynamicQuestAsDefinition(dq);
  const bq = findBoardQuest(s, id);
  return bq ? boardQuestAsDefinition(bq) : null;
}

export function addDynamicQuest(s, spec = {}, {accept = false} = {}) {
  if (reservedReward(spec.rewardItem)) return null;
  const name = cleanText(spec.name, 60);
  const objective = cleanText(spec.objective || spec.description, 220);
  if (!name || !objective) return null;
  const description = cleanText(spec.description, 280) || objective;
  const place = resolvePlaceId(spec.place, s.place);
  const returnTo = resolvePlaceId(spec.returnTo, place);
  const coins = Number.isInteger(spec.coins) ? Math.max(0, Math.min(500, spec.coins)) : 0;
  const rawSteps = Array.isArray(spec.steps)
    ? spec.steps.map(step => cleanText(typeof step === 'string' ? step : step?.label, 120)).filter(Boolean).slice(0, 5)
    : [];
  const steps = rawSteps.length ? rawSteps : [cleanText(objective, 80)];
  const issuer = cleanText(spec.issuer, 40);
  const rewardItem = normalizeDynamicRewardItem(spec.rewardItem);

  const list = dynamicQuestList(s);
  const key = normKey(name);
  const existing = list.find(entry => normKey(entry.name) === key) || quests.find(entry => normKey(entry.name) === key);
  if (existing) {
    if (existing.bond) return null;
    if (accept && !s.field.quests[existing.id]) {
      s.field.quests[existing.id] = 'active';
      return {quest: existing, created: false, accepted: true};
    }
    return {quest: existing, created: false, accepted: false};
  }
  if (list.length >= MAX_DYNAMIC_QUESTS) return null;
  const id = DYNAMIC_QUEST_PREFIX + crypto.randomUUID().slice(0, 8);
  const entry = {
    id, name, description, objective, place, returnTo, coins, steps,
    ...(issuer ? {issuer} : {}),
    ...(rewardItem ? {rewardItem} : {}),
    createdTurn: s.turn,
  };
  s.field.dynamicQuests = [...list, entry];
  if (accept) s.field.quests[id] = 'active';
  return {quest: entry, created: true, accepted: Boolean(accept)};
}

export function removeDynamicQuest(s, id) {
  const list = dynamicQuestList(s);
  const target = list.find(entry => entry.id === id);
  if (!target) return null;
  delete s.field.quests[id];
  s.field.dynamicQuests = list.filter(entry => entry.id !== id);
  return target;
}

export function grantDynamicItem(s, spec = {}) {
  if (reservedReward(spec)) return null;
  const rawName = cleanText(typeof spec === 'string' ? spec : spec.name, 40);
  const qty = Number.isInteger(spec?.quantity) ? Math.max(1, Math.min(99, spec.quantity)) : 1;
  if (itemGrantBlock(s,spec,qty)) return null;
  const plainPotion = ['마력포션','마나포션','mp포션'].includes(normKey(rawName)) && !spec?.description && !spec?.effect && spec?.usable!==false;
  const fixed = findFixedItem(spec?.id || rawName) || (plainPotion ? findFixedItem('작은 마력 포션') : null);
  if (fixed) {
    const nextQty = (s.items[fixed.id] || 0) + qty;
    if (!whole(nextQty)) return null;
    s.items[fixed.id] = nextQty;
    return {
      id: fixed.id, name: fixed.name, quantity: qty, total: nextQty, dynamic: false,
      category: fixed.category, subcategory: fixed.subcategory, categoryLabel: fixed.categoryLabel,
    };
  }
  if (!rawName) return null;
  const description = cleanText(spec.description, 240) || rawName + ' · 장면에서 얻은 소지품이다.';
  const meta = normalizeItemCategory({
    category: spec.category,
    subcategory: spec.subcategory,
    name: rawName,
    description,
    fallbackCategory: '장면 소지품',
  });
  const list = dynamicItemList(s);
  const key = normKey(rawName);
  const existing = list.find(item => normKey(item.name) === key || (spec.id && item.id === spec.id));
  if (existing) {
    const nextQty = existing.quantity + qty;
    existing.quantity = nextQty;
    if (spec.description && cleanText(spec.description, 240)) existing.description = cleanText(spec.description, 240);
    if (spec.subcategory && cleanText(spec.subcategory, 24)) existing.subcategory = cleanText(spec.subcategory, 24);
    const existingMeta = itemCategoryMeta(existing);
    if (spec.description || spec.effect) {
      const effect=itemRecovery({description:existing.description,effect:spec.effect},existingMeta.consumable);
      if (effect) existing.effect=effect;
      else delete existing.effect;
    }
    pruneExcessEquipped(s, existing.id, nextQty, wearSlot({...existing,...existingMeta}));
    clampCompanionHealth(s);
    return {
      id: existing.id, name: existing.name, quantity: qty, total: nextQty, dynamic: true,
      category: existingMeta.category, subcategory: existingMeta.subcategory, categoryLabel: existingMeta.categoryLabel,
    };
  }
  if (list.length >= MAX_DYNAMIC_ITEMS) return null;
  const id = DYNAMIC_ITEM_PREFIX + crypto.randomUUID().slice(0, 8);
  const effect=itemRecovery({description,effect:spec.effect},meta.consumable);
  const optionText = cleanText(spec.optionText, MAX_ITEM_OPTION_TEXT).replace(/[\uD800-\uDBFF]$/u, '');
  const entry = {
    id, name: rawName, category: meta.category, subcategory: meta.subcategory, description, quantity: qty,
    usable: meta.usableDefault,
    ...(effect ? {effect} : {}),
    ...(optionText ? {optionText} : {}),
    sourcePlace: s.place, sourceTurn:s.turn,
  };
  s.field.dynamicItems = [...list, entry];
  return {
    id, name: rawName, quantity: qty, total: qty, dynamic: true,
    category: meta.category, subcategory: meta.subcategory, categoryLabel: meta.categoryLabel,
  };
}

// The explicit cheat uses the same real items shown in the bag, including
// expedition materials. The normal RP grant keeps its reserved-reward checks.
const catalogGrantItems = new Map([...towerItemsById,...townItemsById,...byId]);
const catalogGrantKey = value => value.normalize('NFKC').replace(/\s+/gu,'').toLowerCase();

export function grantCatalogItem(state,{name,quantity}={}) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (!Number.isSafeInteger(quantity) || quantity<1 || quantity>99) throw Error('수량은 1~99 사이의 정수로 적어 줘.');
  const label=typeof name==='string' ? name.normalize('NFKC').trim() : '';
  const key=catalogGrantKey(label);
  if (!key) throw Error('가방에 넣을 물품 이름이나 아이템 ID를 적어 줘.');

  const catalog=[...catalogGrantItems.values()].map(item=>({item,dynamic:false}));
  const available=[...catalog,...dynamicItemList(state).map(item=>({item,dynamic:true}))];
  const byId=available.find(({item})=>catalogGrantKey(item.id)===key);
  const matches=byId ? [byId] : available.filter(({item})=>catalogGrantKey(item.name)===key);
  if (!matches.length) throw Error('「'+label+'」에 해당하는 물품을 찾지 못했어. 이름이나 아이템 ID를 확인해 줘.');
  if (matches.length>1) {
    const ids=matches.slice(0,5).map(({item})=>item.id).join(' · ');
    throw Error('「'+label+'」 이름의 물품이 여러 개야. 아이템 ID를 적어 줘. '+ids);
  }

  const {item,dynamic}=matches[0];
  const owned=dynamic ? item.quantity : item.patronageKind ? patronageBagQuantity(state,item) : state.items[item.id] ?? 0;
  const total=owned+quantity;
  if (!whole(owned) || !whole(total)) throw Error('가방 보유 수량이 저장 한도에 도달했어.');
  if (dynamic && total>999) throw Error('장면 소지품은 한 종류에 999개까지 보관할 수 있어.');
  const revision=state.field.revision+1;
  if (!whole(revision)) throw Error('가방 기록이 저장 한도에 도달했어.');
  const display=decorateItem(dynamic ? playableDynamicItem(item) : item);
  const itemChange={action:'add',id:item.id,name:display.name,quantity,
    category:display.category,subcategory:display.subcategory,categoryLabel:display.categoryLabel};
  const receipt={id:crypto.randomUUID(),role:'system',audience:'player',source:'local',place:state.place,turn:state.turn,
    fieldAction:'rp-item-cheat',fieldId:item.id,itemChange,
    text:'치트 획득 · ['+display.categoryLabel+'] '+display.name+' ×'+quantity};

  if (dynamic) item.quantity=total;
  else state.items[item.id]=total;
  state.field.revision=revision;
  state.log.push(receipt);
  return {itemChange,receipt};
}

export function takeDynamicItem(s, nameOrId, qty = 1) {
  const amount = Number.isInteger(qty) ? Math.max(1, Math.min(99, qty)) : 1;
  const fixed = findFixedItem(nameOrId);
  if (fixed && (s.items[fixed.id] || 0) > 0) {
    const removed = Math.min(amount, s.items[fixed.id]);
    s.items[fixed.id] -= removed;
    if (wearSlot(fixed)) {
      pruneExcessEquipped(s, fixed.id, s.items[fixed.id]);
      clampCompanionHealth(s);
    }
    return {
      id: fixed.id, name: fixed.name, removed, remaining: s.items[fixed.id], dynamic: false,
      category: fixed.category, subcategory: fixed.subcategory, categoryLabel: fixed.categoryLabel,
    };
  }
  return takeSceneItem(s,nameOrId,amount);
}

function takeSceneItem(s,nameOrId,amount) {
  const key = normKey(nameOrId);
  if (!key) return null;
  const list = dynamicItemList(s);
  const index = list.findIndex(item => item.id === nameOrId || normKey(item.name) === key);
  if (index < 0) return null;
  const target = list[index];
  const meta = itemCategoryMeta(target);
  const removed = Math.min(amount, target.quantity);
  const remaining = target.quantity - removed;
  if (remaining > 0) {
    target.quantity = remaining;
    pruneExcessEquipped(s, target.id, remaining);
  } else {
    s.field.dynamicItems = list.filter((_, i) => i !== index);
    pruneExcessEquipped(s, target.id, 0);
  }
  clampCompanionHealth(s);
  return {
    id: target.id, name: target.name, removed, remaining, dynamic: true,
    category: meta.category, subcategory: meta.subcategory, categoryLabel: meta.categoryLabel,
  };
}

function applyAffiliationBuyPricing(state, pricing, {isSpecialty = false} = {}) {
  const mod = affiliationTownShopRate(state, {isSpecialty});
  if (!mod.rate) return pricing;
  const price = mod.rate < 0
    ? Math.max(1, Math.round(pricing.price * (1 + mod.rate)))
    : Math.max(pricing.price + 1, Math.ceil(pricing.price * (1 + mod.rate)));
  return {
    ...pricing,
    price,
    discount: Math.max(0, pricing.basePrice - price),
    rate: mod.rate < 0 ? Math.min(0.4, (pricing.rate || 0) + Math.abs(mod.rate)) : (pricing.rate || 0),
    by: pricing.by || {name: mod.label, stage: '소속'},
    affiliationNote: mod.label,
  };
}

export function initialField() {
  return {revision:0,coins:8,quests:{},discoveries:[],focused:false,trips:0};
}

export function isQuestSettlementReceipt(line) {
  return Boolean(line?.role === 'system' && (line.fieldAction === 'claim' || line.questSettled === true));
}

export function validField(state) {
  const f=state.field;
  const record = x => !!x && typeof x==='object' && !Array.isArray(x);
  if (!record(f) || !record(f.quests) || !whole(f.coins) || !whole(f.revision) || !whole(f.trips) || typeof f.focused!=='boolean') return false;
  if (!validInventoryAcquisitions(f.inventoryAcquired)) return false;
  if (f.dynamicQuests !== undefined) {
    if (!Array.isArray(f.dynamicQuests) || f.dynamicQuests.length > MAX_DYNAMIC_QUESTS) return false;
    const seenQ = new Set();
    for (const dq of f.dynamicQuests) {
      if (!validDynamicQuest(dq) || questById.has(dq.id) || seenQ.has(dq.id)) return false;
      seenQ.add(dq.id);
    }
  }
  if (f.dynamicItems !== undefined) {
    if (!Array.isArray(f.dynamicItems) || f.dynamicItems.length > MAX_DYNAMIC_ITEMS) return false;
    const seenI = new Set();
    for (const di of f.dynamicItems) {
      if (!validDynamicItem(di) || byId.has(di.id) || seenI.has(di.id)) return false;
      seenI.add(di.id);
    }
  }
  if (f.worldEvents !== undefined && !validWorldEvents(f.worldEvents)) return false;
  if (f.affiliation !== undefined && !validAffiliationState(f.affiliation)) return false;
  if (f.personalArc !== undefined && !validPersonalArcState(f.personalArc)) return false;
  if (f.flawState !== undefined && !validFlawState(f.flawState)) return false;
  if (f.rivals !== undefined && !validRivalState(f.rivals)) return false;
  if (f.enterprise !== undefined && !validEnterpriseState(f.enterprise)) return false;
  if (f.anomalies !== undefined && !validAnomalyState(f.anomalies)) return false;
  if (!validStroll(f.stroll)) return false;
  if (!validOuterDungeons(f.outerDungeons)) return false;
  if (!validBank(f.bank)) return false;
  if (f.mail !== undefined && !validMail(f.mail)) return false;
  if (f.guild !== undefined && !validGuild(f.guild)) return false;
  if (f.chronicle !== undefined && !validChronicle(f.chronicle)) return false;
  if (f.worldFootprint !== undefined && !validWorldFootprint(f.worldFootprint)) return false;
  if (!validEnhancements(f.enhancements) || !validMinedFloors(f.minedFloors)) return false;
  if (!validTraining(f.training) || !validElixirs(f.elixirs) || !validFacilities(f.facilities)
      || !validSupplyDay(f.lastSupplyDay) || !validCompanionBonuses(f.companionBonuses)
      || !validPatronage(f.patronage)) return false;
  if (f.boardQuests !== undefined) {
    if (!Array.isArray(f.boardQuests)) return false;
    const seenB = new Set();
    let offered = 0;
    for (const bq of f.boardQuests) {
      if (!validBoardQuest(bq) || questById.has(bq.id) || seenB.has(bq.id)) return false;
      if (!f.quests[bq.id] && ++offered>MAX_BOARD_OFFERS) return false;
      seenB.add(bq.id);
    }
  }
  const dynamicQuestIds = new Set(dynamicQuestList(state).map(dq => dq.id));
  const boardQuestIds = new Set(storedBoardQuests(state).map(bq => bq.id));
  if (!validEquipment(state,id=>{
    const owned = state.items?.[id] > 0 ? towerItemsById.get(id) || byId.get(id) : null;
    if (owned) return owned;
    const dynamic = dynamicItemList(state).find(item=>item.id === id && item.quantity > 0);
    return dynamic && {...dynamic,...itemCategoryMeta(dynamic)};
  })) return false;
  const archivedClaims = new Set();
  for (const [id,status] of Object.entries(f.quests)) {
    if (status!=='active' && !(status==='claimed' && id!=='courier')) return false;
    if (questById.has(id) || dynamicQuestIds.has(id) || boardQuestIds.has(id)) continue;
    // An older board could drop a settled definition. Its claim receipt still
    // guards the reward and its completed status still contributes experience.
    if (status!=='claimed' || !isGeneratedBoardQuestId(id)) return false;
    archivedClaims.add(id);
  }
  if (archivedClaims.size && Array.isArray(state.log)) {
    for (const line of state.log) if (isQuestSettlementReceipt(line)) archivedClaims.delete(line.fieldId);
  }
  return !archivedClaims.size && Array.isArray(f.discoveries) && new Set(f.discoveries).size===f.discoveries.length
    && f.discoveries.every(id=>discoveryKeys.has(id)) && record(state.items)
    && [...items,...towerBagItems].every(item=>!Object.hasOwn(state.items,item.id) || whole(state.items[item.id]));
}

function locationBlock(state,id) { return at(state,id) ? '' : placeById[id].name+'에서 사용할 수 있어.'; }

function useBlock(s,item,records) {
  const key=item.key;
  if (item.finding) return locationBlock(s,item.place) || (records.used.has(item.id) ? '이미 현장 기록에 남겼어.' : '');
  const done = '이미 현장 기록에 남겼어.';
  switch(key) {
    case 'scroll': return found(s,'tracing') ? done : locationBlock(s,'gate') || (!s.practice.prepared ? '준비실에서 도면을 먼저 읽어 줘.' : '');
    case 'candle': return found(s,'wick') ? done : locationBlock(s,'gate');
    case 'bell':
      if (found(s,'hallBell')) return done;
      return locationBlock(s,found(s,'gateBell') ? 'hall' : 'gate');
    case 'hammer':
    case 'ore':
      if (found(s,'mended') || key==='ore' && found(s,'rivet')) return done;
      if (found(s,'rivet')) return locationBlock(s,'hall');
      return locationBlock(s,'prep') || (!quantity(s,'hammer') ? '세공 망치가 필요해.' : '') || (!quantity(s,'ore') ? '구리 광석 하나가 필요해.' : '');
    case 'herb': return found(s,'bedding') ? done : locationBlock(s,'prep') || (!quantity(s,'egg') ? '먼저 무늬 알을 구해 줘.' : '');
    case 'potion':
      if (at(s,'prep') && found(s,'bedding') && !found(s,'warmed')) return '';
      if (at(s,'gate') && !s.completed) return s.field.focused ? '다음 판정에 쓸 집중이 이미 준비됐어.' : '';
      if (found(s,'warmed') && s.completed) return '물약을 쓸 현장 작업을 마쳤어.';
      return s.completed ? '준비실에 무늬 알을 가져가 약초 받침부터 만들어 줘.' : '통로 입구에서 마시거나 준비실의 약초 받침에 사용해 줘.';
    case 'egg': return found(s,'hatched') ? done : locationBlock(s,'prep') || (!found(s,'warmed') ? '약초로 받침을 엮고 물약으로 온기를 더해 줘.' : '');
  }
}

function buyBlock(s,item,records,effectivePrice=item.price) {
  if (!at(s,item.place)) return placeById[item.place].name+'에서 살 수 있어.';
  if (item.finding && records.used.has(item.id)) return '이 물품의 현장 작업을 마쳤어.';
  if (s.field.coins<effectivePrice) return '보유금이 부족해.';
  if (!whole(quantity(s,item.key)+1)) return '가방 보유 수량이 한도에 도달했어.';
  const permanent = {scroll:'tracing',candle:'wick',bell:'hallBell',hammer:'mended',ore:'rivet',herb:'bedding',egg:'hatched'};
  if (found(s,permanent[item.key])) return '이 물품의 현장 작업을 마쳤어.';
  if (item.key!=='potion' && quantity(s,item.key)) return item.category==='도구' ? '이미 가진 도구야.' : '필요한 수량이 가방에 있어.';
  if (item.key==='potion' && s.completed && found(s,'warmed')) return '물약을 쓸 현장 작업을 마쳤어.';
  return '';
}

function questView(s,q,records) {
  if (q.job) return jobQuestView(s,jobQuestById.get(q.id),{boardOnly:true});
  const current=s.field.quests[q.id];
  if (q.bond && !records.bondOffers.has(q.id)) return null;
  if (!current && !q.bond && (!at(s,q.place) || q.when && !q.when(s))) return null;
  const steps=q.steps.map(([label,check],index)=>({
    label,
    done:q.bond ? records.bondTasks.has(q.id) :
      Boolean(check(s,records) || records.completedQuests.has(q.id) || records.questSteps.has(q.id+':'+index)),
  }));
  const done=steps.filter(step=>step.done).length;
  const status=current==='claimed' ? 'claimed' : !current ? 'offered' : done===q.steps.length ? 'ready' : 'active';
  const boardWork = q.board && status==='active' && ['investigate','social','expedition'].includes(q.boardCategory);
  const boardDeliver = q.board && status==='active' && q.boardCategory==='supply';
  const action=status==='offered' ? 'accept' : status==='ready' ? 'claim'
    : q.bond && status==='active' ? 'bond-task'
    : boardDeliver ? 'deliver-quest'
    : boardWork ? 'work-quest' : null;
  const item=q.item ? byId.get(prefix+q.item) : q.rewardItemSpec || null;
  const totalSteps=q.steps.length;
  const nextStep=steps.find(step=>!step.done)?.label || '목표 달성';
  const canCancel=current==='active';
  const origin = q.bond ? records.bondOffers.get(q.id) : q.place;
  const placeName = placeById[action==='accept'?origin:q.returnTo].name;
  const location = q.issuer ? q.issuer + ' · ' + placeName : placeName;
  const isBoardWork = Boolean(q.board && ['investigate','social','expedition'].includes(q.boardCategory));
  const effectiveCoins = isBoardWork ? boardWorkCoins(s, q) : q.coins;
  const currentDay = adventureDay(s.clock);
  // 현장 의뢰는 하루에 MAX_DAILY_WORK_QUESTS건까지 마친다. 다 채우면 그날은 새 현장 의뢰도 받지 않는다.
  const dailyWorkCount = action === 'work-quest' || (action === 'accept' && isBoardWork)
    ? s.log.filter(line => line.role === 'system' && line.fieldAction === 'work-quest' && line.boardWorkDay === currentDay).length
    : 0;
  const quotaFull = action === 'accept' && isBoardWork && dailyWorkCount >= MAX_DAILY_WORK_QUESTS;
  const rewardParts = [];
  if (effectiveCoins > 0) rewardParts.push(formatMoney(effectiveCoins));
  if (item?.name) rewardParts.push(item.name + ' ×1');
  if (q.affinityTarget) rewardParts.push(q.affinityTarget + ' 신뢰 +2');
  rewardParts.push('100 XP');
  const rewardLabel = rewardParts.join(' · ');
  const ownedReq = q.reqItemId ? (s.items[q.reqItemId] || 0) : 0;
  const needReq = q.reqQty || 1;
  const settlesQuest = ['claim', 'deliver-quest', 'work-quest', 'bond-task'].includes(action);
  const reqItem = q.reqItemId ? findFixedItem(q.reqItemId) : null;
  const icon = resolveQuestIcon({...q, ...(reqItem ? {reqItem} : {})});
  return {
    id:q.id,name:q.name,description:q.description,objective:q.objective,status,action,steps,canCancel,icon,
    dynamic:Boolean(q.dynamic), issuer:q.issuer || '',
    ...(settlesQuest ? {settlesQuest:true} : {}),
    ...(q.bond ? {bond:true,followup:q.followup} : {}),
    ...(q.board ? {board:true,boardKind:q.boardKind,boardCategory:q.boardCategory,reasonTag:q.reasonTag || '',affinityTarget:q.affinityTarget || null} : {}),
    ...(action==='bond-task' ? {actionLabel:q.taskLabel} : action==='deliver-quest' ? {actionLabel:'납품 · 보상 받기'} : action==='work-quest' ? {actionLabel:'현장 수행 ('+BOARD_WORK_MINUTES+'분) · 보상 받기'}
      : quotaFull ? {actionLabel:'오늘은 받을 수 없음', quotaFull:true} : {}),
    cancelBlocked:canCancel && s.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '',
    rewardAmount:effectiveCoins, rewardItem:item?.name,
    rewardLabel,
    origin,returnTo:q.returnTo,location,createdTurn:q.createdTurn,
    completedSteps:done, totalSteps, nextStep,
    progress:status==='claimed' ? '보상 수령 완료' : done+' / '+totalSteps+' · '+nextStep,
    blocked:s.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.'
      : action==='bond-task' && !at(s,q.returnTo) ? placeById[q.returnTo].name+'에서 의뢰를 수행해 줘.'
      : action==='deliver-quest' && ownedReq < needReq ? `${q.reqItemName} ×${needReq}이(가) 필요해 (보유 ${ownedReq}).`
      : action==='deliver-quest' && !at(s,q.returnTo) ? placeById[q.returnTo].name+'에서 납품할 수 있어.'
      : action==='work-quest' && !at(s,q.returnTo) ? placeById[q.returnTo].name+'에서 의뢰를 수행해 줘.'
      : action==='work-quest' && dailyWorkCount >= MAX_DAILY_WORK_QUESTS ? `오늘 현장 의뢰를 ${MAX_DAILY_WORK_QUESTS}건 모두 마쳤어. 내일 다시 수주할 수 있어.`
      : quotaFull ? `오늘 현장 의뢰 할당량 ${MAX_DAILY_WORK_QUESTS}건을 모두 채웠어. 오늘은 받을 수 없어. 내일 다시 받을 수 있어.`
      : action==='claim' && !at(s,q.returnTo) ? placeById[q.returnTo].name+'에서 보상을 받아 줘.'
      : settlesQuest && !whole(s.field.coins+effectiveCoins) ? '보유금이 저장 한도에 도달했어.'
      : settlesQuest && q.id==='courier' && !whole(s.field.trips+1) ? '배달 기록이 저장 한도에 도달했어.'
      : settlesQuest && item ? itemGrantBlock(s,item) : '',
  };
}

// Small read-only selectors keep HUD badges and purse updates out of item menus.
export function fieldQuestView(s) {
  return derivedView(s,'field-quests',()=>withDerivedCache(()=>{
    const records=cityRecords(s);
    return [...quests,...visibleBoardQuests(s).map(boardQuestAsDefinition),...dynamicQuestList(s).map(dynamicQuestAsDefinition)]
      .map(q=>questView(s,q,records)).filter(Boolean);
  }));
}
export function fieldBagCount(s) {
  return derivedView(s,'field-count',()=>items.reduce((n,item)=>n+Math.max(0,quantity(s,item.key)),0)
    + towerBagItems.reduce((n,item)=>n+Math.max(0,item.patronageKind ? patronageBagQuantity(s,item) : (s.items[item.id] || 0)),0)
    + dynamicItemList(s).reduce((n,item)=>n+item.quantity,0)
    + (hasBorrowedBottle(s,cityRecords(s).events) ? 1 : 0));
}
export function fieldPerksView(s) {
  return derivedView(s,'field-perks',()=>homePerksForState(s,partyAffinityPerks(s)));
}
export function fieldEffects(s) {
  const trail=s.tower?.npcTrail;
  return [...(at(s,'gate') && !s.completed && found(s,'wick') ? ['통풍구 위치 기록 · 문지방 판정 +1'] : []),
      ...(s.tower?.waxCover ? ['밀랍 방수 덮개 · '+(s.tower.waxCover.movesLeft ? '남은 층 이동 '+s.tower.waxCover.movesLeft+'회' : '현재 층까지 보호')] : []),
      ...(at(s,'gate') && !s.completed && s.field.focused ? ['집중 · 다음 문지방 판정 +1'] : []),
      ...(trail?.fatigue ? ['환경 피로 '+trail.fatigue] : []),
      ...(trail?.wet ? ['젖음 '+trail.wet] : []),
      ...(trail?.wind ? ['바람 피로 '+trail.wind] : []),
      ...(trail?.lining ? [trail.lining.kind === 'wet' ? '방수 안감 · 젖음 축적 감소' : '방풍 안감 · 바람 피로 축적 감소'] : [])];
}

export function fieldView(s) {
  return derivedView(s, 'field', computeFieldView);
}

function computeFieldView(s) {
  // Item menus are a read-only query. Share relationship/XP replays across all
  // items even when called outside a render, never across a mutating command.
  return withDerivedCache(()=>buildFieldView(s));
}

export function fieldTradeView(s, {type,id}={}) {
  return withDerivedCache(()=>buildFieldView(s,{mode:type==='town-buy' || type==='dungeon-buy' ? 'buy' : 'sell',itemId:id}));
}

function buildFieldView(s, {mode='full',itemId=null}={}) {
  const decorateViewItem=item=>decorateItem({...item,description:manaRecoveryDescription(s,item.description)});
  const full=mode==='full';
  const records=cityRecords(s);
  const {mago,magoHistory} = magoMarket(s,records.magoJournal);
  const {dotom,dotomHistory} = dotomMarket(s);
  const market=cityMarkets[s.place];
  const catalogs=townShops(s);
  const shopPlace=catalogs.length || mago || dotom ? s.place : 'prep';
  const pending=s.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '';
  const bag=(mode==='buy' ? [] : items.filter(item=>quantity(s,item.key)>0)).map(item=>({
    ...item,quantity:quantity(s,item.key),action:'use',blocked:pending || (full ? useBlock(s,item,records) : ''),
  }));
  for (const item of mode==='buy' ? [] : towerBagItems) {
    const qty = item.patronageKind ? patronageBagQuantity(s, item) : (s.items[item.id] || 0);
    if (!(qty > 0)) continue;
    const albumEntry = item.patronageKind === 'album' ? patronageAlbumFor(s, item.patronagePerson) : null;
    const displayItem = albumEntry
      ? {...item, name: albumEntry.title, description: `${albumEntry.summary ? albumEntry.summary + ' · ' : ''}${item.description}`}
      : item;
    if (!full) {bag.push(decorateViewItem({...displayItem,quantity:qty}));continue;}
    if (item.id === OD1_ITEMS.pouch.id && !(s.tower?.activeFloor > 0)) {
      const visit=insideOuterDungeon(s);
      const run=visit?.dungeon.rule.id==='breath' ? visit.run : null;
      const blocked=!run?.combat ? '잠긴 유적에서 교전 중이거나 탑 안에 있을 때 쓸 수 있어.'
        : run.rule >= run.max ? '숨이 가득 찼어.' : '';
      bag.push(decorateViewItem({...displayItem,quantity:qty,action:'use',actionLabel:'숨 '+OD1_ITEMS.pouch.breath+'칸 회복',
        blocked:pending || blocked}));
      continue;
    }
    if (dungeonItemIds.has(item.id)) {
      const use=dungeonTravelItemUse(s,item.id) || dungeonExplorationItemUse(s,item.id) || {label:'까마귀 보내기'};
      const supply=decorateViewItem({...displayItem,quantity:qty,action:'use',actionLabel:use.label,
        blocked:dungeonSupplyBlock(s) || use.blocked || '',
        ...(use.oreChoices ? {supplyChoice:'ore',oreChoices:use.oreChoices} : {}),
        ...(item.id==='item.dungeon.crow' ? {supplyChoice:'crow'} : {})});
      supply.icon=resolveItemIcon(supply);
      bag.push(supply);
      continue;
    }
    const kitchenUse = kitchenDishUse(s, item);
    const specUse = !kitchenUse ? specialtyItemUse(s, item) : null;
    const util = !kitchenUse && !specUse ? utilityItemUse(s, item) : null;
    const potion = !kitchenUse && !specUse && !util ? (item.effect || townItemsById.get(item.id)?.effect) : null;
    const use = kitchenUse || specUse || util || (potion ? recoveryAction(s,potion) : expeditionUse(s,item) || npcItemUse(s,item) || bossItemUse(s,item));
    const decorated = decorateViewItem({...displayItem,quantity:qty,action:use && !use.choices ? 'use' : null,
      actionLabel:use?.label,choices:use?.choices,blocked:pending || use?.blocked || ''});
    decorated.icon = resolveItemIcon(decorated);
    bag.push(decorated);
  }
  if (mode!=='buy' && hasBorrowedBottle(s,records.events)) {
    bag.push(decorateViewItem({id:'item.city.soup-bottle', name:'푸른 끈 국병', category:'의뢰품', subcategory:'맡은 물건', quantity:1,
      description:'맷돌골 제분공이 맡긴 병. 돛나루 푸른 돛 아래 식당에서 딸에게 돌려줄 수 있다.',
      icon:resolveItemIcon({id:'item.city.soup-bottle', name:'푸른 끈 국병', category:'의뢰품', subcategory:'맡은 물건'}), action:null, blocked:''}));
  }
  for (const savedItem of mode==='buy' ? [] : dynamicItemList(s)) {
    const item=playableDynamicItem(savedItem);
    const customStats = item.customStats ? {...item.customStats} : null;
    if (!full) {
      const {id,name,category,subcategory,quantity,description}=item;
      bag.push(decorateViewItem({
        id,name,category,subcategory,quantity,description,dynamic:true,
        ...(customStats ? {baseStats: customStats, customStats} : {}),
      }));continue;
    }
    const meta=itemCategoryMeta(item);
    const effect=itemRecovery(item,meta.consumable);
    const recovery=effect && recoveryAction(s,effect);
    const decorated = decorateViewItem({
      id: item.id, name: item.name, category: item.category, subcategory: item.subcategory, quantity: item.quantity,
      description: item.description,
      ...(item.optionText ? {optionText:item.optionText} : {}),
      ...(customStats ? {baseStats: customStats, customStats} : {}),
      sourcePlaceName:placeById[item.sourcePlace]?.name, sourceTurn:item.sourceTurn ??
        records.itemSources.get(item.sourcePlace+'\0'+item.id),
      action: item.usable === false ? null : 'use', blocked: pending || recovery?.blocked || '', dynamic: true,
      ...(effect ? {effect,actionLabel:recovery.label} : meta.categoryId==='keepsake' ? {actionLabel:'기념품 확인'} : {}),
    });
    decorated.icon = resolveItemIcon(decorated);
    bag.push(decorated);
  }
  const perks = fieldPerksView(s);
  const targets = full ? giftTargets(s) : [];
  const giftTargetStates = targets.map(name => ({
    name,
    giftedToday: giftsGivenToday(s, name),
    limit: MAX_GIFTS_PER_DAY,
  }));
  for (const item of bag) {
    item.wearSlot = wearSlot(item);
    if (!full) continue;
    item.enhancement = itemEnhancement(s, item.id);
    item.baseStatsSummary = item.baseStats ? formatGearStats(item.baseStats) : '';
    item.gearTier = item.gearTier || '';
    item.giftBonus = giftBonusForItem(item);
    item.giftKindLabel = giftKindLabel(item);
    if (item.giftBonus > 0 && targets.length) {
      item.giftTargetBlocks = Object.fromEntries(targets.map(p => [p, giftBlockForTarget(s, item, p)]));
    }
    const baseHeal = item.id === OD1_ITEMS.pouch.id && !(s.tower?.activeFloor > 0) ? 0 : companionHealAmount(item, item.consumable);
    const healInfo = applyCompanionHealBonus(baseHeal, perks);
    item.companionHeal = healInfo.amount;
    item.companionHealBase = healInfo.baseAmount;
    item.companionHealBonus = healInfo.bonus;
    item.companionHealBy = healInfo.by;
    if (item.wearSlot) {
      item.icon = equipmentIcon(item) || item.icon;
      const wear = s.tower?.npcTrail?.wear?.[item.id] || 0;
      item.condition = ['상태 양호','가벼운 마모','마모됨 (능력치 50%)','수리 필요 (능력치 비활성)'][wear];
      const finish=records.gearFinishes.get(item.id);
      if (finish?.finishName) item.condition+=' · '+finish.finishName+' 마감';
      if (item.wearSlot === 'weapon' && !item.weaponType) {
        const inferred = weaponTypeLabel(item);
        if (inferred) item.weaponType = inferred;
      }
    }
  }
  const career = mode!=='buy' && s.career && s.player?.sheet ? getJobView(s) : null;
  const equipment = mode==='buy' ? [] : equippedSlots(s,bag,career?.equippedWeapon);
  const playerFallbackId = equipment[0]?.playerFallbackId || null;
  const companionEquipment = mode==='buy' ? [] : companionEquipmentRoster(s,bag,career?.equippedWeapon);
  if (full) {
    for (const item of bag) {
      if (!item.wearSlot) continue;
      item.equippedHolders = equipmentHolders(s, item.id, {playerFallbackWeaponId: playerFallbackId});
      item.spareQuantity = Math.max(0, item.quantity - item.equippedHolders.length);
    }
  }
  const trail = s.tower?.npcTrail;
  const fieldStock=items.filter(item=>item.place===shopPlace)
    .map(item=>{
      const pricing = applyAffiliationBuyPricing(s, applyShopBuyDiscount(item.price, perks), {isSpecialty: isSpecialtyItem(item.id)});
      return {
        ...item,
        price: pricing.price,
        basePrice: pricing.basePrice,
        priceDiscount: pricing.discount,
        discountRate: pricing.rate,
        discountBy: pricing.by,
        owned: quantity(s, item.key),
        action: 'buy',
        blocked: pending || buyBlock(s, item, records, pricing.price),
      };
    });
  const hour=worldTime(s).hour;
  const stores=catalogs.map(({id,name,items:stock,hours})=>({
    id,name,...(hours ? {hours,open:hour>=hours[0] && hour<hours[1]} : {}),offers:stock.map(row=>{
      const item=byId.get(row.id) || towerItemsById.get(row.id);
      const owned=s.items[item.id] || 0;
      const pricing = applyAffiliationBuyPricing(s, applyShopBuyDiscount(row.price, perks), {isSpecialty: isSpecialtyItem(item.id)});
      const facOwned = Boolean(item.facilityId && s.field?.facilities?.includes(item.facilityId));
      const facInBag = Boolean(item.facilityId && owned > 0);
      const blocked=pending
        || (hours && !(hour>=hours[0] && hour<hours[1]) ? `${name}은 ${String(hours[0]).padStart(2,'0')}:00~${String(hours[1]).padStart(2,'0')}:00에만 열려.` : '')
        || (facOwned ? '이미 개설한 길드 시설이야.' : '')
        || (facInBag ? '이미 가방에 증서가 있어. 가방에서 사용해 개설해 줘.' : '')
        || (s.field.coins<pricing.price ? '보유금이 부족해.'
          : !whole(owned+1) ? '가방 보유 수량이 한도에 도달했어.' : '');
      const maxBuyable = blocked ? 0 : item.facilityId ? 1 : Math.min(20, pricing.price > 0 ? Math.floor(s.field.coins / pricing.price) : 1);
      return decorateViewItem({
        ...item,
        ...row,
        price: pricing.price,
        basePrice: pricing.basePrice,
        priceDiscount: pricing.discount,
        discountRate: pricing.rate,
        discountBy: pricing.by,
        baseStatsSummary: item.baseStats ? formatGearStats(item.baseStats) : '',
        gearTier: item.gearTier || '',
        giftKindLabel: giftKindLabel(item),
        icon: item.icon || resolveItemIcon(item),
        owned,
        maxBuyable,
        action: 'town-buy',
        blocked,
      });
    }),
  }));
  const currentTradeDay = adventureDay(s.clock) + 1;
  const localExtra = townLocalExtras[s.place];
  if (market || localExtra) {
    const extraOffers = (localExtra?.offers || []).map(row => {
      const item = byId.get(row.id) || towerItemsById.get(row.id);
      const owned = s.items[item.id] || 0;
      const pricing = applyAffiliationBuyPricing(s, applyShopBuyDiscount(row.price, perks), {isSpecialty: isSpecialtyItem(item.id)});
      const specialtyCap = isSpecialtyItem(item.id) ? MAX_DAILY_SPECIALTY_BUY : null;
      const boughtToday = specialtyCap
        ? s.log.reduce((sum, line) => sum + (line.role === 'system' && line.fieldAction === 'town-buy' && line.fieldId === item.id && line.townTrade?.day === currentTradeDay ? (line.townTrade?.quantity ?? 1) : 0), 0)
        : 0;
      const blocked = pending
        || (specialtyCap && boughtToday >= specialtyCap ? `오늘 이 특산품의 도매 한도(${specialtyCap}개)를 모두 구매했어. 내일 다시 입고돼.` : '')
        || (s.field.coins < pricing.price ? '보유금이 부족해.'
          : !whole(owned + 1) ? '가방 보유 수량이 한도에 도달했어.' : '');
      const maxBuyable = blocked ? 0 : Math.min(20, pricing.price > 0 ? Math.floor(s.field.coins / pricing.price) : 1, specialtyCap ? Math.max(0, specialtyCap - boughtToday) : 20);
      return decorateViewItem({
        ...item,
        ...row,
        price: pricing.price,
        basePrice: pricing.basePrice,
        priceDiscount: pricing.discount,
        discountRate: pricing.rate,
        discountBy: pricing.by,
        baseStatsSummary: item.baseStats ? formatGearStats(item.baseStats) : '',
        gearTier: item.gearTier || '',
        giftKindLabel: giftKindLabel(item),
        ...(specialtyCap ? {dailyBuyLimit: specialtyCap, dailyBought: boughtToday} : {}),
        icon: item.icon || resolveItemIcon(item),
        owned,
        maxBuyable,
        action: 'town-buy',
        blocked,
      });
    });
    stores.push({
      id: 'local',
      name: market?.merchant || localExtra.merchant,
      offers: [...fieldStock.map(item => ({...item, maxBuyable: item.blocked ? 0 : item.key === 'potion' ? Math.min(20, Math.floor(s.field.coins / item.price)) : 1, action: 'town-buy'})), ...extraOffers],
    });
  }
  if (mode==='buy') return {townShops:stores,tradeDay:stores.length ? currentTradeDay : null,
    dungeonShop:dungeonShopView(s,perks,row=>decorateViewItem({...row,icon:resolveItemIcon(row)}))};
  const atTownShop = stores.length > 0;
  const atMerchant = atTownShop || Boolean(mago) || at(s, 'prep');
  const sellAction = atTownShop ? 'town-sell' : 'sell';
  const sellOffers = (full || !itemId ? bag : bag.filter(item=>item.id===itemId)).map(item => {
    const shopBasePrice = townShopPrice(item.id);
    const basePrice = itemResaleBasePrice(item, shopBasePrice);
    const specialtyPrice = townSpecialtySellPrice(item.id, s.place);
    const marketSurge = specialtyPrice != null && isMarketSurgeTown(s, s.place);
    const surgedSpecialty = marketSurge
      ? Math.max(specialtyPrice + 1, Math.round(specialtyPrice * MARKET_SURGE_MULTIPLIER))
      : specialtyPrice;
    const affSpecialty = surgedSpecialty != null ? affiliationSpecialtySellMultiplier(s) : {multiplier: 1, label: ''};
    const adjustedSpecialty = surgedSpecialty != null && affSpecialty.multiplier > 1
      ? Math.max(surgedSpecialty + 1, Math.round(surgedSpecialty * affSpecialty.multiplier))
      : surgedSpecialty;
    const baseSellPrice = adjustedSpecialty ?? itemSellPrice(item,basePrice);
    const specialtyBonus = specialtyPrice != null;
    const soldInShop = shopBasePrice != null || byId.has(item.id) || dungeonItemIds.has(item.id);
    const sellPricing = applyShopSellBonus(baseSellPrice, basePrice, perks, {isSpecialty: specialtyBonus, soldInShop});
    const arcSellRate = personalArcSellBonusRate(s);
    const price = arcSellRate > 0 && sellPricing.price > 0
      ? Math.max(sellPricing.price + 1, Math.round(sellPricing.price * (1 + arcSellRate)))
      : sellPricing.price;
    const holders = equipmentHolders(s, item.id, {playerFallbackWeaponId: playerFallbackId});
    const equippedCount = holders.length;
    const companionOwners = [...new Set(holders.map(h => h.owner).filter(Boolean))];
    const playerWears = holders.some(h => h.owner === null);
    const reserveCount = Math.max(equippedCount, (item.id === firstRainItemId && !s.tower?.firstRainZone) ? 1 : 0);
    const sellableQuantity = item.categoryId === 'quest' || item.bound ? 0 : Math.max(0, item.quantity - reserveCount);
    const locationBlocked = !atMerchant ? placeById[shopPlace].name + ' 또는 마을 상점에서 되팔 수 있어.' : '';
    const blocked = pending || locationBlocked || (item.categoryId === 'quest' ? '맡은 의뢰품은 판매할 수 없어.'
      : item.bound ? (item.id === OD1_ITEMS.flute.id ? '상군 잠녀가 건넨 기념품은 팔 수 없어.' : OUTER_DUNGEON_ITEMS.some(reward=>reward.id===item.id) ? '던전에서 받은 기념품은 팔 수 없어.' : item.patronageKind ? '동료 후원으로 간직한 기념품은 팔 수 없어.' : '스승에게 받은 기념품은 팔 수 없어.')
      : equippedCount > 0 && item.quantity <= equippedCount ? (playerWears ? '장착 중인 장비는 해제한 뒤 판매할 수 있어.' : `동료가 장착 중인 장비는 해제한 뒤 판매할 수 있어 (${companionOwners.join('·')}).`)
      : item.id === firstRainItemId && item.quantity === 1 && !s.tower?.firstRainZone ? '첫비를 내릴 구역을 선택할 때까지 간직해 줘.'
      : !whole(s.field.coins + price) ? '보유금이 저장 한도에 도달했어.' : '');
    const allPrice = price * sellableQuantity;
    const allBlocked = blocked || (sellableQuantity < 2 ? '판매할 수량이 부족해.'
      : !whole(s.field.coins + allPrice) ? '보유금이 저장 한도에 도달했어.' : '');
    return {
      ...item,
      owned: item.quantity,
      sellableQuantity,
      price,
      baseSellPrice: sellPricing.basePrice,
      sellBonus: sellPricing.bonus,
      sellBonusRate: sellPricing.rate,
      sellBonusBy: sellPricing.by,
      allPrice,
      specialtyBonus,
      ...(marketSurge ? {marketSurge: true} : {}),
      action: sellAction,
      actionLabel: '1개 판매',
      blocked,
      allBlocked,
    };
  });
  if (mode==='sell') return {townShops:stores,tradeDay:stores.length ? currentTradeDay : null,mago,sellOffers,
    merchant:mago?.name || dotom?.name || market?.merchant || stores[0]?.name || '준비실 보급 상인'};
  const dungeonShop=dungeonShopView(s,perks,row=>decorateViewItem({...row,icon:resolveItemIcon(row)}));
  // The entrance and the dungeon floors share the ordinary (non-town) resale tariff.
  const crowOffers=dungeonShop && s.items['item.dungeon.crow']>0
    ? sellOffers.filter(row=>row.sellableQuantity>0 && row.id!=='item.dungeon.crow' && whole(s.field.coins+row.price))
      .map(({id,name,price,sellableQuantity,dynamic})=>({id,name,price,sellableQuantity,dynamic}))
    : [];
  const crowTicket=bag.find(item=>item.supplyChoice==='crow');
  if (crowTicket && !crowTicket.blocked && !crowOffers.length) crowTicket.blocked='까마귀에게 맡겨 팔 수 있는 물품이 없어.';
  const recipes = craftRecipesView(s).map(recipe => {
    const res = decorateViewItem(recipe.result);
    res.icon = resolveItemIcon(res);
    return {...recipe, result: res};
  });
  const rawVein = floorOreVein(s);
  const oreVein = rawVein ? (() => {
    const p = decorateViewItem(rawVein.primary);
    p.icon = resolveItemIcon(p);
    return {...rawVein, primary: p};
  })() : null;
  // 착용 가능한 장비와 마력석을 강화 대상으로 포함한다.
  const enhanceTargets = bag.filter(item => Boolean(item.wearSlot)).map(item => ({
    id: item.id,
    name: item.name,
    icon: item.icon,
    wearSlot: item.wearSlot,
    ...(item.weaponType ? {weaponType: item.weaponType} : {}),
    ...(item.stoneStat ? {stoneStat: item.stoneStat, stoneTier: item.stoneTier} : {}),
    gearTier: item.gearTier || '',
    baseStatsSummary: item.baseStatsSummary || '',
    equipped: totalEquippedCount(s, item.id, {playerFallbackWeaponId: playerFallbackId}) > 0,
    enhancement: item.enhancement,
    options: enhanceOptionsForItem(s, item),
  }));
  const guildFacilities = (s.field.facilities || []).map(id => GUILD_FACILITIES[id]).filter(Boolean);
  const guildSupply = guildSupplyView(s);
  const blacksmith = townBlacksmithView(s,bag,equipment);
  if (blacksmith) stores.push(blacksmith);
  // 층 보상 분해(대장간이 있는 도시). 목록에 가방과 같은 아이콘을 붙인다.
  const lootIcon = id => bag.find(item=>item.id === id)?.icon || (towerItemsById.has(id) ? resolveItemIcon(decorateViewItem(towerItemsById.get(id))) : null);
  const rawDismantle = dismantleView(s);
  const dismantleRow = row => ({...row,icon:lootIcon(row.id),result:{...row.result,icon:lootIcon(row.result.id)}});
  const dismantle = rawDismantle.open ? {ready:rawDismantle.ready.map(dismantleRow),locked:rawDismantle.locked.map(dismantleRow)} : null;
  return {
    revision:s.field.revision,coins:s.field.coins,currency:'동화',atShop:at(s,shopPlace),shopPlace,merchant:mago?.name || dotom?.name || market?.merchant || stores[0]?.name || '준비실 보급 상인',
    townShops:stores,dungeonShop,crowOffers,blacksmith,dismantle,sellOffers,tradeDay:stores.length ? currentTradeDay : null,
    mago,magoHistory,dotom,dotomHistory,
    quests:fieldQuestView(s),
    shop:mago ? mago.offers.map(item=>decorateViewItem({...item,action:'mago-buy',blocked:item.buyBlocked}))
      : dotom ? dotom.offers.map(item=>decorateViewItem(item))
      : fieldStock.length ? fieldStock : stores[0]?.offers || [],
    bag,equipment,companionEquipment,recipes,oreVein,enhanceTargets,giftTargets:targets,giftTargetStates,guildFacilities,guildSupply,injuredCompanions:injuredCompanions(s),affinityPerks:perks,busy:Boolean(s.pendingReply),
    effects:fieldEffects(s),
  };
}

function useItem(s,item) {
  const discover=(flag,note)=>{ s.field.discoveries.push(flag); return note; };
  const spend=key=>{const id=key==='potion'?PRACTICE.rewardId:prefix+key;s.items[id]-=1;};
  if (item.finding) {
    if (item.category!=='도구') spend(item.key);
    return item.finding;
  }
  switch(item.key) {
    case 'candle': spend('candle'); return discover('wick','촛불이 문지방 아래로 기울었다. 통풍구 위치 기록 · 문지방 조사 +1.');
    case 'scroll': spend('scroll'); return discover('tracing','도면의 반달에 종이를 겹쳐 문지방 탁본을 떴다.');
    case 'bell': return found(s,'gateBell') ? discover('hallBell','중앙 홀에서 되울린 응답음을 기록했다.') : discover('gateBell','입구에서 마지막으로 남는 방울 소리를 기록했다.');
    case 'hammer':
    case 'ore':
      if (found(s,'rivet')) return discover('mended','리벳 머리를 두드려 중앙 홀의 길표를 고정했다.');
      spend('ore'); return discover('rivet','구리 광석을 두드려 길표에 맞는 리벳 하나를 만들었다.');
    case 'herb': spend('herb'); return discover('bedding','약초 줄기를 엮어 무늬 알이 구르지 않을 받침을 만들었다.');
    case 'potion':
      spend('potion');
      if (at(s,'prep')) return discover('warmed','물약을 한 방울씩 적시자 약초 받침이 손바닥처럼 따뜻해졌다.');
      s.field.focused=true;return '물약을 마셔 손끝의 떨림을 가라앉혔다. 다음 문지방 조사 +1.';
    case 'egg': spend('egg');return discover('hatched','껍질이 벌어지고 동전만 한 돌도마뱀이 작업대의 볕 드는 틈으로 기어갔다.');
  }
}

const questFindings={tracing:['tracing'],echo:['wick','gateBell','hallBell'],rivets:['rivet','mended'],
  hatch:['bedding','warmed','hatched']};

// The completion-time roster is not evidence of having done the work. Retain
// performers from the actual task receipts, including companions who left.
function questNpcParticipants(state,quest) {
  const people=new Set();
  const market=Object.values(cityMarkets).find(entry=>entry.visit.id===quest.id || entry.supply.id===quest.id);
  const events=market?.visit.id===quest.id ? market.visit.events || market.visit.steps.map(([,event])=>event) : [];
  const items=market?.supply.id===quest.id ? market.items.map(item=>prefix+item.key) : [];
  const findings=questFindings[quest.id] || [];
  const courier=quest.id==='courier' || quest.boardCategory==='courier';
  let accepted=false,delivered=false;
  for (const line of state.log) {
    if (line.fieldId===quest.id && ['cancel','claim'].includes(line.fieldAction) ||
        line.questEvent?.questId===quest.id && ['cancel','remove'].includes(line.questEvent.action)) {
      people.clear();accepted=false;delivered=false;
    }
    if (line.fieldId===quest.id && line.fieldAction==='accept') {accepted=true;delivered=false;}
    const delivery=courier && accepted && !delivered && line.place===(quest.targetPlace || quest.returnTo) &&
      (line.sceneAction==='move' || line.firstVisits || Array.isArray(line.departurePeople));
    if (delivery) delivered=true;
    const performed=delivery || line.questProgress?.questId===quest.id || line.boardQuestDone===quest.id ||
      line.fieldAction==='bond-task' && line.fieldId===quest.id || events.includes(line.cityEvent) ||
      line.fieldAction==='use' && items.includes(line.fieldId) ||
      line.fieldDiscoveries?.some(flag=>findings.includes(flag)) || quest.id==='tracing' && line.preparedPlan;
    if (performed && Array.isArray(line.npcParticipants)) for (const name of line.npcParticipants) {
      if (typeof name==='string' && validPartyName(name) && name!==state.player.name) people.add(name);
    }
  }
  return [...people];
}

function fieldSpecialists(state,kind,names=travellingParty(state)) {
  return names.filter(name=>travellingParty(state).includes(name) && companionHealth(state,name)?.current>0 &&
    npcGrowthProfile(name).evidenceKinds.includes(kind));
}

function dispatchDungeonCrow(s,cargo) {
  if (!Array.isArray(cargo) || cargo.length<1 || cargo.length>3) throw Error('까마귀에게 맡길 물품을 한 종류에서 세 종류까지 골라 줘.');
  const offers=fieldView(s).crowOffers;
  const seen=new Set();
  let total=0;
  const delivery=cargo.map(row=>{
    const offer=offers.find(item=>item.id===row?.id);
    if (!offer || seen.has(offer.id) || !Number.isSafeInteger(row.quantity) || row.quantity<1 || row.quantity>offer.sellableQuantity)
      throw Error('보낼 수 있는 물품과 수량을 다시 확인해 줘.');
    seen.add(offer.id);
    total+=offer.price*row.quantity;
    return {...offer,quantity:row.quantity};
  });
  if (!whole(s.field.coins+total)) throw Error('보유금이 저장 한도에 도달했어.');
  for (const item of delivery) {
    if (item.dynamic) takeSceneItem(s,item.id,item.quantity);
    else s.items[item.id]-=item.quantity;
  }
  s.items['item.dungeon.crow']--;
  s.field.coins+=total;
  return {text:'짐꾼 까마귀 · '+delivery.map(item=>item.name+' ×'+item.quantity).join(', ')+' 판매 · '+formatMoney(total)+' 획득.',
    sale:{merchant:'던전 입구',price:total,cargo:delivery.map(({id,quantity,price})=>({id,quantity,price}))}};
}

export function performFieldAction(s,{type,id,expectedRevision,tradeDay,shopId,shopPlace,quantity:requestedQty,tierId,person,oreId,cargo,role,slot,choice,form,text,stats,source}={}) {
  // 종루 소식판은 전투 중에도 읽고 고를 수 있다. 턴과 게임 시간을 쓰지 않는다.
  if (WORLD_EVENT_ACTIONS.includes(type)) {
    const result=performWorldEventAction(s,{type,id,role,expectedRevision});
    if (result.share) shareNpcExperience(s,{id:result.share.id,xp:result.share.xp,reason:result.text,kind:'quest'});
    syncCharacterLevel(s);
    return result.text;
  }
  // 둘러보기 「한 바퀴」 · 「더 깊이」. 턴은 쓰지 않고 게임 시간만 흐른다.
  if (STROLL_ACTIONS.includes(type)) return performStrollAction(s,{type,expectedRevision});
  if (combatEngaged(s) && !usesLegacyCombatRules(s)) throw Error('교전 중 물품 사용은 전투 행동에서 골라 줘. 보급과 장비 변경은 전투를 마치거나 철수한 뒤 할 수 있어.');
  if (type==='dotom-buy') return performDotomTrade(s,{id,expectedRevision,tradeDay,quantity:requestedQty});
  if (['mago-buy','mago-barter','mago-reserve','mago-collect'].includes(type)) return performMagoTrade(s,{type,id,expectedRevision,tradeDay});
  if (s.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (expectedRevision!==s.field.revision) throw Error('현장 상황이 바뀌었어. 다시 확인해 줘.');
  const previousDiscoveries=s.field.discoveries.length;
  let message, extra = {}, questParticipants=null, healingAssistant=null, beforeSupplyTurn=null;
  const previousTurn=s.turn;
  const resolveSellQty = (item) => {
    const qty = requestedQty == null ? 1 : Number(requestedQty);
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > item.sellableQuantity) {
      throw Error('판매할 수량을 다시 확인해 줘.');
    }
    const total = item.price * qty;
    if (!whole(s.field.coins + total)) throw Error('보유금이 저장 한도에 도달했어.');
    return {qty, total};
  };
  if (type==='bank') {
    const result=transactBank(s,id,requestedQty);
    message=result.message;
    extra={bankTransaction:result.transaction};
  } else if (type==='town-buy' || type==='town-sell' || type==='dungeon-buy') {
    const view=fieldTradeView(s,{type,id});
    const dungeon=type==='dungeon-buy';
    const shop=dungeon ? view.dungeonShop : view.townShops.find(store=>store.id===shopId);
    if (!shop || shop.service || shopPlace!==s.place) throw Error(dungeon ? '현재 위치의 던전 상시상점을 다시 열어 줘.' : '현재 마을의 매장을 다시 선택해 줘.');
    if (!dungeon && String(tradeDay)!==String(view.tradeDay)) throw Error('게임 날짜가 바뀌었어. 오늘의 물품을 다시 확인해 줘.');
    const buying=type!=='town-sell';
    const item=(buying ? [...shop.offers,...(shop.stoneOffers || [])] : view.sellOffers).find(row=>row.id===id);
    if (!item || item.blocked) throw Error(item?.blocked || '이 매장에서 지금 거래할 수 없는 물품이야.');
    if (buying) {
      const qty = requestedQty == null ? 1 : Number(requestedQty);
      const maxQty = item.maxBuyable ?? (item.blocked ? 0 : 1);
      if (!Number.isSafeInteger(qty) || qty < 1 || qty > maxQty) throw Error('구매할 수량을 다시 확인해 줘.');
      // 잡우편 할인 쪽지: 그 마을 가게에서 한 번, 1~3닢(총액 안에서).
      const coupon = dungeon ? null : usableMailCoupon(s, s.place);
      const couponOff = coupon ? Math.min(coupon.off, item.price * qty) : 0;
      const totalCost = item.price * qty - couponOff;
      if (s.field.coins < totalCost) throw Error('보유금이 부족해.');
      if (!whole(item.owned + qty)) throw Error('가방 보유 수량이 한도에 도달했어.');
      s.items[id]=item.owned+qty;
      s.field.coins-=totalCost;
      if (coupon && couponOff > 0) spendMailCoupon(s, coupon.id);
      const detour = !dungeon ? canaanCoreCityDetourMinutes(s, s.place) : 0;
      if (detour > 0) advanceWorldClock(s, detour);
      const discNote = (item.priceDiscount > 0 && item.discountBy
        ? ` (${item.discountBy.name} 흥정 -${Math.round(item.discountRate * 100)}%)`
        : '') + (couponOff > 0 ? ` (할인 쪽지 -${couponOff}닢)` : '')
        + (detour > 0 ? ` (순찰 우회 +${detour}분)` : '');
      message=shop.name+' · '+item.name+' ×'+qty+' 구매 · '+formatMoney(totalCost)+' 사용'+discNote+'.';
      const stoneTrade=dungeon && item.stoneMerchant;
      if (stoneTrade) message=item.stoneMerchant.name+' · '+item.name+' ×'+qty+' 구매 · '+formatMoney(totalCost)+' 사용'+discNote+'.';
      extra=stoneTrade ? {dungeonTrade:{shopId:item.stoneMerchant.id,price:totalCost,quantity:qty,day:item.stoneMerchant.day}} :
        dungeon ? {dungeonTrade:{shopId:shop.id,price:totalCost,quantity:qty}} :
        {townTrade:{shopId,day:view.tradeDay,price:totalCost,...(qty > 1 ? {quantity:qty} : {})}};
    } else {
      const {qty, total} = resolveSellQty(item);
      if (item.dynamic) {
        if (takeDynamicItem(s,id,qty)?.removed!==qty) throw Error('가방에 없는 물품이야.');
      } else {
        s.items[id]=item.owned-qty;
      }
      s.field.coins+=total;
      const bonusNote = item.sellBonus > 0 && item.sellBonusBy
        ? ` (${item.sellBonusBy.name} 흥정 +${Math.round(item.sellBonusRate * 100)}%)`
        : '';
      message=shop.name+' · '+item.name+' ×'+qty+' 판매 · '+formatMoney(total)+' 획득'+bonusNote+'.';
      extra={townTrade:{shopId,day:view.tradeDay,price:total,quantity:qty}};
    }
  } else if (type === 'repair-gear') {
    const smith = fieldView(s).blacksmith;
    if (!smith || shopId !== smith.id || shopPlace !== s.place) throw Error('현재 마을의 대장간을 다시 선택해 줘.');
    const item = smith.offers.find(row => row.id === id);
    if (!item || item.blocked) throw Error(item?.blocked || '가방에 없는 장비는 수리할 수 없어.');
    s.field.coins -= item.repairCost;
    s.tower.npcTrail.wear[id] = 0;
    clampCompanionHealth(s);
    const costLabel = item.repairCost > 0 ? formatMoney(item.repairCost)+' 사용' : '주거 도시 단골 공방 무료 정비';
    message = smith.name+' · '+item.name+' 수리 완료 · '+item.wearLabel+' → 상태 양호 · '+costLabel+'.';
    extra = {townRepair:{shopId,place:s.place,wearBefore:item.wear,price:item.repairCost}};
  } else if (type === 'repair-all-gear') {
    const smith = fieldView(s).blacksmith;
    if (!smith || shopId !== smith.id || shopPlace !== s.place) throw Error('현재 마을의 대장간을 다시 선택해 줘.');
    if (smith.repairAllBlocked) throw Error(smith.repairAllBlocked);
    const worn = smith.offers.filter(row => row.wear > 0);
    if (!worn.length) throw Error('수리할 손상 장비가 없어.');
    const totalCost = worn.reduce((sum, row) => sum + row.repairCost, 0);
    if (s.field.coins < totalCost) throw Error('일괄 수리에 필요한 보유금이 부족해.');
    s.field.coins -= totalCost;
    for (const row of worn) s.tower.npcTrail.wear[row.id] = 0;
    clampCompanionHealth(s);
    const costLabel = totalCost > 0 ? formatMoney(totalCost)+' 사용' : '주거 도시 단골 공방 무료 정비';
    message = smith.name+' · 손상 장비 '+worn.length+'종 일괄 수리 완료 · '+costLabel+'.';
    extra = {townRepairAll:{shopId,place:s.place,count:worn.length,price:totalCost}};
  } else if (type === 'home-settle') {
    const targetPlace = id || s.place;
    const standing = townStanding(s, targetPlace);
    const result = settleHomeCity(s, targetPlace, {standingLevel: standing.level});
    if (!result.ok) throw Error(result.reason);
    message = result.note;
    extra = {homeSettle:{city:targetPlace,firstSettle:result.firstSettle,cost:result.cost}};
  } else if (type === 'home-leave') {
    const result = leaveHomeCity(s);
    if (!result.ok) throw Error(result.reason);
    message = result.note;
    extra = {homeLeave:{city:result.spec.id}};
  } else if (type === 'aff-join') {
    if (combatEngaged(s)) throw Error('교전 중에는 소속에 합류할 수 없어.');
    const result = applyMidGameAffiliation(s, id, {source: 'town', requireHub: true, skipLog: true});
    message = result.text;
    extra = {
      affiliationJoin: `${result.group.id}:${result.post.id}`,
      ...(result.affinityShift.length ? {affinityShift: result.affinityShift} : {}),
    };
  } else if (type === 'sell') {
    const view = fieldTradeView(s,{type,id});
    if (!view.mago && !at(s, 'prep')) throw Error('현재 위치에 물건을 되팔 상인이 없어.');
    if (view.mago && tradeDay && String(tradeDay) !== String(view.mago.day)) {
      throw Error('마고의 영업일이 바뀌었어. 상점 화면을 다시 확인해 줘.');
    }
    const item = view.sellOffers.find(row => row.id === id);
    if (!item || item.blocked) throw Error(item?.blocked || '지금 되팔 수 없는 물품이야.');
    const {qty, total} = resolveSellQty(item);
    if (item.dynamic) {
      if (takeDynamicItem(s, id, qty)?.removed !== qty) throw Error('가방에 없는 물품이야.');
    } else {
      s.items[id] = item.owned - qty;
    }
    s.field.coins += total;
    const merchantName = view.mago ? view.mago.name : view.merchant;
    const bonusNote = item.sellBonus > 0 && item.sellBonusBy
      ? ` (${item.sellBonusBy.name} 흥정 +${Math.round(item.sellBonusRate * 100)}%)`
      : '';
    message = merchantName + ' · ' + item.name + ' ×' + qty + ' 판매 · ' + formatMoney(total) + ' 획득' + bonusNote + '.';
    extra = {sale: {merchant: merchantName, price: total, quantity: qty}};
  } else if (type === 'equip' || type === 'unequip') {
    const requestedSlot = typeof slot === 'string' && slot ? slot : undefined;
    if (typeof person === 'string' && person) {
      const {bag} = fieldView(s);
      const career = s.career && s.player?.sheet ? getJobView(s) : null;
      message = changeCompanionEquipment(s, person, bag, career?.equippedWeapon, type, id, requestedSlot);
      extra = {companionEquipment: {person, action: type, ...(requestedSlot ? {slot: requestedSlot} : {})}};
    } else {
      const {equipment} = fieldView(s);
      message = changeEquipment(s,equipment,type,id,requestedSlot);
      if (type === 'equip' && s.field.equipped.weapon === id && s.career) {
        const career = getJobView(s);
        if (career.activeWeaponSlot) s.career.weaponSlot = career.activeWeaponSlot;
      }
    }
  } else if (type === 'rain-zone') {
    message = chooseFirstRain(s,id);
  } else if (type === 'craft') {
    settleLabResearch(s);
    const {text, ...details} = performCraft(s, id, requestedQty);
    message = text;
    extra = details;
  } else if (type === DISMANTLE_ACTION) {
    const {text, ...details} = dismantleFloorReward(s, id);
    message = text;
    extra = details;
  } else if (type === STONE_FUSE_ACTION) {
    // 떠돌이 마석상 또는 뒤뜰 연구실 합성대: 같은 등급 셋을 윗등급 하나로.
    const {text, ...details} = fuseManaStones(s, id, {source: source === 'lab' ? 'lab' : 'shop'});
    message = text;
    extra = details;
  } else if (type === 'claim-supply') {
    const {text, ...details} = claimGuildDailySupply(s);
    message = text;
    extra = details;
  } else if (type === 'mine-ore') {
    const {text, ...details} = mineFloorOre(s);
    message = text;
    extra = details;
  } else if (type === 'enhance') {
    const target = fieldView(s).bag.find(item => item.id === id);
    if (!target) throw Error('가방에 없는 장비야.');
    const {text, ...details} = enhanceEquipment(s, target, tierId);
    clampCompanionHealth(s);
    message = text;
    extra = details;
  } else if (type === 'set-item-stats') {
    if (typeof id !== 'string' || !id.startsWith(DYNAMIC_ITEM_PREFIX)) {
      throw Error('장면에서 얻은 아이템만 추가 능력치를 설정할 수 있어.');
    }
    const entry = dynamicItemList(s).find(item => item.id === id && item.quantity > 0);
    if (!entry) throw Error('가방에 있는 장면 아이템만 추가 능력치를 설정할 수 있어.');
    const targetSlot = wearSlot({...entry, ...itemCategoryMeta(entry)});
    if (!targetSlot || targetSlot === 'stone') {
      throw Error('착용할 수 있는 장면 장비(무기·방어구·장신구)만 추가 능력치를 설정할 수 있어.');
    }
    const nextStats = parseCustomItemStats(stats);
    if (sameCustomItemStats(entry.customStats, nextStats)) {
      throw Error('변경된 추가 능력치가 없어.');
    }
    if (nextStats) entry.customStats = nextStats;
    else delete entry.customStats;
    clampCompanionHealth(s);
    const summary = nextStats ? formatGearStats(nextStats) : '';
    message = nextStats
      ? `장면 장비 능력치 설정 · ${entry.name} · ${summary}.`
      : `장면 장비 능력치 초기화 · ${entry.name}.`;
    extra = {customItemStats: {itemId: entry.id, itemName: entry.name, stats: nextStats || {}}};
  } else if (type === 'toggle-world-link') {
    const nextIsolated = !(s.field?.worldFootprint?.isolated === true);
    syncWorldFootprint(s, {isolated: nextIsolated});
    message = nextIsolated
      ? '세계선 설정 · 이 캐릭터를 독립 세계선으로 분리했다 (다른 캐릭터와 행적·혼인·후원을 연동하지 않음).'
      : '세계선 설정 · 이 캐릭터를 계정 공유 세계선에 다시 연결했다.';
    extra = {audience: 'player', worldLinkToggle: {isolated: nextIsolated}};
  } else if (type === 'gift') {
    const view = fieldView(s);
    const item = view.bag.find(row => row.id === id);
    if (!item) throw Error('가방에 없는 물품이야.');
    const points = giftBonusForItem(item);
    if (!points) throw Error('선물할 수 있는 물품이 아니야.');
    if (!person || !view.giftTargets.includes(person)) throw Error('지금 곁에 있는 인물에게만 선물할 수 있어.');
    if (!item.dynamic && !(s.items[id] > 0)) throw Error('가방에 없는 물품이야.');
    if (item.wearSlot) {
      const used = totalEquippedCount(s, item.id, {playerFallbackWeaponId: view.equipment[0]?.playerFallbackId || null});
      if (item.quantity <= used) throw Error('장착 중인 장비는 해제한 뒤 선물할 수 있어.');
    }
    const generous = mealGiftBonus(s, {spendCharge: true});
    const outcome = resolveGiftPresentation(s, item, person, points + generous);
    if (item.dynamic) {
      if (takeDynamicItem(s, id, 1)?.removed !== 1) throw Error('가방에 없는 물품이야.');
    } else {
      s.items[id]--;
    }
    message = outcome.message + (generous ? ' (넉넉한 마음 · 신뢰 +1)' : '');
    extra = outcome.extra;
  } else if (type === 'heal-companion') {
    const view = fieldView(s);
    const item = view.bag.find(row => row.id === id);
    if (!item) throw Error('가방에 없는 물품이야.');
    const healAmt = item.companionHeal || 0;
    if (!(healAmt > 0)) throw Error('동행자의 체력을 회복할 수 있는 물품이 아니야.');
    const target = person && companionHealth(s, person);
    if (!target) throw Error('현재 동행 중인 동료만 치료할 수 있어.');
    if (target.current >= target.maximum) throw Error(`${person}의 체력이 이미 가득 찼어.`);
    if (item.dynamic) {
      if (takeDynamicItem(s, id, 1)?.removed !== 1) throw Error('가방에 없는 물품이야.');
    } else {
      if (!(s.items[id] > 0)) throw Error('가방에 없는 물품이야.');
      s.items[id]--;
    }
    const gained = changeCompanionHp(s, person, healAmt);
    healingAssistant=item.companionHealBy?.name;
    const after = companionHealth(s, person);
    const healPerkNote = item.companionHealBonus > 0 && item.companionHealBy
      ? ` (${item.companionHealBy.name} 동행 치료 지원 +${item.companionHealBonus})`
      : '';
    message = `${person} 치료 · ${item.name} ×1 사용 · ${person} HP +${gained}${healPerkNote} (${after.current}/${after.maximum}) · 신뢰 +1.`;
    extra = {companionHeal: {person, itemId: item.id, itemName: item.name, amount: gained, hp: after.current, maxHp: after.maximum, points: 1}};
  } else if (PATRONAGE_ACTIONS.includes(type)) {
    const detail = performPatronageActionDetail(s, {type, person, text});
    message = detail.text;
    extra = detail.action ? {patronageAction: detail.action} : detail.reset ? {patronageReset: detail.reset} : {};
  } else if (type==='use' && dungeonItemIds.has(id)) {
    if (!(s.items[id]>0)) throw Error('가방에 없는 물품이야.');
    const blocked=dungeonSupplyBlock(s);
    if (blocked) throw Error(blocked);
    let result;
    if (id==='item.dungeon.crow') result=dispatchDungeonCrow(s,cargo);
    else {
      beforeSupplyTurn=captureTurnDomain(s);
      result=dungeonTravelItemUse(s,id) ? useDungeonTravelSupply(s,id) : useDungeonExplorationSupply(s,id,oreId);
    }
    const {text,...details}=result;
    message=text;
    extra=details;
  } else if (type === 'use' && towerItemsById.has(id)) {
    const item = towerItemsById.get(id);
    if (!(s.items[id] > 0)) throw Error('가방에 없는 물품이야.');
    if (id === OD1_ITEMS.pouch.id && !(s.tower?.activeFloor > 0)) throw Error('잠긴 유적에서는 전투 행동으로 숨방 가죽 주머니를 써 줘.');
    const kitchenUse = kitchenDishUse(s, item);
    const specUse = !kitchenUse ? specialtyItemUse(s, item) : null;
    const util = !kitchenUse && !specUse ? utilityItemUse(s, item) : null;
    const potion = !kitchenUse && !specUse && !util ? (item.effect || townItemsById.get(id)?.effect) : null;
    if (kitchenUse) {
      message = eatKitchenDish(s, item).text;
    } else if (specUse) {
      const {text, ...details} = useSpecialtyItem(s, item);
      message = text;
      extra = details;
    } else if (util) {
      const {text, ...details} = useUtilityItem(s, item);
      message = text;
      extra = details;
    } else if (potion) {
      const {blocked,gain,gainedLabel}=recoveryAction(s,potion);
      if (blocked) throw Error(blocked);
      changePlayResource(s,potion.resource,gain);
      s.items[id]--;
      message=item.name+' 1개 사용 · '+gainedLabel+' 회복.';
    } else {
      const handler = npcItemUse(s,item) ? useNpcItem : bossItemUse(s,item) ? useBossItem : useExpeditionItem;
      const {text,...details} = handler(s,item);
      message = text;
      extra = details;
    }
  } else if (GUILD_ACTIONS.includes(type) || GAZETTE_ACTIONS.includes(type) || GUILD_HALL_ACTIONS.includes(type)) {
    // 등반자 길드: 지점 도장, 행선지 적기, 구조 의뢰, 합동 원정, 회보, 회관 휴게실 (GUILD-PLAN.md / GUILD-HALL-PLAN.md).
    const result = GUILD_HALL_ACTIONS.includes(type) ? performGuildHallAction(s,{type,id,choice,form:form || {}})
      : GAZETTE_ACTIONS.includes(type) ? performGazetteAction(s,{type,id,choice,form:form || {}})
      : EXPEDITION_ACTIONS.includes(type) ? performExpeditionAction(s,{type,id,choice}) : performGuildAction(s,{type,id,choice});
    message=result.text;
    extra=result.extra;
    if (result.settled) questParticipants=[...travellingParty(s)];
  } else if (['accept','claim','job-step'].includes(type) && jobQuestById.has(id)) {
    const result=performJobQuestAction(s,{type,id,role});
    message=result.text;
    extra=result.extra;
    if (result.settled) {
      questParticipants=[...travellingParty(s)];
      const promo=promoteAfterJobQuest(s,jobQuestById.get(id));
      if (promo.text) message+=' '+promo.text;
      if (promo.promoted) extra={...extra, jobStage:promo.stage, ...(promo.kind==='base' && !promo.first ? {jobLearn:promo.jobId} : {})};
    }
  } else if (['accept','claim','cancel','bond-task','deliver-quest','work-quest'].includes(type)) {
    const quest=findQuestDefinition(s,id);
    if (type==='cancel') {
      if (!quest || s.field.quests[id]!=='active') throw Error('진행 중인 의뢰만 취소할 수 있어.');
      cancelActiveQuest(s,quest);
      message=quest.name+' 의뢰를 중단했다.';
    } else {
      const view=quest && questView(s,quest,cityRecords(s));
      if (!view || view.action!==type || view.blocked) throw Error(view?.blocked || '지금 진행할 수 없는 의뢰야.');
      if (type==='accept') {
        s.field.quests[id]='active';
        if (quest.board) ensureBoardQuestStored(s, id);
        message=quest.name+' 의뢰를 받았다.';
      } else {
        const settleQuest = ({participants, leadText = '', extraFields = {}} = {}) => {
          questParticipants = participants;
          if (quest.item) {const key=prefix+quest.item;s.items[key]=(s.items[key]||0)+1;}
          else if (quest.rewardItemSpec && !grantDynamicItem(s,quest.rewardItemSpec)) throw Error('의뢰 보상 물품을 가방에 넣을 수 없어.');
          const payoutCoins = view.rewardAmount ?? quest.coins;
          s.field.coins+=payoutCoins;
          if (id==='courier') {s.field.trips++;delete s.field.quests.courier;}
          else s.field.quests[id]='claimed';
          extra = {
            ...extraFields,
            questSettled: true,
            ...(quest.affinityTarget ? {questAffinity: {person: quest.affinityTarget, points: 2}} : {}),
          };
          const goods=[
            payoutCoins>0 && formatMoney(payoutCoins),
            view.rewardItem && view.rewardItem+' ×1',
            quest.affinityTarget && quest.affinityTarget+' 신뢰 +2',
          ].filter(Boolean);
          const payout=(goods.length ? goods.join(' · ')+' 획득 · ' : '')+'원정 +100 XP.';
          message=leadText ? `${leadText} ${payout}` : `${quest.name} 완료 · ${payout}`;
        };
        if (type==='bond-task') {
          settleQuest({participants:[...travellingParty(s)], leadText:quest.result});
        } else if (type==='deliver-quest') {
          const reqQty = quest.reqQty || 1;
          if ((s.items[quest.reqItemId] || 0) < reqQty) throw Error(`${quest.reqItemName} ×${reqQty}이(가) 부족해.`);
          if (quest.rewardItemSpec && itemGrantBlock(s, quest.rewardItemSpec)) throw Error('의뢰 보상 물품을 가방에 넣을 수 없어.');
          s.items[quest.reqItemId] -= reqQty;
          settleQuest({
            participants:[...travellingParty(s)],
            leadText:`${quest.name} · ${quest.reqItemName} ×${reqQty} 납품 완료 ·`,
            extraFields:{boardQuestDone: id},
          });
        } else if (type==='work-quest') {
          const workDay = adventureDay(s.clock);
          advanceWorldClock(s, BOARD_WORK_MINUTES);
          settleQuest({
            participants:[...travellingParty(s)],
            leadText:resolveBoardWork(s, quest),
            extraFields:{boardQuestDone: id, boardWorkDay: workDay, boardWorkMinutes: BOARD_WORK_MINUTES},
          });
        } else {
          settleQuest({participants:questNpcParticipants(s,quest)});
        }
      }
    }
  } else if (type==='buy' || type==='use') {
    if (type==='use' && typeof id==='string' && id.startsWith(DYNAMIC_ITEM_PREFIX)) {
      const savedItem = dynamicItemList(s).find(entry => entry.id === id);
      const dyn = savedItem && playableDynamicItem(savedItem);
      if (!dyn) throw Error('가방에 없는 물품이야.');
      if (dyn.usable === false) throw Error('지금 사용할 수 없는 물품이야.');
      const meta = itemCategoryMeta(dyn);
      const effect=itemRecovery(dyn,meta.consumable);
      if (meta.consumable) {
        if (effect) {
          const {gain,blocked,gainedLabel}=recoveryAction(s,effect);
          if (blocked) throw Error(blocked);
          changePlayResource(s,effect.resource,gain);
          message=dyn.name+' 1개 사용 · '+gainedLabel+' 회복.';
        }
        takeDynamicItem(s, dyn.id, 1);
        message ??= meta.categoryId === 'food'
          ? dyn.name + '을(를) 먹어 기운을 챙겼다.'
          : dyn.name + '을(를) 사용했다.';
      } else if (meta.categoryId === 'document') {
        message = dyn.name + '의 내용을 다시 펼쳐 확인했다.';
      } else if (meta.categoryId === 'equipment') {
        message = dyn.name + '의 상태를 점검했다.';
      } else {
        message = dyn.name + '을(를) 현장에서 꺼내 확인했다.';
      }
    } else {
      const item=byId.get(id);
      if (!item) throw Error('알 수 없는 물품이야.');
      const records=cityRecords(s);
      const pricing = type==='buy'
        ? applyAffiliationBuyPricing(s, applyShopBuyDiscount(item.price, homePerksForState(s, partyAffinityPerks(s))), {isSpecialty: isSpecialtyItem(item.id)})
        : null;
      const reason=type==='buy' ? buyBlock(s,item,records,pricing.price) : !quantity(s,item.key) ? '가방에 없는 물품이야.' : useBlock(s,item,records);
      if (reason) throw Error(reason);
      if (type==='buy') {
        s.field.coins-=pricing.price;
        s.items[id]=quantity(s,item.key)+1;
        const discNote = pricing.discount > 0 && pricing.by ? ` (${pricing.by.name} 흥정 -${Math.round(pricing.rate * 100)}%)` : '';
        message=item.name+' ×1 구매 · '+formatMoney(pricing.price)+' 사용'+discNote+'.';
      }
      else message=useItem(s,item);
    }
  } else throw Error('알 수 없는 현장 행동이야.');
  const newDiscoveries=s.field.discoveries.length-previousDiscoveries;
  if (newDiscoveries>0) message+=' · 원정 +'+(newDiscoveries*25)+' XP';
  s.field.revision=expectedRevision+1;
  const receipt={id:crypto.randomUUID(),role:'system',text:message,place:s.place,turn:s.turn,fieldAction:type,fieldId:id,...extra,
    ...(s.career?.npcGrowth ? {npcParticipants:questParticipants ?? [...travellingParty(s)]} : {}),
    ...(newDiscoveries ? {fieldDiscoveries:s.field.discoveries.slice(previousDiscoveries)} : {})};
  s.log.push(receipt);
  for (const flag of receipt.fieldDiscoveries || []) shareNpcExperience(s,{id:'field:'+flag,xp:25,reason:message,
    kind:['rivet','mended'].includes(flag) ? 'craft' : ['bedding','warmed','hatched'].includes(flag) ? 'research' : 'exploration'});
  if (questParticipants) shareNpcExperience(s,{id:'quest:'+id+(id==='courier' ? ':'+s.field.trips : ''),xp:100,
    names:questParticipants,reason:message,kind:'quest'});
  if (type==='craft' || type==='enhance') {
    const names=fieldSpecialists(s,'craft');
    const evidenceId=type==='craft' ? 'craft:'+id : 'enhance:'+id+':'+extra.enhancement.level;
    const evidence=shareNpcExperience(s,{id:evidenceId,xp:0,names,kind:'craft',reason:message});
    if (evidence?.applied) receipt.npcCraftParticipants=names;
  }
  if (type==='heal-companion' && healingAssistant && healingAssistant!==person) {
    const injury=s.log.findLast(line=>line.enemyStrike?.target?.kind==='companion' &&
      line.enemyStrike.target.name===person && line.enemyStrike.damage>0);
    if (injury) shareNpcExperience(s,{id:'healing:'+injury.id,xp:0,kind:'healing',reason:message,
      names:fieldSpecialists(s,'healing',[healingAssistant])});
  }
  syncCharacterLevel(s);
  if (worldScopeOf(s) || s.field?.worldFootprint !== undefined) {
    syncWorldFootprint(s);
  }
  if (beforeSupplyTurn && s.turn>previousTurn) {
    delete s.completedScene;
    recordTurnCheckpoint(s,beforeSupplyTurn);
  }
  return s.log.at(-1).text;
}
