// 시작 소속(Life Path) 정본 데이터.
// 순환 참조를 피하기 위해 다른 게임 모듈을 불러오지 않는다.
// 기존 가나안 간부(CANAAN_POSTS)는 하위 호환을 위해 같은 구조로 내보낸다.

export const AFFILIATION_VERSION = 1;

export const CORE_CITIES = Object.freeze(['bellgate', 'redforge', 'sailport', 'floodgarden']);

export const AFFILIATION_ITEMS = Object.freeze({
  bellwatchSeal: 'item.town.bellwatch-seal',
  caravanPass: 'item.town.caravan-pass',
  whitebellRosary: 'item.town.whitebell-rosary',
  outcastTally: 'item.town.outcast-tally',
  canaanWaymark: 'item.town.canaan-waymark',
});

export const CANAAN_POSTS = Object.freeze({
  procession: Object.freeze({name: '성소 인도관', superior: '모세'}),
  greenhouse: Object.freeze({name: '독초원 감찰관', superior: '미리암'}),
  newroad: Object.freeze({name: '파쇄조 지휘관', superior: '카인'}),
});

export const OUTCAST_INITIAL_DEBT = 80;
export const WHITEBELL_GUILD_FEE = 15;
export const CARAVAN_DUTY_INTERVAL_DAYS = 7;

export const AFFILIATION_GROUPS = Object.freeze({
  bellwatch: Object.freeze({
    id: 'bellwatch',
    name: '종루·주민회',
    shortName: '종루',
    badgeTone: 'info',
    summary: '종문성 주민회와 분쟁 기록·구난 실무를 맡는 공식 행정 라인.',
    perkSummary: '종루 소식 착수 시 기본 근거 +1 · 열꽃성 검역 간소화 · 4개 중심 도시 단골 +2',
    tradeoffSummary: '마고·비공식 상점 +20% · 가나안 초대 문턱 상승(75+) · 공직 규율 경고(3회 시 혜택 정지)',
    discovered: Object.freeze(['bellgate', 'redforge', 'sailport']),
    startCoins: 10,
    allies: Object.freeze(['위새봄', '주연호', '사공묵', '남궁헌']),
    allyScore: 20,
    superiorScore: 35,
    rivals: Object.freeze(['모세', '미리암', '카인']),
    rivalScore: -20,
    meter: Object.freeze({
      key: 'discipline',
      label: '규율 경고',
      max: 3,
      suspendAt: 3,
      hint: '규율 경고가 3에 닿으면 종문성에서 소명 사건을 마칠 때까지 공직 혜택이 멈춘다.',
    }),
    posts: Object.freeze({
      clerk: Object.freeze({
        id: 'clerk',
        name: '주민회 서기보',
        superior: '위새봄',
        defaultStartPlace: 'bellgate',
        defaultStartLabel: '종문성',
        startItems: Object.freeze([AFFILIATION_ITEMS.bellwatchSeal]),
        bonusEvidenceKind: 'record',
        hint: '주민회 회합과 장부 대조를 맡는다. 위새봄과 가깝고 기록 근거에 강하다.',
      }),
      arbiter: Object.freeze({
        id: 'arbiter',
        name: '분쟁 기록관',
        superior: '주연호',
        defaultStartPlace: 'bellgate',
        defaultStartLabel: '종문성',
        startItems: Object.freeze([AFFILIATION_ITEMS.bellwatchSeal]),
        bonusEvidenceKind: 'record',
        hint: '층간 분쟁과 사건 진술을 대조한다. 주연호와 가깝고 기록 근거에 강하다.',
      }),
      rescuer: Object.freeze({
        id: 'rescuer',
        name: '구난소 연락원',
        superior: '사공묵',
        defaultStartPlace: 'bellgate',
        defaultStartLabel: '종문성',
        startItems: Object.freeze([AFFILIATION_ITEMS.bellwatchSeal]),
        bonusEvidenceKind: 'testimony',
        hint: '종루 구난소와 피난 행렬의 연락을 맡는다. 사공묵과 가깝고 증언 근거에 강하다.',
      }),
    }),
  }),

  caravan: Object.freeze({
    id: 'caravan',
    name: '항로·대상로 조합',
    shortName: '조합',
    badgeTone: 'accent',
    summary: '돛승강기 항로와 네갈래 대상로를 잇는 운송·교역 조합원.',
    perkSummary: '이동 시간 −15% · 특산품 매입 −10% / 타 지역 매도 +20% · 시작 자금 18닢',
    tradeoffSummary: '7일마다 조합 물류 보고 의무(미이행 시 혜택 정지) · 0층 길드 무료 초행 보급 제외',
    discovered: Object.freeze(['bellgate', 'orchardfold', 'fourways', 'sailport', 'redforge']),
    startCoins: 18,
    allies: Object.freeze(['차무연', '백해든', '강서하', '윤가람', '탁나비']),
    allyScore: 20,
    superiorScore: 35,
    rivals: Object.freeze([]),
    rivalScore: 0,
    meter: Object.freeze({
      key: 'duty',
      label: '운송 당번',
      max: CARAVAN_DUTY_INTERVAL_DAYS,
      suspendAt: CARAVAN_DUTY_INTERVAL_DAYS,
      hint: '7일 안에 돛나루·네갈래·노을쇠 조합 창구에 물류 보고를 하지 않으면 이동·교역 혜택이 멈춘다.',
    }),
    posts: Object.freeze({
      deckhand: Object.freeze({
        id: 'deckhand',
        name: '돛승강기 선원',
        superior: '차무연',
        defaultStartPlace: 'sailport',
        defaultStartLabel: '돛나루',
        startItems: Object.freeze([AFFILIATION_ITEMS.caravanPass]),
        hint: '돛나루 승강항에서 배와 상승풍을 다룬다. 차무연과 가깝게 시작한다.',
      }),
      wainwright: Object.freeze({
        id: 'wainwright',
        name: '수레·철물공',
        superior: '백해든',
        defaultStartPlace: 'redforge',
        defaultStartLabel: '노을쇠',
        startItems: Object.freeze([AFFILIATION_ITEMS.caravanPass]),
        hint: '노을쇠 권양기와 철수레 축을 손본다. 백해든과 가깝게 시작한다.',
      }),
      broker: Object.freeze({
        id: 'broker',
        name: '대상로 거간',
        superior: '도톰',
        defaultStartPlace: 'fourways',
        defaultStartLabel: '네갈래',
        startItems: Object.freeze([AFFILIATION_ITEMS.caravanPass]),
        hint: '네갈래 역참에서 먼 땅 상단의 짐과 값을 맞춘다. 교역 시세에 밝다.',
      }),
    }),
  }),

  whitebell: Object.freeze({
    id: 'whitebell',
    name: '백종 수도회 · 요양소',
    shortName: '수도회',
    badgeTone: 'success',
    summary: '멈춤과 쉼을 가르치는 눈마루 백종 수도회와 요양·격리 구호진.',
    perkSummary: '한기·열기 장비 시작 지급 · 휴식/응급 회복 +30% · 눈마루·열꽃성 무료 숙박',
    tradeoffSummary: '탑 신규 층 돌파마다 교단의 시선 +1(5 누적 시 혜택 정지 → 눈마루 변론 필요) · 길드 등록비 15닢',
    discovered: Object.freeze(['snowcrest', 'charwood', 'feverbloom', 'bellgate']),
    startCoins: 8,
    allies: Object.freeze(['해원결', '권파도', '천태율', '편도아']),
    allyScore: 20,
    superiorScore: 35,
    rivals: Object.freeze([]),
    rivalScore: 0,
    meter: Object.freeze({
      key: 'scrutiny',
      label: '교단의 시선',
      max: 5,
      suspendAt: 5,
      hint: '탑 신규 층을 오를 때마다 1씩 쌓인다. 5에 닿으면 눈마루 회랑에서 변론·참회할 때까지 수도회 혜택이 멈춘다.',
    }),
    posts: Object.freeze({
      pilgrim: Object.freeze({
        id: 'pilgrim',
        name: '백종 수도회 순례자',
        superior: '편도아',
        defaultStartPlace: 'snowcrest',
        defaultStartLabel: '눈마루',
        startItems: Object.freeze([AFFILIATION_ITEMS.whitebellRosary, 'item.town.fur-cloak']),
        hint: '눈마루 순례자 회랑에 적을 둔다. 설산 털외투를 지니고 시작한다.',
      }),
      attendant: Object.freeze({
        id: 'attendant',
        name: '요양소 간병인',
        superior: '해원결',
        defaultStartPlace: 'snowcrest',
        defaultStartLabel: '눈마루',
        startItems: Object.freeze([AFFILIATION_ITEMS.whitebellRosary, 'item.town.fur-cloak']),
        hint: '다친 등반자와 형질 환자를 돌본다. 해원결과 가깝고 털외투를 지니고 시작한다.',
      }),
      warden: Object.freeze({
        id: 'warden',
        name: '격리 구호원',
        superior: '권파도',
        defaultStartPlace: 'snowcrest',
        defaultStartLabel: '눈마루',
        startItems: Object.freeze([AFFILIATION_ITEMS.whitebellRosary, 'item.field.herb-mask']),
        hint: '열꽃성 검역과 격리 병동을 지킨다. 권파도와 가깝고 약초 마스크를 지니고 시작한다.',
      }),
    }),
  }),

  outcast: Object.freeze({
    id: 'outcast',
    name: '무적자 · 뒷골목',
    shortName: '무적자',
    badgeTone: 'danger',
    summary: '종루 장부 바깥에서 빚·밀거래·떠돌이 삶으로 버티는 경계인.',
    perkSummary: '마고·비공식 상점 −20% 할인 · 곁방/유적 보물·채집 우대 · 고수익 뒷골목 의뢰',
    tradeoffSummary: '시작 자금 2닢 · 중심 도시 여관 +2닢 · 길드 등록 전 신원 보증 필요 · 채무자(80닢 상환 전 공식 상점 +15% · 은행 예금 제한)',
    discovered: Object.freeze(['redforge', 'bellgate', 'tower0']),
    startCoins: 2,
    allies: Object.freeze([]),
    allyScore: 0,
    superiorScore: 20,
    rivals: Object.freeze(['위새봄', '주연호', '권파도']),
    rivalScore: -15,
    meter: Object.freeze({
      key: 'debt',
      label: '신원·채무',
      max: OUTCAST_INITIAL_DEBT,
      suspendAt: 1,
      hint: '노을쇠 뒷골목에서 신원 보증을 받거나 채무 80닢을 상환하면 공식 시설 제약이 풀린다.',
    }),
    posts: Object.freeze({
      debtor: Object.freeze({
        id: 'debtor',
        name: '빚을 진 등반자',
        superior: '도톰',
        defaultStartPlace: 'redforge',
        defaultStartLabel: '노을쇠',
        startItems: Object.freeze([AFFILIATION_ITEMS.outcastTally]),
        startDebt: OUTCAST_INITIAL_DEBT,
        hint: '동화 80닢의 빚을 안고 시작한다. 다 갚기 전까지 공식 상점이 비싸고 은행 예금이 막힌다.',
      }),
      smuggler: Object.freeze({
        id: 'smuggler',
        name: '유물 밀거래상',
        superior: '채이레',
        defaultStartPlace: 'redforge',
        defaultStartLabel: '노을쇠',
        startItems: Object.freeze([AFFILIATION_ITEMS.outcastTally]),
        startDebt: 0,
        hint: '장부에 안 올린 유물을 다룬다. 채이레와 안면이 있고 뒷골목 시세에 밝다.',
      }),
      wanderer: Object.freeze({
        id: 'wanderer',
        name: '장부 밖 떠돌이',
        superior: '마고',
        defaultStartPlace: 'redforge',
        defaultStartLabel: '노을쇠',
        startItems: Object.freeze([AFFILIATION_ITEMS.outcastTally]),
        startDebt: 0,
        hint: '어느 도시 명부에도 이름이 없다. 방랑 상인 마고와 오래된 거래선을 갖고 있다.',
      }),
    }),
  }),

  canaan: Object.freeze({
    id: 'canaan',
    name: '가나안 간부',
    shortName: '가나안',
    badgeTone: 'warning',
    summary: '기단 폐구역 지하 성소 「약속의 땅」을 이끄는 반체제 교단 간부.',
    perkSummary: '약속의 땅·비밀 길 즉시 개방 · 세 간부 동료 시작 · 성소 신표·직책 물품 · 비밀 임무',
    tradeoffSummary: '지상 이중생활 의심도(3+ 중심 도시 우회 필요 · 5 도달 시 은신 사건) · 간부 적대(-60) 시 성소 출입 금지',
    discovered: Object.freeze(['promisehold', 'bellgate', 'redforge']),
    startCoins: 8,
    allies: Object.freeze(['모세', '미리암', '카인']),
    allyScore: 30,
    superiorScore: 40,
    rivals: Object.freeze([]),
    rivalScore: 0,
    meter: Object.freeze({
      key: 'suspicion',
      label: '이중생활 의심도',
      max: 5,
      suspendAt: 3,
      hint: '종문성·노을쇠에서 정체가 새면 오른다. 3 이상이면 중심 도시 이용 시 우회가 필요하고, 5에 닿으면 은신 사건을 치러야 한다.',
    }),
    posts: Object.freeze({
      procession: Object.freeze({
        id: 'procession',
        ...CANAAN_POSTS.procession,
        defaultStartPlace: 'promisehold',
        defaultStartLabel: '약속의 땅',
        startItems: Object.freeze([AFFILIATION_ITEMS.canaanWaymark]),
        hint: '모세 곁에서 성소로 내려오는 재해 피해자들을 인도한다.',
      }),
      greenhouse: Object.freeze({
        id: 'greenhouse',
        ...CANAAN_POSTS.greenhouse,
        defaultStartPlace: 'promisehold',
        defaultStartLabel: '약속의 땅',
        startItems: Object.freeze([AFFILIATION_ITEMS.canaanWaymark, 'item.town.antidote-brew']),
        hint: '미리암과 색유리 독초원을 살피며 해독 달임을 챙긴다.',
      }),
      newroad: Object.freeze({
        id: 'newroad',
        ...CANAAN_POSTS.newroad,
        defaultStartPlace: 'promisehold',
        defaultStartLabel: '약속의 땅',
        startItems: Object.freeze([AFFILIATION_ITEMS.canaanWaymark, 'item.field.mine-prop']),
        hint: '카인과 파쇄갱 버팀목을 점검하며 기단 격벽 너머 길을 튼다.',
      }),
    }),
  }),
});

export const AFFILIATION_GROUP_ORDER = Object.freeze(['bellwatch', 'caravan', 'whitebell', 'outcast', 'canaan']);

export function parseAffiliationInput(value) {
  if (value == null || value === '') return null;
  const [group, post] = typeof value === 'string' ? value.split(':') : [value?.group, value?.post];
  const groupSpec = typeof group === 'string' && Object.hasOwn(AFFILIATION_GROUPS, group) ? AFFILIATION_GROUPS[group] : null;
  if (!groupSpec || typeof post !== 'string' || !Object.hasOwn(groupSpec.posts, post)) {
    throw Error('시작 소속을 다시 골라 줘.');
  }
  return {group, post};
}

export function affiliationMeta(affiliation) {
  if (!affiliation) return null;
  let parsed;
  try {
    parsed = parseAffiliationInput(affiliation);
  } catch {
    return null;
  }
  if (!parsed) return null;
  const group = AFFILIATION_GROUPS[parsed.group];
  const post = group.posts[parsed.post];
  return {group, post};
}

// 시작 위치 선택지: 소속 거점을 먼저 제공하고, 마지막에 항상 자율형 '종문성'을 제공한다.
export function startPlaceOptionsFor(affiliation) {
  const meta = affiliationMeta(affiliation);
  if (!meta) {
    return [{value: 'bellgate', label: '종문성 (자율 시작)', isDefault: true}];
  }
  const base = meta.post.defaultStartPlace;
  if (base === 'bellgate') {
    return [{value: 'bellgate', label: '종문성 (소속 거점 · 자율 시작)', isDefault: true}];
  }
  return [
    {value: base, label: `${meta.post.defaultStartLabel} (${meta.group.shortName} 거점)`, isDefault: true},
    {value: 'bellgate', label: '종문성 (자율 시작)', isDefault: false},
  ];
}

// createGame에서 사용할 실제 시작 위치.
// 기존 테스트 호환을 위해 startPlace가 생략된 가나안 간부 호출은 종문성으로 시작한다(UI는 거점을 기본 선택해 넘긴다).
export function resolveStartPlace(affiliation, requestedStartPlace = null) {
  const meta = affiliationMeta(affiliation);
  if (!meta) return 'bellgate';
  const allowed = new Set(startPlaceOptionsFor(meta.group.id + ':' + meta.post.id).map(o => o.value));
  if (typeof requestedStartPlace === 'string' && requestedStartPlace.trim()) {
    const clean = requestedStartPlace.trim();
    if (!allowed.has(clean)) throw Error('선택한 시작 소속에서 출발할 수 없는 장소야.');
    return clean;
  }
  if (meta.group.id === 'canaan') return 'bellgate';
  return meta.post.defaultStartPlace;
}
