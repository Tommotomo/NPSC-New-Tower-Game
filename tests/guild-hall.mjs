import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {test} from 'node:test';
import {createGame, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {changeParty} from '../dist/game/party.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {effectiveStat} from '../dist/game/stat-growth.js';
import {LAB_PROJECTS} from '../dist/game/lab-data.js';
import {gazetteIssue, publishedIssues} from '../dist/game/guild-gazette.js';
import {
  applyUniformLookbook, clearPartyUniform, dressNpcZone, getExpeditionZonePolicy,
  npcZoneLook, playerZoneLook, recordLookbook, setExpeditionZonePolicy, wearZoneLook,
} from '../dist/game/wardrobe-zones.js';
import {wardrobeDungeonPerk} from '../dist/game/wardrobe-state.js';
import {
  effectiveGuildContext, guildClubCodexView, guildHallPropsView, guildLoungeCast,
  guildMeritView, guildNavSummary, guildRosterRadar, recordPairBanterSeen,
} from '../dist/game/guild-hall.js';
import {simulateGuildDummyRound} from '../dist/game/guild-dummy-sim.js';
import {guildWindowView} from '../dist/ui/guild.js';
import {GUILD_MAP_SPECS, guildMapGeo} from '../dist/ui/guild-people.js';
import {d3Left} from '../dist/ui/views.js';

const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const op = (s, params) => {
  const text = performFieldAction(s, {...params, expectedRevision:s.field.revision});
  validateRecord(s);
  return text;
};

function climber(highest = 20) {
  const s = createGame({name:'회관 시험', sheet:{level:'25', resources:{hp:120, maxHp:120, mp:80, maxMp:80}}});
  setLocation(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  s.tower.exploredFloors = Array.from({length:highest + 1}, (_, i) => i);
  s.tower.clearedFloors = Array.from({length:highest + 1}, (_, i) => i);
  s.tower.observedFloors = Array.from({length:highest}, (_, i) => i + 1);
  s.tower.hornObserved = true;
  s.tower.highestFloor = highest;
  for (let i = 1; i <= highest; i++) {
    for (const list of [s.visited, s.discovered]) if (!list.includes('tower' + i)) list.push('tower' + i);
  }
  s.field.coins = 500;
  validateRecord(s);
  return s;
}

function addTrust(s, person, points = 85) {
  s.log.push({id:crypto.randomUUID(), role:'system', text:'', place:s.place, turn:s.turn, affinityShift:[{person, points}]});
}

test('프롤로그(1층 공략 전)부터 좌측 길드 대메뉴와 4개 탭·4종 맵 자산이 모두 열려 있다', () => {
  for (const file of ['hall-lounge.png', 'hall-board.png', 'hall-training.png', 'hall-press.png']) {
    assert.ok(existsSync(new URL('../dist/assets/guild/' + file, import.meta.url)), file);
  }
  const fresh = createGame({name:'초보 등반자'});
  assert.equal(fresh.place, 'bellgate');
  const mainHtml = d3Left(fresh, {yard:false});
  assert.match(mainHtml, /data-menu-group="guild"/u);
  for (const tab of ['lounge', 'board', 'training', 'press']) {
    assert.match(mainHtml, new RegExp(`data-act="open-panel" data-id="guild" data-guild-tab="${tab}"`, 'u'));
    const win = guildWindowView(fresh, {tab});
    assert.doesNotMatch(win, /class="guild-window is-away"/u);
    assert.match(win, new RegExp(`data-guild-stage="${tab}"`, 'u'));
  }
});

test('길드 4개 맵(552×336)의 모든 앵커·브리핑 자리·손질 자리는 바닥 안에 있고 우회 경로가 가구를 가로지르지 않는다', () => {
  const crosses = (a, b, [x0, y0, x1, y1]) => {
    let t0 = 0, t1 = 1;
    const dx = b.x - a.x, dy = b.y - a.y;
    for (const [p, q] of [[-dx, a.x - x0], [dx, x1 - a.x], [-dy, a.y - y0], [dy, y1 - a.y]]) {
      if (!p) { if (q <= 0) return false; continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
      else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return t0 < t1;
  };

  for (const [tab, spec] of Object.entries(GUILD_MAP_SPECS)) {
    const geo = guildMapGeo(tab);
    const points = [
      ...geo.anchors,
      ...spec.spots.map(s => s.stand),
      ...Object.values(spec.namedSpots || {}).map(s => ({x:s.x, y:s.y})),
    ];
    for (const pt of points) {
      assert.ok(geo.inside(pt), `${tab} point (${pt.x},${pt.y}) must be inside walkable floor`);
    }
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const chain = [points[i], ...geo.path(points[i], points[j])];
        for (let k = 0; k < chain.length - 1; k++) {
          for (const box of spec.blocks) {
            assert.equal(crosses(chain[k], chain[k + 1], box), false,
              `${tab} path (${chain[k].x},${chain[k].y})->(${chain[k + 1].x},${chain[k + 1].y}) crossed block ${box}`);
          }
        }
      }
    }
  }
});

test('의상실 guild 영역·파티 유니폼 룩북·원정 겸용 정책 상수가 저장 변형 없이 동작한다', () => {
  const s = climber(20);
  // 연구 과제 5건 완료로 'alchemy-smock'(청록 연금 덧옷, 던전 문지방 보조) 해금 + 기본 차림 'royal-academy'
  s.tower.yard.lab.done = LAB_PROJECTS.slice(0, 5).map(p => p.id);
  addTrust(s, '단우주', 85);
  addTrust(s, '강서하', 85);
  addTrust(s, '남라온', 40); // 신뢰 80 미만
  changeParty(s, 'join', '단우주');
  changeParty(s, 'join', '강서하');
  changeParty(s, 'join', '남라온');

  // 동거인이 아닌 동료도 'guild' 차림은 지정할 수 있고 'house'는 막힌다.
  assert.throws(() => dressNpcZone(s, '단우주', 'house', {top:'royal-academy', bottom:'royal-academy', hat:'royal-academy'}), /동거인/);
  dressNpcZone(s, '단우주', 'guild', {top:'royal-academy', bottom:'royal-academy', hat:'royal-academy'});
  assert.equal(npcZoneLook(s, '단우주', 'guild').top, 'royal-academy');

  // 내 'guild' 영역에 alchemy-smock 착용 -> 기본 정책('guild')에서는 원정 효과에 반영되고 'other'로 바꾸면 분리된다.
  wearZoneLook(s, 'guild', {hat:'alchemy-smock', top:'alchemy-smock', bottom:'alchemy-smock', dye:{hat:'#2e7373', top:'#2e7373', bottom:null}, hatOff:false});
  assert.equal(getExpeditionZonePolicy(), 'guild');
  assert.ok(wardrobeDungeonPerk(s), '겸용 정책일 때 guild 차림의 던전 보조가 적용된다');
  try {
    setExpeditionZonePolicy('other');
    assert.equal(wardrobeDungeonPerk(s), null, '분리 정책으로 바꾸면 저장 변경 없이 원정 효과가 분리된다');
    validateRecord(s);
  } finally {
    setExpeditionZonePolicy('guild');
  }

  // 코디 룩북 저장 및 파티 전원 일괄 유니폼 착용(신뢰 80 미만 남라온은 자동 건너뜀)
  recordLookbook(s, 0, {name:'푸른 연금 제복'});
  const msg = applyUniformLookbook(s, 0);
  assert.match(msg, /나 · 단우주 · 강서하/);
  assert.match(msg, /남라온은 신뢰 80 미만/);
  assert.equal(npcZoneLook(s, '강서하', 'guild').top, 'alchemy-smock');
  assert.equal(npcZoneLook(s, '강서하', 'guild').dye.top, '#2e7373');
  assert.equal(npcZoneLook(s, '남라온', 'guild'), null);
  validateRecord(s);
  assert.equal(reload(s).tower.yard.wardrobe.lookbooks[0].name, '푸른 연금 제복');

  clearPartyUniform(s);
  assert.equal(playerZoneLook(s, 'guild').follows, true);
  assert.equal(npcZoneLook(s, '강서하', 'guild'), null);
  validateRecord(s);
});

test('전서구 횃대: 지부 없는 마을에서 공략 수당·행선지 장부를 원격 처리하되 탑 안에서는 막힌다', () => {
  const s = climber(25);
  // 은패(공적 60점+) 조건을 위해 4개 지부 도장을 받는다 (4 * 15 = 60점)
  for (const [place, id] of [['tower0', 'hq'], ['bellgate', 'bellgate'], ['redforge', 'redforge'], ['sailport', 'sailport']]) {
    setLocation(s, place);
    op(s, {type:'guild-register', id});
  }
  assert.equal(guildMeritView(s).rank.id, 'silver');

  // 지부가 없는 사과울(orchardfold)로 이동
  setLocation(s, 'orchardfold');
  assert.equal(effectiveGuildContext(s).remote, true);
  assert.equal(effectiveGuildContext(s).pigeon, false);
  assert.throws(() => op(s, {type:'guild-stipend', id:'claim'}), /길드 지점 창구에서만/);

  // 휴게실 설비 「전서구 횃대」 구입 후에는 사과울에서도 수당 정산과 행선지 기재가 된다
  op(s, {type:'guild-prop-buy', id:'pigeon-perch'});
  assert.equal(effectiveGuildContext(s).pigeon, true);
  const stipendText = op(s, {type:'guild-stipend', id:'claim'});
  assert.match(stipendText, /공략 수당을 세어 내준다/);
  op(s, {type:'guild-route', id:'tower10', choice:'tomorrow'});
  assert.equal(s.field.guild.route.to, 'tower10');

  // 그러나 실물 전리품 수매는 여전히 현장 지부 창구에서만 가능하다
  assert.throws(() => op(s, {type:'guild-purchase', id:'loot.Z01.1', choice:'1'}), /길드 지점 창구에서만/);

  // 탑 내부(5층)에 들어가면 전서구 횃대가 있어도 원격 정산·정비가 차단된다
  s.tower.clearedFloors.push(26);
  setLocation(s, 'tower5');
  assert.equal(effectiveGuildContext(s).readOnly, true);
  assert.throws(() => op(s, {type:'guild-stipend', id:'claim'}), /길드 지점 창구에서만/);
});

test('다과 초대 · 소모임 드레스코드 만담 · 회보 「휴게실 동정」 조건부 칼럼 · 액자 저장 및 능력치 무변동 검증', () => {
  const s = climber(20);
  const strBefore = effectiveStat(s, 'STR');
  const intBefore = effectiveStat(s, 'INT');

  // 태사랑·연혜성 신뢰 85 부여 후 개화기 산책복('promenade-hakama')을 길드 차림으로 입히고, 위새봄을 다과로 초대
  addTrust(s, '태사랑', 85);
  addTrust(s, '연혜성', 85);
  addTrust(s, '위새봄', 85);
  dressNpcZone(s, '태사랑', 'guild', {hat:'promenade-hakama', top:'promenade-hakama', bottom:'promenade-hakama'});
  dressNpcZone(s, '연혜성', 'guild', {hat:'promenade-hakama', top:'promenade-hakama', bottom:'promenade-hakama'});

  op(s, {type:'guild-prop-buy', id:'tea-samovar'});
  op(s, {type:'guild-invite', id:'위새봄'}); // 네갈래 단골 위새봄이 초대로 본부 휴게실에 합류

  const castNames = guildLoungeCast(s).npcs.map(n => n.name);
  assert.ok(castNames.includes('위새봄'));
  assert.ok(castNames.includes('태사랑') && castNames.includes('연혜성'));

  const codexBefore = guildClubCodexView(s);
  const teaClub = codexBefore.clubs.find(c => c.id === 'tea-club');
  assert.equal(teaClub.readyNow, true);

  op(s, {type:'guild-club-claim', id:'tea-club'});
  assert.equal(guildClubCodexView(s).unlockedCount, 1);

  // 벽걸이 스냅샷 액자 레시피 저장 & 복원 검증
  op(s, {
    type:'guild-frame-save',
    id:'0',
    form:{
      title:'편집국 다과회',
      backdrop:'guild-lounge',
      actors:[
        {who:'', x:250, y:230, dir:0, anim:'idle', frame:0},
        {who:'태사랑', x:290, y:230, dir:6, anim:'act', frame:1},
      ],
    },
  });
  recordPairBanterSeen(s, 'yeonhyeseong-taesarang');
  validateRecord(s);
  const restored = reload(s);
  assert.equal(restored.field.guild.hall.frames[0].title, '편집국 다과회');
  assert.ok(restored.field.guild.hall.seenBanters.includes('yeonhyeseong-taesarang'));

  // 열흘 뒤 발행된 회보에 조건부 칼럼 「휴게실 동정」이 추가된다
  advanceWorldClock(s, 11 * 1440);
  const issue = gazetteIssue(s, publishedIssues(s)[0]);
  const loungeCol = issue.columns.find(c => c.id === 'lounge');
  assert.ok(loungeCol, '소모임 또는 액자 기록이 있으면 휴게실 동정 칼럼이 실린다');
  assert.equal(loungeCol.name, '휴게실 동정');
  assert.match(loungeCol.lines.join(' '), /다도·중재반/);
  assert.match(loungeCol.lines.join(' '), /편집국 다과회/);

  // 훈련장 목인 1합 모의전은 0턴·시간 무소모이며, 어떤 길드 회관 요소도 전투 스탯을 부풀리지 않는다
  const turnBefore = s.turn;
  const minBefore = s.clock.elapsedMinutes;
  changeParty(s, 'join', '사현서');
  changeParty(s, 'join', '사현우');
  const sim = simulateGuildDummyRound(s);
  assert.ok(sim.totalDamage > 0);
  assert.ok(sim.activeCombos.some(c => c.id === 'thermal-shock'), '사현서+사현우 합동 기술(열충격)이 감지된다');
  assert.equal(s.turn, turnBefore);
  assert.equal(s.clock.elapsedMinutes, minBefore);
  assert.equal(effectiveStat(s, 'STR'), strBefore);
  assert.equal(effectiveStat(s, 'INT'), intBefore);
  assert.ok(guildRosterRadar(s).length === 27);
  assert.ok(guildNavSummary(s).total >= 0);
  assert.ok(guildHallPropsView(s).length === 5);
});

test('맵 핫스팟(.kx-spot) · 디자인 시스템 하위 탭(L2 panel 통일) · 필터 칩 그룹 · 버튼 좌우 정렬 · 비커플 가드 검증', async () => {
  const {withWardrobeSheet} = await import('../dist/ui/wardrobe-render.js');
  const {setHousemate, yardCast} = await import('../dist/game/yard.js');
  const s = climber(20);
  addTrust(s, '단우주', 85);
  recordLookbook(s, 0, {name:'제1제복'});
  op(s, {
    type:'guild-frame-save',
    id:'0',
    form:{title:'출정 기념', backdrop:'guild-lounge', actors:[{who:'', x:260, y:230, dir:0, anim:'idle', frame:0}]},
  });

  // 4개 탭 모두 뒤뜰·안채와 동일한 .cat-nest > .cat-nest-scroll > .guild-stage 및 .kx-spot > .kx-floor + .cat-nest-note 구조를 갖추고 L2 모달 탭에 로마숫자를 쓰지 않는다.
  for (const tab of ['lounge', 'board', 'training', 'press']) {
    const html = guildWindowView(s, {tab, selectedWho:'단우주'});
    assert.match(html, /class="cat-nest guild-stage-wrap"/u, `${tab} map frame wrapper`);
    assert.match(html, /class="cat-nest-scroll"/u, `${tab} map scroll container`);
    assert.match(html, /class="ds-hotspot guild-map-spot"[^>]*aria-pressed="true"/u, `${tab} active hotspot`);
    assert.match(html, /class="ds-hotspot__label"/u, `${tab} floor badge`);
    assert.match(html, /구역을 눌러 이동/u, `${tab} map note`);
    assert.doesNotMatch(html, /ds-tab__num/u, `${tab} L2 modal tabs forbid Roman numerals`);
  }

  // 뷰 전환 하위 탭(휴게실·훈련장·회보실)은 뒤뜰·안채와 동일한 L2 .ds-tabs--panel, 목록 필터(게시판·동향판)는 .ds-chip-group(tablist 아님)
  const loungeParty = guildWindowView(s, {tab:'lounge', loungeSub:'party', selectedWho:'단우주'});
  assert.match(loungeParty, /class="ds-tabs ds-tabs--panel guild-sub-tabs"/u);
  assert.ok(loungeParty.indexOf('의상실 거울로 부르기') < loungeParty.indexOf('동행 합류'), '보조 버튼이 왼쪽, 주 행동 버튼이 오른쪽');
  assert.ok(loungeParty.indexOf('>비우기<') < loungeParty.indexOf('>덮어쓰기<') && loungeParty.indexOf('>덮어쓰기<') < loungeParty.indexOf('>파티 유니폼 입히기<'), '룩북 버튼 좌(보조/비우기) -> 우(주 행동)');

  const loungeStudio = guildWindowView(s, {tab:'lounge', loungeSub:'studio'});
  assert.ok(loungeStudio.indexOf('이 액자 내리기') < loungeStudio.indexOf('1번 벽 액자에 걸기'), '사진관 하단 보조(내리기) 왼쪽, 주 행동(걸기) 오른쪽');
  assert.match(loungeStudio, /data-guild-photo-canvas/u, '사진관 1:1 정배율 클릭 배치 화폭');
  assert.match(loungeStudio, /class="guild-photo-inspector"/u, '선택 인물 전용 2줄 편집기');

  // 동향판 검색·페이지네이션·선택 행 강조 검증
  const loungeRadar = guildWindowView(s, {tab:'lounge', loungeSub:'radar', selectedWho:'단우주'});
  assert.match(loungeRadar, /data-guild-radar-search/u);
  assert.match(loungeRadar, /class="ds-pagination guild-pager"/u);
  assert.match(loungeRadar, /class="guild-radar-card is-selected/u);

  // 게시판: 상단 집중 양피지 -> 분류 칩 바 -> 독립 스크롤 목록 순으로 배치되고 단골 줄 중복이 없다
  const boardHtml = guildWindowView(s, {tab:'board'});
  assert.match(boardHtml, /class="ds-chip-group guild-filter-bar" role="group"/u);
  assert.doesNotMatch(boardHtml, /class="guild-regulars"/u);
  assert.ok(boardHtml.indexOf('class="guild-detail guild-parch"') < boardHtml.indexOf('class="ds-chip-group guild-filter-bar"'), '상단 인스펙터가 필터·목록 위에 고정');
  assert.ok(boardHtml.indexOf('class="ds-chip-group guild-filter-bar"') < boardHtml.indexOf('class="guild-list"'), '필터 바가 목록 바로 위에 위치');

  // 훈련장: 상단 모의전 카드 -> L2 패널 하위 탭 통일 위계, 수련 .ds-kv, 비급 도감 정적 커서 + 페이지네이션
  changeParty(s, 'join', '단우주');
  const trainGrowth = guildWindowView(s, {tab:'training', trainingSub:'growth'});
  assert.ok(trainGrowth.indexOf('aria-label="목인 1합 모의전 결과"') < trainGrowth.indexOf('aria-label="훈련장 세부 갈피"'), '훈련장도 상단 집중 카드가 L2 서브탭 위에 위치');
  assert.match(trainGrowth, /class="ds-kv ds-kv--grid-3 guild-stat-kv"/u);
  const trainCodex = guildWindowView(s, {tab:'training', trainingSub:'codex'});
  assert.match(trainCodex, /class="guild-radar-who is-static"/u);
  assert.match(trainCodex, /class="ds-pagination guild-pager"/u);

  // 회보실: 장부에는 중복 명단(구한 사람)을 두지 않고 귀환록·승급으로 일원화, 회보는 단일 툴바 사용
  const pressLedger = guildWindowView(s, {tab:'press', pressSub:'ledger'});
  assert.doesNotMatch(pressLedger, /구한 사람/u);
  const pressChronicle = guildWindowView(s, {tab:'press', pressSub:'chronicle'});
  assert.match(pressChronicle, /돌아온 사람들/u);
  advanceWorldClock(s, 11 * 1440);
  const pressGazette = guildWindowView(s, {tab:'press', pressSub:'gazette'});
  assert.match(pressGazette, /class="guild-gazette-toolbar"/u);
  assert.doesNotMatch(pressGazette, /class="ds-segmented ds-segmented--sm guild-seg"/u);

  // 비연인 동거인은 romantic=false로 판정되어 뒤뜰·안채 맵에서 커플 상호작용을 하지 않는다.
  s.player.yardSprite = 'https://example.com/me.png';
  setHousemate(s, '단우주');
  assert.equal(withWardrobeSheet(s, yardCast(s), 'cat').romantic, false);
  s.log.push({id:crypto.randomUUID(), role:'system', text:'', place:s.place, turn:s.turn, rpChange:{person:'단우주', field:'relationship', value:'연인'}});
  const sRomantic = reload(s);
  assert.equal(withWardrobeSheet(sRomantic, yardCast(sRomantic), 'cat').romantic, true);
});

test('회관 다듬기: 지도 메뉴 공통 틀 안에서 알림 줄 DS 표기 · 지도 아래 띠 · 훈련장 타격 막대 · 회보실 등급 카드', () => {
  const s = climber(20);
  // 알림 줄: 읽기 정보는 ds-kv--inline, 이동은 보조 버튼, 받을 수당이 있으면 점 표시
  const lounge = guildWindowView(s, {tab:'lounge'});
  assert.match(lounge, /class="ds-kv ds-kv--inline guild-onestop-kv"/u);
  assert.match(lounge, /class="ds-btn ds-btn--secondary ds-btn--sm guild-onestop-btn"/u);
  assert.match(lounge, /ds-badge--dot[^>]*aria-label="받을 공략 수당이 있다"/u);
  assert.doesNotMatch(lounge, /guild-onestop-chip/u);
  assert.match(lounge, /class="ds-chip ds-chip--sm guild-cast-chip"/u, '휴게실 체류 이름표는 DS 칩');

  const training = guildWindowView(s, {tab:'training'});
  const left = training.slice(training.indexOf('class="guild-left-col"'), training.indexOf('class="guild-right-col"'));
  assert.match(left, /<b>파티 역할<\/b>/u, '파티 역할은 지도 아래 띠');
  assert.match(left, /class="ds-kv ds-kv--grid-2 guild-role-kv"/u);
  const right = training.slice(training.indexOf('class="guild-right-col"'));
  assert.ok(right.indexOf('1라운드 예상 합산 화력') < right.indexOf('guild-sub-tabs'), '모의전 결과는 오른쪽 위 양피지 카드(공통 틀)');
  assert.match(right, /class="ds-progress ds-progress--sm guild-sim-bar"/u);

  const press = guildWindowView(s, {tab:'press'});
  const pressRight = press.slice(press.indexOf('class="guild-right-col"'));
  assert.ok(pressRight.indexOf('등반패 승급') < pressRight.indexOf('guild-sub-tabs'), '회보실도 오른쪽 위 양피지 카드로 시작');
  assert.match(pressRight, /role="progressbar" aria-label="등반패 승급 진행"/u);
  assert.match(press.slice(press.indexOf('class="guild-left-col"'), press.indexOf('class="guild-right-col"')), /<b>정기 회보<\/b>/u);
  assert.doesNotMatch(press, /guild-ledger-right" data-surface="parchment"/u, '장부 아래 귀환 기록은 양피지가 아닌 일반 구역');
});
