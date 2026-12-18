// 48픽셀 셀에서 작업한다. 좌표는 대기 첫 칸을 원점으로 보정한 값이다.
import assert from 'node:assert/strict'
export const W=48,EDGE=0x2f2522,blank=()=>new Uint32Array(W*W)
export const at=(x,y)=>y*W+x
const poses=Array.from({length:60},(_,i)=>[i>>2,i%4])
const start=[34,35,35,34,34]
export function cut(data,r,c,w=192){
 const a=blank()
 for(let y=0;y<W;y++)for(let x=0;x<W;x++){
  const i=((W*r+y)*w+c*W+x)*4
  assert(data[i+3]===0||data[i+3]===255)
  if(data[i+3])a[at(x,y)]=data.readUIntBE(i,3)
 }
 return a
}
export function put(data,a,r,c,w=192){
 for(let i=0;i<a.length;i++)if(a[i])data.writeUInt32BE(a[i]*256+255,((r*W+Math.floor(i/W))*w+c*W+i%W)*4)
}
export function shift(a,x,y){
 const b=blank()
 for(let j=0;j<a.length/W;j++){
  if(j+y<0||j+y>=48)continue
  const l=48*j+Math.max(-x,0),r=48*j+48-Math.max(x,0)
  b.set(a.subarray(l,r),l+48*y+x)
 }
 return b
}
export function measure(body){
 const counts=[[0,0,14,0],[0,1,11,1],[0,0,7,0],[0,0,15,0],[0,0,10,0],
 [0,24,0,24],[0,33,3,26],[0,19,0,16],[38,60,39,59],[0,31,0,31],
 [0,15,18,19],[1,7,20,7],[0,18,37,18],[0,12,40,12],[0,21,24,22]]
 const p=[]
 for(const [r,c] of poses){
  const f=r%5,a=Math.floor(r/5),src=cut(body,f,0),tpl=cut(body,r,c)
  function errors(dx,dy,lo,hi){
   const copy=shift(src,dx,dy)
   let count=0
   for(let i=Math.max(0,lo+dy)*48;i<Math.min(48,hi+dy)*48;i++)if(tpl[i]!==copy[i])count++
   return count
  }
  let hx,hy,best=Infinity
  for(let u=-2;u<=2;u++)for(let v=-2;v<=3;v++){
   const e=errors(u,v,0,start[f])
   if(e<best){best=e;hx=u;hy=v}
  }
  let dy=hy
  if(a===0)dy=[-1,0,1,2].sort((l,r)=>errors(hx,l,start[f],48)-errors(hx,r,start[f],48))[0]
  const expected=a===0?[0,[0,1,2,0][c]]:a===1?[f===1?-1:0,c%2?-1:0]:[f>=1&&f<=3&&c===2?1:0,c?1:0]
  const delta=errors(hx,dy,start[f],42)
  assert.deepEqual([hx,hy,dy,delta],[...expected,hy-Number(!a&&c===2),counts[r][c]],'template '+r+'.'+c)
  p.push({r,c,a,f,dx:hx,dy,hy,delta,faceError:best,tpl,base:src,rel:shift(tpl,-hx,-dy)})
 }
 return p
}
const cloth=n=>n&&n!==EDGE
const skin=cloth
const adjacent=(a,i)=>cloth(a[i-1])||cloth(a[i+1])||cloth(a[i-48])||cloth(a[i+48])
export function outline(input,tpl){
 const raw=input.map(v=>v===EDGE?0:v),b=raw.slice()
 for(let i=1;i<b.length-1;i++)if(!b[i]&&(!tpl||!skin(tpl[i]))&&adjacent(raw,i))b[i]=EDGE
 return b
}
// 다리가 벌어지는 칸은 두 발의 윤곽을 따로 따라간다. 값의 십의 자리 이상은 왼쪽 x,
// 일의 자리는 그 높이의 다리 폭이다. 첫 행은 몸통 기준 y=43, 마지막 행은 발바닥이다.
const step={
 '5.1':[[212,212,212,212],[243,243,243,244,244]],
 '5.3':[[252,252,252,252],[213,213,213,204,204]],
 '6.1':[[263,254,263,271],[212,212,212,212,212]],
 '6.3':[[233,234,244,253,261]],
 '7.1':[[233,233,233,243,252,253]],
 '7.3':[[251,242,243,253,261],[222,212,203,202,192,193]],
 '8.1':[[193,192,192,202]],
 '8.3':[[233,233,232,232,242]],
 '9.0':[[212,212,212,212,212],[252,252,252,252,252]],
 '9.2':[[212,212,212,212,212],[252,252,252,252,252]],
 '9.1':[[252,252,252,252],[213,213,213,213,213]],
 '9.3':[[212,212,212,212],[243,243,243,243,243]],
 '11.2':[[251,251,252],[222,213,203,213]],
 '12.2':[[251,251,252],[223,213,212,222]],
 '13.2':[[221,212,221],[243,242,242,252]]
}
const key=p=>p.r+'.'+p.c
const places=(n)=>[Math.floor(n/10),n%10]
const write=(out,x,y,seq)=>{if(y>=0&&y<out.length/48)out.set(seq,at(x,y))}
// 손목과 소맷부리 이동. 양쪽 팔 모두 몸통 좌표를 사용한다.
// [dx,dy,손의 첫 줄,이후 각 줄의 시작 x와 폭]이다. 가려진 팔은 false로 표시한다.
const swing={
 '5.1':[[1,1,42,182,182],[-1,-1,41,281]],
 '5.3':[[1,-1,41,191],[-1,1,42,282,282]],
 '6.1':[[1,1,42,203,214],false],
 '6.3':[[0,-1,40,192,192],[1,0,40,282,282]],
 '7.1':[[-1,0,41,193,192],[1,0,41,272]],
 '7.3':[[1,1,42,213,222],false],
 '8.1':[false,[-2,0,42,263,272]],
 '8.3':[[2,1,41,193,192],false],
 '9.1':[false,[-1,1,42,273,273]],
 '9.3':[[1,1,42,183,192],false],
 '10.1':[null,[-1,-1,40,273,273,282]],
 '10.2':[null,[-1,-1,40,273,273,273]],
 '10.3':[null,[-1,-1,40,272,273,282]],
 '11.1':[[0,0,41,193,193],null],
 '11.2':[[4,-1,40,243,243,243],[-1,-1,40,281,281]],
 '11.3':[[0,0,41,193,193],null],
 '12.1':[[2,0,41,222,222],null],
 '12.2':[[5,-2,39,272,272,262],false],
 '12.3':[[2,0,41,222,222],null],
 '13.1':[null,[1,-2,39,292,292]],
 '13.2':[[1,0,40,182],[0,-3,38,282,273]],
 '13.3':[null,[1,-2,39,292,292]],
 '14.1':[[1,-1,40,182,182],null],
 '14.2':[[1,-2,40,192],null],
 '14.3':[[1,-1,40,182,182],null]
}



// 서 있을 때의 손과 움직인 손 모두 하의 위로 드러나게 한다.
const hands=[
 [[42,172],[42,292]],[[42,192],null],[[42,201],null],
 [[41,172],[43,292]],[[42,172],[42,292]]
]
function palmsOf(p){
 const palms=new Set()
 const pair=swing[key(p)]
 for(const side of [0,1]){
  const move=pair?.[side]
  const hand=move==null?hands[p.f][side]:move&&move.slice(2)
  if(!hand)continue
  const [start,...rows]=hand
  for(const [j,k] of rows.entries()){
   const [x,w]=places(k)
   for(let u=x;u<x+w;u++)if(skin(p.rel[at(u,start+j)]))palms.add(at(u,start+j))
  }
 }
 return palms
}
function match(str,w){
 return Array.from({length:w},(_,i)=>str[Math.floor(str.length*(i+.5)/w)]).join('')
}
// 발끝 → 신발 윗부분 → 종아리. 짧은 치마와 반바지의 무릎 한 줄은 드러난다.
const soles={
 B1:['ZKKZ','KLK','mmm'],B5:['ZKKZ','KLK','nN'],
 B10:['ZZZ','KLK','GKR'],B11:['ZKKZ','mms','mls'],
 B12:['KLK','KLK','K'],B14:['ZKK','gKK','WW']
}
function legs(p,code,b,ink,palms){
 const runs=step[key(p)],squash=p.dy===1
 const hem={B1:42,B5:42,B10:42,B11:42,B12:46,B14:44}[code]
 const end=hem-Number(squash&&hem>42)
 if(squash){
  // 무릎을 굽힐 때 신발이 셀 아래로 잘리지 않도록 한 줄 줄인다.
  const seam=hem>42?41:code==='B10'?46:44
  b.copyWithin(48*seam,48*(seam+1))
  b.fill(0,48*47)
 }
 if(runs){
  b.fill(0,at(0,end+1))
  if(p.a===1&&p.c%2&&hem>42){
   const sway=p.c===1?-1:1
   for(let y=end-1;y<=end;y++){
    const row=b.slice(y*48,(y+1)*48)
    b.fill(0,48*y,48*(y+1))
    b.set(row,y*48+sway)
   }
  }
  for(const run of runs)for(const [j,pos] of run.entries()){
   const y=43+j,[x,w]=places(pos),height=run.length-j-1
   if(y<=end||y>47-p.dy)continue
   let l=x,width=w,pattern=soles[code][Math.min(2,height)]
   if(height===0){
    if(w===1){l--;width++}
    if(width<=2){l-=p.f>2?1:0;width++}
   }else if(height===1){
    const [next,nw]=places(run[j+1])
    l=Math.min(x,next);width=Math.max(x+w,next+nw)-l
    if(width<3){width=3;if(p.f>2)l--}
   }else if(code==='B1'||code==='B11'){
    if(width<3){l-=Number(x<=22);width++}
    const near=x<24
    pattern=code==='B11'?(near?'mls':'slm'):(near?'mms':'smm')
   }else if(code==='B5'||code==='B10'){
    if(y===43&&height>2)continue
    if(code==='B10'&&height>2)pattern='KL'
   }
   // 오른쪽 앞을 향해 손을 내미는 순간에는 뒤쪽 바지의 첫 줄이 손에 가린다.
   if(key(p)==='6.1'&&j===0&&x===21)continue
   write(b,l,y,ink(match(pattern,width)))
  }
 }
 for(const i of palms)b[i]=0
 if(swing[key(p)]||runs)for(let y=40;y<=42;y++)for(let x=20;x<=27;x++){
  const i=at(x,y)
  if(!b[i]&&!palms.has(i)&&skin(p.rel[i]))b[i]=ink('m')[0]
 }
}

const limits=[[20,27],[21,27],[22,27],[19,28],[20,27]]
// 소매 천, 그늘, 손목 순. T8과 T10의 흰 천은 염색되는 몸판과 구별한다.
const arms={
 T1:['m','s','mms'],T3:['m','d','umu'],T8:['W','Q','WWQ'],
 T10:['W','Q','mmd'],T11:['m','s','mms'],T12:['m','d','mmd'],T14:['m','v','Rgr']
}
function sleeves(p,code,top,ink,palms){
 const pair=swing[key(p)]
 if(!pair)return
 const f=p.f,src=top.slice()
 const [main,shadow,cuff]=arms[code]
 const fill=ink(main)[0],shade=ink(shadow)[0]
 const [left,right]=limits[f]
 for(const side of [1,0]){
  const move=pair[side]
  if(move==null)continue
  const [ax,ay,handY,...rows]=move||[0,0,42]
  const reach=p.a===2 && p.c===2 && !side && (f===1||f===2)
  const low=side?right:14,high=side?33:left
  const stop=41+(f===3?(side?1:-1):0)
  const begin=Math.min(stop,38)
  if(move&&ax===0&&ay===0)continue
  for(let y=begin;y<=stop+1;y++)for(let x=low;x<=high;x++){
   const i=at(x,y)
   if(src[i] && (y<=stop||x<=19||x>=28))top[i]=0
  }
  if(!move)continue
  if(reach){
   const y0=f===2?37:38,ex=f===2?26:24
   if(f===2)for(let y=37;y<=40;y++)for(let x=19;x<=22;x++){
    if(!skin(p.rel[at(x,y)]))top[at(x,y)]=0
   }
   for(let y=y0;y<=y0+2;y++){
    const x0=f===1?20:21+Number(y>37)
    for(let x=x0;x<=ex;x++){
     const i=at(x,y)
     top[i]=x===ex?ink(cuff[y-y0])[0]:y===y0+2?shade:fill
    }
   }
   continue
  }
  for(let y=begin;y<=stop;y++){
   const ratio=(y-begin+1)/(stop-begin+1)
   const dx=Math.round(ax*ratio),dy=Math.round(ay*ratio)
   for(let x=low;x<=high;x++){
    const i=at(x,y)
    if(!src[i])continue
    const u=x+dx,v=y+dy
    if(v<36||v>43)continue
    if(side&&f===1&&u>=28&&v>=41&&!skin(p.rel[at(u,v)]))continue
    if(!side&&(f===0||f===4)&&u>21||side&&(f===0||f===4)&&u<26)continue
    if(y===stop&&v>=handY)continue
    top[at(u,v)]=src[i]
    if(dy>0&&!top[at(u,v-1)])top[at(u,v-1)]=fill
   }
  }

  if(stop+ay>=handY||Math.abs(ay)>1){
   const [x,len]=places(rows[0])
   for(let u=x;u<x+len;u++){
    const i=at(u,handY-1)
    if(skin(p.rel[i]))top[i]=ink(match(cuff,len)[u-x])[0]
   }
  }
 }
 for(const i of palms)top[i]=0
 // 굽힌 팔 안쪽과 어깨선은 몸에 붙도록 한다. 허리 아래는 하의가 맡는다.
 for(let y=36;y<=42;y++)for(let x=15;x<=32;x++){
  const i=at(x,y)
  if(!skin(p.rel[i])||top[i]||palms.has(i))continue
  if(y>=40&&x>=20&&x<=27)continue
  if(y>=40&&!src[i]&&skin(p.base[i])&&pair[+(x>=24)]==null)continue
  top[i]=y>=40?shade:fill
 }
}

export function animate(p,code,part,ref,def){
 if(part==='hat')return shift(ref,p.dx,p.hy)
 const fixed=!swing[key(p)]&&!step[key(p)]&&!(part==='bottom'&&p.dy===1)
 if(fixed)return shift(ref,p.dx,p.dy)
 const raw=new Uint32Array(48*50)
 raw.set(ref.map(v=>v===EDGE?0:v))
 const ink=s=>Array.from(s,c=>{
  const v=def.colors[c]
  assert(v!==undefined,code+' '+c)
  return typeof v==='number'?v*(part==='top'?1:256):parseInt(v.slice(1),16)
 })
 const palms=palmsOf(p)
 if(part==='top')sleeves(p,code,raw,ink,palms)
 else legs(p,code,raw,ink,palms)
 const result=outline(shift(raw,p.dx,p.dy),p.tpl)
 // 몸이 내려오면 주름치마 뒤쪽 구두와 손끝 사이에 한 칸만 비게 된다.
 if(code==='B5'&&p.f===3&&p.dy===1&&!step[key(p)])result[at(28+p.dx,44+p.dy)]=EDGE
 for(const i of palms)assert.equal(result[i+p.dx+48*p.dy],0,code+' palm '+key(p)+' '+i)
 return result
}
