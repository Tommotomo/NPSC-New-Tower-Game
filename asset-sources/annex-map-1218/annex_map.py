# -*- coding: utf-8 -*-
"""우리 방(별채) 맵 도트 복원 · 리사이징 (2판 — 가구 수복 포함)

생성 원본(약 2522×1536, 도트 한 칸 약 6.85px = 368×224칸)을
뒤뜰 맵 규격(원본 276×168 → 게임 표시 2배 552×336)으로 맞춘다.

  1) 세 시간대 원본에서 공통 도트 격자(주기 · 위상)를 찾는다.
  2) 원본 도트 복원(368×224). 생성 그림은 가구마다 격자가 반 칸까지 밀려 있다.
     가구 영역(RIGID)은 그 가구만의 밀림을 하나로 재서 통째로 맞추고(다리 · 외곽선이 끊기지 않는다),
     나머지는 국소 밀림을 따라간다.
  3) 368×224 → 276×168 (4칸 → 3칸). 묶음마다 '버릴 칸'을 이어서 정한다(동적 계획).
     버려서 잃는 무늬와, 버릴 칸이 바뀌며 생기는 어긋남을 함께 줄여서 가구 하나 안에서는 같은 칸을 버린다.
     결정은 세 시간대가 함께 한다(시간대가 바뀌어도 가구 윤곽이 같은 자리).
  4) 손 수복(COPY · PAINT): 낮 그림을 보고 정한 도트 단위 보정 — 스툴 좌우 대칭, 협탁 등잔, 소파 옆 탁자.
  5) 밤(비) 창문의 빗줄기는 원본이 도트보다 가는 선이라, 같은 자리에 1도트 굵기 사선으로 다시 찍는다.
  6) 256색으로 묶어 1배(276×168)와 2배(552×336, 도트 2×2)를 저장한다.

사용법:
  python annex_map.py <출력 폴더> morning=<낮 원본> sunset=<저녁 원본> night-rain=<밤 원본>
필요: numpy, opencv-python, pillow
"""
import sys, os
import numpy as np, cv2

TARGET=(276,168)            # 뒤뜰 맵 원본 규격(게임에서는 정확히 2배)
SAME=30.0                   # 같은 색으로 보는 거리(RGB)
RAIN_BOX=(22,8,48,36)       # 밤(비) 창문 영역(276×168 좌표)
COLORS=256
# 가구마다 격자 밀림을 하나로 재는 영역(276×168 좌표: x0,y0,x1,y1). 뒤에 적은 것이 앞의 것을 덮는다.
RIGID=[(20,43,50,62),      # 궤짝
       (97,43,117,64),     # 장작
       (163,34,181,62),    # 협탁
       (222,15,253,55),    # 문
       (249,21,268,46),    # 옷걸이
       (41,86,96,121),     # 탁자
       (26,94,43,114),     # 왼쪽 스툴
       (95,94,112,114),    # 오른쪽 스툴
       (167,106,186,127),  # 소파 옆 탁자
       (183,96,237,129),   # 소파
       (235,112,259,127),  # 멍냥이 방석
       (186,127,235,150),  # 러그
       (122,148,154,164),  # 현관 매트
       (119,21,157,34),    # 벽 선반
       (178,34,220,85),    # 침대
       (165,34,179,49)]    # 등잔(협탁과 격자가 다르다)

# 손 수복: 낮 그림을 보고 정한 도트 단위 보정. 세 시간대에 똑같이 적용한다.
#  COPY  — 같은 그림 안에서 옆 도트를 복사(조명이 그대로 따라온다)
#  PAINT — 글자마다 원본 도트(368×224 복원본)의 한 칸을 가리킨다(시간대마다 그 칸의 색을 쓴다)
COPY=[
 # 왼쪽 스툴: 앉는 판 윗변을 8칸으로(좌우 대칭), 다리 사이 틀을 가운데로
 ((37,96),(36,96)),((37,97),(36,97)),
 ((31,104),(32,104)),((36,105),(37,105)),((35,106),(36,106)),((36,106),(37,106)),
 # 오른쪽 스툴: 앉는 판 아랫부분 오른쪽이 한 칸 들어간 것, 다리 사이 틀
 ((110,102),(110,101)),((109,102),(108,102)),((109,103),(108,103)),((108,103),(107,103)),
 ((106,104),(105,104)),((101,105),(100,105)),((102,106),(101,106)),((101,106),(100,106)),((101,107),(100,107)),
 # 소파 옆 탁자: 다리 안쪽 받침 좌우 길이 맞춤
 ((178,120),(177,120)),
 # 협탁 등잔 받침 둘레의 남은 점
 ((169,45),(174,45)),((168,46),(167,46)),
 # 멍냥이 방석: 윗변을 가운데로, 안쪽 고리 아랫부분의 끊긴 곳 잇기
 ((249,113),(248,113)),((243,113),(242,113)),((243,114),(242,114)),((244,122),(245,122)),
]
# 협탁 등잔: 갓(윗변 4칸 → 아래 10칸, 좌우 대칭) · 목 · 받침
PAINT_ROLES={'O':(228,48),'R':(228,49),'B':(228,50),'L':(228,54),'M':(232,52),'S':(225,57),
             'N':(228,60),'n':(229,60),'K':(227,59),'D':(228,62),'b':(228,63),'s':(226,64)}
PAINT=[(166,36,[
 "....OOOO....",
 "...ORRRRO...",
 "...OSSSSO...",
 "..OLLLLLMO..",
 "..OLLLLLM...",
 ".OLLLLLLLMO.",
 ".OLLLLLLLMO.",
 "..OSLLLLSO..",
 "....KNnK....",
 "....KNnK....",
 "...KbDDbK...",
 "...KbbbbK...",
 "...sKKKKs...",
])]

# ── 1. 도트 격자 찾기 ─────────────────────────────────────────────
def edge_maps(ims):
    H,W=ims[0].shape[:2]
    gx=np.zeros((H,W),np.float32); gy=np.zeros((H,W),np.float32)
    for im in ims:
        f=im.astype(np.float32)
        gx[:,1:]+=np.abs(np.diff(f,axis=1)).sum(2)     # gx[:,x] = x-1과 x 사이 경계
        gy[1:,:]+=np.abs(np.diff(f,axis=0)).sum(2)
    return gx,gy
def fit_axis(g1,periods):
    pos=np.arange(len(g1),dtype=np.float64); best=(-1,0,0)
    for p in periods:
        for ph in np.linspace(0,p,80,endpoint=False):
            d=np.abs(((pos-ph+p/2)%p)-p/2); w=np.clip(1-d/1.2,0,None)
            v=(g1*w).sum()/w.sum()
            if v>best[0]: best=(v,p,ph)
    return best[1],best[2]
def find_grid(gx,gy,size,native):
    # 목표 칸 수에서 예상 주기를 잡고 그 둘레를 촘촘히 훑는다(좁게만 훑으면 엉뚱한 주기에 걸린다 → 먼저 넓게 확인)
    W,H=size; out=[]
    for g1,n,length in ((gx.mean(0),native[0],W),(gy.mean(1),native[1],H)):
        coarse,_=fit_axis(g1,np.arange(3.0,12.0,0.02))
        guess=length/n
        if abs(coarse-guess)>0.15: print('  ! 넓게 훑은 주기 %.2f가 예상 %.2f와 다름 — 원본 규격을 확인하세요'%(coarse,guess))
        out.append(fit_axis(g1,np.arange(guess-0.06,guess+0.06,0.002)))
    return out

# ── 2. 국소 밀림을 반영해 원본 도트 복원 ───────────────────────────
def local_offsets(g,p,ph,axis,sigmas=(12,28,64),weights=(1.0,0.6,0.35)):
    H,W=g.shape; n=W if axis==1 else H
    ang=2*np.pi*(np.arange(n,dtype=np.float32)-ph)/p
    c,s=(np.cos(ang)[None,:],np.sin(ang)[None,:]) if axis==1 else (np.cos(ang)[:,None],np.sin(ang)[:,None])
    RE=0; IM=0
    for sig,w in zip(sigmas,weights):
        re=cv2.GaussianBlur(g*c,(0,0),sig); im=cv2.GaussianBlur(g*s,(0,0),sig); mag=cv2.GaussianBlur(g,(0,0),sig)+1e-3
        conf=np.hypot(re,im)/mag
        RE=RE+w*conf*re/mag; IM=IM+w*conf*im/mag
    return (np.arctan2(IM,RE)*p/(2*np.pi)).astype(np.float32)
def restore(im,grid,offs,native,r=0.24):
    (px,phx),(py,phy)=grid; ox,oy=offs; H,W=im.shape[:2]; NW,NH=native
    out=np.zeros((NH,NW,3),np.uint8)
    rx=max(1,int(round(px*r))); ry=max(1,int(round(py*r)))
    bx=phx-px/2 if phx>px/2 else phx+px/2            # 0번 칸의 가운데
    by=phy-py/2 if phy>py/2 else phy+py/2
    for j in range(NH):
        cy0=by+j*py
        for i in range(NW):
            cx0=bx+i*px
            yy=int(min(max(cy0,0),H-1)); xx=int(min(max(cx0,0),W-1))
            x=int(round(cx0+ox[yy,xx]-0.5)); y=int(round(cy0+oy[yy,xx]-0.5))
            x0=max(x-rx,0); x1=min(x+rx+1,W); y0=max(y-ry,0); y1=min(y+ry+1,H)
            if x1<=x0: x0=max(min(x,W-1),0); x1=x0+1
            if y1<=y0: y0=max(min(y,H-1),0); y1=y0+1
            out[j,i]=np.median(im[y0:y1,x0:x1].reshape(-1,3),axis=0)
    return out

def rigid_offsets(gx,gy,grid,offs,rects):
    """가구 영역마다 밀림을 하나로 재서 그 영역의 밀림 지도를 덮어쓴다"""
    (px,phx),(py,phy)=grid; ox,oy=offs; s=4/3
    for x0,y0,x1,y1 in rects:
        X0,X1=int(round(x0*s)*px),int(round(x1*s)*px); Y0,Y1=int(round(y0*s)*py),int(round(y1*s)*py)
        fit=[]
        for g1,p,ph,o in ((gx[Y0:Y1,X0:X1].mean(0),px,phx,X0),(gy[Y0:Y1,X0:X1].mean(1),py,phy,Y0)):
            pos=np.arange(len(g1))+o; best=(-1,0)
            for off in np.arange(-p/2,p/2,0.2):
                d=np.abs(((pos-ph-off+p/2)%p)-p/2); w=np.clip(1-d/1.2,0,None); v=(g1*w).sum()/w.sum()
                if v>best[0]: best=(v,off)
            fit.append(best[1])
        ox[Y0:Y1,X0:X1]=fit[0]; oy[Y0:Y1,X0:X1]=fit[1]
    return ox,oy

# ── 3. 4칸 → 3칸 (버릴 칸을 이어서 정하는 동적 계획, 세 시간대 공동 결정) ──
def _dmax(a,b): return np.sqrt(((a-b)**2).sum(-1)).max(-1)
def _reduce(st,alpha=0.6,eps=4.0):
    """가로 4칸→3칸. st: (H,W,시간대,3). 묶음마다 버릴 칸(0~3)을 세로로 이어서 고른다."""
    H,W=st.shape[:2]; G=W//4
    out=np.zeros((H,G*3)+st.shape[2:],st.dtype)
    keep=[[1,2,3],[0,2,3],[0,1,3],[0,1,2]]
    cut=lambda d: np.where(d<SAME,0,d)
    for g in range(G):
        c=st[:,4*g:4*g+4]
        L=out[:,3*g-1] if g>0 else c[:,1]              # 왼쪽에 실제로 남은 칸
        R=st[:,4*g+4] if g<G-1 else c[:,2]
        cand=[c[:,k_] for k_ in keep]
        loss=np.zeros((H,4),np.float32)                 # 그 칸을 버리면 잃는 무늬
        for k in range(4):
            l=L if k==0 else c[:,k-1]; r=R if k==3 else c[:,k+1]
            loss[:,k]=cut(np.minimum(_dmax(c[:,k],l),_dmax(c[:,k],r)))
        D=np.zeros((H,4,4),np.float32)                  # 버릴 칸을 바꾸면 생기는 어긋남
        for a in range(4):
            for b in range(a+1,4):
                D[:,a,b]=D[:,b,a]=cut(_dmax(cand[a],cand[b])).sum(1)
        sw=np.zeros((H,4,4),np.float32); sw[1:]=alpha*(D[1:]+D[:-1])/2+eps
        for a in range(4): sw[:,a,a]=0
        cost=loss[0].copy(); back=np.zeros((H,4),np.int8)
        for y in range(1,H):
            t=cost[:,None]+sw[y]; back[y]=t.argmin(0); cost=t.min(0)+loss[y]
        k=int(cost.argmin())
        for y in range(H-1,-1,-1):
            out[y,3*g:3*g+3]=cand[k][y]; k=back[y,k]
    return out
def reduce_joint(natives):
    st=np.stack([n.astype(np.float32) for n in natives],axis=2)
    st=_reduce(st)
    st=_reduce(st.transpose(1,0,2,3)).transpose(1,0,2,3)
    return [st[:,:,k].astype(np.uint8) for k in range(st.shape[2])]

# ── 4. 손 수복 ────────────────────────────────────────────────────
def hand_fix(out,nat):
    """out: 276×168 그림, nat: 같은 시간대의 368×224 복원본"""
    res=out.copy()
    for (x,y),(sx,sy) in COPY: res[y,x]=out[sy,sx]
    for x0,y0,rows in PAINT:
        for j,row in enumerate(rows):
            for i,ch in enumerate(row):
                if ch!='.':
                    u,v=PAINT_ROLES[ch]; res[y0+j,x0+i]=nat[v,u]
    return res

# ── 5. 밤(비) 창문 빗줄기 ─────────────────────────────────────────
def rain_fix(src,out,box,lift=12.0,strength=0.85,min_area=14):
    H,W=src.shape[:2]; h,w=out.shape[:2]; cx=W/w; cy=H/h
    x0,y0,x1,y1=box
    sx0,sy0,sx1,sy1=int(x0*cx),int(y0*cy),int(np.ceil(x1*cx)),int(np.ceil(y1*cy))
    roi=src[sy0:sy1,sx0:sx1]; bg=cv2.medianBlur(roi,21)           # 가는 선을 지운 바탕
    L=cv2.cvtColor(roi,cv2.COLOR_BGR2GRAY).astype(np.float32); Lb=cv2.cvtColor(bg,cv2.COLOR_BGR2GRAY).astype(np.float32)
    b,g,r=[bg[...,i].astype(np.int32) for i in range(3)]
    glass=(b>r+6)&(b>=g-4)
    streak=(((L-Lb)>lift)&glass).astype(np.uint8)
    res=out.copy(); inside=np.zeros((h,w),bool)
    def cell(i,j): return int(round(j*cy))-sy0,int(round((j+1)*cy))-sy0,int(round(i*cx))-sx0,int(round((i+1)*cx))-sx0
    lum=lambda c: float(c[0])*0.114+float(c[1])*0.587+float(c[2])*0.299
    for j in range(y0,y1):
        for i in range(x0,x1):
            a0,a1,b0,b1=cell(i,j); o=out[j,i].astype(int)
            if glass[a0:a1,b0:b1].mean()<0.8 or not (o[0]>o[2]+6): continue   # 축소본에서도 유리인 칸만
            inside[j,i]=True
            base=np.median(bg[a0:a1,b0:b1].reshape(-1,3),axis=0)
            if lum(out[j,i])-lum(base)>8: res[j,i]=base               # 흩어진 밝은 점만 바탕색으로
    n,lab,st,_=cv2.connectedComponentsWithStats(streak,connectivity=8); drawn=0
    for k in range(1,n):
        if st[k,cv2.CC_STAT_AREA]<min_area or st[k,cv2.CC_STAT_HEIGHT]<8: continue
        ys,xs=np.where(lab==k)
        col=roi[ys,xs].astype(np.float32); lm=col.sum(1); col=col[lm>=np.median(lm)].mean(0)
        top,bot=ys.min(),ys.max(); xt=xs[ys<=top+2].mean(); xb=xs[ys>=bot-2].mean(); hit=False
        for j in range(int((top+sy0)/cy),int((bot+sy0)/cy)+1):
            yc=np.clip((j+0.5)*cy-sy0,top,bot); x=xt+(xb-xt)*(yc-top)/max(bot-top,1); i=int((x+sx0)/cx)
            if not (0<=j<h and 0<=i<w) or not inside[j,i]: continue
            a0,a1,b0,b1=cell(i,j)
            if (lab[max(a0,0):a1,max(b0,0):b1]==k).sum()<4: continue
            res[j,i]=np.clip(res[j,i]*(1-strength)+col*strength,0,255); hit=True
        drawn+=hit
    return res,drawn

# ── 6. 색 묶기 · 저장 ─────────────────────────────────────────────
def quantize(img,k=COLORS):
    px=img.reshape(-1,3)
    uniq,inv,cnt=np.unique(px,axis=0,return_inverse=True,return_counts=True)
    if len(uniq)<=k: return img
    lab=cv2.cvtColor(uniq.reshape(-1,1,3),cv2.COLOR_BGR2LAB).reshape(-1,3).astype(np.float32)
    # 넓은 면이 팔레트를 다 가져가지 않게 가중치를 눌러 준다(작은 소품 색 보존)
    rep=np.clip(np.round(np.sqrt(cnt)),1,12).astype(int)
    data=np.repeat(lab,rep,axis=0)
    cv2.setRNGSeed(7)
    _,_,centers=cv2.kmeans(data,k,None,(cv2.TERM_CRITERIA_EPS+cv2.TERM_CRITERIA_MAX_ITER,40,0.2),3,cv2.KMEANS_PP_CENTERS)
    d=((lab[:,None,:]-centers[None,:,:])**2).sum(2); near=d.argmin(1)
    # 묶음의 대표색 = 그 묶음에서 가장 많이 쓰인 실제 색(뭉개진 평균색을 새로 만들지 않는다)
    pal=np.zeros((k,3),np.uint8)
    for c in range(k):
        m=np.where(near==c)[0]
        if len(m): pal[c]=uniq[m[cnt[m].argmax()]]
    return pal[near][inv.reshape(-1)].reshape(img.shape)
def save(path,img):
    # 팔레트 PNG로 정확히 저장(색을 다시 묶지 않는다)
    from PIL import Image
    rgb=cv2.cvtColor(img,cv2.COLOR_BGR2RGB)
    uniq,inv=np.unique(rgb.reshape(-1,3),axis=0,return_inverse=True)
    if len(uniq)>256: Image.fromarray(rgb).save(path); return
    im=Image.fromarray(inv.reshape(rgb.shape[:2]).astype(np.uint8),'P')
    im.putpalette(uniq.astype(np.uint8).tobytes())
    im.save(path)

def main(argv):
    outdir=argv[1]; pairs=[a.split('=',1) for a in argv[2:]]
    names=[n for n,_ in pairs]; ims=[cv2.imread(p) for _,p in pairs]
    assert all(im is not None for im in ims),'원본을 읽지 못했습니다'
    H,W=ims[0].shape[:2]
    assert all(im.shape[:2]==(H,W) for im in ims),'세 원본의 크기가 다릅니다'
    native=(TARGET[0]*4//3,TARGET[1]*4//3)
    gx,gy=edge_maps(ims)
    grid=find_grid(gx,gy,(W,H),native)
    (px,phx),(py,phy)=grid
    print('도트 한 칸: 가로 %.3fpx · 세로 %.3fpx → 원본 도트 %.1f × %.1f칸'%(px,py,W/px,H/py))
    assert round(W/px)==native[0] and round(H/py)==native[1],'원본 도트 수가 %dx%d가 아닙니다'%native
    offs=rigid_offsets(gx,gy,grid,(local_offsets(gx,px,phx,1),local_offsets(gy,py,phy,0)),RIGID)
    natives=[restore(im,grid,offs,native) for im in ims]
    outs=reduce_joint(natives)
    os.makedirs(os.path.join(outdir,'1x'),exist_ok=True); os.makedirs(os.path.join(outdir,'native-368x224'),exist_ok=True)
    for name,src,nat,out in zip(names,ims,natives,outs):
        out=hand_fix(out,nat)
        if 'rain' in name:
            out,n=rain_fix(src,out,RAIN_BOX); print('  %s: 빗줄기 %d개를 도트 사선으로 다시 찍음'%(name,n))
        out=quantize(out)
        big=cv2.resize(out,(TARGET[0]*2,TARGET[1]*2),interpolation=cv2.INTER_NEAREST)
        cv2.imwrite(os.path.join(outdir,'native-368x224','annex-%s.png'%name),nat)
        save(os.path.join(outdir,'1x','annex-%s.png'%name),out)
        save(os.path.join(outdir,'annex-%s.png'%name),big)
        print('  annex-%s.png  %dx%d (도트 2x2) · %d색'%(name,big.shape[1],big.shape[0],len(np.unique(out.reshape(-1,3),axis=0))))
if __name__=='__main__':
    main(sys.argv)
