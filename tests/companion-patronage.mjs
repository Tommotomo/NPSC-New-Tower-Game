import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {
  COMPANION_PATRONAGE_DATA,
  PATRONAGE_KEEPSAKE_ITEMS,
  PATRONAGE_NAMES,
  PATRONAGE_PRICES,
  PROJECT_MIN_SCORES,
  PROJECT_TIER_MULTIPLIERS,
  patronAlbumItemId,
  patronDecorItemId,
  patronProjectItemId,
  validPatronage,
} from '../dist/game/companion-patronage-data.js';
import {
  patronageDeclaration,
  patronagePromptContext,
  patronageRefundAmount,
  patronageSouvenirs,
  patronageStatus,
  recentPatronageContext,
  startPatronageScene,
} from '../dist/game/companion-patronage.js';
import {fieldBagCount, fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {advanceScene, buildSceneRequest, finishScene, travelFromDeclaration} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {companionHealth} from '../dist/game/party-health.js';
import {npcProgress} from '../dist/game/npc-progression.js';
import {buildSceneInstructions} from '../dist/game/scene-instructions.js';
import {renderClimberBook} from '../dist/ui/climber-book.js';
import {companionPatronageBlock} from '../dist/ui/companion-patronage.js';
import {buildRelationEntries, relationRowHTML} from '../dist/ui/status-notebook.js';
import {statusData} from '../dist/ui/status-data.js';

const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));

function setTrust(state, scores) {
  state.affinityCheckpoint = {throughTurn: state.turn, scores: {...scores}};
  state.career.relationshipTrust = {
    version: 1,
    throughTurn: state.turn,
    anchorId: state.log.at(-1)?.id ?? null,
    baselines: Object.entries(scores).map(([name, score]) => ({name, trust: Math.max(0, Math.min(100, score))})),
  };
}

function cmd(state, payload) {
  return performFieldAction(state, {expectedRevision: state.field.revision, ...payload});
}

function makeState() {
  const state = createGame({name: '여울'}, {firstMeeting: '사현서', travelTogether: true});
  changeParty(state, 'join', '남라온');
  changeParty(state, 'join', '해원결');
  state.field.coins = 50000;
  setTrust(state, {'사현서': 92, '남라온': 68, '해원결': 46, '연혜성': 75});
  return state;
}

test('28명 고정 인물 전원 고유 생활 애장품·숙원 프로젝트 데이터 무결성 검증', () => {
  const canonNames = castCanon.map(p => p.name);
  assert.equal(PATRONAGE_NAMES.length, 28);
  assert.deepEqual([...PATRONAGE_NAMES].sort(), [...canonNames].sort());

  const projectIds = new Set();
  for (const name of canonNames) {
    const spec = COMPANION_PATRONAGE_DATA[name];
    assert.ok(spec, `${name} 데이터 누락`);
    assert.equal(spec.keepsake.tiers.length, 3, `${name} 애장품 3단계 누락`);
    assert.equal(spec.keepsake.quotes.length, 3, `${name} 애장품 대사 3종 누락`);
    assert.ok(spec.keepsake.decorName && spec.keepsake.prompt);
    assert.ok(spec.project.id && !projectIds.has(spec.project.id), `${name} 숙원 ID 중복`);
    projectIds.add(spec.project.id);
    assert.equal(spec.project.tiers.length, 3, `${name} 숙원 3단계 이름 누락`);
    assert.equal(spec.project.quotes.length, 3, `${name} 숙원 3단계 대사 누락`);
    assert.equal(spec.project.tierCosts.length, 3, `${name} 숙원 3단계 비용 누락`);
    assert.deepEqual(
      [...spec.project.tierCosts],
      PROJECT_TIER_MULTIPLIERS.map(mult => spec.project.legacyCost * mult),
      `${name} 숙원 기하급수 가격 비율 확인`
    );
    assert.equal(
      spec.project.cost,
      spec.project.tierCosts.reduce((sum, n) => sum + n, 0),
      `${name} 숙원 총합 확인`
    );
    assert.ok(spec.project.cost >= 8400 && spec.project.cost <= 14000, `${name} 숙원 총액 범위 확인`);
    assert.equal(spec.project.quote, spec.project.quotes[2], `${name} 숙원 최종 대사 일치`);
    assert.ok(spec.project.rewardName && spec.project.quote && spec.project.prompt);
  }
});

test('신뢰 단계별 역방향 해금(애장품 30+/60+/90+ · 숙원 60+/80+/90+·연인)과 전투HP·호감·XP 무충돌 검증', () => {
  const state = makeState();
  // 해원결(신뢰 46): 애장품 1단계 허용, 2단계 잠금(60+ 필요), 숙원 1단계도 친구 60+ 필요로 잠금
  const beforeHp = companionHealth(state, '해원결').maximum;
  const beforeAff = characterAffinities(state).get('해원결').trust;
  const beforeXp = npcProgress(state, '해원결').earnedXp;

  const r1 = cmd(state, {type: 'patron-keepsake', id: 'keepsake:해원결', person: '해원결'});
  assert.match(r1, /1단계/);
  assert.equal(state.field.coins, 50000 - PATRONAGE_PRICES.keepsakeTiers[0]);
  assert.throws(() => cmd(state, {type: 'patron-keepsake', id: 'keepsake:해원결', person: '해원결'}), /친구 60\+/);
  assert.throws(() => cmd(state, {type: 'patron-project', id: 'proj.haewongyeol', person: '해원결'}), /친구 60\+/);

  // 남라온(신뢰 68): 숙원 1단계 허용, 2단계는 신뢰 80+ 필요로 잠금
  const rp1 = cmd(state, {type: 'patron-project', id: 'proj.namraon', person: '남라온'});
  assert.match(rp1, /1단계/);
  assert.equal(patronageStatus(state, '남라온').projectTier, 1);
  assert.equal(patronageStatus(state, '남라온').projectDone, false);
  assert.throws(() => cmd(state, {type: 'patron-project', id: 'proj.namraon', person: '남라온'}), /신뢰 80\+/);

  // 맞춤 각인 (호감 변화 0, 빈 문구/61자 차단)
  assert.throws(() => cmd(state, {type: 'patron-engrave', id: 'engrave:해원결', person: '해원결', text: '   '}), /문구/);
  assert.throws(() => cmd(state, {type: 'patron-engrave', id: 'engrave:해원결', person: '해원결', text: '가'.repeat(61)}), /60자/);
  const re = cmd(state, {type: 'patron-engrave', id: 'engrave:해원결', person: '해원결', text: '언제든 무사히 돌아와'});
  assert.match(re, /언제든 무사히 돌아와/);

  // 여정 화첩 제본 (1회)
  const ra = cmd(state, {type: 'patron-album', id: 'album:해원결', person: '해원결'});
  assert.match(ra, /여울과 해원결의 여정 화첩/);
  assert.throws(() => cmd(state, {type: 'patron-album', id: 'album:해원결', person: '해원결'}), /이미 여정 화첩/);

  // 핵심 충돌 0% 불변식: 동료 후원 전후로 최대 HP, 신뢰도, NPC 경험치가 단 1도 바뀌지 않는다!
  assert.equal(companionHealth(state, '해원결').maximum, beforeHp);
  assert.equal(characterAffinities(state).get('해원결').trust, beforeAff);
  assert.equal(npcProgress(state, '해원결').earnedXp, beforeXp);

  // 사현서(신뢰 92): 애장품 1→2→3단계 및 숙원 1→2→3단계 전부 해금, 3단계 이후 차단
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  const r3 = cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  assert.match(r3, /3단계/);
  assert.match(r3, /교대 일지함/);
  assert.throws(() => cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'}), /이미 3단계/);

  const sp1 = cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  assert.match(sp1, /1단계/);
  const sp2 = cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  assert.match(sp2, /2단계/);
  const sp3 = cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  assert.match(sp3, /3단계 완공/);
  assert.match(sp3, /황동 호위 호루라기/);
  assert.throws(() => cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'}), /이미 3단계/);

  // 연인 관계(신뢰 75여도 연인 확정이므로 애장품·숙원 모두 3단계까지 해금)
  state.log.push({
    id: 'rel-yeon', role: 'system', place: state.place, turn: state.turn,
    text: '연혜성과 연인이 되었다.', rpChange: {field: 'relationship', person: '연혜성', value: '연인'},
  });
  const yeonStatus = patronageStatus(state, '연혜성');
  assert.equal(yeonStatus.relation.isRomantic, true);
  assert.equal(yeonStatus.canBuyKeepsake, true);
  assert.equal(yeonStatus.canBuyProject, true);
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:연혜성', person: '연혜성'});
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:연혜성', person: '연혜성'});
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:연혜성', person: '연혜성'});
  cmd(state, {type: 'patron-project', id: 'proj.yeonhyeseong', person: '연혜성'});
  cmd(state, {type: 'patron-project', id: 'proj.yeonhyeseong', person: '연혜성'});
  cmd(state, {type: 'patron-project', id: 'proj.yeonhyeseong', person: '연혜성'});
  assert.equal(state.field.patronage.keepsakes['연혜성'], 3);
  assert.equal(state.field.patronage.projectStages['연혜성'], 3);
  assert.equal(patronageStatus(state, '연혜성').projectDone, true);

  // 세이브 복원 검증 통과
  const restored = reload(state);
  assert.equal(restored.field.patronage.keepsakes['사현서'], 3);
  assert.equal(restored.field.patronage.projectStages['사현서'], 3);
  assert.equal(restored.field.patronage.projectStages['남라온'], 1);
  assert.equal(restored.field.patronage.engraved['해원결'].text, '언제든 무사히 돌아와');
});

test('부정 관계·비고정 인물 차단 및 세이브 변조 검증', () => {
  const state = makeState();
  state.log.push({
    id: 'rel-break', role: 'system', place: state.place, turn: state.turn,
    text: '남라온과 헤어진 사이가 되었다.', rpChange: {field: 'relationship', person: '남라온', value: '헤어진 사이'},
  });
  assert.throws(() => cmd(state, {type: 'patron-keepsake', id: 'keepsake:남라온', person: '남라온'}), /서먹/);
  assert.throws(() => cmd(state, {type: 'patron-project', id: 'proj.namraon', person: '남라온'}), /서먹/);
  assert.throws(() => cmd(state, {type: 'patron-engrave', id: 'engrave:남라온', person: '남라온', text: '안녕'}), /서먹/);
  assert.throws(() => cmd(state, {type: 'patron-album', id: 'album:남라온', person: '남라온'}), /서먹/);
  assert.throws(() => cmd(state, {type: 'patron-keepsake', id: 'keepsake:임시용병', person: '임시용병'}), /고정 인물/);

  // validPatronage 변조 차단
  assert.equal(validPatronage(undefined), true);
  assert.equal(validPatronage({keepsakes: {'사현서': 4}}), false);
  assert.equal(validPatronage({keepsakes: {'없는사람': 1}}), false);
  assert.equal(validPatronage({projectStages: {'사현서': 0}}), false);
  assert.equal(validPatronage({projectStages: {'사현서': 4}}), false);
  assert.equal(validPatronage({projectStages: {'없는사람': 1}}), false);
  assert.equal(validPatronage({projectStages: {'사현서': 2}}), true);
  assert.equal(validPatronage({projects: ['proj.sahyeonseo', 'proj.sahyeonseo']}), false);
  assert.equal(validPatronage({engraved: {'사현서': {text: '가'.repeat(61), day: 1}}}), false);
  assert.equal(validPatronage({albums: [{person: '사현서', title: '화첩', day: 1}, {person: '사현서', title: '중복', day: 2}]}), false);

  const tampered = JSON.parse(JSON.stringify(state));
  tampered.field.patronage = {keepsakes: {'사현서': 99}};
  assert.throws(() => restoreRecord(tampered));
});

test('AI 프롬프트는 현재 장면 인물만 1줄 주입하고 수첩 Ⅲ UI에 기본 접힘 요약 바로 렌더링된다', () => {
  const state = makeState();
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  cmd(state, {type: 'patron-engrave', id: 'engrave:사현서', person: '사현서', text: '오늘도 무사히'});
  cmd(state, {type: 'patron-album', id: 'album:사현서', person: '사현서'});
  cmd(state, {type: 'patron-project', id: 'proj.namraon', person: '남라온'});

  // 사현서만 현장에 있으면 사현서 1줄만 반환(남라온 제외)
  const ctx = patronagePromptContext(state, ['사현서']);
  assert.equal(ctx.length, 1);
  assert.equal(ctx[0].person, '사현서');
  assert.match(ctx[0].note, /생활 애장품 1단계/);
  assert.match(ctx[0].note, /승강로 호위대/);
  assert.match(ctx[0].note, /오늘도 무사히/);
  assert.match(ctx[0].note, /여정 화첩/);

  // 남라온은 1단계 진행 중 문맥을 반환하고, 3단계 완공 전까지는 수집품 선반에 오르지 않는다
  const namCtx = patronagePromptContext(state, ['남라온']);
  assert.equal(namCtx.length, 1);
  assert.match(namCtx[0].note, /1\/3단계 진행 중/);

  const instructions = buildSceneInstructions({
    thisTurn: {declaration: ''},
    companionPatronage: ctx,
    roster: {present: ['사현서']},
  });
  assert.match(instructions, /companionPatronage/);

  // 수집품 선반: 사현서 숙원 완공 1 + 화첩 1 = 2점 (남라온 1단계는 완공 전)
  const souvenirs = patronageSouvenirs(state);
  assert.equal(souvenirs.length, 2);

  // 등반자 수첩 Ⅲ: 좌측 프로필 기념품 선반 + 인물 상세 기록지(양피지) 후원 블록 + 목록 모드 행 후원 블록
  const html = renderClimberBook(state, 'quest', {open: true, person: '사현서'});
  assert.match(html, /동료 후원 기념품/);
  assert.match(html, /황동 호위 호루라기/);
  assert.match(html, /<details class="cb-patron" data-notebook-detail="patron:person:사현서"/);
  const dirHtml = renderClimberBook(state, 'quest', {open: true});
  assert.match(dirHtml, /<details class="cb-patron" data-notebook-detail="patron:rel:사현서"/);

  // 인물 기록용 접이식 후원 블록 직접 렌더링 확인 (기본 접힘 · open 속성 없음)
  const blockHtml = companionPatronageBlock(state, '사현서', {revision: state.field.revision, scope: 'person'});
  assert.match(blockHtml, /<details class="cb-patron" data-notebook-detail="patron:person:사현서" data-patron-person="사현서">/);
  assert.match(blockHtml, /data-command="patron-keepsake"/);
  assert.match(blockHtml, /data-command="patron-engrave"/);

  // 만난 사람 행(status-notebook)에도 접이식 후원 블록이 포함된다
  const entries = buildRelationEntries(statusData(state));
  const rowHtml = relationRowHTML(entries.find(e => e.name === '남라온'), state);
  assert.match(rowHtml, /<details class="cb-patron" data-notebook-detail="patron:rel:남라온"/);
});

test('후원 수집품·기념품·화첩이 실제로 가방(기념품)에 지급되고 기존 세이브도 자동 반영된다', () => {
  // 28인 × 3종 = 84종 귀속 기념품 카탈로그 무결성
  assert.equal(PATRONAGE_KEEPSAKE_ITEMS.length, 84);
  assert.equal(new Set(PATRONAGE_KEEPSAKE_ITEMS.map(item => item.id)).size, 84);
  for (const item of PATRONAGE_KEEPSAKE_ITEMS) {
    assert.equal(item.category, '기념품');
    assert.equal(item.bound, true);
  }

  const state = makeState();
  const baseCount = fieldBagCount(state);

  // 숙원 후원 1→2단계까지는 기념품 미지급, 3단계 완공 시 가방에 기념품 1개 지급
  const projId = patronProjectItemId('proj.sahyeonseo');
  cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  assert.equal(state.items[projId] || 0, 0);
  cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  assert.equal(state.items[projId], 1);

  // 생활 애장품 1→2→3단계 → 3단계에서 수집품 1개 지급
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  const decorId = patronDecorItemId('사현서');
  assert.equal(state.items[decorId] || 0, 0);
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  assert.equal(state.items[decorId], 1);

  // 여정 화첩 제본 → 가방에 양장 화첩 1권 지급 (커스텀 제목 표시)
  cmd(state, {type: 'patron-album', id: 'album:사현서', person: '사현서'});
  const albumId = patronAlbumItemId('사현서');
  assert.equal(state.items[albumId], 1);

  assert.equal(fieldBagCount(state), baseCount + 3);
  const view = fieldView(state);
  const projBag = view.bag.find(i => i.id === projId);
  const decorBag = view.bag.find(i => i.id === decorId);
  const albumBag = view.bag.find(i => i.id === albumId);
  assert.equal(projBag?.name, '황동 호위 호루라기');
  assert.equal(decorBag?.name, '현서의 황동 교대 일지함');
  assert.equal(albumBag?.name, '여울과 사현서의 여정 화첩');
  assert.equal(projBag?.giftBonus, 0);
  assert.equal(decorBag?.giftBonus, 0);
  assert.equal(albumBag?.giftBonus, 0);
  const sellProj = view.sellOffers.find(i => i.id === projId);
  assert.equal(sellProj?.sellableQuantity, 0);
  assert.match(sellProj?.blocked || '', /동료 후원/);

  // 기존 세이브 호환: state.items 및 projectStages 키가 없는 이전 단일 완료 세이브도 완공(3/3) 및 가방 자동 표시
  const legacy = reload(state);
  delete legacy.field.patronage.projectStages;
  delete legacy.items[projId];
  delete legacy.items[decorId];
  delete legacy.items[albumId];
  assert.equal(patronageStatus(legacy, '사현서').projectTier, 3);
  assert.equal(patronageStatus(legacy, '사현서').projectDone, true);
  assert.equal(
    patronageRefundAmount(legacy, '사현서'),
    PATRONAGE_PRICES.keepsakeTiers.reduce((a, b) => a + b, 0) + COMPANION_PATRONAGE_DATA['사현서'].project.legacyCost + PATRONAGE_PRICES.album
  );
  assert.equal(fieldBagCount(legacy), baseCount + 3);
  const legacyView = fieldView(legacy);
  assert.ok(legacyView.bag.some(i => i.id === projId));
  assert.ok(legacyView.bag.some(i => i.id === decorId));
  assert.ok(legacyView.bag.some(i => i.id === albumId));
});

test('동료 후원 직후 AI 반응 장면(recentPatronage)이 1회 주입되고, 이미 후원한 항목도 장면에서 꺼낼 수 있다', () => {
  const state = makeState();

  // 모든 28인 × 각 단계 선언문이 의도치 않은 여행/이동 판정을 유발하지 않는지 검증
  for (const [person, spec] of Object.entries(COMPANION_PATRONAGE_DATA)) {
    for (const action of [
      {kind: 'keepsake', person, title: spec.keepsake.tiers[0]},
      {kind: 'project', person, tier: 1, stageTitle: spec.project.tiers[0], title: spec.project.title, detail: spec.project.tiers[0]},
      {kind: 'project', person, tier: 2, stageTitle: spec.project.tiers[1], title: spec.project.title, detail: spec.project.tiers[1]},
      {kind: 'project', person, tier: 3, stageTitle: spec.project.tiers[2], title: spec.project.title, detail: spec.project.rewardName},
      {kind: 'engrave', person, engravedText: '언제든 무사히 돌아와'},
      {kind: 'album', person, title: `여울과 ${person}의 여정 화첩`},
    ]) {
      const decl = patronageDeclaration(action);
      assert.ok(decl.length > 0);
      assert.equal(travelFromDeclaration(state, decl), null, `${person} ${action.kind} 선언이 이동으로 오인됨: ${decl}`);
    }
  }

  // 후원 실행 → patronageAction 메타데이터 및 선언문 기록
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  const receipt = state.log.at(-1);
  assert.equal(receipt.patronageAction?.person, '사현서');
  assert.equal(receipt.patronageAction?.kind, 'keepsake');
  assert.ok(receipt.patronageAction?.declaration);

  // 후원 직후 AI 장면 턴 실행 → scene.recentPatronage + 전용 system 지시문 주입 확인
  advanceScene(state, {kind: 'act', text: receipt.patronageAction.declaration, expectedTurn: state.turn}, true);
  const req1 = buildSceneRequest(state, state.pendingReply.id);
  const scene1 = JSON.parse(req1.prompt);
  assert.equal(scene1.recentPatronage?.person, '사현서');
  assert.equal(scene1.recentPatronage?.kind, 'keepsake');
  assert.match(req1.system, /recentPatronage/);
  finishScene(state, state.pendingReply.id);

  // 다음 일반 턴에는 recentPatronage가 중복 주입되지 않고 companionPatronage만 남는다
  advanceScene(state, {kind: 'act', text: '사현서와 걸음을 맞춘다.', expectedTurn: state.turn}, true);
  const req2 = buildSceneRequest(state, state.pendingReply.id);
  const scene2 = JSON.parse(req2.prompt);
  assert.equal(scene2.recentPatronage, undefined);
  assert.equal(scene2.companionPatronage?.some(row => row.person === '사현서'), true);
  finishScene(state, state.pendingReply.id);

  // 이미 후원한 동료에게 비용 없이 「지금 장면에서 꺼내기」 재실행 가능
  const coinsBefore = state.field.coins;
  const started = startPatronageScene(state, '사현서');
  assert.equal(started.ok, true);
  assert.equal(state.field.coins, coinsBefore);
  assert.equal(recentPatronageContext(state, ['사현서'])?.person, '사현서');

  // 같은 자리에 없는 동료(연혜성)는 장면에서 꺼내기 차단
  cmd(state, {type: 'patron-project', id: 'proj.yeonhyeseong', person: '연혜성'});
  assert.throws(() => startPatronageScene(state, '연혜성'), /같은 자리/);

  // UI에 「✦ 지금 장면에서 꺼내기」 버튼 렌더링 확인
  const blockHtml = companionPatronageBlock(state, '사현서', {revision: state.field.revision, scope: 'person'});
  assert.match(blockHtml, /data-act="patron-scene"/);
  assert.match(blockHtml, /지금 장면에서 꺼내기/);
});

test('후원란 CSS가 양피지 대비(먹색 텍스트)와 인용구 충돌 방지를 유지한다', () => {
  const css = fs.readFileSync(new URL('../dist/ui/climber-book.css', import.meta.url), 'utf8');
  assert.match(css, /\.cb-person blockquote:not\(\.cb-patron-quote\)/);
  const patronBlock = css.slice(css.indexOf('.cb-patron {'));
  assert.doesNotMatch(patronBlock, /#[0-9a-fA-F]{3,8}\b/, '후원란 CSS에 raw hex 사용 금지');
  assert.match(patronBlock, /\.cb-patron-name strong[\s\S]*--ds-p-ink-900/);
  assert.match(patronBlock, /\.cb-patron-quote[\s\S]*--ds-p-ink-900/);
});

test('동료 후원 초기화가 사용한 재화를 전액 환불하고 단계·기념품을 깨끗이 되돌린다(중복 환불 방지 포함)', () => {
  const state = makeState();
  const initialCoins = state.field.coins;

  // 사현서: 애장품 1→2→3(2000) + 숙원 1→2→3(1600+3200+6400=11200) + 각인 2회(500) + 화첩(500) = 14200 동화(금 1 은 42)
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  cmd(state, {type: 'patron-project', id: 'proj.sahyeonseo', person: '사현서'});
  cmd(state, {type: 'patron-engrave', id: 'engrave:사현서', person: '사현서', text: '첫 문구'});
  cmd(state, {type: 'patron-engrave', id: 'engrave:사현서', person: '사현서', text: '두 번째 문구'});
  cmd(state, {type: 'patron-album', id: 'album:사현서', person: '사현서'});
  // 다른 동료(해원결) 후원도 함께 두고 영향을 받지 않는지 검증
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:해원결', person: '해원결'});

  assert.equal(patronageRefundAmount(state, '사현서'), 14200);
  const blockBefore = companionPatronageBlock(state, '사현서', {revision: state.field.revision, scope: 'person'});
  assert.match(blockBefore, /data-command="patron-reset"/);
  assert.match(blockBefore, /초기화 · 금 1 · 은 42 환불/);

  const res = cmd(state, {type: 'patron-reset', id: 'reset:사현서', person: '사현서'});
  assert.match(res, /전액 환불/);
  assert.equal(state.field.coins, initialCoins - PATRONAGE_PRICES.keepsakeTiers[0]);
  assert.equal(patronageRefundAmount(state, '사현서'), 0);
  assert.equal(patronageStatus(state, '사현서').keepsakeTier, 0);
  assert.equal(patronageStatus(state, '사현서').projectTier, 0);
  assert.equal(patronageStatus(state, '사현서').projectDone, false);
  assert.equal(patronageStatus(state, '사현서').engraved, null);
  assert.equal(patronageStatus(state, '사현서').album, null);
  // 해원결 기록은 그대로 보존
  assert.equal(patronageStatus(state, '해원결').keepsakeTier, 1);

  // 가방에서 사현서 후원 기념품 3종 모두 회수됨
  const view = fieldView(state);
  assert.equal(view.bag.some(i => i.id === patronProjectItemId('proj.sahyeonseo')), false);
  assert.equal(view.bag.some(i => i.id === patronDecorItemId('사현서')), false);
  assert.equal(view.bag.some(i => i.id === patronAlbumItemId('사현서')), false);

  // 초기화 직후에는 이전 후원 장면 문맥이 흘러나오지 않으며, 재초기화는 차단된다
  assert.equal(recentPatronageContext(state, ['사현서']), null);
  assert.throws(() => cmd(state, {type: 'patron-reset', id: 'reset:사현서', person: '사현서'}), /초기화할 동료 후원 기록이 없어/);

  // 초기화 후 각인 1회만 다시 주문하고 초기화하면 과거 2회는 중복 환불되지 않고 250만 환불
  const coinsAfterReset = state.field.coins;
  cmd(state, {type: 'patron-engrave', id: 'engrave:사현서', person: '사현서', text: '새 문구'});
  assert.equal(patronageRefundAmount(state, '사현서'), PATRONAGE_PRICES.engraving);
  cmd(state, {type: 'patron-reset', id: 'reset:사현서', person: '사현서'});
  assert.equal(state.field.coins, coinsAfterReset);

  // 세이브 복원 검증 통과
  const restored = reload(state);
  assert.equal(restored.field.coins, coinsAfterReset);
  assert.equal(restored.field.patronage?.keepsakes?.['해원결'], 1);
  assert.equal(restored.field.patronage?.keepsakes?.['사현서'], undefined);
});
