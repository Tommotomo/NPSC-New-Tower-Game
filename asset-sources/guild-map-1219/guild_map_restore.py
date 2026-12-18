# -*- coding: utf-8 -*-
"""길드 회관 맵 도트 복원 · 리사이징 (384×216 → 276×168 → 552×336 도트 2×2)"""
import os, sys, shutil, math
from itertools import combinations
import numpy as np
from PIL import Image

NW, NH = 384, 216
TW, TH = 276, 168
SAME = 26.0

def fit_phase(g1, p):
    pos = np.arange(len(g1), dtype=np.float64)
    best = (-1.0, 0.0)
    for ph in np.linspace(0, p, 140, endpoint=False):
        d = np.abs(((pos - ph + p/2) % p) - p/2)
        w = np.clip(1 - d/1.0, 0, None)
        v = (g1 * w).sum() / (w.sum() + 1e-6)
        if v > best[0]:
            best = (v, ph)
    return best[1]

def gblur(arr, sigma):
    H, W = arr.shape
    r = max(1, int(math.ceil(sigma * 3)))
    x = np.arange(-r, r+1, dtype=np.float32)
    k = np.exp(-(x*x)/(2*sigma*sigma)); k /= k.sum()
    pad_x = np.pad(arr, ((0,0),(r,r)), mode='reflect')
    tmp = sum(k[i] * pad_x[:, i:i+W] for i in range(len(k)))
    pad_y = np.pad(tmp, ((r,r),(0,0)), mode='reflect')
    return sum(k[i] * pad_y[i:i+H, :] for i in range(len(k)))

def local_off(g, p, ph, axis):
    H, W = g.shape
    n = W if axis == 1 else H
    ang = 2 * np.pi * (np.arange(n, dtype=np.float32) - ph) / p
    c, s = (np.cos(ang)[None, :], np.sin(ang)[None, :]) if axis == 1 else (np.cos(ang)[:, None], np.sin(ang)[:, None])
    RE, IM = 0.0, 0.0
    for sig, w in ((10, 1.0), (24, 0.6), (56, 0.35)):
        re = gblur(g * c, sig); im_v = gblur(g * s, sig); mag = gblur(g, sig) + 1e-3
        conf = np.hypot(re, im_v) / mag
        RE = RE + w * conf * re / mag
        IM = IM + w * conf * im_v / mag
    return (np.arctan2(IM, RE) * p / (2 * np.pi)).astype(np.float32)

def restore_native(im):
    H, W = im.shape[:2]
    px, py = W / NW, H / NH
    f = im.astype(np.float32)
    gx = np.zeros((H, W), np.float32); gx[:, 1:] = np.abs(np.diff(f, axis=1)).sum(2)
    gy = np.zeros((H, W), np.float32); gy[1:, :] = np.abs(np.diff(f, axis=0)).sum(2)
    phx = fit_phase(gx.mean(0), px)
    phy = fit_phase(gy.mean(1), py)
    ox = local_off(gx, px, phx, 1)
    oy = local_off(gy, py, phy, 0)
    bx = phx - px/2 if phx > px/2 else phx + px/2
    by = phy - py/2 if phy > py/2 else phy + py/2

    # Vectorized 3x3 neighborhood sampling
    cy0 = by + np.arange(NH, dtype=np.float32) * py
    cx0 = bx + np.arange(NW, dtype=np.float32) * px
    yy = np.clip(cy0.astype(np.int32), 0, H - 1)[:, None]
    xx = np.clip(cx0.astype(np.int32), 0, W - 1)[None, :]
    xc = np.clip(np.round(cx0[None, :] + ox[yy, xx] - 0.5).astype(np.int32), 1, W - 2)
    yc = np.clip(np.round(cy0[:, None] + oy[yy, xx] - 0.5).astype(np.int32), 1, H - 2)

    patches = np.stack([im[yc + dy, xc + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)], axis=2) # (NH, NW, 9, 3)
    med = np.median(patches, axis=2, keepdims=True)
    dist = ((patches - med) ** 2).sum(axis=3)
    best = dist.argmin(axis=2)
    jj, ii = np.meshgrid(np.arange(NH), np.arange(NW), indexing='ij')
    return patches[jj, ii, best]

def dp_reduce_custom(img, group_widths, keep_k=3, alpha=0.85, eps=6.0):
    H1, W1 = img.shape[:2]
    G = len(group_widths)
    out = np.zeros((H1, G * keep_k, 3), np.float32)
    fimg = img.astype(np.float32)
    cut = lambda d: np.where(d < SAME, 0.0, d)
    dvec = lambda a, b: np.sqrt(((a - b)**2).sum(-1))
    x0 = 0
    for g, m in enumerate(group_widths):
        x1 = x0 + m
        c = fimg[:, x0:x1]
        if m == keep_k:
            out[:, keep_k*g:keep_k*(g+1)] = c
            x0 = x1
            continue
        subs = list(combinations(range(m), keep_k))
        K = len(subs)
        L = out[:, keep_k*g - 1] if g > 0 else c[:, 0]
        R = fimg[:, x1] if g < G - 1 else c[:, -1]
        cand = [c[:, list(s)] for s in subs]
        loss = np.zeros((H1, K), np.float32)
        for k, s in enumerate(subs):
            for d_idx in range(m):
                if d_idx not in s:
                    l = L if d_idx == 0 else c[:, d_idx-1]
                    r = R if d_idx == m-1 else c[:, d_idx+1]
                    loss[:, k] += cut(np.minimum(dvec(c[:, d_idx], l), dvec(c[:, d_idx], r)))
        D = np.zeros((H1, K, K), np.float32)
        for a in range(K):
            for b in range(a+1, K):
                D[:, a, b] = D[:, b, a] = cut(dvec(cand[a], cand[b])).sum(1)
        sw = np.zeros((H1, K, K), np.float32)
        sw[1:] = alpha * (D[1:] + D[:-1]) / 2.0 + eps
        for a in range(K):
            sw[:, a, a] = 0.0
        cost = loss[0].copy()
        back = np.zeros((H1, K), np.int16)
        for y in range(1, H1):
            t = cost[:, None] + sw[y]
            back[y] = t.argmin(0)
            cost = t.min(0) + loss[y]
        k = int(cost.argmin())
        for y in range(H1-1, -1, -1):
            out[y, keep_k*g:keep_k*(g+1)] = cand[k][y]
            k = int(back[y, k])
        x0 = x1
    return out.astype(np.uint8)

def process_map(src_path, base_name, ws_dir, art_dir=None):
    os.makedirs(ws_dir, exist_ok=True)
    im = np.array(Image.open(src_path).convert('RGB'))
    nat = restore_native(im)
    Image.fromarray(nat).save(os.path.join(ws_dir, f'{base_name}-native-384x216.png'))

    fnat = nat.astype(np.float32)
    col_detail = np.abs(np.diff(fnat, axis=0)).sum(2).mean(0)
    bin_scores = [col_detail[int(g*NW/92):int((g+1)*NW/92)].mean() for g in range(92)]
    five_bins = set(sorted(range(2, 90), key=lambda g: bin_scores[g])[:16])
    widths = [5 if g in five_bins else 4 for g in range(92)]

    row_detail = np.abs(np.diff(fnat, axis=1)).sum(2).mean(1)
    r_scores = [row_detail[int(g*NH/56):int((g+1)*NH/56)].mean() for g in range(56)]
    high_rows = set(sorted(range(56), key=lambda g: r_scores[g], reverse=True)[:8])
    r_widths = [3 if g in high_rows else 4 for g in range(56)]

    rx = dp_reduce_custom(nat, widths, 3)
    rxy = dp_reduce_custom(rx.transpose(1, 0, 2), r_widths, 3).transpose(1, 0, 2)

    q_1x = Image.fromarray(rxy).quantize(colors=256, method=Image.Quantize.FASTOCTREE).convert('RGB')
    q_2x = q_1x.resize((TW*2, TH*2), Image.Resampling.NEAREST)

    shutil.copyfile(src_path, os.path.join(ws_dir, f'{base_name}-source.jpg'))
    q_1x.save(os.path.join(ws_dir, f'{base_name}-1x.png'))
    q_2x.save(os.path.join(ws_dir, f'{base_name}.png'))
    if art_dir:
        q_2x.save(os.path.join(art_dir, f'{base_name.replace("-", "_")}_552x336.png'))
    return q_2x

if __name__ == '__main__':
    process_map(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else None)
    print(f'Restored {sys.argv[2]} -> 276x168 & 552x336!')
