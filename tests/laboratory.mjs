import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {LAB_PROJECTS,LAB_WORKBENCHES,labProjectById,labResearched,labWorkbenchForItem,labWorkbenchForProject} from '../dist/game/lab-data.js';
import {startResearch,cancelResearch,labBenches,labProjects,labReadyCount,validYard} from '../dist/game/yard.js';
import {backyardMinutes} from '../dist/game/world-clock.js';
import {CRAFT_RECIPES,craftRecipesView} from '../dist/game/field-crafting.js';
import {LAB_CRAFT_RECIPES} from '../dist/game/lab-data.js';
import {KITCHEN_DISHES,kitchenDishByItem} from '../dist/game/kitchen-data.js';
import {cookDish,takeOutDish,kitchenRecipes,kitchenDishUse} from '../dist/game/kitchen.js';
import {performFieldAction,fieldView} from '../dist/game/field-kit.js';
import {backyardWindowView} from '../dist/ui/yard.js';
import {laboratoryTarget,changeLaboratorySelection,laboratorySelection} from '../dist/ui/laboratory.js';

const ids=['lab.mist-salve','lab.horn-bell','lab.horn-sachet'];
function prepared() {
  const s=createGame({name:'세 작업대 검수'});
  const floors=Array.from({length:22},(_,n)=>n);
  s.place='tower0';s.visited=[...new Set([...s.visited,...floors.map(n=>'tower'+n)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{clearedFloors:floors.slice(0,21),highestFloor:21,activeFloor:0,exploredFloors:floors,observedFloors:floors.slice(1,21),hornObserved:true});
  s.field.coins=10000;
  for(const id of ids)for(const need of labProjectById.get(id).needs) s.items[need.ids[0]]=10;
  return restoreRecord(s);
}
const tick=(s,m)=>{s.clock.elapsedMinutes+=m;};
const transact=(s,type,id,rest={})=>performFieldAction(s,{type,id,expectedRevision:s.field.revision,...rest});

test('all workshop foods cook in the kitchen with their original ingredients, IDs and effects',()=>{
  const foods=KITCHEN_DISHES.filter(dish=>dish.legacyId);
  assert.equal(foods.length,13);
  const recipes=new Map([...CRAFT_RECIPES,...LAB_CRAFT_RECIPES].map(row=>[row.resultId,row]));
  for(const dish of foods) {
    const s=prepared(),recipe=recipes.get(dish.itemId);
    const ingredients=rows=>rows.map(row=>({ids:[...row.ids].sort(),qty:row.qty}));
    assert.deepEqual(ingredients(dish.ingredients),ingredients(recipe.ingredients),dish.name);
    s.items[dish.itemId]=2;
    for(const spec of dish.ingredients)s.items[spec.ids[0]]=(s.items[spec.ids[0]] || 0)+spec.qty;
    assert.ok(kitchenRecipes(s).find(row=>row.dish.id===dish.id).known);
    const prior=structuredClone(s.tower.yard.lab);
    cookDish(s,dish.id);tick(s,dish.minutes);takeOutDish(s,0);
    assert.equal(s.items[dish.itemId],3,dish.name+' keeps the original stack');
    assert.equal(kitchenDishUse(s,{id:dish.itemId}),null,'original utility handles the food effect');
    assert.deepEqual(s.tower.yard.lab,prior);
    validateRecord(restoreRecord(structuredClone(s)));
  }
});

test('unlocked food recipes disappear from laboratory crafting and new research without deleting research records',()=>{
  const s=prepared();s.tower.highestFloor=200;s.tower.yard.lab.done=LAB_PROJECTS.map(p=>p.id);
  const before=structuredClone(s);
  assert.ok(craftRecipesView(s).every(row=>!kitchenDishByItem.has(row.result.id)));
  assert.ok(labProjects(s).every(row=>!kitchenDishByItem.has(row.project.result.id)));
  for(const bench of LAB_WORKBENCHES)backyardWindowView(s,{tab:'lab',laboratory:{bench:bench.id}});
  assert.deepEqual(s,before);
});

test('ongoing food research keeps its timer and directs completed recipes to the kitchen',()=>{
  for(const project of LAB_PROJECTS.filter(p=>kitchenDishByItem.has(p.result.id))) {
    const s=prepared();
    const task={id:project.id,at:backyardMinutes(s.clock),ready:backyardMinutes(s.clock)+60};
    s.tower.yard.lab={task,done:[]};
    const restored=restoreRecord(structuredClone(s)),bench=labWorkbenchForProject(project);
    backyardWindowView(restored,{tab:'lab',laboratory:{bench,mode:'research'}});
    assert.deepEqual(restored.tower.yard.lab,{task,done:[]});
    tick(restored,60);
    const view=backyardWindowView(restored,{tab:'lab',laboratory:{bench,mode:'research',pick:project.id}});
    assert.ok(view.includes('data-act="lab-kitchen" data-id="'+kitchenDishByItem.get(project.result.id).id+'"'));
    assert.equal(labBenches(restored).find(row=>row.bench===bench).project,null);
    assert.deepEqual(restored.tower.yard.lab,{task,done:[]});
    assert.equal(craftRecipesView(restored).some(row=>row.result.id===project.result.id),false);
  }
});

test('legacy single research retains every timestamp and domain while being viewed and restored',()=>{
  for(const id of [...ids,'lab.dish.cat-biscuit']) {
    const s=prepared(),now=backyardMinutes(s.clock),task={id,at:now,ready:now+2880};
    assert.ok(labProjectById.has(id));
    s.tower.yard.lab={task,done:[]};
    const original=structuredClone(s),bench=labWorkbenchForProject(labProjectById.get(id));
    const loaded=restoreRecord(structuredClone(s));
    assert.deepEqual(loaded.tower.yard.lab,original.tower.yard.lab);
    assert.equal(labBenches(loaded).find(row=>row.bench===bench).left,2880);
    for(const mode of ['craft','research'])backyardWindowView(loaded,{tab:'lab',laboratory:{bench,mode}});
    validateRecord(loaded);
    assert.deepEqual(loaded,original,'render and restore never rewrite the legacy record');
  }
});

test('three workbenches research independently and duplicate research cannot restart or charge again',()=>{
  const s=prepared(),items=structuredClone(s.items),coins=s.field.coins;
  for(const id of ids)startResearch(s,id);
  assert.equal(labBenches(s).filter(row=>row.project && !row.done).length,3);
  assert.equal(s.field.coins,coins-ids.reduce((n,id)=>n+labProjectById.get(id).coins,0));
  assert.deepEqual(s.items,items,'all specimens stay in the bag');
  const before=structuredClone(s);
  assert.throws(()=>startResearch(s,ids[0]),/연구 중/);
  assert.deepEqual(s,before,'double start does not reset the timer or charge again');
  assert.throws(()=>startResearch(s,'lab.orban-spear'),/장비 작업대/);
  assert.deepEqual(s.tower.yard.lab,restoreRecord(structuredClone(s)).tower.yard.lab);
  validateRecord(s);
});

test('starting another workbench lazily migrates legacy research without restarting it',()=>{
  const s=prepared(),now=backyardMinutes(s.clock),old={id:ids[1],at:now-35,ready:now+1234};
  s.tower.yard.lab={task:structuredClone(old),done:[]};
  startResearch(s,ids[0]);startResearch(s,ids[2]);
  assert.equal(s.tower.yard.lab.task,null);
  assert.deepEqual(s.tower.yard.lab.tasks.equipment,old);
  const medicine=structuredClone(s.tower.yard.lab.tasks.medicine),other=structuredClone(s.tower.yard.lab.tasks.other),coins=s.field.coins;
  assert.throws(()=>cancelResearch(s),/작업대를 골라/);
  assert.throws(()=>cancelResearch(s,'equipment',ids[2]),/바뀌었어/);
  cancelResearch(s,'equipment',old.id);
  assert.equal(s.field.coins,coins+labProjectById.get(old.id).coins);
  assert.deepEqual(s.tower.yard.lab.tasks.medicine,medicine);
  assert.deepEqual(s.tower.yard.lab.tasks.other,other);
  assert.equal(s.tower.yard.lab.tasks.equipment,null);
  validateRecord(s);
});

test('independent completion vacates workbench slots immediately, unlocks each recipe, and settles each completion once',()=>{
  const s=prepared();for(const id of ids)startResearch(s,id);
  const now=backyardMinutes(s.clock);
  s.tower.yard.lab.tasks.medicine.ready=now+10;
  s.tower.yard.lab.tasks.equipment.ready=now+30;
  s.tower.yard.lab.tasks.other.ready=now+20;
  tick(s,10);
  assert.equal(labReadyCount(s),0);
  assert.equal(labBenches(s).filter(row=>row.project).length,2,'completed medicine bench immediately clears');
  assert.equal(labBenches(s).find(row=>row.bench==='medicine').project,null);
  assert.ok(labResearched(s,ids[0]));assert.ok(!labResearched(s,ids[1]));
  assert.ok(craftRecipesView(s).some(row=>row.id==='craft.'+ids[0]));
  tick(s,20);
  assert.equal(labReadyCount(s),0);
  assert.equal(labBenches(s).filter(row=>row.project).length,0,'all completed benches clear without crafting');
  for(const id of ids)assert.ok(labResearched(s,id));
  const emptyView=backyardWindowView(s,{tab:'lab',laboratory:{bench:'medicine',mode:'craft'}});
  assert.match(emptyView,/<div class="ds-section-head"><h3 class="ds-section-head__title">작업대 현황<\/h3><span class="ds-badge ds-badge--status yard-chip" data-tone="neutral">0 \/ 3칸<\/span>/);
  assert.doesNotMatch(emptyView,/연구 완료!/);
  assert.equal((emptyView.match(/class="ds-work-slot lab-bench-card" data-state="empty"/gu) || []).length,3);
  startResearch(s,'lab.orban-spear');
  assert.deepEqual(s.tower.yard.lab.done,ids);
  assert.equal(s.tower.yard.lab.log,undefined);
  const log=s.tower.yard.log.filter(line=>line.startsWith('연구 완료'));
  assert.equal(log.length,3);
  cancelResearch(s,'equipment','lab.orban-spear');
  assert.equal(s.tower.yard.log.filter(line=>line.startsWith('연구 완료')).length,3);
});

test('save validation rejects malformed, cross-bench or duplicate task states',()=>{
  const s=prepared();for(const id of ids)startResearch(s,id);
  assert.ok(validYard(s.tower.yard));
  for(const change of [
    lab=>{lab.tasks.other=structuredClone(lab.tasks.equipment);},
    lab=>{lab.tasks.medicine.ready=lab.tasks.medicine.at;},
    lab=>{delete lab.tasks.other;},
    lab=>{lab.task=structuredClone(lab.tasks.medicine);},
    lab=>{lab.done.push(lab.tasks.medicine.id);},
  ]){const yard=structuredClone(s.tower.yard);change(yard.lab);assert.equal(validYard(yard),false);}
});

test('workbench classification keeps equipment, medicines, food and tools distinct without editing item specs',()=>{
  const before=JSON.stringify(LAB_PROJECTS);
  const counts=Object.fromEntries(LAB_WORKBENCHES.map(bench=>[bench.id,0]));
  for(const project of LAB_PROJECTS) counts[labWorkbenchForProject(project)]++;
  assert.ok(Object.values(counts).every(n=>n>0));
  for(const id of ['lab.mist-salve','lab.ivory-decoction','lab.firstrain-vial'])assert.equal(labWorkbenchForProject(labProjectById.get(id)),'medicine');
  for(const id of ['lab.horn-bell','lab.orban-spear','lab.hive-guard'])assert.equal(labWorkbenchForProject(labProjectById.get(id)),'equipment');
  for(const id of ['lab.lamp-torch','lab.guest-feast-box','lab.anvil-repair-kit'])assert.equal(labWorkbenchForProject(labProjectById.get(id)),'other');
  assert.equal(labWorkbenchForItem({id:'item.craft.silver-pendant'}),'other','gift keepsake without a wear slot is not equipment');
  assert.equal(JSON.stringify(LAB_PROJECTS),before);
});

test('basic crafting and enhancement are available before the backyard opens; research retains its unlock',()=>{
  const s=createGame({name:'초반 작업대'}),view=backyardWindowView(s,{tab:'lab'});
  assert.match(view,/약품 작업대/);assert.match(view,/data-command="craft"/);
  assert.doesNotMatch(view,/data-act="yard-tab" data-id="garden"/);
  assert.throws(()=>startResearch(s,ids[0]),/20층/);
  const research=backyardWindowView(s,{tab:'lab',laboratory:{bench:'medicine',mode:'research'}});
  assert.match(research,/20층/);
  assert.ok([...research.matchAll(/<button[^>]+data-act="yard-research"[^>]*>/gu)].every(([tag])=>tag.includes(' disabled')));
});

test('crafting and enhancement use the existing transaction ledger while all research continues',()=>{
  const s=prepared();for(const id of ids)startResearch(s,id);
  s.field.facilities=['private-bench'];s.items['item.lab.hive-guard']=1;s.items['item.ore.copper']=3;
  s.field.enhancements={'item.lab.hive-guard':{level:1,stats:{VIT:1}}};
  const tasks=structuredClone(s.tower.yard.lab.tasks);
  const recipe=craftRecipesView(s).find(row=>row.id==='craft.strong-mp');
  for(const ingredient of recipe.ingredients)s.items[ingredient.ids[0]]=ingredient.qty*5;
  const qty=s.items[recipe.result.id] || 0;
  const earlier=structuredClone(s.log),price=s.field.coins;
  transact(s,'craft',recipe.id,{quantity:5});
  assert.equal(s.items[recipe.result.id],qty+5);
  assert.deepEqual(s.tower.yard.lab.tasks,tasks);
  const gear=fieldView(s).enhanceTargets.find(row=>row.id==='item.lab.hive-guard'),option=gear.options.find(row=>row.tierId==='copper');
  const coins=s.field.coins;
  transact(s,'enhance',gear.id,{tierId:'copper'});
  assert.equal(s.field.enhancements[gear.id].level,2);
  assert.equal(s.field.enhancements[gear.id].stats.VIT,2);
  assert.equal(s.items['item.ore.copper'],2);
  assert.equal(s.field.coins,coins-option.coins);
  assert.ok(option.coinDiscount>0);assert.ok(s.field.coins<price);
  assert.deepEqual(s.log.slice(0,earlier.length),earlier,'old ledger entries are never rewritten');
  assert.deepEqual(s.tower.yard.lab.tasks,tasks);
  validateRecord(s);
  const reload=restoreRecord(structuredClone(s));
  assert.deepEqual(reload.field.enhancements,s.field.enhancements);assert.deepEqual(reload.items,s.items);
});

test('research, craft and enhance shortcuts select the requested item and preserve view choices',()=>{
  const s=prepared();s.tower.yard.lab.done=LAB_PROJECTS.filter(p=>p.kind!=='dish').map(p=>p.id);s.tower.highestFloor=200;
  for(const p of LAB_PROJECTS)if(labWorkbenchForProject(p)==='equipment')s.items[p.result.id]=1;
  let ui=changeLaboratorySelection({},laboratoryTarget(s,'craft','craft.lab.horn-bell'));
  let view=backyardWindowView(s,{tab:'lab',laboratory:ui});
  assert.match(view,/aria-label="종뿔 바람방울 상세"/);
  ui=changeLaboratorySelection(ui,{search:'은석',filter:'ready',pick:null});
  ui=changeLaboratorySelection(ui,{bench:'medicine'});ui=changeLaboratorySelection(ui,{bench:'equipment'});
  assert.equal(laboratorySelection(ui).search,'은석');
  const last=LAB_PROJECTS.filter(p=>p.kind==='weapon').at(-1).result.id;
  ui=changeLaboratorySelection(ui,laboratoryTarget(s,'enhance',last));
  view=backyardWindowView(s,{tab:'lab',laboratory:ui});
  assert.ok(laboratorySelection(ui).page>0);
  assert.ok(view.includes(`data-id="${last}" data-command="enhance"`));
});

test('laboratory tab shares the kitchen unified layout: 3-bench strip, parchment hero, dark sub-tabs, and integer pixel icon sizes',async()=>{
  const {readFileSync}=await import('node:fs');
  const s=prepared();
  s.tower.yard.lab.done=['lab.mist-salve','lab.hive-guard'];
  s.items['item.lab.hive-guard']=1;
  startResearch(s,'lab.horn-bell');
  const craftView=backyardWindowView(s,{tab:'lab',laboratory:{bench:'medicine',mode:'craft'}});
  const enhanceView=backyardWindowView(s,{tab:'lab',laboratory:{bench:'equipment',mode:'enhance'}});
  for (const html of [craftView,enhanceView]) {
    assert.match(html,/class="kx-stove-strip lab-bench-strip"/);
    assert.equal((html.match(/class="ds-work-slot lab-bench-card"/gu) || []).length,3,'all three benches appear below the map');
    assert.match(html,/class="kx-meal-bar lab-helper-bar/);
    assert.match(html,/class="yard-bench ds-inspector kx-hero lab-hero"/);
    assert.match(html,/class="yard-pet-subpanel kx-subpanel lab-subpanel"/);
    assert.match(html,/class="yard-seg"/);
    assert.match(html,/class="ds-list ds-list--boxed kx-list lab-list"/);
    assert.ok(html.indexOf('class="yard-bench ds-inspector kx-hero lab-hero"')<html.indexOf('class="yard-pet-subpanel kx-subpanel lab-subpanel"'),'parchment hero sits above the subpanel like kitchen');
    for (const m of html.matchAll(/<img class="lab-px x(\d+)" src="([^"]+)" width="(\d+)" height="(\d+)"/gu)) {
      const size=Number(m[1]);
      assert.equal(size,Number(m[3]));
      assert.equal(size,Number(m[4]));
      if (m[2].includes('/icon-db/kitchen/')) assert.ok(size===36 || size===72,m[0]);
      else assert.ok(size===32 || size===64,m[0]);
    }
  }
  assert.equal((craftView.match(/class="yard-pet-subtab" role="tab" data-act="lab-mode"/gu) || []).length,2);
  assert.equal((enhanceView.match(/class="yard-pet-subtab" role="tab" data-act="lab-mode"/gu) || []).length,3);
  const app=readFileSync(new URL('../dist/game-app.js',import.meta.url),'utf8');
  assert.match(app,/action==='lab-filter'/);
});

test('other workbench researches mana stones in four grade tiers and unlocks all 24 crafting recipes without resale arbitrage',()=>{
  const s=prepared();
  const deep=Array.from({length:152},(_,n)=>n);
  s.visited=[...new Set([...s.visited,...deep.map(n=>'tower'+n)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{clearedFloors:deep.slice(0,151),highestFloor:151,gate100Opened:true,exploredFloors:deep,observedFloors:deep.slice(1,151)});
  s.items['item.ore.iron']=10;
  s.items['item.ore.silver']=10;
  s.items['item.ore.mythril']=10;
  s.items['item.town.mana']=10;
  s.items['item.craft.strong-mp']=10;
  const studies=labProjects(s).filter(row=>row.project.kind==='stone');
  assert.deepEqual(studies.map(row=>row.project.id),['lab.manastone.dim','lab.manastone.clear','lab.manastone.luminous','lab.manastone.radiant']);
  assert.ok(studies.every(row=>row.bench==='other'));
  // 아직 연구 전에는 마력석 제작법이 열리지 않는다.
  assert.equal(craftRecipesView(s).some(row=>row.result.id.startsWith('item.manastone.')),false);
  // 층수 제한: 49층까지 탁한, 50~99층 탁한·맑은, 100~149층 영롱한까지, 150층부터 찬란한까지 보인다.
  const floor49=prepared(); floor49.tower.highestFloor=49;
  assert.deepEqual(labProjects(floor49).filter(row=>row.project.kind==='stone').map(row=>row.project.tierId),['dim']);
  const floor90=prepared(); floor90.tower.highestFloor=90;
  assert.deepEqual(labProjects(floor90).filter(row=>row.project.kind==='stone').map(row=>row.project.tierId),['dim','clear']);
  const floor120=prepared(); floor120.tower.highestFloor=120;
  assert.deepEqual(labProjects(floor120).filter(row=>row.project.kind==='stone').map(row=>row.project.tierId),['dim','clear','luminous']);
  // 4단계 연구 완료 시 등급별 6종씩 총 24종이 기타 작업대 제작 탭에 열린다.
  for (const study of studies) {
    startResearch(s,study.project.id);
    const before=backyardWindowView(s,{tab:'lab',laboratory:{bench:'other',mode:'research',pick:study.project.id}});
    assert.match(before,new RegExp(study.project.result.name,'u'));
    tick(s,study.minutes);
    const doneView=backyardWindowView(s,{tab:'lab',laboratory:{bench:'other',mode:'research',pick:study.project.id}});
    assert.ok(doneView.includes(`data-act="lab-recipe" data-id="${study.project.firstRecipeId}"`));
  }
  const stoneRecipes=craftRecipesView(s).filter(row=>row.result.id.startsWith('item.manastone.'));
  assert.equal(stoneRecipes.length,24);
  assert.ok(stoneRecipes.every(row=>labWorkbenchForItem(row.result)==='other'));
  assert.ok(stoneRecipes.every(row=>!row.bonusEligible),'mana stones never get companion ×2 bonus');
  // 실제 제작 후 가방 지급 · 장비 장착 가능 · 저장/복원 정합성 확인
  const coinsBefore=s.field.coins;
  transact(s,'craft','craft.item.manastone.luminous.agility',{quantity:2});
  assert.equal(s.items['item.manastone.luminous.agility'],2);
  assert.equal(s.items['item.ore.mythril'],6);
  assert.equal(s.items['item.ore.silver'],6);
  assert.equal(s.items['item.craft.strong-mp'],8);
  assert.equal(s.field.coins,coinsBefore-240);
  // 제작 완료 후 기타 작업대 UI에 마력석과 강화 바로가기가 표시되고, 장비 작업대 강화 대상에도 고유 능력치 전용으로 들어간다.
  const target=laboratoryTarget(s,'craft','craft.item.manastone.luminous.agility');
  assert.equal(target.bench,'other');
  const craftHtml=backyardWindowView(s,{tab:'lab',laboratory:target});
  assert.match(craftHtml,/영롱한 민첩의 마력석/);
  assert.match(craftHtml,/도구 · 원정 보급 · 마력석 · 세공/);
  assert.ok(craftHtml.includes('data-act="lab-enhance" data-id="item.manastone.luminous.agility"'));
  const stoneEnhance=fieldView(s).enhanceTargets.find(row=>row.id==='item.manastone.luminous.agility');
  assert.ok(stoneEnhance);
  assert.deepEqual(stoneEnhance.options.map(o=>o.bonus),[{DEX:1},{DEX:2},{DEX:2},{DEX:3}]);
  // 되팔기 차익(무한 돈복사) 방지: 모든 마력석의 제작비만으로도 되팔기가(가격/2) 이상이다.
  for (const row of stoneRecipes) {
    const resale=Math.floor(row.result.price/2);
    assert.ok(row.coins>=resale,`${row.id} craft fee (${row.coins}) >= resale (${resale})`);
  }
  validateRecord(s);
  const reloaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(reloaded.items['item.manastone.luminous.agility'],2);
  assert.deepEqual(reloaded.tower.yard.lab,s.tower.yard.lab);
});

test('other workbench fuses mana stones into higher tiers in the lab and equipment workbench enhances mana stones by single stat',()=>{
  const s=prepared();
  s.field.coins=1000;
  s.items['item.manastone.dim.fortune']=4;
  s.items['item.manastone.clear.fortune']=2;
  s.items['item.manastone.luminous.fortune']=2;
  s.items['item.ore.iron']=2;
  transact(s,'equip','item.manastone.dim.fortune');

  // 기타 작업대에 제작·연구·합성 3개 서브탭이 열리고, 합성 바로가기가 여분 마력석 1개를 미리 담는다.
  const jump=laboratoryTarget(s,'fuse','item.manastone.dim.fortune');
  assert.deepEqual([jump.bench,jump.mode,jump.tray],['other','fuse',['item.manastone.dim.fortune']]);
  const emptyFuseHtml=backyardWindowView(s,{tab:'lab',laboratory:{bench:'other',mode:'fuse',tray:[]}});
  assert.equal((emptyFuseHtml.match(/class="yard-pet-subtab" role="tab" data-act="lab-mode"/gu) || []).length,3);
  assert.match(emptyFuseHtml,/data-act="lab-fuse-fill" data-id="item\.manastone\.dim\.fortune"/);

  // 탁한 행운 ×3 → 맑은 행운 ×1 (장착 중인 1개는 보존)
  const fullTray=['item.manastone.dim.fortune','item.manastone.dim.fortune','item.manastone.dim.fortune'];
  const fullHtml=backyardWindowView(s,{tab:'lab',laboratory:{bench:'other',mode:'fuse',tray:fullTray}});
  assert.match(fullHtml,/맑은 행운의 마력석/);
  assert.match(fullHtml,/data-command="stone-fuse" data-source="lab" data-id="item\.manastone\.dim\.fortune\|item\.manastone\.dim\.fortune\|item\.manastone\.dim\.fortune"/);
  transact(s,'stone-fuse',fullTray.join('|'),{source:'lab'});
  assert.equal(s.items['item.manastone.dim.fortune'],1);
  assert.equal(s.items['item.manastone.clear.fortune'],3);

  // 맑은 행운 ×3 → 영롱한 행운 ×1, 영롱한 행운 ×3 → 찬란한 행운 ×1
  transact(s,'stone-fuse',['item.manastone.clear.fortune','item.manastone.clear.fortune','item.manastone.clear.fortune'].join('|'),{source:'lab'});
  assert.equal(s.items['item.manastone.luminous.fortune'],3);
  transact(s,'stone-fuse',['item.manastone.luminous.fortune','item.manastone.luminous.fortune','item.manastone.luminous.fortune'].join('|'),{source:'lab'});
  assert.equal(s.items['item.manastone.radiant.fortune'],1);

  // 장비 작업대 강화 탭에서 찬란한 행운의 마력석을 선택하면 LUK 변화만 표시되고, 강화 시 LUK만 오른다.
  const enhTarget=laboratoryTarget(s,'enhance','item.manastone.radiant.fortune');
  assert.equal(enhTarget.bench,'equipment');
  const enhHtml=backyardWindowView(s,{tab:'lab',laboratory:enhTarget});
  assert.match(enhHtml,/찬란한 행운의 마력석/);
  assert.match(enhHtml,/<b>LUK<\/b><span class="dossier-mono">4 → <strong>6<\/strong><\/span><em>\+2<\/em>/);
  assert.doesNotMatch(enhHtml,/<b>(?:STR|DEX|INT|VIT|WIS)<\/b>/);
  transact(s,'enhance','item.manastone.radiant.fortune',{tierId:'iron'});
  assert.deepEqual(s.field.enhancements['item.manastone.radiant.fortune'],{level:1,stats:{LUK:2}});

  validateRecord(s);
  const reloaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(reloaded.items['item.manastone.radiant.fortune'],1);
  assert.deepEqual(reloaded.field.enhancements['item.manastone.radiant.fortune'],{level:1,stats:{LUK:2}});
});
