// 시작 소속(Life Path) 전용 도시 사건 · 제약 해소 · 이탈 루트.
// city-exploration.js의 options()에 합류하며, 모델 없이 끝까지 진행할 수 있다.

import {
  activeAffiliation,
  adjustBellwatchDiscipline,
  adjustCanaanSuspicion,
  affiliationGroupId,
  caravanDutyDaysLeft,
  caravanDutyOverdue,
  grantOutcastGuildVouch,
  leaveAffiliation,
  markCaravanDutyReported,
  outcastDebt,
  payOutcastDebt,
  resetWhitebellScrutiny,
} from './affiliations.js';
import {formatMoney} from './currency.js';

function seenSet(state) {
  return new Set(
    (state?.log || [])
      .filter(line => line?.role === 'system' && typeof line.cityEvent === 'string')
      .map(line => line.cityEvent)
  );
}

function addCoins(state, amount) {
  if (!(amount > 0)) return;
  if (Number.isSafeInteger((state.field?.coins ?? 0) + amount)) {
    state.field.coins = (state.field?.coins ?? 0) + amount;
  }
}

export function affiliationActions(state) {
  const active = activeAffiliation(state);
  if (!active || !state?.place) return [];
  const {group, post, state: rec} = active;
  const place = state.place;
  const seen = seenSet(state);
  const actions = [];

  // ------------------------------------------------------------------ 1. 종루·주민회 (bellwatch)
  if (group.id === 'bellwatch') {
    if (place === 'bellgate' && !seen.has('aff-bellwatch-briefing')) {
      actions.push({
        id: 'aff-bellwatch-briefing',
        place: 'bellgate',
        label: '주민회 서기실에서 아침 층간 안건을 인계받는다',
        invitation: `종루광장 주민회 서기실 책상에 오늘의 층간 안건철이 쌓여 있다. ${post.superior}의 서명이 찍힌 첫 장에 네 이름이 적혀 있다.`,
        people: [post.superior],
        affinityShift: [{person: post.superior, points: 2}],
        prose: '서기실 등잔 아래서 오늘 내려온 층간 민원과 교량 하중 보고서를 훑는다. 직속 선배가 출입패 번호를 장부에 올리고, 종루 소식이 울릴 때 공식 열람 권한으로 첫 근거를 챙기는 요령을 일러 준다. 공직 수당으로 동화 6닢이 건네진다.',
        dialogue: [{speaker: post.superior, text: '출입패를 달았으면 장부 무게도 같이 지는 겁니다. 종이 울리면 남들보다 한 발 먼저 기록을 보십시오.'}],
        receipt: `종루·주민회 아침 인계 완료 · 직무 수당 동화 6닢 획득 · ${post.superior} 신뢰 +2.`,
        applyField(s) { addCoins(s, 6); },
      });
    }
    if (place === 'redforge' && !seen.has('aff-bellwatch-audit') && !seen.has('aff-bellwatch-look-away')) {
      actions.push({
        id: 'aff-bellwatch-audit',
        place: 'redforge',
        label: '노을쇠 미등록 야간 수레를 원칙대로 장부에 올린다',
        invitation: '노을쇠 공방 뒷골목에서 통행표 없는 야간 수레가 걸렸다. 짐꾼은 아이 약값 때문에 서둘렀다며 출입패를 본 얼굴로 사정한다.',
        people: ['주연호'],
        affinityShift: [{person: '주연호', points: 3}],
        prose: '사정을 끝까지 들은 뒤에도 규정에 따라 미등록 수레의 품목과 시각을 장부에 그대로 적는다. 대신 과태료 대신 분납 사유서를 함께 붙여 주었다. 종루 기록실에 보고를 마치자 직무 수당 동화 8닢이 정산된다.',
        dialogue: [{speaker: '주연호', text: '사유서를 같이 남기신 건 잘하셨습니다. 기록이 정확해야 다음 분쟁이 덜 아픕니다.'}],
        receipt: '노을쇠 미등록 수레를 원칙대로 보고했다 · 동화 8닢 획득 · 주연호 신뢰 +3.',
        applyField(s) { addCoins(s, 8); },
      });
      actions.push({
        id: 'aff-bellwatch-look-away',
        place: 'redforge',
        label: '야간 수레의 사정을 봐주고 장부에서 한 줄을 뺀다 (규율 경고 +1)',
        invitation: '노을쇠 공방 뒷골목에서 통행표 없는 야간 수레가 걸렸다. 짐꾼이 사례비를 쥐여 주며 오늘 한 번만 못 본 척해 달라고 청한다.',
        people: ['야간 수레꾼'],
        prose: '수레 바퀴 소리가 골목을 빠져나갈 때까지 장부를 덮어 둔다. 짐꾼이 고맙다며 동화 14닢을 손에 쥐여 주고 사라진다. 이튿날 보고서의 시간 공백을 본 종루 서기가 눈살을 찌푸리며 규율 경고를 한 줄 남긴다.',
        dialogue: [{speaker: '야간 수레꾼', text: '은혜는 잊지 않겠소. 뒷골목에서 필요할 때 꼭 값으리다.'}],
        receipt: '노을쇠 야간 수레를 눈감아 주었다 · 동화 14닢 획득 · 공직 규율 경고 +1.',
        applyField(s) {
          addCoins(s, 14);
          adjustBellwatchDiscipline(s, 1);
        },
      });
    }
    if (place === 'bellgate' && rec.discipline > 0) {
      actions.push({
        id: 'aff-bellwatch-hearing',
        place: 'bellgate',
        repeatable: true,
        fieldUtility: true,
        label: `종루 규율 소명 위원회에 출석해 경고를 푼다 (현재 ${rec.discipline}/3)`,
        invitation: '주민회 회랑 끝에 규율 소명 창구가 열려 있다. 쌓인 경고를 해명하고 서약서에 서명하면 정지된 공직 권한을 되돌릴 수 있다.',
        people: ['남궁헌'],
        prose: '남궁헌 앞에 앉아 지난 현장 판단의 경위를 조목조목 소명하고, 다음부터는 사유서를 빠뜨리지 않겠다는 서약서에 이름을 적는다. 경고 칸에 붉은 취소선이 그어지며 출입패 효력이 온전히 복구된다.',
        dialogue: [{speaker: '남궁헌', text: '현장이 늘 장부대로 돌아가진 않지요. 다만 선을 넘을 땐 기록부터 남기십시오.'}],
        receipt: '종루 규율 소명을 마쳐 규율 경고를 초기화했다 (0/3 · 공직 혜택 정상화).',
        applyField(s) { adjustBellwatchDiscipline(s, -3); },
      });
    }
    if (place === 'bellgate' && seen.has('aff-bellwatch-briefing')) {
      actions.push({
        id: 'aff-bellwatch-resign',
        place: 'bellgate',
        fieldUtility: true,
        label: '종루·주민회 출입패를 반납하고 자유 등반자가 된다 (소속 이탈)',
        invitation: '서기실 창구에 황동 출입패를 돌려놓으면 공직 혜택과 규율 제약 모두에서 벗어날 수 있다.',
        people: ['위새봄'],
        prose: '황동 출입패를 서기실 탁자 위에 가지런히 내려놓는다. 위새봄이 명부에서 직책 줄을 닫고, 자유 등반자 신분으로 전환되었음을 적어 준다. 이제 공직 규율도, 비공식 상인의 경계도 사라진다.',
        dialogue: [{speaker: '위새봄', text: '그동안 고생 많으셨습니다. 장부 밖에서도 길은 이어지니까요.'}],
        receipt: '종루·주민회 소속에서 물러나 자유 등반자가 되었다 (소속 혜택·제약 종료).',
        applyField(s) { leaveAffiliation(s); },
      });
    }
  }

  // ------------------------------------------------------------------ 2. 항로·대상로 조합 (caravan)
  if (group.id === 'caravan') {
    if (['sailport', 'fourways', 'redforge'].includes(place) && !seen.has('aff-caravan-manifest')) {
      const leadNpc = post.id === 'wainwright' ? '백해든' : '차무연';
      actions.push({
        id: 'aff-caravan-manifest',
        place,
        label: '운송 조합 첫 물류 운송장을 수령하고 노선을 확인한다',
        invitation: '조합 창구 게시판에 이번 주 승강로와 대상로 시세표가 새로 붙었다. 조합 통행증을 보여 주면 첫 운송장과 밑천을 챙길 수 있다.',
        people: [leadNpc],
        affinityShift: [{person: leadNpc, points: 2}],
        prose: '통행증에 날짜 도장을 찍고 본대륙 주요 마을의 특산 시세와 운임표를 받아 적는다. 7일마다 돛나루·네갈래·노을쇠 가운데 한 곳의 창구에 물류 보고를 넣어야 조합 이동·교역 혜택이 유지된다는 설명과 함께 착수금 동화 8닢을 받는다.',
        dialogue: [{speaker: leadNpc, text: '길은 바퀴가 구를 때만 살아 있어. 이레마다 한 번씩은 조합 창구에 얼굴 비추고 장부 맞춰 둬.'}],
        receipt: `운송 조합 첫 운송장 수령 · 착수금 동화 8닢 획득 · ${leadNpc} 신뢰 +2 · 물류 당번 기한 갱신.`,
        applyField(s) {
          addCoins(s, 8);
          markCaravanDutyReported(s);
        },
      });
    }
    if (['sailport', 'fourways', 'redforge'].includes(place) && (caravanDutyOverdue(state) || caravanDutyDaysLeft(state) <= 2)) {
      const overdue = caravanDutyOverdue(state);
      actions.push({
        id: 'aff-caravan-duty',
        place,
        repeatable: true,
        fieldUtility: true,
        label: overdue
          ? '조합 창구에 연체된 물류 보고를 마치고 당번을 갱신한다 (+5닢)'
          : `조합 창구에 정기 물류 보고를 마치고 당번 기한을 늘린다 (남은 ${caravanDutyDaysLeft(state)}일 · +5닢)`,
        invitation: '운송 조합 창구에서 각 마을 시세와 도로 상태를 정리하는 당번 차례다. 장부를 맞추고 나면 다음 이레 동안 조합 혜택이 유지된다.',
        people: ['조합 서기'],
        prose: '지나온 길의 노면 상태와 마을 특산품 시세를 조합 장부에 꼼꼼히 옮겨 적고, 밧줄과 수레 바퀴 점검을 거든다. 창구 서기가 통행증에 새 기한 도장을 찍고 당번 수당 동화 5닢을 내어 준다.',
        dialogue: [{speaker: '조합 서기', text: '보고 확인됐소. 다음 이레 동안 항로 할인과 도매 시세 그대로 쓰시면 되오.'}],
        receipt: '운송 조합 물류 보고 완료 · 당번 수당 동화 5닢 획득 · 이동/교역 혜택 7일 갱신.',
        applyField(s) {
          addCoins(s, 5);
          markCaravanDutyReported(s);
        },
      });
    }
    if (place === 'fourways' && seen.has('aff-caravan-manifest') && !seen.has('aff-caravan-charter')) {
      actions.push({
        id: 'aff-caravan-charter',
        place: 'fourways',
        label: '네갈래~돛나루 긴급 특산 수송 계약을 중개한다',
        invitation: '느릅나무 역참 앞에 발이 묶인 상단 마부가 급한 송장을 들고 서성인다. 조합 통행증이 있다면 돛나루 행 짐칸을 바로 배정해 줄 수 있다.',
        people: ['차무연', '백해든'],
        affinityShift: [{person: '차무연', points: 3}, {person: '백해든', points: 2}],
        prose: '조합 통행증을 내밀어 빈 철수레 한 칸과 돛나루 하역 순번을 맞물려 준다. 해가 지기 전에 짐이 제자리에 실렸고, 상단 주인이 약속한 중개 수수료 동화 18닢을 기분 좋게 치른다.',
        dialogue: [{speaker: '차무연', text: '딱 맞춰 꽂아 줬네. 다음 배 삯은 내가 넉넉히 쳐 줄게.'}],
        receipt: '네갈래~돛나루 긴급 특산 수송 중개 완료 · 중개 수수료 동화 18닢 획득 · 차무연 +3 · 백해든 +2.',
        applyField(s) {
          addCoins(s, 18);
          markCaravanDutyReported(s);
        },
      });
    }
    if (['sailport', 'fourways'].includes(place) && seen.has('aff-caravan-manifest')) {
      actions.push({
        id: 'aff-caravan-resign',
        place,
        fieldUtility: true,
        label: '운송 조합 통행증을 반납하고 자유 등반자가 된다 (소속 이탈)',
        invitation: '조합 창구에 통행증을 반납하면 이레마다 돌아오는 당번 의무와 조합 혜택이 함께 끝난다.',
        people: ['차무연'],
        prose: '통행증을 창구에 반납하고 조합 명부에서 이름을 내린다. 차무연이 어깨를 한 번 두드리며, 조합원이 아니어도 돛나루 배는 언제든 태워 주겠다고 웃는다.',
        dialogue: [{speaker: '차무연', text: '당번표에서 네 이름 지웠다. 바람 불 때 또 보자고.'}],
        receipt: '항로·대상로 조합에서 물러나 자유 등반자가 되었다 (소속 혜택·제약 종료).',
        applyField(s) { leaveAffiliation(s); },
      });
    }
  }

  // ------------------------------------------------------------------ 3. 백종 수도회 · 요양소 (whitebell)
  if (group.id === 'whitebell') {
    if (place === 'snowcrest' && !seen.has('aff-whitebell-vow')) {
      actions.push({
        id: 'aff-whitebell-vow',
        place: 'snowcrest',
        label: '눈마루 회랑에서 구호 서약을 올리고 약초 꾸러미를 챙긴다',
        invitation: `새벽 종소리가 잦아든 순례자 회랑에 흰 눈이 내려앉는다. ${post.superior}의 안내에 따라 구호 서약과 여행 채비를 마칠 차례다.`,
        people: [post.superior],
        affinityShift: [{person: post.superior, points: 2}],
        prose: '회랑 돌기둥 아래서 멈춤과 구호의 서약을 올린다. 탑을 오를수록 교단의 시선이 따라붙겠지만, 다친 이를 외면하지 않겠다는 다짐만큼은 흔들리지 않는다. 구호 꾸러미로 약초 다발 2묶음과 동화 4닢을 받아 챙긴다.',
        dialogue: [{speaker: post.superior, text: '어디까지 오르시든, 돌아와 쉴 자리는 회랑에 늘 남겨 두겠습니다.'}],
        receipt: `백종 수도회 구호 서약 완료 · 약초 다발 ×2 · 동화 4닢 획득 · ${post.superior} 신뢰 +2.`,
        applyField(s) {
          addCoins(s, 4);
          s.items['item.town.herb-bundle'] = (s.items['item.town.herb-bundle'] || 0) + 2;
        },
      });
    }
    if (place === 'feverbloom' && seen.has('aff-whitebell-vow') && !seen.has('aff-whitebell-relief')) {
      actions.push({
        id: 'aff-whitebell-relief',
        place: 'feverbloom',
        label: '열꽃성 검역 천막에서 야간 구호 당번을 선다',
        invitation: '열꽃성 검역 천막의 등잔이 밤새 꺼지지 않는다. 권파도와 해원결이 남긴 약재 장부를 정리하고 회복자 마을에 끓인 약탕을 전할 손이 필요하다.',
        people: ['권파도', '해원결'],
        affinityShift: [{person: '권파도', points: 3}, {person: '해원결', points: 3}],
        prose: '밤새 약초를 달여 검역 천막과 회복자 마을 문간에 나눠 둔다. 백종 수도회의 나무패 덕분에 문이 닫힌 집들도 조용히 약그릇을 받아 들인다. 새벽 교대 때 구호 활동비 동화 12닢이 정산된다.',
        dialogue: [
          {speaker: '권파도', text: '밤샘 당번 서 줘서 살았다. 덕분에 애들 숨 좀 돌렸네.'},
          {speaker: '해원결', text: '무리는 하지 마세요. 돌보는 사람도 쉬어야 합니다.'},
        ],
        receipt: '열꽃성 검역 천막 야간 구호 당번 완료 · 동화 12닢 획득 · 권파도 +3 · 해원결 +3.',
        applyField(s) { addCoins(s, 12); },
      });
    }
    if (place === 'snowcrest' && rec.scrutiny > 0) {
      actions.push({
        id: 'aff-whitebell-apologia',
        place: 'snowcrest',
        repeatable: true,
        fieldUtility: true,
        label: `눈마루 회랑에서 탑 등반의 이유를 변론하고 교단의 시선을 푼다 (현재 ${rec.scrutiny}/5)`,
        invitation: '대성당 앞마당에서 원로 수사가 탑에 오른 까닭을 묻는다. “무엇을 두고 왔기에 그 높은 곳까지 올랐느냐.”',
        people: ['백종 수도회 원로'],
        prose: '찬 눈바람 속에서 탑에 오른 까닭과 그 안에서 구해 낸 사람들의 이름을 차분히 답한다. 원로 수사는 한참 침묵하다가 나무패에 눈 한 줌을 털어 주고 고개를 끄덕인다. 교단의 의심이 걷히며 수도회의 무료 숙박과 구호 혜택이 복구된다.',
        dialogue: [{speaker: '백종 수도회 원로', text: '교만이 아니라 구하려는 걸음이었다면, 회랑의 문은 다시 열려 있소.'}],
        receipt: '눈마루 회랑에서 등반 이유를 변론해 교단의 시선을 풀었다 (0/5 · 수도회 혜택 정상화).',
        applyField(s) { resetWhitebellScrutiny(s); },
      });
    }
    if (place === 'snowcrest' && seen.has('aff-whitebell-vow')) {
      actions.push({
        id: 'aff-whitebell-resign',
        place: 'snowcrest',
        fieldUtility: true,
        label: '백종 수도회 나무패를 반납하고 자유 등반자가 된다 (소속 이탈)',
        invitation: '회랑 제단에 흰 자작나무 패를 돌려놓으면 교단 규율과 수도회 혜택 모두에서 벗어날 수 있다.',
        people: ['편도아'],
        prose: '흰 자작나무 패를 회랑 돌탁자 위에 내려놓는다. 이제 탑을 올라도 교단의 시선이 쌓이지 않으며, 길드 등록비 제약도 사라진다. 편도아가 눈길 조심하라며 외투 옷깃을 여며 준다.',
        dialogue: [{speaker: '편도아', text: '각자의 걸음이 있는 법입니다. 지치면 손님으로라도 다시 들르십시오.'}],
        receipt: '백종 수도회·요양소 소속에서 물러나 자유 등반자가 되었다 (소속 혜택·제약 종료).',
        applyField(s) { leaveAffiliation(s); },
      });
    }
  }

  // ------------------------------------------------------------------ 4. 무적자 · 뒷골목 (outcast)
  if (group.id === 'outcast') {
    if (place === 'redforge' && !rec.guildVouched) {
      actions.push({
        id: 'aff-outcast-vouch',
        place: 'redforge',
        label: '노을쇠 뒷골목 연줄을 통해 등반자 신원 보증서를 마련한다',
        invitation: '노을쇠 대장간 뒷골목에서 낡은 수레짐을 옮겨 주면, 공방 장인과 거간이 0층 길드에 통하는 임시 신원 보증서에 도장을 찍어 주겠다고 한다.',
        people: ['뒷골목 거간'],
        prose: '밤늦도록 공방 석탄 자루와 폐철을 정리해 주고 임시 신원 보증서를 받아 낸다. 정식 호적은 아니지만 0층 길드 서기가 이름 올리기를 거부하지 못할 만큼 탄탄한 보증이다. 중심 도시 여관의 신원 할증도 함께 풀린다.',
        dialogue: [{speaker: '뒷골목 거간', text: '자, 이 종이면 0층 길드 창구에서도 문전박대는 못 할 거요. 빚만 안 남기면 어디든 다닐 수 있지.'}],
        receipt: '노을쇠 뒷골목에서 신원 보증서를 확보했다 (0층 길드 등록 가능 · 중심 도시 여관 할증 해제).',
        applyField(s) { grantOutcastGuildVouch(s); },
      });
    }
    if (place === 'redforge' && outcastDebt(state) > 0) {
      const debt = outcastDebt(state);
      const coins = state.field?.coins ?? 0;
      const chunk = Math.min(debt, coins);
      const canPay = chunk >= Math.min(debt, 10);
      actions.push({
        id: 'aff-outcast-pay-debt',
        place: 'redforge',
        repeatable: true,
        fieldUtility: true,
        label: chunk >= debt
          ? `노을쇠 채권 장부에서 남은 빚 ${formatMoney(debt)}을 전액 상환한다`
          : `노을쇠 채권 장부에서 빚을 일부 상환한다 (남은 채무 ${formatMoney(debt)} · 현재 ${formatMoney(chunk)} 납부 가능)`,
        blocked: canPay ? '' : `최소 동화 ${Math.min(debt, 10)}닢 이상 모아야 상환할 수 있어 (보유 ${formatMoney(coins)}).`,
        invitation: `노을쇠 골목 끝 차용 장부 창구. 남은 빚 ${formatMoney(debt)}을 모두 갚으면 공식 상점 할증과 은행 예금 제한이 완전히 풀린다.`,
        people: ['채권 관리인'],
        prose: chunk >= debt
          ? '마지막 동화까지 탁자 위에 세어 올린다. 채권 관리인이 장부의 네 이름 위에 굵은 먹선을 긋고 차용 증서를 반으로 찢어 돌려준다. 마침내 빚의 굴레에서 벗어났다.'
          : '모아 둔 동화를 탁자 위에 세어 올린다. 채권 관리인이 장부 잔액을 고쳐 적고 날짜 도장을 찍어 준다. 빚이 한결 가벼워졌다.',
        dialogue: [{speaker: '채권 관리인', text: chunk >= debt ? '완제요. 이제 종루은행이든 정식 상점이든 눈치 보지 말고 다니시오.' : '남은 몫 적어 뒀소. 다 갚는 날 증서 찢어 주지.'}],
        receipt: chunk >= debt
          ? `노을쇠 채무 ${formatMoney(debt)} 전액 상환 완료! 공식 상점 할증(+15%) 및 종루은행 예금 제한이 영구 해제됐다.`
          : `노을쇠 채무 ${formatMoney(chunk)} 상환 · 남은 채무 ${formatMoney(debt - chunk)}.`,
        applyField(s) { payOutcastDebt(s, chunk); },
      });
    }
    if (place === 'redforge' && !seen.has('aff-outcast-blackmarket')) {
      actions.push({
        id: 'aff-outcast-blackmarket',
        place: 'redforge',
        label: '장부 밖 유물 감정을 중개하고 뒷골목 수수료를 챙긴다 (+24닢)',
        invitation: '노을쇠 폐철 창고 뒤에 정체불명의 유물 상자가 들어왔다. 채이레의 눈을 빌려 가짜만 골라내 주면 짭짤한 수수료를 받을 수 있다.',
        people: ['채이레'],
        affinityShift: [{person: '채이레', points: 3}],
        prose: '등잔을 낮춰 유물 표면의 각인과 흠집을 대조한다. 채이레가 턱짓으로 진품 둘과 모조품 하나를 가려내 주었고, 뒷골목 의뢰인이 군말 없이 수수료 동화 24닢을 치렀다.',
        dialogue: [{speaker: '채이레', text: '장부 바깥 물건일수록 눈을 더 크게 떠야 해. 이번 몫은 제법 괜찮군.'}],
        receipt: '뒷골목 유물 감정 중개 완료 · 수수료 동화 24닢 획득 · 채이레 신뢰 +3.',
        applyField(s) { addCoins(s, 24); },
      });
    }
    if (place === 'redforge' && rec.guildVouched && outcastDebt(state) === 0 && seen.has('aff-outcast-blackmarket')) {
      actions.push({
        id: 'aff-outcast-resign',
        place: 'redforge',
        fieldUtility: true,
        label: '노을쇠 차용표를 불태우고 뒷골목 신분을 청산한다 (소속 이탈)',
        invitation: '빚도 신원 문제도 모두 정리했다. 차용표를 화로에 태우면 뒷골목 할인과 함께 과거 신분도 말끔히 내려놓을 수 있다.',
        people: [],
        prose: '가죽끈 달린 차용표를 대장간 화로에 던져 넣는다. 불꽃이 짧게 튀어 오르며 뒷골목 시절의 마지막 흔적이 재가 된다. 이제 온전한 자유 등반자다.',
        dialogue: [],
        receipt: '무적자·뒷골목 신분을 완전히 청산하고 자유 등반자가 되었다 (소속 혜택·제약 종료).',
        applyField(s) { leaveAffiliation(s); },
      });
    }
  }

  // ------------------------------------------------------------------ 5. 가나안 간부 (canaan)
  if (group.id === 'canaan') {
    if (place === 'bellgate' && !seen.has('aff-canaan-smuggle-list')) {
      actions.push({
        id: 'aff-canaan-smuggle-list',
        place: 'bellgate',
        label: '종문성 폐구역 담장 너머에서 삭제된 구호 명부를 회수한다 (+14닢 · 의심도 +2)',
        invitation: '종문성 재개발 폐구역 담장 틈에 기름종이로 싼 명부 꾸러미가 숨겨져 있다. 순찰병의 눈을 피해 회수하면 성소에 큰 도움이 되지만, 지상 의심도가 올라갈 위험이 있다.',
        people: [post.superior],
        affinityShift: [{person: post.superior, points: 3}],
        prose: '순찰 교대가 어긋난 틈을 타 폐구역 담장 틈에서 기름종이 꾸러미를 빼낸다. 안에서 종루가 지워 둔 사상자 명부와 활동 자금 동화 14닢이 나온다. 빠져나오는 길, 골목 끝 종루 순찰병이 이쪽 뒷모습을 오래 쫓아 본다.',
        dialogue: [{speaker: post.superior, text: '위험한 걸음이었지만 꼭 필요한 명부였어. 며칠은 지상에서 눈을 좀 피해 다녀.'}],
        receipt: `가나안 비밀 임무 완료 · 삭제된 구호 명부 회수 · 동화 14닢 획득 · ${post.superior} 신뢰 +3 · 이중생활 의심도 +2.`,
        applyField(s) {
          addCoins(s, 14);
          adjustCanaanSuspicion(s, 2);
        },
      });
    }
    if (['promisehold', 'redforge'].includes(place) && rec.suspicion > 0) {
      actions.push({
        id: 'aff-canaan-cover-tracks',
        place,
        repeatable: true,
        fieldUtility: true,
        label: `성소 연락망으로 지상 순찰 흔적을 지운다 (현재 의심도 ${rec.suspicion}/5)`,
        invitation: '지상에서 쌓인 의심을 털어 낼 차례다. 카인과 성소 문지기가 동선과 신표 흔적을 정리해 주겠다고 한다.',
        people: ['카인'],
        prose: '카인과 함께 폐갱 출입 흔적을 지우고 지상에서 쓰던 외투와 통행 동선을 바꾼다. 종루 순찰대의 시선이 다른 구역으로 돌아가며 중심 도시에서의 우회 부담이 가라앉는다.',
        dialogue: [{speaker: '카인', text: '흔적은 깨끗이 덮었어. 당분간은 종문성 앞마당에서 신표만 덜렁거리지 마.'}],
        receipt: '가나안 지상 흔적을 정리해 이중생활 의심도를 초기화했다 (0/5).',
        applyField(s) { adjustCanaanSuspicion(s, -5); },
      });
    }
    if (place === 'promisehold' && seen.has('executive-council')) {
      actions.push({
        id: 'aff-canaan-defection',
        place: 'promisehold',
        fieldUtility: true,
        label: '지하 제단에 가나안 간부 직책을 내려놓는다 (소속 이탈)',
        invitation: '부서진 석조 제단 위에 간부 직책을 반납하면 가나안 간부 신분과 이중생활 의심도에서 벗어날 수 있다.',
        people: ['모세'],
        prose: '제단 돌턱에 간부 표식을 조용히 내려놓는다. 모세가 한참 동안 그 자리를 바라보다가 고개를 끄덕인다. 간부 직책은 내려놓았지만, 이 지하 성소에서 본 진실까지 지워지지는 않는다.',
        dialogue: [{speaker: '모세', text: '각자 버틸 수 있는 무게가 다르지. 원망하지 않아. 네 길로 가.'}],
        receipt: '가나안 간부 직책에서 물러나 자유 등반자가 되었다 (소속 혜택·의심도 제약 종료).',
        applyField(s) { leaveAffiliation(s); },
      });
    }
  }

  return actions;
}
