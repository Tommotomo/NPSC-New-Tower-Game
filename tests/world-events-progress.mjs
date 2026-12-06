import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {applyQuestProgress} from '../dist/game/quest-progress.js';
import {buildSceneInstructions} from '../dist/game/scene-instructions.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {stageCityEncounter,strollSources} from '../dist/game/city-exploration.js';
import {currentSweep,eventEncounterCues,strollPool} from '../dist/game/stroll.js';
import {
  EVIDENCE_KINDS,WORLD_EVENT_EVIDENCE_XP,WORLD_EVENT_LATE_XP,WORLD_EVENT_RESOLVE_XP,WORLD_EVENT_STAGE_XP,
  temperOf,worldEventDepth,worldEventsPrompt,worldEventsView,worldEventXp,worldRumorCuesHere,
} from '../dist/game/world-events.js';
import {WORLD_EVENT_ARCHETYPES,WORLD_EVENT_RULES,WORLD_EVENT_SEASONALS} from '../dist/game/world-event-data.js';
import {WORLD_EVENT_DEPTH} from '../dist/game/world-event-depth.js';
import {placeById} from '../dist/game/data.js';
import {newsPopupContents} from '../dist/ui/world-events.js';
import {strollPopupContents} from '../dist/ui/stroll.js';

const ALL=[...WORLD_EVENT_ARCHETYPES,...WORLD_EVENT_SEASONALS];
const start=(stats={},extra)=>createGame({name:'여울',sheet:{stats}},extra);
const days=(state,count)=>{for(let i=0;i<count;i++) advanceWorldClock(state,1440);return state;};
const act=(state,type,id,role)=>performFieldAction(state,{type,id,role,expectedRevision:state.field.revision});
const reload=state=>{validateRecord(state);return restoreRecord(structuredClone(state));};
const goTo=(state,place)=>{
  if (state.place===place) return state;
  try { moveTo(state,place); return state; } catch {}
  state.place=place;
  if(!state.visited.includes(place)) state.visited.push(place);
  state.discovered=[...new Set([...state.discovered,place,...placeById[place].exits])];
  return state;
};
const card=(state,id)=>worldEventsView(state).accepted.find(row=>row.id===id);
// 원하는 성격의 새 소식을 찾을 때까지 날을 넘긴다.
function findOpen(state,test) {
  for (let i=0;i<40;i++) {
    const event=worldEventsView(state).open.find(test);
    if (event) return event;
    days(state,1);
  }
  throw Error('조건에 맞는 소식이 오지 않았다');
}
function acceptAt(state,event,roleIndex=0) {
  act(state,'wev-accept',event.id,event.roles[roleIndex].id);
  goTo(state,event.place);
  return card(state,event.id);
}
// 사건 장소를 둘러보며 열린 근거 길을 하나씩 밟는다. 시간대가 맞지 않으면 다음 시간대로 넘어간다.
function gather(state,id,{limit=8,until=()=>false}={}) {
  const depth=worldEventDepth(card(state,id).archetypeId);
  for (const route of depth.routes) if (route.item) state.items[route.item]=(state.items[route.item]||0)+1;
  for (let round=0;round<12 && !until();round++) {
    if (!currentSweep(state)) act(state,'stroll-sweep','stroll');
    const cues=eventEncounterCues(state).filter(cue=>cue.eventId===id);
    if (!cues.length) {
      if (!card(state,id) || !worldEventDepth(card(state,id).archetypeId).routes.some(route=>!card(state,id).routes.find(row=>row.id===route.id).done)) break;
      advanceWorldClock(state,240);
      continue;
    }
    const cue=cues[0];
    stageCityEncounter(state,cue.card+'@'+cue.route.way);
    if (--limit<=0) break;
  }
}
function toClimax(state,id) {
  for (let i=0;i<200 && !card(state,id).climax.open;i++) advanceWorldClock(state,30);
  assert.ok(card(state,id).climax.open,'절정 창이 열리지 않았다');
}

test('depth data covers every archetype with real options, all three evidence kinds and a free ending',()=>{
  for (const archetype of ALL) {
    const depth=WORLD_EVENT_DEPTH[archetype.id];
    assert.ok(depth,archetype.id);
    const options=archetype.choice.options.map(option=>option.id);
    assert.ok(options.includes(depth.free),archetype.id);
    for (const [option,needs] of Object.entries(depth.needs)) {
      assert.ok(options.includes(option)&&option!==depth.free,archetype.id+' '+option);
      const kinds=Object.fromEntries(EVIDENCE_KINDS.map(kind=>[kind,depth.routes.filter(route=>route[0]===kind).length]));
      for (const [kind,count] of Object.entries(needs)) assert.ok(kinds[kind]>=count,archetype.id+' '+kind);
    }
    for (const kind of EVIDENCE_KINDS) assert.ok(depth.routes.some(route=>route[0]===kind),archetype.id+' '+kind);
    assert.ok(depth.hidden?.[2]?.length>20 && depth.after?.length===5 && depth.quiet?.length===5,archetype.id);
    const text=JSON.stringify([depth.routes.map(route=>route.slice(2,5)),depth.hidden.slice(1),depth.after.slice(2),depth.quiet.slice(2),depth.climax[1]]);
    assert.doesNotMatch(text,/[A-Za-z]/u,archetype.id);
    if (temperOf(archetype)!=='slow') assert.ok(Number.isInteger(depth.climax[0]),archetype.id);
  }
});

test('starting needs the event place, spends fifteen minutes and pays stage XP once',()=>{
  const state=start();
  const event=worldEventsView(state).open[0];
  act(state,'wev-accept',event.id,event.roles[0].id);
  const away=['bellgate','redforge','sailport','floodgarden','tower0'].find(place=>place!==event.place);
  goTo(state,away);
  assert.throws(()=>act(state,'wev-step',event.id),/에 가야 이어 갈 수 있어/);
  assert.match(card(state,event.id).start.blocked,/에 가야/);
  goTo(state,event.place);
  const xp=earnedXp(state),minutes=state.clock.elapsedMinutes,turn=state.turn;
  assert.match(act(state,'wev-step',event.id),/착수/);
  assert.equal(state.clock.elapsedMinutes-minutes,WORLD_EVENT_RULES.stageMinutes[0]);
  assert.equal(state.turn,turn);
  assert.equal(earnedXp(state)-xp,WORLD_EVENT_STAGE_XP);
  const after=card(reload(state),event.id);
  assert.equal(after.started,true);
  assert.equal(after.start,null);
  assert.ok(after.settle && after.endings.length>=3);
});

test('evidence comes from walking the event place: one receipt and 25 XP per route, the role raises the grade',()=>{
  const state=start({STR:14,DEX:14,INT:14,WIS:14});
  const event=worldEventsView(state).open[0];
  const accepted=acceptAt(state,event);
  // 착수 전과 한 바퀴 전에는 근거 길이 열리지 않는다.
  assert.equal(eventEncounterCues(state).length,0);
  act(state,'wev-step',event.id);
  assert.equal(eventEncounterCues(state).length,0);
  assert.match(strollPopupContents(state),/한 바퀴 돌면 눈에 띈다/);
  assert.match(act(state,'stroll-sweep','stroll'),/사건의 근거가 눈에 띈다/);
  const cues=eventEncounterCues(state);
  assert.ok(cues.length>0);
  const html=strollPopupContents(state);
  assert.ok(html.includes('data-id="'+cues[0].card+'@'+(cues[0].route.way==='give' ? 'give' : 'hand')+'"'));
  const fit=cues.find(cue=>cue.roleFit) || cues[0];
  const xp=earnedXp(state),turn=state.turn;
  stageCityEncounter(state,fit.card+'@'+fit.route.way);
  assert.equal(state.turn,turn+1);
  const line=state.log.at(-1);
  assert.equal(line.worldEvent.action,'evidence');
  assert.equal(line.worldEvent.kind,fit.route.kind);
  assert.equal(earnedXp(state)-xp,WORLD_EVENT_EVIDENCE_XP);
  if (fit.roleFit) assert.match(line.stroll.reasons,/역할이 맞음/);
  const after=card(reload(state),event.id);
  assert.equal(after.evidence[fit.route.kind],line.worldEvent.count);
  assert.equal(after.routes.find(route=>route.id===fit.route.id).done,true);
  assert.equal(eventEncounterCues(state).some(cue=>cue.card===fit.card),false,'같은 길은 다시 밟지 않는다');
  assert.equal(accepted.role.kind,{STR:'measure',DEX:'measure',WIS:'testimony',INT:'record'}[event.roles[0].stat]);
});

test('endings unlock with evidence, the free ending is always open and the hidden one needs every kind',()=>{
  const state=start({STR:16,DEX:16,INT:16,WIS:16});
  act(state,'wev-setting','paused:1');
  const event=worldEventsView(state).open[0];
  acceptAt(state,event);
  act(state,'wev-step',event.id);
  let view=card(state,event.id);
  const free=view.endings.find(ending=>ending.free);
  const hidden=view.endings.find(ending=>ending.hidden);
  assert.ok(free.unlocked);
  assert.equal(hidden.unlocked,false);
  assert.equal(hidden.label,'숨은 결말');
  const locked=view.endings.find(ending=>!ending.free && !ending.hidden);
  assert.throws(()=>act(state,'wev-step',event.id,locked.id),/근거가 모자라/);
  gather(state,event.id,{limit:10,until:()=>card(state,event.id)?.endings.find(ending=>ending.hidden).unlocked});
  view=card(state,event.id);
  assert.ok(view.endings.find(ending=>ending.hidden).unlocked,JSON.stringify(view.evidence));
  assert.ok(EVIDENCE_KINDS.every(kind=>view.evidence[kind]>=1));
  const depth=worldEventDepth(view.archetypeId);
  assert.equal(view.endings.find(ending=>ending.hidden).label,depth.hidden.label);
  const coins=state.field.coins,xp=earnedXp(state);
  const text=act(state,'wev-step',event.id,depth.hidden.id);
  assert.ok(text.includes(depth.hidden.line));
  assert.equal(earnedXp(state)-xp,WORLD_EVENT_STAGE_XP+WORLD_EVENT_RESOLVE_XP);
  assert.equal(state.field.coins-coins,ALL.find(row=>row.id===view.archetypeId).coins);
  const row=worldEventsView(reload(state)).chronicle.find(entry=>entry.id===event.id);
  assert.equal(row.line,depth.hidden.line);
  assert.match(row.involvement,/^여울이 .+(으로|로) 함께했다\./);
});

test('clocked events settle only in their climax window and a missed climax leaves a late half ending',()=>{
  const state=start({STR:12,DEX:12,INT:12,WIS:12});
  const event=findOpen(state,row=>row.temper.id==='urgent' || row.temper.id==='normal');
  acceptAt(state,event);
  act(state,'wev-step',event.id);
  let view=card(state,event.id);
  assert.equal(view.climax.clocked,true);
  if (!view.climax.open) {
    assert.match(view.settle.blocked,/절정 때/);
    assert.throws(()=>act(state,'wev-step',event.id,view.endings[0].id),/절정 때 고른다/);
  }
  toClimax(state,event.id);
  view=card(state,event.id);
  assert.equal(view.settle.blocked,'');
  // 절정 창을 그냥 흘려보내면(보통 사건은 이튿날 한 번 더) 사건은 등반자 없이 결말을 맞는다.
  const temper=temperOf(ALL.find(row=>row.id===view.archetypeId));
  advanceWorldClock(state,temper==='normal' ? 1440+240 : 240);
  view=worldEventsView(state).accepted.find(row=>row.id===event.id);
  assert.equal(view.status,'lapsed');
  assert.equal(view.late,true);
  assert.throws(()=>act(state,'wev-step',event.id,view.endings[0].id),/절정이 지났어/);
  const xp=earnedXp(state),coins=state.field.coins;
  assert.match(act(state,'wev-late',event.id),/늦은 결말/);
  assert.equal(earnedXp(state)-xp,WORLD_EVENT_STAGE_XP+WORLD_EVENT_LATE_XP);
  assert.equal(state.field.coins-coins,Math.floor(ALL.find(row=>row.id===view.archetypeId).coins/2));
  const row=worldEventsView(reload(state)).chronicle.find(entry=>entry.id===event.id);
  assert.match(row.involvement,/늦었지만 해 둔 몫/);
});

test('a lapsed event with nothing done can only be left, and leaving it ends it without the climber',()=>{
  const state=start();
  const event=findOpen(state,row=>row.temper.id==='urgent' || row.temper.id==='normal');
  act(state,'wev-accept',event.id,event.roles[0].id);
  days(state,event.daysLeft+2);
  const view=worldEventsView(state).accepted.find(row=>row.id===event.id);
  assert.equal(view.status,'lapsed');
  assert.equal(view.late,false);
  assert.throws(()=>act(state,'wev-late',event.id),/해 둔 몫이 없어/);
  assert.match(act(state,'wev-abandon',event.id),/결말을 맞는다/);
  assert.ok(worldEventsView(state).chronicle.some(row=>row.id===event.id && !row.completed));
});

test('slow events and the paused clock let the ending be chosen any time after starting',()=>{
  const slow=start();
  const event=findOpen(slow,row=>row.temper.id==='slow');
  acceptAt(slow,event);
  act(slow,'wev-step',event.id);
  assert.equal(card(slow,event.id).climax.clocked,false);
  days(slow,20);
  assert.equal(card(slow,event.id).status,'accepted');
  const free=card(slow,event.id).endings.find(ending=>ending.free);
  assert.match(act(slow,'wev-step',event.id,free.id),/결말/);

  const paused=start();
  act(paused,'wev-setting','paused:1');
  const other=worldEventsView(paused).open[0];
  acceptAt(paused,other);
  assert.equal(card(paused,other.id).temper.id==='paused' || card(paused,other.id).temper.id==='slow',true);
  days(paused,20);
  act(paused,'wev-step',other.id);
  assert.match(act(paused,'wev-step',other.id,card(paused,other.id).endings.find(ending=>ending.free).id),/결말/);
});

test('model steps only start an event or add one testimony per event, never the ending',()=>{
  const state=start();
  act(state,'wev-setting','paused:1');
  const event=worldEventsView(state).open[0];
  acceptAt(state,event);
  const gm='여울은 서기에게 사정을 다 듣고 고개를 끄덕였다.';
  const run=(update,id)=>applyQuestProgress(state,{gm,questUpdates:[update],turn:state.turn,id,source:'ai',structured:true});
  assert.equal(run({action:'step',questId:event.id,evidence:'없는 문장'},'r1').length,0);
  assert.equal(run({action:'step',questId:event.id,evidence:gm},'r2').length,1);
  assert.equal(card(state,event.id).started,true);
  assert.equal(run({action:'step',questId:event.id,evidence:gm},'r3').length,1);
  assert.equal(card(state,event.id).evidence.testimony,1);
  assert.equal(run({action:'step',questId:event.id,evidence:gm},'r4').length,0,'장면 증언은 사건마다 한 번');
  assert.equal(run({action:'complete',questId:event.id,evidence:gm},'r5').length,0);
  assert.equal(card(state,event.id).status,'accepted');
  assert.equal(state.log.filter(line=>line.worldEvent?.resolved).length,0);
});

test('scene context carries evidence and the climax, place rumors when enabled, and stays within budget',()=>{
  const state=start();
  assert.deepEqual(Object.keys(worldEventsPrompt(state)),[]);
  act(state,'wev-setting','cadence:2');
  act(state,'wev-setting','paused:1');
  for (let i=0;i<4;i++) days(state,2);
  const open=worldEventsView(state).open;
  goTo(state,open[0].place);
  assert.equal(worldEventsPrompt(state).worldRumors,undefined);
  act(state,'wev-setting','rumors:1');
  const rumorPrompt=worldEventsPrompt(state);
  assert.ok(rumorPrompt.worldRumors?.length===1);
  assert.match(buildSceneInstructions({thisTurn:{action:'act',declaration:'둘러본다',confirmedEvents:[]},player:{},...rumorPrompt}),/worldRumors는 이곳에 떠도는 소문이다/);
  for (const event of open.slice(0,3)) act(state,'wev-accept',event.id,event.roles[0].id);
  const prompt=worldEventsPrompt(state);
  assert.equal(prompt.worldEvents.length,Math.min(3,open.length));
  const here=prompt.worldEvents.find(entry=>entry.here);
  assert.ok(here.next && here.people.length && here.evidence && here.climax);
  assert.equal(here.choice,undefined);
  const bytes=Buffer.byteLength(JSON.stringify(prompt),'utf8');
  assert.ok(Math.ceil(bytes/3)<=700,'estimated tokens '+Math.ceil(bytes/3));
  const rules=buildSceneInstructions({thisTurn:{action:'act',declaration:'둘러본다',confirmedEvents:[]},player:{},...prompt});
  assert.match(rules,/worldEvents는 등반자가 종루 소식판에서 수락한 사건이다/);
});

test('an ending that names a follow-up makes that notice arrive later with the earlier ending attached',()=>{
  const state=start({STR:16,DEX:16,INT:16,WIS:16});
  state.id='chain-check';
  act(state,'wev-setting','paused:1');
  const chained=WORLD_EVENT_ARCHETYPES.filter(row=>Object.values(row.outcomes).some(outcome=>outcome.next));
  const event=findOpen(state,row=>chained.some(archetype=>archetype.id===row.archetypeId));
  const archetype=chained.find(row=>row.id===event.archetypeId);
  const [optionId,outcome]=Object.entries(archetype.outcomes).find(([,row])=>row.next);
  acceptAt(state,event);
  act(state,'wev-step',event.id);
  gather(state,event.id,{limit:10,until:()=>card(state,event.id)?.endings.find(ending=>ending.id===optionId).unlocked});
  act(state,'wev-step',event.id,optionId);
  let follow=null;
  for (let i=0;i<60 && !follow;i++) {
    days(state,1);
    follow=[...worldEventsView(state).open,...worldEventsView(state).hidden].find(row=>row.archetypeId===outcome.next && row.follows);
  }
  assert.ok(follow,'follow-up '+outcome.next+' did not arrive');
  assert.equal(follow.follows.title,archetype.title);
  assert.match(newsPopupContents(state),/앞선 일/);
});

test('travelling companions share the ending as a field event for affinity',()=>{
  const state=start({},{firstMeeting:'남라온',travelTogether:true});
  act(state,'wev-setting','paused:1');
  const event=worldEventsView(state).open[0];
  acceptAt(state,event);
  act(state,'wev-step',event.id);
  const before=characterAffinities(state).get('남라온')?.score ?? 0;
  act(state,'wev-step',event.id,card(state,event.id).endings.find(ending=>ending.free).id);
  assert.deepEqual(state.log.at(-1).worldEvent.party,['남라온']);
  assert.equal((characterAffinities(state).get('남라온')?.score ?? 0)-before,2);
});

test('progress and evidence survive leaving and accepting again, with no repeated XP',()=>{
  const state=start({STR:14,DEX:14,INT:14,WIS:14});
  act(state,'wev-setting','paused:1');
  const event=worldEventsView(state).open[0];
  acceptAt(state,event);
  act(state,'wev-step',event.id);
  gather(state,event.id,{limit:1});
  const xp=earnedXp(state),evidence=card(state,event.id).evidence;
  act(state,'wev-abandon',event.id);
  act(state,'wev-accept',event.id,event.roles.at(-1).id);
  const again=card(state,event.id);
  assert.equal(again.started,true);
  assert.deepEqual(again.evidence,evidence);
  assert.equal(earnedXp(state),xp);
});

test('rumors at the event place collect pieces and two of them let the climber step in early with a testimony',()=>{
  const state=start({WIS:16});
  let rumor=null;
  for (let i=0;i<30 && !rumor;i++) {
    days(state,1);
    for (const place of ['bellgate','redforge','sailport','floodgarden','tower0']) {
      goTo(state,place);
      rumor=worldRumorCuesHere(state).find(row=>row.upcoming);
      if (rumor) break;
    }
  }
  assert.ok(rumor,'내일 열릴 소식의 소문이 없었다');
  assert.ok(strollPool(state,strollSources(state)).some(row=>row.id===rumor.card),'소문 기척은 뽑기 후보다');
  assert.equal(worldEventsView(state).open.some(row=>row.id===rumor.eventId),false,'내일 소식은 아직 새 소식이 아니다');
  assert.throws(()=>act(state,'wev-accept',rumor.eventId,'x'),/소문을 더 모아야/);
  // 한 바퀴에 소문이 뽑혔다고 보고 다가간다. 시간대마다 한 번.
  let pieces=0;
  for (let i=0;i<4 && pieces<2;i++) {
    act(state,'stroll-sweep','stroll');
    state.field.stroll.sweep.cards=[rumor.card];
    stageCityEncounter(state,rumor.card+'@talk');
    const line=state.log.at(-1);
    assert.equal(line.worldEvent.action,'rumor');
    assert.match(line.text,/소문 · 「/u);
    pieces+=line.worldEvent.count;
    advanceWorldClock(state,480);
  }
  const view=worldEventsView(state);
  const ready=[...view.foreseen,...view.open].find(row=>row.id===rumor.eventId);
  assert.ok(ready && ready.foreseen);
  const xp=earnedXp(state);
  assert.match(act(state,'wev-accept',rumor.eventId,ready.roles[0].id),/증언 하나를 들고 시작/);
  assert.equal(earnedXp(state)-xp,WORLD_EVENT_EVIDENCE_XP);
  assert.equal(card(state,rumor.eventId).evidence.testimony,1);
  assert.match(worldEventsView(state).accepted.length ? newsPopupContents(state) : '',/참여 중/);
});

test('aftermath cues appear at the event place for seven days after an ending, involved or not',()=>{
  const state=start();
  act(state,'wev-setting','paused:1');
  const event=worldEventsView(state).open[0];
  acceptAt(state,event);
  act(state,'wev-step',event.id);
  act(state,'wev-step',event.id,card(state,event.id).endings.find(ending=>ending.free).id);
  const view=worldEventsView(state);
  assert.equal(view.here.aftermath[0]?.id,event.id);
  assert.equal(view.here.aftermath[0].involved,true);
  const depth=WORLD_EVENT_DEPTH[event.archetypeId];
  advanceWorldClock(state,300);
  assert.ok(strollPool(state,strollSources(state)).some(row=>row.id==='af:'+event.id));
  act(state,'stroll-sweep','stroll');
  state.field.stroll.sweep.cards=['af:'+event.id];
  assert.ok(strollPopupContents(state).includes(depth.after[2]));
  const xp=earnedXp(state);
  stageCityEncounter(state,'af:'+event.id+'@'+depth.after[1]);
  assert.match(state.log.at(-1).text,/^여파 · 「/u);
  assert.ok(earnedXp(state)>xp);
  validateRecord(state);
  days(state,8);
  assert.equal(worldEventsView(state).here.aftermath.some(row=>row.id===event.id),false);
  // 수락하지 않은 채 끝난 소식은 조용한 여파를 남긴다.
  const quiet=start();
  const missed=worldEventsView(quiet).open[0];
  days(quiet,missed.daysLeft+1);
  goTo(quiet,missed.place);
  const row=worldEventsView(quiet).here.aftermath.find(entry=>entry.id===missed.id);
  assert.ok(row && !row.involved);
  assert.equal(row.cue.see,WORLD_EVENT_DEPTH[missed.archetypeId].quiet[2]);
});

test('XP ledger counts stages, evidence routes and endings once, and old ending receipts as 100',()=>{
  const log=[
    {role:'system',worldEvent:{id:'wev.1.mosaic',action:'stage',stage:1}},
    {role:'system',worldEvent:{id:'wev.1.mosaic',action:'stage',stage:1}},
    {role:'system',worldEvent:{id:'wev.1.mosaic',action:'evidence',route:'r1',kind:'measure',count:2}},
    {role:'system',worldEvent:{id:'wev.1.mosaic',action:'evidence',route:'r1',kind:'measure',count:2}},
    {role:'system',worldEvent:{id:'wev.1.mosaic',action:'accept',foresight:true}},
    {role:'system',worldEvent:{id:'wev.1.mosaic',action:'stage',stage:3,resolved:true,xp:125}},
    {role:'system',worldEvent:{id:'wev.4.mosaic',action:'stage',stage:3,resolved:true}},
  ];
  assert.equal(worldEventXp(log),WORLD_EVENT_STAGE_XP*3+WORLD_EVENT_EVIDENCE_XP*2+125+WORLD_EVENT_RESOLVE_XP);
});

test('the news popup shows progress, ending buttons with what is missing, settings and the bell for this town',()=>{
  const state=start();
  goTo(state,'sailport');
  const view=worldEventsView(state);
  const event=view.open[0];
  let html=newsPopupContents(state);
  assert.ok(html.includes('data-command="wev-accept" data-id="'+event.id+'"'));
  assert.ok(html.includes('data-role="'+event.roles[0].id+'"'));
  assert.match(html,/시계 멈춤/);
  assert.doesNotMatch(html,/실시간 기한/);
  acceptAt(state,event);
  html=newsPopupContents(state);
  assert.match(html,/참여 중/);
  assert.match(html,/착수 · 15분/);
  act(state,'wev-step',event.id);
  html=newsPopupContents(state);
  assert.match(html,/찾을 곳/);
  assert.match(html,/근거 없이도 고를 수 있다/);
  assert.match(html,/숨은 결말/);
  assert.match(html,/손 떼기/);
  const text=html.replace(/<[^>]+>/gu,' ');
  assert.doesNotMatch(text,/[A-Za-z]{3,}/u);
});
