# World Shop Item DB (미사용 16px 아이콘 대륙·마을 상점 매칭 DB)

현재 게임 코드(`dist/game/icon-db.js`, `dist/game/mana-stones.js`, `dist/game/weapon-stock-art.js`)에서 아직 사용되지 않은 16px 아이템 아이콘 **685종**을 NPSC 세계관의 **7대륙 · 42마을** 상점 카탈로그에 1:1(중복 없음)로 매칭해 둔 데이터베이스입니다.

> **제외 항목 (절대 미사용)**
> - 사용자 검수 제외(`몰라 쓰지마`, `exclude: true`) 12종: `item411, item659, item660, item661, item698, item725, item763, item781, item784, item916, item917, item1068`
> - 구버전 아카이브 105종: `item_outdated1.png` ~ `item_outdated105.png`
> - 기존 코드 사용 중 547종 (마력석 24종 포함)

---

## 파일 구성

| 파일 | 설명 |
| --- | --- |
| `world_shop_items.sqlite` | STRICT SQLite DB (`continent`, `town`, `world_shop_item` 테이블 + 요약 뷰 2종) |
| `world_shop_items.sql` | Git diff·재현용 전체 SQL 덤프 |
| `world_shop_items.json` | 런타임·스크립트 연동용 JSON 배열 (685건) |
| `world_shop_items.csv` | 엑셀/시트 열람용 UTF-8 BOM CSV (685건) |
| `build_world_shop_db.py` | `items_expansion_review.json`과 게임 코드를 읽어 위 4개 파일을 재생성하는 스크립트 |

---

## 스키마 요약 (`world_shop_items.sqlite`)

- `continent(continent_id, name_ko, climate, theme)` — 7개 대륙
- `town(town_id, continent_id, name_ko, role, theme)` — 42개 마을 (각 대륙 소속 FK)
- `world_shop_item(...)` — 685개 아이템
  - `item_id` (PK): `item.world.<continent_id>.<town_id>.<icon_num>`
  - `icon_id` (UNIQUE), `icon_path` (UNIQUE): 1:1 아이콘 매칭 보장 (`./assets/icon-db/items/itemN.png`)
  - `shop_type`: `general`(잡화점) · `gear`(무기·방어구점) · `specialty`(특산품점) · `artisan`(공방·특주)
  - `game_category`, `game_subcategory`: `dist/game/item-categories.js`의 `ITEM_CATEGORIES` 표준 분류와 100% 일치 검증됨
  - `suggested_price`, `rarity` (`일반`/`고급`/`희귀`/`명품`), `status` (`planned`/`active`/`archived`)
- 요약 뷰:
  - `v_continent_summary` — 대륙별 아이템 수·마을 수·가격 범위
  - `v_town_summary` — 마을별 총 아이템 수 및 상점 유형(`general`/`gear`/`specialty`/`artisan`)별 개수

---

## 대륙별 배치 현황 (총 685종 / 42마을 전체 배정, 빈 마을 0)

| 대륙 (`continent_id`) | 기후·테마 | 마을 수 | 아이템 수 | 가격대 |
| --- | --- | ---: | ---: | ---: |
| 탑 본대륙 (`tower`) | 온대·다양 | 17 | 229 | 4 ~ 60 |
| 아르데나 (`ardena`) | 화산·지열 | 4 | 107 | 4 ~ 56 |
| 발테라 (`valtera`) | 온대 구대륙 | 5 | 102 | 4 ~ 60 |
| 네브라 (`nevra`) | 마법·지맥 | 4 | 93 | 4 ~ 84 |
| 사라와 (`sarawa`) | 열대·정글 | 4 | 64 | 4 ~ 28 |
| 스발렌 (`svalen`) | 극지·빙해 | 4 | 47 | 4 ~ 54 |
| 미르자르 (`mirzar`) | 건조·소금 | 4 | 43 | 4 ~ 84 |

- **상점 유형별**: 특산품점(`specialty`) 297 · 잡화점(`general`) 175 · 무기·방어구점(`gear`) 146 · 공방·특주(`artisan`) 67
- **게임 카테고리별**: `재료` 280 · `장비` 148 · `도구` 109 · `기념품` 77 · `식료품` 63 · `소모품` 8
- **마을당 보유 범위**: 최소 5종(`durman`, `glimmercove`, `scalemere`) ~ 최대 36종(`vallenera`)

---

## 재생성 및 추후 게임 연동 방법

### 재생성
아이콘 사용 현황(`icon-db.js` 등)이나 `items_expansion_review.json`이 바뀌었을 때 아래 명령으로 전체 DB를 다시 빌드합니다.

```powershell
python model/icon-catalog/world-shop-db/build_world_shop_db.py
```

### 추후 상점 연동 (`city-markets.js` / `icon-db.js`)
1. 특정 마을 상점에 아이템을 추가할 때 `world_shop_items.sqlite` 또는 `world_shop_items.json`에서 `town_id`와 `shop_type`으로 조회합니다.
2. `dist/game/icon-db.js`의 `EXACT_ITEM_ICON_MAP`에 `shop_name_ko` → `icon_id`를 등록하고, `dist/game/city-markets.js`에 해당 마을 진열 항목을 추가합니다.
3. 실제 게임에 편입된 항목은 DB 재생성 시 자동으로 미사용 풀에서 제외됩니다.
