import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {
  COMPANION_PATRONAGE_DATA,
  PATRONAGE_NAMES,
  PATRONAGE_PRICES,
  validPatronage,
} from '../dist/game/companion-patronage-data.js';
import {
  patronagePromptContext,
  patronageSouvenirs,
  patronageStatus,
} from '../dist/game/companion-patronage.js';
import {performFieldAction} from '../dist/game/field-kit.js';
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
  state.field.coins = 10000;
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
    assert.ok(spec.project.cost >= 500 && spec.project.cost <= 1000, `${name} 숙원 가격 범위 확인`);
    assert.ok(spec.project.rewardName && spec.project.quote && spec.project.prompt);
  }
});

test('신뢰 단계별 역방향 해금(30+/60+/90+·연인)과 전투HP·호감·XP 무충돌 검증', () => {
  const state = makeState();
  // 해원결(신뢰 46): 1단계 허용, 2단계 잠금(60+ 필요), 숙원 허용
  const beforeHp = companionHealth(state, '해원결').maximum;
  const beforeAff = characterAffinities(state).get('해원결').trust;
  const beforeXp = npcProgress(state, '해원결').earnedXp;

  const r1 = cmd(state, {type: 'patron-keepsake', id: 'keepsake:해원결', person: '해원결'});
  assert.match(r1, /1단계/);
  assert.equal(state.field.coins, 10000 - PATRONAGE_PRICES.keepsakeTiers[0]);
  assert.throws(() => cmd(state, {type: 'patron-keepsake', id: 'keepsake:해원결', person: '해원결'}), /친구 60\+/);

  // 숙원 프로젝트 후원
  const rp = cmd(state, {type: 'patron-project', id: 'proj.haewongyeol', person: '해원결'});
  assert.match(rp, /라벤더 향주머니/);
  assert.throws(() => cmd(state, {type: 'patron-project', id: 'proj.haewongyeol', person: '해원결'}), /이미 후원/);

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

  // 사현서(신뢰 92): 1→2→3단계 전부 해금, 3단계 이후 차단
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  const r3 = cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'});
  assert.match(r3, /3단계/);
  assert.match(r3, /교대 일지함/);
  assert.throws(() => cmd(state, {type: 'patron-keepsake', id: 'keepsake:사현서', person: '사현서'}), /이미 3단계/);

  // 연인 관계(신뢰 75여도 연인 확정이므로 3단계까지 해금)
  state.log.push({
    id: 'rel-yeon', role: 'system', place: state.place, turn: state.turn,
    text: '연혜성과 연인이 되었다.', rpChange: {field: 'relationship', person: '연혜성', value: '연인'},
  });
  const yeonStatus = patronageStatus(state, '연혜성');
  assert.equal(yeonStatus.relation.isRomantic, true);
  assert.equal(yeonStatus.canBuyKeepsake, true);
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:연혜성', person: '연혜성'});
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:연혜성', person: '연혜성'});
  cmd(state, {type: 'patron-keepsake', id: 'keepsake:연혜성', person: '연혜성'});
  assert.equal(state.field.patronage.keepsakes['연혜성'], 3);

  // 세이브 복원 검증 통과
  const restored = reload(state);
  assert.equal(restored.field.patronage.keepsakes['사현서'], 3);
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

  const instructions = buildSceneInstructions({
    thisTurn: {declaration: ''},
    companionPatronage: ctx,
    roster: {present: ['사현서']},
  });
  assert.match(instructions, /companionPatronage/);

  // 수집품 선반: 숙원 2 + 화첩 1 = 3점
  const souvenirs = patronageSouvenirs(state);
  assert.equal(souvenirs.length, 3);

  // 등반자 수첩 Ⅲ: 좌측 프로필 기념품 선반 + 만난 사람 행 접이식 후원 블록
  const html = renderClimberBook(state, 'quest', {open: true, person: '사현서'});
  assert.match(html, /동료 후원 기념품/);
  assert.match(html, /황동 호위 호루라기/);
  assert.match(html, /<details class="cb-patron" data-notebook-detail="patron:rel:사현서"/);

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
