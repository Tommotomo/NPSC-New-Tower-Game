import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  CLIMBER_REGISTRATION_SCHEMA,
  CLIMBER_REGISTRATION_VERSION,
  exportClimberRegistration,
  parseClimberMedia,
  parseClimberRegistration,
  serializeClimberMedia,
} from '../dist/game/climber-import.js';
import {createGame, validateRecord} from '../dist/game/engine.js';
import {createView} from '../dist/ui/views.js';
import {playerEditor} from '../dist/ui/player-editor.js';
import {validWardrobe} from '../dist/game/wardrobe-state.js';

const PRESET_PNG = 'data:image/png;base64,' + readFileSync(new URL('../dist/assets/yard/character/preset.png', import.meta.url)).toString('base64');

test('createView renders batch file import control while edit mode omits it', () => {
  const createHtml = createView({form: {}});
  assert.match(createHtml, /class="creation-import"/);
  assert.match(createHtml, /data-climber-import/);
  assert.match(createHtml, /name="climberMedia"/);
  const editHtml = playerEditor({mode: 'edit', player: {name: '유담', sheet: {}}});
  assert.doesNotMatch(editHtml, /data-climber-import|name="climberMedia"/);
});

test('parseClimberRegistration populates all registration fields, wardrobe sprites, and validates in createGame', () => {
  const payload = {
    schema: CLIMBER_REGISTRATION_SCHEMA,
    version: CLIMBER_REGISTRATION_VERSION,
    name: '연하',
    gender: '남성',
    bio: '베타',
    ability: 'S급 정신계 · 드림 다이브',
    description: '백종 수도회 소속 안식 사제.',
    origin: '오래된 약속을 지키기 위해 회랑을 나섰다.',
    sheet: {
      job: '백종 수도회 안식 사제',
      level: '',
      rank: 'S급',
      title: '꿈꾸지 않는 안식 사제',
      appearance: '백금색 생머리, 짙은 꿀빛 눈동자.',
      personality: '나른하고 다정하다.',
      speech: '나직한 존댓말.',
      background: '눈마루 회랑에서 3년째 복무 중이다.',
      relationships: '해원결, 편도아와 실무로 얽혀 있다.',
      abilityDetail: '잠든 대상의 꿈속에 진입한다.',
      limits: '스스로는 꿈을 꾸지 못한다.',
      skills: '경청과 야전 구호.',
      notes: '생일 11월 7일.',
      stats: {STR: 8, DEX: 9, VIT: 11, INT: 14, WIS: 16, LUK: 12},
      resources: {hp: 36, maxHp: 36, mp: 30, maxMp: 30},
    },
    affiliation: 'whitebell:pilgrim',
    startPlace: 'snowcrest',
    arcId: 'kept-promise',
    homeCity: 'snowcrest',
    homeDwelling: '순례자 회랑 끝 「침묵의 안식실」',
    homeDetail: '색유리 창이 있는 조용한 석조 방.',
    firstMeeting: '',
    travelTogether: false,
    priorBonds: [],
    worldStartMode: 'continue',
    yardSprite: PRESET_PNG,
    wardrobe: {
      on: true,
      head: PRESET_PNG,
      body: PRESET_PNG,
      own: true,
      fulls: [{name: '안식 사제', src: PRESET_PNG}],
    },
  };

  const {draft, summary} = parseClimberRegistration(JSON.stringify(payload));
  assert.equal(draft.name, '연하');
  assert.equal(draft.affiliation, 'whitebell:pilgrim');
  assert.equal(draft.startPlace, 'snowcrest');
  assert.equal(draft.arcId, 'kept-promise');
  assert.equal(draft.homeCity, 'snowcrest');
  assert.equal(summary.hasWardrobeHead, true);
  assert.equal(summary.hasWardrobeBody, true);
  assert.equal(summary.fullSheetCount, 1);

  const html = createView({form: draft});
  assert.match(html, /눈마루에서 시작/);
  assert.match(html, /data-climber-media-badge/);
  assert.match(html, /기본 스프라이트\(머리·맨몸\)/);

  const media = parseClimberMedia(serializeClimberMedia(draft));
  assert.equal(media.yardSprite, PRESET_PNG);
  assert.equal(validWardrobe(media.wardrobe), true);

  const state = createGame(draft, {
    firstMeeting: draft.firstMeeting,
    travelTogether: draft.travelTogether,
    startPlace: draft.startPlace,
    worldStartMode: draft.worldStartMode,
  });
  validateRecord(state);
  assert.equal(state.place, 'snowcrest');
  assert.equal(state.player.yardSprite, PRESET_PNG);
  assert.equal(state.tower.yard.wardrobe.own, true);
  assert.equal(state.tower.yard.wardrobe.head, PRESET_PNG);
  assert.equal(state.tower.yard.wardrobe.body, PRESET_PNG);

  // Round-trip export -> parse
  const reimported = parseClimberRegistration(JSON.stringify(exportClimberRegistration(draft)));
  assert.equal(reimported.draft.name, draft.name);
  assert.equal(reimported.draft.affiliation, draft.affiliation);
  assert.equal(reimported.draft.wardrobe.own, true);
});

test('parseClimberRegistration handles priorBonds and firstMeeting cleanly and rejects malformed files', () => {
  const {draft, summary} = parseClimberRegistration({
    name: '서진',
    gender: '남성',
    affiliation: 'bellwatch:clerk',
    startPlace: 'bellgate',
    arcId: 'vanishing-map',
    homeCity: 'bellgate',
    firstMeeting: '단우주',
    travelTogether: false,
    priorBonds: [{person: '단우주', relation: '연인', trust: 80, story: '수위표를 함께 대조하며 가까워졌다.'}],
  });
  assert.equal(draft.firstMeeting, '단우주');
  assert.equal(draft.partyChoice, '단우주');
  assert.equal(draft.travelTogether, false);
  assert.equal(summary.bondCount, 1);

  const state = createGame(draft, {
    firstMeeting: draft.firstMeeting,
    travelTogether: draft.travelTogether,
    startPlace: draft.startPlace,
  });
  validateRecord(state);
  assert.equal(state.encounter, '단우주');
  assert.equal(state.player.priorBonds[0].person, '단우주');

  assert.throws(() => parseClimberRegistration('{broken'), /JSON 형식/);
  assert.throws(() => parseClimberRegistration({name: '서진', gender: '기타'}), /남성 또는 여성/);
  assert.throws(() => parseClimberRegistration({name: '서진', sheet: {resources: {hp: 50, maxHp: 30}}}), /최대값을 넘을 수 없어/);
  assert.throws(() => parseClimberRegistration({name: '서진', affiliation: 'bellwatch:clerk', startPlace: 'snowcrest'}), /출발할 수 없는 곳/);
  assert.throws(() => parseClimberRegistration({name: '단우주', firstMeeting: '단우주'}), /등반자 이름과 달라야 해/);
});
