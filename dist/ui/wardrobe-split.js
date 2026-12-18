// 「머리 · 얼굴 + 맨몸」 시트 한 장을 머리 층과 몸 층으로 가른다(순수 계산 · 캔버스를 쓰지 않는다).
//   몸 층  = 맨몸 틀의 목 아래 자리에 놓인 피부(와 그 외곽선). 옷 아래에 그린다 → 반바지 · 민소매에서 그 인물의 피부색이 보인다.
//   머리 층 = 나머지 전부(머리 · 얼굴, 몸 위로 내려온 앞머리 · 옆머리). 옷 위에 그린다.
// 목 아래에 그림이 거의 없으면 머리만 올린 시트로 보고 가르지 않는다(hasBody:false → 맨몸 틀을 그대로 쓴다).
// 피부색은 정면 · 정면 비스듬 칸에서 배운다(뒤쪽 칸은 긴 머리가 등을 덮어 머리색이 더 많을 수 있다).
const CELL = 48;
const HEAD_ROWS = 11;                 // 맨몸 틀의 머리는 어느 칸이나 11줄이고, 그 아래가 목이다
const PRESET_OUTLINE = 0x2f2522;      // 맨몸 틀 외곽선
const BODY_COVER_MIN = 0.6;           // 목 아래 자리의 이만큼이 차 있어야 몸이 있는 시트로 본다
const SKIN_SHARE_MIN = 0.25;          // 정면 칸 몸 자리의 이만큼을 차지하는 색도 피부로 본다
const rgb = (px,i)=>(px[i]<<16)|(px[i+1]<<8)|px[i+2];

export function splitHeadSheet(user,preset,W=192,H=720) {
  const size=W*H;
  const mask=new Uint8Array(size);    // 1 = 맨몸 틀의 목 아래 자리
  const front=new Uint8Array(size);   // 1 = 피부색을 배우는 칸(정면 · 정면 비스듬)
  let maskCount=0, covered=0;
  for (let cy=0;cy<H;cy+=CELL) for (let cx=0;cx<W;cx+=CELL) {
    let top=-1;
    for (let y=cy;y<cy+CELL && top<0;y++) for (let x=cx;x<cx+CELL;x++) if (preset[(y*W+x)*4+3]) { top=y; break; }
    if (top<0) continue;
    const learn=(cy/CELL)%5<2 ? 1 : 0;
    for (let y=top+HEAD_ROWS;y<cy+CELL;y++) for (let x=cx;x<cx+CELL;x++) {
      const p=y*W+x;
      if (!preset[p*4+3]) continue;
      mask[p]=1; front[p]=learn; maskCount++;
      if (user[p*4+3]) covered++;
    }
  }
  if (!maskCount || covered/maskCount<BODY_COVER_MIN) return {hasBody:false,head:null,body:null};

  // 맨몸 틀의 색마다(외곽선 · 살 · 그늘) 올린 시트에서 가장 흔한 색을 찾는다.
  const votes=new Map();              // 틀 색 → (올린 색 → 수)
  const share=new Map(); let fill=0;  // 외곽선이 아닌 자리의 올린 색 → 수
  for (let p=0;p<size;p++) {
    if (!mask[p] || !front[p] || !user[p*4+3]) continue;
    const pc=rgb(preset,p*4), uc=rgb(user,p*4);
    let m=votes.get(pc); if (!m) votes.set(pc,m=new Map());
    m.set(uc,(m.get(uc) || 0)+1);
    if (pc!==PRESET_OUTLINE) { share.set(uc,(share.get(uc) || 0)+1); fill++; }
  }
  const best=m=>{ let pick=-1,n=0; for (const [c,k] of m || []) if (k>n) { n=k; pick=c; } return pick; };
  const outline=best(votes.get(PRESET_OUTLINE));
  const skin=new Set();
  for (const [pc,m] of votes) if (pc!==PRESET_OUTLINE) skin.add(best(m));
  for (const [uc,k] of share) if (fill && k/fill>=SKIN_SHARE_MIN) skin.add(uc);
  skin.delete(outline); skin.delete(-1);

  // 1 = 몸, 2 = 머리, 3 = 외곽선(둘째 훑기에서 정한다)
  const kind=new Uint8Array(size);
  for (let p=0;p<size;p++) {
    if (!user[p*4+3]) continue;
    if (!mask[p]) { kind[p]=2; continue; }
    const uc=rgb(user,p*4);
    kind[p]=skin.has(uc) ? 1 : uc===outline ? 3 : 2;
  }
  // 외곽선: 틀의 외곽선 자리면 몸의 선이다. 그 밖의 자리에서 머리카락(외곽선색이 아닌 머리 층)에 붙어 있으면 머리카락의 선이다.
  const hair=p=>kind[p]===2 && rgb(user,p*4)!==outline;
  const out=new Uint8Array(size);
  for (let p=0;p<size;p++) {
    if (kind[p]!==3) { out[p]=kind[p]; continue; }
    if (rgb(preset,p*4)===PRESET_OUTLINE) { out[p]=1; continue; }
    const x=p%W, y=(p-x)/W;
    out[p]=(x>0 && hair(p-1)) || (x<W-1 && hair(p+1)) || (y>0 && hair(p-W)) || (y<H-1 && hair(p+W)) ? 2 : 1;
  }
  const head=new Uint8ClampedArray(size*4), body=new Uint8ClampedArray(size*4);
  for (let p=0;p<size;p++) {
    if (!out[p]) continue;
    const to=out[p]===1 ? body : head, i=p*4;
    to[i]=user[i]; to[i+1]=user[i+1]; to[i+2]=user[i+2]; to[i+3]=user[i+3];
  }
  return {hasBody:true,head,body};
}

// 머리만 있는 시트(고정 인물의 분리본 · 머리만 올린 내 시트)에 맞춰 맨몸 틀을 그 얼굴의 피부색으로 다시 칠한다.
// 피부색은 정면 칸의 얼굴 자리(머리 11줄 가운데 아래 6줄, 틀의 살색 자리)에서 가장 흔한 색이다. 못 찾으면 null(맨몸 틀 그대로).
const PRESET_BASE = 0xfaf3e8, FACE_FROM = 5, SKIN_MAJOR_MIN = 0.3;
export function tintPreset(user,preset,W=192,H=720) {
  const votes=new Map(); let seen=0;
  for (let cy=0;cy<H;cy+=CELL) {
    if ((cy/CELL)%5!==0) continue;                    // 정면 줄만
    for (let cx=0;cx<W;cx+=CELL) {
      let top=-1;
      for (let y=cy;y<cy+CELL && top<0;y++) for (let x=cx;x<cx+CELL;x++) if (preset[(y*W+x)*4+3]) { top=y; break; }
      if (top<0) continue;
      for (let y=top+FACE_FROM;y<top+HEAD_ROWS;y++) for (let x=cx;x<cx+CELL;x++) {
        const i=(y*W+x)*4;
        if (!preset[i+3] || rgb(preset,i)!==PRESET_BASE || !user[i+3]) continue;
        const uc=rgb(user,i);
        votes.set(uc,(votes.get(uc) || 0)+1); seen++;
      }
    }
  }
  let skin=-1, n=0;
  for (const [c,k] of votes) if (k>n) { n=k; skin=c; }
  if (skin<0 || n/seen<SKIN_MAJOR_MIN) return null;
  const sr=skin>>16, sg=(skin>>8)&255, sb=skin&255;
  if (sr+sg+sb<180) return null;                      // 외곽선처럼 어두운 색을 피부로 잡았으면 쓰지 않는다
  const out=new Uint8ClampedArray(W*H*4);
  for (let i=0;i<out.length;i+=4) {
    if (!preset[i+3]) continue;
    const pc=rgb(preset,i);
    if (pc===PRESET_OUTLINE) { out[i]=preset[i]; out[i+1]=preset[i+1]; out[i+2]=preset[i+2]; }
    else { out[i]=sr*preset[i]/250; out[i+1]=sg*preset[i+1]/243; out[i+2]=sb*preset[i+2]/232; }   // 틀의 살색 대비 밝기 비율을 그대로 옮긴다(그늘 · 볼)
    out[i+3]=preset[i+3];
  }
  return out;
}
