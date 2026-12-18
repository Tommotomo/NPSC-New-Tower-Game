# 의상실 기본 의상 모션

기본 의상 15종을 리본 크기, 매듭 위치, 재킷과 하의 조합에 따라 옷장에서 22가지로 고를 수 있다. 기존 의상 도감 20벌의 수집 조건은 유지한다.

[기존 11종과 선택형 보기](overview.gif) · [기사, 궁수, 사제, 신부 모션 보기](rpg-overview.gif)

## 기본 단품 15종

의상실 거울에서 모자 2종, 상의 7종, 하의 6종을 부위별로 고른다. 각 단품은 처음부터 입고 염색할 수 있다. 하의에는 신발이 포함된다.

[단품 모션 모아 보기](pieces/overview.gif)

| 8방향 모션 | 모자 | 상의 | 하늘의 하의 | 편도아의 하의 |
| --- | --- | --- | --- | --- |
| [기본 흰 셔츠](pieces/classic-shirt.gif) | — | T1 | B1 클래식 슬랙스 | B5 미니 플리츠 스커트 |
| [슬림 반목 니트](pieces/slim-mockneck.gif) | — | T3 | B1 | B5 |
| [클래식 정장 조끼](pieces/classic-waistcoat.gif) | — | T8 | B1 | B5 |
| [코르셋 블라우스](pieces/corset-blouse.gif) | — | T10 | B1 | B5 |
| [숏팬츠와 롱부츠](pieces/shorts-longboots.gif) | — | T10 | B10 숏팬츠와 롱부츠 | B10 |
| [크라바트 셔츠](pieces/beret-cravat.gif) | H11 클래식 베레모 | T11 | B1 | B5 |
| [크롭 더블 재킷](pieces/satin-bow-jacket.gif) | H12 백 리본 | T12 | B11 와이드 슬랙스 | B12 롱 플레어스커트 |
| [레이스업 셔츠](pieces/lace-up-shirt.gif) | — | T14 | B11 | B14 프릴 미니스커트 |

백 리본은 정면에서 머리에 가려져 카드에 뒷면을 표시한다. 정장 조끼의 시계줄은 방향이 바뀌어도 같은 쪽에 달려 있다.

저장소 루트에서 `node docs/ui-mockups/wardrobe-outfits/basic/motion/build.mjs`를 실행하면 [확정된 시트](../../docs/ui-mockups/wardrobe-outfits/basic/rotate/tools/approved.json)를 확인하고 단품 시트, 썸네일, GIF를 다시 만든다. `--sheets-only`를 붙이면 GIF를 건너뛴다.

## 한 벌과 선택형

| 8방향 모션 | 하늘 | 편도아 |
| --- | --- | --- |
| [들꽃 앞치마 원피스](wildflower-apron.gif) | `wildflower-apron` | `wildflower-apron` |
| [왕립학당 교복](royal-academy.gif) | `royal-academy-shorts` | `royal-academy` |
| [여관의 악사복](tavern-minstrel.gif) | `tavern-minstrel` | `tavern-minstrel` |
| [개화기 산책복 · 큰 리본](promenade-hakama.gif) | `promenade-hakama` | `promenade-hakama` |
| [개화기 산책복 · 작은 리본](promenade-hakama-small.gif) | `promenade-hakama-small` | `promenade-hakama-small` |
| [골목 심부름복](alley-courier.gif) | `alley-courier` | `alley-courier` |
| [대숲 수련복 · 쌍매듭](bamboo-training.gif) | `bamboo-training` | `bamboo-training` |
| [대숲 수련복 · 왼쪽 매듭](bamboo-training-left.gif) | `bamboo-training-left` | `bamboo-training-left` |
| [연등 나들이복](lotus-lantern.gif) | `lotus-lantern` | `lotus-lantern` |
| [항구 세일러복](harbor-sailor.gif) | `harbor-sailor-shorts` | `harbor-sailor` |
| [단풍길 니트 차림](maple-knit.gif) | `maple-knit-pants` | `maple-knit` |
| [첫눈 더플코트](first-snow-duffle.gif) | `first-snow-duffle-denim` | `first-snow-duffle` |
| [흑백 인형 원피스](monochrome-doll.gif) | `monochrome-doll-shorts` | `monochrome-doll` |
| [왕실 근위기사 갑옷](royal-guard.gif) | `royal-guard` | `royal-guard` |
| [숲길 궁수복](forest-archer.gif) | `forest-archer` | `forest-archer` |
| [새벽 성당 사제복](dawn-priest.gif) | `dawn-priest` | `dawn-priest` |
| [새벽 성당 신부복 (수단)](dawn-cassock.gif) | `dawn-cassock` | `dawn-cassock` |

## 섞어 입기

- 기사 망토와 궁수 화살통은 하의에 붙어 있어 하의와 함께 염색된다. 뒤를 보면 망토는 머리카락 안쪽에, 화살통은 후드 바깥쪽에 보인다.
- 궁수 후드와 사제 베일은 `.mask.png`로 얼굴과 앞머리가 보일 범위를 정한다. 벗으면 원래 머리카락이 보인다.
- 수단은 상의와 하의로 구성된다. 허리띠 자락은 어느 방향에서나 입은 사람의 왼쪽으로 내려온다.

## 시트 배치

- 게임용 PNG는 [의상 폴더](../../dist/assets/yard/wardrobe/outfits/)에 있다. 한 칸이 48 × 48px이고 4열과 15행으로 총 60칸이다.
- 1~5행은 대기, 6~10행은 걷기, 11~15행은 액션이다. 각각 정면, 오른쪽 앞, 오른쪽, 오른쪽 뒤, 뒷면 순이다.
- GIF는 하늘과 편도아를 같은 동작으로 보여 준다. 한 화면에 8방향을 함께 넣어 12프레임으로 구성했다. 동작별 시간은 [캐릭터 설정](../../dist/assets/yard/character/characters.json)의 dir5를 따른다.
- 공통 부위와 좌우가 다른 부위는 [의상 목록](../../dist/game/wardrobe-data.js)에서 확인한다. 왼쪽을 볼 때 비대칭 장식은 `.flip.png`를 먼저 합성한 뒤 다른 요소와 함께 뒤집는다.
