import {readPriorBonds} from './prior-bonds.js';
import {PRESETS} from './data.js';
import {traitProfile} from './job-aptitude.js';
import {STAT_FIELDS} from './stat-fields.js';
import {readHomeCity, readHomeDetail, readHomeDwelling, HOME_DWELLING_MAX} from './home-city.js';
import {CANAAN_POSTS, parseAffiliationInput} from './affiliation-data.js';
import {PERSONAL_ARCS} from './personal-arc-data.js';
export {STAT_FIELDS, HOME_DWELLING_MAX, CANAAN_POSTS};

// 여러 줄 설정은 원문을 저장한다. 모델 요청과 자동 변경에만 별도 분량을 적용한다.
const proseField=(key,label,modelLimit)=>({key,label,multiline:true,modelLimit});
export const profileModelLimit=field=>field.modelLimit ?? field.maxLength;

export const PROFILE_FIELDS = [
  {key:'name', label:'이름', maxLength:48},
  {key:'gender', label:'성별', maxLength:2, options:['남성','여성']},
  {key:'bio', label:'생체 형질', maxLength:160},
  {key:'ability', label:'이능', maxLength:160},
  proseField('description','인물 소개',600),
  proseField('origin','등반 동기',500),
];
export const SHEET_FIELDS = [
  {key:'job', label:'직업', maxLength:100},
  {key:'level', label:'레벨', maxLength:12},
  {key:'rank', label:'등급', maxLength:80},
  {key:'title', label:'칭호', maxLength:100},
  proseField('appearance','외모',400),
  proseField('personality','성격',400),
  proseField('speech','말투',300),
  proseField('background','배경',800),
  proseField('relationships','관계',600),
  proseField('abilityDetail','이능 상세',600),
  proseField('limits','약점·제약',400),
  proseField('skills','기술·숙련',500),
  proseField('notes','기타 설정',600),
];
export const MAX_RESOURCE_VALUE = 9999;
export const RESOURCE_FIELDS = [
  ['hp','현재 HP'],['maxHp','최대 HP'],['mp','현재 MP'],['maxMp','최대 MP'],
].map(([key,label])=>({key,label,min:0,max:MAX_RESOURCE_VALUE}));

const AVATAR_URL_MAX = 2048;
// 반신 이미지는 수첩에 크게 나오므로 고해상도(긴 변 1280px)를 담을 만큼 둔다.
export const AVATAR_DATA_MAX = 700_000;
const AVATAR_DATA_PATTERN = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function validAvatar(value) {
  if (value === '') return true;
  if (typeof value !== 'string') return false;
  if (AVATAR_DATA_PATTERN.test(value)) return value.length <= AVATAR_DATA_MAX;
  if (value.length > AVATAR_URL_MAX || /[\s\u0000-\u001f\u007f]/u.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

// 뒤뜰 스프라이트: 뒤뜰 맵을 돌아다니는 내 캐릭터의 그림 한 장.
// 규격은 assets/yard/character/README.md — 192×720 PNG, 48px 칸 가로 4 × 세로 15(대기 · 걷기 · 액션 각 다섯 방향)의 16x32 통합 시트.
// 예전 규격(384×448, 64px 칸 6×7)도 계속 받는다. 픽셀 그림이라 다시 압축하거나 크기를 바꾸지 않고 올린 파일 그대로 저장한다.
export const YARD_SPRITE_SIZE = Object.freeze({width:192,height:720});
export const YARD_SPRITE_SIZES = Object.freeze([YARD_SPRITE_SIZE,Object.freeze({width:384,height:448})]);
export const YARD_SPRITE_DATA_MAX = 400_000;
const YARD_SPRITE_DATA_PATTERN = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/u;
// PNG 머리(IHDR)에서 가로·세로를 읽는다. PNG가 아니면 null.
export function pngDataSize(value) {
  try {
    const bin = atob(value.slice(value.indexOf(',')+1, value.indexOf(',')+1+44));
    const b = i => bin.charCodeAt(i);
    if (b(0)!==0x89 || bin.slice(1,4)!=='PNG' || bin.slice(12,16)!=='IHDR') return null;
    const u32 = i => ((b(i)<<24)>>>0)+(b(i+1)<<16)+(b(i+2)<<8)+b(i+3);
    return {width:u32(16),height:u32(20)};
  } catch { return null; }
}
export function validYardSprite(value) {
  if (value === '') return true;
  if (typeof value !== 'string') return false;
  if (YARD_SPRITE_DATA_PATTERN.test(value)) {
    const size = value.length <= YARD_SPRITE_DATA_MAX ? pngDataSize(value) : null;
    return Boolean(size) && YARD_SPRITE_SIZES.some(spec => size.width === spec.width && size.height === spec.height);
  }
  if (value.length > AVATAR_URL_MAX || /[\s\u0000-\u001f\u007f]/u.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}
export function readYardSprite(value) {
  if (value == null) return '';
  if (typeof value !== 'string') throw Error('뒤뜰 스프라이트 형식을 확인해 줘.');
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!validYardSprite(trimmed)) {
    throw Error(`뒤뜰 스프라이트는 ${YARD_SPRITE_SIZE.width}×${YARD_SPRITE_SIZE.height} PNG 파일 또는 http(s) 주소여야 해.`);
  }
  return trimmed;
}

export function readAvatar(value) {
  if (value == null) return '';
  if (typeof value !== 'string') throw Error('프로필 이미지 형식을 확인해 줘.');
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!validAvatar(trimmed)) {
    throw Error('프로필 이미지는 http(s) 주소 또는 지원되는 이미지 파일(PNG·JPG·WebP·GIF)만 사용할 수 있어.');
  }
  return trimmed;
}

const isRecord=value=>value !== null && typeof value==='object' && !Array.isArray(value);
function blanks(fields,value) {
  return Object.fromEntries(fields.map(({key})=>[key,value]));
}
export function emptyPlayerSheet() {
  return {...blanks(SHEET_FIELDS,''),stats:blanks(STAT_FIELDS,null),resources:blanks(RESOURCE_FIELDS,null)};
}

function readText(value,field) {
  if (value==null) return '';
  if (typeof value!=='string') throw Error(field.label+' 항목에는 글을 적어 줘.');
  const text=value.trim();
  if (field.options && text && !field.options.includes(text)) throw Error(field.label+' 항목은 '+field.options.join(' 또는 ')+' 중에서 선택해 줘.');
  if (field.maxLength!=null && text.length>field.maxLength) throw Error(field.label+' 항목은 '+field.maxLength+'자 안으로 적어 줘.');
  return text;
}
function readNumber(value,field) {
  if (value==null || (typeof value==='string' && !value.trim())) return null;
  const n=typeof value==='string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
  if (!Number.isInteger(n) || n<field.min || n>field.max) {
    throw Error(field.label+' 항목은 '+field.min+'~'+field.max+' 사이 정수로 적어 줘.');
  }
  return n;
}
function applyFields(target,patch,fields,parse) {
  for (const field of fields) {
    if (Object.hasOwn(patch,field.key)) target[field.key]=parse(patch[field.key],field);
  }
}
function boundedResources(values) {
  return (values.hp===null || values.maxHp===null || values.hp<=values.maxHp)
    && (values.mp===null || values.maxMp===null || values.mp<=values.maxMp);
}
function updatedSheet(original,patch) {
  if (!isRecord(patch)) throw Error('캐릭터 시트를 확인해 줘.');
  const next={...original,stats:{...original.stats},resources:{...original.resources}};
  applyFields(next,patch,SHEET_FIELDS,readText);
  for (const [key,fields] of [['stats',STAT_FIELDS],['resources',RESOURCE_FIELDS]]) {
    if (!Object.hasOwn(patch,key)) continue;
    if (!isRecord(patch[key])) throw Error('캐릭터 시트의 수치 항목을 확인해 줘.');
    applyFields(next[key],patch[key],fields,readNumber);
  }
  if (!boundedResources(next.resources)) throw Error('현재 HP·MP는 해당 최대값을 넘을 수 없어.');
  return next;
}

// 시작 소속. 5대 소속(종루·주민회, 항로·대상로 조합, 백종 수도회·요양소, 무적자·뒷골목, 가나안 간부)을 지원한다.
export function readAffiliation(value) {
  return parseAffiliationInput(value);
}

export function readArcId(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') throw Error('개인 아크를 다시 골라 줘.');
  const clean = value.trim();
  if (!clean) return null;
  if (!Object.hasOwn(PERSONAL_ARCS, clean)) throw Error('개인 아크를 다시 골라 줘.');
  return clean;
}

export function createPlayerProfile(input,id) {
  if (!isRecord(input)) throw Error('등반자의 설정을 확인해 줘.');
  const preset=PRESETS.find(item=>item.id===input.presetId);
  const player={id,presetId:preset?.id ?? null,aliases:[],avatar:readAvatar(input.avatar)};
  // 반신 이미지(수첩 능력 화면)는 두상(avatar)과 따로 둔다. 비어 있으면 저장하지 않는다.
  const body=readAvatar(input.bodyAvatar);
  if (body) player.bodyAvatar=body;
  const sprite=readYardSprite(input.yardSprite);
  if (sprite) player.yardSprite=sprite;
  for (const field of PROFILE_FIELDS) {
    // Picking a template populates the form. Supplied blanks are deliberate
    // edits; only omitted fields inherit from that template.
    const raw=Object.hasOwn(input,field.key) ? input[field.key] : preset?.[field.key];
    const value=readText(raw,field);
    const fallback=field.key==='bio' || field.key==='ability' ? '미정' : '';
    player[field.key]=value || fallback;
  }
  if (!player.name) throw Error('등반자의 이름을 적어 줘.');
  if (input.priorBonds!==undefined) {
    const bonds=readPriorBonds(input.priorBonds,player.name);
    if (bonds.length) player.priorBonds=bonds;
  }
  const initial=updatedSheet(emptyPlayerSheet(),preset?.sheet ?? {});
  player.sheet=updatedSheet(initial,input.sheet ?? {});
  player.traits=traitProfile(player.bio);
  const affiliation=readAffiliation(input.affiliation);
  if (affiliation) player.affiliation=affiliation;
  const arcId=readArcId(input.arcId);
  if (arcId) player.arcId=arcId;
  player.homeCity=readHomeCity(input.homeCity,{affiliation,enforceCreationRule:true});
  player.homeDwelling=readHomeDwelling(input.homeDwelling);
  player.homeDetail=readHomeDetail(input.homeDetail);
  return player;
}

// Migrate only missing keys. Invalid values remain visible to save validation.
// No old transcript rows or sealed history pages are rewritten.
export function restorePlayerProfile(player) {
  if (!isRecord(player)) return;
  if (!Object.hasOwn(player,'gender')) player.gender='';
  if (!Object.hasOwn(player,'description')) player.description='';
  if (!Object.hasOwn(player,'presetId')) player.presetId=null;
  if (!Object.hasOwn(player,'aliases')) player.aliases=[];
  if (!Object.hasOwn(player,'avatar')) player.avatar='';
  if (!Object.hasOwn(player,'homeCity')) player.homeCity=null;
  if (!Object.hasOwn(player,'homeDwelling')) player.homeDwelling='';
  if (!Object.hasOwn(player,'homeDetail')) player.homeDetail='';
  if (typeof player.bio==='string') player.traits=traitProfile(player.bio);
  const empty=emptyPlayerSheet();
  if (!Object.hasOwn(player,'sheet')) player.sheet=empty;
  if (!isRecord(player.sheet)) return;
  const sheet=player.sheet;
  for (const {key} of SHEET_FIELDS) if (!Object.hasOwn(sheet,key)) sheet[key]='';
  for (const key of ['stats','resources']) {
    if (!Object.hasOwn(sheet,key)) sheet[key]=empty[key];
    if (!isRecord(sheet[key])) continue;
    for (const field of Object.keys(empty[key])) if (!Object.hasOwn(sheet[key],field)) sheet[key][field]=null;
  }
}
function validNumbers(values,fields) {
  return isRecord(values) && fields.every(({key,min,max})=>{
    const value=values[key];
    return value===null || Number.isInteger(value) && value>=min && value<=max;
  });
}
export function validPlayerProfile(player,turn) {
  if (!isRecord(player) || typeof player.name!=='string' || !player.name.trim()) return false;
  if (!PROFILE_FIELDS.every(({key,options})=>typeof player[key]==='string' && (!options || player[key]==='' || options.includes(player[key])))
      || !(player.presetId===null || typeof player.presetId==='string')) return false;
  if (Object.hasOwn(player,'avatar') && !validAvatar(player.avatar)) return false;
  if (Object.hasOwn(player,'bodyAvatar') && !validAvatar(player.bodyAvatar)) return false;
  if (Object.hasOwn(player,'yardSprite') && !(player.yardSprite && validYardSprite(player.yardSprite))) return false;
  if (Object.hasOwn(player,'priorBonds')) {
    try { readPriorBonds(player.priorBonds,player.name); } catch { return false; }
  }
  if (Object.hasOwn(player,'affiliation')) {
    try { if (!readAffiliation(player.affiliation)) return false; } catch { return false; }
  }
  if (Object.hasOwn(player,'arcId')) {
    try { if (!readArcId(player.arcId)) return false; } catch { return false; }
  }
  if (Object.hasOwn(player,'homeCity') && player.homeCity !== null) {
    try { if (!readHomeCity(player.homeCity)) return false; } catch { return false; }
  }
  if (Object.hasOwn(player,'homeDwelling') && (typeof player.homeDwelling !== 'string' || player.homeDwelling.length > HOME_DWELLING_MAX)) return false;
  if (Object.hasOwn(player,'homeDetail') && typeof player.homeDetail !== 'string') return false;
  const {sheet,aliases}=player;
  return isRecord(sheet) && SHEET_FIELDS.every(({key,maxLength})=>typeof sheet[key]==='string' && (maxLength==null || sheet[key].length<=maxLength))
    && validNumbers(sheet.stats,STAT_FIELDS) && validNumbers(sheet.resources,RESOURCE_FIELDS) && boundedResources(sheet.resources)
    && Array.isArray(aliases) && aliases.every((alias,index)=>isRecord(alias)
      && typeof alias.name==='string' && alias.name.trim()
      && Number.isSafeInteger(alias.throughTurn) && alias.throughTurn>=0 && alias.throughTurn<=turn
      && (!index || aliases[index-1].throughTurn<alias.throughTurn));
}

export function playerNameAt(player,turn) {
  return player.aliases?.find(entry=>turn<=entry.throughTurn)?.name ?? player.name;
}
// Send only fields the player edited, so confirmed RP changes that arrived
// while the editor was open are preserved.
function affiliationKey(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (isRecord(value) && value.group && value.post) return `${value.group}:${value.post}`;
  return '';
}

export function playerEdits(before, form) {
  const changed = (fields, oldValues, newValues) => Object.fromEntries(
    fields.filter(({key}) => oldValues[key] !== newValues[key]).map(({key}) => [key, newValues[key]])
  );
  const patch = changed(PROFILE_FIELDS, before, form);
  if ((before.avatar || '') !== (form.avatar || '')) patch.avatar = form.avatar || '';
  if (Object.hasOwn(form,'bodyAvatar') && (before.bodyAvatar || '') !== (form.bodyAvatar || '')) patch.bodyAvatar = form.bodyAvatar || '';
  if (Object.hasOwn(form,'yardSprite') && (before.yardSprite || '') !== (form.yardSprite || '')) patch.yardSprite = form.yardSprite || '';
  if (Object.hasOwn(form,'homeDwelling') && (before.homeDwelling || '') !== (form.homeDwelling || '')) patch.homeDwelling = form.homeDwelling || '';
  if (Object.hasOwn(form,'homeDetail') && (before.homeDetail || '') !== (form.homeDetail || '')) patch.homeDetail = form.homeDetail || '';
  if (Object.hasOwn(form,'affiliation')) {
    const prevKey = affiliationKey(before.affiliation);
    const nextKey = affiliationKey(form.affiliation);
    if (nextKey && (form.affiliationRejoin || prevKey !== nextKey)) {
      patch.affiliation = nextKey;
    }
  }
  if (Object.hasOwn(form,'arcId') && (before.arcId || null) !== (form.arcId || null)) {
    patch.arcId = form.arcId || null;
  }
  if (Object.hasOwn(form,'priorBonds') && JSON.stringify(before.priorBonds || [])!==JSON.stringify(form.priorBonds)) patch.priorBonds=form.priorBonds;
  const sheet = changed(SHEET_FIELDS, before.sheet, form.sheet);
  for (const [key,fields] of [['stats', STAT_FIELDS], ['resources', RESOURCE_FIELDS]]) {
    const values = changed(fields, before.sheet[key], form.sheet[key]);
    if (Object.keys(values).length) sheet[key] = values;
  }
  if (Object.keys(sheet).length) patch.sheet = sheet;
  return patch;
}

export function editedPlayerProfile(player,patch,turn) {
  if (!isRecord(patch)) throw Error('등반자의 설정을 확인해 줘.');
  const next={...player};
  applyFields(next,patch,PROFILE_FIELDS,readText);
  if (Object.hasOwn(patch,'avatar')) next.avatar=readAvatar(patch.avatar);
  if (Object.hasOwn(patch,'bodyAvatar')) {
    const body=readAvatar(patch.bodyAvatar);
    if (body) next.bodyAvatar=body; else delete next.bodyAvatar;
  }
  if (Object.hasOwn(patch,'yardSprite')) {
    const sprite=readYardSprite(patch.yardSprite);
    if (sprite) next.yardSprite=sprite; else delete next.yardSprite;
  }
  if (Object.hasOwn(patch,'homeDwelling')) next.homeDwelling=readHomeDwelling(patch.homeDwelling);
  if (Object.hasOwn(patch,'homeDetail')) next.homeDetail=readHomeDetail(patch.homeDetail);
  if (Object.hasOwn(patch,'affiliation')) {
    const aff = readAffiliation(patch.affiliation);
    if (aff) next.affiliation = aff;
    else delete next.affiliation;
  }
  if (Object.hasOwn(patch,'arcId')) {
    const arcId = readArcId(patch.arcId);
    if (arcId) next.arcId = arcId;
    else delete next.arcId;
  }
  for (const key of ['bio','ability']) if (Object.hasOwn(patch,key) && !next[key]) next[key]='미정';
  if (!next.name) throw Error('등반자의 이름을 적어 줘.');
  if (Object.hasOwn(patch,'priorBonds') || (next.priorBonds && next.name!==player.name)) {
    const bonds=readPriorBonds(Object.hasOwn(patch,'priorBonds') ? patch.priorBonds : next.priorBonds,next.name);
    if (bonds.length) next.priorBonds=bonds; else delete next.priorBonds;
  }
  if (Object.hasOwn(patch,'sheet')) next.sheet=updatedSheet(player.sheet,patch.sheet);
  if (Object.hasOwn(patch,'bio')) next.traits=traitProfile(next.bio);
  if (next.name!==player.name) {
    const aliases=[...player.aliases];
    if (aliases.at(-1)?.throughTurn!==turn) aliases.push({throughTurn:turn,name:player.name});
    if (aliases.at(-1)?.name===next.name) aliases.pop();
    next.aliases=aliases;
  }
  return next;
}
