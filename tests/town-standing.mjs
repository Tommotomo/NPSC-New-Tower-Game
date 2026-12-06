import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo} from '../dist/game/engine.js';
import {stageCityEncounter,strollSources} from '../dist/game/city-exploration.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {approachFor,cardBest,cardsFor,currentSweep,HIDDEN_XP,interestOf,strollPool,strollZone} from '../dist/game/stroll.js';
import {STREET_CUES} from '../dist/game/stroll-data.js';
import {HIDDEN_CUES} from '../dist/game/stroll-hidden-data.js';
import {ATLAS_ZONE_XP,atlasMementos,townAtlas,townStanding,zoneCells} from '../dist/game/town-standing.js';
import {DISTRICTS} from '../dist/game/district-data.js';
import {PLACES} from '../dist/game/engine.js';
import {strollPopupContents} from '../dist/ui/stroll.js';
import {atlasPanel} from '../dist/ui/discovery-atlas.js';

const sweep=state=>performFieldAction(state,{type:'stroll-sweep',expectedRevision:state.field.revision});
function orchard(extra) {
  const state=createGame({name:'단골 검수'},extra);
  moveTo(state,'orchardfold');
  state.clock.elapsedMinutes=state.clock.elapsedMinutes-(state.clock.elapsedMinutes%1440)+600+1440*3;
  stageCityEncounter(state,'district:orchardfold.scarecrows');
  return state;
}
// 마을에서 한 일을 영수증으로 쌓는다(이야기 다가가기와 같은 모양).
function deeds(state,count,place='orchardfold') {
  for (let i=0;i<count;i++) state.log.push({id:'deed-'+place+'-'+i+'-'+state.log.length,role:'system',place,turn:state.turn,text:'검수용 이야기 '+i,
    cityEvent:'deed-'+place+'-'+i,stroll:{card:'deed-'+i,way:'talk',grade:'ok',score:2,minutes:5,zone:place,street:false,kind:'story',xp:0,reasons:''}});
}
function newsEnding(state,place='orchardfold') {
  state.log.push({id:'news-'+place,role:'system',place,turn:state.turn,text:'종루 소식 결말',
    worldEvent:{id:'wev.1.mosaic',action:'stage',stage:3,resolved:true,outcome:'boat-first',title:'물 아래 모자이크',xp:100}});
}

test('hidden cues are well formed and every street zone has exactly one',()=>{
  const zones=new Set([...DISTRICTS.map(d=>d.id),...PLACES.map(p=>p.id)]);
  const ids=new Set();
  for (const cue of HIDDEN_CUES) {
    assert.ok(zones.has(cue.zone),cue.zone);
    assert.ok(['hand','talk','eye'].includes(cue.best),cue.id);
    assert.ok(cue.see.length>8 && cue.act.length>4 && cue.done.length>10,cue.id);
    assert.ok(!ids.has(cue.id)); ids.add(cue.id);
    assert.doesNotMatch(cue.see+cue.act+cue.done,/[A-Za-z]/u,cue.id);
  }
  for (const zone of new Set(STREET_CUES.map(cue=>cue.zone))) assert.equal(HIDDEN_CUES.filter(cue=>cue.zone===zone).length,1,zone);
});

test('standing rises with what the climber did in the town, and the last step needs a news ending',()=>{
  const state=orchard();
  assert.equal(townStanding(state).level,0);
  deeds(state,3);
  assert.equal(townStanding(state).label,'얼굴을 앎');
  deeds(state,8);
  assert.equal(townStanding(state).label,'단골');
  deeds(state,20);
  const before=townStanding(state);
  assert.equal(before.level,2,'소식 결말 없이는 동네 사람이 되지 않는다');
  assert.equal(before.next.newsLeft,1);
  newsEnding(state);
  assert.equal(townStanding(state).label,'동네 사람');
  assert.equal(townStanding(state,'bellgate').level,0,'다른 마을과 섞이지 않는다');
});

test('a familiar face sees one more card and a regular gets a judgement bonus and hidden cues once',()=>{
  const state=orchard();
  deeds(state,3);
  const pool=strollPool(state,strollSources(state));
  assert.equal(cardsFor(state),4);
  sweep(state);
  assert.equal(currentSweep(state).cards.length,Math.min(4,pool.length));
  const plain=approachFor(state,{card:'x',best:'talk',way:'talk'});
  assert.equal(plain.parts.some(part=>part.label==='단골'),false);
  deeds(state,8);
  assert.ok(approachFor(state,{card:'x',best:'talk',way:'talk'}).parts.some(part=>part.label==='단골' && part.value===1));
  const hidden=HIDDEN_CUES.find(cue=>cue.zone===strollZone(state).id);
  assert.ok(strollPool(state,strollSources(state)).some(row=>row.id==='hd:'+hidden.id));
  state.field.stroll.sweep.cards=['hd:'+hidden.id];
  delete state.field.stroll.sweep.pointed;
  assert.match(strollPopupContents(state),/숨은 곳/);
  const xp=earnedXp(state);
  stageCityEncounter(state,'hd:'+hidden.id+'@'+hidden.best);
  const line=state.log.at(-1);
  assert.equal(line.stroll.kind,'hidden');
  assert.match(line.text,/^숨은 곳 · /u);
  assert.ok(Object.values(HIDDEN_XP).includes(earnedXp(state)-xp));
  advanceWorldClock(state,480);
  assert.equal(strollPool(state,strollSources(state)).some(row=>row.id==='hd:'+hidden.id),false,'숨은 기척은 한 번뿐');
});

test('filling every cell of a zone completes its atlas page once with thirty XP and a memento',()=>{
  const state=orchard();
  const zone='orchardfold.scarecrows';
  const cells=zoneCells(zone);
  assert.ok(cells.length>=2);
  // 마지막 한 칸(거리 기척)만 남기고 다 본 것으로 만든다.
  const street=STREET_CUES.find(cue=>cue.zone===zone);
  for (const cell of cells) {
    if (cell.key==='card:st:'+street.id) continue;
    const card=cell.key.startsWith('card:') ? cell.key.slice(5) : cell.key;
    state.log.push({id:'seen-'+card,role:'system',place:zone,turn:state.turn,text:'본 칸',cityEvent:cell.key.startsWith('card:') ? 'stroll:'+card+':0:낮' : cell.key,
      stroll:{card,way:'eye',grade:'ok',score:1,minutes:30,zone,street:cell.key.startsWith('card:'),kind:cell.kind,key:'0:낮',day:0,xp:0,reasons:''}});
  }
  let page=townAtlas(state).find(row=>row.id===zone);
  assert.equal(page.seen,page.total-1);
  sweep(state);
  state.field.stroll.sweep.cards=['st:'+street.id];
  delete state.field.stroll.sweep.pointed;
  const xp=earnedXp(state);
  stageCityEncounter(state,'st:'+street.id+'@'+street.best);
  const line=state.log.at(-1);
  assert.equal(line.stroll.atlasZone,zone);
  assert.match(line.text,/구역 도감 완성 \+30 XP/);
  assert.ok(earnedXp(state)-xp>=ATLAS_ZONE_XP);
  page=townAtlas(state).find(row=>row.id===zone);
  assert.equal(page.complete,true);
  assert.deepEqual(atlasMementos(state).map(row=>row.zone),[zone]);
  assert.match(atlasPanel(state),/발견 도감/);
});

test('a travelling companion points at a cue that fits their interest',()=>{
  const state=orchard({firstMeeting:'사현서',travelTogether:true});
  assert.equal(interestOf('사현서'),'hand');
  sweep(state);
  const {pointed,cards}=currentSweep(state);
  assert.equal(pointed.name,'사현서');
  const sources=strollSources(state);
  if (cards.some(card=>cardBest(state,card,sources)==='hand')) assert.equal(cardBest(state,pointed.card,sources),'hand');
  assert.match(state.log.at(-1).text,/사현서가 한 곳을 짚었다/);
});

test('the threshold city can be walked like a town',()=>{
  const state=createGame({name:'문턱 검수'});
  state.place='tower0';
  if (!state.visited.includes('tower0')) state.visited.push('tower0');
  const zone=strollZone(state);
  assert.equal(zone?.id,'tower0');
  sweep(state);
  assert.ok(currentSweep(state).cards.length>0);
  assert.match(strollPopupContents(state),/0층 문턱도시/);
  assert.ok(STREET_CUES.some(cue=>cue.zone==='tower0'));
});
