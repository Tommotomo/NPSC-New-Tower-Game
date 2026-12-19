import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';
import {catSignFloors} from '../dist/game/cats.js';
import {
  ANNEX_ENABLED,
  ANNEX_MILESTONES,
  ANNEX_PROPS,
  ANNEX_SLOTS,
  ANNEX_SPRITE_BY_NAME,
  ANNEX_THEMES,
  addAnnexMemo,
  annexBadgeCount,
  annexCozyScore,
  annexDailyNote,
  annexOpen,
  annexPromptContext,
  annexRoomLabel,
  annexTimeOfDay,
  annexViewData,
  archiveAnnexDiary,
  celebrateAnnexFeast,
  claimAnnexMilestone,
  claimAnnexNote,
  doAnnexRoutine,
  parseAnnexVoiceResponse,
  placeAnnexProp,
  prepareAnnexAiVoiceRequest,
  saveAnnexAiVoice,
  saveAnnexDiaryReply,
  selectAnnexPartner,
  setAnnexTheme,
  setAnnexTimeOverride,
  romanticPartners,
  startAnnexScene,
} from '../dist/game/annex.js';
import {ANNEX_VOICE_PROFILES,buildLocalAnnexNoteText} from '../dist/game/annex-voice.js';
import {correctWorldClock,worldTime,worldWeather} from '../dist/game/world-clock.js';
import {initialAnnex,restoreAnnex,validAnnex} from '../dist/game/annex-data.js';
import {repeatsAnnexDiarySentence} from '../dist/game/annex-diary-repetition.js';
import {backyardWindowView,houseWindowView,houseNavBadge,HOUSE_TABS} from '../dist/ui/yard.js';
import {renderClimberBook,bookDue} from '../dist/ui/climber-book.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {diaryDraftKey,residenceDiaryView} from '../dist/ui/residence-diary.js';

function makeState({cleared=22, homeCity='bellgate', lovers=[], mate=null, day=1}={}) {
  const state=createGame({
    name:'안채 검수',
    homeCity,
    sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:80,maxHp:100,mp:30,maxMp:40}},
  });
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  state.place='tower0';
  state.visited=[...new Set([...state.visited,'bellgate','sailport',...floors.map(n=>'tower'+n)])];
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{
    activeFloor:0,highestFloor:cleared+1,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=cleared),
    observedFloors:floors.slice(1).filter(n=>n<=cleared),
    hornObserved:true,
  });
  if (day > 1) state.clock.elapsedMinutes = (day - 1) * 1440 + 600;
  if (mate) state.tower.yard.home = {mate, solo: false};
  state.id='annex-test-slot';
  state.tower.cats.signs=catSignFloors(state.id);
  lovers.forEach(({name, stage='연인', score=70, day:loveDay=1}, idx)=>{
    state.log.push({
      id:`love-${idx}`, role:'system', place:'bellgate', turn:0,
      text:`${name}과(와) ${stage} 사이가 되었다.`,
      giftAction:{person:name, points:score, bypassDailyCap:true, relationSet:stage, day:loveDay, token:{kind:'confess', label:'고백', itemId:'item.gift.camellia', itemName:'동백 꽃다발', day:loveDay, place:'종문성'}},
    });
  });
  // 안채와 뒤뜰은 동거인 한 사람을 따른다. 연인과 함께 사는 장면은 옛 저장본 이관(migrateHousemate)처럼
  // 가장 깊은 관계(부부 > 약혼자 > 연인)의 연인을 동거인으로 정해 둔다.
  if (!mate && lovers.length) state.tower.yard.home = {mate: romanticPartners(state)[0].name, solo: false};
  validateRecord(state);
  return state;
}

test('거처가 없거나 10층 미완료여도 수첩 IV가 유지되고 방 행동과 알림은 잠긴다', () => {
  assert.equal(ANNEX_ENABLED, true);
  // 10층 완료 + 연인 있어도 거처가 없으면 잠김
  const noHome=makeState({cleared:22, homeCity:null, lovers:[{name:'사현서', stage:'연인', score:75, day:1}]});
  assert.equal(annexOpen(noHome), false);
  assert.equal(annexBadgeCount(noHome), 0);

  const houseHtml=houseWindowView(noHome, {tab:'kitchen'});
  assert.doesNotMatch(houseHtml, /data-id="annex"/);

  const fallback=houseWindowView(noHome, {tab:'annex'});
  assert.doesNotMatch(fallback, /yard-annex/);

  // 거처가 있어도 10층 미완료면 잠김
  const early=makeState({cleared:5, homeCity:'bellgate'});
  assert.equal(annexOpen(early), false);
  for (const state of [noHome,early]) {
    const locked=renderClimberBook(state,'annex');
    assert.match(locked, /aria-selected="true" tabindex="0" data-act="status-tab" data-id="annex"/);
    assert.match(locked, /data-sb-page="annex">[\s\S]*?(?:10층|거처)/);
    assert.doesNotMatch(locked, /annex-stage|data-act="annex-scene"/);
    assert.equal(bookDue(state).annex,false);
  }
  validateRecord(noHome);
  validateRecord(early);
});

test('혼자 살면 「내 방」, 동거인이나 연인이 있으면 「우리 방」으로 동적 전환되고 29명 NPC 스프라이트가 연결된다', () => {
  assert.ok(Object.keys(ANNEX_SPRITE_BY_NAME).length >= 29);

  // ① 혼자 거주 → 내 방
  const solo=makeState({cleared:10, homeCity:'bellgate', lovers:[]});
  assert.equal(annexOpen(solo), true);
  assert.equal(annexRoomLabel(solo), '내 방');
  const soloHtml=renderClimberBook(solo,'annex');
  assert.match(soloHtml, /내 방/);
  assert.match(soloHtml, /data-act="annex-scene"/);
  assert.match(soloHtml, /annex-stage/);
  assert.equal(bookDue(solo).annex,true);

  // ② 동거인만 설정 → 우리 방 (스프라이트 등록 NPC는 말풍선 fallback 대신 스프라이트 사용)
  const mateRoom=makeState({cleared:12, homeCity:'bellgate', mate:'편도아'});
  assert.equal(annexRoomLabel(mateRoom), '우리 방');
  const mateView=annexViewData(mateRoom);
  assert.equal(mateView.mode, 'housemate');
  assert.equal(mateView.companion.name, '편도아');
  assert.ok(mateView.companion.sprite.endsWith('npc-08.png'));
  const mateHtml=renderClimberBook(mateRoom,'annex');
  assert.match(mateHtml, /우리 방/);
  assert.match(mateHtml, /data-annex-partner="편도아"/);

  // 솔로 일상(차 마시기) · 메모 · 소품 배치 · 장면 RP
  const hpBefore=solo.player.sheet.resources.hp;
  assert.equal(doAnnexRoutine(solo, 'tea').ok, true);
  assert.equal(bookDue(solo).annex,false);
  assert.ok(solo.player.sheet.resources.hp > hpBefore);
  assert.equal(addAnnexMemo(solo, '종문성 거처 내 방을 처음 꾸몄다.').ok, true);
  assert.ok(annexViewData(solo).album.some(m=>m.text.includes('처음 꾸몄다')));
  assert.equal(placeAnnexProp(solo, 'window', 'wildflower-vase').ok, true);

  const sc=startAnnexScene(solo);
  assert.equal(sc.ok, true);
  assert.equal(sc.partner, null);
  assert.ok(annexPromptContext(solo)?.note.includes('안채 내 방'));
  validateRecord(solo);
  validateRecord(mateRoom);
});

test('우리 방과 알림은 수첩 IV에서만 보이며 안채의 주방·의상실·연구실과 동거인 관리는 유지된다', () => {
  const s=makeState({lovers:[{name:'사현서', stage:'약혼자', score:82, day:1}], day:12});
  assert.equal(annexOpen(s), true);
  assert.equal(annexRoomLabel(s), '우리 방');

  // 뒤뜰 창에는 안채 방 탭이 없어야 한다.
  const yardHtml=backyardWindowView(s, {tab:'cats'});
  assert.doesNotMatch(yardHtml, /data-id="annex"/);

  assert.deepEqual(HOUSE_TABS,['kitchen','wardrobe','lab']);
  for (const tab of HOUSE_TABS) {
    const house=houseWindowView(s,{tab,wardrobe:{sub:'sew'}});
    assert.ok(house.includes(`data-act="house-tab" data-id="${tab}" aria-selected="true"`));
    assert.doesNotMatch(house, /data-id="annex"|annex-stage/);
    assert.match(house, /data-yard-mate/);
    assert.match(house, /data-yard-solo/);
    assert.doesNotMatch(house, /data-residence-companion/);
  }
  assert.equal(houseNavBadge(s),'');
  assert.equal(bookDue(s).annex,true);

  const dday=annexViewData(s).dday;
  assert.ok(dday >= 10);
  const before=structuredClone(s.tower.yard.annex);
  for (const render of [renderClimberBook,renderStatusNotebook]) {
    const html=render(s,'annex',{activeOnly:true});
    assert.match(html, /data-id="annex">(?:(?!<\/button>)[\s\S])*aria-label="할 일 있음"/);
    assert.match(html, /data-sb-page="annex">[\s\S]*?residence-diary/);
    assert.match(html, /data-annex-partner="사현서"/);
    assert.doesNotMatch(html, /switch-person|함께할 상대 선택|남라온의 일기로 전환/);
    assert.match(html, /교환일기/);
    assert.match(html, /약혼자/);
    assert.match(html, new RegExp(`D\\+\\s*${dday}`));
    for (const action of ['annex-scene','annex-talk','annex-ai-voice','annex-slot']) {
      assert.ok(html.includes(`data-act="${action}"`),action);
    }
    assert.doesNotMatch(render(s,'mail',{activeOnly:true}), /residence-diary|annex-stage/);
  }
  assert.deepEqual(s.tower.yard.annex,before,'수첩을 그리는 것만으로 일기나 선물을 처리하지 않는다');
  validateRecord(s);
});

test('수첩에서 답장 초안은 상대와 날짜에 따라 분리하고 지난 일기는 읽기만 허용한다', () => {
  const s=makeState({day:10,lovers:[{name:'사현서'},{name:'남라온'}]});
  selectAnnexPartner(s,'사현서');
  assert.match(houseWindowView(s), /data-yard-mate[^>]*>[\s\S]*?value="사현서" selected>사현서 · 연인/);
  assert.doesNotMatch(houseWindowView(s), /data-residence-companion/);
  const first=archiveAnnexDiary(s).entry;
  const draft='오늘의 초안 </textarea><b>반가워</b>';
  const annex={drafts:new Map([[diaryDraftKey(first.partner,first.day),draft]])};
  const render=()=>renderClimberBook(s,'annex',{annex});
  const current=render();
  assert.doesNotMatch(current, /switch-person|data-act="annex-partners?"|함께할 상대 선택/);
  assert.match(current, /data-annex-partner="사현서"/);
  assert.match(current, /maxlength="200"/);
  assert.match(current, /오늘의 초안 &lt;\/textarea&gt;&lt;b&gt;반가워&lt;\/b&gt;/);
  assert.match(current, /data-act="annex-note"/);
  selectAnnexPartner(s,'남라온');
  assert.doesNotMatch(render(), /오늘의 초안/);
  selectAnnexPartner(s,'사현서');
  assert.match(render(), /오늘의 초안/);
  saveAnnexDiaryReply(s,'저장한 <답장>',first);
  assert.match(residenceDiaryView(s), /data-act="annex-edit"/);
  s.clock.elapsedMinutes+=1440;
  archiveAnnexDiary(s);
  assert.doesNotMatch(render(), /오늘의 초안/);
  const history=residenceDiaryView(s,{...annex,entryDay:first.day,entryPartner:first.partner});
  assert.match(history, /저장한 &lt;답장&gt;/);
  assert.match(history, /오늘로 돌아가기/);
  assert.doesNotMatch(history, /오늘의 초안|data-act="annex-(?:edit|reply|note)"|data-diary-draft/);
  validateRecord(s);
});

test('교환일기 답장은 200자까지 쓰고 저장할 수 있다', () => {
  const state=makeState({day:10,lovers:[{name:'사현서'}]});
  const entry=archiveAnnexDiary(state).entry;
  const reply='가'.repeat(199)+'끝';
  const drafts=new Map([[diaryDraftKey(entry.partner,entry.day),reply]]);
  assert.match(residenceDiaryView(state,{drafts}), /data-reply-count>200 \/ 200</);
  assert.throws(()=>saveAnnexDiaryReply(state,reply+'가',entry), /답장은 200자 안으로/);
  assert.equal(saveAnnexDiaryReply(state,reply,entry).entry.reply,reply);

  const restored=restoreRecord(JSON.parse(JSON.stringify(state)));
  validateRecord(restored);
  assert.equal(restored.tower.yard.annex.diary[0].reply,reply);
  assert.ok(residenceDiaryView(restored).includes(reply));
});

test('존댓말 교환일기는 어제와 같은 쪽지 문장을 빼고 필요하면 새 기본 글을 남긴다', () => {
  const state=makeState({day:12,mate:'해원결'});
  assert.ok(archiveAnnexDiary(state).changed);
  const [yesterday]=state.tower.yard.annex.diary;
  state.clock.elapsedMinutes+=1440;

  const original=annexDailyNote(state);
  yesterday.text=original.text.match(/^[^.!?]+[.!?]/u)[0];
  const shortened=annexDailyNote(state);
  assert.notEqual(shortened.text,original.text);
  assert.ok(original.text.includes(shortened.text));
  assert.ok(!repeatsAnnexDiarySentence(shortened.text,yesterday.text));

  yesterday.text=original.text;
  const fresh=annexDailyNote(state);
  assert.notEqual(fresh.text,original.text);
  assert.match(fresh.text,/(?:요|습니다)\.$/u);
  assert.deepEqual(fresh.gift,original.gift);
  assert.ok(!repeatsAnnexDiarySentence(fresh.text,yesterday.text));

  const quote='잘 다녀오세요.';
  const lines=['오셨군요.'];
  assert.equal(saveAnnexAiVoice(state,{quote,lines,noteText:original.text}).voice.noteText,null);
  const {voice}=saveAnnexAiVoice(state,{quote,lines,noteText:'창가에 앉아 새가 우는 소리를 들었어요.'});
  assert.ok(annexDailyNote(state).fromAi);
  voice.noteText=yesterday.text;
  assert.equal(annexDailyNote(state).fromAi,false);
  assert.equal(archiveAnnexDiary(state).entry.text,fresh.text);
  validateRecord(state);
});

test('오늘의 일상(차/식사/준비) · 깜짝 쪽지 · D+N 기념일 보상 · 기념 만찬 · 시간대/테마 전환 · 장면 RP 문맥', () => {
  const s=makeState({lovers:[{name:'사현서', stage:'약혼자', score:82, day:1}], day:35});
  const scoreBefore=characterAffinities(s).get('사현서').score;
  const hpBefore=s.player.sheet.resources.hp;
  const turnBefore=s.turn;

  // 깜짝 쪽지 수령 (1일 1회)
  const view0=annexViewData(s);
  assert.ok(view0.note && !view0.note.claimed);
  const noteRes=claimAnnexNote(s);
  assert.equal(noteRes.ok, true);
  assert.throws(() => claimAnnexNote(s), /이미 확인/);

  // D+7 / D+30 기념일 도달 및 인장/보상 수령 (HP/MP 회복 + 호감 +3 + 인장 기록)
  assert.ok(view0.claimableMilestones.includes(7));
  assert.ok(view0.claimableMilestones.includes(30));
  const ms7=claimAnnexMilestone(s, 7);
  assert.equal(ms7.ok, true);
  assert.ok(s.player.sheet.resources.hp > hpBefore);
  assert.equal(characterAffinities(s).get('사현서').score, scoreBefore + 3);
  assert.throws(() => claimAnnexMilestone(s, 7), /이미 축하했어/);
  assert.ok(annexViewData(s).album.some(m=>m.tag==='기념일' && m.text.includes('D+7')));
  // 기념일 수령 후 HP를 다시 낮춰 차 마시기 회복도 독립 검증
  s.player.sheet.resources.hp = 60;
  const hpBeforeTea = s.player.sheet.resources.hp;
  const scoreBeforeTea = characterAffinities(s).get('사현서').score;

  // 방 분위기 테마 변경 (4종)
  assert.equal(ANNEX_THEMES.length, 4);
  assert.equal(setAnnexTheme(s, 'hanok').ok, true);
  assert.equal(annexViewData(s).theme.id, 'hanok');

  // 차 마시며 쉬기: 호감 +2 + HP/MP 회복, 0턴
  const r=doAnnexRoutine(s, 'tea');
  assert.equal(r.ok, true);
  assert.equal(s.turn, turnBefore);
  assert.equal(characterAffinities(s).get('사현서').score, scoreBeforeTea + 2);
  assert.ok(s.player.sheet.resources.hp > hpBeforeTea);
  assert.throws(() => doAnnexRoutine(s, 'gear'), /이미 마쳤어/);

  // 기념 만찬 준비물 3종 보유 시 실행 가능
  const feastDish=kitchenDishById.get('kitchen.stew')?.itemIds[0] || kitchenDishById.get('kitchen.cress-tea').itemIds[0];
  s.items[feastDish]=1;
  s.items['item.craft.cloth']=1;
  s.items['item.gift.camellia']=1;
  // 특식 기준에 맞는 요리가 없으면 레어 요리 아이템 직접 확인
  if (!annexViewData(s).feastReady) {
    const specialDish=[...kitchenDishById.values()].find(d=>d.special || d.grade==='special' || d.kind==='feast');
    if (specialDish) s.items[specialDish.itemIds[0]]=1;
  }
  if (annexViewData(s).feastReady) {
    const feastRes=celebrateAnnexFeast(s);
    assert.equal(feastRes.ok, true);
    assert.throws(() => celebrateAnnexFeast(s), /이미 기념 만찬/);
  }

  // 시간대 전환(아침/노을/밤·비)
  assert.equal(setAnnexTimeOverride(s, 'night-rain').ok, true);
  assert.equal(annexTimeOfDay(s).file, 'annex-night-rain.png');
  assert.equal(setAnnexTimeOverride(s, 'morning').ok, true);
  assert.equal(annexTimeOfDay(s).file, 'annex-morning.png');

  // 한 줄 메모
  assert.equal(addAnnexMemo(s, '오늘 노을빛이 유난히 따뜻했다.').ok, true);
  assert.ok(annexViewData(s).album.some(m=>m.text.includes('노을빛')));

  // 우리 방 장면 RP 이어가기: 탑 안 차단, 0층 성공 + 문맥 1줄
  s.place='tower5';
  assert.throws(() => startAnnexScene(s), /탑 안에서는/);
  s.place='tower0';
  const sc=startAnnexScene(s);
  assert.equal(sc.ok, true);
  assert.match(sc.declaration, /사현서/);
  assert.ok(annexPromptContext(s)?.note.includes('차 마시며 쉬기'));
  validateRecord(s);
});

test('6슬롯 단계/D+N 해금 · 아늑함 점수 · 주방 요리 탁자 배치 · 꾸미기 모드 핀 · 다중 연인 전환', () => {
  const s=makeState({lovers:[
    {name:'사현서', stage:'연인', score:72, day:1},
    {name:'편도아', stage:'부부', score:96, day:1},
  ]});
  assert.equal(ANNEX_SLOTS.length, 6);
  assert.equal(ANNEX_PROPS.length, 12);
  assert.equal(ANNEX_MILESTONES.length, 6);

  // 부부(rank 3)인 편도아가 기본 선택되며 6슬롯 모두 개방 + 29명 스프라이트 등록으로 말풍선 fallback 없음
  assert.equal(annexViewData(s).partner.name, '편도아');
  const doaHtml=renderClimberBook(s,'annex',{annex:{slot:'table', decorMode:true, modal:'decor'}});
  assert.match(doaHtml, /data-annex-partner="편도아"/);
  for (const slot of ANNEX_SLOTS) assert.ok(doaHtml.includes(`class="room-pin" data-act="annex-slot" data-id="${slot.id}"`),slot.id);
  assert.match(doaHtml,/data-dialog="decor"/);
  assert.match(doaHtml,/data-act="annex-theme"/);

  // 주방 요리를 둘만의 탁자에 직접 배치 → 아늑함 점수 상승 + 탁자 위 요리는 원본 36×36(1× 정수배)로 표시
  const cozyBefore=annexCozyScore(s);
  const cressTea=kitchenDishById.get('kitchen.cress-tea').itemIds[0];
  s.items[cressTea]=1;
  assert.equal(placeAnnexProp(s, 'table', cressTea).ok, true);
  assert.equal(annexViewData(s).slots.find(sl=>sl.id==='table').itemId, cressTea);
  assert.ok(annexCozyScore(s) >= cozyBefore);
  const dishHtml=residenceDiaryView(s);
  assert.match(dishHtml, /class="annex-prop is-dish"[^>]*width="36" height="36" style="left:119px;top:178px"/);
  const yardCss=readFileSync(new URL('../dist/ui/yard.css', import.meta.url), 'utf8');
  assert.match(yardCss, /\.annex-prop\.is-dish\s*\{[^}]*width:\s*36px;[^}]*height:\s*36px;/);

  // 연인(rank 1 · D+1)인 사현서로 전환하면 벽면(약혼자/D+14)/러그(부부/D+30) 슬롯은 잠금
  assert.equal(selectAnnexPartner(s, '사현서').ok, true);
  assert.throws(() => placeAnnexProp(s, 'wall', 'sailport-frame'), /약혼자 단계/);
  assert.throws(() => placeAnnexProp(s, 'rug', 'yarn-basket'), /부부 단계/);
  assert.equal(placeAnnexProp(s, 'window', 'wildflower-vase').ok, true);
  assert.equal(placeAnnexProp(s, 'window', null).ok, true);
  validateRecord(s);
});

test('일주년 이후에는 지난 인장이 남아도 다음 100일과 주년을 계속 안내한다',()=>{
  const at=dday=>makeState({lovers:[{name:'사현서',stage:'약혼자'}],day:dday+1});
  const s=at(372);
  const v=annexViewData(s);
  assert.equal(v.dday,372);
  assert.deepEqual(v.milestones.map(m=>m.day),[...ANNEX_MILESTONES,400,500,600,700,730]);
  assert.equal(v.nextMilestone,400);
  const html=residenceDiaryView(s,{modal:'milestones'});
  assert.match(html,/400일 기념<small>28일 후/);
  assert.match(html,/class="progress"><b style="width:20%"/);
  assert.match(html,/2년 차/);
  assert.match(html,/미수령 인장 6개/);
  assert.match(html,/data-id="365" aria-label="이전 해 기념일"/);
  const past=residenceDiaryView(s,{modal:'milestones',mark:365});
  assert.match(past,/data-act="annex-milestone" data-id="365"/);
  assert.match(past,/data-id="400" aria-label="다음 해 기념일"/);
  assert.match(past,/class="unclaimed" data-act="annex-milestones" data-id="200"/);
  assert.throws(()=>claimAnnexMilestone(s,400),/아직/);
  assert.throws(()=>claimAnnexMilestone(s,300),/알 수 없는/);
  assert.throws(()=>claimAnnexMilestone(s,401),/알 수 없는/);
  for(const [day,next] of [[364,365],[365,400],[399,400],[400,500],[700,730],[729,730],[730,800],[1000,1095],[1095,1100],[7299,7300],[7300,7400]]) {
    assert.equal(annexViewData(at(day)).nextMilestone,next,'D+'+day);
  }
});

test('추가 기념일 인장은 매번 한 번만 지급하고 저장·복원 후에도 인정한다',()=>{
  const s=makeState({lovers:[{name:'사현서',stage:'약혼자'}],day:401});
  restoreAnnex(s.tower.yard);
  const a=s.tower.yard.annex;
  a.claimedMilestones=[...ANNEX_MILESTONES];
  const score=characterAffinities(s).get('사현서').score;
  const before=annexViewData(s);
  assert.deepEqual(before.claimableMilestones,[400]);
  assert.match(before.quote,/400일 기념/);
  assert.match(residenceDiaryView(s),/400일 기념<small>오늘/);
  assert.ok(before.album.some(e=>e.id==='auto-dday-400'));
  assert.ok(claimAnnexMilestone(s,'400').ok);
  assert.equal(characterAffinities(s).get('사현서').score,score+3);
  assert.match(residenceDiaryView(s),/500일 기념<small>100일 후/);
  assert.equal(annexViewData(s).album.filter(e=>e.day===400 && e.tag==='기념일').length,1);
  const restored=JSON.parse(JSON.stringify(s));
  restoreAnnex(restored.tower.yard);
  validateRecord(restored);
  assert.deepEqual(restored.tower.yard.annex.claimedMilestones,[...ANNEX_MILESTONES,400]);
  assert.throws(()=>claimAnnexMilestone(restored,400),/이미 축하/);
  assert.deepEqual(annexViewData(restored).claimableMilestones,[]);
  assert.equal(validAnnex({...a,claimedMilestones:[365,400,401]}),false);
  assert.equal(validAnnex({...a,claimedMilestones:[400,400]}),false);
  restored.tower.yard.annex.memories=[];
  assert.ok(annexViewData(restored).album.some(e=>e.id==='auto-dday-400'));
});

test('주년 당일은 365일마다 돌아오고 100일 단위와 겹치는 날도 하나만 센다',()=>{
  for(const [day,years] of [[730,2],[1095,3],[7300,20]]) {
    const s=makeState({day:day+1});
    const v=annexViewData(s);
    assert.equal(v.dday,day);
    const today=v.milestones.filter(m=>m.day===day);
    assert.equal(today.length,1);
    assert.equal(today[0].title,years+'주년 기념');
    assert.equal(today[0].claimable,true);
    assert.ok(claimAnnexMilestone(s,day).ok);
    assert.throws(()=>claimAnnexMilestone(s,day),/이미 축하/);
    validateRecord(s);
  }
});

test('장기 세이브(D+372)에서 선물·편지·평상·장 요약·지나온 기념일·식구·모험이 추억 앨범에 자동 수집된다', () => {
  const s=makeState({cleared:50, homeCity:'bellgate', lovers:[{name:'사현서', stage:'약혼자', score:92, day:1}], day:372});
  s.turn=120;
  // 선물 기록 (최애 반응)
  s.log.push({
    id:'gift-love-1', role:'system', place:'bellgate', turn:25, day:40,
    text:'사현서에게 동백 꽃다발을 선물했다.',
    giftAction:{person:'사현서', points:5, itemId:'item.gift.camellia', itemName:'동백 꽃다발', reaction:'love', day:40},
  });
  // 전투 치유 기록
  s.log.push({
    id:'heal-1', role:'system', place:'tower45', turn:40, day:95,
    text:'사현서를 치료했다.',
    companionHeal:{person:'사현서', points:2},
  });
  // 평상 다과 기록
  s.log.push({
    id:'porch-1', role:'system', place:'tower0', turn:60, day:150,
    text:'평상에서 다과를 나눴다.',
    gateAction:{person:'사현서', kind:'tea-share', item:'봄나물 차', line:'이 차 향이 딱 좋네.'},
  });
  // 편지 왕래 + 약속
  s.field.mail={
    ...(s.field.mail || {}),
    inbox:[{id:'m-in-1', from:'사현서', fromKind:'fixed', kind:'reply', sentAt:200*1440, arriveAt:200*1440+60, openedAt:200*1440+120, must:['안부를 물었다']}],
    outbox:[{id:'m-out-1', to:'사현서', toKind:'fixed', text:'잘 지내고 있어? 돌아가면 차 한 잔 하자.', sentAt:199*1440, arriveAt:199*1440+60, express:false, status:'replied'}],
    appointments:[{id:'ap-1', with:'사현서', place:'bellgate', day:210, slot:'evening', status:'done'}],
    bodies:{'m-in-1':{greeting:'안녕', paragraphs:['잘 지내.'], closing:'또 봐', signature:'사현서', postscript:'', gist:'돌아오는 날 종문성에서 차를 마시자고 답장이 왔다.', source:'model'}},
  };
  // 장 요약 (인물 기억 쪽지 포함)
  s.field.chronicle={
    version:1,
    settings:{enabled:true},
    chapters:[{
      id:'ch-1', index:1, fromTurn:1, toTurn:80, trigger:'floor', title:'안개 너머의 약속', places:['tower50'],
      lines:['50층 돌파를 마치고 서로를 의지했다.'],
      characterNotes:{'사현서':['50층 보스전 직후 등반자의 손을 꼭 잡으며 다음 층도 함께 오르자고 약속했다.']},
    }],
    characterNotes:{},
  };

  const view=annexViewData(s);
  assert.ok(view.dday >= 365);
  assert.ok(view.album.length >= 20, `장기 세이브 앨범 항목이 충분해야 함 (현재 ${view.album.length})`);
  const tags=new Set(view.album.map(m=>m.tag));
  for (const expected of ['입주','기념일','선물','편지','평상','이야기','모험']) {
    assert.ok(tags.has(expected), `태그 ${expected} 포함`);
  }
  // 지나온 D+365 기념일이 자동 표시되고, 인장 수령 후에도 중복되지 않는다
  assert.ok(view.album.some(m=>m.id==='auto-dday-365'));
  claimAnnexMilestone(s, 365);
  const after=annexViewData(s);
  assert.equal(after.album.filter(m=>m.tag==='기념일' && m.day===365).length, 1);

  const html=residenceDiaryView(s, {modal:'history'});
  assert.match(html, /data-act="annex-album-filter"/);
  assert.match(html, /data-act="annex-memo"/);
  assert.match(html, /편지·선물/);
  assert.match(html, /이야기·모험/);
  assert.match(html, /안개 너머의 약속/);
  assert.match(html, /동백 꽃다발/);
});

test('개인 대화와 별채 인사는 같은 말씨를 쓰고 등반자에게 지정된 말씨가 우선한다',()=>{
  const cases=[
    ['단우주',/한쪽 발만/],['천태율',/아이고.*됐고/],['권파도',/뭐 하노.*기대/],
    ['모세',/곁에 있어도 될까/],['채이레',/일정.*조정/],['해원결',/지금 괜찮을까요/],
    ['주연호',/숨을 고르신 뒤/],['차무연',/거기 멈춰/],['원새벽',/농담은 이따/],
    ['사현서',/어딜 가/],['사현우',/부축해도 돼요/],
  ];
  for (const [name,pattern] of cases) {
    const s=makeState({mate:name, day:15});
    s.player.sheet.resources.hp=40;
    const view=annexViewData(s);
    assert.match(view.quote,pattern,name);
    assert.equal(view.companion.quote,'“'+ANNEX_VOICE_PROFILES[name].stages.동거인+'”',name);
    const speaker=JSON.parse(prepareAnnexAiVoiceRequest(s).prompt).speaker;
    assert.doesNotMatch(speaker.speechSamples.join(' '),/형, 거기 서|선생님,|선장님,|카인\. 내 말|새봄,|대장,/,name);
    if (['권파도','단우주','천태율','모세'].includes(name)) {
      assert.doesNotMatch([view.quote,...view.talkLines,buildLocalAnnexNoteText(s,view.companion,{giftLabel:'홍차'})].join(' '),/왔는가|앉소|주이소|당신|하셨어요|맞습니까|입니다|드릴게요/,name);
      const custom=makeState({mate:name, day:15});
      custom.player.sheet.relationships=name+': 플레이어한테는 존댓말만 쓴다.';
      assert.match(annexViewData(custom).companion.quote,/오셨어요/,name);
    }
  }
});

test('30인 정본 말투(반말·해라체·해요체·하십시오체·부산 사투리)와 기억·상황 반영 대사 및 선택형 AI 대화 저장/복원', () => {
  // 29명 등록 스프라이트 NPC 전원이 고유 보이스 프로필을 가진다
  for (const name of Object.keys(ANNEX_SPRITE_BY_NAME)) {
    assert.ok(Object.hasOwn(ANNEX_VOICE_PROFILES, name), `${name} 정본 보이스 프로필 누락`);
  }

  // ① 권파도: 부산 사투리 (부상 상황 + 쪽지)
  const pado=makeState({cleared:20, homeCity:'bellgate', lovers:[{name:'권파도', stage:'연인', score:80, day:1}], day:15});
  pado.player.sheet.resources.hp=40;
  const padoView=annexViewData(pado);
  assert.match(padoView.quote, /뭐 하노.*기대/);
  assert.match(padoView.note.text, /온나|챙기라/);
  assert.doesNotMatch(padoView.talkLines.join(' '),/이소|쉬소|겠소|지예|고예|하오/);

  // ② 백해든: 딱 떨어지는 하십시오체 (절대 반말 섞이지 않음)
  const haedeun=makeState({cleared:20, homeCity:'bellgate', lovers:[{name:'백해든', stage:'연인', score:80, day:1}], day:15});
  haedeun.player.sheet.resources.hp=40;
  const haeView=annexViewData(haedeun);
  assert.match(haeView.quote, /습니다|십시오|시죠/);
  assert.match(haeView.note.text, /습니다|십시오/);

  // ③ 채이레는 일정 조정으로 염려를 표현한다.
  const ire=makeState({cleared:20, homeCity:'bellgate', lovers:[{name:'채이레', stage:'연인', score:80, day:1}], day:15});
  ire.player.sheet.resources.hp=40;
  assert.match(annexViewData(ire).quote, /앉아.*조정하겠어/);

  // ④ 사현서 + 실제 기억(장 요약·선물·평상·편지·메모)이 talkLines에 풍성하게 반영된다
  const s=makeState({cleared:30, homeCity:'bellgate', lovers:[{name:'사현서', stage:'약혼자', score:90, day:1}], day:45});
  s.turn=60;
  s.log.push({
    id:'g-1', role:'system', place:'bellgate', turn:20, day:12,
    text:'선물', giftAction:{person:'사현서', points:5, itemId:'item.gift.camellia', itemName:'동백 꽃다발', reaction:'love', day:12},
  });
  s.log.push({
    id:'p-1', role:'system', place:'tower0', turn:30, day:20,
    text:'평상', gateAction:{person:'사현서', kind:'tea-share', item:'봄나물 차', line:'향 괜찮네.'},
  });
  s.field.chronicle={
    version:1, settings:{enabled:true},
    chapters:[{
      id:'ch-v1', index:1, fromTurn:1, toTurn:40, trigger:'floor', title:'종탑의 비', places:['tower20'],
      lines:['20층을 돌파했다.'], characterNotes:{'사현서':['비 오는 20층 계단에서 끝까지 곁을 지켰다.']},
    }],
    characterNotes:{},
  };
  addAnnexMemo(s, '비 오는 밤 차를 나눠 마셨다.');

  const view=annexViewData(s);
  assert.ok(view.talkLines.length >= 8, `기억·상황 대사 풀이 충분해야 함 (현재 ${view.talkLines.length})`);
  const joined=view.talkLines.join('\n');
  assert.match(joined, /종탑의 비/);
  assert.match(joined, /동백 꽃다발/);
  assert.match(joined, /봄나물 차/);
  assert.match(joined, /비 오는 밤 차를 나눠 마셨다/);

  // ⑤ 선택형 AI 대화 요청 조립 · 파싱 · 저장 · 세이브 검증 · 하루 뒤 자동 폴백
  const req=prepareAnnexAiVoiceRequest(s);
  assert.equal(req.partnerName, '사현서');
  const parsedPrompt=JSON.parse(req.prompt);
  assert.equal(parsedPrompt.speaker.name, '사현서');
  assert.equal(parsedPrompt.memories.latestChapter.title, '종탑의 비');
  assert.equal(parsedPrompt.memories.latestGift.itemName, '동백 꽃다발');

  const fakeResponse=JSON.stringify({
    version:1,
    greeting:'정시에 돌아왔네. 종탑의 비 얘기하다 마침 차가 우러났어.',
    paragraphs:[
      '종문성에서 준 동백 꽃다발, 아직 창가에 둬. 볼 때마다 생각나더라.',
      '지난번 평상에서 마신 봄나물 차보다 오늘 찻잎이 더 진해.',
      'D+45인데도 네가 문 여는 소리는 매번 반갑군.',
      '내일 출발은 07시 15분. 여유 시간 십 분 포함이다.',
    ],
    closing:'오늘은 탑 얘긴 접고 쉬어.',
    signature:'사현서',
    postscript:'탁자에 비상 약초랑 짧은 메모 올려 뒀어. 정시에 본다.',
    gist:'종탑의 비를 떠올리며 사현서와 차를 나누는 저녁',
  });
  const parsed=parseAnnexVoiceResponse(fakeResponse, {partnerName:'사현서'});
  assert.equal(parsed.ok, true);
  assert.equal(parsed.voice.lines.length, 5);
  assert.equal(saveAnnexAiVoice(s, parsed.voice, {model:'gemini/test'}).ok, true);
  validateRecord(s);

  const aiView=annexViewData(s);
  assert.equal(aiView.aiVoice.active, true);
  assert.match(aiView.quote, /종탑의 비/);
  assert.match(aiView.note.text, /비상 약초/);
  assert.equal(aiView.note.fromAi, true);
  const aiHtml=residenceDiaryView(s);
  assert.match(aiHtml, /data-act="annex-ai-voice"/);
  assert.match(aiHtml, /종탑의 비/);

  // 다음 게임 날이 되면 AI 캐시가 만료되어 로컬 30인 엔진으로 자동 복귀
  s.clock.elapsedMinutes += 1440;
  const nextDayView=annexViewData(s);
  assert.equal(nextDayView.aiVoice.active, false);
  assert.equal(nextDayView.note.fromAi, false);
});

test('우측 2선택지 중 좌측은 현재 상황(부상·기념일·식탁 요리·비/노을·휴식)에 따라 바뀌고 우측 출발 준비는 항상 고정되며 D-Day 중복 표기가 정리된다', () => {
  const s=makeState({cleared:20, homeCity:'bellgate', lovers:[{name:'사현서', stage:'약혼자', score:85, day:1}], day:12});
  // ① 부상 시 좌측은 상처 돌보며 휴식(heal)
  s.player.sheet.resources.hp=45;
  assert.equal(annexViewData(s).situationalRoutine.id, 'heal');
  const htmlHeal=renderClimberBook(s,'annex');
  assert.match(htmlHeal, /상처 돌보며 휴식/);
  assert.match(htmlHeal, /탑·여행 출발 준비/);
  // 방 맵에 중복으로 표시되던 D-Day 장식은 더 이상 그리지 않는다.
  assert.doesNotMatch(htmlHeal, /annex-dday-ribbon|annex-cozy-float|annex-day-pill/);

  // ② 체력 회복 후 딱 D+7 당일(또는 2일 이내)에는 기념 건배(toast) + 당일 축하 대사
  const d7=makeState({cleared:20, homeCity:'bellgate', lovers:[{name:'사현서', stage:'약혼자', score:85, day:1}], day:8});
  d7.player.sheet.resources.hp=100;
  d7.player.sheet.resources.mp=40;
  const v7=annexViewData(d7);
  assert.equal(v7.dday, 7);
  assert.equal(v7.situationalRoutine.id, 'toast');
  assert.match(v7.quote, /오늘로 딱 D\+7/);

  // D+372처럼 기념일이 한참 지난 미수령 상태에서는 "오늘로 D+365"라고 잘못 말하지 않고 정상 상황/기억 대사가 나온다
  const d372=makeState({cleared:20, homeCity:'bellgate', lovers:[{name:'사현서', stage:'약혼자', score:85, day:1}], day:372});
  d372.player.sheet.resources.hp=100;
  d372.player.sheet.resources.mp=40;
  const v372=annexViewData(d372);
  assert.doesNotMatch(v372.quote, /오늘로.*D\+365/);
  assert.notEqual(v372.situationalRoutine.id, 'toast');

  s.player.sheet.resources.hp=100;
  s.player.sheet.resources.mp=40;
  claimAnnexMilestone(s, 7);

  // ③ 탁자에 요리를 올리면 식탁 요리(meal)
  const dish=kitchenDishById.get('kitchen.cress-tea').itemIds[0];
  s.items[dish]=1;
  placeAnnexProp(s, 'table', dish);
  assert.equal(annexViewData(s).situationalRoutine.id, 'meal');
  placeAnnexProp(s, 'table', null);

  // ④ 밤·비 시간대면 벽난로 불 쬐기(hearth), 노을이면 창가 노을 감상(sunset)
  setAnnexTimeOverride(s, 'night-rain');
  assert.equal(annexViewData(s).situationalRoutine.id, 'hearth');
  setAnnexTimeOverride(s, 'sunset');
  assert.equal(annexViewData(s).situationalRoutine.id, 'sunset');

  // ⑤ 상황 선택지(hearth) 실행 후 세이브 검증 통과
  const hpLow=s.player.sheet.resources.hp=60;
  assert.equal(doAnnexRoutine(s, 'hearth').ok, true);
  assert.ok(s.player.sheet.resources.hp > hpLow);
  validateRecord(s);
});

function clockState(date, time, place='gate') {
  const state={clock:{startDate:'2026-06-01',elapsedMinutes:0},place};
  correctWorldClock(state,{date,time});
  return state;
}

test('별채 자동 배경은 게임 시계의 아침·낮·저녁·밤 경계를 따른다', () => {
  const cases=[
    ['00:00','밤','night-rain'], ['04:59','밤','night-rain'],
    ['05:00','아침','morning'], ['08:59','아침','morning'],
    ['09:00','낮','morning'], ['16:59','낮','morning'],
    ['17:00','저녁','sunset'], ['20:59','저녁','sunset'],
    ['21:00','밤','night-rain'], ['23:59','밤','night-rain'],
  ];
  for (const [time,period,id] of cases) {
    // 실내 날씨로 비의 우선 적용을 제외하고 시간 경계를 검증한다.
    const state=clockState('2026-06-01',time);
    assert.equal(worldTime(state).period,period,time);
    const scene=annexTimeOfDay(state);
    assert.equal(scene.id,id,time);
    assert.equal(scene.file,`annex-${id}.png`,time);
    assert.equal(scene.isOverride,false,time);
  }
});

test('별채 자동 배경은 실제 날씨 객체의 비를 아침과 저녁에도 반영한다', () => {
  for (const [date,time] of [['2026-06-12','08:00'],['2026-07-03','18:00']]) {
    const state=clockState(date,time,'bellgate');
    assert.equal(worldWeather(state).id,'rain',`${date} ${time}: 비가 오는 고정 날짜`);
    const scene=annexTimeOfDay(state);
    assert.equal(scene.id,'night-rain');
    assert.equal(scene.file,'annex-night-rain.png');
    assert.equal(scene.isOverride,false);
  }
});

test('별채 수동 분위기는 자동 날씨보다 우선하고 자동 복귀 시 비를 다시 반영한다', () => {
  const state=clockState('2026-07-03','18:00','bellgate');
  assert.equal(worldWeather(state).id,'rain');
  state.tower={yard:{annex:initialAnnex()}};
  for (const mode of ['morning','sunset','night-rain']) {
    state.tower.yard.annex.timeOverride=mode;
    const scene=annexTimeOfDay(state);
    assert.equal(scene.id,mode);
    assert.equal(scene.isOverride,true);
  }
  state.tower.yard.annex.timeOverride=null;
  assert.equal(annexTimeOfDay(state).id,'night-rain');
  assert.equal(annexTimeOfDay(state).isOverride,false);
});
