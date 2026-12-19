// 의상실 차림을 192×720 통합 시트 한 장으로 굽는다(브라우저 캔버스).
// 겹치는 순서: 뒷머리 → 맨몸 틀(preset) → 하의 → 상의 → 머리 → 모자.
// 직접 올린 「내 옷」(look.own)이나 본뜬 옷(look.copy = 고정 인물 이름)을 입었으면 맨몸 틀 · 하의 · 상의 대신 그 시트 한 장을 그린다.
// 머리 시트에 맨몸까지 그려 올렸으면(「머리 · 얼굴 + 맨몸」) 맨몸 틀 대신 그 몸을 옷 아래에 그려 인물의 피부색이 보이게 한다.
// 물들이기(색 입히기): 부위 시트의 색 부호 픽셀에서 밝기 단계만 읽고, 고른 색으로 네 단계를 새로 만든다.
//   고른 색은 「기본」 단계에 그대로 칠한다. 아주 어둡거나 밝은 색은 단계 사이 명도 차를 최소 0.12로 지켜 명암이 뭉개지지 않게 한다.
import {WARDROBE_PARTS,wardrobeLayerUrl,wardrobeNpcLayerUrl,wardrobeOutfitById} from '../game/wardrobe-data.js';
import {yardHome,yardOpen} from '../game/yard.js';
import {normalizeLook,wardrobeState} from '../game/wardrobe.js';
import {splitHeadSheet,tintPreset} from './wardrobe-split.js';
import {npcZoneLook,playerZoneLook,zoneMate,zoneOfPlace} from '../game/wardrobe-zones.js';
import {characterAffinities} from '../game/affinity.js';
import {isRomanticStage} from '../game/relationship-value.js';

const mateRomanticCache = new WeakMap();
function isRomanticHousemate(state, mate) {
  if (!state || !mate) return false;
  let byMate = mateRomanticCache.get(state);
  if (byMate && Object.hasOwn(byMate, mate)) return byMate[mate];
  let romantic = false;
  try {
    const rec = characterAffinities(state).get(mate);
    romantic = Boolean(rec && !(rec.score < 0) && isRomanticStage(rec.confirmed || rec.stage));
  } catch { romantic = false; }
  if (!byMate) { byMate = {}; mateRomanticCache.set(state, byMate); }
  byMate[mate] = romantic;
  return romantic;
}

const PRESET = './assets/yard/character/preset.png';
const W = 192, H = 720;
// 부위 시트의 색 부호: 모자 (0,L,L) · 상의 (0,0,L) · 하의 (0,L,0). L은 원본 명암(부위 중앙 밝기 = 204).
// 장식 · 외곽선은 빨강 채널이 0이 아니어서 부호와 섞이지 않고, 그대로 그린다.
const BASE_L = 204;
const isCode = (part,r,g,b)=>r===0 && (part==='hat' ? g===b && g>0 : part==='top' ? g===0 && b>0 : b===0 && g>0);
const images = new Map();
function loadImage(src) {
  if (!images.has(src)) {
    images.set(src,new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(new Error('그림을 불러오지 못했다: '+src.slice(0,80)));
      img.src=src;
    }));
    if (images.size>192) images.delete(images.keys().next().value);
  }
  return images.get(src);
}

// 올린 머리 시트를 머리 층 · 몸 층으로 가른다. 머리만 올린 시트면 body는 null이고 head는 올린 그림 그대로다.
const splits = new Map();
const pixelsOf = img=>{ const c=document.createElement('canvas'); c.width=W; c.height=H; const g=c.getContext('2d'); g.imageSmoothingEnabled=false; g.drawImage(img,0,0,W,H); return g.getImageData(0,0,W,H).data; };
const canvasOf = px=>{ const c=document.createElement('canvas'); c.width=W; c.height=H; c.getContext('2d').putImageData(new ImageData(px,W,H),0,0); return c; };
function splitHead(sheet) {
  if (!splits.has(sheet)) {
    splits.set(sheet,(async ()=>{
      const img=await loadImage(sheet);
      const user=pixelsOf(img), preset=pixelsOf(await loadImage(PRESET));
      const parts=splitHeadSheet(user,preset,W,H);
      if (parts.hasBody) return {head:canvasOf(parts.head),body:canvasOf(parts.body)};
      // 머리만 있는 시트: 맨몸 틀을 그 얼굴의 피부색으로 칠해 몸으로 쓴다(못 찾으면 틀 그대로).
      const tinted=tintPreset(user,preset,W,H);
      return {head:img,body:tinted ? canvasOf(tinted) : null};
    })());
    if (splits.size>6) splits.delete(splits.keys().next().value);
  }
  return splits.get(sheet);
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

// 고른 색을 원본 명암에 입힌다. 중앙 밝기(L=204) 자리에 고른 색이 그대로 칠해지고, 더 밝은 곳은 흰색 쪽, 어두운 곳은 검정 쪽으로 간다.
// 아주 어두운 색은 명도 0.22까지 들어 올려 주름과 그늘이 보이게 한다.
export function dyePixel(hex,L) {
  const [h,s,v]=rgbHsv(hexRgb(hex));
  const r=L/BASE_L, vb=Math.max(v,0.22);
  const vv=Math.min(1,Math.max(0,r<1 ? vb*r : vb+(1-vb)*(r-1)*1.6));
  const ss=Math.min(1,Math.max(0,s*(1+0.15*(1-r))));
  return hsvRgb(h,ss,vv);
}

function tintedLayer(img,part,hex) {
  const c=document.createElement('canvas'); c.width=W; c.height=H;
  const g=c.getContext('2d'); g.drawImage(img,0,0);
  const data=g.getImageData(0,0,W,H), px=data.data;
  const memo=new Map();
  for (let i=0;i<px.length;i+=4) {
    if (!px[i+3] || !isCode(part,px[i],px[i+1],px[i+2])) continue;
    const L=part==='top' ? px[i+2] : px[i+1];
    let rgb=memo.get(L);
    if (!rgb) { rgb=dyePixel(hex,L); memo.set(L,rgb); }
    px[i]=rgb[0]; px[i+1]=rgb[1]; px[i+2]=rgb[2];
  }
  g.putImageData(data,0,0);
  return c;
}

// 방향마다 첫 세 줄(정면부터 옆까지)은 몸 뒤, 나머지 두 줄은 몸 앞에 그린다.
function drawBackLayer(ctx,layer,rearView) {
  const cell=48;
  const height=(rearView ? 2 : 3)*cell;
  for (let y=rearView ? 3*cell : 0;y<H;y+=5*cell) {
    ctx.drawImage(layer,0,y,W,height,0,y,W,height);
  }
}

// 모자를 벗거나 다른 옷으로 갈아입을 때 원래 머리 시트를 다시 쓸 수 있게 복사본에만 적용한다.
function maskedHead(head,mask) {
  const canvas=document.createElement('canvas'); canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext('2d'); ctx.imageSmoothingEnabled=false;
  ctx.drawImage(head,0,0,W,H);
  ctx.globalCompositeOperation='destination-in';
  ctx.drawImage(mask,0,0,W,H);
  return canvas;
}

export function lookKey(look) {
  return JSON.stringify([look.hat,look.top,look.bottom,look.dye?.hat,look.dye?.top,look.dye?.bottom,Boolean(look.hatOff),(look.head||'').length,(look.head||'').slice(-48),(look.backhair||'').length,(look.backhair||'').slice(-48),Boolean(look.own),look.own ? (look.body||'').length : 0,look.own ? (look.body||'').slice(-48) : '',look.copy || '']);
}

const baked = new Map();     // 열쇠 → {url|null, promise}
const listeners = new Set();
export function onWardrobeBaked(fn) { listeners.add(fn); return ()=>listeners.delete(fn); }

async function bake(look,flipped=false) {
  const canvas=document.createElement('canvas'); canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext('2d'); ctx.imageSmoothingEnabled=false;
  const hatItem=look.hat && !look.hatOff ? wardrobeOutfitById.get(look.hat) : null;
  const whole=look.own && look.body ? look.body : look.copy ? wardrobeNpcLayerUrl(look.copy,'body') : '';
  const backId=!whole && wardrobeOutfitById.get(look.bottom)?.backLayer;
  const layer=async (part,asset=part)=>{
    const id=look[part],url=wardrobeLayerUrl(id,asset,flipped);
    if (!url) return null;
    return tintedLayer(await loadImage(url),part,look.dye?.[part] || wardrobeOutfitById.get(id).color[part]);
  };
  const back=backId && await layer('bottom',backId);
  if (back) drawBackLayer(ctx,back,false);
  if (look.backhair && !hatItem?.hidesBackhair) ctx.drawImage(await loadImage(look.backhair),0,0,W,H);
  const mine=look.head ? await splitHead(look.head) : null;
  if (whole) ctx.drawImage(await loadImage(whole),0,0,W,H);
  else {
    ctx.drawImage(mine?.body || await loadImage(PRESET),0,0);
    for (const part of ['bottom','top']) {
      const cloth=await layer(part);
      if (cloth) ctx.drawImage(cloth,0,0);
    }
  }
  // 망토는 머리카락 아래, 화살통은 후드 바깥으로 올라온다.
  if (backId==='cape') drawBackLayer(ctx,back,true);
  if (mine) {
    const mask=hatItem?.headMask && await loadImage(wardrobeLayerUrl(hatItem.id,'mask'));
    ctx.drawImage(mask ? maskedHead(mine.head,mask) : mine.head,0,0,W,H);
  }
  if (hatItem) ctx.drawImage(await layer('hat'),0,0);
  if (backId==='quiver') drawBackLayer(ctx,back,true);
  return canvas.toDataURL('image/png');
}

// 구운 시트 주소. 아직 없으면 굽기 시작하고 null을 돌려준다(다 구우면 onWardrobeBaked로 알린다).
// 좌우가 다른 옷만 두 번째 시트가 필요하다. 머리와 몸은 기존 방향 그대로 두고 표시할 때 함께 뒤집는다.
function bakedLook(look) {
  const key=lookKey(look);
  const hit=baked.get(key);
  if (hit) return hit;
  const entry={url:null,left:null};
  baked.set(key,entry);
  if (baked.size>160) baked.delete(baked.keys().next().value);
  const asymmetric=WARDROBE_PARTS.some(part=>{
    if (part==='hat' ? look.hatOff : look.own || look.copy) return false;
    return wardrobeLayerUrl(look[part],part,true)!==wardrobeLayerUrl(look[part],part);
  });
  Promise.all([bake(look),asymmetric ? bake(look,true) : null]).then(([url,left])=>{
    entry.url=url;
    entry.left=left;
    for (const fn of listeners) { try { fn(key); } catch {} }
  }).catch(error=>{ baked.delete(key); console.warn("의상실 굽기 실패",error); });
  return entry;
}

export function lookSheetUrl(look,flipped=false) {
  const {url,left}=bakedLook(look);
  return flipped && left ? left : url;
}

// 고정 인물에게 입힌 차림: 분리본의 머리 · 뒷머리에 도감 옷을 입혀 굽는다.
export function npcLookFull(name,look) {
  return {...normalizeLook(look),head:wardrobeNpcLayerUrl(name,'head'),backhair:wardrobeNpcLayerUrl(name,'backhair')};
}
export const npcSheetUrl = (name,look)=>lookSheetUrl(npcLookFull(name,look));

// 뒤뜰 · 안채 · 별채 맵에 나올 그림을 정한다. place = 지금 보이는 맵(cat · dog · ranch · lab · wardrobe · annex …).
//   나: 그곳의 차림(안채 · 뒤뜰 · 그 외)이 의상실 차림이면 구운 시트, 통짜 그림이면 그 시트.
//   옷을 갈아입힌 고정 인물: npcSheets(이름 → 구운 시트). 동거인은 곳마다 다른 차림을 따른다.
export function withWardrobeSheet(state,cast,place='') {
  if (!cast || !yardOpen(state)) return cast;
  const w=wardrobeState(state);
  const zone=zoneOfPlace(place);
  let next=cast;
  const mate=zoneMate(state);
  const zonedNames=Object.entries(w.npcZones || {}).filter(([name,zones])=>zones && (zone==='guild' ? Object.hasOwn(zones,'guild') : name===mate)).map(([name])=>name);
  const names=new Set([...Object.keys(w.npcLooks || {}),...zonedNames]);
  if (names.size) {
    const npcSheets={},npcLeftSheets={};
    for (const name of names) {
      const look=npcZoneLook(state,name,zone);
      if (!look) continue;
      const {url,left}=bakedLook(npcLookFull(name,look));
      if (url) npcSheets[name]=url;
      if (left) npcLeftSheets[name]=left;
    }
    if (Object.keys(npcSheets).length) next={...next,npcSheets,...(Object.keys(npcLeftSheets).length ? {npcLeftSheets} : {})};
  }
  const mine=playerZoneLook(state,zone);
  // 굽는 중이면 잠깐 원래 그림(통짜 그림)을 그대로 쓴다.
  const bakedMine=mine.on ? bakedLook(mine) : null;
  const sheet=mine.on ? bakedMine.url || cast.sheet || null : mine.fullSrc || null;
  if (bakedMine?.left) next={...next,leftSheet:bakedMine.left};
  const home=yardHome(state);
  const romantic=isRomanticHousemate(state,home.mate);
  return {...next,sheet,player:Boolean(sheet) && (Boolean(home.mate) || Boolean(home.solo)),romantic};
}

export {WARDROBE_PARTS};
