# World Shop Item DB (미사용 16px 아이콘 대륙·마을·공용 잡화점 DB)

현재 게임 코드(`dist/game/icon-db.js`, `dist/game/mana-stones.js`, `dist/game/weapon-stock-art.js`)에서 아직 사용되지 않은 16px 아이템 아이콘 **685종**을 **3단계 등장 범위(전 지역 공용 랜덤 잡화 / 대륙 공용 랜덤 / 마을 전용)**로 나누어 NPSC 세계관 **7대륙 · 43마을** 상점 카탈로그에 1:1(중복 없음)로 매칭해 둔 데이터베이스입니다.

> **제외 항목 (절대 미사용)**
> - 사용자 검수 제외(`몰라 쓰지마`, `exclude: true`) 12종: `item411, item659, item660, item661, item698, item725, item763, item781, item784, item916, item917, item1068`
> - 구버전 아카이브 105종: `item_outdated1.png` ~ `item_outdated105.png`
> - 기존 코드 사용 중 547종 (마력석 24종 포함)

---

## 파일 구성

| 파일 | 설명 |
| --- | --- |
| `world_shop_items.sqlite` | STRICT SQLite DB (`continent`, `town`, `world_shop_item` 테이블 + 요약 뷰 4종) |
| `world_shop_items.sql` | Git diff·재현용 전체 SQL 덤프 |
| `world_shop_items.json` | 전체 685종 JSON 카탈로그 (`availability_scope`, `spawn_weight` 포함) |
| `global_random_general.json` | 마을 구분 없이 어느 잡화점에나 랜덤 진열 가능한 **전 지역 공용 잡화 풀(102종)** 전용 JSON |
| `world_shop_items.csv` | 엑셀/시트 열람용 UTF-8 BOM CSV (685건) |
| `build_world_shop_db.py` | `items_expansion_review.json`과 게임 코드를 읽어 위 5개 파일을 재생성하는 스크립트 |

---

## 3단계 등장 범위 (`availability_scope`)

| 범위 (`availability_scope`) | 설명 | 아이템 수 | 가격대 | 평균 가중치 (`spawn_weight`) |
| --- | --- | ---: | ---: | ---: |
| `global_random` | **전 지역 공용 잡화 랜덤 풀** — 마을·대륙 구분 없이 어느 잡화점에나 날짜·가중치로 랜덤 등장 (`continent_id = NULL`, `town_id = NULL`, `shop_type = 'general'`) | 102 | 4 ~ 26 | 7.92 |
| `continent_random` | **대륙 공용 랜덤 풀** — 해당 대륙 내 어느 마을 상점에나 랜덤 등장 (`continent_id` 지정, `town_id = NULL`) | 141 | 4 ~ 56 | 4.82 |
| `town_exclusive` | **마을 전용 품목** — 특정 마을에서만 취급하는 특산품·상징 장비·공방 특주 (`continent_id` + `town_id` 지정) | 442 | 4 ~ 84 | 4.23 |

---

## 대륙별 배치 현황 (7대륙 · 43마을 전체 배정, 빈 마을 0)

| 대륙 (`continent_id`) | 기후·테마 | 마을 수 | 대륙 공용 랜덤 | 마을 전용 | 대륙 합계 | 가격대 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 탑 본대륙 (`tower`) | 온대·다양 (`promisehold` 약속굴 포함) | 18 | 36 | 159 | 195 | 4 ~ 60 |
| 아르데나 (`ardena`) | 화산·지열 | 4 | 33 | 59 | 92 | 4 ~ 56 |
| 네브라 (`nevra`) | 마법·지맥 | 4 | 30 | 58 | 88 | 4 ~ 84 |
| 발테라 (`valtera`) | 온대 구대륙 | 5 | 14 | 63 | 77 | 4 ~ 60 |
| 사라와 (`sarawa`) | 열대·정글 | 4 | 17 | 41 | 58 | 4 ~ 28 |
| 스발렌 (`svalen`) | 극지·빙해 | 4 | 6 | 35 | 41 | 6 ~ 54 |
| 미르자르 (`mirzar`) | 건조·소금 | 4 | 5 | 27 | 32 | 4 ~ 84 |
| **전 지역 공용 (`NULL`)** | **어느 마을 잡화점이든 랜덤** | — | — | — | **102** | **4 ~ 26** |

- **상점 유형별**: 잡화점(`general`) 260 · 특산품점(`specialty`) 218 · 무기·방어구점(`gear`) 141 · 공방·특주(`artisan`) 66
- **게임 카테고리별 (`dist/game/item-categories.js` 표준 검증 완료)**: `재료` 280 · `장비` 148 · `도구` 109 · `기념품` 77 · `식료품` 63 · `소모품` 8
- **마을 전용 품목 보유 범위**: 최소 3종(`durman`) ~ 최대 22종(`vallenera`, `belgora`)

---

## SQLite 뷰 & 조회 예시

- `v_scope_summary` — 3단계 범위별 개수·가격·가중치 요약
- `v_global_random_general` — 전 지역 공용 잡화 랜덤 풀(102종) 목록
- `v_continent_summary` — 대륙별 공용 랜덤 + 마을 전용 합계
- `v_town_summary` — 43개 마을별 전용 품목 및 상점 유형별 개수

### 재생성
```powershell
python model/icon-catalog/world-shop-db/build_world_shop_db.py
```

### 추후 상점 연동 (`dist/game/city-markets.js` / `dist/game/icon-db.js`)
1. 잡화점 일일 랜덤 진열은 `global_random_general.json` + 해당 대륙의 `continent_random` 항목에서 `spawn_weight` 가중치로 추첨할 수 있습니다 (`dailyEquipmentStock` 방식과 동일).
2. 마을별 고유 매대는 `availability_scope = 'town_exclusive'`와 `town_id`로 조회해 진열합니다.
3. 실제 게임에 편입해 `icon-db.js`에 등록한 아이콘은 재생성 시 자동으로 미사용 풀에서 제외됩니다.
