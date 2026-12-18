import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {correctWorldClock} from '../dist/game/world-clock.js';
import {updateRandomMailSettings} from '../dist/game/random-mail.js';
import {RANDOM_MAIL_CATEGORIES} from '../dist/game/random-mail-data.js';
import {gameSettingsView, SETTINGS_TABS} from '../dist/ui/game-settings.js';

function panelSection(html, tabId) {
  const startToken = `data-settings-panel="${tabId}"`;
  const start = html.indexOf(startToken);
  assert.notEqual(start, -1, `missing settings panel "${tabId}"`);
  const next = html.indexOf('role="tabpanel"', start + startToken.length);
  return next === -1 ? html.slice(start) : html.slice(start, next);
}

test('게임 설정은 5개 도메인 탭으로 분류되고 각 항목이 올바른 탭과 2단 슬롯에 배치된다', () => {
  assert.deepEqual(SETTINGS_TABS, [
    ['general', '화면 · 소리'],
    ['world', '세계 · 생활'],
    ['ai', 'AI · 모델'],
    ['saves', '계정 · 기록'],
    ['keys', '단축키'],
  ]);

  const state = createGame({name: '서연'});
  const other = {...structuredClone(state), id: 'slot-2', name: '하늘'};
  const html = gameSettingsView({
    state,
    records: [state, other],
    account: {user: {email: 'climber@example.test'}, status: {message: '계정에 저장됨'}},
    loadMetrics: {source: 'cache', cacheRead: 2, total: 48},
    requestHistory: [{
      id: 'req-1', turn: 1, kind: 'scene', playerName: '서연',
      provider: 'openai', model: 'gpt-5', status: 'received',
      system: 'sys', prompt: '{"a":1}', confirmed: true, estimatedInput: 10,
      usage: {input: 8, output: 12, total: 20}, usageFinal: true,
    }],
    modelStatus: {
      phase: 'ready',
      provider: 'openai',
      model: 'gpt-5',
      configuredProviders: ['openai', 'gemini'],
      registeredModels: [{provider: 'openai', model: 'gpt-5'}],
      roleplayInstructions: '차분한 서술체를 유지해 줘.',
    },
  });

  const general = panelSection(html, 'general');
  const world = panelSection(html, 'world');
  const ai = panelSection(html, 'ai');
  const saves = panelSection(html, 'saves');
  const keys = panelSection(html, 'keys');

  // 1) 화면 · 소리: 외관·테마, 장면 읽기, 소리·효과음만 포함하고 월드 시계·평상은 포함하지 않는다.
  assert.match(general, /외관 · 테마/);
  assert.match(general, /장면 읽기/);
  assert.match(general, /소리 · 효과음/);
  assert.match(general, /data-settings-detail="sfx-previews"/);
  assert.match(general, /22종/);
  assert.doesNotMatch(general, /world-clock-form|porch-setting-freq/);

  // 2) 세계 · 생활: 월드 날짜·시간, 계정 공유 세계선, 평상 손님, 편지·잡우편 빈도 및 접이식 갈래를 모은다.
  assert.match(world, /world-clock-form/);
  assert.match(world, /toggle-world-link/);
  assert.match(world, /porch-setting-freq/);
  assert.match(world, /mail-setting-freq/);
  assert.match(world, /data-id="institutions"/);
  assert.match(world, /mail-setting-random/);
  assert.match(world, /data-settings-detail="random-mail-cats"/);
  assert.doesNotMatch(world, /data-mail-setting="letterModel"|data-id="useGuide"/);

  // 3) AI · 모델: 연결 요약 카드(현재 모델·키 배지·지침 글자수), 서신 전용 모델/RP 지침 적용, 장기 기억, 하단 전체 폭 요청 기록을 담는다.
  assert.match(ai, /OpenAI · gpt-5/);
  assert.match(ai, /Google Gemini/);
  assert.match(ai, /15자 설정됨/);
  assert.match(ai, /data-act="model-settings"/);
  assert.match(ai, /data-mail-setting="letterModel"/);
  assert.match(ai, /data-id="useGuide"/);
  assert.match(ai, /장기 기억 · 프롬프트 캐시/);
  assert.match(ai, /settings-band-full[\s\S]*AI 요청 기록 · 토큰/);
  assert.doesNotMatch(ai, /mail-setting-random-cat/);

  // 4) 계정 · 기록: 현재 기록, 계정, 새 기록, 캐릭터 전환, 백업 가져오기 및 하단 전체 폭 불러오기 시간을 담는다.
  assert.match(saves, /현재 등반 기록/);
  assert.match(saves, /climber@example\.test/);
  assert.match(saves, /캐릭터 전환/);
  assert.match(saves, /이어 하기/);
  assert.match(saves, /백업과 기기 이전/);
  assert.match(saves, /settings-band-full[\s\S]*data-settings-detail="load-timing"/);
  assert.doesNotMatch(saves, /toggle-world-link/);

  // 5) 단축키: 입력·진행이 먼저(좌측), 창 열기·닫기가 다음(우측) 순서로 배치된다.
  assert.ok(keys.indexOf('입력 · 진행') < keys.indexOf('창 열기 · 닫기'));

  // 모든 접이식(<details>)은 기본 접힘 상태로 렌더링된다.
  assert.doesNotMatch(html, /<details[^>]*\bopen\b/);
});

test('세계 · 생활의 시간은 10분 단위로 고르고 단위 밖 현재 시각은 그대로 표시한다', () => {
  const state = createGame({name:'서연'});
  const world = options => panelSection(gameSettingsView({state, activeTab:'world', ...options}), 'world');
  const minuteOptions = () => {
    const [, options] = world().match(/<select[^>]*name="worldMinute"[^>]*>([\s\S]*?)<\/select>/u);
    return [...options.matchAll(/<option value="(\d{2})"([^>]*)>/gu)].filter(([, , attrs]) => !attrs.includes('disabled')).map(([, value]) => value);
  };
  correctWorldClock(state,{date:'2026-12-04',time:'23:57'});
  assert.deepEqual(minuteOptions(), ['00', '10', '20', '30', '40', '50']);
  assert.match(world(), /data-clock-time="23:57"/u);
  assert.match(world(), /<option value="23" selected>23시<\/option>/u);
  assert.match(world(), /<option value="57" selected disabled>57분 \(현재\)<\/option>/u);
  assert.match(world({busy:true}), /name="worldHour"[^>]* disabled/u);
  assert.match(world({preview:true}), /name="worldMinute"[^>]* disabled/u);

  correctWorldClock(state,{date:'2026-12-04',time:'00:10'});
  assert.deepEqual(minuteOptions(), ['00', '10', '20', '30', '40', '50']);
  assert.match(world(), /<option value="00" selected>00시<\/option>/u);
  assert.match(world(), /<option value="10" selected>10분<\/option>/u);
  assert.doesNotMatch(world(), /분 \(현재\)/u);
});

test('등반 기록이 없을 때 세계 · 생활 탭은 빈 상태 안내를 표시하고 records 탭 별칭은 saves로 매핑된다', () => {
  const emptyWorld = gameSettingsView({state: null, activeTab: 'world'});
  assert.match(emptyWorld, /data-settings-panel="world"(?![^>]*hidden)/);
  assert.match(emptyWorld, /진행 중인 등반 기록이 없어/);

  const aliased = gameSettingsView({state: null, activeTab: 'records'});
  assert.match(aliased, /data-settings-panel="saves"(?![^>]*hidden)/);
});

test('세계 · 생활에서 연인 안부 주기를 별도로 고르고 현재 선택과 동행 안내를 확인한다', () => {
  const state = createGame({name:'서연'});
  const world = options => panelSection(gameSettingsView({state, activeTab:'world', ...options}), 'world');
  state.field.mail.settings.frequency = '많이';
  const html = world();
  assert.match(html, /data-mail-setting="loverGreetingDays" aria-label="연인 안부 주기"/);
  assert.match(html, /value="auto" selected>전체 설정 따름/);
  assert.match(html, /연인은 동행 중에도 매일 안부를 보내/);
  assert.match(html, /value="0">받지 않음/);
  assert.match(html, /value="1">매일/);
  assert.match(html, /value="30">30일마다/);
  state.field.mail.settings.loverGreetingDays = 3;
  assert.match(world(), /value="3" selected>3일마다/);
  assert.doesNotMatch(world(), /동행 중에도 매일 안부/);
  assert.match(world({busy:true}), /data-mail-setting="loverGreetingDays"[^>]* disabled/);
  state.field.mail.settings.loverGreetingDays = 0;
  assert.match(world(), /value="0" selected>받지 않음/);
});

test('잡우편 갈래 전체 켜기·전체 끄기와 모델 서브페이지 2단 컨테이너가 동작한다', () => {
  const state = createGame({name: '서연'});
  const totalCats = Object.keys(RANDOM_MAIL_CATEGORIES).length;

  const offRes = updateRandomMailSettings(state, {allCats: 'off'});
  assert.equal(offRes.randomOff.length, totalCats);
  const offHtml = panelSection(gameSettingsView({state, activeTab: 'world'}), 'world');
  assert.match(offHtml, new RegExp(`0/${totalCats} 켜짐`));
  assert.match(offHtml, /data-act="mail-setting-random-all" data-id="off" disabled/);

  const onRes = updateRandomMailSettings(state, {allCats: 'on'});
  assert.equal(onRes.randomOff.length, 0);
  const onHtml = panelSection(gameSettingsView({state, activeTab: 'world'}), 'world');
  assert.match(onHtml, new RegExp(`${totalCats}/${totalCats} 켜짐`));
  assert.match(onHtml, /data-act="mail-setting-random-all" data-id="on" disabled/);

  const modelSubpage = gameSettingsView({state, modelOpen: true});
  assert.match(modelSubpage, /game-settings--model/);
  assert.match(modelSubpage, /settings-subpage-bar/);
  assert.match(modelSubpage, /class="model-settings-grid" data-model-settings/);

  const d3Css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.doesNotMatch(d3Css, /\.settings-panel>\.settings-card:first-child/);
  assert.doesNotMatch(d3Css, /\.settings-panel:has\(\.request-history\)/);
});
