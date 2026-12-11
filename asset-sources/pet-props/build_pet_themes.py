# -*- coding: utf-8 -*-
"""고양이 방 · 강아지 방 커스텀 벽지(6종) & 포인트 가구 컬러(6종) 투명 오버레이 레이어 생성.
원본 맵(nest-room.png / dog-room.png)에서
  1) 벽지 픽셀(y=12..39의 #DECDAA/#D3BC99 및 바로 위 천장 그림자 y=9..11)만 정확히 추출
  2) 녹색 포인트 가구(#8AC290/#68A88E/#4D8A7E 중 크기>=100 클러스터 = 소파·침대·러그/벤치, 화분·책 제외)만 정확히 추출
해 기본 맵 위에 겹쳐 쓰는 초경량 픽셀아트 투명 PNG를 만든다.
"""
import os
from collections import deque
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATS_DIR = os.path.normpath(os.path.join(ROOT, "..", "dist", "assets", "cats"))
OUT_DIR = os.path.join(CATS_DIR, "themes")
os.makedirs(OUT_DIR, exist_ok=True)

def rgb(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))

def rgba(h, a=255):
    return rgb(h) + (a,)

# 원본 맵 색상 기준
WALL_HI = rgb("#DECDAA")
WALL_LO = rgb("#D3BC99")
WALL_CORNER_SH = {rgb("#C1B599"), rgb("#B8A78B")}
WALL_SH_SRC = {rgb("#C19A7A"), rgb("#BA9273"), rgb("#AA8B72"), rgb("#B2896F")}

ACCENT_HI = rgb("#8AC290")
ACCENT_MID = rgb("#68A88E")
ACCENT_LO = rgb("#4D8A7E")
ACCENT_SET = {ACCENT_HI, ACCENT_MID, ACCENT_LO}

# 벽지 6종 (기본 cream 제외) — (밝은 바탕, 줄무늬/패턴, 천장·모서리 그림자)
WALLPAPERS = {
    'peach':    ('#ECCAC0', '#DFB6AA', '#BF9387'),
    'sage':     ('#CFE0CC', '#BCD1B9', '#99B096'),
    'sky':      ('#C9DCE8', '#B5CCE0', '#90ABC2'),
    'lavender': ('#DAD0E8', '#C7BADA', '#A395B8'),
    'butter':   ('#EDE0B2', '#DEC994', '#BEAA76'),
    'slate':    ('#586370', '#4A5461', '#3B434E'),
}

# 포인트 가구 컬러 6종 (기본 sage 제외) — (밝은면, 중간면, 어두운면)
ACCENTS = {
    'rose':     ('#F48FB1', '#DC6A93', '#B54771'),
    'sky':      ('#9CCAE8', '#7AAED2', '#5A8CB3'),
    'honey':    ('#F4C44E', '#DEA02C', '#B5781A'),
    'lavender': ('#B49CD4', '#9279B8', '#6E5896'),
    'orange':   ('#F29849', '#DA7628', '#B05418'),
    'cream':    ('#E5D9C3', '#C8B99F', '#A19077'),
}


def extract_wall_pixels(im):
    """벽지 픽셀 위치별 역할('hi' | 'lo' | 'sh') 맵 반환."""
    w, h = im.size
    px = im.load()
    res = {}
    ceiling = rgb("#333E40")
    for y in range(12, 40):
        for x in range(w):
            c = px[x, y][:3]
            if c == WALL_HI:
                res[(x, y)] = 'hi'
            elif c == WALL_LO:
                res[(x, y)] = 'lo'
            elif c in WALL_CORNER_SH:
                res[(x, y)] = 'sh'
    # y=9..11의 천장 그림자 띠: 바로 위 y=8이 천장선(#333E40)이고 그림자 톤인 모든 픽셀
    for x in range(w):
        if px[x, 8][:3] != ceiling:
            continue
        for y in range(9, 12):
            if px[x, y][:3] in WALL_SH_SRC:
                res[(x, y)] = 'sh'
    return res


def extract_accent_furniture_pixels(im):
    """크기 >= 100인 녹색 클러스터(소파·침대·러그/벤치)만 추출. 화분(<=50)과 책(<=17)은 완전 제외."""
    w, h = im.size
    px = im.load()
    seen = set()
    res = {}
    for y in range(h):
        for x in range(w):
            if (x, y) in seen or px[x, y][:3] not in ACCENT_SET:
                continue
            q = deque([(x, y)])
            seen.add((x, y))
            pts = []
            while q:
                cx, cy = q.popleft()
                pts.append((cx, cy))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and (nx, ny) not in seen and px[nx, ny][:3] in ACCENT_SET:
                            seen.add((nx, ny))
                            q.append((nx, ny))
            if len(pts) >= 100:
                for (ax, ay) in pts:
                    c = px[ax, ay][:3]
                    res[(ax, ay)] = 'hi' if c == ACCENT_HI else ('mid' if c == ACCENT_MID else 'lo')
    return res


for sp, room_fn in (('cat', 'nest-room.png'), ('dog', 'dog-room.png')):
    base = Image.open(os.path.join(CATS_DIR, room_fn)).convert("RGBA")
    w, h = base.size
    wall_map = extract_wall_pixels(base)
    accent_map = extract_accent_furniture_pixels(base)
    print(f"{sp} ({room_fn}): wall_px={len(wall_map)}, accent_furniture_px={len(accent_map)}")

    for wid, (c_hi, c_lo, c_sh) in WALLPAPERS.items():
        layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        lp = layer.load()
        cmap = {'hi': rgba(c_hi), 'lo': rgba(c_lo), 'sh': rgba(c_sh)}
        for (x, y), role in wall_map.items():
            lp[x, y] = cmap[role]
        out_path = os.path.join(OUT_DIR, f"{sp}-wall-{wid}.png")
        layer.save(out_path, optimize=True)

    for aid, (c_hi, c_mid, c_lo) in ACCENTS.items():
        layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        lp = layer.load()
        cmap = {'hi': rgba(c_hi), 'mid': rgba(c_mid), 'lo': rgba(c_lo)}
        for (x, y), role in accent_map.items():
            lp[x, y] = cmap[role]
        out_path = os.path.join(OUT_DIR, f"{sp}-accent-{aid}.png")
        layer.save(out_path, optimize=True)

# 검수용 조합 미리보기 (Scratch 폴더)
scratch = r"C:\Users\User\.gemini\antigravity\brain\dc02a488-5d1d-4caf-8727-36800525e352\scratch"
os.makedirs(scratch, exist_ok=True)
combos = [
    ('cat', 'nest-room.png', 'peach', 'rose'),
    ('cat', 'nest-room.png', 'slate', 'honey'),
    ('dog', 'dog-room.png',  'sky',   'lavender'),
    ('dog', 'dog-room.png',  'butter','orange'),
]
grid = Image.new("RGBA", (552 * 2, 336 * 2), (24, 24, 28, 255))
for idx, (sp, fn, wid, aid) in enumerate(combos):
    im = Image.open(os.path.join(CATS_DIR, fn)).convert("RGBA")
    im.alpha_composite(Image.open(os.path.join(OUT_DIR, f"{sp}-wall-{wid}.png")))
    im.alpha_composite(Image.open(os.path.join(OUT_DIR, f"{sp}-accent-{aid}.png")))
    im2 = im.resize((552, 336), Image.NEAREST)
    grid.alpha_composite(im2, ((idx % 2) * 552, (idx // 2) * 336))
preview = os.path.join(scratch, "preview_room_themes.png")
grid.save(preview)
print("theme preview:", preview)
