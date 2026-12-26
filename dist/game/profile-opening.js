import {memoriesFor,MEMORY_RULE} from './prior-bonds.js';
import {cityLoreForScene} from './city-lore.js';
import {CAMPAIGN_OPENING,openingPartner,showOpeningPartner} from './campaign-opening.js';
import {characterSpeechSamples} from './cast-library.js';
import {placeById} from './data.js';
import {homePromptContext} from './home-city.js';
import {getJobView} from './job-system.js';
import {characterCount,SCENE_LIMIT} from './model-limits.js';
import {parseReply,playerContext} from './narration.js';
import {readSceneObject} from './scene-response.js';
import {listPartyNames,scenePerson} from './party.js';
import {narratedArrival} from './scene-travel.js';
import {formatWorldClock} from './world-clock.js';

const openingRules = `NPSC 정통 판타지 탑 AU, 한국어 1인 TRPG의 0턴이다. 탑문 바깥 종문성에서 시작해 입탑 전에 장면을 끝낸다. player의 등반 동기·생업·기술·한계 중 실제 적힌 한두 가지를 지금 선택할 수 있는 구체적 사건으로 보여 준다. 공란은 미정이다. PC의 감정·대사·결정을 대신 쓰거나 친분·보상·장비·능력을 새로 확정하지 않는다. NPC는 사적인 시트 내용을 모른다.
아래 형식의 JSON 객체 하나를 출력한다. 설명·코드 블록을 붙이지 않는다.
{"title":"사건을 짚는 제목","scene":[{"gm":"첫 지문"},{"speaker":"첫 상대 이름","text":"이 순간에 하는 말"},{"gm":"그 말에 뒤따른 움직임"}],"choices":["말을 건다.","주변을 살핀다."]}
제목은 2~40자다. 종문성과 PC 이름을 넣은 3인칭 gm 지문으로 시작하고 지문과 직접 대사를 장면에서 일어나는 순서대로 쓴다. choices는 방금 벌어진 일에 대응하는 서로 다른 행동 두 개다. 지문과 대사를 합쳐 한국어 800~1,500자, 6~10문단으로 쓴다.`;

const OPENING_PLACE_LANDMARKS = Object.freeze({
  bellgate: /종문성|맷돌골|밀\s*다리/u,
  snowcrest: /눈마루|백종\s*수도회|순례자\s*회랑|백종\s*대성당/u,
  sailport: /돛나루|승강항|푸른\s*돛/u,
  redforge: /노을쇠|대장간|철종/u,
  fourways: /네갈래|느릅나무|역참/u,
  promisehold: /약속의\s*땅|지하\s*성소|폐구역/u,
});

function openingRulesFor(placeId, here) {
  if (placeId === 'bellgate') return openingRules;
  const startName = here.name;
  return `NPSC 정통 판타지 탑 AU, 한국어 1인 TRPG의 0턴이다. 시작 거점 ${startName}(${here.region})에서 출발하며 다른 도시로 이동하기 전에 장면을 끝낸다. player의 소속·등반 동기·생업·기술·한계 중 실제 적힌 한두 가지를 지금 선택할 수 있는 구체적 사건으로 보여 준다. 공란은 미정이다. PC의 감정·대사·결정을 대신 쓰거나 친분·보상·장비·능력을 새로 확정하지 않는다. NPC는 사적인 시트 내용을 모른다.
아래 형식의 JSON 객체 하나를 출력한다. 설명·코드 블록을 붙이지 않는다.
{"title":"사건을 짚는 제목","scene":[{"gm":"첫 지문"},{"speaker":"첫 상대 이름","text":"이 순간에 하는 말"},{"gm":"그 말에 뒤따른 움직임"}],"choices":["말을 건다.","주변을 살핀다."]}
제목은 2~40자다. ${startName}와(과) PC 이름을 넣은 3인칭 gm 지문으로 시작하고 지문과 직접 대사를 장면에서 일어나는 순서대로 쓴다. choices는 방금 벌어진 일에 대응하는 서로 다른 행동 두 개다. 지문과 대사를 합쳐 한국어 800~1,500자, 6~10문단으로 쓴다.`;
}

function matchesOpeningPlace(placeId, here, gm) {
  const landmark = OPENING_PLACE_LANDMARKS[placeId];
  return (landmark && landmark.test(gm)) || (Boolean(here?.name) && gm.includes(here.name));
}

function requestFor(state) {
  const placeId = state?.place && placeById[state.place] ? state.place : 'bellgate';
  const here = placeById[placeId];
  const person = scenePerson(state);
  const speech = person?.canon ? characterSpeechSamples(person) : [];
  const companion = person?.canon ? {name:person.name,gender:person.gender,...(person.age ? {age:person.age} : {}),role:person.role,progression:person.progression,appearance:person.appearance.slice(0,500),
    manner:person.manner.slice(0,500),speech,direction:person.voice} : null;
  const player = Object.fromEntries(Object.entries(playerContext(state.player,getJobView(state).level))
    .filter(([,value])=>value !== ''));
  const partner = openingPartner(state.encounter,state.player.name,state);
  const homeContext = homePromptContext(state);
  const context = {responseKind:'opening',worldTime:formatWorldClock(state),location:{name:here.name,region:here.region,description:here.description},
    party:{meeting:state.encounter,travellingWith:state.companion,...(partner ? {accompaniedBy:partner,travellers:state.partyMembers} : {})},
    ...(companion ? {companion} : {}),...(homeContext ? {homeCity:homeContext} : {}),player};
  const bonds=memoriesFor(state.player,[state.encounter,partner]);
  if (bonds.length) context.priorBonds=bonds;
  const lore = cityLoreForScene([player.origin,player.profile,player.sheet?.background].filter(Boolean).join(' '))
    .filter(section=>section.cityId==='inhabited-tower');
  if (lore.length) context.towerLore=lore.map(section=>section.text);
  // Control characters in imported profile text have no narrative meaning and
  // can take six characters apiece in JSON. Preserve all ordinary prose.
  const prompt = JSON.stringify(context,(_key,value)=>typeof value==='string' ? value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/gu,'') : value);
  const rules = [openingRulesFor(placeId, here)];
  if (context.priorBonds) rules.push(MEMORY_RULE);
  if (state.encounter) {
    if (bonds.some(row=>row.person===state.encounter)) rules.push('party.meeting은 이미 아는 상대다. 첫 장면은 재회로 시작하고 두 사람이 서로를 알아보는 모습을 자연스럽게 보여 준다. 자기소개를 되풀이하지 않는다.');
    else rules.push('party.meeting의 이름으로 첫 만남을 그린다. travellingWith가 있을 때만 동행한다. 선택한 일행 외에 이름 있는 인물이나 기록에 없는 친분·이력을 더하지 않는다.');
    rules.push('party.meeting'+(partner ? '·party.accompaniedBy' : '')+' 외의 기등록 인물(player.sheet에 적힌 인물 포함)은 첫 장면 본문과 선택지에 이름을 언급하거나 등장시키지 않는다.');
    if (speech.length) rules.push('companion.speech의 종결어미·호흡·호칭을 살리되 예문을 복창하지 않는다.');
    if (companion?.direction) rules.push('companion.direction의 상대·상황별 말투를 첫 대사부터 적용한다.');
    if (partner) rules.push('party.accompaniedBy도 첫 만남에 함께 있는 모습을 보인다. 이후 등반자와 이동하기로 한 인물은 party.travellers에 적힌 사람뿐이다. 대사는 meeting의 것으로 쓴다.');
  } else {
    rules.push('혼자 시작한다. 거리의 이름 없는 주민은 묘사할 수 있다. player.sheet에 다른 인물 이름이 적혀 있더라도 첫 장면 본문과 선택지에는 그 이름을 절대 언급하거나 등장시키지 말고, scene에는 gm 지문만 쓴다.');
  }
  if (homeContext) rules.push('homeCity는 등반자의 주거 도시와 거처 정보다. 거처를 언급할 때는 적힌 이름·형태·설정을 그대로 따르며 임의로 바꾸지 않는다.');
  const system = rules.join('\n');
  if (system.length + prompt.length > SCENE_LIMIT) throw Error('등반자 설정이 첫 장면 요청 길이를 넘었어. 시트에서 긴 항목을 줄여 줘.');
  return {system,prompt};
}

function readOpening(result,state) {
  const invalid = () => Error('모델이 첫 장면의 제목·본문·선택지를 완성하지 못했어. 등반자 설정은 남아 있어.');
  let doc;
  try { doc=readSceneObject(result?.text); } catch { throw invalid(); }
  if (typeof doc.title!=='string' ||
      Object.keys(doc).some(key=>!['title','scene','gm','companion','choices'].includes(key))) throw invalid();
  const title=doc.title.trim();
  if (title.length<2 || title.length>40 || /[<>\u0000-\u001f\u007f]/u.test(title)) throw invalid();
  delete doc.title;
  const {lines,choices}=parseReply(JSON.stringify(doc));
  if (lines[0]?.role!=='gm' || !choices) throw invalid();
  const narration=lines.filter(line=>line.role==='gm');
  const spoken=lines.filter(line=>line.role==='companion');
  const gm=narration.map(line=>line.text).join('\n\n');
  const dialogue=spoken.map(line=>line.text).join('\n');
  const length=characterCount(gm)+characterCount(dialogue || '');
  // 800–1,500 is a writing target; a near miss is still a usable scene.
  if (length<250 || length>3200) throw Error('첫 장면 본문이 너무 짧거나 응답 한도를 넘었어. 설정은 남아 있어.');
  const placeId = state?.place && placeById[state.place] ? state.place : 'bellgate';
  const here = placeById[placeId];
  if (!matchesOpeningPlace(placeId, here, gm) || (narratedArrival(state,gm) || placeId)!==placeId) {
    throw Error('첫 장면의 등반자나 장소가 선택한 설정과 달라. 같은 설정으로 다시 받을 수 있어.');
  }
  if (spoken.some(line=>line.speaker && line.speaker!==state.encounter) ||
      (state.encounter ? !(gm+' '+dialogue).includes(state.encounter) : Boolean(dialogue))) {
    throw Error('첫 만남이 선택한 설정과 달라. 같은 설정으로 다시 받을 수 있어.');
  }
  const partner=openingPartner(state.encounter,state.player.name,state);
  const namedRoles=[state.player.name,state.encounter,partner].filter(Boolean).sort((a,b)=>b.length-a.length);
  // A custom PC or companion can have a name containing a cast member's
  // full name. Remove their complete name before looking for outside actors.
  const prose=namedRoles.reduce((text,name)=>text.replaceAll(name,' '),[gm,dialogue,...choices].join(' '));
  for (const name of listPartyNames(state.player.name)) {
    if (name===state.encounter) continue;
    // Some canonical names are everyday nouns (하늘). Test those as people.
    const outside=name.length<3 ? new RegExp(name+'(?:\\s*(?:씨|님)|(?:은|는|이|가)\\s*(?:다가|말을|인사|손을|고개를|누구)|(?:아|야)[,，])','u').test(prose) : prose.includes(name);
    if (outside) {
      const error = Error('첫 만남에 선택하지 않은 인물이 등장했어. 같은 설정으로 다시 받을 수 있어.');
      error.retryHint = `직전 응답에 선택하지 않은 고정 인물 이름(${name})이 포함되어 반려되었다. ${name}을(를) 비롯한 선택되지 않은 인물의 이름을 본문·선택지 어디에도 절대 쓰지 말고, 주변 인물은 이름 없는 주민·수사·행인으로만 표현해 다시 작성하라.`;
      throw error;
    }
  }
  if (partner && !gm.includes(partner)) {
    const last=narration.at(-1);
    last.text=showOpeningPartner(last.text,state.encounter,state.player.name,state);
  }
  return {title,lines,choices};
}

function openingStory(line, place = null) {
  return line.turn===0 && (place ? line.place===place : Boolean(line.place)) && line.topic===CAMPAIGN_OPENING.topic &&
    (line.role==='gm' || line.role==='companion');
}

function currentOpening(state) {
  if (!state || state.turn!==0 || !state.place || state.pendingReply) return null;
  return state.log.find(line=>line.role==='gm' && openingStory(line, state.place)) || null;
}

export function openingRegenerationToken(state) {
  const opening=currentOpening(state);
  return opening?.generationId ?? opening?.id ?? null;
}

export function canRegenerateOpening(state) {
  return currentOpening(state)!==null;
}

function openingCast(state,opening) {
  // Meeting someone using the party menu on turn zero does not rewrite who
  // was at the bridge when this slot began.
  const place = opening.place || state.place || 'bellgate';
  const speaker=state.log.find(line=>line.role==='companion' && openingStory(line, place));
  const encounter=opening.person || speaker?.speaker || (!opening.openingChoice && speaker ? '남라온' : null);
  const entries=state.log.filter(line=>line.turn===0 && line.place===place);
  const lastJoin=entries.findLastIndex(line=>line.openingChoice && line.partyAction==='join');
  const initialTravellers=lastJoin>=0 ? entries.slice(0,lastJoin+1).filter(line=>line.partyAction==='join').map(line=>line.person)
    : encounter && !opening.openingChoice && state.companion===encounter ? [encounter] : [];
  const partyMembers=initialTravellers.filter(name=>state.partyMembers.includes(name));
  const scenePeople=entries.filter(line=>line.openingChoice && line.partyAction==='meet' && state.scenePeople.includes(line.person)).map(line=>line.person);
  return {...state,encounter,companion:partyMembers[0] ?? null,partyMembers,scenePeople};
}

export function buildRegenerateOpeningRequest(state) {
  const opening=currentOpening(state);
  if (!opening) throw Error('0턴 프롤로그에서 첫 장면을 다시 받을 수 있어.');
  return {...requestFor(openingCast(state,opening)),openingTarget:{slot:state.id,token:opening.generationId ?? opening.id}};
}

function replaceOpening(state,opening,result,cast) {
  const {title,lines,choices}=readOpening(result,cast);
  const metadata={source:'ai',provider:result.provider,model:result.model};
  const place = opening.place || state.place || 'bellgate';
  const existing=state.log.find(line=>line.role==='companion' && openingStory(line, place));
  const firstSpeaker=lines.find(line=>line.role==='companion');
  const generated=lines.map((line,index)=>{
    if (!index) return {...opening,...metadata,text:line.text,choices,openingTitle:title,profileOpening:'model',
      generationId:crypto.randomUUID(),...(!opening.person && cast.encounter ? {person:cast.encounter} : {})};
    const prior=line===firstSpeaker ? existing : null;
    return {...(prior || {id:crypto.randomUUID(),turn:0,place:opening.place,topic:opening.topic}),...line,...metadata,
      ...(line.role==='companion' ? {speaker:cast.encounter} : {})};
  });
  state.log=state.log.flatMap(line=>line===opening ? generated : openingStory(line, place) ? [] : [line]);
  return state;
}

export function applyRegeneratedOpening(state,result,request) {
  const opening=currentOpening(state);
  if (!opening || request?.openingTarget?.slot!==state.id || request.openingTarget.token!==(opening.generationId ?? opening.id)) {
    throw Error('현재 프롤로그가 바뀌었어. 지금 장면에서 다시 받아 줘.');
  }
  const cast=openingCast(state,opening), current=requestFor(cast);
  if (request.system!==current.system || request.prompt!==current.prompt) {
    throw Error('등반자 설정이 바뀌었어. 바뀐 설정으로 첫 장면을 다시 받아 줘.');
  }
  return replaceOpening(state,opening,result,cast);
}

// Registration is idempotent even if the new save is opened again later.
export async function generateProfileOpening(state,modelClient) {
  const opening=state.log.find(line=>line.topic===CAMPAIGN_OPENING.topic && line.role==='gm');
  if (opening?.profileOpening==='model') return state;
  if (currentOpening(state)!==opening || state.revision!==0 || !opening?.openingChoice) {
    throw Error('새 등반 기록을 만들 때 첫 장면을 받을 수 있어.');
  }
  const request=requestFor(state);
  const sceneEffort = state?.ui?.sceneEffort;
  const payload = sceneEffort && sceneEffort !== 'model' ? {...request, effort: sceneEffort} : request;
  let result=await modelClient.generate(payload,{context:{kind:'opening',turn:state.turn,playerName:state.player.name}});
  if (currentOpening(state)!==opening || state.revision!==0 || requestFor(state).prompt!==request.prompt) {
    throw Error('등반자 설정이 바뀌었어. 바뀐 설정으로 첫 장면을 다시 받아 줘.');
  }
  try {
    return replaceOpening(state,opening,result,state);
  } catch (error) {
    if (!error?.retryHint) throw error;
    const retryPayload = {...payload, system: payload.system + '\n' + error.retryHint};
    result = await modelClient.generate(retryPayload,{context:{kind:'opening',turn:state.turn,playerName:state.player.name}});
    if (currentOpening(state)!==opening || state.revision!==0 || requestFor(state).prompt!==request.prompt) {
      throw Error('등반자 설정이 바뀌었어. 바뀐 설정으로 첫 장면을 다시 받아 줘.');
    }
    return replaceOpening(state,opening,result,state);
  }
}
