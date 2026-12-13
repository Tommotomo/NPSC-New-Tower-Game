import {moneyParts} from './currency.js';
import {placeById} from './data.js';
import {bioTopicTerms,mentionedPeople,mentionsPerson} from './cast-library.js';

const ORDINARY_BAG_CAP = 60;
const PRIORITY_BAG_CATEGORIES = new Set(['의뢰품','문서·단서']);

// A shop and board can be present without the conversation being about them.
// Name matches also cover player-created goods and quests outside this vocabulary.
const shopping=/상점|잡화점|무기점|방어구점|장비점|무구점|특산품점|대장간|수리|상인|매대|좌판|상회|가격|얼마|가격표|값|흥정|장보기|장바구니|거래|물물교환|사고\s*싶|사고팔|살\s*(?:수|만한|것|물건)|구매|구입|판매|매입|되팔|팔[아고릴]|파는|진열|상품|재고|품목|시세|골라\s*(?:줘|볼)|가게/u;
const questBoard=/게시판|의뢰|퀘스트|일거리|일감|공고|접수|청부|수주|구인|보상금|부탁할\s*일/u;
const inventory=/가방|소지품|인벤토리|짐꾸러미|장비|무기|도구|회복|물약|약초|재료|아이템|꺼내|챙겨|착용|장착|입고\s*있|들고\s*있|가지고\s*있/u;
const followup=/그거|그것|그건|그걸|그게|요거|그럼|그러면|얼마|하나|한\s*개|몇\s*개|계속|더\s*(?:보|알|들|설명)|그\s*(?:물건|일|부탁)|^(?:그래|좋아|네|응|알겠|할게|하자|주세요|줘)/u;

function mentions(text,rows) {
  return rows.some(row=>row.name && text.includes(row.name));
}

export function fieldPrompt(field,current,previousTurn,privateLookup) {
  const {player}=current;
  const prior=previousTurn?.place===placeById[player.place]?.name && followup.test(player.text)
    ? previousTurn.entries.filter(entry=>entry.audience!=='player').map(entry=>entry.text).join(' ') : '';
  const words=player.text+' '+prior;
  const quests=field.quests.filter(q=>!q.job && (q.status==='active' || q.status==='ready'));
  const offered=field.quests.filter(q=>!q.job && q.status==='offered');
  const townShops=field.townShops || [];
  const repairServices=townShops.filter(shop=>shop.service==='repair');
  const shelf=field.dungeonShop;
  const compact=words.replace(/\s/gu,'');
  const namedSupply=shelf?.offers.some(item=>compact.includes(item.name.replace(/\s/gu,'')));
  const shelfInquiry=!privateLookup && shelf && (namedSupply || /상시\s*상점/u.test(words) ||
    shopping.test(words) && !/마고|짐수레|방랑\s*상인|물물교환/u.test(words));
  const shelfContext=shelfInquiry ? {name:shelf.name,items:shelf.offers.map(item=>({
    name:item.name,price:item.price,description:item.description,...(item.blocked ? {blocked:item.blocked} : {}),
  }))} : null;
  const localTrade=!privateLookup && field.atShop && (shopping.test(words) || words.includes(field.merchant) || mentions(words,field.shop)
    || townShops.some(shop=>words.includes(shop.name) || mentions(words,shop.offers)));
  const trade=localTrade || shelfInquiry;
  const sellPrices=trade ? new Map((field.sellOffers || []).map(item=>[item.id,item])) : new Map();
  const board=!privateLookup && (questBoard.test(words) || mentions(words,offered));
  const bag=!privateLookup && (inventory.test(words) || trade);
  const equippedIds=new Set(field.equipment.map(slot=>slot.item?.id).filter(Boolean));
  const equipped=field.equipment.filter(slot=>slot.item).map(slot=>({
    slot:slot.label,
    item:slot.item.name,
    ...(slot.item.enhancement ? {enhance:'+'+slot.item.enhancement.level,bonus:slot.item.enhancement.summary} : {}),
  }));
  const formatBagItem=item=>{
    const basic={name:item.name,quantity:item.quantity,...(item.enhancement ? {enhance:'+'+item.enhancement.level} : {})};
    if (!bag && !words.includes(item.name)) return basic;
    const sale=sellPrices.get(item.id);
    return {...basic,category:item.category,subcategory:item.subcategory,...(item.effect ? {effect:item.effect} : {}),
      ...(item.enhancement ? {enhancementBonus:item.enhancement.summary} : {}),
      ...(sale ? (sale.blocked ? {sellBlocked:sale.blocked} : {sellPrice:sale.price}) : {})};
  };
  let bagItems, omittedItemCount=0;
  if (bag || field.bag.length<=ORDINARY_BAG_CAP) {
    bagItems=field.bag.map(formatBagItem);
  } else {
    // Late-game ordinary RP turns don't need hundreds of unmentioned ingredients/drops.
    // Keep a cache-stable priority set (equipped, enhanced, quest/clue, dynamic RP items,
    // plus remaining items up to cap) and always append any item explicitly named this turn.
    const priority=[], rest=[];
    for (const item of field.bag) {
      if (equippedIds.has(item.id) || item.enhancement || item.dynamic || PRIORITY_BAG_CATEGORIES.has(item.category)) {
        priority.push(item);
      } else {
        rest.push(item);
      }
    }
    const base=[...priority,...rest].slice(0,ORDINARY_BAG_CAP);
    const chosen=new Set(base.map(item=>item.id));
    const extras=field.bag.filter(item=>!chosen.has(item.id) && words.includes(item.name));
    const selected=[...base,...extras];
    omittedItemCount=Math.max(0,field.bag.length-selected.length);
    bagItems=selected.map(formatBagItem);
  }
  const hereName=placeById[player.place]?.name;
  const compactOffsiteQuests=!board && quests.length>8;
  return {
    npcVisibility:'equipped만 겉으로 보임 · items(가방 속)·coins·wallet·quests는 PC/진행자 전용(NPC 비공개)',
    coins:field.coins,wallet:Object.fromEntries(moneyParts(field.coins,true).map(unit=>[unit.label,unit.amount])),
    ...(equipped.length ? {equipped} : {}),...(field.effects.length ? {effects:field.effects} : {}),
    items:bagItems,
    ...(omittedItemCount ? {omittedItemCount} : {}),
    quests:quests.map(q=>{
      const pending=q.steps.filter(step=>!step.done).map(step=>step.label);
      const localQuest=q.origin===player.place || (hereName && q.location===hereName) || words.includes(q.name);
      return {id:q.id,name:q.name,status:q.status,objective:q.objective,progress:q.completedSteps+'/'+q.totalSteps,
        ...((!compactOffsiteQuests || localQuest) && pending.some(label=>label!==q.objective) ? {remainingSteps:pending} : {}),
        issuedAt:placeById[q.origin]?.name,returnTo:q.location};
    }),
    offers:board ? offered.map(q=>({id:q.id,name:q.name,objective:q.objective,reward:q.rewardLabel})) : [],
    shop:!privateLookup && field.atShop ? {merchant:field.merchant,...(localTrade ? {
      items:field.shop.map(item=>({name:item.name,price:item.price,category:item.category,subcategory:item.subcategory,
        ...(item.blocked ? {blocked:item.blocked} : {}),
        ...(field.dotom ? {stock:item.stock,source:item.sourcePlaceName,recipes:item.recipeNames} : {}),
        ...(field.mago ? {stock:item.stock,
          ...(field.mago.requested ? {barterCost:item.id===field.mago.requested.id ? null : item.barterCost} : {}),
          ...(item.gearTier ? {gearTier:item.gearTier,baseStats:item.baseStats} : {})} : {})})),
      ...(field.dotom ? {visitLimited:true,day:field.dotom.day,
        instruction:'도톰이 평상에 머무는 현재 시간대에만 상점의 도톰의 식재료 좌판에서 구매한다. 다른 마을의 실제 요리 재료 12종이며 다음 방문에 목록이 바뀐다. 구매 완료는 구매 버튼의 영수증으로만 확정한다.'} : {}),
      ...(field.mago ? {day:field.mago.dayLabel || field.mago.day,
        ...(field.mago.requested ? {requestedMaterial:field.mago.requested.name} : {visitLimited:true,
          instruction:'평상에 마고가 머무는 현재 시간대에만 살 수 있다. 각 물품 1개 한정이며 상점의 마고의 짐수레 탭에서 구매한다.'})} : {}),
      ...(townShops.length ? {gameDay:field.tradeDay,stores:townShops.filter(shop=>!shop.service && shop.name!==field.merchant).map(shop=>({
        name:shop.name,items:shop.offers.map(item=>({name:item.name,price:item.price,subcategory:item.subcategory,
          ...(item.daily ? {daily:true} : {})})),
      }))} : {}),
      ...(repairServices.length ? {services:repairServices.map(shop=>({
        name:shop.name,service:'repair',pricePerWear:shop.pricePerWear,
        instruction:'아래는 이미 보유한 장비의 수리 견적이며 판매 재고가 아니다. 실제 수리와 지불은 상점의 대장간에서 수리하기 버튼으로 처리한다. 안내만으로 수리 완료나 새 장비 획득을 확정하지 않는다.',
        repairs:shop.offers.filter(item=>item.wear>0 || words.includes(item.name)).map(item=>({name:item.name,wear:item.wear,condition:item.condition,repairCost:item.repairCost,
          ...(item.blocked ? {blocked:item.blocked} : {})})),
      }))} : {}),
    } : {}),...(shelfContext ? {stores:[shelfContext]} : {})}
      : shelfContext ? {merchant:shelfContext.name,items:shelfContext.items} : null,
  };
}

// In free roleplay the first canonical background paragraph, appearance, manner
// and progression stay available without assuming the player's intent. Restore
// the rest for addressed questions and explicit record lookups. The shared
// voice guide owns all speech samples and register directions on this wire.
export function dossierSubjects(state,current,addressed) {
  const words=current.player.text;
  const personal=current.aftermath.some(line=>line.topic==='cast.record') ||
    /어떤\s*사람|예전\s*(?:일|삶)|과거|자라온|살아온|배경|내력|말투|어투|옛날|어릴\s*때|고향|출신|태어난|태어났|자란\s*곳|어디\s*사람/u.test(words);
  if (!personal && !/인물|관해|대해/u.test(words)) return new Set();
  const subjectWords=words.replace(/[가-힣·]+(?:에게|한테|더러)\s*|[가-힣·]+(?:아|야)[,，]\s*/gu,' ');
  const stated=subjectWords.match(/([가-힣·]+)(?:에\s*(?:관해|대해)|의\s*(?:말투|어투|과거|배경|사연|기록|내력))/gu) || [];
  const names=text=>mentionedPeople(text,state.player.name,{includeCompanion:true}).map(person=>person.name);
  const explicit=names(stated.join(' ')), discussed=explicit.length ? explicit : names(subjectWords);
  if (!personal && !discussed.length) return new Set();
  return new Set(discussed.length ? discussed : [addressed || state.encounter || state.companion].filter(Boolean));
}

export function speakerDossier(person,{fullNames,subjects,words}) {
  if (!person) return null;
  const {speech,voice,...profile}=person;
  if (fullNames.has(person.name) || !person.canon) return profile;
  const {name,gender,age,role,canon,progression,craft,appearance,manner,relationships,hometown}=profile;
  // Literal topic terms can be any prop, field of work or story detail in
  // the canon (e.g. 수정 → 수정판). Always retain the introductory paragraph.
  const terms=bioTopicTerms(words,person.name);
  const background=craft.split('\n\n').filter((paragraph,i)=>!i || terms.some(term=>paragraph.includes(term))).join('\n\n');
  const ties=relationships.filter(tie=>subjects.has(tie.name) || mentionsPerson(words,tie.name));
  return {name,gender,...(age ? {age} : {}),role,canon,progression,craft:background,appearance,manner,...(hometown ? {hometown} : {}),...(ties.length ? {relationships:ties} : {})};
}
