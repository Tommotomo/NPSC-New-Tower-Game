// 안채 「의상실」 3단계: 재봉 작업대와 의상 도감.
// 재봉은 한 번에 한 벌. 재료와 동화를 내고 뒤뜰 시계로 시간이 지나면 「받기」로 옷장에 넣는다(한 번 지으면 영구 보유).
// 15층(목장)이 열려야 작업대를 쓸 수 있다. 창 행동은 턴 · 모델 호출 0이고, 탑 안 · 장면 진행 중 · 교전 중엔 막힌다.
import {
  WARDROBE_LAB_OUTFIT_DONE,WARDROBE_MILESTONES,WARDROBE_OUTFITS,WARDROBE_PATTERN_STANDING,WARDROBE_SEW_RECIPES,WARDROBE_STEAM_PRESS,
  WARDROBE_TITLE_AT,wardrobeHasArt,wardrobeOutfitById,
} from './wardrobe-data.js';
import {wardrobeCollectedCount,wardrobeHasOutfit,wardrobeHasPattern} from './wardrobe-state.js';
import {townStanding} from './town-standing.js';
import {placeById} from './data.js';
import {wardrobeState} from './wardrobe.js';
import {yardBlock} from './yard.js';
import {hasYardUpgrade} from './yard-upgrades-data.js';
import {RANCH_OPEN_FLOOR} from './ranch-data.js';
import {backyardMinutes} from './world-clock.js';
import {formatMoney} from './currency.js';

const LOG_LIMIT = 20;
const nowMinutes = state=>backyardMinutes(state?.clock);
export const sewingOpen = state=>Boolean(state?.tower?.clearedFloors?.includes(RANCH_OPEN_FLOOR));

function note(state,text) {
  const y=state?.tower?.yard;
  if (y && Array.isArray(y.log)) {
    y.log.unshift(String(text).slice(0,240));
    y.log.length=Math.min(y.log.length,LOG_LIMIT);
  }
  return text;
}

function writeWardrobe(state,patch) {
  const next={...wardrobeState(state),...patch};
  for (const [key,value] of Object.entries(patch)) if (value===undefined || value===null && key==='sewing') delete next[key];
  state.tower.yard.wardrobe=next;
}

const ownedCount = (state,spec)=>spec.ids.reduce((sum,id)=>sum+(state.items?.[id] || 0),0);
function takeMaterial(state,spec) {
  let need=spec.qty;
  for (const id of spec.ids) {
    const have=state.items?.[id] || 0;
    if (!have) continue;
    const take=Math.min(have,need);
    state.items[id]=have-take;
    need-=take;
    if (!need) return;
  }
  throw new Error(`${spec.label}이(가) 모자라.`);
}
function giveBack(state,spec) {
  const id=spec.ids[0];
  const next=(state.items?.[id] || 0)+spec.qty;
  if (!Number.isSafeInteger(next)) throw new Error('가방이 가득 찼어.');
  state.items[id]=next;
}

export function sewMinutes(state,id) {
  const base=WARDROBE_SEW_RECIPES[id]?.minutes || 0;
  return hasYardUpgrade(state,WARDROBE_STEAM_PRESS) ? Math.round(base*0.75) : base;
}

export function sewingJob(state) {
  const job=wardrobeState(state).sewing;
  if (!job) return null;
  const now=nowMinutes(state);
  const total=Math.max(1,job.ready-job.at);
  return {...job,outfit:wardrobeOutfitById.get(job.id),done:now>=job.ready,left:Math.max(0,job.ready-now),progress:Math.min(1,Math.max(0,(now-job.at)/total))};
}

export const wardrobeReadyCount = state=>sewingJob(state)?.done ? 1 : 0;

function sewBlock(state) {
  if (!sewingOpen(state)) return `${RANCH_OPEN_FLOOR}층을 공략해 목장이 열리면 재봉 작업대를 쓸 수 있어.`;
  return yardBlock(state);
}

// 도감 13칸: 옷마다 보유 여부, 얻는 길, 재봉 도안(재료 · 시간 · 값)과 지금 지을 수 있는지.
export function wardrobeCodex(state) {
  const block=sewBlock(state);
  const job=sewingJob(state);
  const coins=state?.field?.coins ?? 0;
  const labDone=state?.tower?.yard?.lab?.done?.length || 0;
  const rows=WARDROBE_OUTFITS.map(item=>{
    const owned=wardrobeHasOutfit(state,item.id);
    const recipe=WARDROBE_SEW_RECIPES[item.id] || null;
    const row={item,owned,recipe:null,how:'',canSew:false,reason:''};
    if (item.unlock==='basic') row.how='처음부터 옷장에 있다';
    else if (item.unlock==='lab') row.how=`연구실 과제 ${WARDROBE_LAB_OUTFIT_DONE}건 완료 (지금 ${Math.min(labDone,WARDROBE_LAB_OUTFIT_DONE)}건)`;
    if (recipe) {
      const mats=recipe.mats.map(spec=>({...spec,owned:ownedCount(state,spec),ok:ownedCount(state,spec)>=spec.qty}));
      const missing=mats.find(spec=>!spec.ok);
      row.recipe={...recipe,mats,minutes:sewMinutes(state,item.id)};
      row.how=item.unlock==='town' ? `${placeById[item.town]?.name || recipe.source} 도안 · 단골 표식 「얼굴을 앎」부터` : `재봉 · 재료는 ${recipe.source}`;
      row.sewing=job?.id===item.id;
      row.art=wardrobeHasArt(item);
      row.pattern=wardrobeHasPattern(state,item.id);
      if (item.unlock==='town' && !row.pattern && !owned) row.buy=patternOffer(state,item);
      row.reason=owned ? '이미 지었다' : !row.art ? '옷 그림 준비 중' : !row.pattern ? '도안이 없어' : row.sewing ? (job.done ? '다 지었다 · 받기를 눌러 옷장에 건다' : '재봉틀에서 짓는 중') : block || (job ? '재봉틀에 다른 옷이 올라가 있어.' : missing ? `${missing.label} ${missing.qty}개 필요 (가진 것 ${missing.owned})` : coins<recipe.coins ? `${formatMoney(recipe.coins)}이 필요해.` : '');
      row.canSew=!row.reason;
    }
    return row;
  });
  const count=wardrobeCollectedCount(state);
  return {
    rows,count,total:WARDROBE_OUTFITS.length,block,job,open:sewingOpen(state),
    milestones:WARDROBE_MILESTONES.map(m=>({...m,reached:count>=m.at})),
    steam:hasYardUpgrade(state,WARDROBE_STEAM_PRESS),
  };
}

// 마을 도안: 그 마을에 있고 단골 표식이 「얼굴을 앎」 이상이면 산다.
function patternOffer(state,item) {
  const recipe=WARDROBE_SEW_RECIPES[item.id];
  const town=placeById[item.town];
  const level=townStanding(state,item.town).level;
  const here=state?.place===item.town;
  const reason=!wardrobeHasArt(item) ? '옷 그림 준비 중'
    : !here ? `${town?.name || item.town}에 가야 도안을 살 수 있어.`
    : level<WARDROBE_PATTERN_STANDING ? `${town?.name || item.town}의 단골 표식이 「얼굴을 앎」이 되어야 해.`
    : (state.field?.coins ?? 0)<recipe.pattern ? `${formatMoney(recipe.pattern)}이 필요해.` : '';
  return {price:recipe.pattern,town:town?.name || item.town,here,reason,can:!reason};
}

export function buyPattern(state,id) {
  const block=yardBlock(state);
  if (block) throw new Error(block);
  const item=wardrobeOutfitById.get(id);
  if (!item || item.unlock!=='town') throw new Error('마을에서 파는 도안이 아니야.');
  if (wardrobeHasPattern(state,id) || wardrobeHasOutfit(state,id)) throw new Error('이미 가진 도안이야.');
  const offer=patternOffer(state,item);
  if (offer.reason) throw new Error(offer.reason);
  state.field.coins-=offer.price;
  writeWardrobe(state,{patterns:[...(wardrobeState(state).patterns || []),id]});
  return note(state,`${offer.town}에서 「${item.name}」 도안을 샀다 (${formatMoney(offer.price)}). 의상실 재봉 작업대에서 지을 수 있다.`);
}

export function startSewing(state,id) {
  const block=sewBlock(state);
  if (block) throw new Error(block);
  const item=wardrobeOutfitById.get(id);
  const recipe=WARDROBE_SEW_RECIPES[id];
  if (!item || !recipe) throw new Error('재봉으로 짓는 옷이 아니야.');
  if (wardrobeHasOutfit(state,id)) throw new Error(`「${item.name}」은(는) 이미 옷장에 있어.`);
  if (!wardrobeHasArt(item)) throw new Error(`「${item.name}」은(는) 아직 옷 그림이 준비 중이야.`);
  if (!wardrobeHasPattern(state,id)) throw new Error(`「${item.name}」 도안이 없어. 그 마을에서 먼저 사 와.`);
  if (wardrobeState(state).sewing) throw new Error('재봉틀에 다른 옷이 올라가 있어. 먼저 받거나 내려 줘.');
  for (const spec of recipe.mats) if (ownedCount(state,spec)<spec.qty) throw new Error(`${spec.label}이(가) ${spec.qty}개 필요해.`);
  if ((state.field?.coins ?? 0)<recipe.coins) throw new Error(`${formatMoney(recipe.coins)}이 필요해.`);
  for (const spec of recipe.mats) takeMaterial(state,spec);
  state.field.coins-=recipe.coins;
  const at=nowMinutes(state);
  writeWardrobe(state,{sewing:{id,at,ready:at+sewMinutes(state,id)}});
  return note(state,`재봉 시작 · 「${item.name}」 (${formatMoney(recipe.coins)})`);
}

// 재봉틀에서 내린다. 재료와 동화를 그대로 돌려받는다(같은 갈래의 첫 재료로 돌아온다).
export function cancelSewing(state) {
  const block=yardBlock(state);
  if (block) throw new Error(block);
  const job=wardrobeState(state).sewing;
  if (!job) throw new Error('재봉틀이 비어 있어.');
  const recipe=WARDROBE_SEW_RECIPES[job.id];
  for (const spec of recipe.mats) giveBack(state,spec);
  state.field.coins+=recipe.coins;
  writeWardrobe(state,{sewing:null});
  return note(state,`재봉 내림 · 「${wardrobeOutfitById.get(job.id).name}」 재료와 동화를 돌려받았다`);
}

export function claimSewing(state) {
  const block=yardBlock(state);
  if (block) throw new Error(block);
  const job=sewingJob(state);
  if (!job) throw new Error('재봉틀이 비어 있어.');
  if (!job.done) throw new Error('아직 다 짓지 못했어.');
  const before=wardrobeCollectedCount(state);
  const sewn=[...(wardrobeState(state).sewn || []),job.id];
  writeWardrobe(state,{sewn,sewing:null});
  const after=wardrobeCollectedCount(state);
  const reached=WARDROBE_MILESTONES.filter(m=>before<m.at && after>=m.at).map(m=>`도감 ${m.at}벌 · ${m.label}`);
  return note(state,`재봉 완성 · 「${job.outfit.name}」을(를) 옷장에 걸었다 · 도감 ${after}/${WARDROBE_OUTFITS.length}${reached.length ? ' · '+reached.join(' · ') : ''}`);
}

export const WARDROBE_TITLE = '만 갈래 옷자락';

// 도감 13벌을 모으면 프로필 칭호로 「만 갈래 옷자락」을 달 수 있다(달지 않아도 된다).
export function wearWardrobeTitle(state) {
  if (wardrobeCollectedCount(state)<WARDROBE_TITLE_AT) throw new Error(`도감 ${WARDROBE_TITLE_AT}벌을 모아야 달 수 있는 칭호야.`);
  const sheet=state?.player?.sheet;
  if (!sheet || typeof sheet!=='object') throw new Error('캐릭터 시트가 없어.');
  if (sheet.title===WARDROBE_TITLE) throw new Error('이미 달고 있는 칭호야.');
  const before=sheet.title;
  sheet.title=WARDROBE_TITLE;
  return note(state,`칭호를 「${WARDROBE_TITLE}」(으)로 바꿨다${before ? ` (이전: ${before})` : ''}.`);
}

export {wardrobePassageRelief} from './wardrobe-relief.js';
