// 의상실 차림을 192×720 통합 시트 한 장으로 굽는다(브라우저 캔버스).
// 겹치는 순서: 뒷머리 → 맨몸 틀(preset) → 하의 → 상의 → 머리 → 모자.
// 물들이기(색 입히기): 부위 시트의 색 부호 픽셀에서 밝기 단계만 읽고, 고른 색으로 네 단계를 새로 만든다.
//   고른 색은 「기본」 단계에 그대로 칠한다. 아주 어둡거나 밝은 색은 단계 사이 명도 차를 최소 0.12로 지켜 명암이 뭉개지지 않게 한다.
import {WARDROBE_PARTS,wardrobeLayerUrl,wardrobeOutfitById} from '../game/wardrobe-data.js';
import {yardHome,yardOpen} from '../game/yard.js';
import {wardrobeState} from '../game/wardrobe.js';

const PRESET = './assets/yard/character/preset.png';
const W = 192, H = 720;
// 부위별 색 부호 네 단계(밝음 · 기본 · 그늘 · 깊은 그늘). 지시문의 표와 같다.
const CODE = Object.freeze({
  hat:[[0,255,255],[0,204,204],[0,153,153],[0,107,107]],
  top:[[0,0,255],[0,0,204],[0,0,153],[0,0,107]],
  bottom:[[0,255,0],[0,204,0],[0,153,0],[0,107,0]],
});

const images = new Map();
function loadImage(src) {
  if (!images.has(src)) {
    images.set(src,new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(new Error('그림을 불러오지 못했다: '+src.slice(0,80)));
      img.src=src;
    }));
    if (images.size>48) images.delete(images.keys().next().value);
  }
  return images.get(src);
}

const hexRgb = hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
function rgbHsv([r,g,b]) {
  const mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn;
  let h=0;
  if (d) h=mx===r ? ((g-b)/d)%6 : mx===g ? (b-r)/d+2 : (r-g)/d+4;
  return [(h*60+360)%360, mx ? d/mx : 0, mx];
}
function hsvRgb(h,s,v) {
  const c=v*s, x=c*(1-Math.abs((h/60)%2-1)), m=v-c;
  const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return [Math.round((r+m)*255),Math.round((g+m)*255),Math.round((b+m)*255)];
}

// 고른 색 하나에서 네 단계를 만든다. 반환: [[r,g,b] ×4]
export function dyeRamp(hex) {
  const [h,s,v]=rgbHsv(hexRgb(hex));
  const GAP=0.12;
  let v1=v;
  let v0=Math.min(1,Math.max(v1*1.22,v1+GAP));
  if (v0-v1<GAP) v1=Math.max(0,v0-GAP);           // 흰색에 가까우면 기본 단계를 조금 내린다
  let v2=Math.min(v1*0.76,v1-GAP), v3=Math.min(v1*0.54,v2-GAP);
  if (v3<0.06) { v3=0.06; v2=Math.max(v2,v3+GAP); v1=Math.max(v1,v2+GAP); v0=Math.max(v0,Math.min(1,v1+GAP)); } // 검정에 가까우면 위로 들어 올린다
  const sat=k=>Math.min(1,s*k);
  return [hsvRgb(h,sat(0.85),v0),hsvRgb(h,s,v1),hsvRgb(h,sat(1.08),v2),hsvRgb(h,sat(1.15),v3)];
}

function dyeLayer(ctx,img,part,hex) {
  const c=document.createElement('canvas'); c.width=W; c.height=H;
  const g=c.getContext('2d'); g.drawImage(img,0,0);
  const data=g.getImageData(0,0,W,H), px=data.data;
  const code=CODE[part], ramp=dyeRamp(hex);
  for (let i=0;i<px.length;i+=4) {
    if (!px[i+3]) continue;
    for (let t=0;t<4;t++) {
      const k=code[t];
      if (px[i]===k[0] && px[i+1]===k[1] && px[i+2]===k[2]) { px[i]=ramp[t][0]; px[i+1]=ramp[t][1]; px[i+2]=ramp[t][2]; break; }
    }
  }
  g.putImageData(data,0,0);
  ctx.drawImage(c,0,0);
}

export function lookKey(look) {
  return JSON.stringify([look.hat,look.top,look.bottom,look.dye?.hat,look.dye?.top,look.dye?.bottom,Boolean(look.hatOff),(look.head||'').length,(look.head||'').slice(-48),(look.backhair||'').length,(look.backhair||'').slice(-48)]);
}

const baked = new Map();     // 열쇠 → {url|null, promise}
const listeners = new Set();
export function onWardrobeBaked(fn) { listeners.add(fn); return ()=>listeners.delete(fn); }

async function bake(look) {
  const canvas=document.createElement('canvas'); canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext('2d'); ctx.imageSmoothingEnabled=false;
  const hatItem=look.hat && !look.hatOff ? wardrobeOutfitById.get(look.hat) : null;
  if (look.backhair && !hatItem?.hidesBackhair) ctx.drawImage(await loadImage(look.backhair),0,0,W,H);
  ctx.drawImage(await loadImage(PRESET),0,0);
  for (const part of ['bottom','top']) {
    const url=wardrobeLayerUrl(look[part],part);
    if (url) dyeLayer(ctx,await loadImage(url),part,look.dye?.[part] || wardrobeOutfitById.get(look[part]).color[part]);
  }
  if (look.head) ctx.drawImage(await loadImage(look.head),0,0,W,H);
  if (hatItem) dyeLayer(ctx,await loadImage(wardrobeLayerUrl(hatItem.id,'hat')),'hat',look.dye?.hat || hatItem.color.hat);
  return canvas.toDataURL('image/png');
}

// 구운 시트 주소. 아직 없으면 굽기 시작하고 null을 돌려준다(다 구우면 onWardrobeBaked로 알린다).
export function lookSheetUrl(look) {
  const key=lookKey(look);
  const hit=baked.get(key);
  if (hit) return hit.url;
  const entry={url:null,promise:null};
  baked.set(key,entry);
  if (baked.size>24) baked.delete(baked.keys().next().value);
  entry.promise=bake(look).then(url=>{ entry.url=url; for (const fn of listeners) { try { fn(key); } catch {} } return url; })
    .catch(()=>{ baked.delete(key); return null; });
  return null;
}

// 뒤뜰 맵의 내 캐릭터: 의상실 차림을 입었으면 구운 시트로 바꾼다.
export function withWardrobeSheet(state,cast) {
  const w=wardrobeState(state);
  if (!cast || !w.on || !yardOpen(state)) return cast;
  const url=lookSheetUrl(w);
  if (!url) return cast;
  const home=yardHome(state);
  return {...cast,sheet:url,player:Boolean(home.mate) || Boolean(home.solo)};
}

export {WARDROBE_PARTS};
