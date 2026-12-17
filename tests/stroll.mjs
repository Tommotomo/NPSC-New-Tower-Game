import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {cityActions,matchCityAction,stageCityEncounter,strollSources} from '../dist/game/city-exploration.js';
import {performFieldAction,validField} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {
  approachFor,currentSweep,STROLL_DAILY_REWARDS,STROLL_DEEP_MINUTES,STROLL_SWEEP_MINUTES,strollMoment,strollZone,validStroll,
} from '../dist/game/stroll.js';
import {STREET_CUES} from '../dist/game/stroll-data.js';
import {DISTRICTS} from '../dist/game/district-data.js';
import {PLACES} from '../dist/game/engine.js';
import {strollPopupContents} from '../dist/ui/stroll.js';
import {scenePopovers} from '../dist/ui/scene-popovers.js';

const sweep=(s,type='stroll-sweep')=>performFieldAction(s,{type,expectedRevision:s.field.revision});
function orchard({companion=false}={}) {
  const s=companion ? createGame({name:'백영원'},{firstMeeting:'사현서',travelTogether:true}) : createGame({name:'둘러보기 검수'});
  moveTo(s,'orchardfold');
  s.clock.elapsedMinutes=s.clock.elapsedMinutes-(s.clock.elapsedMinutes%1440)+600+1440*3; // 넷째 날 10:00 (낮)
  return s;
}
const enter=(s,id)=>stageCityEncounter(s,'district:'+id);
const wayIds=html=>[...html.matchAll(/data-id="([^"]+@(?:hand|eye|talk))"/gu)].map(m=>m[1]);

test('street cues are well formed and point at real towns and districts',()=>{
  const zones=new Set([...DISTRICTS.map(d=>d.id),...PLACES.map(p=>p.id)]);
  const ids=new Set();
  for (const cue of STREET_CUES) {
    assert.ok(zones.has(cue.zone),cue.zone);
    assert.ok(['hand','talk','eye'].includes(cue.kind)&&['hand','talk','eye'].includes(cue.best),cue.id);
    assert.ok(cue.see.length>8&&cue.act.length>4&&cue.done.length>10,cue.id);
    assert.ok(!ids.has(cue.id)); ids.add(cue.id);
    assert.doesNotMatch(cue.see+cue.act+cue.done,/[A-Za-z]/u,cue.id);
  }
  // 사람이 다니는 공개 구역은 모두 한 장 이상(아무도 가지 않는 두 곳과 숨은 장소는 뺀다).
  for (const district of DISTRICTS.filter(d=>!/wellsquare|innercourt/u.test(d.id))) assert.ok(STREET_CUES.some(cue=>cue.zone===district.id),district.id);
});

test('a sweep draws the same street for the same slot, day, period and zone and refuses a re-roll',()=>{
  const a=orchard(),b=structuredClone(a);
  enter(a,'orchardfold.scarecrows'); enter(b,'orchardfold.scarecrows');
  const before=a.clock.elapsedMinutes,turn=a.turn;
  assert.match(sweep(a),/허수아비 둑을 한 바퀴 돌았다/u);
  sweep(b);
  assert.deepEqual(currentSweep(a),currentSweep(b));
  assert.equal(a.clock.elapsedMinutes-before,STROLL_SWEEP_MINUTES);
  assert.equal(a.turn,turn,'한 바퀴는 턴을 쓰지 않는다');
  assert.throws(()=>sweep(a),/같은 시간대에는 다시 돌아도 거리가 같아/u);
  assert.throws(()=>performFieldAction(a,{type:'stroll-sweep',expectedRevision:a.field.revision-1}),/현장 상황이 바뀌었어/u);
  assert.ok(validField(a));
  validateRecord(a);
  // 처음 보는 이야기가 있으면 한 장은 이야기다.
  assert.ok(currentSweep(a).cards.includes('coat-sleeve'));
  // 다음 시간대에는 다시 돌 수 있고 기록은 새 열쇠를 쓴다.
  a.clock.elapsedMinutes+=8*60;
  assert.notEqual(strollMoment(a).key,currentSweep(b).key);
  assert.equal(currentSweep(a),null);
  sweep(a);
  assert.equal(currentSweep(a).key,strollMoment(a).key);
});

test('a deeper look adds at most one card once per period',()=>{
  const s=orchard();
  enter(s,'orchardfold.scarecrows');
  assert.throws(()=>sweep(s,'stroll-deep'),/먼저 한 바퀴/u);
  sweep(s);
  const cards=currentSweep(s).cards.length,before=s.clock.elapsedMinutes;
  sweep(s,'stroll-deep');
  assert.equal(s.clock.elapsedMinutes-before,STROLL_DEEP_MINUTES);
  assert.ok(currentSweep(s).deep);
  assert.ok(currentSweep(s).cards.length<=cards+1);
  assert.throws(()=>sweep(s,'stroll-deep'),/이미 더 깊이/u);
});

test('at the town gate the sweep shows what can be seen of each district and approaching one walks in',()=>{
  const s=orchard();
  assert.equal(strollZone(s).name,'사과울 어귀');
  sweep(s);
  const cards=currentSweep(s).cards;
  assert.ok(cards.some(id=>id.startsWith('zone:')));
  const html=strollPopupContents(s);
  const zoneCard=cards.find(id=>id.startsWith('zone:'));
  assert.match(html,new RegExp('data-id="district:'+zoneCard.slice(5).replace('.','\\.')+'"','u'));
  stageCityEncounter(s,'district:'+zoneCard.slice(5));
  assert.equal(strollZone(s).id,zoneCard.slice(5));
});

test('the grade adds stat tier, the matching approach and the companion who pointed it out',()=>{
  const s=orchard({companion:true});
  enter(s,'orchardfold.scarecrows');
  sweep(s);
  const sw=currentSweep(s);
  assert.equal(sw.pointed.name,'사현서');
  const card=sw.pointed.card;
  const plain=approachFor(s,{card:'unpointed',best:'hand',way:'hand'});
  const pointed=approachFor(s,{card,best:'hand',way:'hand'});
  assert.equal(pointed.score,plain.score+1);
  assert.match(pointed.parts.map(p=>p.label).join(' '),/사현서가 짚음/u);
  const off=approachFor(s,{card:'unpointed',best:'hand',way:'talk'});
  assert.equal(off.grade,'low');
  assert.equal(off.minutes,5+15,'에두르면 15분이 더 든다');
  s.career.statGrowth.allocated.STR=60;
  const strong=approachFor(s,{card,best:'hand',way:'hand'});
  assert.equal(strong.grade,'best');
  assert.equal(strong.minutes,15);
});

test('street cues pay their own small share, never the 60 XP discovery, and stop paying after two a day',()=>{
  const s=orchard({companion:true});
  enter(s,'orchardfold.scarecrows');
  sweep(s);
  const card=currentSweep(s).cards.find(id=>id.startsWith('st:'));
  assert.ok(card,'허수아비 둑의 일손 기척');
  const xp=earnedXp(s),coins=s.field.coins,before=s.clock.elapsedMinutes;
  const expected=approachFor(s,{card,best:'hand',way:'hand'});
  stageCityEncounter(s,card+'@hand');
  const receipt=s.log.at(-1);
  assert.equal(receipt.stroll.way,'hand');
  assert.equal(receipt.stroll.grade,expected.grade);
  assert.equal(s.clock.elapsedMinutes-before,expected.minutes);
  assert.equal(earnedXp(s)-xp,receipt.stroll.xp);
  assert.ok(receipt.stroll.xp>0&&receipt.stroll.xp<60);
  assert.equal(s.field.coins-coins,receipt.stroll.coins);
  assert.doesNotMatch(receipt.text,/원정 \+60 XP|각 \+\d+ XP/u);
  assert.match(s.log.findLast(line=>line.role==='player').text,/— 손을 보탠다$/u);
  // 같은 시간대에 같은 기척은 다시 고를 수 없다.
  assert.throws(()=>stageCityEncounter(s,card+'@hand'),/선택할 수 없는/u);
  // 하루 두 번 넘게는 받지 않는다(다음 시간대에 다시 뽑혀도).
  let paid=1;
  for (let round=0;round<3;round++) {
    s.clock.elapsedMinutes+=4*60;
    if (strollMoment(s).period==='밤') break;
    sweep(s);
    const again=currentSweep(s).cards.find(id=>id.startsWith('st:'));
    if (!again) continue;
    stageCityEncounter(s,again);
    const line=s.log.at(-1);
    if (paid<STROLL_DAILY_REWARDS) { assert.ok(line.stroll.xp>0); paid++; }
    else { assert.equal(line.stroll.xp,0); assert.equal(line.stroll.coins,0); assert.match(line.text,/받을 몫은 다 받았다/u); }
  }
});

test('approaching a story keeps its authored text and the grade moves the 60 XP by 30 either way',()=>{
  const s=orchard();
  enter(s,'orchardfold.scarecrows');
  sweep(s);
  const low=structuredClone(s),best=structuredClone(s);
  const xp=earnedXp(s);
  stageCityEncounter(low,'coat-sleeve@talk');
  assert.equal(low.log.at(-1).stroll.grade,'low');
  assert.equal(earnedXp(low)-xp,30);
  assert.match(low.log.at(-1).text,/말을 건다 · 에둘러/u);
  assert.match(low.log.find(line=>line.role==='gm'&&line.turn===low.turn).text,/허수아비 팔을 붙들어/u);
  best.career.statGrowth.allocated.STR=60;
  stageCityEncounter(best,'coat-sleeve@hand');
  assert.equal(best.log.at(-1).stroll.grade,'best');
  assert.equal(earnedXp(best)-earnedXp({...s,career:best.career}),90);
  assert.match(best.log.at(-1).text,/원정 \+90 XP/u);
});

test('typing the action still works and takes the matching approach',()=>{
  const s=orchard();
  enter(s,'orchardfold.scarecrows');
  sweep(s);
  const match=matchCityAction(s,'바랜 외투의 소매를 탑 쪽으로 다시 묶는다');
  assert.equal(match?.id,'coat-sleeve');
  stageCityEncounter(s,match.id);
  assert.equal(s.log.at(-1).stroll.way,'hand');
});

test('a staged approach survives a reload, commits once and keeps the record valid',()=>{
  let s=orchard();
  enter(s,'orchardfold.scarecrows');
  sweep(s);
  const card=currentSweep(s).cards.find(id=>id.startsWith('st:'));
  advanceScene(s,{kind:'discover',discovery:card+'@eye',expectedTurn:s.turn},true);
  validateRecord(s);
  s=restoreRecord(structuredClone(s));
  finishScene(s,s.pendingReply.id);
  validateRecord(s);
  assert.equal(s.log.findLast(line=>line.stroll).stroll.way,'eye');
  assert.ok(!cityActions(s).some(action=>action.id===card));
});

test('the saved sweep is small and rejects malformed records',()=>{
  const s=orchard();
  sweep(s);
  assert.ok(validStroll(s.field.stroll));
  assert.ok(JSON.stringify(s.field.stroll).length<300);
  for (const bad of [{version:2,sweep:s.field.stroll.sweep},{version:1,sweep:{...s.field.stroll.sweep,cards:['a','a']}},
    {version:1,sweep:{...s.field.stroll.sweep,extra:1}},{version:1,sweep:{...s.field.stroll.sweep,pointed:{name:'x',card:'nope'}}}]) {
    assert.equal(validStroll(bad),false);
  }
});

test('the popup shows the sweep first, then cues with every approach and its expected grade',()=>{
  const s=orchard();
  enter(s,'orchardfold.scarecrows');
  let html=scenePopovers(s);
  assert.match(html,/data-command="stroll-sweep"[^>]*data-popover-stay/u);
  assert.match(html,/한 바퀴 돌면 눈에 띄는 것이 생긴다/u);
  assert.deepEqual(wayIds(html),[]);
  sweep(s);
  html=strollPopupContents(s);
  const ids=wayIds(html);
  for (const card of currentSweep(s).cards) for (const way of ['hand','eye','talk']) assert.ok(ids.includes(card+'@'+way),card+'@'+way);
  assert.match(html,/잘 맞는 방식/u);
  assert.match(html,/한 바퀴 돌았다/u);
  assert.match(html,/data-command="stroll-deep"/u);
  // 일정 · 대기는 둘러보기에 섞이지 않는다.
  assert.doesNotMatch(html,/-wait"/u);
  s.pendingReply={id:'pending-stroll',turn:s.turn+1};
  const pending=strollPopupContents(s);
  assert.ok([...pending.matchAll(/<button\b[^>]*>/gu)].every(([tag])=>/ disabled/u.test(tag)));
});

test('sources keep district-bound stories out of the wrong district and follow-ups fixed on top',()=>{
  const s=orchard();
  enter(s,'orchardfold.scarecrows');
  stageCityEncounter(s,'coat-sleeve');
  const sources=strollSources(s);
  const follow=sources.fixed.find(row=>row.id==='empty-peg');
  assert.ok(follow,'압착기 헛간 이야기가 이어지는 일로 남는다');
  assert.equal(follow.blockKind,'district');
  assert.equal(follow.go,'district:orchardfold.press');
  assert.ok(!sources.stories.some(row=>row.id==='empty-peg'));
  const html=strollPopupContents(s);
  assert.match(html,/data-id="district:orchardfold\.press"[^>]*>[\s\S]*?압착기 헛간으로 · 10분/u);
});

test('the four cities show their street cues directly in town without a separate guild district',()=>{
  const s=createGame({name:'도시 검수'});
  s.id='00000000-0000-4000-8000-000000000000';
  s.clock.startDate='2026-12-17';
  for (const [id,name] of [['bellgate','종문성'],['redforge','노을쇠'],['sailport','돛나루'],['floodgarden','물버들뜰']]) {
    if (s.place!==id) moveTo(s,id);
    s.clock.elapsedMinutes=1440*3+120;
    assert.equal(strollZone(s).gate,false);
    assert.equal(strollZone(s).name,name);
    sweep(s);
    const cards=currentSweep(s).cards;
    const card=cards.find(idOfCard=>idOfCard.startsWith('st:'+id+'/'));
    assert.ok(card,cards.join(','));
    stageCityEncounter(s,card);
    assert.equal(s.log.at(-1).stroll.zone,id);
  }
});
