import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {
  adoptedPetsFor,
  buildFallbackLetter,
  composeMail,
  mailState,
  openMailEntry,
  syncMailState,
  visibleInbox,
} from '../dist/game/mail.js';
import {buildHeardNews, buildMailRequest, LETTER_SYSTEM_PROMPT} from '../dist/game/mail-request.js';
import {CATS, DOGS, SPECIES, STRAY_FOODS, STRAY_NAMES, STRAY_TEMPERS} from '../dist/game/cat-data.js';

const DAY = 24 * 60;

function makeState({meeting = '남라온', coins = 500} = {}) {
  const s = createGame({name: '서연'}, {firstMeeting: meeting, travelTogether: false});
  s.field.coins = coins;
  s.partyMembers = [];
  s.companion = null;
  s.encounter = null;
  s.scenePeople = [];
  return s;
}

function seedAffinity(state, name, score) {
  state.affinityCheckpoint = {
    throughTurn: state.turn,
    scores: {...(state.affinityCheckpoint?.scores || {}), [name]: score},
  };
}

function meetNpc(state, name, text = '안녕하세요.') {
  state.log.push({
    id: crypto.randomUUID(),
    role: 'companion',
    speaker: name,
    place: state.place,
    turn: state.turn,
    text,
  });
}

test('1. buildHeardNews stops repeating boss clears already mentioned by sender and does not fall back to older floors', () => {
  const s = makeState({meeting: '남라온'});
  seedAffinity(s, '남라온', 75);
  s.tower.clearedFloors = [10, 20, 30];

  // 남라온이 이미 30층 돌파를 언급한 편지를 열어본 상태
  const sent = composeMail(s, {to: '남라온', toKind: 'fixed', text: '종문성에서 안부 전합니다. 요즘 잘 지내고 있나요?'}).entry;
  s.clock.elapsedMinutes = sent.arriveAt + 36 * 60;
  syncMailState(s);
  const firstReply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);
  assert.ok(firstReply);
  openMailEntry(s, firstReply.id, {
    ...buildFallbackLetter(s, firstReply),
    paragraphs: ['길드 게시판에서 30층 보스를 넘었다는 소식을 들었어요. 정말 대단해요.'],
    gist: '30층 보스 돌파를 축하하며 안부를 물음',
  });

  // 이후 일반 답장·안부에서는 30층을 다시 넣지 않고, 과거 20층·10층으로도 되돌아가지 않아야 한다.
  const heardAfter = buildHeardNews(
    s,
    {id: 'next-greeting-1', from: '남라온', fromKind: 'fixed', kind: 'greeting'},
    {playerLetterText: '탑 30층 얘기 또 할 필요는 없지'}
  );
  assert.ok(!heardAfter.some(line => /길드 게시:.*층 보스/.test(line)), `no repeated/stale boss line: ${JSON.stringify(heardAfter)}`);

  // 반대로 보스 축하 이벤트 편지는 해당 구역 보스 소식을 유지한다.
  const heardBossEvent = buildHeardNews(
    s,
    {id: 'boss-event-1', from: '원새벽', fromKind: 'fixed', kind: 'event', cause: 'boss:Z03'}
  );
  assert.ok(heardBossEvent.some(line => line.includes('30층 보스')), 'boss event keeps target boss clear');

  // 시스템 프롬프트에 pastLetters 중복 금지와 습관적 탑 층수 덧붙이기 금지 지침이 있다.
  assert.match(LETTER_SYSTEM_PROMPT, /pastLetters/);
  assert.match(LETTER_SYSTEM_PROMPT, /탑 돌파 층수를 습관처럼 덧붙이지 않는다/);
});

test('2. greeting letters rotate distinct proactive topics without repeating, expand pastLetters to 5, and add replyHook on brief player letters', () => {
  const s = makeState({meeting: '남라온'});
  seedAffinity(s, '남라온', 95);
  // 여러 공유 장면 추가 (장면 회전 확인용)
  for (let i = 1; i <= 7; i++) {
    s.turn = i;
    s.log.push({
      id: crypto.randomUUID(),
      role: 'companion',
      speaker: '남라온',
      place: 'bellgate',
      turn: i,
      text: `${i}번째로 종문성 광장에서 따뜻한 차를 나누며 서로의 이야기를 들었다.`,
    });
  }
  // 과거 기억으로 두어 직전 큰 서사 이벤트 대신 정기 안부 회전을 테스트한다.
  s.turn = 35;

  const seenTopics = [];
  const sharedSnapshots = [];
  let day = 5;
  for (let round = 0; round < 5; round++) {
    s.clock.elapsedMinutes = day * DAY;
    syncMailState(s);
    const greeting = mailState(s).inbox.find(m => m.from === '남라온' && m.kind === 'greeting' && m.openedAt === null);
    assert.ok(greeting, `round ${round} greeting should arrive`);
    assert.ok(greeting.topicId, 'greeting has topicId');
    assert.ok(!greeting.must.includes('요즘 잘 지내는지 안부를 묻는다'), 'old static greeting must replaced');
    seenTopics.push(greeting.topicId);

    const req = buildMailRequest(s, greeting.id);
    assert.ok(req.prompt.length <= 5000, `prompt within budget (${req.prompt.length})`);
    assert.ok(req.context.letter.topic, 'topic label exposed in letter context');
    sharedSnapshots.push(req.context.shared.join('|'));

    openMailEntry(s, greeting.id, {
      ...buildFallbackLetter(s, greeting),
      gist: `${round + 1}번째 편지 요지: ${greeting.topicId}`,
    });
    day += 6;
  }

  assert.equal(new Set(seenTopics).size, 5, `5 consecutive greetings should have 5 distinct topics: ${seenTopics.join(', ')}`);
  assert.ok(new Set(sharedSnapshots).size >= 2, 'shared scenes rotate across greetings');

  // 6번째 편지 요청 시 pastLetters가 최근 5통까지 최신순으로 들어간다.
  s.clock.elapsedMinutes = day * DAY;
  syncMailState(s);
  const sixth = mailState(s).inbox.find(m => m.from === '남라온' && m.kind === 'greeting' && m.openedAt === null);
  assert.ok(sixth);
  const req6 = buildMailRequest(s, sixth.id);
  assert.equal(req6.context.pastLetters.length, 5, 'up to 5 pastLetters included');
  assert.match(req6.context.pastLetters[0], /5번째 편지 요지/, 'pastLetters ordered newest-first');

  // 짧은 안부 편지에 대한 답장에는 능동 화제 replyHook이 붙는다 (과묵한 사공묵은 제외).
  const brief = composeMail(s, {to: '남라온', toKind: 'fixed', text: '요즘 잘 지내고 있는지 궁금해서 안부 보냅니다.'}).entry;
  s.clock.elapsedMinutes = brief.arriveAt + 24 * 60;
  syncMailState(s);
  const briefReply = visibleInbox(s).find(m => m.replyToOutboxId === brief.id);
  const briefReq = buildMailRequest(s, briefReply.id);
  assert.ok(briefReq.context.letter.replyHook, 'brief reply receives proactive replyHook');

  meetNpc(s, '사공묵', '뒤는 내가 볼게.');
  const taciturnSent = composeMail(s, {to: '사공묵', toKind: 'fixed', text: '요즘 잘 지내고 있는지 궁금해서 안부 보냅니다.'}).entry;
  s.clock.elapsedMinutes = taciturnSent.arriveAt + 120 * 60;
  syncMailState(s);
  const taciturnReply = visibleInbox(s).find(m => m.replyToOutboxId === taciturnSent.id);
  assert.ok(taciturnReply, '사공묵 답장이 도착해야 한다');
  const taciturnReq = buildMailRequest(s, taciturnReply.id);
  assert.equal(taciturnReq.context.letter.replyHook, undefined, 'taciturn NPC skips chatty replyHook');
});

test('3. low-affinity NPC sends a recent_story event letter after a big shared narrative, while trivial encounters do not', () => {
  const s = makeState({meeting: '남라온'});
  // 사현서와 호감 10(얼굴만 아는 사이 — 일반 안부 불가)
  s.turn = 1;
  meetNpc(s, '사현서', '잠깐 지나가다 인사만 했다.');
  seedAffinity(s, '사현서', 10);
  s.clock.elapsedMinutes = 2 * DAY;
  syncMailState(s);
  assert.equal(mailState(s).inbox.filter(m => m.from === '사현서').length, 0, 'trivial 1-turn encounter does not trigger story letter');

  // 이제 사현서와 최근 4턴에 걸쳐 커다란 서사를 함께 겪는다.
  for (let t = 5; t <= 8; t++) {
    s.turn = t;
    s.log.push({
      id: crypto.randomUUID(),
      role: 'gm',
      place: 'sailport',
      turn: t,
      text: `돛나루 부두에 폭풍이 몰아치는 가운데 사현서와 함께 침몰 위기의 배에서 사람들을 끌어올리며 긴박한 밤을 버텨 냈다. (${t}턴)`,
    });
    s.log.push({
      id: crypto.randomUUID(),
      role: 'companion',
      speaker: '사현서',
      place: 'sailport',
      turn: t,
      text: `정신 똑바로 차려. 이 밧줄 놓치면 끝이야. 네가 오른쪽을 막아, 내가 갑판 쪽을 정리할게. (${t}턴)`,
    });
  }
  // 플레이어가 사현서와 헤어져 다른 장소로 이동한 상태
  s.place = 'bellgate';
  s.encounter = null;
  s.scenePeople = [];
  s.clock.elapsedMinutes = 3 * DAY;
  syncMailState(s);

  const storyMail = mailState(s).inbox.find(m => m.from === '사현서' && m.topicId === 'recent_story');
  assert.ok(storyMail, 'low-affinity NPC sends recent_story event letter after big shared narrative');
  assert.equal(storyMail.kind, 'event');
  assert.ok(storyMail.must.some(line => line.includes('가까운 사이는 아니지만')));

  const req = buildMailRequest(s, storyMail.id);
  assert.equal(req.context.letter.topic, '최근 함께한 일의 여운');
  assert.ok(req.context.shared.some(sc => sc.includes('8턴')), 'most recent story arc turns included in shared');
  assert.ok(req.prompt.length <= 5000);

  // 레거시 이관 시 과거 큰 서사가 소급 발송되지 않는지 검증
  const migrated = structuredClone(s);
  delete migrated.field.mail;
  restoreRecord(migrated);
  syncMailState(migrated);
  assert.equal(migrated.field.mail.inbox.length, 0, 'legacy migration seeds existing story triggers without flooding');
});

test('4. adopted cat/dog households (both low-affinity fixed NPC and extra resident household) send growth/update/question letters with adoptedPets context', () => {
  const s = makeState({meeting: '남라온'});
  meetNpc(s, '사현서', '고양이는 잘 챙겨 볼게.');
  seedAffinity(s, '사현서', 10); // 친밀도 낮아도 입양 집이면 편지가 와야 한다!

  const adoptAt = 1 * DAY;
  s.tower.cats.homes = [
    {
      id: 's1a2b3',
      points: 3,
      minutes: 60,
      fedDay: 0,
      firsts: [],
      nickname: '치즈',
      bornAt: 0,
      parents: [CATS[0].id, CATS[1].id],
      lineage: [CATS[0].id, CATS[1].id],
      stray: {
        species: 'cat',
        sheet: `cat/${SPECIES.cat.sheets[0]}`,
        name: STRAY_NAMES.cat[0],
        skill: CATS[0].id,
        temper: STRAY_TEMPERS[0],
        food: STRAY_FOODS[0].id,
      },
      recipient: {kind: 'character', name: '사현서', place: 'sailport'},
      at: adoptAt,
    },
    {
      id: DOGS[0].id,
      points: 2,
      minutes: 30,
      fedDay: 0,
      firsts: [],
      nickname: '보리',
      recipient: {kind: 'extra', name: '사과울 빵집 아주머니', place: 'orchardfold'},
      at: adoptAt,
    },
  ];
  validateRecord(s);

  // 입양 당일/1일차에는 아직 첫 소식이 오지 않음
  s.clock.elapsedMinutes = 2 * DAY;
  syncMailState(s);
  assert.equal(mailState(s).inbox.filter(m => m.topicId === 'pet_settle').length, 0);

  // 입양 후 2일 경과(3일차) -> 첫 입양 가정(사현서) 첫 적응·질문 편지 발송
  s.clock.elapsedMinutes = 3 * DAY;
  syncMailState(s);
  const fixedPetMail = mailState(s).inbox.find(m => m.from === '사현서' && m.topicId === 'pet_settle');
  assert.ok(fixedPetMail, 'fixed NPC adopter sends pet_settle letter even at low affinity');
  assert.equal(fixedPetMail.fromKind, 'fixed');
  assert.ok(fixedPetMail.must.some(line => line.includes('치즈')));
  assert.ok(fixedPetMail.must.some(line => line.includes('질문')));

  const fixedReq = buildMailRequest(s, fixedPetMail.id);
  assert.ok(Array.isArray(fixedReq.context.adoptedPets) && fixedReq.context.adoptedPets.length === 1);
  assert.match(fixedReq.context.adoptedPets[0], /치즈.*고양이/);
  assert.match(fixedReq.context.adoptedPets[0], /입양일 \d{4}년 \d{1,2}월 \d{1,2}일/);
  assert.match(fixedReq.context.adoptedPets[0], /생일 \d{4}년 \d{1,2}월 \d{1,2}일/);
  assert.ok(fixedReq.prompt.length <= 5000);
  const fixedAdopted = adoptedPetsFor(s, '사현서', s.clock.elapsedMinutes);
  assert.equal(fixedAdopted[0].isFixedNpc, true);
  assert.ok(fixedAdopted[0].adoptedDate && fixedAdopted[0].bornDate);

  // 다음 날(4일차) -> 바깥 입양 가정(사과울 빵집 아주머니) 첫 적응·질문 편지 발송 (하루 1통 제한 준수)
  s.clock.elapsedMinutes = 4 * DAY;
  syncMailState(s);
  const resPetMail = mailState(s).inbox.find(m => m.from === '사과울 빵집 아주머니' && m.topicId === 'pet_settle');
  assert.ok(resPetMail, 'extra resident household sends pet_settle letter');
  assert.equal(resPetMail.fromKind, 'resident');
  assert.equal(resPetMail.kind, 'resident');
  assert.equal(resPetMail.fromPlace, '사과울');
  assert.ok(resPetMail.must.some(line => line.includes('보리')));

  const resReq = buildMailRequest(s, resPetMail.id);
  assert.match(resReq.context.sender, /반려동물을 입양한 집/);
  assert.match(resReq.context.bond, /입양/);
  assert.ok(resReq.context.adoptedPets[0].includes('보리') && resReq.context.adoptedPets[0].includes('강아지'));
  assert.match(buildFallbackLetter(s, resPetMail).paragraphs[0], /입양한 아이 소식/);
  validateRecord(s);

  // 입양 후 11일(12일차) -> 친밀도가 낮은 사현서도 주기적 성장 근황(pet_update) 편지를 보낸다.
  openMailEntry(s, fixedPetMail.id, buildFallbackLetter(s, fixedPetMail));
  s.clock.elapsedMinutes = 12 * DAY;
  syncMailState(s);
  const growthMail = mailState(s).inbox.find(m => m.from === '사현서' && m.topicId === 'pet_update');
  assert.ok(growthMail, 'low-affinity fixed NPC adopter sends periodic pet_update letter');

  // 다시 데려오면(homes에서 제거) 더 이상 adoptedPets에 잡히지 않는다.
  s.tower.cats.homes = [];
  assert.deepEqual(adoptedPetsFor(s, '사현서'), []);
});
