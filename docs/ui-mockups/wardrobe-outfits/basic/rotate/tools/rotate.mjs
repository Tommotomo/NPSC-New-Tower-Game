// Run from NPSC-New-Tower-Game. Generates only the static eight-view turnarounds.
// node docs/ui-mockups/wardrobe-outfits/basic/rotate/tools/rotate.mjs wildflower-apron [template.png]
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,resolve,join} from 'node:path';
import {homedir} from 'node:os';
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const here=dirname(fileURLToPath(import.meta.url)),base=resolve(here,'..');
const sharp=createRequire(resolve('package.json'))('sharp');
const id=process.argv[2]??'wildflower-apron';
assert.match(id,/^[a-z0-9-]+$/);
const def=JSON.parse(readFileSync(join(here,id+'.json'),'utf8'));
const tpl=process.argv[3]||join(homedir(),'Downloads',"Eris Esra's Character Template 4.2",'16x32','16x32 Rotate-Sheet.png');
const fileHash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const moduleFrom=path=>import(pathToFileURL(resolve(path)).href);
const {dyePixel}=await moduleFrom('dist/ui/wardrobe-render.js');
const {WARDROBE_NPC_HEADS}=await moduleFrom('dist/game/wardrobe-data.js');
const {tintPreset,splitHeadSheet}=await moduleFrom('dist/ui/wardrobe-split.js');
const {WARDROBE_DIRS:dirs}=await moduleFrom('dist/ui/wardrobe.js');
// The candidate list is kept separate from the live wardrobe until approval.
assert.equal(def.id,id);
const number=String(def.number).padStart(2,'0');
const outfit={name:def.title,hidesBackhair:def.hidesBackhair??false};
const models=['하늘','편도아'].map(name=>({name,key:WARDROBE_NPC_HEADS[name].id}));
const w=384,h=48,N=w*h,parts=['bottom','top'];
const hasHat=Boolean(def.hat);
assert.equal(hasHat,Boolean(def.dye.hat),'headwear mask and palette');
if(hasHat)parts.push('hat');
// A complete alternate outfit can also replace the top and omit the headwear.
const alt=def.alternate??def.altBottom, altHat=def.altHat;
assert(!(def.alternate&&def.altBottom));
// A bare head still needs a complete turnaround, with just the two garment layers.
const hats=[{key:hasHat?'hat':null,label:def.hatLabel||'수건',suffix:''}];
if(altHat){
 assert(hasHat);
 assert.match(altHat.id,/^[a-z0-9-]+$/);
 assert.notEqual(altHat.id,alt?.id);
 parts.push(altHat.id+'.hat');
 hats.push({key:altHat.id+'.hat',label:altHat.label,suffix:'.'+altHat.id});
}
// The back piece is dyed with the lower garment and has its own depth at each view.
assert(!(def.cape && def.quiver));
const backKey=def.quiver?'quiver':def.cape?'cape':null;
if(backKey)parts.push(backKey);
const partName=key=>key===backKey?'bottom':key.split('.').at(-1);
if(alt){
 assert.match(alt.id,/^[a-z0-9-]+$/);
 assert(alt.models.length && alt.models.every(k=>models.some(m=>m.key===k)));
 parts.push(alt.id+'.bottom');
 if(alt.top)parts.push(alt.id+'.top');
 for(const model of models){
   const useAlt=alt.models.includes(model.key);
   model.bottom=useAlt?alt.label:def.bottomLabel;
   if(alt.top)model.top=useAlt?alt.topLabel:def.topLabel;
   if(useAlt && alt.withoutHat)model.withoutHat=true;
 }
}
const pref=join(base,'review',id),out=join(base,'outfits',id);
for(const folder of ['review','outfits'])mkdirSync(join(base,folder),{recursive:true});
const hashes={},loads=new Map();
async function load(f,width,height){
 const key=f===tpl?'16x32 Rotate-Sheet.png':f;
 hashes[key]=fileHash(f);loads.set(key,f);
 const {data,info}=await sharp(f).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert.equal(info.width,width);assert.equal(info.height,height);assert.equal(info.channels,4);
 for(let i=3;i<data.length;i+=4)assert([0,255].includes(data[i]),'unexpected alpha '+key);
 return data;
}
const body=await load(tpl,384,48),preset=await load('dist/assets/yard/character/preset.png',192,720);
const rgb=hex=>parseInt(hex.replace('#',''),16);
const edge=0x2f2522;
const colorAt=(im,i)=>im[i*4+3]?im.readUIntBE(i*4,3):null;
function put(im,i,c){if(c!==null){im.writeUIntBE(c,i*4,3);im[4*i+3]=255}}
const image=()=>Buffer.alloc(4*N);
function mapViews(im){
 const row=image();
 dirs.forEach(({face,flip},j)=>{
   for(let y=0;y<48;y++)for(let x=0;x<48;x++)put(row,y*w+j*48+x,colorAt(im,(48*face+y)*192+(flip?47-x:x)));
 });
 return row;
}
const standard=mapViews(preset);
for(let i=0;i<N;i++)assert.equal(colorAt(standard,i),colorAt(body,i),'template registration');
function rgba(img,width=w,height=h){return sharp(img,{raw:{width,height,channels:4}})}
async function save(file,im,width=w,height=h){
 await rgba(im,width,height).png({compressionLevel:9}).toFile(file);
 const raw=await sharp(file).ensureAlpha().raw().toBuffer();assert.deepEqual(raw,im);
}
const idx=(d,x,y)=>y*w+d*48+x;
const dirs4=[-1,1,-w,w];
function design(key) {
 const part=partName(key), recipe=key===backKey||key===part?def:part==='hat'?altHat:alt;
 // One-sided hair ornaments can disappear behind the head in the opposite views.
 const occluded=part==='hat' ? recipe.occludedViews??[] : [];
 assert(occluded.length<dirs.length && occluded.every(j=>Number.isInteger(j)&&j>=0&&j<dirs.length));
 // Asymmetric pieces can provide eight screen-space views instead of five mirrored poses.
 const views=recipe[key===backKey?key:part],direct=views.length===dirs.length;
 // Narrow hairbands include their own dyeable edge so that they can taper to one pixel.
 const autoOutline=part!=='hat'||!recipe.manualHatOutline;
 assert(direct||views.length===5,'view count for '+key);

 const layer=new Array(N).fill('.');
 for (const [j,{face,flip}] of dirs.entries()) {
   if(occluded.includes(j))continue;
   const pose=direct?j:face;
   const draw=(x,y,s)=>{
     for(let k=0;k<s.length;k++){
       const v=s[k];if(v==='.')continue;
       assert(x+k>0&&x+k<47&&y>=0&&y<=47);
       assert(Object.hasOwn(def.colors,v),'bad key '+v);
       const i=idx(j,flip&&!direct?47-x-k:x+k,y);
       assert.equal(layer[i],'.',key+' face '+face+' overlap at '+(x+k)+','+y);layer[i]=v;
     }
   };
   const [y,...lines]=views[pose];
   lines.forEach(([x,row],off)=>draw(x,off+y,row));
   if(part==='bottom'&&key!==backKey)for(const seg of recipe.shoes[pose])draw(...seg);
 }
 const raw=image(),distribution={},counts=Array(8).fill(0);
 for(let i=0;i<N;i++){
   const token=layer[i],n=def.colors[token],frame=Math.floor(i%w/48);
   if(token!=='.'){
     const coded=typeof n==='number';
     if(coded)assert(n>=24&&n<=255);
     const c=coded?n*(part==='hat'?257:part==='bottom'?256:1):rgb(n);
     if(coded)distribution[n]=(distribution[n]||0)+1;
     else assert(c>>16);
     put(raw,i,c);counts[frame]++;
   }else if (autoOutline&&(part==='hat'||key===backKey||[null,edge].includes(colorAt(body,i)))&&dirs4.some(off=>layer[i+off]&&layer[i+off]!=='.')){
     // Optional [view, x, y] exceptions affect only the automatic outline.
     if(!recipe.omitOutline?.[part]?.some(([v,x,y])=>idx(v,x,y)===i))put(raw,i,edge);
   }
 }
 for(const [j,count] of counts.entries())assert.equal(count===0,occluded.includes(j),key+' visibility in view '+j);
 const vals=Object.entries(distribution).flatMap(([k,v])=>Array(v).fill(+k)).sort((a,b)=>a-b);
 const median=(vals[Math.floor(vals.length/2)]+vals[Math.floor((vals.length-1)/2)])/2;
 const meta={counts,distribution,median,...(occluded.length?{occludedViews:occluded}:{})};
 console.log(key,JSON.stringify(meta));
 return {raw,meta};
}
const layers=Object.fromEntries(parts.map(p=>[p,design(p)]));
const allHeads='dist/assets/yard/wardrobe/heads/';
const heads={},backs={},skins={};
for (const {id:key,backhair} of Object.values(WARDROBE_NPC_HEADS)){
 const sheet=await load(allHeads+key+'.head.png',192,720);
 const split=splitHeadSheet(sheet,preset);
 heads[key]=mapViews(split.hasBody ? Buffer.from(split.head) : sheet);
 skins[key]=mapViews(Buffer.from(split.hasBody ? split.body : tintPreset(sheet,preset)||preset));
 if(backhair)backs[key]=mapViews(await load(allHeads+key+'.backhair.png',192,720));
}
function paint(key,hex){
 const part=partName(key);
 const im=layers[key].raw,tinted=image(),cache=new Map();
 for(let i=0;i<N;i++){
   const c=colorAt(im,i);
   if(c===null)continue;
   if(c>=65536){put(tinted,i,c);continue;}
   const L=part==='top'?c&255:c>>8;
   assert.equal(c,L*(part==='hat'?257:part==='bottom'?256:1));
   if(!cache.has(L))cache.set(L,dyePixel(hex,L).reduce((p,b)=>p*256+b,0));
   put(tinted,i,cache.get(L));
 }
 return tinted;
}
function composite(items) {
 const dst=image();
 for(const im of items.filter(Boolean))for(let i=0;i<N;i++)put(dst,i,colorAt(im,i));
 return dst;
}
// A fully enclosing hood keeps the bangs and face in its opening. Remove the
// mask when the hood is off. Coordinates are relative to each 48px pose.
function hoodFace(head,hat){
 if(!head||!hat||!def.hoodOpening)return head;
 const masked=image();
 for(const [j,{face,flip}] of dirs.entries()){
   const box=def.hoodOpening[face];
   if(!box)continue;
   const [x0,y0,x1,y1]=box;
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const i=idx(j,flip?47-x:x,y);
     put(masked,i,colorAt(head,i));
   }
 }
 return masked;
}
// Separate pieces can have different default dyes even when they share the lower slot.
const lowerDye=(colors,variant)=>(
  colors===def.dye?variant?.dye?.bottom:colors===def.testDye?variant?.testDye?.bottom:null
)??colors.bottom;
function view(who=null,colors=def.dye,hat=hasHat?'hat':null,alternate=alt?.models.includes(who)){
 const variant=alternate?alt:null;
 const lower=lowerDye(colors,variant);
 if(variant?.withoutHat)hat=false;
 // In rear views a cape sits under the hair, a quiver crosses the hood.
 const behind=backKey&&image(), over=backKey&&image();
 if(backKey){
   const back=paint(backKey,lower);
   for(let i=0;i<N;i++)put(dirs[Math.floor(i%w/48)].face>=3?over:behind,i,colorAt(back,i));
 }
 return composite([
   behind,(!hat||!outfit.hidesBackhair)&&backs[who],skins[who]||body,
   paint(variant?variant.id+'.bottom':'bottom',lower),
   paint(variant?.top?variant.id+'.top':'top',colors.top),
   def.cape&&over,hoodFace(heads[who],hat),hat&&paint(hat,colors.hat),def.quiver&&over
 ]);
}
const lead=def.model||models[1].key;
for(const p of parts) await save(out+'.'+p+'.rotate.png',layers[p].raw);
for(const {key:hat,suffix} of hats){
 await save(out+suffix+'.rotate.png',view(null,def.dye,hat));
 await save(pref+suffix+'.model.png',view(lead,def.dye,hat));
 for(const {key} of models)await save(pref+suffix+'.'+key+'.png',view(key,def.dye,hat));
}
if(alt)await save(out+'.'+alt.id+'.rotate.png',view(null,def.dye,hats[0].key,true));
const ord=dirs.map((_,i)=>i);
const single=[0,1,2,3,4],labels=dirs.map(v=>v.label);
const checks=parts.map(p=>{
 const {meta,raw}=layers[p];
 assert(meta.median===204&&Object.keys(meta.distribution).length<=3);
 const tint=colors=>alt&&p===alt.id+'.bottom'?lowerDye(colors,alt):colors[partName(p)];
 const base=paint(p,tint(def.dye)),other=paint(p,tint(def.testDye));
 let dyed=0,fixed=0;
 for(let i=0;i<N;i++){
  const val=colorAt(raw,i),a=colorAt(base,i),b=colorAt(other,i);
  if(val===null){assert(a===null&&b===null);continue;}
  if(val>=65536){assert(val===a&&val===b);fixed++}
  else {assert(a!==b,'unchanged dye code');dyed++}
  if(val===edge)assert(dirs4.some(off=>{const v=colorAt(raw,i+off);return v!==edge&&v!==null}),'loose outline '+p);
 }
 return [p,{...meta,dyed,fixed}];
});
function bounds(im,d){
 let left=48,right=-1,top=48,bottom=-1;
 for(let x=0;x<48;x++)for(let y=0;y<48;y++)if(colorAt(im,idx(d,x,y))!==null){
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 if(right<0)return {left:null,top:null,right:null,bottom:null,width:0,height:0};
 return {left,top,right,bottom,width:right-left+1,height:bottom-top+1};
}
const headFit=ord.map(d=>{
 const widths=Object.values(heads).map(head=>bounds(head,d).width);
 const {face,flip}=dirs[d];
 for(const eye of [[21,26],[23,27],[26],[],[]][face]){
   for(let y=29;y<=31;y++){
     const i=idx(d,flip?47-eye:eye,y);
     assert.equal(colorAt(body,i),edge,'unexpected template eye coordinate');
     for(const {key} of hats)if(key)assert.equal(colorAt(layers[key].raw,i),null,key+' covered eye');
   }
 }
 return {label:labels[d],...Object.fromEntries(hats.filter(h=>h.key).map(({key})=>[key,bounds(layers[key].raw,d)])),meanHeadWidth:Number((widths.reduce((a,b)=>a+b)/widths.length).toFixed(2))};
});
const ht='#252832', muted='#c6cad4',gold='#ffcc82', paper='#fbf6eb';
const svg=(w,h,s)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+s+'</svg>');
const text=(x,y,txt,size,color=paper,weight=700,align='middle')=>'<text x="'+x+'" y="'+y+'" font-family="Malgun Gothic, sans-serif" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+align+'" fill="'+color+'">'+txt+'</text>';
const rect=(x,y,width,height,c)=>'<rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" fill="'+c+'"/>';
// Larger hats keep the original 48 px cells, with extra space only in the review panels.
const [cw,ch]=def.preview||[28,34];
for(const d of ord)for(const p of parts){
 const {left,top,right,width}=bounds(layers[p].raw,d);
 if(!width && layers[p].meta.occludedViews?.includes(d))continue;
 assert(left>=(48-cw)/2&&right<(48+cw)/2&&top>=48-ch,'review clipping '+d+' '+p);
}
const sprite=async (row,d,scale)=>rgba(row).extract({left:d*48+(48-cw)/2,top:48-ch,width:cw,height:ch}).resize({width:cw*scale,height:ch*scale,kernel:'nearest'}).png().toBuffer();
async function preview({key:hat,label:hatLabel,suffix}){
 const s=6,col=cw*s,margin=106,W=margin+col*8+16,band=ch*s+16,H=76+band*2+42;
 let decor=rect(0,0,W,H,ht);
 if(def.itemNames){
   const {hat:[hatId,hatTitle],top:[topId,topTitle]}=def.itemNames;
   if(hat)decor+=text(22,45,hatId,24,gold,700,'start')+text(86,45,hatTitle,26,paper,700,'start')+text(292,44,'+',24,muted);
   const tx=hat?324:22;
   decor+=text(tx,45,topId,24,gold,700,'start')+text(tx+64,45,topTitle,26,paper,700,'start');
 }else decor+=text(22,45,number,24,gold,700,'start')+text(number.length>2?86:76,45,def.title,26,paper,700,'start');
 let x=hat?W-360:W-244;
 if(!hat&&hasHat)decor+=text(316,44,def.noHatLabel||'모자 없이',17,muted,700,'start');
 for (const [p,t] of [['hat',hatLabel],['top','상의'],['bottom',def.cape?'하의·망토':def.quiver?'하의·화살통':'하의']]){
   if(!def.dye[p]||(!hat&&p==='hat'))continue;
   if(!hasHat)decor+=rect(x-1,26,20,20,'#858895');
   if(p==='bottom'&&alt?.dye?.bottom) {
     decor+=rect(x-12,27,13,18,alt.dye.bottom)+rect(x+3,27,13,18,def.dye.bottom);
   } else decor+=rect(x,27,18,18,def.dye[p]);
   decor+=text(x+28,42,t,17,muted,700,'start');x+=116;
 }
 const inks=[];
 for(const [i,{name,key,bottom}] of models.entries()){
   const y0=72+band*i;
   decor+=rect(margin,y0,W-margin-16,band-6,'#70737e')+text(53,y0+Math.floor(band/2)+(bottom?-7:4),name,19);
   if(bottom)decor+=text(53,y0+Math.floor(band/2)+20,bottom,15,muted);
   const full=view(key,def.dye,hat);
   for(const d of ord)inks.push({input:await sprite(full,d,s),left:margin+col*d,top:y0+3});
 }
 for(const d of ord)decor+=text(margin+col*d+col/2,H-18,labels[d],16,d?muted:gold);
 await sharp(svg(W,H,decor)).composite(inks).png().toFile(pref+suffix+'.preview.png');
}
async function variations({key:hat,label:hatLabel,suffix}){
 const s=5,col=cw*s,rowHeight=ch*s+14,W=col*5+160,H=66+4*rowHeight+16;
 let decor=rect(0,0,W,H,ht)+text(22,41,def.title,22,gold,700,'start')+text(W-20,40,hat?'염색과 '+hatLabel+' 벗기':'염색과 기본 색상',17,muted,700,'end');
 const inks=[];
 const rows=[[view(models[0].key,def.testDye,hat),'하늘 · 염색'],[view(lead,def.testDye,hat),'편도아 · 염색'],[view(models[0].key,def.dye,false),!hat||models[0].withoutHat?'하늘 · 기본':'하늘 · 벗기'],[view(lead,def.dye,false),!hat||models[1].withoutHat?'편도아 · 기본':'편도아 · 벗기']];
 for (const [i,[row,title]] of rows.entries()){
    const top=66+i*rowHeight;
    decor+=text(72,top+Math.floor(rowHeight/2)+1,title,17)+rect(143,top,5*col,rowHeight-4,'#70737e');
    for(const d of single) inks.push({input:await sprite(row,d,s),left:143+col*d,top:top+2});
 }
 await sharp(svg(W,H,decor)).composite(inks).png().toFile(pref+suffix+'.colors.png');
}
async function checkHeads({key:hat,suffix}){
 const stepX=5*cw*2+4,stepY=ch*2+4,W=4*stepX-4,H=Math.ceil(Object.keys(heads).length/4)*stepY;
 const dst=Buffer.alloc(W*H*4);
 for(let i=0;i<W*H;i++)put(dst,i,0x282b34);
 for(const [j,who] of Object.keys(heads).entries()){
   const full=view(who,def.dye,hat),x0=(j%4)*stepX,y0=Math.floor(j/4)*stepY;
   for(let d of single)for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
     const c=colorAt(full,idx(d,x+(48-cw)/2,y+48-ch));
     const off=(y0+2*y)*W+x0+d*cw*2+x*2;
     for(const n of [0,1,W,W+1])put(dst,off+n,c??0x70737e);
   }
 }
 await save(pref+suffix+'.heads.png',dst,W,H);
}
for(const hat of hats){
 await preview(hat);
 await variations(hat);
 await checkHeads(hat);
}
if(hasHat&&def.previewWithoutHat){
 await preview({key:false,suffix:'.nohat'});
 for(const {key} of models) await save(pref+'.nohat.'+key+'.png',view(key,def.dye,false));
}
for(const path of ['dist/ui/wardrobe-render.js','dist/ui/wardrobe-split.js','dist/game/wardrobe-data.js','dist/ui/wardrobe.js'])hashes[path]=fileHash(path);
for(const [key,f] of loads)assert.equal(fileHash(f),hashes[key]);
const log={id,name:outfit.name,stage:'로테이트 시트 확인 대기',size:[384,48],cell:[48,48],
 number:def.number,models,...(altHat?{hats}:{}),views:labels,heads:Object.keys(heads).length,palette:def.dye,
 ...(alt?.dye?.bottom?{alternatePalette:{...def.dye,bottom:alt.dye.bottom}}:{}),
 parts:Object.fromEntries(checks),headFit,template_matches_game:true,source_hashes:hashes,
 outputs:Object.fromEntries([...parts.map(p=>p+'.rotate.png'),...hats.map(({suffix})=>(suffix+'.rotate.png').slice(1)),...(alt?[alt.id+'.rotate.png']:[])].map(n=>[n,fileHash(out+'.'+n)]))};
const approvalPath=join(here,'approved.json');
const approved=existsSync(approvalPath)?JSON.parse(readFileSync(approvalPath,'utf8'))[id]:null;
if(approved && Object.keys(approved).length===Object.keys(log.outputs).length && Object.entries(log.outputs).every(([key,hash])=>approved[key]===hash))log.stage='로테이트 시트 컨펌 완료';
writeFileSync(pref+'.json',JSON.stringify(log,null,2)+'\n');
console.log('8 views, '+log.heads+' heads, inputs unchanged');
