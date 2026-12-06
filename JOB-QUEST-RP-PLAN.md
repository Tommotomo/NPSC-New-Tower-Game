# NPSC 탑 등반 전직·각성 퀘스트 롤플레이 통합 기획

2026년 12월 6일 · 기획 확정 v2 · D1~D7 사용자 결정 반영(§9)
v2 변경: 수락 이후 내용 진행은 **무조건 롤플레이(장면 진행)**만 사용하도록 확정. 의뢰 창의 단계 진행 버튼(`job-step`)과 AI 모드의 둘러보기 스킵 버튼을 전면 제거하고, 비AI 모드에서도 의뢰 창이 아닌 장면 선택지·선언 입력으로 완주하도록 조정.

현재의 직업 이야기 58편(`job-quests.js`)은 의뢰 창에서 버튼을 눌러 15분과 정적 영수증 1줄을 찍는 미니게임에 머물러 있고, 전직과 각성(`job-system.js`)은 수첩 버튼 한 번으로 즉시 확정된다. 이 기획은 **전직·각성의 해금 조건 자체를 스승과 겪는 롤플레이 시험으로 편입**하고, **수락 이후의 모든 내용 진행·분기 선택·결말·전직 확정을 오직 롤플레이 장면 안에서만 해결**하도록 시스템을 재설계한다.

목표는 등반자가 새 직업을 얻거나 각성할 때 "의뢰 창에서 버튼을 눌렀다"가 아니라 **"돛나루 난간에서 차무연과 바람을 짚고 향표를 매달아 정찰병이 되었다"**는 실제 장면과 인연의 기억으로 남게 하는 것이다.

| 번호 | 항목 | 플레이어에게 생기는 변화 |
| --- | --- | --- |
| J1 | 전직·각성 해금 시험 | 기본직(Lv.15) · 전문직(Lv.30) · 1차(Lv.50) · 2차(Lv.75) · 최종 각성(Lv.100) 모두 스승과의 롤플레이 시험을 통과해야 해금된다 |
| J2 | 입문 수습 전수 | 기본직 1편 시험의 기술 단계에서는 스승이 기술을 임시 전수해 수첩 버튼으로 시연한다. 시험을 마치면 정식 기본직과 무기를 얻는다 |
| J3 | 의뢰 창 진행 버튼 폐지 | 수락 후 의뢰 창에서 단계를 누르는 버튼(`job-step`)을 완전히 없앤다. 의뢰 창은 수락·중단·현재 목표 추적만 맡고, 진행은 무조건 장면 롤플레이로 한다 |
| J4 | 자유 RP 완결 | 해당 장소에서 스승과 대화·행동·선택하면 모델(`questUpdates`)이 근거 문장과 함께 단계·분기·결말·보상·전직까지 한 흐름으로 정산한다 |
| J5 | 기술 시연의 장면화 | 기술 단계는 직업 수첩 버튼(`useJobSkill`) 정본을 유지하되, 시험 장소에서 쓰면 장면 턴으로 이어져 스승 앞에서 기술을 펼치는 장면이 서술된다 |
| J6 | 스승 현장 캐스팅 | 시험 장소에 도착하면 스승(또는 3편 대리 의뢰인)이 자동으로 현장에 우선 등장하며, 이미 동행 중이면 함께 현장에 선 채 시험을 시작한다 |
| J7 | 2차·최종 각성 시련 | Lv.75(2차 각성) · Lv.100(최종 각성, 100층 인장 연계)에 30갈래별 스승 대면 각성 시련(4·5편)을 추가한다 |
| J8 | 호환·기억·되돌리기 | 기존 세이브의 기완료 전직 단계는 유지한다. 시험 선택·기념품·전직 사실이 스승과의 후속 장면과 기억 쪽지에 반영되며 턴 되돌리기도 원자적으로 동작한다 |

---

## 1 설계 원칙

### 수락 이후 무조건 롤플레이 진행
- **의뢰 창 단계 버튼(`job-step`)을 전면 폐지한다.** 의뢰 창(등반자 수첩 Ⅲ 임무 / 현장 수첩 의뢰)에서는 시험을 **수락**하거나 **중단(취소)**하고 현재 목표·장소·스승을 확인하는 것만 할 수 있다. 수락한 뒤 내용 진행은 예외 없이 **장면(롤플레이)**에서 일어난다.
- **AI 모드에서는 스킵용 버튼 없이 순수 롤플레이로 진행한다.** 시험 장소에 도착하면 스승이 장면에 등장하고, 등반자가 대사와 행동을 직접 입력해(또는 일반 모드에서 AI가 장면에 맞춰 제시한 선택지 `choices`로) 단계를 밟고 선택하며 결말을 맞는다. AI 모드에서는 '둘러보기'나 '원정 행동'에도 직업 시험 단계를 건너뛰는 버튼을 띄우지 않는다.
- **비AI 모드(기본 서술)에서도 의뢰 창 버튼 없이 장면 안에서 완주한다.** AI 모델 없이 플레이할 때는 의뢰 창이 아니라 **장면 하단 선택지(`choices`)**와 **장면 입력창 선언 매칭**으로 현재 시험 단계의 행동 문장을 보내면, 기본 서술(원고 기반 지문 + 스승 대사)이 장면 턴으로 펼쳐지며 끝까지 완주한다.
- **기술 규칙의 정본은 직업 수첩이다.** 기술 시연 단계(`skill`)는 MP·쿨다운·이능/형질 응용을 관리하는 수첩 버튼(`useJobSkill`)으로만 완료된다. 장면 모델이 말만으로 기술 단계를 건너뛸 수 없다. 대신 시험 장소에서 수첩 버튼을 누르면 시스템 로그 1줄로 끝나지 않고 곧바로 장면 턴이 열려 시연 롤플레이 장면이 서술된다.
- **시간과 교전 규칙을 따른다.** 수락·중단·수첩 열람은 0분, 자유 RP 진행은 5분(`WORLD_MINUTES.action`, 또는 RP 집중 모드의 서술 시각), 기술 시연은 5분(`WORLD_MINUTES.skill`), 비AI 장면 선택지 진행은 15분(`JOB_QUEST_MINUTES`)이다. 교전 중(`combatEngaged`)에는 직업 시험 단계를 진행할 수 없다.

### 강제 해금의 공정성과 무잠금 보장
- **소프트락을 허용하지 않는다.**
  - 38층 요양소가 배경인 시험(`jq.priest.2`, `jq.darkknight.3`, `jq.chronomancer.3`, `jq.healer.3`, 및 해당 갈래 4·5편)은 등반자가 아직 38층에 도달하지 않았을 때 대체 거점(`fallback`)에서 진행할 수 있게 보장한다(§2.4).
  - 치유 계열 기술(`effect: 'recover'`, 예: `priest-15`, `healer-30`, `apothecary-30`)은 현재 HP가 가득 차 있어도 직업 시험 시연 단계에서는 **"환자 치료/시범 시연"**으로 발동할 수 있게 예외 허용한다.
  - 시험을 중단(취소)해도 영구 잠금이나 벌칙은 없다. 1편 입문 시험은 취소 후 다른 기본직 시험으로 즉시 바꿀 수 있다.
- **기존 세이브를 존중한다.** 업데이트 전에 이미 전직·각성을 마친 단계는 절대 강등하거나 잠그지 않는다. 앞으로 새로 밟는 다음 단계부터 시험을 요구하며, 구 세이브에서 앞선 편(예: 1·2편)을 안 깼더라도 현재 단계의 다음 시험(예: 3편)이 바로 열리게 완화한다(§7.3).

### 세계관 경계
- [종루 소식 기획](WORLD-EVENTS-PLAN.md)과 도시록 정본의 원칙을 그대로 따른다.
- 전직·각성 시험은 생체 형질이나 이능 등급으로 사람의 권리·자격을 차별하지 않는다.
- 100층 귀환의 저울문과 인류 최고 공략 기록(100층)의 정본을 훼손하지 않는다. 최종 각성(5편)은 100층 귀환자의 인장을 얻은 뒤 스승과 대면하는 구조로 기존 규칙과 맞춘다.

---

## 2 J1 · J2 · J7 전직 7단계 × 롤플레이 시험 체계

### 2.1 단계별 해금 매핑

| 단계 | 마일스톤 | 레벨 · 숙련치 · 탑 조건 | 필수 롤플레이 시험 | 수락 가능 시점 | 확정 방식 |
| --- | --- | --- | --- | --- | --- |
| 1 | **기본직** (및 추가 직업 2~4칸) | Lv.15 (추가 칸 Lv.50·100·150) · 빈 직업 칸 | **1편 입문 시험** (`jq.<job>.1`, 14종) | 빈 칸 열림 즉시 (Lv.15 / 50 / 100 / 150) | 1편 완결 장면에서 **즉시 기본직 전직 확정** (무기·기술 영구 습득) |
| 2 | **전문직** | Lv.30 · 해당 직업 숙련치 | **2편 갈림길 시험** (`jq.<job>.2`, 14종) | 해당 직업 `stage >= 1` · Lv.25부터 선발 수락 가능 | 2편 완결로 **전문직 자격 해금**. Lv.30·숙련치 충족 시 수첩에서 **원하는 갈래 자유 선택** |
| 3 | **1차 각성** | Lv.50 · 해당 직업 숙련치 | **3편 전수 시험** (`jq.<branch>.3`, 30종) | 해당 갈래 `stage >= 2` · Lv.45부터 선발 수락 가능 | 조건 충족 시 3편 완결 장면에서 **즉시 1차 각성 확정** (미달 시 자격 해금 후 조건 충족 시 수첩 확정) |
| 4 | **2차 각성** | Lv.75 · 해당 직업 숙련치 | **4편 2차 각성 시련** (`jq.<branch>.4`, 30종) | 해당 갈래 `stage >= 3` · Lv.70부터 선발 수락 가능 | 조건 충족 시 4편 완결 장면에서 **즉시 2차 각성 확정** (미달 시 자격 해금) |
| 5 | **최종 각성** | Lv.100 · 숙련치 · **100층 귀환자의 인장** | **5편 최종 각성 시련** (`jq.<branch>.5`, 30종) | 해당 갈래 `stage >= 4` · Lv.95 & 100층 저울문 개방 | 조건 충족 시 5편 완결 장면에서 **즉시 최종 각성 확정** (미달 시 자격 해금) |
| 6 | **개척기 창안** | Lv.150 · 101층 이상 미답지 탐사 · 5단계 직업 보유 | 별도 강제 시험 없음 (기존 탑 탐사 조건 유지) | — | 수첩 확정 후 직후 장면에 `recentCareerEvent` 반영 |
| 7 | **개척기 전승** | Lv.200 · 200층 정상 조우 완료 | 별도 강제 시험 없음 (기존 정상 완료 조건 유지) | — | 수첩 확정 후 직후 장면에 `recentCareerEvent` 반영 |

### 2.2 1편 기본직 입문 시험과 '수습 전수(Trial Skill)'
현재 1편 14종은 모두 중간에 `{skill: 'base'}` 단계를 포함한다(`alchemist.1`과 `merchant.1`은 1번째 단계, 나머지 12직업은 2번째 단계). 기본직 전직 *전*에 1편을 수행하므로 아래 규칙으로 매끄럽게 연결한다.

1. **입문 지원(수락) 제약**:
   - 빈 직업 칸(`openSlots > 0`, 첫 직업은 `level >= 15`)이 있을 때 아직 배우지 않은 기본직의 1편을 수락할 수 있다.
   - **1편 입문 시험은 동시에 1직업만 진행**할 수 있다. 다른 직업을 시험해 보고 싶으면 진행 중인 1편을 취소(0분, 벌칙 없음)한 뒤 다른 직업 1편을 수락한다.
2. **수습 전수 활성화 조건**:
   - 활성 1편의 **현재 대기 중인 단계가 `skill: 'base'`일 때만** 그 기본직의 대표 기술이 직업 수첩에 **`입문 시연`** 카드로 임시 열린다.
   - `alchemist.1`(물버들뜰)과 `merchant.1`(종문성)은 0단계가 `skill: 'base'`이므로 수락 직후 그 장소에서 곧바로 시연할 수 있고, 나머지 12직업은 0단계(스승과 현장 첫 걸음)를 롤플레이로 마친 직후 스승이 수습 자세를 가르쳐 주어 1단계에서 시연한다.
   - **장소 한정**: `atStepPlace(state, step)`이 참일 때만 시연 버튼을 누를 수 있다. 다른 층이나 던전으로 수습 기술을 들고 나가 파밍하는 어뷰징을 원천 차단한다.
   - **장비·체력 면제**: 아직 정식 무기를 받기 전이므로, 입문 시연 중에는 스승이 빌려준 수습 도구를 쓰는 것으로 처리해 무기 착용 검사를 면제한다. `recover` 계열(`priest-15`)은 HP가 가득 찬 상태에서도 환자 대상 시연으로 발동할 수 있다.
3. **1편 완결 시 자동 기본직 전직**:
   - 1편의 마지막 단계를 장면 롤플레이로 완결하면 동화(10닢)·기념품·스승 호감도(+3)·XP(200 XP)를 정산하고, 같은 턴 안에서 `learnJob` 규칙으로 **정식 기본직 전직을 즉시 확정**한다(직업 칸 등록, 주무기·보조무기 지급, 대표 기술 영구 습득).
   - 둘째~넷째 직업의 1편을 완결한 경우에도 새 직업 칸에 등록되고 무기·기술을 지급한다(직업 전환은 전투 밖 0턴이므로 수첩에서 언제든 본직으로 돌아갈 수 있다).

### 2.3 2편 전문직 시험과 '스승이 본 길'
- 2편은 Lv.25부터 열리며 마지막 단계(`choose`)에서 그 직업의 전문직 갈래에 대응하는 2~3가지 현장 대응 방식 중 하나를 장면 롤플레이로 선택해 완결한다.
- 2편 완결 시 **해당 직업의 전문직 전직 자격**이 해금된다.
- 등반자가 2편에서 고른 방식은 **강제 고정이 아니라 "스승이 본 길"**로 남는다.
  - 직업 수첩의 전문직 후보 카드에 스승의 관찰 문구가 표시된다(기존 `mentorSuggestedBranch` 유지).
  - **추가(RP 반영)**: 스승과 다시 만나거나 전문직을 확정한 직후 장면의 `mentorHistory` / `recentCareerEvent`에 2편 선택과 실제 선택한 전문직이 함께 전달된다. 스승이 본 길과 같은 갈래를 택했다면 그날의 선택을 회상하고, 다른 갈래를 택했다면 등반자가 스스로 고른 길을 인정하는 대사로 이어진다.

### 2.4 3편 1차 각성 시험과 38층 Fallback 보완
- 기존 3편 30종 가운데 3편(`jq.darkknight.3`, `jq.chronomancer.3`, `jq.healer.3`)은 `place: 'tower38'`에 `fallback`이 없다.
- 3편이 1차 각성(Lv.50)의 필수 조건이 되므로, 바깥 마을 탐방·의뢰 위주로 Lv.50에 도달한 등반자가 38층 미도달로 각성이 막히지 않도록 아래 `fallback`을 추가한다(`tower.highestFloor < 38`일 때 적용):
  - `jq.chronomancer.3` · `jq.healer.3` (의뢰인 `해원결`): `fallback: 'sailport'` (2편과 같은 돛나루 계단참 출장 진료 설정 유지)
  - `jq.darkknight.3` (의뢰인 `권파도`): `fallback: 'bellgate'` (종문성 구난소 임시 격리실 야간 순찰 협조)
- 38층 이상에 도달한 등반자는 기존대로 38층 요양소에서 진행한다.

### 2.5 4편(2차 각성, Lv.75) · 5편(최종 각성, Lv.100) 스승 대면 각성 시련
30갈래 전부의 각성기 이름·효과·칭호·스승이 이미 [job-catalog.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/game/job-catalog.js)에 정본으로 존재한다. 1차 구현에서는 이 정본 데이터를 바탕으로 **30갈래별 4편·5편 시련을 구조화 생성**하고, 추후 도시록에서 갈래별 전용 문학 원고를 개별 덮어쓰기(override)할 수 있게 열어 둔다.

| 편 | ID 형식 | 대상 | 해금 조건 | 단계 구성 (2단계) | 보상 |
| --- | --- | --- | --- | --- | --- |
| **4편 (2차 각성)** | `jq.<branch>.4` | 30갈래 | 해당 갈래 `stage >= 3` · Lv.70+ (구 세이브는 3편 미완료 허용) | ① `skill: 'awaken1'` — 스승(또는 3편 대리 스승) 거점에서 **1차 각성기(Lv.50 기술)** 시연<br>② **각성 문답 · 결심 선택** — 2차 각성기(`awakenings[1]`)의 화두를 놓고 스승과 대면 RP(2가지 각오 축 중 하나로 응답) | 동화 50닢 · 600 XP · 스승 호감도 +8 · 2차 각성 자격(Lv.75+숙련치 충족 시 즉시 각성) |
| **5편 (최종 각성)** | `jq.<branch>.5` | 30갈래 | 해당 갈래 `stage >= 4` · Lv.95+ · **100층 귀환자의 인장**(`gate100Opened`) | ① `skill: 'awaken2'` — 스승에게 100층 귀환자의 인장을 보이고 **2차 각성기(Lv.75 기술)** 시연<br>② **최종 전수 의식** — 스승이 등반자를 `titles[2]`(최종 칭호)로 인정하고 **최종 각성기(`awakenings[2]`)**를 맡기는 대면 RP | 동화 80닢 · 800 XP · 스승 호감도 +10 · 최종 각성 기념품(30갈래별 증표) · 최종 각성 자격(Lv.100+숙련치 충족 시 즉시 각성) |

- 4·5편 장소 규칙: 해당 갈래 3편의 장소(`fallback` 포함) 또는 스승 기본 거점(`JOB_CATALOG.training.place`)을 쓴다. 상인(`merchant`)은 `mago`(마고의 수레 또는 0층 문턱도시)를 사용한다.
- `JOB_QUEST_REWARDS`와 `JOB_QUEST_BONUS_XP`에 4편(`xp: 600, bonus: 500, coins: 50, affinity: 8`) · 5편(`xp: 800, bonus: 700, coins: 80, affinity: 10`)을 추가한다.

### 2.6 여러 직업(Lv.50 · 100 · 150) 규칙
- 둘째~넷째 직업도 본직과 똑같이 **1편(입문 시험) → 2편(전문직 시험) → 3·4·5편(각성 시련)**을 밟아 습득·성장한다.
- 동시에 수락해 둘 수 있는 직업 시험 수:
  - **1편 입문 시험**: 동시 최대 1건 (빈 칸 1개를 위한 지원).
  - **2~5편 상위 시험**: 이미 배운 직업마다 1건씩 동시 진행 가능(장면 JSON에는 **현재 장소의 활성 시험**을 전체 전송하고 다른 장소의 활성 시험은 1줄 요약만 보낸다).

---

## 3 J3 · J4 · J5 진행 경로 설계 — 수락 이후 100% 롤플레이 진행

수락 이후의 모든 시험 진행은 의뢰 창 버튼이 아니라 **장면 루프(`advanceScene`)**를 통과한다.

```
[수락]
  ├─ 의뢰 창 / 직업 수첩 "입문 지원 · 시험 수락" (0분, 즉시 수락)
  └─ 장면에서 스승에게 직접 말 걸기 → AI questUpdates(accept) (5분, 장면 턴)

[비-기술 단계 (일반 행동 · 2편 갈래 선택 · 3·4·5편 결말 선택)]
  ├─ AI 모드: 무조건 장면 롤플레이(자유 입력 또는 AI가 제안한 장면 choices)
  │           → 스승과 대면·행동·선택 → 모델 questUpdates(step) 확정!
  └─ 비AI 모드(기본 서술): 의뢰 창 버튼 없음. 장면 하단 선택지(choices) 또는
              장면 입력창 선언 매칭 → 원고 기반 지문·스승 대사 장면 턴 실행!

[기술 시연 단계 (skill: 'base' | 'branch' | 'awaken1' | 'awaken2')]
  └─ 직업 수첩 기술 버튼(useJobSkill) → 시험 장소 일치 시 advanceScene('discover', 'job-skill-trial:...')
      → 장면 턴으로 이어져 AI(또는 기본 서술)가 스승 앞 시연 장면을 서술!

[마지막 단계 완결]
  └─ 장면 턴 안에서 보상(동화·기념품·호감도·XP) + 전직/각성 자격 해금(조건 충족 시 즉시 전직/각성) 원자적 정산!
```

### 3.1 AI 모드: 순수 롤플레이 진행 (`act` + `questUpdates`)
1. **장면 진입과 스승 등장**:
   - 시험을 수락한 뒤 해당 단계의 장소에 도착(또는 이미 그 장소에서 행동)하면 `encounter-casting.js`가 `quest.issuer`(스승 또는 대리 의뢰인)를 자동으로 장면에 등장시킨다(이미 파티 동행 중이면 동행 중인 스승이 바로 이야기를 꺼낸다).
2. **자유 RP 수락**:
   - 의뢰 창을 열지 않고도 해금된 시험의 장소에서 스승에게 말을 걸어 시험을 청하면 모델이 `questUpdates: [{action: "accept", questId: "jq.scout.1", evidence: "gm 근거 문장"}]`으로 바로 수락한다.
3. **자유 RP 단계 진행 및 분기 선택**:
   - 등반자가 채팅창에 직접 행동과 대사를 입력해 스승과 대화하고 현장을 살피고 결정을 내린다(일반 모드에서는 AI가 장면 흐름에 맞춰 `choices` 중 하나로 시험 행동을 자연스럽게 제안할 수 있고, RP 집중 모드에서는 선택지 없이 순수 자유 입력으로 진행한다).
   - 등반자가 이번 턴에 `currentStep`의 목표를 실제로 해내면 모델이 `questUpdates: [{action: "step", questId: "jq....", step: "선택 단계면 고른 option key/label", evidence: "gm 근거 문장"}]`을 보낸다.
   - **유연한 분기 매칭 (`matchJobQuestChoice`)**: 2편 `choose`나 3·4·5편 `choices` 단계에서 모델이 `step`을 정확히 원문 `label`로 쓰지 않고 의역하거나 갈래명(`"추적자"`, `"tracker"`)·핵심 키워드로 보내도 정확히 매칭되도록 다단계 매칭(① `branch`/`key` 정확 일치 → ② 갈래 한글명 일치 → ③ `label` 포함/부분 일치 → ④ 핵심어 2개 이상 단독 일치)을 적용한다. 모호하면 확정하지 않고 다음 턴에 등반자의 의사를 명확히 확인한다.
   - **한 턴 1단계 원칙**: 모델이 `action: "complete"`를 보내더라도 현재 대기 중인 **1개 비-기술 단계**만 전진한다. 여러 단계나 기술 시연 단계를 한꺼번에 건너뛰는 모델 폭주를 막는다.
   - **마지막 단계 즉시 완결**: 마지막 단계가 장면 RP로 확정되면 별도로 의뢰 창에 가 보상 버튼을 누를 필요 없이, **그 턴 안에서 `settleJobQuest()`가 자동 실행**되어 동화·기념품·호감도·XP 및 자동 전직/각성까지 완결한다!
4. **자유 RP 취소 (`cancel`)**:
   - 등반자가 스승에게 시험을 잠시 접거나 중단하겠다고 명시적으로 말하고 모델이 `action: "cancel"`과 근거 문장을 보내면 중단 처리한다.

### 3.2 기술 시연 단계: 직업 수첩 버튼(`job-use`) → 장면 턴 연동
- [game-app.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/game-app.js#L3132-L3137)의 `combatCommand` 라우팅 패턴을 그대로 확장한다.
- 등반자가 직업 수첩에서 `job-use`를 눌렀을 때(전투 밖):
  - `matchingJobQuestSkillStep(state, skillId)`가 참(현재 장소의 활성 시험이 지금 이 기술을 요구)이면, `applyNotebookJobAction`이 `{ok: true, state, sceneCommand: {kind: 'discover', discovery: 'job-skill-trial:' + quest.id + ':' + stepIndex + ':' + skillId + ':' + mode}}`를 반환한다.
  - `game-app.js`는 수첩/모달이 열려 있다면 장면 뷰로 전환한 뒤 `chooseScene('discover', sceneCommand.discovery, state.turn)`을 호출한다!
- `settleCityEncounter` 안에서:
  - 기존 `useJobSkill` 규칙(MP 소모, 쿨다운, 이능/형질 응용, `lastUse`, `jobSkill` 영수증)을 정확히 실행하되, 1편 수습 전수 기술은 무기 미착용·`recover` 만피 차단을 면제한다.
  - `quest.issuer`를 현장 인물에 합류시키고, 기술 시연 기본 서술(`prose`)과 스승의 반응(`dialogue`)을 `sceneNotes`로 구성해 AI 모델(또는 비AI 기본 서술)이 직전 롤플레이 흐름을 이어 시연 장면을 풍부하게 묘사하게 한다!
  - 만약 이 기술 단계가 마지막 단계라면(`jq.sniper.3`, `jq.quartermaster.3` 등), 같은 턴에 `settleJobQuest()`까지 실행해 보상과 각성을 완결한다!
- **기술 단계 우회 금지**: AI가 `questUpdates`로 `skill` 단계를 완료하려 해도 엔진이 항상 거부한다. 장면에서 스승은 시연 준비와 안내까지만 말하고, 실제 시연은 플레이어가 직업 수첩에서 기술을 발동할 때 장면 턴으로 완결된다.

### 3.3 비AI 모드(기본 서술): 의뢰 창 버튼 없이 장면에서 완주
- AI 모델이 꺼져 있거나 미등록 상태(`!useAI`)에서도 의뢰 창에는 `job-step` 버튼을 두지 않는다.
- 대신 비AI 모드에서 현재 장소에 활성 직업 시험(비-기술 단계)이 있으면:
  1. 현재 장면의 **기본 서술 선택지(`choices`)**에 시험 진행 선언 문장(예: `"승강로 난간에 손을 대고 무연과 함께 상승풍을 짚는다."`, 또는 2편 분기 선택지 문장들)을 자동으로 제시한다.
  2. 플레이어가 그 선택지를 누르거나 입력창에 직접 선언을 보내면 `matchCityAction` / `matchLocalJobQuestDeclaration`이 이를 해당 시험 단계 장면 턴(`job-quest:...`)으로 연결해 원고 기반 지문(`prose`) + 스승 대사(`dialogue`)를 장면으로 출력하고 단계를 확정한다!
- 이로써 비AI 모드에서도 **"의뢰 창 클릭"이 아니라 "장면 속 행동 선택·선언 → 스승과의 장면 서술"**이라는 동일한 롤플레이 흐름으로 1~5편 전부를 완주할 수 있다.

---

## 4 J6 스승(NPC) 등장 및 캐스팅 연동

### 4.1 현장 캐스팅 보장 ([encounter-casting.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/game/encounter-casting.js))
현재 `encounter-casting.js`는 일반 모드에서 `routes[place]`(도시록 `haunts`)에 있는 인물만 1/3 확률로 등장시킨다. 수락 후 무조건 롤플레이로 진행하려면 **시험 장소에 갔을 때 스승을 확실히 만날 수 있어야 한다.**

1. **`canAppearHere(state, name)` 확장**:
   - `activeJobQuestActorsHere(state)` (현재 장소에 활성 시험의 `issuer`가 있는 경우) 또는 `offeredJobQuestActorsHere(state)` (현재 장소에서 수락 가능한 1~5편 시험의 `issuer`가 있는 경우)에 `name`이 포함되면 `haunts`에 없더라도 출현을 허용한다.
   - 이로써 `tower38` 미도달 시 `sailport` fallback으로 내려온 `해원결`, `bellgate` fallback의 `권파도`가 일반 모드에서도 정상 등장한다.
2. **`encounterCasting(state, ...)` 우선 후보 주입**:
   - 현재 장소에 **활성 직업 시험**이 있고 그 `issuer`가 아직 `roster.present`에 없다면:
     - 일반 모드·RP 집중 모드 모두에서 1/3 확률 굴림이나 최근 만남 제한을 건너뛰고 **`issuer`를 최우선 후보(`candidates[0]`)**로 올린다.
     - 후보의 `cue`에 해당 시험의 현장 징후 한 줄(예: `승강로 난간에 손바닥을 대고 바람을 읽으며 등반자를 기다리고 있다.`)을 붙인다.
   - 현재 장소에 **미수락이지만 해금된 직업 시험**이 있는 경우:
     - 등반자가 그 `issuer`를 직접 찾거나(`sought`), 이미 배운 직업의 다음 편(2~5편)이 현재 장소에서 열려 있을 때 우선 후보로 올린다(미수락 1편 14개가 한꺼번에 쏟아지는 노이즈는 방지).
3. **스승이 이미 동행 중(`roster.travellers`)인 경우**:
   - 예: 기계공 스승 `남라온`이나 도적 스승 `원새벽`이 이미 파티에 동행한 채 노을쇠/종문성에 도착한 경우.
   - 새로 캐스팅하지 않고, 장면 JSON의 `jobQuests`에 `issuerPresent: true, issuerTravelling: true`를 명시해 "이미 함께 걷고 있던 스승이 이곳에 도착하자 시험 이야기를 꺼내는" 흐름으로 자연스럽게 이어지게 한다.
4. **3편 대리 의뢰인(`issuer !== mentor`) 처리**:
   - `권파도(사공묵 소개)`, `백해든(남라온 소개)`, `단우주(원새벽 소개)`, `사현우(편도아 소개)`, `천태율(해원결·미리암 소개)`, `탁나비(미리암 소개)`, `위재이(채이레 소개)`, `주연호·남궁헌(위새봄 소개)` 등 11건.
   - 현장 캐스팅 대상은 `quest.issuer`로 두고, 장면 JSON에는 `issuer`와 `mentor`를 함께 전달해 모델이 소개 맥락을 정확히 살린다.
5. **상인 스승 `마고` (`tower-npc.js` 특수 처리)**:
   - `마고`는 정본 인물(`castCanon`)이 아닌 탑 주민(`NPC01`)이다.
   - `jq.merchant.1`의 0단계(`bellgate`)는 화덕 당번이 마고 이야기를 꺼내는 도입, 1~2단계(`place: 'mago'`)는 탑 내 마고 수레(또는 0층 문턱도시)에서 마고 본인과 대면하는 흐름으로 `jobQuestsPrompt`에 `npcType: 'tower-npc'`와 마고 말투 요약을 실어 준다.
   - `jq.merchant.2`, `jq.cook.3`, `jq.quartermaster.3`은 원고대로 "마고의 쪽지"와 현장 인물(짐꾼·화덕·도톰 영수증)을 중심으로 진행되므로, 마고가 현장에 억지로 순간이동하지 않도록 `viaNote: true` 플래그를 구분한다.

---

## 5 장면 JSON · 모델 지침 · 기억 · 토큰 예산

### 5.1 장면 JSON (`jobQuestsPrompt(state)`)
`narration.js`의 `buildTurnRequest`에서 `worldEventsPrompt(state)` 바로 아래에 `...(!sheetInquiry ? jobQuestsPrompt(state) : {})`를 추가한다.

```json
"jobQuests": [
  {
    "id": "jq.scout.2",
    "title": "안개 속 세 갈래",
    "job": "정찰병",
    "part": 2,
    "purpose": "전문직 전직 시험",
    "mentor": "차무연",
    "issuer": "차무연",
    "issuerPresent": true,
    "issuerTravelling": false,
    "here": true,
    "stage": "2/3",
    "premise": "안개 낀 출항일, 하역장 짐꾼 셋이 승강로 아래 층계에서 길을 잃었다.",
    "doneNotes": [
      "젖은 향표 세 개가 층계 쪽으로 기울어 있었다. 하나는 매듭이 반대로 묶여 있었다.",
      "안개 아래에서 짐꾼들의 목소리가 세 갈래로 흩어져 들렸다."
    ],
    "currentStep": {
      "kind": "choose",
      "goal": "안개 아래 흩어진 짐꾼 셋을 구할 방식을 정한다",
      "options": [
        {"key": "standard-bearer", "branch": "기수", "label": "군기를 세워 흩어진 사람을 모은다"},
        {"key": "tracker", "branch": "추적자", "label": "바뀐 향표의 출처를 거꾸로 쫓는다"},
        {"key": "windcaller", "branch": "바람술사", "label": "바람을 꺾어 짐꾼의 향을 귀환로로 흘린다"}
      ]
    },
    "isLastStep": true
  },
  {
    "id": "jq.mechanic.1",
    "title": "태엽의 시험 회전",
    "job": "기계공",
    "part": 1,
    "here": false,
    "place": "노을쇠",
    "stage": "0/3"
  }
]
```

- **일반 행동 단계일 때 `currentStep` 예시**:
  ```json
  "currentStep": {
    "kind": "action",
    "goal": "승강로 난간에서 상승풍을 짚는다",
    "hint": "무연이 난간에 손바닥을 대고 기다리라고 한다. 돛이 펄럭이기 직전 손등을 먼저 스치는 바람이 오늘의 방향이다."
  }
  ```
  (`hint`에는 기존 원고의 핵심 현장 소재만 요약해 전달해, 모델이 단조로운 복붙이 아니라 등반자의 행동과 성격에 맞춰 살아 있는 장면으로 풀어내게 한다.)
- **기술 시연 단계일 때 `currentStep` 예시**:
  ```json
  "currentStep": {
    "kind": "skill",
    "skillName": "바람에 매단 향표",
    "trialSkill": true,
    "goal": "등반자가 직업 수첩에서 「바람에 매단 향표」 기술을 직접 발동해 시연한다 (장면 모델이 대신 완료할 수 없다)"
  }
  ```
- **미수락이지만 현재 장소에서 수락 가능한 시험 (`jobQuestOffers`)**:
  - **이미 배운 직업의 다음 편(2~5편)**이 현재 장소에서 열려 있거나, **플레이어가 이번 턴 선언에서 그 스승/직업 입문을 언급**한 경우에만 최대 2건까지 한 줄 요약(`{id, title, job, part, issuer, purpose, offer}`)을 보낸다.
- **최근 전직·각성 직후 반응 (`recentCareerEvent`)**:
  - 직전 턴(또는 같은 턴)에 기본직/전문직/각성/개척기 영수증(`jobStage`)이 발생했고 아직 다음 장면에서 다뤄지지 않았다면 1회성으로 전달한다:
    ```json
    "recentCareerEvent": {
      "kind": "branch",
      "title": "추적자",
      "job": "정찰병",
      "mentor": "차무연",
      "mentorSuggested": "군기를 세워 흩어진 사람을 모은다 (기수)",
      "matchedSuggestion": false
    }
    ```
- **스승과의 지난 시험 기억 (`mentorHistory`)**:
  - 현재 현장에 출석한 인물(`roster.present`)이 스승 또는 의뢰인으로 참여해 완료한 직업 시험의 최근 기록(고른 방식·건넨 기념품)을 최대 2줄 전달한다.
  - `chapter-memory.js`의 장 요약 입력에도 `jobQuest` 영수증이 포함되므로 장기 기억 쪽지(`characterNotes`)에도 스승과의 전직 일화가 남는다.

### 5.2 모델 지침 추가 문안 ([scene-instructions.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/game/scene-instructions.js))
`scene.jobQuests?.length`, `scene.jobQuestOffers?.length`, `scene.recentCareerEvent`, `scene.mentorHistory?.length`가 있을 때만 조건부로 추가한다(미사용 시 0토큰).

- **`jobQuests` 지침**:
  - `jobQuests`는 등반자가 진행 중인 전직·각성 시험이며 **오직 롤플레이 장면으로만 진행**한다. `here:true`인 시험만 현장에 등장시키고 `issuer`(및 필요 시 `mentor` 소개 맥락)를 살린다.
  - `currentStep.kind === "skill"`인 단계는 등반자가 **직업 수첩에서 해당 기술(`skillName`) 버튼을 눌러 직접 시연**해야만 넘어간다. 모델은 이 단계를 `questUpdates`로 완료 처리하지 말고, 스승의 시범·준비·기다림까지만 서술한다(이미 `confirmedEvents`에 해당 기술 시연 영수증이 있으면 그 시연 결과와 스승의 반응을 서술한다).
  - `currentStep.kind`가 `"action"`·`"choose"`·`"choices"`일 때 등반자가 이번 턴에 그 목표를 실제로 해냈다면 **반드시** `questUpdates`에 `{"action":"step","questId":"시험 id","step":"choose/choices이면 고른 option의 key 또는 label 원문","evidence":"gm 근거 문장"}`을 기록한다.
  - 한 턴에 현재 단계 하나만 진행하며, 보상의 동화·기념품·XP·전직 승급은 게임이 자동 정산하므로 `coinUpdates`/`itemUpdates`/`updates`에 중복 기록하지 않는다.
  - 일반 모드에서는 `currentStep.goal`(또는 `options` 원문)을 `choices`로 제안할 수 있고, RP 집중 모드(`rpFocus`)에서는 선택지를 만들지 않고 장면 흐름 속에서 자연스럽게 이끈다.
- **`jobQuestOffers` 지침**:
  - `jobQuestOffers`는 지금 이곳의 스승이 맡길 수 있는 전직·각성 시험이다. 등반자가 먼저 청하거나 대화가 자연스럽게 이어져 시험을 맡기로 합의하면 `questUpdates`에 `{"action":"accept","questId":"시험 id","evidence":"gm 근거 문장"}`을 쓴다. 등반자가 원치 않는데 억지로 강요하지 않는다.
- **`recentCareerEvent` / `mentorHistory` 지침**:
  - `recentCareerEvent`는 방금 확정한 전직·각성이다. 현장에 스승이나 동료가 있으면 그 경지 변화에 자연스럽게 반응한다.
  - `mentorHistory`는 현장에 있는 스승과 함께 겪은 지난 전직 시험의 사실이다. 기억하는 옛일로만 자연스럽게 언급하고 다시 일으키지 않는다.

### 5.3 `quest-progress.js` 개편과 안전 경계
- 기존 168행의 `!quest.job` 일괄 차단은 유지하되, `world-events.js`와 동일한 **전용 핸들러 분기**를 둔다:
  ```js
  if (isJobQuestId(update.questId)) {
    const step = applyJobQuestModelUpdate(state, {
      action, questId: update.questId, step: update.step,
      declaration, gm, gmLines, gmOfferLines, gmCancelLines,
      replyId: id, turn, source, rejected,
    });
    if (step) recorded.push(step);
    continue;
  }
  ```
- **안전 경계 5원칙**:
  1. `hasValidEvidence` 통과 필수(추측·질문·거절 문장은 거부).
  2. `currentStep.skill` 단계는 모델 `step`/`complete`를 **절대 통과시키지 않음**(D4).
  3. `choose`/`choices` 단계는 `matchJobQuestChoice()`가 실제 `options`/`choices` 가운데 하나를 명확히 특정할 때만 통과.
  4. 한 턴에 최대 1단계만 전진(`complete` 요청도 현재 1단계가 마지막 비-기술 단계일 때만 완결).
  5. `fieldPrompt()`(`scene-projection.js`)에서는 `q.job`을 일반 `fieldKit.quests`에서 빼고 전용 `jobQuests`로만 보내 **이중 전송(토큰 낭비 + 지침 충돌)을 방지**한다.

### 5.4 토큰 예산
- 활성 직업 시험 1건(`here: true`) + 다른 장소 1건 + `mentorHistory` 2줄 기준:
  - `jobQuests` 약 260~380 토큰
  - `mentorHistory` + `recentCareerEvent` 약 100 토큰
  - 지침 추가 약 180 토큰
  - 합계 상한 **650 토큰 이하** (`scripts/compare-prompts.mjs`에 직업 시험 활성 세이브 케이스를 추가해 측정, `narration.js`의 32,000자 압축 루프에서 `mentorHistory`·`jobQuestOffers`를 보조 자료 우선순위로 정리).

---

## 6 UI · UX 변경 사항

### 6.1 직업 수첩 ([job-notebook.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/ui/job-notebook.js))
1. **잠긴 전직·각성 후보 카드의 명확한 안내와 수락 직행 버튼**:
   - 레벨·숙련치가 찼지만 해당 시험을 아직 통과하지 않은 경우:
     - `advance-reason`: `"전직 시험 필요 · 차무연의 「바람이 먼저 고르는 길」 (돛나루)"`
     - 잠긴 확인 버튼 대신 **`입문 시험 수락 (돛나루 · 차무연)`** 직행 버튼을 둔다. 이미 수락한 상태라면 **`시험 진행 중 · 1/3 · 돛나루에서 롤플레이로 진행`** 안내(및 장소 이동 가이드)를 표시한다.
   - Lv.15 기본직(또는 빈 직업 칸)에서는 14직업 후보마다 스승·장소를 표시하고 **"입문 지원"** 버튼으로 1편을 바로 수락할 수 있게 한다(이미 다른 1편 진행 중이면 "진행 중인 입문 시험을 취소하고 지원" 안내).
2. **수습 시연(`trialSkill`) 전용 카드**:
   - 1편 입문 시험이 `active`이고 현재 단계가 `skill: 'base'`일 때, 직업 수첩 상단(스킬 덱 위)에 강조된 **`[입문 시연] 바람에 매단 향표`** 카드를 노출한다.
   - 시험 장소에 있으면 즉시 발동 가능(누르면 장면 턴으로 넘어가 시연 연출!), 다른 장소에 있으면 `"돛나루에서 시연할 수 있습니다."` 안내.
3. **스승의 이야기 선반(`jobStoryShelf`) 확장**:
   - 기존 1~3편에 더해 4편(2차 각성)·5편(최종 각성)까지 로드맵으로 보여 준다.
   - 각 편이 어떤 전직/각성을 여는지 배지(`기본직` · `전문직` · `1차 각성` · `2차 각성` · `최종 각성`)를 표시한다.

### 6.2 임무 창 ([climber-book-bonds.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/ui/climber-book-bonds.js), [field-kit.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/ui/field-kit.js), [status-notebook.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/ui/status-notebook.js))
- **수락 후 단계 진행 버튼(`job-step`) 및 방식 고르기 버튼(`kit-job-options`)을 완전히 제거한다!**
- 상태별 임무 카드 표시:
  - `offered`: `[시험 수락]` 버튼 (또는 "돛나루에서 차무연에게 직접 말을 걸어 시작할 수도 있어.")
  - `active` (비-기술 단계):
    - 체크리스트와 현재 목표(장소 · 스승) 표시
    - 상태 뱃지: `현장 롤플레이 진행 중`
    - 안내 문구: 현재 장소에 있으면 `"지금 이곳에서 스승(차무연)과 직접 대화·행동하며 진행해 줘."` + `[장면으로 돌아가기]` 버튼 / 다른 장소에 있으면 `"돛나루로 이동해 차무연과 롤플레이로 진행해 줘."`
    - 액션은 `[의뢰 중단]`만 제공.
  - `active` (기술 시연 단계):
    - 안내 문구: `"돛나루에서 직업 수첩의 「바람에 매단 향표」 기술을 시연하면 장면으로 이어진다."` + `[직업 수첩 열기]` 버튼.
  - `ready` (구 세이브 호환 예외만): 과거 버전에서 모든 단계를 마쳤지만 보상 미수령 상태로 저장된 경우에만 1회성 `[완료 · 보상 받기]` 표시. 신규 진행은 마지막 단계 장면에서 즉시 완결되므로 `ready` 상태에 머물지 않는다.

### 6.3 장면 화면 (AI 모드 vs 비AI 모드)
- **AI 모드**:
  - '둘러보기' / '원정 행동'에 직업 시험 스킵 버튼을 넣지 않는다.
  - 시험 장소에 들어가면 스승이 장면에 자연스럽게 등장하고, 플레이어는 평소처럼 채팅창에 행동·대사를 입력(또는 일반 모드의 AI `choices` 클릭)해 롤플레이로 진행한다.
  - 단계가 확정될 때마다 장면 아래 시스템 영수증 띠에 `전직 시험 진행 · 「바람이 먼저 고르는 길」 (1/3)` 및 완결 시 `전직 확정 · 정찰병` 토스트·효과음이 표시된다.
- **비AI 모드 (`!useAI`)**:
  - 장면 하단의 기본 서술 선택지(`choices`)에 현재 시험 단계의 행동 문장(2편/결말 분기 시 선택지별 문장)을 제시해, 의뢰 창을 누르지 않고 장면 안에서 선택·선언하며 완주한다.

---

## 7 저장 구조 · 검증 · 턴 되돌리기 · 기존 세이브 호환

### 7.1 저장 정본 (최소 스키마 원칙)
- **새 상위 저장 필드를 늘리지 않는다.** 기존 `state.field.quests`와 `state.log` 영수증을 그대로 정본으로 유지한다:
  - `state.field.quests[questId]`: `'active' | 'claimed'` (1~5편 모두 `jq.*` ID).
  - 단계 진행 영수증 (`state.log`):
    - 자유 RP 모델 확정: `{role: 'system', place, turn, rpQuestOf: replyId, source: 'ai', jobQuest: {id, step, choice?, settled?, promoted?}, ...}`
    - 기술 시연 장면: `{role: 'system', place, turn, cityEvent: 'job-skill-trial:...', jobSkill: skillId, jobMode: mode, jobQuest: {id, step, trial?, settled?, promoted?}, ...}`
    - 비AI 기본 서술 장면: `{role: 'system', place, turn, cityEvent: 'job-quest:...', jobQuest: {id, step, choice?, settled?, promoted?}, ...}`
- **`jobQuestProgress(state, quest)` 통합 읽기**:
  - 기존 `line.fieldAction === 'job-step'`뿐 아니라 **`line.jobQuest?.id === quest.id && line.jobQuest.step === done`** (출처 무관)과 기존 `line.jobSkill === skill.id && receiptAtStepPlace(line, step)`을 모두 읽도록 확장한다.
  - 구 세이브에서 이미 `fieldAction: 'job-step'`으로 1~2단계까지 진행해 둔 퀘스트도 끊김 없이 이어서 롤플레이로 진행할 수 있다.

### 7.2 턴 되돌리기 · 백업 · 검증
- 모든 시험 단계·기술 시연·자동 전직/각성이 `advanceScene` / `finishScene` 안에서 실행되므로, 기존 `captureTurnDomain` (`career`, `field`, `items`, `clock`, `log`)이 **단계 진행·기념품·동화·호감도·전직 승급까지 한 번에 원자적으로 되돌린다.**
- `validField(state)`의 `questById`에 4·5편 ID(`jq.<branch>.4`, `jq.<branch>.5`)와 5편 기념품 아이템(`item.job.<branch>.5`)을 자동 등록해 세이브 검증과 JSON 백업 가져오기를 통과시킨다.
- `validStagedGrowth(state, scene)`([job-system.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/game/job-system.js#L175-L183)):
  - 대기 중인 장면(`pendingReply`) 안에서 1·3·4·5편 완결로 전직/각성이 일어날 수 있으므로, `validStagedMastery`가 `scene.log`에 정당한 `jobQuest.promoted` 영수증이 있는 경우의 단조 증가(`stage` +1 또는 `jobs` +1)를 명시적으로 허용하도록 갱신한다.

### 7.3 기존 세이브 호환 규칙
1. **무강등 원칙**: `validCareer(state)`는 기존 세이브의 `stage`를 퀘스트 완료 여부로 거부하지 않는다(과거 세이브 로드 실패 원천 방지). 전직 시험 필수 검사는 **앞으로 새 전직/각성을 시도하는 `unavailable()` / `advanceJob()` / `learnJob()`**에서만 적용한다.
2. **앞선 편 미완료 구 세이브 구제**:
   - 이미 `stage >= 1`인 직업은 1편 미완료여도 Lv.25+에서 **2편**이 바로 열린다.
   - 이미 `stage >= 2`인 직업은 2편 미완료여도 Lv.45+에서 **3편**이 바로 열린다.
   - 이미 `stage >= 3`인 직업은 3편 미완료여도 Lv.70+에서 **4편**이 바로 열린다.
   - 이미 `stage >= 4`인 직업은 4편 미완료여도 Lv.95+ & 100층 개방 시 **5편**이 바로 열린다.
   - 지나간 1·2·3편도 원한다면 언제든 수락해 롤플레이로 체험하고 기념품을 모을 수 있다.

---

## 8 구현 단계 및 검증 기준

### 8.1 구현 로드맵 (`P1` ~ `P6`)

| 단계 | 내용 | 주요 파일 |
| --- | --- | --- |
| **P1 시험 데이터 · 해금 규칙** | 1~5편 해금/필수 시험 규칙, `tower38` 3편 fallback 보완, 4·5편 30갈래 구조화 시련 생성기 및 5편 기념품, 구 세이브 구제 규칙, `advanceJob`/`learnJob` 시험 게이트, 수습 전수(`trialSkill`) & `recover` 시연 예외 | `dist/game/job-quest-data.js`, `dist/game/job-quests.js`, `dist/game/job-system.js`, `dist/game/character-progression.js`, `dist/game/field-kit.js` |
| **P2 스승 캐스팅 · 장면 문맥** | `encounter-casting.js` 활성/제안 스승 우선 등장(`fallback` 포함)·동행 스승 구분·마고/쪽지 구분, `jobQuestsPrompt()` + `recentCareerEvent` + `mentorHistory`, `fieldPrompt()` 중복 제거, `scene-instructions.js` 지침 | `dist/game/encounter-casting.js`, `dist/game/narration.js`, `dist/game/scene-projection.js`, `dist/game/scene-instructions.js` |
| **P3 자유 RP 판정 · 기술 시연 장면화** | `quest-progress.js`에 `applyJobQuestModelUpdate()` + `matchJobQuestChoice()` 연결(수락·단계·분기·완결 지원 + 기술 단계 모델 우회 차단), 수첩 `job-use` 시연 단계의 `advanceScene('discover', 'job-skill-trial:...')` 연동, 완결 시 보상·자동 전직/각성 원자적 정산, `validStagedMastery` 갱신, `chapter-memory.js` 기억 반영 | `dist/game/quest-progress.js`, `dist/game/job-quests.js`, `dist/game/city-exploration.js`, `dist/game/job-system.js`, `dist/game/chapter-memory.js`, `dist/game-app.js` |
| **P4 비AI 기본 서술 장면 완주** | 비AI 모드(`!useAI`)에서 의뢰 창 버튼 없이 장면 선택지(`choices`) 및 선언 입력으로 시험 단계·분기를 장면 턴 진행해 원고 지문+스승 대사로 완주하도록 연결 | `dist/game/job-quests.js`, `dist/game/city-exploration.js`, `dist/game/engine.js`, `dist/game/reply-turn.js` |
| **P5 UI · UX 개편** | 임무 창에서 `job-step`·`kit-job-options` 버튼 전면 제거(수락·중단·장면/수첩 안내로 전환), 직업 수첩(입문 지원·시험 필요 안내·`[입문 시연]` 카드·4·5편 선반), 전직/각성 장면 완료 토스트·효과음 | `dist/ui/job-notebook.js`, `dist/ui/climber-book-bonds.js`, `dist/ui/field-kit.js`, `dist/ui/status-notebook.js`, `dist/game-app.js` |
| **P6 검증 · 문서화** | 기존 테스트 갱신(`tests/job-quests.mjs`, `tests/job-system.mjs`, `tests/multi-job.mjs`, `tests/job-notebook.mjs`), 새 RP 통합 테스트(`tests/job-quest-rp.mjs`), 토큰 측정(`scripts/compare-prompts.mjs`), `README.md` 반영 | `tests/job-quests.mjs`, `tests/job-quest-rp.mjs`, `scripts/compare-prompts.mjs`, `README.md` |

### 8.2 검증 기준

| 항목 | 기준 |
| --- | --- |
| 의뢰 창 진행 버튼 제거 | 수락 후 임무 창(수첩 Ⅲ · 현장 수첩 · 상태 수첩) 어디에도 `job-step` 버튼이 렌더되지 않고, `performFieldAction`의 `job-step` 직행 경로도 차단된다 |
| 해금 강제성 | 1~5편 미완료 시 해당 전직/각성 버튼이 잠기고 시험 안내가 표시된다. 시험 완료 즉시 해금(1·3·4·5편 조건 충족 시 자동 확정)된다 |
| 수습 전수 안전성 | 1편 기술 단계에서만 해당 장소 한정으로 수습 시연이 열린다. 다른 장소에서는 발동 불가, 시험 취소 시 즉시 회수. `priest-15` 등 `recover` 기술은 만피에서도 시연 가능 |
| 기술 단계 우회 차단 | 모델이 `questUpdates`로 `skill` 단계를 완료하려 해도 거부되고, 수첩 `useJobSkill` 장면 턴으로만 통과한다 |
| 자유 RP 완주 (AI 모드) | 스승에게 말 걸기(또는 수락) → 자유 RP(일반 단계·분기 선택·결말) + 수첩 기술 시연 장면만으로 의뢰 창 진행 버튼 없이 전직·보상까지 완주한다 |
| 비AI 기본 서술 완주 | 모델 없이도 의뢰 창 버튼이 아니라 장면 선택지·선언 입력 + 수첩 시연만으로 14직업 1·2편, 30갈래 3·4·5편을 끝까지 진행해 전직·각성한다 |
| 스승 캐스팅 | 활성 시험 장소에서 `issuer`(38층 fallback `해원결`·`권파도` 포함)가 일반 모드·RP 집중 모드 모두에서 등장한다 |
| 턴 되돌리기 | 단계 완료·기술 시연·자동 전직이 일어난 턴을 되돌리면 단계·기념품·동화·호감도·직업 `stage`가 모두 이전 상태로 복원된다 |
| 기존 세이브 | 업데이트 전 이미 전직/각성한 세이브가 오류 없이 열리고 강등되지 않으며, 앞선 편 미완료 상태에서도 다음 단계 시험을 바로 시작할 수 있다 |
| 토큰 예산 | 활성 직업 시험 + `mentorHistory` + 지침 합계 증가량이 650토큰 이하 |
| 기존 테스트 회귀 | `node --test tests/*.mjs` 및 `python3 tests/model_check.py` 전원 통과 |

---

## 9 결정 사항 및 후속 과제

2026년 12월 6일 사용자 결정 (`D1`~`D7`).

| 번호 | 항목 | 결정 |
| --- | --- | --- |
| D1 | 개편 범위 | 전직·각성 해금 조건 자체를 스승과의 롤플레이 시험으로 편입(강제성 있음) |
| D2 | 진행 방식 | **수락 이후 내용 진행은 무조건 롤플레이만 사용.** 의뢰 창 단계 버튼(`job-step`) 및 AI 모드 스킵 버튼 전면 제거. 비AI 모드도 의뢰 창이 아닌 장면 선택지·선언 입력으로 완주 |
| D3 | 시작 계기 · 스승 등장 | 의뢰 창·장면(스승에게 말 걸기) 양쪽 수락 가능 + 시험 장소에서 스승 자동/우선 캐스팅 |
| D4 | 기술 단계 · 결말 정산 | 기술 단계는 기존 직업 수첩 버튼 정본 유지(장면 연출 연동) + 나머지 단계·선택·결말·보상은 장면 RP에서 완결 |
| D5 | 단계 매핑 범위 | 1편→기본직(Lv.15) · 2편→전문직(Lv.30) · 3편→1차 각성(Lv.50) + 4·5편(2차 Lv.75 · 최종 Lv.100 각성) 스승 대면 각성 시련 추가. 개척기(Lv.150·200)는 기존 탑 탐사 조건 유지 |
| D6 | 1편 수습 · 2편 갈래 | 1편 기술 단계는 스승의 '수습 전수'로 시연 → 완료 시 기본직 전직 / 2편 완료는 전문직 자격 해금(선택은 '스승이 본 길'로 RP·수첩 반영, 최종 갈래는 자유 선택) |
| D7 | 기존 세이브 · 멀티직업 | 기존 세이브는 이미 마친 단계 유지(소급 잠금 없음, 다음 단계부터 시험 적용) + 둘째~넷째 직업도 해당 스승의 시험을 거쳐 습득·전직 |

### 후속 과제
- 4편(2차 각성)·5편(최종 각성) 30갈래의 구조화 시련을 도시록 정본 기반의 갈래별 개별 문학 원고로 점진 보강
- Ⅳ 편지함과 연계해 Lv.15/25/45/70/95 도달 시 스승이 안부·초대 편지를 보내는 선택적 계기 우편 추가
- 1편 시험 중 스승이 동행 동료와 주고받는 특수 대사(인연 교차) 확장
