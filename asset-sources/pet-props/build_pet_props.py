# -*- coding: utf-8 -*-
"""고양이 방 · 강아지 방 꾸미기 소품 24종 (맵 1:1 밀도 · 3/4 탑뷰 · 재질별 셀아웃 외곽선 · 접지 그림자)"""
import math, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "annex-props"))
from porch_v2 import C, MAT, in_ell, cyl_shade, rgba
from fx import ground_shadow, wall_shadow

OUT = os.path.normpath(os.path.join(ROOT, "..", "dist", "assets", "cats", "props"))
os.makedirs(OUT, exist_ok=True)

MAT.update({
    'cream':  ["#6E5840", "#A88D6B", "#CBB38E", "#E3D2B2", "#F5ECDA"],
    'pink':   ["#6E3548", "#A35269", "#CC778E", "#E3A2B3", "#F4CED8"],
    'mint':   ["#2E5649", "#4B826E", "#70AB94", "#9DCBB8", "#C8E6D8"],
    'sky':    ["#2B4D68", "#477496", "#6D9EC0", "#9BC4DF", "#CEE6F5"],
    'gold':   ["#6E4C1B", "#A37429", "#CE9B3E", "#E8BE62", "#F7E09E"],
    'sisal':  ["#6E5634", "#9E7E50", "#C0A06C", "#D8BC8B", "#ECE0BC"],
    'leaf':   ["#2F4A2A", "#4A6B3A", "#6A8C4A", "#8CAA5E", "#AFC67C"],
    'clay':   ["#5A2E1C", "#8A4A2C", "#AE6A40", "#C8885A", "#DCA678"],
    'porc':   ["#7E7260", "#BFB396", "#DDD3B8", "#EEE7D2", "#FBF7EC"],
    'lav':    ["#3E3256", "#5E4E80", "#806EA4", "#A493C2", "#C6B8DC"],
    'water':  ["#28596A", "#3F869A", "#64B4C6", "#96D8E4", "#D0F4FA"],
    'orange': ["#6E3219", "#A85028", "#D4723A", "#EC9858", "#F9C488"],
})

def rect(c, x0, y0, x1, y1, mat, shade_fn):
    for y in range(y0, y1):
        for x in range(x0, x1):
            c.set(x, y, mat, shade_fn(x, y))

def ell(c, cx, cy, rx, ry, mat, shade_fn):
    for y in range(c.h):
        for x in range(c.w):
            if in_ell(x, y, cx, cy, rx, ry):
                c.set(x, y, mat, shade_fn(x, y))

def finish_floor(c, cx, cy, rx, ry=2.2, extra=1):
    c.outline()
    return ground_shadow(c.image(), cx, cy, rx, ry, extra)

def finish_wall(c):
    c.outline()
    return wall_shadow(c.image(), 1, 1)

# ==================== 고양이 방 12종 ====================

def cat_tower():
    c = C(24, 34)
    # 받침판
    rect(c, 3, 27, 21, 31, 'wood', lambda x, y: 3 if y == 27 else (2 if y < 30 else 1))
    # 왼쪽 낮은 기둥 + 중간 발판
    rect(c, 6, 17, 10, 27, 'sisal', lambda x, y: 3 if x == 6 else (2 if (y % 2 == 0) else 1))
    rect(c, 2, 14, 13, 17, 'cream', lambda x, y: 4 if y == 14 else (3 if y == 15 else 2))
    # 오른쪽 높은 기둥 + 꼭대기 발판
    rect(c, 15, 9, 19, 27, 'sisal', lambda x, y: 3 if x == 15 else (2 if (y % 2 == 0) else 1))
    rect(c, 11, 5, 22, 9, 'pink', lambda x, y: 4 if y == 5 else (3 if y < 8 else 2))
    # 꼭대기 푹신한 홈
    rect(c, 13, 6, 20, 7, 'cream', lambda x, y: 4)
    # 매달린 방울 공
    c.set(12, 9, 'cord', 1, nool=True); c.set(12, 10, 'cord', 1, nool=True)
    c.set(12, 11, 'gold', 3); c.set(13, 11, 'gold', 2); c.set(12, 12, 'gold', 2)
    return finish_floor(c, 12, 31, 9.5, 2.2)

def cat_scratcher():
    c = C(18, 26)
    ell(c, 9, 22, 7.2, 3.0, 'wood', lambda x, y: 3 if y < 22 else 2)
    rect(c, 7, 7, 11, 21, 'sisal', lambda x, y: 3 if x == 7 else (2 if y % 2 == 0 else 1))
    ell(c, 9, 6.5, 4.5, 2.2, 'cream', lambda x, y: 4 if y < 6 else 3)
    c.set(12, 8, 'cord', 1, nool=True); c.set(13, 9, 'cord', 1, nool=True)
    c.set(13, 10, 'pink', 3); c.set(14, 10, 'pink', 2); c.set(13, 11, 'pink', 2)
    return finish_floor(c, 9, 24, 7.2, 2.0)

def cat_yarn():
    c = C(20, 18)
    # 등나무 바구니
    for y in range(9, 16):
        w = 7.5 - (y - 9) * 0.25
        for x in range(20):
            if abs(x + 0.5 - 10) <= w:
                v = 3 if (x + y) % 2 == 0 else 2
                if x > 13 or y > 14: v = 1
                c.set(x, y, 'ochre', v)
    # 털실 뭉치 3개
    ell(c, 7, 8, 3.3, 3.0, 'pink', lambda x, y: 4 if x < 7 and y < 8 else (3 if y < 9 else 2))
    ell(c, 13, 8.2, 3.2, 2.8, 'sky', lambda x, y: 4 if x < 13 and y < 8 else (3 if y < 9 else 2))
    ell(c, 10, 6.5, 3.0, 2.6, 'gold', lambda x, y: 4 if y < 6 else 3)
    # 풀린 실 끝
    for pt in [(16, 14), (17, 15), (18, 15)]: c.set(pt[0], pt[1], 'pink', 3, nool=True)
    return finish_floor(c, 10, 16, 7.5, 2.0)

def cat_tunnel():
    c = C(24, 16)
    # 원통 몸체
    for y in range(4, 14):
        for x in range(5, 21):
            v = 4 if y < 6 else (3 if y < 9 else (2 if y < 12 else 1))
            mat = 'mint' if (x // 4) % 2 == 0 else 'cream'
            c.set(x, y, mat, v)
    # 왼쪽 입구(어두운 타원)
    ell(c, 5.5, 9, 3.2, 4.6, 'pink', lambda x, y: 3 if y < 9 else 2)
    ell(c, 5.5, 9, 2.1, 3.2, 'hole', lambda x, y: 1 if y < 9 else 2)
    return finish_floor(c, 12, 14, 9.5, 2.0)

def cat_hammock():
    c = C(24, 18)
    # 나무 프레임 다리 4개
    for lx in (3, 20):
        rect(c, lx, 6, lx + 2, 16, 'wood', lambda x, y: 3 if x == lx else 1)
    # 위 가로대
    rect(c, 3, 6, 22, 8, 'wood', lambda x, y: 3 if y == 6 else 2)
    # 처진 해먹 천
    for x in range(5, 20):
        dip = int(round(3.2 * math.sin((x - 4) / 16 * math.pi)))
        for dy in range(4):
            y = 7 + dip + dy
            c.set(x, y, 'cream', 4 if dy == 0 else (3 if dy < 3 else 2))
    # 줄무늬 포인트
    for x in range(7, 18, 3):
        dip = int(round(3.2 * math.sin((x - 4) / 16 * math.pi)))
        c.set(x, 8 + dip, 'mint', 3)
    return finish_floor(c, 12, 16, 9.5, 2.0)

def cat_fishbowl():
    c = C(18, 20)
    # 나무 받침
    rect(c, 5, 16, 13, 18, 'wood', lambda x, y: 3 if y == 16 else 1)
    # 유리 어항
    ell(c, 9, 10.5, 6.2, 5.6, 'glass', lambda x, y: 4 if x < 7 and y < 9 else (3 if y < 12 else 2))
    # 물 채움
    for y in range(9, 15):
        for x in range(4, 14):
            if in_ell(x, y, 9, 10.5, 5.1, 4.6):
                c.set(x, y, 'water', 4 if y == 9 else (3 if y < 13 else 2))
    # 작은 주황 물고기
    c.set(8, 11, 'orange', 4); c.set(9, 11, 'orange', 3); c.set(10, 11, 'orange', 2); c.set(11, 10, 'orange', 3); c.set(11, 12, 'orange', 2)
    # 수초 + 하이라이트
    c.set(6, 13, 'leaf', 3); c.set(6, 12, 'leaf', 4)
    c.set(5, 8, 'porc', 4); c.set(6, 7, 'porc', 4)
    return finish_floor(c, 9, 18, 5.5, 1.8)

def cat_cushion():
    c = C(22, 15)
    ell(c, 11, 8.5, 9.2, 5.2, 'pink', lambda x, y: 4 if y < 7 else (3 if y < 10 else 2))
    ell(c, 11, 7.8, 6.4, 3.2, 'cream', lambda x, y: 4 if y < 7 else 3)
    c.set(11, 8, 'pink', 2)
    return finish_floor(c, 11, 13, 9.0, 2.0)

def cat_stove():
    c = C(20, 24)
    # 굴뚝
    rect(c, 8, 2, 12, 8, 'iron', lambda x, y: 3 if x == 8 else (2 if x < 11 else 1))
    # 몸통
    rect(c, 4, 8, 16, 20, 'iron', lambda x, y: 3 if x < 7 else (2 if x < 14 else 1))
    # 불빛 창
    rect(c, 7, 12, 13, 17, 'ember', lambda x, y: 4 if (x in (9, 10) and y in (14, 15)) else (3 if y > 13 else 2))
    # 다리
    for lx in (5, 13):
        rect(c, lx, 20, lx + 2, 22, 'iron', lambda x, y: 2)
    return finish_floor(c, 10, 22, 6.8, 2.0)

def cat_shelf():
    c = C(26, 14)
    # 나무 선반 + 받침 브라켓
    rect(c, 2, 7, 24, 10, 'wood', lambda x, y: 4 if y == 7 else (3 if y == 8 else 2))
    for bx in (5, 19):
        rect(c, bx, 10, bx + 2, 13, 'wood', lambda x, y: 2 if y == 10 else 1)
    # 작은 화분 + 털실 공 장식
    rect(c, 4, 4, 8, 7, 'clay', lambda x, y: 3 if x < 6 else 2)
    c.set(5, 3, 'leaf', 4); c.set(6, 2, 'leaf', 3); c.set(7, 3, 'leaf', 3)
    ell(c, 19, 5, 2.2, 2.0, 'gold', lambda x, y: 4 if y < 5 else 3)
    return finish_wall(c)

def cat_trophy():
    c = C(20, 18)
    # 금빛 액자
    rect(c, 2, 2, 18, 16, 'gold', lambda x, y: 4 if (x == 2 or y == 2) else (3 if x < 15 and y < 14 else 2))
    rect(c, 4, 4, 16, 14, 'cream', lambda x, y: 4 if y < 9 else 3)
    # 고양이 발바닥 문양
    ell(c, 10, 10.5, 2.4, 2.0, 'pink', lambda x, y: 3 if y < 11 else 2)
    for px, py in ((7, 7), (9, 6), (11, 6), (13, 7)):
        c.set(px, py, 'pink', 3)
    return finish_wall(c)

def cat_bowl():
    c = C(22, 14)
    # 나무 받침
    rect(c, 2, 6, 20, 12, 'wood', lambda x, y: 4 if y == 6 else (3 if y < 10 else 2))
    # 왼쪽 밥그릇(사료)
    ell(c, 7, 8, 3.6, 2.2, 'porc', lambda x, y: 4 if y < 8 else 3)
    ell(c, 7, 7.6, 2.4, 1.3, 'ochre', lambda x, y: 3 if (x + y) % 2 == 0 else 2)
    # 오른쪽 물그릇
    ell(c, 15, 8, 3.6, 2.2, 'porc', lambda x, y: 4 if y < 8 else 3)
    ell(c, 15, 7.6, 2.4, 1.3, 'water', lambda x, y: 4 if x < 15 else 3)
    return finish_floor(c, 11, 12, 9.0, 1.8)

def cat_catnip():
    c = C(18, 22)
    # 토분
    for y in range(12, 20):
        w = 5.2 - (y - 12) * 0.22
        for x in range(18):
            if abs(x + 0.5 - 9) <= w:
                c.set(x, y, 'clay', 3 if x < 8 else (2 if x < 12 else 1))
    rect(c, 3, 11, 15, 13, 'clay', lambda x, y: 4 if y == 11 else 3)
    # 풍성한 캣닢 잎 + 연보라 꽃봉오리
    ell(c, 9, 8.5, 5.5, 3.8, 'leaf', lambda x, y: 4 if y < 8 and x < 10 else (3 if y < 10 else 2))
    for fx, fy in ((6, 5), (9, 4), (12, 6), (8, 7), (11, 5)):
        c.set(fx, fy, 'lav', 4 if fy < 6 else 3)
    return finish_floor(c, 9, 20, 5.2, 1.8)

# ==================== 강아지 방 12종 ====================

def dog_cushion():
    c = C(26, 17)
    ell(c, 13, 9.5, 11.2, 5.8, 'sky', lambda x, y: 4 if y < 8 else (3 if y < 12 else 2))
    ell(c, 13, 8.8, 8.0, 3.6, 'cream', lambda x, y: 4 if y < 8 else 3)
    # 뼈다귀 자수
    rect(c, 11, 8, 15, 10, 'ochre', lambda x, y: 3)
    for bx, by in ((10, 8), (10, 9), (15, 8), (15, 9)): c.set(bx, by, 'ochre', 4)
    return finish_floor(c, 13, 15, 11.0, 2.2)

def dog_blanket():
    c = C(22, 17)
    for y in range(8, 15):
        w = 8.2 - (y - 8) * 0.25
        for x in range(22):
            if abs(x + 0.5 - 11) <= w:
                c.set(x, y, 'wood', 3 if (x + y) % 2 == 0 else 2)
    # 접힌 체크 담요
    ell(c, 11, 7.2, 7.0, 3.4, 'orange', lambda x, y: 4 if (x + y) % 3 == 0 else (3 if y < 8 else 2))
    rect(c, 7, 6, 15, 9, 'cream', lambda x, y: 4 if (x % 3 == 0) else 3)
    return finish_floor(c, 11, 15, 8.0, 2.0)

def dog_sunmat():
    c = C(26, 16)
    rect(c, 2, 3, 24, 13, 'gold', lambda x, y: 4 if (y in (3, 12) or x in (2, 23)) else (3 if (x + y) % 2 == 0 else 2))
    rect(c, 4, 5, 22, 11, 'cream', lambda x, y: 4 if y < 8 else 3)
    # 양쪽 술 장식
    for y in (4, 7, 10):
        c.set(1, y, 'gold', 3, nool=True); c.set(24, y, 'gold', 2, nool=True)
    return finish_floor(c, 13, 14, 11.0, 1.8)

def dog_planter():
    c = C(20, 22)
    rect(c, 4, 12, 16, 19, 'wood', lambda x, y: 3 if x < 9 else (2 if x < 14 else 1))
    rect(c, 3, 11, 17, 13, 'wood', lambda x, y: 4 if y == 11 else 2)
    ell(c, 10, 8, 6.2, 4.0, 'leaf', lambda x, y: 4 if y < 7 else (3 if y < 10 else 2))
    for fx, fy in ((7, 6), (10, 4), (13, 6)):
        c.set(fx, fy, 'gold', 4); c.set(fx + 1, fy, 'gold', 3)
    return finish_floor(c, 10, 20, 6.5, 1.8)

def dog_toybox():
    c = C(22, 18)
    # 나무 장난감 상자
    rect(c, 3, 7, 19, 16, 'wood', lambda x, y: 3 if y < 10 else (2 if y < 14 else 1))
    rect(c, 4, 8, 18, 10, 'hole', lambda x, y: 1)
    # 튀어나온 빨간 공 + 뼈다귀
    ell(c, 8, 6.5, 2.8, 2.6, 'red', lambda x, y: 4 if x < 8 and y < 6 else 3)
    rect(c, 12, 5, 17, 7, 'porc', lambda x, y: 4 if y == 5 else 3)
    c.set(12, 4, 'porc', 4); c.set(17, 4, 'porc', 4); c.set(12, 7, 'porc', 3); c.set(17, 7, 'porc', 3)
    return finish_floor(c, 11, 16, 8.2, 2.0)

def dog_rope():
    c = C(18, 22)
    # 나무 스탠드
    rect(c, 4, 18, 14, 20, 'wood', lambda x, y: 3 if y == 18 else 2)
    rect(c, 8, 4, 10, 18, 'wood', lambda x, y: 3 if x == 8 else 2)
    rect(c, 5, 4, 13, 6, 'wood', lambda x, y: 4 if y == 4 else 2)
    # 걸린 터그 로프 (양쪽 매듭)
    for y in range(6, 15):
        c.set(6, y, 'mint' if y % 2 == 0 else 'cream', 3)
        c.set(11, y, 'orange' if y % 2 == 0 else 'cream', 3)
    ell(c, 6, 15, 2.0, 1.8, 'mint', lambda x, y: 4 if y < 15 else 2)
    ell(c, 11, 15, 2.0, 1.8, 'orange', lambda x, y: 4 if y < 15 else 2)
    return finish_floor(c, 9, 20, 5.5, 1.8)

def dog_nosework():
    c = C(24, 16)
    rect(c, 2, 3, 22, 13, 'mint', lambda x, y: 3 if y < 8 else 2)
    # 알록달록 코담요 뭉치들
    for i, (cx, cy, m) in enumerate([(6, 6, 'gold'), (11, 6, 'orange'), (17, 6, 'sky'),
                                     (7, 10, 'pink'), (13, 10, 'gold'), (18, 10, 'cream')]):
        ell(c, cx, cy, 2.4, 1.9, m, lambda x, y, mm=m: 4 if y < cy else 3)
    return finish_floor(c, 12, 14, 10.0, 1.8)

def dog_stove():
    # 따뜻한 황동 테두리 난로
    c = C(20, 24)
    rect(c, 8, 2, 12, 8, 'iron', lambda x, y: 3 if x == 8 else 1)
    rect(c, 4, 8, 16, 20, 'iron', lambda x, y: 3 if x < 7 else (2 if x < 14 else 1))
    rect(c, 4, 8, 16, 10, 'brass', lambda x, y: 4 if y == 8 else 2)
    rect(c, 7, 12, 13, 17, 'ember', lambda x, y: 4 if (x in (9, 10) and y in (14, 15)) else 3)
    for lx in (5, 13):
        rect(c, lx, 20, lx + 2, 22, 'iron', lambda x, y: 2)
    return finish_floor(c, 10, 22, 6.8, 2.0)

def dog_leash():
    c = C(22, 16)
    # 벽면 목줄 걸이판
    rect(c, 2, 2, 20, 6, 'wood', lambda x, y: 4 if y == 2 else (3 if y < 5 else 2))
    for hx in (6, 11, 16):
        c.set(hx, 4, 'brass', 4)
    # 걸린 빨간 목줄과 파란 하네스
    for y in range(5, 13):
        c.set(6, y, 'red', 3); c.set(7, y, 'red', 2)
    ell(c, 6.5, 13, 2.2, 1.6, 'red', lambda x, y: 3)
    for y in range(5, 12):
        c.set(15, y, 'sky', 3); c.set(16, y, 'sky', 2)
    c.set(11, 6, 'gold', 4); c.set(11, 7, 'gold', 3)
    return finish_wall(c)

def dog_trophy():
    c = C(20, 18)
    rect(c, 2, 2, 18, 16, 'gold', lambda x, y: 4 if (x == 2 or y == 2) else (3 if x < 15 and y < 14 else 2))
    rect(c, 4, 4, 16, 14, 'cream', lambda x, y: 4 if y < 9 else 3)
    # 뼈다귀 + 리본 문양
    rect(c, 7, 8, 13, 10, 'sky', lambda x, y: 3)
    for bx, by in ((6, 7), (6, 10), (13, 7), (13, 10)): c.set(bx, by, 'sky', 4)
    c.set(10, 11, 'red', 3); c.set(9, 12, 'red', 2); c.set(11, 12, 'red', 2)
    return finish_wall(c)

def dog_bowl():
    c = C(24, 15)
    rect(c, 2, 6, 22, 13, 'wood', lambda x, y: 4 if y == 6 else (3 if y < 11 else 2))
    ell(c, 8, 8.5, 4.0, 2.4, 'sky', lambda x, y: 4 if y < 8 else 3)
    ell(c, 8, 8.0, 2.8, 1.5, 'clay', lambda x, y: 3 if (x + y) % 2 == 0 else 2)
    ell(c, 16, 8.5, 4.0, 2.4, 'sky', lambda x, y: 4 if y < 8 else 3)
    ell(c, 16, 8.0, 2.8, 1.5, 'water', lambda x, y: 4 if x < 16 else 3)
    return finish_floor(c, 12, 13, 10.0, 1.8)

def dog_fountain():
    c = C(20, 20)
    ell(c, 10, 14.5, 7.5, 3.6, 'porc', lambda x, y: 4 if y < 14 else 3)
    ell(c, 10, 13.8, 5.8, 2.4, 'water', lambda x, y: 4 if y < 14 else 3)
    # 가운데 분수 기둥 + 물줄기
    rect(c, 8, 6, 12, 14, 'porc', lambda x, y: 4 if x == 8 else 3)
    for x, y in ((10, 4), (9, 5), (11, 5), (7, 7), (12, 7), (7, 9), (12, 9), (7, 11), (12, 11)):
        c.set(x, y, 'water', 4 if y < 8 else 3)
    return finish_floor(c, 10, 18, 7.5, 2.0)

BUILDERS = {
    'cat-tower': cat_tower,
    'cat-scratcher': cat_scratcher,
    'cat-yarn': cat_yarn,
    'cat-tunnel': cat_tunnel,
    'cat-hammock': cat_hammock,
    'cat-fishbowl': cat_fishbowl,
    'cat-cushion': cat_cushion,
    'cat-stove': cat_stove,
    'cat-shelf': cat_shelf,
    'cat-trophy': cat_trophy,
    'cat-bowl': cat_bowl,
    'cat-catnip': cat_catnip,
    'dog-cushion': dog_cushion,
    'dog-blanket': dog_blanket,
    'dog-sunmat': dog_sunmat,
    'dog-planter': dog_planter,
    'dog-toybox': dog_toybox,
    'dog-rope': dog_rope,
    'dog-nosework': dog_nosework,
    'dog-stove': dog_stove,
    'dog-leash': dog_leash,
    'dog-trophy': dog_trophy,
    'dog-bowl': dog_bowl,
    'dog-fountain': dog_fountain,
}

sizes = {}
for name, fn in BUILDERS.items():
    im = fn()
    path = os.path.join(OUT, name + ".png")
    im.save(path)
    sizes[name] = list(im.size)
    print(f"wrote {name}.png ({im.size[0]}x{im.size[1]})")

# 3배 미리보기 시트 생성 (검수용, Scratch 폴더에 저장)
cols = 6
cell_w, cell_h = 96, 116
sheet = Image.new("RGBA", (cols * cell_w, 4 * cell_h), (168, 130, 98, 255))
for idx, (name, fn) in enumerate(BUILDERS.items()):
    im = Image.open(os.path.join(OUT, name + ".png"))
    scaled = im.resize((im.size[0] * 3, im.size[1] * 3), Image.NEAREST)
    gx, gy = idx % cols, idx // cols
    ox = gx * cell_w + (cell_w - scaled.size[0]) // 2
    oy = gy * cell_h + (cell_h - scaled.size[1]) // 2
    sheet.alpha_composite(scaled, (ox, oy))
preview_path = os.path.join(os.path.dirname(__file__), "preview_pet_props.png")
sheet.save(preview_path)
print("preview:", preview_path)
