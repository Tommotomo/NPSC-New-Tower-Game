import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
export async function review({directory,sharp,models,times,faces}){
 const acts=['대기','걷기','손질']
 const bg='#252832',white='#fbf6eb',gold='#ffcd81',muted='#c8cbd5',panel='#6e6e78'
 const text=(x,y,t,size=17,color=white,anchor='middle')=>'<text x="'+x+'" y="'+y+'" font-family="Malgun Gothic, sans-serif" font-weight="700" text-anchor="'+anchor+'" fill="'+color+'" font-size="'+size+'">'+t+'</text>'
 const rect=(x,y,w,h,c=panel)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>'
 // 글자 가장자리의 중간색만 고정한다. 도트와 배경은 팔레트에서 원래 RGB 값을 유지한다.
 const labelPalette=new Map()
 const parse=s=>s.slice(1).match(/../g).map(v=>parseInt(v,16))
 const ramps=[white,gold,muted].flatMap(col=>Array.from({length:14},(_,j)=>parse(bg).map((x,k)=>Math.round(x+(parse(col)[k]-x)*j/13))))
 const layout=async(w,h,content)=>{
  const pixels=await sharp(Buffer.from('<svg width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg">'+rect(0,0,w,h,bg)+content+'</svg>')).ensureAlpha().raw().toBuffer()
  const a=new Uint32Array(pixels.buffer,pixels.byteOffset,pixels.length/4)
  const flat=[panel,bg].map(c=>Buffer.from([...parse(c),255]).readUInt32LE(0))
  for(let i=0;i<a.length;i++){
   const key=a[i]
   if(key===flat[0]||key===flat[1])continue
   if(!labelPalette.has(key)){
    let score=Infinity,chosen
    for(const rgb of ramps){
     const dist=rgb.reduce((s,v,j)=>s+(v-pixels[4*i+j])**2,0)
     if(dist<score){score=dist;chosen=rgb}
    }
    labelPalette.set(key,Buffer.from([...chosen,255]).readUInt32LE(0))
   }
   a[i]=labelPalette.get(key)
  }
  return pixels
 }
 const put=(dst,W,buf,x,y,r,c,s=5,box=[8,10,32,38],flip=false)=>{
  const [x0,y0,w,h]=box
   for(let oy=0;oy<48;oy++)for(let ox=0;ox<48;ox++){
    if(oy>=y0&&oy<y0+h&&ox>=x0&&ox<x0+w)continue
    assert(!buf[((r*48+oy)*192+c*48+(flip?47-ox:ox))*4+3],'GIF clipping '+[r,c,ox,oy])
   }
  assert(x>=0&&y>=0&&x+w*s<=W&&y+h*s<=dst.length/W/4)
  for(let j=0;j<h;j++)for(let k=0;k<w;k++){
   const src=4*((r*48+j+y0)*192+c*48+(flip?47-x0-k:x0+k))
   if(!buf[src+3])continue

   const start=(W*(y+j*s)+x+k*s)*4
   for(let t=0;t<s;t++)dst.fill(buf.subarray(src,src+4),start+t*W*4,start+t*W*4+4*s)
  }
 }
 const proofGif=async(name,frames,w,h,delay)=>{
  const path=join(directory,name+'.gif')
  const out=await sharp(Buffer.concat(frames),{raw:{width:w,height:h*frames.length,channels:4,pageHeight:h}})
    .gif({delay,loop:0,dither:0,effort:4,keepDuplicateFrames:true,interFrameMaxError:0,interPaletteMaxError:0}).toBuffer()
  const im=sharp(out,{animated:true}),meta=await im.metadata()
  assert.equal(meta.pages,frames.length,name+' frames')
  assert.equal(meta.pageHeight,h);assert.equal(meta.width,w);assert.equal(meta.loop,0);assert.deepEqual(meta.delay,delay)
  const decoded=await im.ensureAlpha().raw().toBuffer()
  assert.equal(decoded.length,frames.length*w*h*4)
  let max=0
  for(let j=0;j<frames.length;j++){
   const ref=frames[j],base=j*w*h*4
   for(let p=0;p<ref.length;p+=4){
    if(decoded[base+p+3]!==255)throw Error('GIF transparency')
    max=Math.max(max,Math.abs(ref[p]-decoded[base+p]),Math.abs(ref[p+1]-decoded[base+p+1]),Math.abs(ref[p+2]-decoded[base+p+2]))
   }
  }
  assert.equal(max,0,'GIF 재생 색상 '+name)
  writeFileSync(path,out)
  console.log(name,meta.pages,'GIF frames',Math.round(out.length/1024)+'KB','max color difference',max)
 }

 const delays=times.flat()
 for(const {name,title,tag,out} of models) {
  const w=1400,h=510
  let art=text(20,36,title,22,white,'start')+text(700,36,tag,17,muted)
  for(let i=0;i<8;i++)art+=text(176+i*160,68,faces[i].label,15,muted)
  for(let j=0;j<2;j++){
   const bandY=78+j*208
   art+=rect(96,bandY,1280,204)+text(48,bandY+95,j?'편도아':'하늘',18)
  }
  const frames=[]
  for(let t=0;t<12;t++){
   const a=t>>2,c=t%4
   const page=await layout(w,h,art+text(w-20,36,acts[a],19,gold,'end'))
   for(const [i,{face,flip}] of faces.entries()){
    const r=a*5+face
    for(const [j,who] of ['sky','doa'].entries()){
     const sheet=out[+flip][who]
     put(page,w,sheet,96+i*160,78+j*208,r,c,5,[8,8,32,40],flip)
    }
   }
   frames.push(page)
  }
  await proofGif(name,frames,w,h,delays)
 }

 const w=1284,h=464,frames=[]
 const captions=['기본 흰 셔츠','슬림 반목 니트','정장 조끼','코르셋 블라우스','숏팬츠와 롱부츠','베레모와 크라바트','백 리본과 재킷','레이스업 셔츠']
 let header=text(24,37,'기본 코디',24,white,'start')+text(160,37,'모자 2종   ·   상의 7종   ·   하의 6종',17,muted,'start')
 for(const [i,item] of models.entries()){
  const x=82+i*148
  header+=text(x+74,71,captions[i],15,gold)+text(x+74,94,item.tag,12,muted)
  for(let j=0;j<2;j++)header+=rect(x+2,107+j*175,144,171)
 }
 header+=text(41,201,'하늘',17)+text(41,376,'편도아',17)
 for(let t=0;t<12;t++){
  const a=t>>2,face=[0,3,2][a]
  const page=await layout(w,h,header+text(w-26,37,acts[a],19,gold,'end'))
  for(const [i,item] of models.entries())for(const [j,who] of ['sky','doa'].entries()){
   put(page,w,item.out[0][who],92+i*148,113+j*175,a*5+face,t%4,4,[8,8,32,40])
  }
  frames.push(page)
 }
 await proofGif('overview',frames,w,h,delays)
}
