// 저장소 루트에서 node docs/ui-mockups/wardrobe-outfits/basic/motion/build.mjs
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import sharp from 'sharp'
import {cut,put,measure,animate,EDGE} from './motion.mjs'

const rot=resolve(dirname(fileURLToPath(import.meta.url)),'../rotate')
const art='dist/assets/yard/wardrobe/'
const loadModule=f=>import(pathToFileURL(resolve('dist',f)).href)
const {WARDROBE_BASIC_PIECES:pieces}=await loadModule('game/wardrobe-data.js')
const {WARDROBE_DIRS:faces}=await loadModule('ui/wardrobe.js')
const {dyePixel}=await loadModule('ui/wardrobe-render.js')
const {tintPreset,splitHeadSheet}=await loadModule('ui/wardrobe-split.js')
const read=f=>JSON.parse(readFileSync(f))
const approved=read(join(rot,'tools/approved.json'))
const load=async (path,w=192,h=720)=>{
 const {data,info}=await sharp(path).ensureAlpha().raw().toBuffer({resolveWithObject:true})
 assert.deepEqual([info.width,info.height],[w,h])
 return data
}
const base=await load('dist/assets/yard/character/preset.png')
const plan=measure(base)
const directory='asset-sources/wardrobe-basic/pieces'
const assets=new Map()
const outfits=art+'outfits'
const write=async (file,buf,width=192,height=720)=>{
 await sharp(buf,{raw:{width,height,channels:4}}).png({compressionLevel:9}).toFile(file)
 assert(buf.equals(await load(file,width,height)),file)
}
const turn=a=>{
 for(let y=0;y<48;y++)a.subarray(y*48,y*48+48).reverse()
 return a
}
const view=(buf,f,left)=>left&&f>0&&f<4?turn(cut(buf,0,8-f,384)):cut(buf,0,f,384)
const looks=[
 ['classic-shirt','T1','B1','B5'],
 ['slim-mockneck','T3','B1','B5'],
 ['classic-waistcoat','T8','B1','B5'],
 ['corset-blouse','T10','B1','B5'],
 ['shorts-longboots','T10','B10','B10'],
 ['beret-cravat','T11','B1','B5','H11'],
 ['satin-bow-jacket','T12','B11','B12','H12'],
 ['lace-up-shirt','T14','B11','B14']
]
function tint(buf,part,color){
 const result=Buffer.from(buf),cache=new Map()
 for(let i=0;i<buf.length;i+=4)if(buf[i+3]&&!buf[i]){
  const level=buf[i+(part==='top'?2:1)]
  assert.equal(buf.readUIntBE(i,3),level*({top:1,bottom:256,hat:257})[part])
  if(!cache.has(level))cache.set(level,dyePixel(color,level))
  result.set(cache.get(level),i)
 }
 return result
}
async function thumbnail(item,colored){
 // 정면에서 머리에 가려지는 백 리본만 뒤에서 그린다.
 const tile=cut(colored,item.code==='H12'?4:0,0)
 let l=48,r=0,t=48,b=0
 for(let i=0;i<tile.length;i++)if(tile[i]){
  const x=i%48,y=i/48|0
  l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
 }
 const w=r-l+1,h=b-t+1
 const scale=Math.min(4,Math.floor(44/w),Math.floor(50/h))
 assert(scale>=1)
 const x0=(48-w*scale)>>1,y0=(56-h*scale)>>1
 const icon=Buffer.alloc(48*56*4)
 for(let y=0;y<h*scale;y++)for(let x=0;x<w*scale;x++){
  const value=tile[(t+Math.floor(y/scale))*48+l+Math.floor(x/scale)]
  if(value)icon.writeUInt32BE(value*256+255,4*((y+y0)*48+x+x0))
 }
 await write(join(outfits,item.id+'.thumb.png'),icon,48,56)
}

async function partSheets(code,part,def,variant){
 const item=pieces.find(item=>item.code===code)
 assert.equal(item.part,part)
 assert.equal(item.color[part],def.dye[part])
 const name=variant?variant.id+'.'+part:part
 const expected=approved[def.id][name+'.rotate.png']
 if(assets.has(code)){
  assert.equal(assets.get(code).hash,expected,code+' shared piece')
  return
 }
 const src=await load(join(rot,'outfits',def.id+'.'+name+'.rotate.png'),384,48)
 const sheets=[]
 for(const left of [false,true]){
  const sheet=Buffer.alloc(base.length)
  for(const p of plan){
   const ref=view(src,p.f,left)
   const tile=animate(p,code,part,ref,def)
   if(p.r<5&&!p.c)assert.deepEqual(tile,ref,code+' idle '+p.f)
   assert.equal(tile.some(Boolean),!(code==='H12'&&p.f===0),code+' visible '+p.r+' '+p.c)
   for(let i=0;i<tile.length;i++){
    if(!tile[i])continue
    assert(i%48>0&&i%48<47&&i>=48,code+' clipped')
    assert([-49,-48,-47,-1,1,47,48,49].some(z=>tile[i+z]),code+' stray '+[p.r,p.c,i%48,i/48|0])
   }
   put(sheet,tile,p.r,p.c)
  }
  sheets.push(sheet)
 }
 const flip=!sheets[0].equals(sheets[1])
 assert.equal(flip,!!item.flip?.includes(part),code+' flip')
 const colors=new Set()
 for(let i=0;i<src.length;i+=4)if(src[i+3])colors.add(src.readUIntBE(i,3))
 for(const [side,buf] of sheets.entries()){
  for(let i=0;i<buf.length;i+=4)if(buf[i+3])assert(colors.has(buf.readUIntBE(i,3)),code+' palette')
  if(!side||flip)await write(join(outfits,item.id+'.'+part+(side?'.flip':'')+'.png'),buf)
 }
 const colored=sheets.map(buf=>tint(buf,part,item.color[part]))
 await thumbnail(item,colored[0])
 assets.set(code,{hash:expected,colored})
 console.log(code,item.name,flip?'좌우 별도':'',plan.length)
}
const players={}
for(const id of ['npc-10','npc-08']){
 const prefix=art+'heads/'+id
 const head=await load(prefix+'.head.png')
 const split=splitHeadSheet(head,base)
 players[id]={head:split.hasBody?split.head:head,body:split.hasBody?split.body:tintPreset(head,base)||base,back:await load(prefix+'.backhair.png')}
}
function compose(who,side,top,bottom,hat){
 const {head,body,back}=players[who]
 const layer=k=>assets.get(k).colored[side]
 const result=Buffer.alloc(base.length)
 for(const buf of [back,body,layer(bottom),layer(top),head,hat&&layer(hat)].filter(Boolean)){
  for(let i=0;i<result.length;i+=4)if(buf[i+3])result.set(buf.subarray(i,i+4),i)
 }
 return result
}
const models=[]
for(const [id,top,pants,skirt,hat] of looks){
 const def=read(join(rot,'tools',id+'.json'))
 const log=read(join(rot,'review',id+'.json'))
 assert.equal(log.stage,'로테이트 시트 컨펌 완료')
 assert.deepEqual(log.outputs,approved[id])
 for(const [file,sha] of Object.entries(approved[id])){
  const buffer=readFileSync(join(rot,'outfits',id+'.'+file))
  assert.equal(createHash('sha256').update(buffer).digest('hex'),sha,file)
 }
 await partSheets(top,'top',def)
 await partSheets(skirt,'bottom',def)
 if(pants!==skirt)await partSheets(pants,'bottom',def,def.altBottom)
 if(hat)await partSheets(hat,'hat',def)
 const out=[{},{}]
 for(const [key,who,bottom] of [['sky','npc-10',pants],['doa','npc-08',skirt]]){
  const source=await load(join(rot,'review',id+'.'+who+'.png'),384,48)
  for(const side of [0,1])out[side][key]=compose(who,side,top,bottom,hat)
  for(const [j,{face,flip}] of faces.entries()){
   const tile=cut(out[Number(flip)][key],face,0)
   if(flip)turn(tile)
   assert.deepEqual(tile,cut(source,0,j,384),id+' '+who+' '+j)
  }
 }
 models.push({name:id,title:def.title,tag:[hat,top,pants,skirt!==pants?skirt:null].filter(Boolean).join(' · '),out})
}
assert.equal(assets.size,pieces.length)
console.log('검증 완료',models.length,'조합 × 2인 × 8방향')
if(!process.argv.includes('--sheets-only')){
 mkdirSync(directory,{recursive:true})
 const {review}=await import('./review.mjs')
 const times=Object.values(read('dist/assets/yard/character/characters.json').layouts.dir5.animations).map(v=>v.durations)
 await review({directory,models,faces,times,sharp})
}
