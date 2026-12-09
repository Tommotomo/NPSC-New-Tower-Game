import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {DRIED_ANCHOVY} from '../dist/game/cat-data.js';
import {catBond,catDuties,feedNestCat,nestPlay} from '../dist/game/cats.js';
import {ROOM_CROPS} from '../dist/game/special-room-data.js';
import {GARDEN_CROPS,gardenCropBySeed,YARD_ZONE_CROPS,yardItems,zoneSeed} from '../dist/game/yard-data.js';
import {
  claimFetch,gardenPlots,gardenReadyCount,harvestPlot,initialYard,plantSeed,tendingRemotely,validYard,waterPlot,
  yardBlock,yardNextExpand,yardPlotCount,yardSeedHarvest,yardSeedOnClear,
} from '../dist/game/yard.js';

function at(place='tower0',{cleared=10}={}) {
  const state=createGame({name:'뒤뜰 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  const floor=/^tower(\d+)$/u.exec(place);
  state.place=place;
  state.visited.push(...floors.map(n=>'tower'+n),...(floor ? [] : [place]));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor ? Number(floor[1]) : null,highestFloor:cleared+1,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=cleared),observedFloors:floors.slice(1).filter(n=>n<=cleared),hornObserved:true});
  state.field.coins=50;
  validateRecord(state);
  return state;
}
const later=(state,minutes)=>{state.clock={...state.clock,elapsedMinutes:state.clock.elapsedMinutes+minutes};return state;};
const own=(state,...ids)=>{for (const id of ids) state.tower.cats.owned.push({id,points:0,fedDay:null,firsts:[],minutes:0});};
const roundTrip=state=>{validateRecord(state);return restoreRecord(structuredClone(state));};

test('every garden seed comes from the tower and every zone from 1 to 200 drops one',()=>{
  assert.equal(GARDEN_CROPS.length,YARD_ZONE_CROPS.length+ROOM_CROPS.length+2);
  assert.equal(new Set(GARDEN_CROPS.map(crop=>crop.seedId)).size,GARDEN_CROPS.length);
  assert.equal(new Set(yardItems.map(item=>item.id)).size,yardItems.length);
  for (const room of ROOM_CROPS) assert.ok(gardenCropBySeed.has(room.seed.id),room.seed.name);
  assert.equal(zoneSeed('Z00'),null);
  for (let n=1;n<=20;n++) assert.ok(zoneSeed('Z'+String(n).padStart(2,'0')),'zone '+n);
  assert.deepEqual(GARDEN_CROPS.map(crop=>crop.row),GARDEN_CROPS.map((_,n)=>n),'one sprite row per crop');
});

test('a seed grows in a day, water pulls it six hours earlier, and a ripe harvest returns its seed',()=>{
  let state=at('tower0');
  const crop=YARD_ZONE_CROPS[0];
  state.items[crop.seed.id]=1;
  const line=plantSeed(state,0,crop.seed.id);
  assert.match(line,/1번 칸에 안개 약초 씨앗을 심었다/u);
  assert.equal(state.items[crop.seed.id],0);
  waterPlot(state,0);
  assert.throws(()=>waterPlot(state,0),/오늘은 이미 물을 줬어/u);
  state=roundTrip(state);
  later(state,17*60);
  assert.equal(gardenPlots(state)[0].ready,false);
  later(state,60);
  assert.equal(gardenReadyCount(state),1);
  const done=harvestPlot(state,0);
  assert.match(done,/제철 안개 약초 2개 · 안개 약초 씨앗 [12]개 · 제철/u);
  assert.equal(state.items[crop.ripeCrop.id],2);
  assert.ok(state.items[crop.seed.id]===1 || state.items[crop.seed.id]===2);
  assert.deepEqual(state.tower.yard.plots[0],{seed:null});
  roundTrip(state);
});

test('a crop left past its season stays and gives the ordinary harvest',()=>{
  const state=at('tower0');
  const room=ROOM_CROPS[0];
  state.items[room.seed.id]=1;
  plantSeed(state,1,room.seed.id);
  later(state,24*60+13*60);
  const view=gardenPlots(state)[1];
  assert.equal(view.ready,true);
  assert.equal(view.inSeason,false);
  harvestPlot(state,1);
  assert.equal(state.items[room.crop.id],2);
  assert.ok(!state.items[room.ripeCrop.id]);
});

test('harvesting drops an extra crop seed about 50% of the time in and out of season',()=>{
  const crop=YARD_ZONE_CROPS[0];
  let inSeasonBonus=0, outSeasonDrops=0;
  const trials=60;
  for (let i=0;i<trials;i++) {
    const s1=at('tower0');
    s1.id='seed-in-'+i;
    s1.items[crop.seed.id]=1;
    plantSeed(s1,0,crop.seed.id);
    later(s1,24*60);
    harvestPlot(s1,0);
    assert.ok(s1.items[crop.seed.id]===1 || s1.items[crop.seed.id]===2);
    if (s1.items[crop.seed.id]===2) inSeasonBonus++;

    const s2=at('tower0');
    s2.id='seed-out-'+i;
    s2.items[crop.seed.id]=1;
    plantSeed(s2,0,crop.seed.id);
    later(s2,24*60+13*60);
    harvestPlot(s2,0);
    assert.ok(s2.items[crop.seed.id]===0 || s2.items[crop.seed.id]===1);
    if (s2.items[crop.seed.id]===1) outSeasonDrops++;
  }
  assert.ok(inSeasonBonus>=16 && inSeasonBonus<=44,`inSeasonBonus=${inSeasonBonus}/${trials}`);
  assert.ok(outSeasonDrops>=16 && outSeasonDrops<=44,`outSeasonDrops=${outSeasonDrops}/${trials}`);
});

test('material seeds multiply the material itself',()=>{
  const state=at('tower0');
  state.items['loot.Z07.2']=1;
  plantSeed(state,2,'loot.Z07.2');
  later(state,2*24*60);
  harvestPlot(state,2);
  assert.ok(state.items['loot.Z07.2']===4 || state.items['loot.Z07.2']===5,'three in season plus 1~2 seeds back');
});

test('the yard is tended from floor 0 and towns, never from inside the tower',()=>{
  const inside=at('tower11');
  assert.match(yardBlock(inside),/탑 안에서는 볼 수만/u);
  inside.items[YARD_ZONE_CROPS[0].seed.id]=1;
  assert.throws(()=>plantSeed(inside,0,YARD_ZONE_CROPS[0].seed.id),/탑 안에서는/u);
  const town=at('bellgate');
  town.items[YARD_ZONE_CROPS[1].seed.id]=1;
  assert.match(plantSeed(town,0,YARD_ZONE_CROPS[1].seed.id),/^관리인에게 맡겼다/u);
  const early=at('tower0',{cleared:5});
  assert.match(yardBlock(early),/뒤뜰이 열린다/u);
});

test('seed drops are fixed per slot and floor, and gathering can add a seed of that zone',()=>{
  const state=at('tower0',{cleared:40});
  const notes=[];
  for (let floor=1;floor<=40;floor++) notes.push(yardSeedOnClear(state,floor));
  const found=notes.filter(Boolean).length;
  assert.ok(found>=10 && found<=30,'about half of the floors drop a seed: '+found);
  const again=at('tower0',{cleared:40});
  again.id=state.id;
  assert.deepEqual(Array.from({length:40},(_,n)=>yardSeedOnClear(again,n+1)),notes);
  const gather=at('tower3');
  let added=0;
  for (let n=0;n<30;n++) {
    const out=yardSeedHarvest(gather,{id:'site-'+n,rewards:[{id:'loot.Z01.1',name:'종열매 껍질'}],receipt:'채집',prose:'채집.'});
    if (out.rewards.length===2) {
      added++;
      assert.equal(out.rewards[1].id,zoneSeed('Z01').id);
    }
  }
  assert.ok(added>3 && added<20,'about a third of the sites: '+added);
});

test('nest cats take one backyard job per family, chosen by bond, and the jobs change the garden',()=>{
  const state=at('tower0');
  own(state,'cheese','mackerel','calico','rust','gull');
  state.tower.cats.active={id:'cheese',since:0};
  state.tower.cats.owned.find(rec=>rec.id==='gull').points=5;
  const duties=catDuties(state);
  assert.equal(duties.fetch.id,'gull','the active cat does not work; the closer fetcher does');
  assert.equal(duties.hunter.id,'mackerel');
  assert.equal(duties.lap.id,'calico');
  assert.equal(duties.lead.id,'rust');
  const seed=YARD_ZONE_CROPS[2].seed.id;
  state.items[seed]=1;
  plantSeed(state,0,seed);
  assert.match(waterPlot(state,0),/녹이 고랑을 순찰했다/u);
  assert.equal(state.tower.yard.plots[0].boost,9*60);
  later(state,15*60+17*60);
  assert.equal(gardenPlots(state)[0].inSeason,true,'the lap cat keeps the season open for 18 hours');
  assert.match(claimFetch(state),/갈매가 붉은 순무 씨앗을 물어 왔다/u);
  assert.throws(()=>claimFetch(state),/오늘 몫은 이미 받았어/u);
  roundTrip(state);
});

test('at floor 0 nest cats can be fed and the charm cat plays with the companion once a day',()=>{
  const state=at('tower0');
  own(state,'cheese','calico','coal');
  state.tower.cats.active={id:'cheese',since:state.clock.elapsedMinutes};
  state.items[DRIED_ANCHOVY.id]=1;
  const fed=feedNestCat(state,'calico');
  assert.equal(fed.ok,true);
  assert.equal(catBond(state,'calico'),2);
  assert.equal(feedNestCat(state,'calico').ok,false);
  const play=nestPlay(state);
  assert.match(play.note,/연탄이 치즈와 둥지를 뛰어다니며 놀았다 · 치즈 정 \+1/u);
  assert.equal(nestPlay(state).ok,false);
  const away=at('bellgate');
  own(away,'cheese','coal');
  away.tower.cats.active={id:'cheese',since:0};
  assert.match(nestPlay(away).reason,/0층 둥지/u);
  // 내 집(거처)에서는 뒤뜰을 직접 돌보고 둥지 동물 먹이 주기·놀기도 바로 할 수 있다.
  away.player.homeCity='bellgate';
  away.home.city='bellgate';
  away.items[DRIED_ANCHOVY.id]=1;
  assert.equal(tendingRemotely(away),false,'home city tends backyard directly');
  assert.equal(feedNestCat(away,'coal').ok,true,'nest animal can be fed at home city');
  assert.equal(nestPlay(away).ok,true,'nest charm animal can play at home city');
  roundTrip(state);
});

test('the save rejects broken plots and keeps a fresh yard valid',()=>{
  assert.equal(validYard(initialYard()),true);
  const bad=initialYard();
  bad.plots[0]={seed:'item.none',at:0,boost:0,wet:-1};
  assert.equal(validYard(bad),false);
  const fast=initialYard();
  fast.plots[0]={seed:YARD_ZONE_CROPS[0].seed.id,at:0,boost:24*60,wet:-1};
  assert.equal(validYard(fast),false,'water cannot skip the whole growth');
  const state=at('tower0');
  delete state.tower.yard;
  const loaded=restoreRecord(structuredClone(state));
  assert.deepEqual(loaded.tower.yard,initialYard());
});

test('the backyard window shows the tabs, four beds and the nest jobs',async()=>{
  const {backyardWindowView,yardNavBadge}=await import('../dist/ui/yard.js');
  const state=at('tower0');
  own(state,'cheese','mackerel');
  state.tower.cats.active={id:'cheese',since:0};
  const cats=backyardWindowView(state,{tab:'cats'});
  assert.match(cats,/role="tablist"/u);
  assert.match(cats,/고양이 방/u);
  assert.match(cats,/뒤뜰 일/u);
  assert.match(cats,/<b>사냥꾼<\/b> 고등어/u);
  state.items[YARD_ZONE_CROPS[0].seed.id]=2;
  const garden=backyardWindowView(state,{tab:'garden',plot:0});
  assert.equal((garden.match(/<button type="button" class="yard-bed/gu) || []).length,4);
  assert.equal((garden.match(/<span class="yard-bed is-locked"/gu) || []).length,8);
  assert.match(garden,/data-act="yard-plant" data-id="0" data-seed="item.yard.seed.z01"/u);
  plantSeed(state,0,YARD_ZONE_CROPS[0].seed.id);
  later(state,24*60);
  assert.match(yardNavBadge(state),/마무리할 일 1개/u);
  assert.match(backyardWindowView(state,{tab:'garden',plot:0}),/data-act="yard-harvest" data-id="0"/u);
});

test('seed buttons automatically target the next empty plot 1 to 4 on repeated clicks',async()=>{
  const {backyardWindowView}=await import('../dist/ui/yard.js');
  const state=at('tower0');
  const seedId=YARD_ZONE_CROPS[0].seed.id;
  state.items[seedId]=5;
  for (let i=0;i<4;i++) {
    const html=backyardWindowView(state,{tab:'garden',plot:0});
    assert.match(html,new RegExp(`data-act="yard-plant" data-id="${i}" data-seed="${seedId}"(?![^>]*disabled)`,'u'));
    plantSeed(state,i,seedId);
  }
  const full=backyardWindowView(state,{tab:'garden',plot:0});
  assert.match(full,new RegExp(`data-act="yard-plant"[^>]*data-seed="${seedId}"[^>]*disabled`,'u'));
});

test('garden expands to 8 plots at level 100 and +1 plot every 20 levels up to 12 at level 180',async()=>{
  const {backyardWindowView}=await import('../dist/ui/yard.js');
  const withLevel=(level,{open=false}={})=>{
    const state=createGame({name:'확장 검수',sheet:{level:String(level),stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
      resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
    if (open) {
      const floors=Array.from({length:12},(_,n)=>n);
      state.place='tower0';
      state.visited.push(...floors.map(n=>'tower'+n));
      state.discovered=[...new Set([...state.discovered,...state.visited])];
      Object.assign(state.tower,{activeFloor:0,highestFloor:11,exploredFloors:floors,
        clearedFloors:floors.filter(n=>n<=10),observedFloors:floors.slice(1).filter(n=>n<=10),hornObserved:true});
    }
    return state;
  };
  for (const [lv, expected] of [[1,4],[99,4],[100,8],[119,8],[120,9],[140,10],[160,11],[180,12],[200,12]]) {
    const s=withLevel(lv);
    assert.equal(yardPlotCount(s),expected,`Lv.${lv}`);
    assert.equal(gardenPlots(s).length,expected,`gardenPlots Lv.${lv}`);
  }
  assert.deepEqual(yardNextExpand(withLevel(99)),{level:100,plots:8});
  assert.deepEqual(yardNextExpand(withLevel(100)),{level:120,plots:9});
  assert.equal(yardNextExpand(withLevel(180)),null);

  const lv180=withLevel(180,{open:true});
  const seedId=YARD_ZONE_CROPS[0].seed.id;
  lv180.items[seedId]=2;
  plantSeed(lv180,11,seedId);
  assert.equal(lv180.tower.yard.plots.length,12);
  roundTrip(lv180);
  const html=backyardWindowView(lv180,{tab:'garden',plot:11});
  assert.equal((html.match(/<button type="button" class="yard-bed/gu) || []).length,12);
  assert.equal((html.match(/yard-bed is-locked/gu) || []).length,0);
  assert.match(html,/12칸/u);
});

test('the garden follows the two-column layout: map, plot tiles and log on the left, plot card and sub tabs on the right',async()=>{
  const {backyardWindowView}=await import('../dist/ui/yard.js');
  const {readFileSync}=await import('node:fs');
  const state=at('tower0');
  own(state,'cheese','mackerel','calico');
  state.items[YARD_ZONE_CROPS[0].seed.id]=2;
  const garden=backyardWindowView(state,{tab:'garden',plot:0});
  // 왼쪽: 장면 → 밭 칸 타일 → 발치 글, 오른쪽: 고른 칸 카드 → 서브 탭.
  const left=garden.indexOf('class="yard-pet-left"'), right=garden.indexOf('class="yard-pet-right"');
  assert.match(garden,/class="yard-pane is-pet-layout is-garden-layout"/u);
  assert.ok(left>0 && right>left);
  for (const part of ['yard-garden-scene','class="yard-plotbar"','class="yard-foot"']) {
    const at=garden.indexOf(part);
    assert.ok(at>left && at<right,part+' belongs to the left column');
  }
  for (const part of ['class="yard-hero yard-plot','class="yard-plot-bulk"','yard-garden-sub','class="yard-seeds"','class="yard-helpers"']) {
    assert.ok(garden.indexOf(part)>right,part+' belongs to the right column');
  }
  // 빈 칸: 그 칸의 단추는 없고 밭 전체 단추만 카드 아래에 붙는다.
  assert.doesNotMatch(garden,/data-act="yard-harvest" data-id=/u);
  assert.match(garden,/data-act="yard-water-all" disabled/u);
  assert.match(garden,/data-act="yard-harvest-all" disabled/u);
  // 씨앗 주머니가 기본 서브 탭이고, 도우미 쪽은 그려 두되 숨긴다.
  assert.match(garden,/data-act="yard-sub" data-id="seeds" aria-selected="true">씨앗 주머니 \(1종\)/u);
  assert.match(garden,/data-act="yard-sub" data-id="helpers" aria-selected="false">텃밭 도우미 \(3\/4\)/u);
  assert.match(garden,/aria-label="씨앗 주머니">/u);
  assert.match(garden,/aria-label="텃밭 도우미" hidden>/u);
  assert.match(garden,/<b>사냥꾼 <em>고등어<\/em><\/b><small>거둘 때 1\/4 확률 \+1개<\/small>/u);
  assert.match(garden,/<li class="yard-helper is-empty"[^>]*>\s*<span class="yard-duty-empty"[^>]*><\/span>\s*<span><b>길잡이 <em>비어 있음<\/em>/u);
  const helpers=backyardWindowView(state,{tab:'garden',plot:0,gardenSub:'helpers'});
  assert.match(helpers,/aria-label="씨앗 주머니" hidden>/u);
  assert.match(helpers,/aria-label="텃밭 도우미">/u);
  assert.match(helpers,/data-act="yard-plant" data-id="0" data-seed="item.yard.seed.z01"/u);
  // 자라는 칸: 물 주기 단추가 앞당겨지는 시간을 알려 주고, 물을 주면 잠긴다.
  plantSeed(state,0,YARD_ZONE_CROPS[0].seed.id);
  const growing=backyardWindowView(state,{tab:'garden',plot:0});
  assert.match(growing,/data-act="yard-water" data-id="0"><span>물 주기 · −6시간<\/span>/u);
  assert.match(growing,/data-act="yard-water-all"><span>모두 물 주기<\/span><span class="yard-chip">1칸<\/span>/u);
  waterPlot(state,0);
  assert.match(backyardWindowView(state,{tab:'garden',plot:0}),/data-act="yard-water" data-id="0" disabled title="오늘은 이미 물을 줬어\."><span>물 주기<\/span>/u);
  later(state,24*60);
  // 탭 배지는 거둘 칸 수만 적는다("텃밭 1").
  assert.match(backyardWindowView(state,{tab:'garden',plot:0}),/data-id="garden" aria-selected="true" title="거둘 칸 1개">텃밭<span class="yard-chip" data-tone="point">1<\/span>/u);
  assert.match(backyardWindowView(state,{tab:'garden',plot:0}),/class="cat-btn is-ripe" data-act="yard-harvest-all"><span>모두 거두기<\/span><span class="yard-chip" data-tone="point">1칸<\/span>/u);
  // 탑 안에서는 안내 글이 두 열 위에 걸친다.
  state.place='tower5';
  state.tower.activeFloor=5;
  const blocked=backyardWindowView(state,{tab:'garden',plot:0});
  assert.ok(blocked.indexOf('class="yard-notice" data-kind="blocked"')<blocked.indexOf('class="yard-pet-left"'));
  // 창을 다시 그릴 때 텃밭 장면은 그대로 두고 바뀐 곳만 갈아 끼운다.
  const app=readFileSync(new URL('../dist/game-app.js',import.meta.url),'utf8');
  assert.match(app,/patchPetRoomSurface\(surface, body\) \|\| patchYardSurface\(surface, body\)/u);
  assert.match(app,/action === 'yard-sub'[\s\S]{0,80}gardenSub = id === 'helpers' \? 'helpers' : 'seeds'/u);
  assert.match(app,/catSub,gardenSub,/u);
  const css=readFileSync(new URL('../dist/ui/yard.css',import.meta.url),'utf8');
  assert.match(css,/\.yard-pane\.is-pet-layout > \.yard-notice \{ grid-column: 1 \/ -1; \}/u);
  assert.match(css,/\.yard-plot-acts, \.yard-plot-bulk \{ display: grid; grid-template-columns: 1fr 1fr;/u);
  const d3=readFileSync(new URL('../dist/ui/d3-theme.css',import.meta.url),'utf8');
  assert.match(d3,/\.yard-pane\.is-pet-layout:has\(>\.yard-notice\)>:is\(\.yard-pet-left,\.yard-pet-right\) \{ grid-row:2 !important; \}/u);
  assert.match(d3,/\.yard-plots \.yard-plotbar>button\[aria-selected="true"\] \{ border-color:var\(--d3-em\) !important;/u);
});

test('the lab tab opens after Z02',async()=>{
  const {backyardWindowView}=await import('../dist/ui/yard.js');
  const state=at('tower0');
  assert.match(backyardWindowView(state,{tab:'lab'}),/물레방앗골/u);
});

test('the lab researches tower loot into tools, armour and artifacts, then crafts them',async()=>{
  const {LAB_PROJECTS,labItems}=await import('../dist/game/lab-data.js');
  const {craftRecipesView,performCraft}=await import('../dist/game/field-crafting.js');
  const {equipmentStatBonus}=await import('../dist/game/equipment-enhance.js');
  const {startResearch,cancelResearch,labProjects,labBench,researchMinutes}=await import('../dist/game/yard.js');
  // 도구 5(1~5구역) + 보스 소지품 20 + 보스 무기 20 + 방어구 20 + 아티팩트 20(1~20구역) + 조리 5 = 90.
  assert.equal(LAB_PROJECTS.length,90);
  assert.equal(new Set(labItems.map(item=>item.id)).size,90);
  assert.equal(new Set(LAB_PROJECTS.map(project=>project.id)).size,90);
  const {TOWER_FLOORS,TOWER_LOOT}=await import('../dist/game/tower-db-data.js');
  const rewardNames=new Map(TOWER_FLOORS.map(floor=>['floor-reward.'+floor.floor,floor]));
  for (let ordinal=1; ordinal<=20; ordinal+=1) {
    const zoneId='Z'+String(ordinal).padStart(2,'0');
    const group=LAB_PROJECTS.filter(project=>project.zoneId===zoneId);
    assert.deepEqual(group.map(project=>project.kind),ordinal<=5 ? ['tool','supply','weapon','gear','artifact'] : ['supply','weapon','gear','artifact'],zoneId);
    const supply=group.find(project=>project.kind==='supply');
    const weapon=group.find(project=>project.kind==='weapon');
    const gear=group.find(project=>project.kind==='gear'), artifact=group.find(project=>project.kind==='artifact');
    // 보스 소지품: 구역 보스 보상이 본보기, 지역 재료 하나로 만들고 실제 사용 효과를 가진다.
    assert.deepEqual(supply.needs.map(need=>need.ids[0]),['loot.'+zoneId+'.3']);
    assert.ok(supply.result.utility || supply.result.specialtyUtility,zoneId+' supply effect');
    assert.ok(TOWER_LOOT.some(item=>item.id===supply.recipe.ingredients[0].ids[0] && item.zoneId===zoneId && item.acquisitionType==='지역 재료'),zoneId+' supply mat');
    // 보스 무기: 구역 보스 보상이 본보기, 지역 재료 둘로 만들고 무기 칸에 착용한다.
    assert.deepEqual(weapon.needs.map(need=>need.ids[0]),['loot.'+zoneId+'.3']);
    assert.deepEqual(weapon.recipe.ingredients.map(spec=>spec.ids[0]),['loot.'+zoneId+'.1','loot.'+zoneId+'.2']);
    assert.equal(weapon.result.subcategory,'무기');
    assert.match(weapon.result.description,/착용 시 기본 /u);
    // 장비: 그 구역의 층 완료 보상 둘이 본보기, 그 구역 지역 재료 하나로 만든다.
    assert.equal(gear.needs.length,2,zoneId);
    for (const need of gear.needs) {
      const floor=rewardNames.get(need.ids[0]);
      assert.ok(floor && floor.zoneId===zoneId && !floor.isZoneBoss && floor.reward===need.name,zoneId+' '+need.ids[0]);
    }
    assert.ok(TOWER_LOOT.some(item=>item.id===gear.recipe.ingredients[0].ids[0] && item.zoneId===zoneId && item.acquisitionType==='지역 재료'),zoneId);
    // 아티팩트: 구역 보스 보상이 본보기, 지역 재료 둘로 만든다.
    assert.deepEqual(artifact.needs.map(need=>need.ids[0]),['loot.'+zoneId+'.3']);
    assert.deepEqual(artifact.recipe.ingredients.map(spec=>spec.ids[0]),['loot.'+zoneId+'.1','loot.'+zoneId+'.2']);
    assert.equal(gear.startFloor,(ordinal-1)*10+1);
    if (ordinal>=6) {
      assert.equal(gear.coins,15+ordinal*15,zoneId);
      assert.equal(gear.recipe.coins,gear.coins);
      assert.equal(artifact.coins,20+ordinal*20,zoneId);
      assert.equal(artifact.recipe.coins,artifact.coins);
    }
    assert.match(gear.result.description,/착용 시 기본 /u);
  }
  // 구역이 오를수록 능력치 합이 줄지 않는다.
  const total=project=>Object.values(project.result.baseStats).reduce((sum,value)=>sum+value,0);
  for (const kind of ['weapon','gear','artifact']) {
    const sums=LAB_PROJECTS.filter(project=>project.kind===kind).map(total);
    assert.ok(sums.every((value,index)=>index===0 || value>=sums[index-1]),kind+' '+sums.join(','));
  }
  // 연구품 장비(무기·방어구·아티팩트)는 제작비보다 높은 되팔이 가격을 받는다.
  const {fieldView}=await import('../dist/game/field-kit.js');
  const seller=at('bellgate',{cleared:20});
  seller.items['item.lab.hive-guard']=1;
  seller.items['item.lab.orban-spear']=1;
  seller.items['item.lab.horn-bell']=1;
  const offers=new Map(fieldView(seller).sellOffers.map(row=>[row.id,row]));
  assert.ok(offers.get('item.lab.hive-guard').price>=66,'lab armor sells at premium');
  assert.ok(offers.get('item.lab.orban-spear').price>=95,'lab weapon sells at premium');
  assert.ok(offers.get('item.lab.horn-bell').price>=112,'lab artifact sells at premium');
  const state=at('tower0',{cleared:20});
  state.field.coins=500;
  assert.equal(labProjects(state).filter(row=>row.project.zoneId==='Z04').length,0,'zones not yet reached stay hidden');
  assert.match(labProjects(state).find(row=>row.project.id==='lab.horn-bell').blocked,/녹슨 종뿔 본보기/u);
  state.items['loot.Z01.3']=1;
  const line=startResearch(state,'lab.horn-bell');
  assert.match(line,/연구 시작 · 종뿔 바람방울 \(아티팩트\) · 연구비 40닢/u);
  assert.equal(state.field.coins,460);
  assert.throws(()=>startResearch(state,'lab.mist-salve'),/본보기|연구대/u);
  assert.match(cancelResearch(state),/40닢을 돌려받았다/u);
  assert.equal(state.field.coins,500);
  startResearch(state,'lab.horn-bell');
  roundTrip(state);
  later(state,47*60);
  assert.equal(labBench(state).done,false);
  assert.ok(!craftRecipesView(state).some(recipe=>recipe.id==='craft.lab.horn-bell'));
  later(state,60);
  assert.equal(labBench(state).done,true);
  const recipe=craftRecipesView(state).find(recipe=>recipe.id==='craft.lab.horn-bell');
  assert.ok(recipe,'the recipe opens once the research is done');
  assert.match(recipe.blocked,/종열매 껍질/u);
  state.items['loot.Z01.1']=1; state.items['loot.Z01.2']=1;
  assert.match(performCraft(state,'craft.lab.horn-bell',1).text,/종뿔 바람방울 ×1 획득 · 제작비 동화 40닢/u);
  assert.equal(state.items['item.lab.horn-bell'],1);
  assert.equal(state.items['loot.Z01.3'],1,'the boss reward stays');
  assert.equal(state.field.coins,420);
  const before=equipmentStatBonus(state,'WIS');
  state.field.equipped={...(state.field.equipped || {}),accessory:'item.lab.horn-bell'};
  assert.equal(equipmentStatBonus(state,'WIS'),before+2);
  roundTrip(state);
  state.items['item.yard.crop.z01']=1;
  const next=startResearch(state,'lab.mist-salve');
  assert.match(next,/안개 약초 연고/u);
  assert.equal(state.tower.yard.lab.done.includes('lab.horn-bell'),true,'starting a new task files the finished one');
  own(state,'frost');
  assert.equal(researchMinutes(state,LAB_PROJECTS[0]),6*60,'a curious cat on the desk takes six hours off');
});

test('the lab opens after floor 20 and only outside the tower',async()=>{
  const {startResearch,labBlock}=await import('../dist/game/yard.js');
  const early=at('tower0',{cleared:12});
  assert.match(labBlock(early),/물레방앗골/u);
  const inside=at('tower21',{cleared:20});
  inside.items['loot.Z01.3']=1;
  assert.throws(()=>startResearch(inside,'lab.horn-bell'),/탑 안에서는/u);
  const old=at('tower0',{cleared:20});
  delete old.tower.yard.lab;
  const loaded=restoreRecord(structuredClone(old));
  assert.deepEqual(loaded.tower.yard.lab,{task:null,done:[]});
  const {backyardWindowView}=await import('../dist/ui/yard.js');
  const view=backyardWindowView(loaded,{tab:'lab'});
  assert.match(view,/완료 0 \/ 85/u,'cooking moved to the kitchen tab');
  assert.equal((view.match(/class="yard-card"/gu) || []).length,5,"one zone at a time, five cards");
  assert.match(view,/data-act="yard-research" data-id="lab.horn-bell"/u);
});

test('the lab follows the two-column layout: map and zone explorer on the left, bench and the zone tasks on the right',async()=>{
  const {backyardWindowView,labZoneForFilter}=await import('../dist/ui/yard.js');
  const {startResearch}=await import('../dist/game/yard.js');
  const {readFileSync}=await import('node:fs');
  const state=at('tower0',{cleared:30});
  state.field.coins=500;
  const view=backyardWindowView(state,{tab:'lab'});
  const left=view.indexOf('class="yard-pet-left"'), right=view.indexOf('class="yard-pet-right"');
  assert.match(view,/class="yard-pane is-pet-layout is-lab-layout"/u);
  assert.ok(left>0 && right>left);
  for (const part of ['yard-lab-scene','class="yard-block yard-lab-zones"','class="yard-zone-grid"','class="yard-foot"']) {
    const at=view.indexOf(part);
    assert.ok(at>left && at<right,part+' belongs to the left column');
  }
  for (const part of ['class="yard-bench is-empty"','yard-lab-list','class="yard-cards"']) assert.ok(view.indexOf(part)>right,part+' belongs to the right column');
  // 구역 타일: 닿은 구역 넷. 조리는 주방 탭으로 옮겼다.
  assert.equal((view.match(/data-act="yard-zone"/gu) || []).length,4);
  assert.doesNotMatch(view,/data-act="yard-zone" data-id="cook"/u);
  assert.match(view,/data-act="yard-zone" data-id="Z01" aria-selected="true"><b>녹종의 숲<\/b><span>0 \/ 5<\/span>/u);
  assert.match(view,/data-act="yard-lab-filter" data-id="all" aria-pressed="true">전체</u);
  assert.match(view,/data-act="yard-lab-filter" data-id="ready" aria-pressed="false">연구 가능 0</u);
  assert.match(view,/<h3 class="yard-head">녹종의 숲 과제 <span class="yard-chip">0 \/ 5<\/span><\/h3>/u);
  assert.equal((view.match(/class="yard-card"/gu) || []).length,5);
  // 걸러 보기: 맞는 과제가 없는 구역은 흐리게, 고른 구역에 없으면 안내 글.
  const none=backyardWindowView(state,{tab:'lab',labFilter:'ready'});
  assert.equal((none.match(/class="yard-card"/gu) || []).length,0);
  assert.match(none,/이 구역에는 「연구 가능」 과제가 없다\./u);
  assert.equal((none.match(/aria-selected="false" class="is-dim"/gu) || []).length,3);
  state.items['loot.Z01.3']=1;
  const ready=backyardWindowView(state,{tab:'lab',labFilter:'ready'});
  assert.equal((ready.match(/class="yard-card"/gu) || []).length,3);
  assert.match(ready,/· 연구 가능만 보는 중/u);
  assert.match(ready,/data-act="yard-research" data-id="lab\.horn-bell"><span>연구<\/span>/u);
  // 걸러 보기를 바꾸면 맞는 과제가 있는 구역으로 옮겨 준다. 「전체」는 구역을 건드리지 않는다.
  assert.equal(labZoneForFilter(state,'Z02','ready'),'Z01');
  assert.equal(labZoneForFilter(state,'Z01','ready'),'Z01');
  assert.equal(labZoneForFilter(state,null,'ready'),'Z01');
  assert.equal(labZoneForFilter(state,'Z02','done'),'Z02','nothing is done yet, so the zone stays');
  assert.equal(labZoneForFilter(state,'Z02','all'),'Z02');
  // 연구를 올리면 연구대 카드와 과제 줄이 바뀐다.
  startResearch(state,'lab.horn-bell');
  const busy=backyardWindowView(state,{tab:'lab',zone:'Z01'});
  assert.match(busy,/<section class="yard-bench" aria-label="연구대" data-done="false">/u);
  assert.match(busy,/<b class="yard-bench-name">종뿔 바람방울<\/b>/u);
  assert.match(busy,/data-act="yard-research-cancel"/u);
  assert.match(busy,/class="yard-card" data-kind="artifact" data-state="active"/u);
  assert.match(busy,/class="yard-lab-bubble" data-done="false">종뿔 바람방울 · 0%/u);
  later(state,3*24*60);
  const done=backyardWindowView(state,{tab:'lab',zone:'Z01',labFilter:'done'});
  assert.match(done,/data-done="true"/u);
  assert.equal((done.match(/class="yard-card"/gu) || []).length,1);
  assert.match(done,/data-act="yard-craft" data-id="craft\.lab\.horn-bell"/u);
  assert.equal(labZoneForFilter(state,'Z02','done'),'Z01');
  const app=readFileSync(new URL('../dist/game-app.js',import.meta.url),'utf8');
  assert.match(app,/action === 'yard-lab-filter'[\s\S]{0,220}yardZone = labZoneForFilter\(state, yardZone, labFilter\)/u);
  assert.match(app,/gardenSub,labFilter,ranchSub/u);
  const d3=readFileSync(new URL('../dist/ui/d3-theme.css',import.meta.url),'utf8');
  assert.doesNotMatch(d3,/\.yard-lab \.yard-pane>:not\(\.cat-nest\)/u,'the old one-column lab rules are gone');
  assert.match(d3,/\.yard-zone-grid \{ display:grid; grid-template-columns:repeat\(4,minmax\(0,1fr\)\);/u);
  assert.match(d3,/\.yard-cards>li \{\s*display:grid; grid-template-columns:48px minmax\(0,1fr\) auto;/u);
});

test('cooking moved to the kitchen: the same field dishes, cat treat and lunchbox come off the stove',async()=>{
  const {cookDish,takeOutDish}=await import('../dist/game/kitchen.js');
  const {useUtilityItem,utilityItemUse,giftBonusForItem}=await import('../dist/game/field-crafting.js');
  const {labItemById,CAT_TREAT_ID}=await import('../dist/game/lab-data.js');
  const {labProjects,startResearch}=await import('../dist/game/yard.js');
  const state=at('tower0',{cleared:40});
  state.field.coins=200;
  state.items['item.yard.ripe.z01']=4;
  assert.equal(labProjects(state).some(row=>row.project.kind==='dish'),false,'no cooking tasks on the lab bench');
  assert.throws(()=>startResearch(state,'lab.dish.season-pickle'),/아직 연구할 수 없는 과제야/u);
  assert.match(cookDish(state,'kitchen.season-pickle',1),/화덕 1에 제철 모둠 절임을 1인분 올렸다/u);
  assert.equal(state.items['item.yard.ripe.z01'],1);
  later(state,30);
  assert.match(takeOutDish(state,0),/제철 모둠 절임 1인분을 꺼냈다/u);
  assert.equal(state.items['item.lab.dish.season-pickle'],1,'the kitchen makes the same item the lab used to');
  const feast=labItemById.get('item.lab.dish.season-pickle');
  state.tower.npcTrail={environmentFloor:null,fatigue:2,wet:1,wind:1,wear:{},lining:null,brace:null};
  assert.equal(utilityItemUse(state,feast).blocked,'');
  const used=useUtilityItem(state,feast);
  assert.match(used.text,/젖음 해소 · 바람 피로 해소 · 환경 피로 해소/u);
  assert.equal(state.tower.npcTrail.fatigue+state.tower.npcTrail.wet+state.tower.npcTrail.wind,0);
  assert.equal(giftBonusForItem(labItemById.get('item.lab.dish.lunchbox')),7);
  own(state,'cheese','calico','dubu');
  state.tower.cats.active={id:'cheese',since:state.clock.elapsedMinutes};
  state.items[CAT_TREAT_ID]=2;
  assert.match(feedNestCat(state,'calico').note,/등불버섯 수제 간식을 먹었다 · 정 \+6/u);
  assert.match(feedNestCat(state,'dubu').note,/등불버섯 수제 간식을 먹었다 · 정 \+8/u,'dogs can eat the handmade treat too');
  assert.equal(state.items[CAT_TREAT_ID],0);
  roundTrip(state);
});
