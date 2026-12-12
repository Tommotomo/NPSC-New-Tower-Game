#!/usr/bin/env python3
"""Build the unused-icon World Shop Item DB (SQLite + SQL + JSON + CSV).

Reads:
  - model/icon-catalog/items_expansion_review.json (1,349 reviewed icons)
  - dist/game/icon-db.js, dist/game/mana-stones.js, dist/game/weapon-stock-art.js (currently used icons)

Produces in model/icon-catalog/world-shop-db/:
  - world_shop_items.sqlite    (STRICT relational DB with continents, towns, items, and summary views)
  - world_shop_items.sql       (full SQL dump for git diff / reproducibility)
  - world_shop_items.json      (full 685-item catalog with availability_scope & spawn_weight)
  - world_shop_items.csv       (UTF-8 BOM spreadsheet)
  - global_random_general.json (town-agnostic random general-store pool ready for shop rotation)
"""
import csv
import hashlib
import json
import os
import re
import sqlite3
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
CATALOG_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(CATALOG_DIR))

CONTINENTS = [
    ('tower',   '탑 본대륙', '온대·다양',   '탑을 둘러싼 중앙 대륙과 청린국·초원·설산·해안 마을들'),
    ('svalen',  '스발렌',    '극지·빙해',   '북서 피오르드 쇄빙항·대도서관·극야 등불 협곡·빙로 썰매 기지'),
    ('valtera', '발테라',    '온대 구대륙', '옛 왕실·석조 수로교·학자의 도시·올리브 풍차·안개 국경 요새'),
    ('ardena',  '아르데나',  '화산·지열',   '검은 모래 유리항·분화구 온천·지열 유리 공방·유황 가마 고원'),
    ('mirzar',  '미르자르',  '건조·소금',   '소금 돛수레항·거울호수 천문 측량지·붉은 협곡 시장·암염 금고'),
    ('sarawa',  '사라와',    '열대·정글',   '맹그로브 교역항·계절 뗏목 도시·거목 현수교·밀림 고대 사원'),
    ('nevra',   '네브라',    '마법·지맥',   '수정 등대 부두·구리 돔 지맥 수도·유리나무 마력림·피뢰탑 공방'),
]

# All 43 playable towns (matches townLocalExtras in dist/game/city-markets.js)
TOWNS = [
    # 탑 본대륙 (18)
    ('bellgate',    'tower',   '종문성',       '거점', '화덕 빵집·생활 잡화·등반 준비'),
    ('redforge',    'tower',   '노을쇠',       '공업', '대장간·철물·광석·공구·장비'),
    ('sailport',    'tower',   '돛나루',       '항구', '승강항·선박·운반·해산물·교역'),
    ('floodgarden', 'tower',   '물버들뜰',     '수변', '물길·수변 식재료·공예·원예'),
    ('tower0',      'tower',   '문턱도시',     '길드', '길드 원정 보급·모험가 기본 장비'),
    ('orchardfold', 'tower',   '사과울',       '농촌', '과수원·과일·꿀·빵·농기구'),
    ('fourways',    'tower',   '네갈래',       '교역', '대상로 갈림목·잡화·여정품·우편'),
    ('sunveil',     'tower',   '해가림',       '사막', '사막 장터·그늘 장비·건조 보존식'),
    ('charwood',    'tower',   '숯메',         '산림', '산군숲·목재·숯·채집 도구·버섯'),
    ('sumbi',       'tower',   '숨비곶',       '해안', '잠녀 마을·조개·진주·해산물·잠수'),
    ('cloudanchor', 'tower',   '구름닻',       '하늘', '뜬섬 군도·밧줄·매듭·풍향·수선'),
    ('scalemere',   'tower',   '비늘못',       '동방', '청린국 국경·동양 의복·비단·가면·차·다과'),
    ('glimmercove', 'tower',   '윤슬개',       '어촌', '잔잔만 어촌·생선·어구·소박한 식재료'),
    ('promisehold', 'tower',   '약속굴',       '광산', '흰등성이 설산·납골당 뒤 옛 은광·은세공·설산 약초'),
    ('snowcrest',   'tower',   '눈마루',       '설산', '백종 수도회·성물·방한복·대성당'),
    ('glowmarsh',   'tower',   '반딧늪',       '습지', '약초꾼·버섯·약재·곤충·늪배'),
    ('feverbloom',  'tower',   '열꽃성',       '검역', '옛 교역 도시·약품·마스크·고물'),
    ('windmane',    'tower',   '바람말',       '초원', '유목 천막·가죽·말구·육류·치즈'),
    # 스발렌 (4)
    ('havvik',      'svalen',  '하브비크',     '관문', '피오르드 쇄빙 조선항·한랭 어획·항해·잠수'),
    ('bokholm',     'svalen',  '보크홀름',     '학술', '대도서관 마을·고서·문구·지도·기록구'),
    ('lysdal',      'svalen',  '뤼스달',       '중심', '극야 등불 협곡·조명·양초·겨울 축제 장식'),
    ('turna',       'svalen',  '투르나',       '변방', '최북단 빙로 썰매 기지·빙결 무구·방한 장구'),
    # 발테라 (5)
    ('blancfort',   'valtera', '블랑포르',     '관문', '하얀 석회암 항구·수입 사치품·주류·식기'),
    ('corval',      'valtera', '코르발',       '수도', '옛 왕도·왕실 의례복·기사 갑주·악기·놀이·예술품'),
    ('montpetra',   'valtera', '몬트페트라',   '학술', '학자의 도시·서적·광학·측량·필기구'),
    ('oliveira',    'valtera', '올리베라',     '내륙', '풍차·올리브·포도·치즈·베이커리·주방도구'),
    ('grimont',     'valtera', '그리몽',       '변방', '안개 국경 요새·강철 무구·방패·석궁·전술품'),
    # 아르데나 (4)
    ('vetria',      'ardena',  '베트리아',     '관문', '검은 모래 유리항·유리병·염료·공예·해산물'),
    ('roccava',     'ardena',  '로카바',       '수도', '분화구 온천 도시·목욕·향수·구운 요리·디저트'),
    ('vallenera',   'ardena',  '발레네라',     '내륙', '지열 유리·도기 공방·결정·광석·화염 도구'),
    ('solfara',     'ardena',  '솔파라',       '고원', '유황 가마·화산암·용암 무구·마그마 광물'),
    # 미르자르 (4)
    ('tarkan',      'mirzar',  '타르칸',       '관문', '소금 돛수레항·건조 식량·향신료·태양 무구'),
    ('nazir',       'mirzar',  '나지르',       '특색', '거울호수 천문 측량지·망원경·시계·나침·결정'),
    ('kasbar',      'mirzar',  '카스바르',     '중심', '붉은 협곡 절벽 시장·타코·육류·보석·이국 장신구'),
    ('durman',      'mirzar',  '두르만',       '내륙', '암염 금고·열쇠·자물쇠·화폐·상자·계약 서류'),
    # 사라와 (4)
    ('bandar-kaya', 'sarawa',  '반다르 카야',  '관문', '맹그로브 교역항·열대 과일·향신료·열대 수산물·낚시'),
    ('tamarang',    'sarawa',  '타마랑',       '중심', '계절 이동 뗏목 도시·강 물고기·어구·잠수·산호'),
    ('rumanga',     'sarawa',  '루망가',       '정글', '거목 현수교·덩굴 무구·목재·희귀 버섯·곤충'),
    ('prasat-mula', 'sarawa',  '프라사트 물라','오지', '밀림 고대 사원·부족 주술·뼈·가면·의식구'),
    # 네브라 (4)
    ('kaliska',     'nevra',   '칼리스카',     '관문', '수정 등대 부두·마력 수정·보석·수정 무구'),
    ('belgora',     'nevra',   '벨고라',       '수도', '구리 돔 지맥 수도·마법 지팡이·로브·마도 물약'),
    ('yarna',       'nevra',   '야르나',       '내륙', '유리나무 변이 마력림·마계·변이 부산물·희귀 식물'),
    ('sorvin',      'nevra',   '소르빈',       '고원', '마력 피뢰탑·기계 공학·회로·칩·전선·정밀 공구'),
]

TOWN_BY_ID = {t[0]: {'id': t[0], 'continent': t[1], 'name': t[2], 'role': t[3], 'theme': t[4]} for t in TOWNS}
CONTINENT_BY_ID = {c[0]: {'id': c[0], 'name': c[1], 'climate': c[2], 'theme': c[3]} for c in CONTINENTS}

SHOP_LABEL = {'general': '잡화점', 'gear': '무기·방어구점', 'specialty': '특산품점', 'artisan': '공방·특주'}
SCOPE_LABEL = {
    'global_random': '전 지역 공용 랜덤(잡화점)',
    'continent_random': '대륙 공용 랜덤',
    'town_exclusive': '마을 전용',
}

# Must stay in sync with ITEM_CATEGORIES in dist/game/item-categories.js
CANONICAL_GAME_TAXONOMY = {
    '소모품': {'물약·비약', '조명·탐지', '조사·기록용', '정비·윤활', '응급·치료', '부적·마도 소모품', '일반 소모품'},
    '식료품': {'빵·조리식', '차·음료', '보존식·간식', '특산 요리'},
    '도구': {'공예·수리', '계측·측량', '신호·탐사', '운반·수납', '열쇠·해제', '현장 도구'},
    '장비': {'무기', '방어구', '장신구·부적', '아티팩트', '마력석'},
    '재료': {'광물·금속', '식물·약재', '연료·화공', '섬유·부자재', '식재료·곡물', '점토·석재', '마수·부산물', '공예 재료'},
    '문서·단서': {'지도·도면', '편지·전언', '장부·서적', '단서·증거'},
    '의뢰품': {'맡은 물건', '전달·위탁품', '통행·증표', '의뢰 증거품'},
    '영물·알': {'마물의 알', '소형 영물', '사역마'},
    '기념품': {'선물·기념품', '귀중품·보석', '장면 소지품'},
}

# Keywords that indicate a strong regional/exotic/special identity (NOT town-agnostic everyday general store)
REGIONAL_OR_EXOTIC_RE = re.compile(
    r'사무라이|도복|동양식|여우 가면|도깨비|호랑이 가면|용춤|당고|일본도|쿠나이|표창|비파|연꽃|월병|'
    r'크리스마스|산타|눈사람|전나무|겨울|눈송이|우샨카|얼음|서리|빙하|'
    r'화염|불꽃|용암|마그마|유황|흑요석|정동석|루비|'
    r'태양|황금|선인장|사막|모래|모래시계|'
    r'마계|자홍|해골|좀비|독|마녀|마법|전설|불사조|용 |성운|무지개|'
    r'덩굴|대나무|식충|분재|파리지옥|코코넛|자몽|트로피컬|'
    r'부족|드림캐처|부두|의식|토템|인디언|뼈|상아|'
    r'십자군|성기사|사제|십자가|묵주|성물|방독면|의사|알약|메스|주사기|'
    r'우주|카메라|비디오|필름|스포트라이트|확성기|수화기|라디오|카세트|CD|LP|일렉기타|마이크|전기톱|소화기|가스 토치|압력계|밸브|회로|칩|전선|안테나|스위치|콘센트|로봇|'
    r'다이아몬드|미스릴|코발트|에메랄드|수정|보석|가면|암모나이트|화석|타코|부리토|왕관|은빛|은광|백은|납골'
)


def stable_hash(seed):
    return int(hashlib.md5(seed.encode('utf-8')).hexdigest()[:8], 16)


def stable_pick(options, seed):
    return options[stable_hash(seed) % len(options)]


def classify_scope_and_location(item, rarity):
    """Assign (availability_scope, continent_id, town_id, shop_type, spawn_weight).

    3-tier distribution:
      1. global_random    : Town-agnostic random general-shop items (continent_id=None, town_id=None, shop_type='general')
      2. continent_random : Appears randomly across any town in a given continent (town_id=None)
      3. town_exclusive   : Signature/local specialty or themed gear sold in one specific town
    """
    name = item['name_ko']
    cat = item['category']
    sub = item['subcategory']
    seed = item['id']
    h = stable_hash(seed + ':scope')

    # --- A. Global Random General-Shop Pool (마을 구분 없는 공용 잡화 랜덤 풀) ---
    # Everyday consumables, basic food/ingredients, common tools, kitchenware, containers, basic clothing & lifestyle items
    # that lack strong regional/exotic lore markers.
    if rarity in ('일반', '고급') and not REGIONAL_OR_EXOTIC_RE.search(name):
        global_eligible = False
        if cat == '음식' and sub in ('채소', '과일', '빵', '고기', '유제품', '알', '저장식', '과자·디저트', '요리', '음료'):
            # ~50% of everyday non-exotic foods go into the global random general-store pool
            if not re.search(r'와인|샴페인|스테이크|랍스터|타르트|향신료|버섯', name) and (h % 10 < 5):
                global_eligible = True
        elif cat == '주방·식기':
            if h % 10 < 6:
                global_eligible = True
        elif cat == '용기':
            if h % 10 < 5:
                global_eligible = True
        elif cat == '도구' and sub in ('곡괭이', '도끼', '망치', '삽', '괭이', '큰낫', '공구', '정비', '문구', '탐사', '공예 도구', '기타'):
            if h % 10 < 4:
                global_eligible = True
        elif cat == '생활 소품' and sub in ('조명', '가방', '의료', '기타', '놀이', '미용', '인형'):
            if not re.search(r'체스|흉상|실크햇|왕관', name) and (h % 10 < 5):
                global_eligible = True
        elif cat == '방어구' and sub in ('머리', '신발', '하의', '상의', '장갑') and rarity == '일반':
            if not re.search(r'기사|판금|중갑|성기사|사제|왕실', name) and (h % 10 < 3):
                global_eligible = True
        elif cat == '무기' and sub in ('화살', '단검', '검', '창', '둔기', '활') and rarity == '일반':
            if re.search(r'나무|돌|구리|철|기본|단순|청동|화살', name) and (h % 10 < 4):
                global_eligible = True
        elif cat in ('식물·목재', '꽃') and rarity == '일반':
            if h % 10 < 3:
                global_eligible = True
        elif cat == '낚시·항해' and sub in ('낚시', '낚싯대') and rarity == '일반':
            if h % 10 < 3:
                global_eligible = True

        if global_eligible:
            weight = 8 if rarity == '일반' else 4
            return 'global_random', None, None, 'general', weight

    # --- B. Determine primary thematic town & shop_type ---
    town_id, shop_type = route_town(item)
    continent_id = TOWN_BY_ID[town_id]['continent']

    # --- C. Decide continent_random vs town_exclusive ---
    # Strong signature/rare/specialty items stay town_exclusive;
    # broader regional materials/gear/seafood/produce can be continent_random (~28-32% of regional items)
    # while preserving healthy town_exclusive inventories for every town.
    continent_random_ok = (
        rarity in ('일반', '고급', '희귀')
        and not re.search(r'사무라이|도복|동양식|여우 가면|도깨비|호랑이 가면|당고|일본도|쿠나이|표창|은광|납골|방독면|의사|알약|메스|주사기|크리스마스|산타|눈사람|선인장|사막|모래시계|부족|드림캐처|부두|토템|암모나이트|화석', name)
        and cat in ('보석·광물', '수산물', '음식', '무기', '방어구', '도구', '기계·전자 부품', '식물·목재', '생물 부산물', '낚시·항해')
    )
    # Keep sparser towns protected from losing their exclusive items
    protected_towns = {
        'scalemere', 'promisehold', 'feverbloom', 'glimmercove', 'glowmarsh', 'sumbi',
        'snowcrest', 'durman', 'nazir', 'lysdal', 'havvik', 'bokholm', 'tarkan',
        'prasat-mula', 'tamarang', 'grimont', 'sunveil', 'cloudanchor', 'sailport',
    }
    if continent_random_ok and town_id not in protected_towns and (h % 100) < 42:
        c_shop = shop_type if shop_type in ('general', 'gear', 'artisan') else 'general'
        weight = 6 if rarity == '일반' else 4 if rarity == '고급' else 2
        return 'continent_random', continent_id, None, c_shop, weight

    weight = 5 if rarity == '일반' else 4 if rarity == '고급' else 2 if rarity == '희귀' else 1
    return 'town_exclusive', continent_id, town_id, shop_type, weight


def route_town(item):
    """Assign the best-fitting (town_id, shop_type) using icon category, subcategory, and name."""
    name = item['name_ko']
    cat = item['category']
    sub = item['subcategory']
    seed = item['id']

    # 1. Strong thematic keyword overrides (highest precision)
    if re.search(r'사무라이|도복|동양식|여우 가면|도깨비|호랑이 가면|용춤|당고|일본도|쿠나이|표창|만돌린|비파|연꽃|월병', name):
        shop = 'gear' if cat in ('무기', '방어구') else 'specialty'
        return 'scalemere', shop

    if re.search(r'은빛|백은|은광|납골|은제|은반지|은목걸이|은괴|은화', name):
        shop = 'gear' if cat in ('무기', '방어구') else 'specialty'
        return 'promisehold', shop

    if re.search(r'크리스마스|산타|눈사람|전나무|겨울|눈송이|우샨카|털 ', name):
        town = stable_pick(['lysdal', 'turna', 'snowcrest'], seed)
        shop = 'gear' if cat in ('무기', '방어구') else 'specialty'
        return town, shop

    if re.search(r'얼음|서리|빙하|수정', name) and cat in ('무기', '방어구', '도구'):
        return stable_pick(['turna', 'kaliska'], seed), 'gear'

    if re.search(r'화염|불꽃|용암|마그마|유황|흑요석|정동석|루비', name):
        town = stable_pick(['solfara', 'vallenera'], seed)
        shop = 'gear' if cat in ('무기', '방어구') else 'specialty'
        return town, shop

    if re.search(r'태양|황금', name) and cat in ('무기', '방어구', '도구', '장신구'):
        return stable_pick(['tarkan', 'kasbar', 'sunveil', 'corval'], seed), 'gear'

    if re.search(r'선인장|사막|모래|수통|물통|양산|모래시계', name):
        shop = 'gear' if cat in ('무기', '방어구') else 'specialty'
        return stable_pick(['sunveil', 'tarkan', 'kasbar'], seed), shop

    if re.search(r'마계|자홍|해골|좀비|독|마녀|마법', name):
        if cat in ('무기', '방어구'):
            return stable_pick(['belgora', 'yarna'], seed), 'gear'
        if cat == '생물 부산물':
            return stable_pick(['yarna', 'prasat-mula'], seed), 'specialty'
        return stable_pick(['belgora', 'yarna'], seed), 'artisan'

    if re.search(r'덩굴|자연|대나무|식충|분재|파리지옥|도토리|코코넛|자몽|생강|트로피컬', name):
        town = stable_pick(['rumanga', 'bandar-kaya', 'charwood'], seed)
        shop = 'gear' if cat in ('무기', '방어구') else 'specialty'
        return town, shop

    if re.search(r'뼈|상아', name) and cat in ('무기', '도구'):
        return stable_pick(['prasat-mula', 'rumanga'], seed), 'gear'

    if re.search(r'십자군|성기사|사제|십자가|묵주|성물|방독면|의사|알약|메스|주사기|약병|연고|붕대|마스크', name):
        if re.search(r'방독면|의사|알약|메스|주사기|약병|연고|붕대|마스크', name):
            return 'feverbloom', 'general'
        return stable_pick(['snowcrest', 'promisehold', 'corval'], seed), ('gear' if cat == '방어구' else 'specialty')

    if re.search(r'우주|카메라|비디오|필름|스포트라이트|확성기|수화기|라디오|카세트|CD|LP|일렉기타|마이크|전기톱|소화기|가스 토치|압력계|밸브|회로|칩|전선|안테나|스위치|콘센트|로봇', name):
        return stable_pick(['sorvin', 'belgora', 'montpetra'], seed), 'artisan'

    if re.search(r'체스|주사위|도미노|트럼프|흉상|액자|실크햇|광대|가발|풍선|립스틱|향수|부채|손거울', name):
        return stable_pick(['corval', 'blancfort', 'roccava', 'bokholm', 'montpetra'], seed), 'specialty'

    if re.search(r'타코|부리토|살라미|핫도그|고추장|향신료|육포|건조|소금', name):
        return stable_pick(['kasbar', 'tarkan', 'sunveil', 'bandar-kaya'], seed), 'specialty'

    if re.search(r'와인|샴페인|치즈|와플|프레첼|크루아상|케이크|타르트|파이|도넛|커피|핫초코|티백|마시멜로|식빵|샌드위치', name):
        return stable_pick(['oliveira', 'blancfort', 'roccava', 'bellgate'], seed), 'specialty'

    if re.search(r'버섯', name):
        return stable_pick(['glowmarsh', 'rumanga', 'charwood', 'feverbloom'], seed), 'specialty'

    if re.search(r'잠수|오리발|스노클|산소통|닻|구명|노\(패들\)|낚시|루어|찌', name):
        return stable_pick(['havvik', 'tamarang', 'bandar-kaya', 'sumbi'], seed), 'general'

    if re.search(r'부족|드림캐처|부두|의식|토템|인디언', name):
        return stable_pick(['prasat-mula', 'rumanga'], seed), 'specialty'

    if re.search(r'암모나이트|화석', name):
        return stable_pick(['montpetra', 'nazir', 'vallenera'], seed), 'specialty'

    # 2. Category-level thematic routing
    if cat == '기계·전자 부품':
        return stable_pick(['sorvin', 'belgora', 'redforge', 'montpetra'], seed), 'artisan'

    if cat == '악기':
        return stable_pick(['corval', 'blancfort', 'bellgate', 'bokholm'], seed), 'specialty'

    if cat == '마법·주술':
        return stable_pick(['belgora', 'prasat-mula', 'yarna'], seed), 'artisan'

    if cat == '낚시·항해':
        return stable_pick(['havvik', 'tamarang', 'sailport', 'glimmercove'], seed), 'general'

    if cat == '주방·식기':
        return stable_pick(['oliveira', 'blancfort', 'bellgate', 'roccava'], seed), 'general'

    if cat == '문서·책':
        return stable_pick(['bokholm', 'montpetra', 'durman'], seed), 'specialty'

    if cat == '화폐' or cat == '상자·보물':
        return stable_pick(['durman', 'kasbar', 'fourways'], seed), 'specialty'

    if cat == '수산물':
        if sub in ('조개·껍데기', '갑각류', '두족류', '해양 동물'):
            return stable_pick(['sumbi', 'bandar-kaya', 'tamarang', 'vetria'], seed), 'specialty'
        return stable_pick(['havvik', 'glimmercove', 'sailport', 'tamarang', 'vetria'], seed), 'specialty'

    if cat == '음식':
        if sub == '고기':
            return stable_pick(['windmane', 'roccava', 'kasbar', 'bellgate'], seed), 'general'
        if sub == '과일':
            return stable_pick(['orchardfold', 'bandar-kaya', 'oliveira'], seed), 'general'
        if sub == '채소':
            return stable_pick(['oliveira', 'orchardfold', 'floodgarden', 'bellgate'], seed), 'general'
        if sub == '과자·디저트':
            return stable_pick(['roccava', 'blancfort', 'corval', 'orchardfold'], seed), 'specialty'
        if sub == '저장식':
            return stable_pick(['sunveil', 'tarkan', 'fourways'], seed), 'general'
        if sub in ('빵', '유제품', '알'):
            return stable_pick(['oliveira', 'bellgate', 'windmane'], seed), 'general'
        return stable_pick(['bellgate', 'roccava', 'kasbar', 'oliveira', 'bandar-kaya', 'sunveil'], seed), 'general'

    if cat == '무기':
        if re.search(r'다이아몬드|미스릴|코발트|보석|무지개|에메랄드', name):
            return stable_pick(['kaliska', 'grimont', 'corval'], seed), 'gear'
        if re.search(r'강철|철|흑철|흑동', name):
            return stable_pick(['grimont', 'redforge', 'tower0', 'promisehold'], seed), 'gear'
        return stable_pick(['tower0', 'redforge', 'grimont', 'fourways'], seed), 'gear'

    if cat == '방어구':
        if re.search(r'기사|판금|중갑|강철', name):
            return stable_pick(['corval', 'grimont', 'redforge', 'snowcrest'], seed), 'gear'
        if re.search(r'숲|사냥꾼|가죽|털', name):
            return stable_pick(['charwood', 'windmane', 'turna', 'rumanga', 'snowcrest'], seed), 'gear'
        if re.search(r'에메랄드|청록|수정', name):
            return stable_pick(['kaliska', 'yarna'], seed), 'gear'
        if re.search(r'두건|망토|로브|모자|샌들|스카프|천', name):
            return stable_pick(['sunveil', 'tarkan', 'snowcrest', 'cloudanchor', 'blancfort'], seed), 'gear'
        return stable_pick(['corval', 'blancfort', 'fourways', 'tower0', 'cloudanchor'], seed), 'gear'

    if cat == '장신구':
        return stable_pick(['kasbar', 'sunveil', 'promisehold', 'corval', 'kaliska', 'blancfort'], seed), 'specialty'

    if cat == '도구':
        if sub in ('곡괭이', '도끼', '망치', '삽', '괭이', '큰낫'):
            if re.search(r'다이아몬드|미스릴|코발트|보석|무지개', name):
                return stable_pick(['kaliska', 'sorvin', 'redforge', 'promisehold'], seed), 'artisan'
            return stable_pick(['redforge', 'promisehold', 'orchardfold', 'charwood', 'tower0'], seed), 'general'
        if sub in ('열쇠', '자물쇠', '구속구'):
            return stable_pick(['durman', 'grimont', 'fourways'], seed), 'general'
        if sub in ('문구', '광학', '탐사'):
            return stable_pick(['bokholm', 'montpetra', 'nazir'], seed), 'general'
        if sub in ('공구', '정비', '부품'):
            return stable_pick(['redforge', 'sorvin', 'cloudanchor', 'montpetra'], seed), 'general'
        return stable_pick(['fourways', 'tower0', 'cloudanchor', 'bokholm'], seed), 'general'

    if cat == '보석·광물':
        if sub in ('결정', '보석', '구슬'):
            return stable_pick(['kaliska', 'nazir', 'kasbar', 'vetria', 'vallenera'], seed), 'specialty'
        if sub in ('주괴', '광석', '원석'):
            return stable_pick(['redforge', 'promisehold', 'solfara', 'vallenera', 'durman', 'nazir', 'vetria'], seed), 'specialty'
        return stable_pick(['solfara', 'vallenera', 'vetria', 'charwood'], seed), 'general'

    if cat == '생물 부산물':
        if sub in ('곤충', '파충류'):
            return stable_pick(['rumanga', 'glowmarsh', 'prasat-mula'], seed), 'specialty'
        if sub in ('깃털', '날개'):
            return stable_pick(['cloudanchor', 'prasat-mula', 'yarna'], seed), 'specialty'
        return stable_pick(['prasat-mula', 'yarna', 'turna', 'windmane'], seed), 'specialty'

    if cat == '식물·목재':
        return stable_pick(['charwood', 'rumanga', 'floodgarden', 'yarna'], seed), 'general'

    if cat == '꽃':
        return stable_pick(['floodgarden', 'orchardfold', 'oliveira', 'feverbloom', 'promisehold', 'yarna'], seed), 'specialty'

    if cat == '자연물':
        return stable_pick(['sumbi', 'tamarang', 'turna', 'solfara', 'cloudanchor'], seed), 'specialty'

    if cat == '용기':
        return stable_pick(['vetria', 'vallenera', 'sunveil', 'feverbloom', 'bellgate'], seed), 'general'

    if cat == '축제·장식':
        return stable_pick(['lysdal', 'corval', 'snowcrest', 'roccava'], seed), 'specialty'

    return stable_pick(['fourways', 'bokholm', 'montpetra', 'feverbloom', 'cloudanchor'], seed), 'general'


def map_game_taxonomy(item):
    """Map catalog (category, subcategory) to canonical NPSC (game_category, game_subcategory, price, rarity)."""
    name = item['name_ko']
    cat = item['category']
    sub = item['subcategory']

    if re.search(r'태양|무지개|불사조|마계|전설|용 |성기사|성운|왕관|보석 장식', name):
        rarity, mult = '명품', 3.0
    elif re.search(r'다이아몬드|미스릴|에메랄드|루비|코발트|흑요석|화염|얼음|서리|마법|황금|은빛|수정|정동석|화석', name):
        rarity, mult = '희귀', 2.0
    elif re.search(r'강철|청록|혈철|흑동|사제|정복|와인|샴페인|케이크|스테이크|랍스터|향수|망원경|나침|회중시계|하프|리라|류트', name):
        rarity, mult = '고급', 1.4
    else:
        rarity, mult = '일반', 1.0

    if cat == '무기':
        base = 28 if sub in ('대검', '양손도끼', '양손망치', '석궁', '지팡이') else 20 if sub in ('검', '창', '삼지창', '둔기', '활', '단검', '완드', '채찍') else 8
        return '장비', '무기', max(4, int(round(base * mult))), rarity
    if cat == '방어구':
        base = 26 if sub in ('상의', '방패') else 18
        return '장비', '방어구', max(8, int(round(base * mult))), rarity
    if cat == '장신구':
        return '장비', '장신구·부적', max(14, int(round(24 * mult))), rarity
    if cat == '음식':
        if sub == '음료':
            return '식료품', '차·음료', max(3, int(round(5 * mult))), rarity
        if sub in ('빵', '요리'):
            return '식료품', ('특산 요리' if mult >= 1.4 else '빵·조리식'), max(4, int(round(6 * mult))), rarity
        if sub in ('과자·디저트', '저장식'):
            return '식료품', '보존식·간식', max(3, int(round(5 * mult))), rarity
        return '재료', '식재료·곡물', max(2, int(round(4 * mult))), rarity
    if cat == '수산물':
        if sub == '조개·껍데기':
            return '재료', '공예 재료', max(4, int(round(6 * mult))), rarity
        return '재료', '식재료·곡물', max(3, int(round(6 * mult))), rarity
    if cat == '도구':
        if sub == '문구':
            return '소모품', '조사·기록용', max(3, int(round(7 * mult))), rarity
        if sub == '정비':
            return '소모품', '정비·윤활', max(4, int(round(8 * mult))), rarity
        if sub == '의료':
            return '소모품', '응급·치료', max(5, int(round(9 * mult))), rarity
        sub_map = {
            '열쇠': '열쇠·해제', '자물쇠': '열쇠·해제',
            '광학': '계측·측량', '탐사': '신호·탐사', '신호': '신호·탐사',
            '공예 도구': '공예·수리', '공구': '공예·수리',
        }
        g_sub = sub_map.get(sub, '현장 도구')
        return '도구', g_sub, max(4, int(round(10 * mult))), rarity
    if cat == '낚시·항해':
        return '도구', '현장 도구', max(5, int(round(11 * mult))), rarity
    if cat == '주방·식기':
        return '도구', '공예·수리', max(4, int(round(8 * mult))), rarity
    if cat == '악기':
        return '기념품', '선물·기념품', max(12, int(round(18 * mult))), rarity
    if cat == '마법·주술':
        if sub == '물약·병':
            return '소모품', '부적·마도 소모품', max(8, int(round(14 * mult))), rarity
        return '장비', '장신구·부적', max(12, int(round(20 * mult))), rarity
    if cat == '보석·광물':
        if sub in ('보석', '결정', '구슬'):
            return '기념품', '귀중품·보석', max(12, int(round(22 * mult))), rarity
        if sub in ('주괴', '광석', '원석'):
            return '재료', '광물·금속', max(5, int(round(10 * mult))), rarity
        return '재료', '점토·석재', max(4, int(round(8 * mult))), rarity
    if cat == '생물 부산물':
        return '재료', '마수·부산물', max(4, int(round(9 * mult))), rarity
    if cat in ('식물·목재', '꽃'):
        return ('기념품', '선물·기념품', max(4, int(round(7 * mult))), rarity) if cat == '꽃' else ('재료', '식물·약재', max(3, int(round(5 * mult))), rarity)
    if cat == '자연물':
        return '재료', '공예 재료', max(5, int(round(9 * mult))), rarity
    if cat == '기계·전자 부품':
        return '재료', '공예 재료', max(6, int(round(12 * mult))), rarity
    if cat == '문서·책':
        if re.search(r'지도|도면|해도|나침', name):
            return '문서·단서', '지도·도면', max(6, int(round(11 * mult))), rarity
        if re.search(r'편지|봉투|서신|초대|엽서', name):
            return '문서·단서', '편지·전언', max(4, int(round(8 * mult))), rarity
        return '문서·단서', '장부·서적', max(6, int(round(10 * mult))), rarity
    if cat == '용기':
        return '도구', '운반·수납', max(4, int(round(7 * mult))), rarity
    if cat in ('생활 소품', '축제·장식', '화폐', '상자·보물'):
        if sub == '조명':
            return '소모품', '조명·탐지', max(4, int(round(7 * mult))), rarity
        if sub == '의료':
            return '소모품', '응급·치료', max(5, int(round(8 * mult))), rarity
        if sub == '가방':
            return '도구', '운반·수납', max(6, int(round(10 * mult))), rarity
        return '기념품', '선물·기념품', max(5, int(round(10 * mult))), rarity
    return '기념품', '선물·기념품', 8, rarity


def build():
    review = json.load(open(os.path.join(CATALOG_DIR, 'items_expansion_review.json'), encoding='utf-8'))

    used = set()
    for rel in [r'dist\game\icon-db.js', r'dist\game\mana-stones.js', r'dist\game\weapon-stock-art.js']:
        txt = open(os.path.join(ROOT, rel), encoding='utf-8').read()
        for m in re.finditer(r'(?:itemImg|item)\((\d+)\)|/items/item(\d+)\.png', txt):
            used.add('item' + (m.group(1) or m.group(2)))

    unused = [x for x in review if x['group'] == 'main' and not x.get('exclude') and x['id'] not in used]
    unused.sort(key=lambda x: x['order'])

    rows = []
    for it in unused:
        g_cat, g_sub, price, rarity = map_game_taxonomy(it)
        scope, cont_id, town_id, shop_type, weight = classify_scope_and_location(it, rarity)
        cont = CONTINENT_BY_ID[cont_id] if cont_id else None
        town = TOWN_BY_ID[town_id] if town_id else None
        num = it['id'][4:]
        base_name = it['name_ko']
        clean_name = re.sub(r'\(추정\)|\(신형\)', '', base_name).strip()

        if scope == 'global_random':
            item_id = f"item.world.global.general.{num}"
            shop_name = clean_name
            desc = f"어느 마을 잡화점에서나 날마다 무작위로 진열될 수 있는 {rarity} {g_sub}. ({it['category']} · {it['subcategory']})"
        elif scope == 'continent_random':
            item_id = f"item.world.{cont['id']}.region.{num}"
            shop_name = clean_name
            desc = f"{cont['name']} 대륙 각지 마을의 {SHOP_LABEL[shop_type]}에서 무작위로 등장하는 {rarity} {g_sub}. ({it['category']} · {it['subcategory']})"
        else:
            item_id = f"item.world.{cont['id']}.{town['id']}.{num}"
            shop_name = f"{town['name']} {clean_name}" if shop_type == 'specialty' and not clean_name.startswith(town['name']) else clean_name
            desc = f"{cont['name']} 대륙 {town['name']}의 {SHOP_LABEL[shop_type]}에서만 취급하는 {rarity} {g_sub}. ({it['category']} · {it['subcategory']})"

        rows.append({
            'item_id': item_id,
            'icon_id': it['id'],
            'icon_path': f"./assets/icon-db/items/{it['file']}",
            'icon_name_ko': base_name,
            'shop_name_ko': shop_name,
            'availability_scope': scope,
            'scope_label': SCOPE_LABEL[scope],
            'spawn_weight': weight,
            'continent_id': cont['id'] if cont else None,
            'continent_name': cont['name'] if cont else '전 대륙 공용',
            'town_id': town['id'] if town else None,
            'town_name': town['name'] if town else ('전 마을 랜덤' if scope == 'global_random' else f"{cont['name']} 마을 랜덤"),
            'shop_type': shop_type,
            'shop_label': SHOP_LABEL[shop_type],
            'game_category': g_cat,
            'game_subcategory': g_sub,
            'icon_category': it['category'],
            'icon_subcategory': it['subcategory'],
            'suggested_price': price,
            'rarity': rarity,
            'description': desc,
            'status': 'planned',
        })

    # Strict invariants
    assert len({r['icon_id'] for r in rows}) == len(rows)
    assert len({r['item_id'] for r in rows}) == len(rows)
    for r in rows:
        valid_subs = CANONICAL_GAME_TAXONOMY.get(r['game_category'])
        assert valid_subs and r['game_subcategory'] in valid_subs, (
            f"Invalid taxonomy: {r['item_id']} -> {r['game_category']} / {r['game_subcategory']}"
        )
        png_abs = os.path.join(ROOT, 'dist', r['icon_path'].lstrip('./').replace('/', os.sep))
        assert os.path.isfile(png_abs), f"Missing icon file: {png_abs}"

    # 1. Write full JSON + dedicated global_random_general.json
    with open(os.path.join(HERE, 'world_shop_items.json'), 'w', encoding='utf-8') as f:
        json.dump(rows, f, ensure_ascii=False, indent=2)

    global_rows = [r for r in rows if r['availability_scope'] == 'global_random']
    with open(os.path.join(HERE, 'global_random_general.json'), 'w', encoding='utf-8') as f:
        json.dump(global_rows, f, ensure_ascii=False, indent=2)

    # 2. Write CSV (use empty string for NULL continent_id / town_id)
    csv_path = os.path.join(HERE, 'world_shop_items.csv')
    cols = list(rows[0].keys())
    with open(csv_path, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        for r in rows:
            w.writerow({k: ('' if v is None else v) for k, v in r.items()})

    # 3. Build SQLite DB + SQL dump
    sqlite_path = os.path.join(HERE, 'world_shop_items.sqlite')
    if os.path.exists(sqlite_path):
        os.remove(sqlite_path)
    conn = sqlite3.connect(sqlite_path)
    cur = conn.cursor()
    cur.executescript("""
    PRAGMA foreign_keys = ON;

    CREATE TABLE continent (
      continent_id TEXT PRIMARY KEY,
      name_ko      TEXT NOT NULL,
      climate      TEXT NOT NULL,
      theme        TEXT NOT NULL
    ) STRICT;

    CREATE TABLE town (
      town_id      TEXT PRIMARY KEY,
      continent_id TEXT NOT NULL REFERENCES continent(continent_id),
      name_ko      TEXT NOT NULL,
      role         TEXT NOT NULL,
      theme        TEXT NOT NULL
    ) STRICT;

    CREATE TABLE world_shop_item (
      item_id            TEXT PRIMARY KEY,
      icon_id            TEXT NOT NULL UNIQUE,
      icon_path          TEXT NOT NULL UNIQUE,
      icon_name_ko       TEXT NOT NULL,
      shop_name_ko       TEXT NOT NULL,
      availability_scope TEXT NOT NULL CHECK (availability_scope IN ('global_random','continent_random','town_exclusive')),
      spawn_weight       INTEGER NOT NULL CHECK (spawn_weight BETWEEN 1 AND 10),
      continent_id       TEXT REFERENCES continent(continent_id),
      town_id            TEXT REFERENCES town(town_id),
      shop_type          TEXT NOT NULL CHECK (shop_type IN ('general','gear','specialty','artisan')),
      game_category      TEXT NOT NULL,
      game_subcategory   TEXT NOT NULL,
      icon_category      TEXT NOT NULL,
      icon_subcategory   TEXT NOT NULL,
      suggested_price    INTEGER NOT NULL CHECK (suggested_price > 0),
      rarity             TEXT NOT NULL CHECK (rarity IN ('일반','고급','희귀','명품')),
      description        TEXT NOT NULL,
      status             TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','archived')),
      CHECK (
        (availability_scope = 'global_random'    AND continent_id IS NULL     AND town_id IS NULL) OR
        (availability_scope = 'continent_random' AND continent_id IS NOT NULL AND town_id IS NULL) OR
        (availability_scope = 'town_exclusive'   AND continent_id IS NOT NULL AND town_id IS NOT NULL)
      )
    ) STRICT;

    CREATE INDEX idx_wsi_scope ON world_shop_item(availability_scope, shop_type);
    CREATE INDEX idx_wsi_continent ON world_shop_item(continent_id, availability_scope);
    CREATE INDEX idx_wsi_town ON world_shop_item(town_id, shop_type);
    CREATE INDEX idx_wsi_cat ON world_shop_item(game_category, game_subcategory);

    CREATE VIEW v_scope_summary AS
    SELECT availability_scope,
           COUNT(*) AS item_count,
           MIN(suggested_price) AS min_price,
           MAX(suggested_price) AS max_price,
           ROUND(AVG(spawn_weight), 2) AS avg_weight
    FROM world_shop_item
    GROUP BY availability_scope
    ORDER BY item_count DESC;

    CREATE VIEW v_global_random_general AS
    SELECT item_id, icon_id, shop_name_ko, game_category, game_subcategory,
           suggested_price, rarity, spawn_weight, icon_path, description
    FROM world_shop_item
    WHERE availability_scope = 'global_random'
    ORDER BY spawn_weight DESC, game_category, item_id;

    CREATE VIEW v_continent_summary AS
    SELECT c.continent_id, c.name_ko AS continent_name,
           SUM(CASE WHEN w.availability_scope='continent_random' THEN 1 ELSE 0 END) AS continent_random_cnt,
           SUM(CASE WHEN w.availability_scope='town_exclusive' THEN 1 ELSE 0 END) AS town_exclusive_cnt,
           COUNT(w.item_id) AS total_regional_items,
           COUNT(DISTINCT w.town_id) AS exclusive_town_count,
           MIN(w.suggested_price) AS min_price,
           MAX(w.suggested_price) AS max_price
    FROM continent c
    LEFT JOIN world_shop_item w ON w.continent_id = c.continent_id
    GROUP BY c.continent_id
    ORDER BY total_regional_items DESC;

    CREATE VIEW v_town_summary AS
    SELECT t.continent_id, c.name_ko AS continent_name,
           t.town_id, t.name_ko AS town_name, t.role,
           COUNT(w.item_id) AS exclusive_items,
           SUM(CASE WHEN w.shop_type='general' THEN 1 ELSE 0 END) AS general_cnt,
           SUM(CASE WHEN w.shop_type='gear' THEN 1 ELSE 0 END) AS gear_cnt,
           SUM(CASE WHEN w.shop_type='specialty' THEN 1 ELSE 0 END) AS specialty_cnt,
           SUM(CASE WHEN w.shop_type='artisan' THEN 1 ELSE 0 END) AS artisan_cnt
    FROM town t
    JOIN continent c ON c.continent_id = t.continent_id
    LEFT JOIN world_shop_item w ON w.town_id = t.town_id AND w.availability_scope = 'town_exclusive'
    GROUP BY t.town_id
    ORDER BY t.continent_id, exclusive_items DESC;
    """)

    cur.executemany('INSERT INTO continent VALUES (?,?,?,?)', CONTINENTS)
    cur.executemany('INSERT INTO town VALUES (?,?,?,?,?)', TOWNS)
    cur.executemany(
        """INSERT INTO world_shop_item (
          item_id, icon_id, icon_path, icon_name_ko, shop_name_ko,
          availability_scope, spawn_weight, continent_id, town_id, shop_type,
          game_category, game_subcategory, icon_category, icon_subcategory,
          suggested_price, rarity, description, status
        ) VALUES (
          :item_id, :icon_id, :icon_path, :icon_name_ko, :shop_name_ko,
          :availability_scope, :spawn_weight, :continent_id, :town_id, :shop_type,
          :game_category, :game_subcategory, :icon_category, :icon_subcategory,
          :suggested_price, :rarity, :description, :status
        )""",
        rows,
    )
    conn.commit()

    # Dump SQL
    sql_path = os.path.join(HERE, 'world_shop_items.sql')
    with open(sql_path, 'w', encoding='utf-8', newline='\n') as f:
        for line in conn.iterdump():
            f.write(line + '\n')

    # Print summary stats
    print(f'Built world_shop_items DB with {len(rows)} unique unused icons!')
    print('\n--- By Availability Scope ---')
    for row in cur.execute('SELECT * FROM v_scope_summary'):
        print(' ', row)
    print('\n--- By Continent (continent_random + town_exclusive) ---')
    for row in cur.execute('SELECT * FROM v_continent_summary'):
        print(' ', row)
    print('\n--- By Shop Type ---')
    print(' ', dict(Counter(r['shop_type'] for r in rows)))
    print('\n--- By Game Category ---')
    print(' ', dict(Counter(r['game_category'] for r in rows)))
    print('\n--- Global Random General Pool Categories ---')
    print(' ', dict(Counter((r['game_category'], r['game_subcategory']) for r in global_rows)))
    print('\n--- Towns with 0 exclusive items ---')
    empty_towns = [r for r in cur.execute('SELECT town_id, town_name FROM v_town_summary WHERE exclusive_items = 0')]
    print(' ', empty_towns)
    assert len(empty_towns) == 0, f'Empty towns remain: {empty_towns}'
    print('\n--- Min/Max Exclusive Items per Town (43 towns) ---')
    town_rows = list(cur.execute('SELECT continent_id, town_id, town_name, exclusive_items FROM v_town_summary ORDER BY exclusive_items ASC'))
    print('  Lowest 8:', town_rows[:8])
    print('  Highest 5:', town_rows[-5:])
    conn.close()


if __name__ == '__main__':
    build()
