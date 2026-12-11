# -*- coding: utf-8 -*-
"""고양이 방 · 강아지 방 꾸미기 소품 24종
맵(nest-room.png / dog-room.png, Hana Caraka 3/4 탑다운뷰 · 55° 시점)과
완벽히 동일한 투시(넓은 윗면 + 짧은 앞면), 단일 외곽선(#2F3B3D), 접지 그림자(#464B4F),
차분한 원목·세이지·도자기 팔레트로 1:1 픽셀아트 생성.
"""
import math, os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.normpath(os.path.join(ROOT, "..", "dist", "assets", "cats", "props"))
os.makedirs(OUT, exist_ok=True)

def hex_rgba(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)

OL = hex_rgba("#2F3B3D")       # 맵 가구 공통 외곽선
SH = hex_rgba("#464B4F", 56)   # 맵 가구 공통 접지 그림자

# Hana Caraka 원목/세이지/도자기 팔레트 기반 5단계 램프 (0=최암, 1=앞면/그림자, 2=중간, 3=윗면/밝음, 4=하이라이트)
PAL = {
    'wood':   [hex_rgba("#5E4452"), hex_rgba("#80575B"), hex_rgba("#9E7565"), hex_rgba("#BA9273"), hex_rgba("#CFB07C")],
    'wicker': [hex_rgba("#5E4452"), hex_rgba("#80575B"), hex_rgba("#A8744F"), hex_rgba("#BF9360"), hex_rgba("#CFB07C")],
    'sage':   [hex_rgba("#346C70"), hex_rgba("#4D8A7E"), hex_rgba("#68A88E"), hex_rgba("#8AC290"), hex_rgba("#B7DEC0")],
    'leaf':   [hex_rgba("#346C70"), hex_rgba("#4D8A7E"), hex_rgba("#6D8740"), hex_rgba("#8AA355"), hex_rgba("#AABD68")],
    'porc':   [hex_rgba("#6C8091"), hex_rgba("#839EA6"), hex_rgba("#99BAB5"), hex_rgba("#BED4C8"), hex_rgba("#EBF0EE")],
    'pink':   [hex_rgba("#5E3A4D"), hex_rgba("#8F4C67"), hex_rgba("#BA6886"), hex_rgba("#D98CA4"), hex_rgba("#F0C2CF")],
    'sky':    [hex_rgba("#3A5268"), hex_rgba("#5A7D9A"), hex_rgba("#7BA4C2"), hex_rgba("#A6C8DC"), hex_rgba("#D6E9F2")],
    'cream':  [hex_rgba("#7C6858"), hex_rgba("#A8947C"), hex_rgba("#CBB89D"), hex_rgba("#E2D4BC"), hex_rgba("#F4ECDC")],
    'gold':   [hex_rgba("#6E4F26"), hex_rgba("#9E7334"), hex_rgba("#C89B49"), hex_rgba("#E2BE68"), hex_rgba("#F4DE96")],
    'clay':   [hex_rgba("#5E3834"), hex_rgba("#8A5044"), hex_rgba("#B36E58"), hex_rgba("#CE8F72"), hex_rgba("#E4B396")],
    'iron':   [hex_rgba("#353E45"), hex_rgba("#4C5760"), hex_rgba("#67747E"), hex_rgba("#8A98A2"), hex_rgba("#B2BEC6")],
    'ember':  [hex_rgba("#7A2D24"), hex_rgba("#B8472E"), hex_rgba("#E07138"), hex_rgba("#F2A84E"), hex_rgba("#FCE08A")],
    'water':  [hex_rgba("#3E728A"), hex_rgba("#5B97B0"), hex_rgba("#7EBAD0"), hex_rgba("#A8D8E6"), hex_rgba("#D8F2FA")],
    'red':    [hex_rgba("#662C34"), hex_rgba("#9B4148"), hex_rgba("#C95E5E"), hex_rgba("#E28882"), hex_rgba("#F4BBB4")],
    'lav':    [hex_rgba("#4C3A66"), hex_rgba("#6E568E"), hex_rgba("#957BB5"), hex_rgba("#B8A2D0"), hex_rgba("#DACCE8")],
    'orange': [hex_rgba("#6E3B26"), hex_rgba("#A65B38"), hex_rgba("#CE7B4B"), hex_rgba("#E6A06C"), hex_rgba("#F5C89B")],
    'hole':   [hex_rgba("#2F3B3D"), hex_rgba("#443642"), hex_rgba("#5E4452"), hex_rgba("#745660"), hex_rgba("#80575B")],
}

class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = [[None] * w for _ in range(h)]
        self.nool = [[False] * w for _ in range(h)]

    def set(self, x, y, mat, v=2, nool=False):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = PAL[mat][max(0, min(4, v))] if isinstance(mat, str) else mat
            if nool:
                self.nool[y][x] = True

    def raw(self, x, y, col, nool=False):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = col
            if nool:
                self.nool[y][x] = True

    def clear(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = None

    def rect(self, x0, y0, x1, y1, mat, fn):
        for y in range(max(0, y0), min(self.h, y1)):
            for x in range(max(0, x0), min(self.w, x1)):
                v = fn(x, y) if callable(fn) else fn
                if v is not None:
                    self.set(x, y, mat, v)

    def ell(self, cx, cy, rx, ry, mat, fn):
        for y in range(self.h):
            for x in range(self.w):
                dx = (x + 0.5 - cx) / rx
                dy = (y + 0.5 - cy) / ry
                if dx * dx + dy * dy <= 1.0:
                    v = fn(x, y) if callable(fn) else fn
                    if v is not None:
                        self.set(x, y, mat, v)

    def rrect(self, x0, y0, x1, y1, r, mat, fn):
        for y in range(max(0, y0), min(self.h, y1)):
            for x in range(max(0, x0), min(self.w, x1)):
                # corner check
                cx = max(x0 + r, min(x1 - r - 1, x))
                cy = max(y0 + r, min(y1 - r - 1, y))
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.35:
                    v = fn(x, y) if callable(fn) else fn
                    if v is not None:
                        self.set(x, y, mat, v)

    def hline(self, x0, x1, y, mat, v=0):
        for x in range(max(0, x0), min(self.w, x1)):
            self.set(x, y, mat, v)

    def outline(self, col=OL):
        """Hana Caraka 방식 4방 단일 외곽선 (#2F3B3D)."""
        adds = []
        for y in range(self.h):
            for x in range(self.w):
                if self.px[y][x] is not None:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < self.w and 0 <= ny < self.h and self.px[ny][nx] is not None and not self.nool[ny][nx]:
                        adds.append((x, y))
                        break
        for x, y in adds:
            self.px[y][x] = col

    def to_image(self):
        im = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        p = im.load()
        for y in range(self.h):
            for x in range(self.w):
                if self.px[y][x] is not None:
                    p[x, y] = self.px[y][x]
        return im


def add_floor_shadow(im, _shadow_fn=None, base_y=None):
    """오브젝트 바닥 실루엣을 그대로 따라가는 1~2px 접지 그림자(#464B4F).
    둥근 방석·바구니·매트·터널 아래에 네모난 모서리가 튀어나오지 않고,
    바닥 윤곽을 1px 아래로 감싼 뒤 2번째 줄은 좌우 1px 안쪽으로 자연스럽게 접는다.
    """
    w, h = im.size
    sp = im.load()
    # 실루엣 하단(바닥 접지부)만 추출: 가장 아래 불투명 픽셀 기준 위 4px까지만 사용
    max_y = 0
    for y in range(h):
        for x in range(w):
            if sp[x, y][3] > 0:
                max_y = y
    cutoff = base_y if base_y is not None else max(0, max_y - 4)
    # 1차 그림자: 바닥 실루엣을 y+1로 내림
    row1 = [[False] * w for _ in range(h)]
    for y in range(cutoff, h):
        for x in range(w):
            if sp[x, y][3] > 0:
                ny = y + 1
                if ny < h and sp[x, ny][3] == 0:
                    row1[ny][x] = True
    # 2차 그림자(은은): 1차 그림자가 좌우로 이어진 가운데 부분만 1px 더 아래로
    sh1 = hex_rgba("#464B4F", 64)
    sh2 = hex_rgba("#464B4F", 34)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    op = out.load()
    for y in range(h):
        for x in range(w):
            if row1[y][x]:
                op[x, y] = sh1
                if y + 1 < h and x > 0 and x + 1 < w and row1[y][x - 1] and row1[y][x + 1] and sp[x, y + 1][3] == 0:
                    op[x, y + 1] = sh2
    out.alpha_composite(im)
    return out


def add_wall_shadow(im):
    w, h = im.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sp = im.load()
    op = out.load()
    for y in range(h - 1):
        for x in range(w):
            if sp[x, y][3] > 0:
                op[x, y + 1] = SH
    out.alpha_composite(im)
    return out


def in_ell(x, y, cx, cy, rx, ry):
    return ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1.0


def draw_td_cylinder_body(c, cx, top_cy, rx, ry, wall_h, mat, wall_fn, taper=0.0):
    """탑다운 원통/바구니/화분의 아래쪽 곡면 벽체(짧은 앞면 + 바닥 곡선)."""
    for dy in range(wall_h + 1):
        frac = dy / max(1, wall_h)
        cur_rx = rx * (1.0 - taper * frac)
        y_center = top_cy + dy
        for y in range(int(top_cy), c.h):
            for x in range(c.w):
                if in_ell(x, y, cx, y_center, cur_rx, ry):
                    # 상단 타원 중심보다 아래쪽 반원 영역
                    if y + 0.5 >= top_cy:
                        v = wall_fn(x, y, dy)
                        if v is not None:
                            c.set(x, y, mat, v)


def draw_td_basket_rim_front(c, cx, top_cy, rx, ry, rim_thick, mat, rim_v=4, edge_v=2):
    """내용물을 담은 뒤 바구니/화분의 앞쪽 곡면 테두리를 앞레이어에 덮어 '안에 들어있는' 입체감을 만든다."""
    for y in range(int(top_cy), c.h):
        for x in range(c.w):
            outer = in_ell(x, y, cx, top_cy, rx, ry)
            inner = in_ell(x, y, cx, top_cy, max(0.5, rx - rim_thick), max(0.5, ry - rim_thick))
            if outer and not inner and y + 0.5 >= top_cy + 0.2:
                # 안쪽 윗선보다 바깥 아랫선이 한 톤 어둡게
                mid = in_ell(x, y, cx, top_cy, rx - rim_thick * 0.45, ry - rim_thick * 0.45)
                c.set(x, y, mat, rim_v if mid else edge_v)


def draw_td_box(c, x0, x1, ty0, ty1, front_h, mat, top_v=3, front_v=2, hi_v=4):
    """Hana Caraka 표준 3/4 탑다운 직육면체: 넓은 윗면(ty0..ty1) + 짧은 앞면(ty1..ty1+front_h)."""
    # 윗면
    c.rect(x0, ty0, x1, ty1, mat, lambda x, y: hi_v if y == ty0 else top_v)
    # 앞면 경계 (윗면 아랫테두리 어두운 선 or 단차)
    c.rect(x0, ty1, x1, ty1 + front_h, mat, lambda x, y: front_v - 1 if y == ty1 + front_h - 1 else front_v)
    # 윗면과 앞면 사이 구분선 (부드러운 암톤)
    c.hline(x0, x1, ty1, mat, max(0, front_v - 1))


# ==============================================================================
# 고양이 방 12종 (Hana Caraka 55° 3/4 탑다운뷰)
# ==============================================================================

def cat_yarn():
    """털실 바구니 — barrell.png와 동일한 55° 시점: 넓은 타원 입구 안쪽에 털실 3개가 쏙 들어가고 짧은 등나무 앞벽."""
    c = Canvas(18, 18)
    cx, cy, rx, ry = 9.0, 6.8, 6.8, 4.7
    # 1. 짧은 등나무 앞벽 (아래로 4px만 내려옴, 바닥은 타원 곡선)
    draw_td_cylinder_body(c, cx, cy, rx, ry, 4, 'wicker',
        lambda x, y, dy: 2 if (x + y) % 2 == 0 else 1, taper=0.10)
    # 2. 윗면 뒷테두리 + 깊은 바구니 내부(어두운 오목)
    c.ell(cx, cy, rx, ry, 'wicker', lambda x, y: 4 if y < cy else 3)
    c.ell(cx, cy, rx - 1.5, ry - 1.3, 'wicker', lambda x, y: 0 if y < cy - 0.5 else 1)
    # 3. 바구니 안쪽에 담긴 털실 뭉치 3개 (위에서 내려다본 둥근 뭉치)
    c.ell(6.8, 6.6, 2.7, 2.4, 'pink', lambda x, y: 4 if (x < 6.8 and y < 6.4) else (3 if y < 7.4 else 2))
    c.ell(11.4, 6.8, 2.6, 2.3, 'sky', lambda x, y: 4 if (x < 11.4 and y < 6.6) else (3 if y < 7.6 else 2))
    c.ell(9.0, 5.2, 2.5, 2.1, 'gold', lambda x, y: 4 if y < 4.8 else (3 if y < 6.0 else 2))
    # 실 감김 결 1px 디테일
    c.set(6, 6, 'pink', 2); c.set(11, 6, 'sky', 2); c.set(9, 5, 'gold', 2)
    # 4. 앞쪽 바구니 테두리를 털실 위로 덮어 '안에 담긴' 입체감 완성!
    draw_td_basket_rim_front(c, cx, cy, rx, ry, 1.45, 'wicker', rim_v=4, edge_v=3)
    # 바구니 밖 바닥으로 풀려 나온 분홍 실 끝
    for px, py in ((15, 13), (16, 14), (15, 15)):
        c.set(px, py, 'pink', 3, nool=True)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: in_ell(x, y, cx, cy + 5.2, 6.8, 3.6))


def cat_tunnel():
    """종이 터널 — 55° 위에서 내려다본 원통형 놀이 터널(넓은 윗등 + 왼쪽 앞 입구의 짙은 내부)."""
    c = Canvas(22, 16)
    # 터널 몸통(위에서 내려다봐 윗등이 넓고 앞쪽 아래 그림자가 짧음)
    for y in range(3, 13):
        for x in range(5, 19):
            # 가로 줄무늬 (세이지 민트 & 크림)
            band = ((x - 5) // 3) % 2 == 0
            mat = 'sage' if band else 'cream'
            if y == 3:
                v = 3
            elif y <= 6:
                v = 4 if not band else 3
            elif y <= 9:
                v = 3 if not band else 2
            elif y <= 11:
                v = 2 if not band else 1
            else:
                v = 1
            c.set(x, y, mat, v)
    # 오른쪽 뒤 막힌/둥근 끝단 캡
    c.ell(18.0, 8.0, 2.2, 4.8, 'sage', lambda x, y: 3 if y < 7 else (2 if y < 10 else 1))
    # 왼쪽 앞 입구 (탑다운 시점 타원 입구 + 분홍 파이핑 + 어두운 내부)
    c.ell(5.5, 8.0, 3.3, 4.9, 'pink', lambda x, y: 4 if y < 6 else (3 if y < 10 else 2))
    c.ell(5.7, 8.2, 2.1, 3.4, 'hole', lambda x, y: 0 if y < 8.5 else 1)
    # 입구 내부 안쪽 바닥 살짝 비침
    c.ell(6.2, 9.8, 1.3, 1.1, 'cream', lambda x, y: 1)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 3 <= x <= 20 and 11 <= y <= 14)


def cat_tower():
    """2단 캣타워 — 55° 탑다운뷰: 넓은 바닥 받침판 + 단축된 삼줄 기둥 + 넓은 윗면의 중간/꼭대기 발판."""
    c = Canvas(24, 28)
    # 1. 바닥 받침판 (넓은 윗면 y=19..24, 짧은 앞면 y=24..26)
    draw_td_box(c, 3, 21, 19, 24, 2, 'wood', top_v=3, front_v=2, hi_v=4)
    # 받침판 위 발판 그림자
    c.rect(5, 20, 11, 23, 'wood', 2)
    c.rect(13, 20, 19, 23, 'wood', 2)
    # 2. 왼쪽 낮은 삼줄 기둥 (원근 단축: 5px)
    c.rect(6, 15, 10, 21, 'wicker', lambda x, y: 4 if x == 6 else (3 if y % 2 == 0 else 2))
    # 3. 오른쪽 높은 삼줄 기둥 (원근 단축: 10px)
    c.rect(14, 10, 18, 21, 'wicker', lambda x, y: 4 if x == 14 else (3 if y % 2 == 0 else 2))
    # 4. 중간 발판 (넓은 윗면 y=10..15, 앞면 y=15..17)
    draw_td_box(c, 2, 13, 10, 15, 2, 'cream', top_v=3, front_v=2, hi_v=4)
    c.rect(4, 11, 11, 14, 'cream', 4)  # 푹신한 매트 패드
    # 5. 꼭대기 침대 발판 (넓은 타원/사각 윗면 y=2..9, 앞면 y=9..11)
    draw_td_box(c, 10, 22, 2, 9, 2, 'pink', top_v=3, front_v=2, hi_v=4)
    # 꼭대기 안쪽 오목한 크림 쿠션 (위에서 내려다본 움푹한 자리)
    c.rrect(12, 3, 20, 8, 1.5, 'cream', lambda x, y: 2 if y == 3 else (4 if y >= 6 else 3))
    # 꼭대기 앞모서리 매달린 작은 노란 공
    c.raw(11, 11, OL, nool=True)
    c.set(11, 12, 'gold', 4); c.set(12, 12, 'gold', 3); c.set(11, 13, 'gold', 2)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 2 <= x <= 21 and 24 <= y <= 27)


def cat_scratcher():
    """스크래쳐 기둥 — 넓은 둥근 원목 받침(탑다운 타원) + 단축된 삼줄 기둥 + 둥근 윗면 캡."""
    c = Canvas(18, 22)
    cx = 9.0
    # 1. 넓은 원형 바닥 받침 (rx=7.0, ry=4.8, 앞두께 2px)
    draw_td_cylinder_body(c, cx, 14.2, 7.0, 4.8, 2, 'wood', lambda x, y, dy: 2 if x < 11 else 1)
    c.ell(cx, 14.2, 7.0, 4.8, 'wood', lambda x, y: 4 if y < 12.5 else 3)
    # 2. 기둥 밑동 접지 음영
    c.ell(cx, 14.0, 3.0, 2.0, 'wood', 1)
    # 3. 단축된 삼줄 기둥 (높이 8px)
    c.rect(7, 6, 11, 14, 'wicker', lambda x, y: 4 if x == 7 else (3 if y % 2 == 0 else 2))
    # 4. 꼭대기 둥근 크림 판 (탑다운 타원 rx=4.2, ry=2.9, 앞두께 1px)
    draw_td_cylinder_body(c, cx, 5.0, 4.2, 2.8, 1, 'cream', lambda x, y, dy: 2)
    c.ell(cx, 5.0, 4.2, 2.8, 'cream', lambda x, y: 4 if y < 4.5 else 3)
    # 옆으로 드리운 작은 분홍 공
    c.raw(13, 7, OL, nool=True); c.raw(14, 8, OL, nool=True)
    c.set(14, 9, 'pink', 4); c.set(15, 9, 'pink', 3); c.set(14, 10, 'pink', 2)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: in_ell(x, y, cx, 16.8, 7.2, 3.8))


def cat_hammock():
    """창가 해먹 — 위에서 내려다본 직사각 원목 프레임(네 변 모두 보임) + 안쪽에 오목하게 걸린 크림·민트 천."""
    c = Canvas(24, 18)
    # 1. 뒤·양옆·앞 원목 프레임 (위에서 내려다본 네모 틀 + 짧은 앞다리)
    # 앞쪽 짧은 다리 2개
    c.rect(3, 13, 5, 16, 'wood', lambda x, y: 2 if x == 3 else 1)
    c.rect(19, 13, 21, 16, 'wood', lambda x, y: 2 if x == 19 else 1)
    # 뒷가로대 + 양옆세로대 + 앞가로대
    c.rect(3, 2, 21, 4, 'wood', lambda x, y: 4 if y == 2 else 3)
    c.rect(3, 4, 5, 12, 'wood', lambda x, y: 4 if x == 3 else 3)
    c.rect(19, 4, 21, 12, 'wood', lambda x, y: 4 if x == 19 else 3)
    # 앞가로대 (윗면 y=11..13, 앞면 y=13..15)
    draw_td_box(c, 3, 21, 11, 13, 2, 'wood', top_v=3, front_v=2, hi_v=4)
    # 2. 프레임 안쪽에 걸린 해먹 천 (위에서 내려다본 처짐 음영: 가장자리 밝고 가운데 오목 어둡게)
    for y in range(4, 11):
        for x in range(5, 19):
            dist = math.hypot((x - 11.5) / 6.5, (y - 7.0) / 3.5)
            stripe = (x % 4 == 1)
            mat = 'sage' if stripe else 'cream'
            v = 2 if dist < 0.48 else (3 if dist < 0.85 else 4)
            c.set(x, y, mat, v)
    # 천을 묶는 양옆 끈
    for y in (5, 9):
        c.set(4, y, 'cream', 4); c.set(19, y, 'cream', 4)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 3 <= x <= 20 and 14 <= y <= 17)


def cat_fishbowl():
    """유리 어항 — 맵의 둥근 테이블(top-down 원판) 위에 놓인 둥근 어항(위에서 내려다본 타원 수면과 금붕어)."""
    c = Canvas(16, 20)
    cx = 8.0
    # 1. 둥근 원목 받침 (탑다운 원판 rx=6.2, ry=4.3 + 앞두께 3px)
    draw_td_cylinder_body(c, cx, 12.2, 6.2, 4.3, 3, 'wood', lambda x, y, dy: 2 if dy < 2 else 1)
    c.ell(cx, 12.2, 6.2, 4.3, 'wood', lambda x, y: 4 if y < 11 else 3)
    # 2. 어항 밑동 음영
    c.ell(cx, 12.0, 4.5, 3.0, 'wood', 1)
    # 3. 유리 어항 구체 (위에서 55°로 내려다봄)
    c.ell(cx, 8.2, 5.2, 4.8, 'porc', lambda x, y: 4 if (x < 7 and y < 7) else 3)
    # 4. 어항 안 물 채움 (하반부 + 넓은 타원 수면)
    for y in range(5, 13):
        for x in range(3, 13):
            if in_ell(x, y, cx, 8.2, 4.4, 4.0) and y >= 6:
                c.set(x, y, 'water', 2 if y >= 10 else 3)
    # 넓은 타원 수면 (55° 시점에서 뚜렷이 보이는 윗면 수면!)
    c.ell(cx, 6.5, 4.1, 2.5, 'water', lambda x, y: 4 if y < 6.4 else 3)
    # 어항 상단 유리 테두리 림 (윗 타원 개구부)
    for y in range(3, 9):
        for x in range(3, 13):
            if in_ell(x, y, cx, 5.2, 3.6, 2.2) and not in_ell(x, y, cx, 5.2, 2.6, 1.4):
                c.set(x, y, 'porc', 4 if y < 5.5 else 3)
    # 5. 위에서 본 주황 금붕어 + 작은 초록 수초
    c.set(7, 7, 'orange', 4); c.set(8, 7, 'orange', 3); c.set(9, 8, 'orange', 2); c.set(10, 8, 'orange', 3)
    c.set(5, 9, 'leaf', 3); c.set(5, 10, 'leaf', 2)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: in_ell(x, y, cx, 15.8, 6.2, 3.4))


def cat_cushion():
    """분홍 방석 — 위에서 내려다본 도톰한 타원 쿠션 베드(넓은 윗볼스터 + 움푹한 크림 중앙 + 짧은 바닥 테두리)."""
    c = Canvas(22, 18)
    cx, cy = 11.0, 8.4
    # 바닥 쪽 짧은 측면(2px)
    draw_td_cylinder_body(c, cx, cy, 9.2, 6.4, 2, 'pink', lambda x, y, dy: 1 if dy >= 1 else 2)
    # 넓은 윗면 분홍 볼스터
    c.ell(cx, cy, 9.2, 6.4, 'pink', lambda x, y: 4 if y < cy - 2.5 else (3 if y < cy + 2.5 else 2))
    # 안쪽 오목한 크림 쿠션 (위에서 내려다봐 윗쪽에 그림자, 아랫쪽에 빛)
    c.ell(cx, cy, 6.2, 4.1, 'cream', lambda x, y: 2 if y < cy - 1.6 else (3 if y < cy + 1.0 else 4))
    # 중앙 단추 스티치
    c.set(10, 8, 'pink', 2); c.set(11, 8, 'pink', 2)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: in_ell(x, y, cx, cy + 3.0, 9.4, 5.6))


def cat_stove():
    """작은 난로 — 55° 탑다운뷰: 넓은 사각 철제 윗판(원형 화구 + 단축 연통) + 짧은 앞면 불빛 창 + 짧은 다리."""
    c = Canvas(18, 22)
    # 1. 짧은 다리 2개
    c.rect(4, 18, 6, 20, 'iron', 1)
    c.rect(12, 18, 14, 20, 'iron', 1)
    # 2. 난로 본체: 넓은 윗판(y=6..12) + 짧은 앞몸통(y=12..18)
    draw_td_box(c, 3, 15, 6, 12, 6, 'iron', top_v=3, front_v=2, hi_v=4)
    # 윗판 원형 화구 링 (위에서 내려다본 주철 링)
    c.ell(9.0, 9.0, 3.6, 2.3, 'iron', lambda x, y: 2 if not in_ell(x, y, 9.0, 9.0, 2.2, 1.3) else 1)
    # 3. 앞면 따뜻한 불빛 창 (y=13..17)
    c.rect(6, 13, 12, 17, 'ember', lambda x, y: 4 if (x in (8, 9) and y in (15, 16)) else (3 if y >= 14 else 2))
    c.hline(6, 12, 13, 'iron', 0)  # 창 상단 그림자
    # 4. 뒤쪽 중앙의 짧은 단축 연통 (윗면 원형 입구 포함)
    c.rect(7, 2, 11, 7, 'iron', lambda x, y: 3 if x == 7 else (2 if x < 10 else 1))
    c.ell(9.0, 2.5, 2.1, 1.3, 'iron', lambda x, y: 0 if in_ell(x, y, 9.0, 2.5, 1.1, 0.7) else 4)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 3 <= x <= 14 and 18 <= y <= 21)


def cat_shelf():
    """벽면 캣워크 선반 — 북쪽 벽 창문과 같은 3/4 시점(윗면 선반판 + 앞테두리 + 작은 화분과 공)."""
    c = Canvas(24, 14)
    # 벽 브라켓
    for bx in (5, 17):
        c.rect(bx, 10, bx + 2, 12, 'wood', lambda x, y: 1 if y == 11 else 2)
    # 선반 판 (윗면 y=6..9, 앞면 y=9..11)
    draw_td_box(c, 2, 22, 6, 9, 2, 'wood', top_v=3, front_v=2, hi_v=4)
    # 선반 위 작은 Hana Caraka 도자기 화분
    c.rect(4, 4, 8, 8, 'porc', lambda x, y: 4 if y == 4 else (3 if x < 6 else 2))
    c.set(5, 3, 'leaf', 4); c.set(6, 2, 'leaf', 4); c.set(7, 3, 'leaf', 3); c.set(6, 3, 'leaf', 3)
    # 선반 위 작은 털실 공
    c.ell(18.0, 6.0, 2.2, 2.0, 'gold', lambda x, y: 4 if y < 6 else 3)
    c.outline()
    return add_wall_shadow(c.to_image())


def cat_trophy():
    """구역 기념 액자 — 북쪽 벽 창문 크기(16×16)에 맞춘 금빛 발바닥 액자."""
    c = Canvas(18, 16)
    c.rect(2, 2, 16, 14, 'gold', lambda x, y: 4 if (y == 2 or x == 2) else (3 if y < 12 else 2))
    c.rect(4, 4, 14, 12, 'cream', lambda x, y: 3 if y == 4 else 4)
    # 고양이 발바닥
    c.ell(9.0, 9.2, 2.2, 1.8, 'pink', lambda x, y: 3 if y < 9.5 else 2)
    for px, py in ((6, 6), (8, 5), (10, 5), (12, 6)):
        c.set(px, py, 'pink', 3)
    c.outline()
    return add_wall_shadow(c.to_image())


def cat_bowl():
    """도자기 밥그릇 세트 — 넓은 탑다운 원목 트레이(윗면 9px + 앞면 3px) + 위에서 본 둥근 사료·물그릇 2개."""
    c = Canvas(22, 16)
    # 넓은 윗면 원목 받침 (y=2..11 윗면, y=11..14 앞면)
    draw_td_box(c, 2, 20, 2, 11, 3, 'wood', top_v=3, front_v=2, hi_v=4)
    # 왼쪽 둥근 도자기 사료그릇 (위에서 내려다본 거의 원형 rx=3.6, ry=3.0)
    c.ell(6.8, 6.8, 3.6, 3.0, 'porc', lambda x, y: 4 if y < 6.5 else 3)
    c.ell(6.8, 6.7, 2.5, 2.0, 'wicker', lambda x, y: 3 if (x + y) % 2 == 0 else 2)
    c.set(6, 6, 'wicker', 4)
    # 오른쪽 둥근 도자기 물그릇
    c.ell(15.2, 6.8, 3.6, 3.0, 'porc', lambda x, y: 4 if y < 6.5 else 3)
    c.ell(15.2, 6.7, 2.5, 2.0, 'water', lambda x, y: 4 if (x <= 14 and y <= 6) else (3 if y < 8 else 2))
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 2 <= x <= 19 and 12 <= y <= 15)


def cat_catnip():
    """캣닢 화분 — plants.png 화분과 완전히 동일한 55° 탑다운 토분 + 잎 윤곽이 살아있는 캣닢 잎과 연보라 꽃."""
    c = Canvas(16, 22)
    cx = 8.0
    # 1. plants.png 스타일 토분: 곡면 앞벽(짧음) + 타원 테두리
    draw_td_cylinder_body(c, cx, 13.5, 4.6, 3.2, 4, 'clay',
        lambda x, y, dy: 3 if x < 7 else (2 if x < 10 else 1), taper=0.14)
    c.ell(cx, 13.5, 4.8, 3.3, 'clay', lambda x, y: 4 if y < 13 else 3)
    c.ell(cx, 13.5, 3.4, 2.2, 'wood', 0)  # 안쪽 흙
    # 2. 잎 덩어리가 나뉜 유기적 탑다운 잎 군락 (plants.png 스타일)
    c.ell(cx, 10.0, 4.8, 3.5, 'leaf', lambda x, y: 2 if y > 11 else 3)
    c.ell(4.8, 8.6, 2.8, 2.2, 'leaf', lambda x, y: 4 if y < 8.4 else 3)
    c.ell(11.2, 8.8, 2.8, 2.1, 'leaf', lambda x, y: 4 if y < 8.6 else 3)
    c.ell(6.2, 6.2, 2.5, 2.2, 'leaf', lambda x, y: 4 if y < 6.0 else 3)
    c.ell(10.0, 6.0, 2.5, 2.1, 'leaf', lambda x, y: 4 if y < 5.8 else 3)
    c.ell(8.0, 4.8, 2.1, 1.8, 'leaf', 4)
    # 잎 사이 암영 포인트
    for dx, dy in ((7, 8), (9, 9), (6, 11), (10, 11), (8, 11)):
        c.set(dx, dy, 'leaf', 1)
    # 연보라 캣닢 꽃봉오리
    for fx, fy in ((5, 6), (8, 4), (11, 6), (7, 9), (10, 8)):
        c.set(fx, fy, 'lav', 4 if fy <= 6 else 3)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: in_ell(x, y, cx, 18.2, 4.8, 2.6))


# ==============================================================================
# 강아지 방 12종 (Hana Caraka 55° 3/4 탑다운뷰)
# ==============================================================================

def dog_cushion():
    """대형 쿠션 방석 — 위에서 내려다본 넉넉한 사각-타원 하늘색 볼스터 베드 + 뼈다귀 자수."""
    c = Canvas(24, 19)
    cx, cy = 12.0, 9.0
    # 짧은 아래 측면
    c.rrect(2, 5, 22, 17, 4.5, 'sky', lambda x, y: 1 if y >= 15 else 2)
    # 넓은 윗면 하늘색 볼스터
    c.rrect(2, 2, 22, 15, 4.5, 'sky', lambda x, y: 4 if y < 5 else (3 if y < 12 else 2))
    # 안쪽 오목한 크림 매트 (위에서 내려다본 푹신한 자리)
    c.rrect(5, 4, 19, 13, 3.0, 'cream', lambda x, y: 2 if y <= 5 else (3 if y <= 9 else 4))
    # 가운데 뼈다귀 자수
    c.rect(10, 8, 14, 10, 'wicker', 3)
    for bx, by in ((9, 7), (9, 10), (14, 7), (14, 10)):
        c.set(bx, by, 'wicker', 4)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 2 <= x <= 21 and 15 <= y <= 18)


def dog_blanket():
    """담요 바구니 — 55° 탑다운 원형 등나무 바구니 안에 포근한 체크 담요가 쏙 접혀 들어간 모습."""
    c = Canvas(20, 18)
    cx, cy, rx, ry = 10.0, 7.0, 7.6, 5.1
    # 1. 짧은 바구니 앞벽 (4px)
    draw_td_cylinder_body(c, cx, cy, rx, ry, 4, 'wicker',
        lambda x, y, dy: 2 if (x + y) % 2 == 0 else 1, taper=0.10)
    # 2. 바구니 윗 타원 테두리 & 깊은 내부
    c.ell(cx, cy, rx, ry, 'wicker', lambda x, y: 4 if y < cy else 3)
    c.ell(cx, cy, rx - 1.5, ry - 1.3, 'wicker', 0)
    # 3. 안쪽에 접혀 들어간 주황+크림 체크 담요 (위에서 본 접힌 층)
    c.ell(cx, cy - 0.3, 6.0, 3.8, 'orange',
        lambda x, y: 4 if ((x % 3 == 0) or (y % 3 == 0)) else (3 if y < cy else 2))
    c.rrect(6, 4, 14, 9, 1.5, 'cream',
        lambda x, y: 3 if (x % 3 == 0 or y % 3 == 0) else 4)
    # 4. 앞쪽 바구니 테두리를 담요 위로 덮기
    draw_td_basket_rim_front(c, cx, cy, rx, ry, 1.5, 'wicker', rim_v=4, edge_v=3)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: in_ell(x, y, cx, cy + 5.6, 7.6, 3.8))


def dog_sunmat():
    """햇살 볕자리 매트 — 바닥에 납작하게 깔린 순수 탑다운 직조 러그 (앞벽 없음)."""
    c = Canvas(24, 17)
    # 바깥 금빛 테두리 + 안쪽 크림 직조 무늬
    c.rect(3, 2, 21, 15, 'gold', lambda x, y: 4 if (y == 2 or x == 3) else (2 if (y == 14 or x == 20) else 3))
    c.rect(5, 4, 19, 13, 'cream', lambda x, y: 4 if (x + y) % 2 == 0 else 3)
    # 중앙 다이아 직조 포인트
    c.ell(12.0, 8.5, 4.2, 2.8, 'gold', lambda x, y: 3 if in_ell(x, y, 12.0, 8.5, 2.4, 1.5) else 4)
    # 양쪽 술 장식 (외곽선 제외해 자연스럽게 바닥에 닿음)
    for y in (4, 7, 10, 13):
        c.set(1, y, 'gold', 3, nool=True); c.set(2, y, 'gold', 4, nool=True)
        c.set(21, y, 'gold', 3, nool=True); c.set(22, y, 'gold', 2, nool=True)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 3 <= x <= 20 and 14 <= y <= 16)


def dog_planter():
    """나무 화분 — crate.png와 동일한 55° 탑다운 사각 원목 화분 + 유기적 잎 군락과 노란 꽃."""
    c = Canvas(18, 22)
    # 1. 사각 원목 화분 (윗면 y=12..16, 짧은 앞면 y=16..20)
    draw_td_box(c, 4, 14, 12, 16, 4, 'wood', top_v=3, front_v=2, hi_v=4)
    c.rect(5, 13, 13, 15, 'wood', 0)  # 흙 오목 내부
    # 2. 잎 덩어리가 살아있는 탑다운 관목
    c.ell(9.0, 9.8, 5.2, 3.6, 'leaf', lambda x, y: 2 if y > 11 else 3)
    c.ell(5.2, 8.2, 2.9, 2.3, 'leaf', lambda x, y: 4 if y < 8.0 else 3)
    c.ell(12.8, 8.4, 2.9, 2.3, 'leaf', lambda x, y: 4 if y < 8.2 else 3)
    c.ell(7.0, 6.0, 2.8, 2.3, 'leaf', lambda x, y: 4 if y < 6.0 else 3)
    c.ell(11.2, 6.2, 2.7, 2.2, 'leaf', lambda x, y: 4 if y < 6.0 else 3)
    c.ell(9.0, 4.6, 2.4, 1.9, 'leaf', 4)
    for dx, dy in ((7, 9), (10, 10), (8, 11), (11, 11)):
        c.set(dx, dy, 'leaf', 1)
    # 화사한 노란 꽃 3송이
    for fx, fy in ((5, 6), (9, 4), (12, 7)):
        c.set(fx, fy, 'gold', 4); c.set(fx + 1, fy, 'gold', 3); c.set(fx, fy + 1, 'gold', 3)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 4 <= x <= 13 and 19 <= y <= 21)


def dog_toybox():
    """장난감 상자 — crate.png와 완전히 동일한 55° 탑다운 열린 나무 상자(넓은 안쪽에 공·뼈다귀가 담김 + 짧은 앞판)."""
    c = Canvas(20, 18)
    # 1. 상자 전체 틀: 넓은 윗면(y=3..11) + 짧은 앞벽(y=11..16)
    draw_td_box(c, 2, 18, 3, 11, 5, 'wood', top_v=3, front_v=2, hi_v=4)
    # 앞벽 세로 판자 디테일
    for x in (6, 10, 14):
        for y in range(12, 15):
            c.set(x, y, 'wood', 1)
    # 2. 위에서 내려다본 깊은 상자 내부 (y=4..10, x=4..16)
    c.rect(4, 4, 16, 10, 'hole', lambda x, y: 1 if y < 6 else 2)
    # 3. 상자 안에 담긴 빨간 공 + 하얀 뼈다귀 + 민트 공
    c.ell(7.2, 7.2, 2.5, 2.3, 'red', lambda x, y: 4 if (x < 7 and y < 7) else (3 if y < 8.5 else 2))
    c.rect(10, 6, 15, 8, 'porc', lambda x, y: 4 if y == 6 else 3)
    for bx, by in ((10, 5), (14, 5), (10, 8), (14, 8)):
        c.set(bx, by, 'porc', 4)
    c.ell(11.5, 9.2, 1.8, 1.4, 'sage', lambda x, y: 4 if y < 9.2 else 3)
    # 4. 앞쪽 상자 윗테두리 레일을 장난감 위로 덮어 '안에 담긴' 입체감 완성!
    c.rect(2, 10, 18, 11, 'wood', 4)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 2 <= x <= 17 and 15 <= y <= 17)


def dog_rope():
    """터그 로프 걸이 — 55° 탑다운 원목 받침대 + 단축 나무 스탠드 + 걸려 내려온 매듭 로프."""
    c = Canvas(18, 22)
    # 1. 넓은 윗면 원목 바닥판 (y=13..18 윗면, y=18..20 앞면)
    draw_td_box(c, 3, 15, 13, 18, 2, 'wood', top_v=3, front_v=2, hi_v=4)
    c.rect(6, 14, 12, 17, 'wood', 2)  # 스탠드 그림자
    # 2. 단축 수직 기둥 + 윗 가로대 (탑다운 두께 포함)
    c.rect(8, 5, 10, 16, 'wood', lambda x, y: 3 if x == 8 else 2)
    draw_td_box(c, 4, 14, 3, 5, 2, 'wood', top_v=4, front_v=2, hi_v=4)
    # 3. 걸린 민트/주황 꼬임 로프 (가로대에 걸쳐 내려옴)
    for y in range(5, 14):
        c.set(6, y, 'sage' if y % 2 == 0 else 'cream', 4 if y < 9 else 3)
        c.set(11, y, 'orange' if y % 2 == 0 else 'cream', 4 if y < 9 else 3)
    c.ell(6.5, 14.5, 2.0, 1.5, 'sage', lambda x, y: 4 if y < 14.5 else 2)
    c.ell(11.5, 14.5, 2.0, 1.5, 'orange', lambda x, y: 4 if y < 14.5 else 2)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 3 <= x <= 14 and 18 <= y <= 21)


def dog_nosework():
    """노즈워크 매트 — 바닥에 납작하게 깔린 순수 탑다운 코담요(세이지 바닥 + 둥근 파스텔 뭉치들)."""
    c = Canvas(24, 17)
    # 납작한 탑다운 매트 바닥
    c.rrect(2, 2, 22, 15, 2.0, 'sage', lambda x, y: 4 if y == 2 else (2 if y >= 13 else 3))
    # 위에서 본 몽실몽실 천 뭉치 6개
    tufts = [
        (6.5, 5.8, 'gold'), (12.0, 5.5, 'orange'), (17.5, 5.8, 'sky'),
        (7.0, 10.8, 'pink'), (12.5, 11.2, 'cream'), (17.5, 10.6, 'gold'),
    ]
    for tx, ty, m in tufts:
        c.ell(tx, ty, 2.6, 2.1, m, lambda x, y, cy=ty: 4 if y < cy else (3 if y < cy + 1.2 else 2))
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 2 <= x <= 21 and 14 <= y <= 16)


def dog_stove():
    """황동 작은 난로 — 55° 탑다운뷰: 황동 테두리 넓은 철제 윗판 + 단축 연통 + 따뜻한 불빛 창."""
    c = Canvas(18, 22)
    c.rect(4, 18, 6, 20, 'iron', 1)
    c.rect(12, 18, 14, 20, 'iron', 1)
    draw_td_box(c, 3, 15, 6, 12, 6, 'iron', top_v=3, front_v=2, hi_v=4)
    # 윗판 가장자리 황동 띠 (탑다운 테두리)
    for x in range(3, 15):
        c.set(x, 6, 'gold', 4)
        c.set(x, 11, 'gold', 3)
        c.set(x, 12, 'gold', 2)
    for y in range(6, 12):
        c.set(3, y, 'gold', 3); c.set(14, y, 'gold', 2)
    # 윗판 원형 화구
    c.ell(9.0, 8.8, 2.8, 1.8, 'iron', lambda x, y: 1 if in_ell(x, y, 9.0, 8.8, 1.6, 1.0) else 2)
    # 앞면 불빛 창
    c.rect(6, 13, 12, 17, 'ember', lambda x, y: 4 if (x in (8, 9) and y in (15, 16)) else (3 if y >= 14 else 2))
    c.hline(6, 12, 13, 'iron', 0)
    # 단축 연통
    c.rect(7, 2, 11, 7, 'iron', lambda x, y: 3 if x == 7 else (2 if x < 10 else 1))
    c.ell(9.0, 2.5, 2.1, 1.3, 'iron', lambda x, y: 0 if in_ell(x, y, 9.0, 2.5, 1.1, 0.7) else 4)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 3 <= x <= 14 and 18 <= y <= 21)


def dog_leash():
    """산책 목줄 걸이 — 현관 옆 북쪽 벽에 여유 있게 걸리는 원목 목줄 걸이판."""
    c = Canvas(17, 15)
    # 원목 걸이판 (윗면 + 앞면)
    draw_td_box(c, 2, 15, 2, 4, 2, 'wood', top_v=4, front_v=2, hi_v=4)
    for hx in (4, 8, 12):
        c.set(hx, 4, 'gold', 4)
    # 빨간 목줄 + 고리
    for y in range(5, 11):
        c.set(4, y, 'red', 3); c.set(5, y, 'red', 2)
    c.ell(4.5, 11.5, 1.9, 1.4, 'red', lambda x, y: 3 if y < 11.5 else 2)
    # 하늘색 하네스
    for y in range(5, 11):
        c.set(11, y, 'sky', 4); c.set(12, y, 'sky', 3)
    c.set(10, 8, 'sky', 3); c.set(13, 8, 'sky', 2)
    # 가운데 황동 호루라기
    c.set(8, 5, 'gold', 4); c.set(8, 6, 'gold', 3); c.set(8, 7, 'gold', 2)
    c.outline()
    return add_wall_shadow(c.to_image())


def dog_trophy():
    """구역 기념 액자 — 현관 옆 북쪽 벽에 여유 있게 걸리는 금빛 뼈다귀·리본 액자."""
    c = Canvas(16, 15)
    c.rect(2, 2, 14, 13, 'gold', lambda x, y: 4 if (y == 2 or x == 2) else (3 if y < 11 else 2))
    c.rect(4, 4, 12, 11, 'cream', lambda x, y: 3 if y == 4 else 4)
    c.rect(5, 6, 11, 8, 'sky', 3)
    for bx, by in ((5, 5), (5, 8), (10, 5), (10, 8)):
        c.set(bx, by, 'sky', 4)
    c.set(8, 9, 'red', 4); c.set(7, 10, 'red', 3); c.set(9, 10, 'red', 2)
    c.outline()
    return add_wall_shadow(c.to_image())


def dog_bowl():
    """원목 식기 세트 — 넓은 탑다운 원목 식탁(윗면 9px + 앞면 3px) + 위에서 본 큰 둥근 식기 2개."""
    c = Canvas(24, 16)
    draw_td_box(c, 2, 22, 2, 11, 3, 'wood', top_v=3, front_v=2, hi_v=4)
    # 왼쪽 둥근 사료그릇
    c.ell(7.5, 6.8, 4.0, 3.1, 'sky', lambda x, y: 4 if y < 6.5 else 3)
    c.ell(7.5, 6.7, 2.8, 2.1, 'clay', lambda x, y: 3 if (x + y) % 2 == 0 else 2)
    c.set(7, 6, 'clay', 4)
    # 오른쪽 둥근 물그릇
    c.ell(16.5, 6.8, 4.0, 3.1, 'sky', lambda x, y: 4 if y < 6.5 else 3)
    c.ell(16.5, 6.7, 2.8, 2.1, 'water', lambda x, y: 4 if (x <= 15 and y <= 6) else (3 if y < 8 else 2))
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: 2 <= x <= 21 and 12 <= y <= 15)


def dog_fountain():
    """도자기 물 분수대 — 55° 탑다운 원형 도자기 수조(넓은 원형 수면 + 짧은 바깥 곡면) + 중앙 분수 기둥."""
    c = Canvas(20, 19)
    cx, cy, rx, ry = 10.0, 9.2, 7.8, 5.4
    # 1. 짧은 도자기 바깥 곡면 벽 (4px)
    draw_td_cylinder_body(c, cx, cy, rx, ry, 4, 'porc',
        lambda x, y, dy: 3 if x < 9 else (2 if dy < 3 else 1), taper=0.08)
    # 2. 넓은 도자기 윗테두리 + 원형 물 수조
    c.ell(cx, cy, rx, ry, 'porc', lambda x, y: 4 if y < cy else 3)
    c.ell(cx, cy, rx - 1.6, ry - 1.4, 'water', lambda x, y: 2 if y < cy - 1.5 else (3 if y < cy + 1.5 else 4))
    # 3. 수면 위 물결 링
    for x, y in ((6, 10), (7, 11), (13, 10), (12, 11)):
        c.set(x, y, 'water', 4)
    # 4. 중앙 도자기 분수 기둥 + 양갈래 물줄기
    c.rect(8, 4, 12, 10, 'porc', lambda x, y: 4 if x == 8 else (3 if x < 11 else 2))
    c.ell(cx, 4.2, 2.2, 1.3, 'porc', 4)
    for x, y in ((10, 3), (8, 4), (11, 4), (7, 6), (12, 6), (6, 8), (13, 8)):
        c.set(x, y, 'water', 4 if y <= 5 else 3)
    # 앞쪽 수조 림 살짝 강조
    draw_td_basket_rim_front(c, cx, cy, rx, ry, 1.4, 'porc', rim_v=4, edge_v=3)
    c.outline()
    return add_floor_shadow(c.to_image(), lambda x, y: in_ell(x, y, cx, cy + 5.6, 7.8, 3.8))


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
    sizes[name] = (im.size[0], im.size[1], im.size[0] * 2, im.size[1] * 2)
    print(f"wrote {name}.png ({im.size[0]}x{im.size[1]} -> 2x {im.size[0]*2}x{im.size[1]*2})")

# 3배 미리보기 시트 (바닥과 같은 톤 #BA9273 위에서 검수)
cols = 6
cell_w, cell_h = 96, 108
sheet = Image.new("RGBA", (cols * cell_w, 4 * cell_h), hex_rgba("#BA9273"))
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
