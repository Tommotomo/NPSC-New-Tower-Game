// 롤플레이 입력 속 명령어. 서술 한가운데(*…* 안이든 밖이든)에 「/명령 인자」를 적으면
// 문장을 어떻게 썼든 게임이 그대로 처리한다. 명령 글자는 장면 글에서 지우고 나머지 서술은 남긴다.
//
//  /이동 장소   장소 이름 · 별칭 · 「3층」, 이 마을 구역, 어귀, 가 본 다른 마을의 구역
//  /대기 시간   서술은 그대로 두고 그만큼 시간이 흐른다(5분~24시간)
//  /휴식 [시]   다음 날 아침(4 · 6 · 8시, 기본 8시)까지 잔다
//  /숙박        이 마을 여관에서 다음 날 아침까지 묵는다
//  /조사        이 턴을 이곳을 살피는 조사로 처리한다
//  /상태        등반자 시트를 그대로 읽는다
//  /호감도 이름 관계 수첩의 단계와 호감도를 읽는다
//  /신뢰 이름 [점수]   신뢰 조회 · 지정 · 증감
//  /관계 이름 관계   등반자와 그 인물의 관계를 확정한다
//  /동행 이름   그 인물을 일행에 넣는다
//  /작별 이름   그 인물과 동행을 마친다
//  /지시 내용   진행자(모델)에게만 전하는 말. 장면 글에는 남지 않는다
//  /퀘스트 [메모] 현재 대화 맥락을 실제 퀘스트(의뢰)로 등록한다
//  /아이템 이름 [| 수량=2 | 분류=무기 | 세부분류=… | 설명=… | 옵션=… | 턴=12]
//  /치트 이름 [2개] 기존 물품을 가방에 추가한다.
//  아이템과 치트는 단독으로 보낸다. 아이템 옵션이나 강화는 설명으로만 기록한다.
//  ooc- 질문    입력 맨 앞에서만 인식한다. 뒤의 내용은 모두 장면 밖 대화다.
import {listPartyNames,partyRoster,resolveSpeakerAlias} from './party.js';
import {relationStatus} from './rp-updates.js';
import {PLACES,placeById} from './data.js';
import {DISTRICTS,districtGoId,districtLeaveId,districtsOf,inDistrict} from './districts.js';
import {ITEM_CATEGORIES,STORED_ITEM_CATEGORIES} from './item-categories.js';

export const RP_COMMANDS = Object.freeze([
  {name:'이동', arg:'장소', sample:'/이동 ', note:'그 장소나 이 마을 구역으로 옮긴다'},
  {name:'대기', arg:'시간', sample:'/대기 1시간', note:'서술은 그대로, 그만큼 시간이 흐른다'},
  {name:'휴식', arg:'', sample:'/휴식', note:'다음 날 아침 8시까지 잔다 (/휴식 6시)'},
  {name:'숙박', arg:'', sample:'/숙박', note:'이 마을 여관에서 아침까지 묵는다'},
  {name:'조사', arg:'', sample:'/조사', note:'이번 턴을 이곳 조사로 처리한다'},
  {name:'동행', arg:'이름', sample:'/동행 ', note:'그 인물을 일행에 넣는다'},
  {name:'작별', arg:'이름', sample:'/작별 ', note:'그 인물과 동행을 마친다'},
  {name:'호감도', arg:'이름', sample:'/호감도 ', note:'관계 단계와 호감도를 읽는다'},
  {name:'신뢰', arg:'이름 점수', sample:'/신뢰 ', note:'현재 신뢰 확인 · 85로 지정, +10 또는 -20으로 조정'},
  {name:'관계', arg:'이름 관계', sample:'/관계 ', note:'관계 확정 · /관계 남라온 연인'},
  {name:'상태', arg:'', sample:'/상태', note:'등반자 시트를 그대로 읽는다'},
  {name:'지시', arg:'내용', sample:'/지시 ', note:'진행자에게만 전하는 말 · 장면 글에 안 남음'},
  {name:'퀘스트', arg:'메모', sample:'/퀘스트', note:'지금 대화 맥락을 실제 퀘스트(의뢰)로 등록한다'},
  {name:'아이템', arg:'이름 [| 수량=2]', sample:'/아이템 ', note:'구매품·받은 장신구 기록 · 따로 보내기 · 옵션과 강화는 설명용'},
  {name:'치트', arg:'이름 [수량]', sample:'/치트 ', note:'기존 물품을 가방에 추가 · 따로 보내기'},
  {name:'ooc-', arg:'질문', sample:'ooc- ', note:'장면을 멈추고 현재 기록으로 묻고 답한다'},
].map(row => Object.freeze({...row, token:row.sample.split(' ')[0]})));
const NAMES = RP_COMMANDS.filter(row => row.sample.startsWith('/')).map(row => row.name).sort((a, b) => b.length - a.length);
const OOC_PREFIX = /^(\s*)(\/?ooc-|\/ooc(?=\s|$))/iu;
const ITEM_RECOVERY_EXAMPLE = '예: /아이템 작은 회복약 | 수량=2 | 분류=소모품';
const ITEM_RECOVERY_ONLY = '「/아이템」은 다른 명령이나 롤플레이 문장과 나눠서 보내 줘.';
const itemRecoveryCategories = new Set([...STORED_ITEM_CATEGORIES,
  ...ITEM_CATEGORIES.flatMap(category=>[category.id,...category.subcategories])]);
const itemRecoveryFields = new Map([
  ['수량',{key:'quantity',min:1,max:99}],
  ['분류',{key:'category'}],
  ['세부분류',{key:'subcategory',limit:24}],
  ['설명',{key:'description',limit:240}],
  ['옵션',{key:'optionText',limit:160}],
  ['턴',{key:'turn',min:0,max:Number.MAX_SAFE_INTEGER}],
  ['강화',{key:'optionText',limit:160}],
]);
export const RP_ITEM_NAME_PLACEHOLDER = '[이름]';
export const RP_ITEM_TEMPLATE = '/아이템 '+RP_ITEM_NAME_PLACEHOLDER+
  [...itemRecoveryFields.keys()].filter(label=>label!=='강화').map(label=>' | '+label+'=').join('');
const itemNameWrappers=new Map([['[',']'],['「','」'],['『','』'],['“','”']]);

export function normalizeRpItemName(input) {
  const name=typeof input==='string' ? input.normalize('NFKC').trim().replace(/\s+/gu,' ') : '';
  if (name===RP_ITEM_NAME_PLACEHOLDER) return '';
  const closing=itemNameWrappers.get(name[0]);
  return closing && closing===name.at(-1) ? name.slice(1,-1).trim() : name;
}

export function isBareRpItemCommand(input) {
  return typeof input==='string' && /^\s*\/[ \t]*아이템\s*$/u.test(input);
}

function standaloneItemBody(input,start,head,commandCount) {
  const body=input.slice(head).trim();
  if (commandCount!==1 || input.slice(0,start).trim() || /[\r\n*]|(?:^|\s)\/\S/u.test(body)) return null;
  return body;
}

function looksLikeItemNarration(name) {
  return /[!?。！？]|[.…]\s|(?:을|를|은|는|이|가|에서|에게)\s+[가-힣]+(?:다|요|죠)[.…]?$/u.test(name);
}

function readItemRecovery(input,start,head,commandCount) {
  const body=standaloneItemBody(input,start,head,commandCount);
  if (body===null) {
    return {error:ITEM_RECOVERY_ONLY,text:input};
  }
  const [rawName,...fields] = body.split('|');
  const name = normalizeRpItemName(rawName);
  if (!name || name.length>40) {
    return {error:'물품 이름을 1~40자로 적어 줘. '+ITEM_RECOVERY_EXAMPLE,text:input};
  }
  if (looksLikeItemNarration(name)) {
    return {error:ITEM_RECOVERY_ONLY,text:input};
  }
  const itemRecovery = {name};
  for (const part of fields) {
    const entry = /^\s*([^=]+)=(.*)$/u.exec(part);
    const label = entry?.[1].trim();
    const value = entry?.[2].trim();
    const field = itemRecoveryFields.get(label);
    if (!field) {
      return {error:'수량, 분류, 세부분류, 설명, 옵션(또는 강화), 턴을 「항목=값」으로 적어 줘. '+ITEM_RECOVERY_EXAMPLE,text:input};
    }
    if (!value) continue;
    if (Object.hasOwn(itemRecovery,field.key)) return {error:'「'+label+'」의 값은 한 번만 적어 줘.',text:input};
    if (field.min!==undefined) {
      const amount = Number(value);
      if (!/^\d+$/u.test(value) || !Number.isSafeInteger(amount) || amount<field.min || amount>field.max) {
        return {error:label==='수량' ? '수량은 1~99 사이의 정수로 적어 줘.' : '턴은 0 이상의 정수로 적어 줘.',text:input};
      }
      itemRecovery[field.key] = amount;
      continue;
    }
    if (field.limit && value.length>field.limit) return {error:label+'은 '+field.limit+'자까지 적어 줘.',text:input};
    if (field.key==='category' && !itemRecoveryCategories.has(value)) {
      return {error:'분류는 가방에서 쓰는 이름으로 적어 줘. 예: 장비, 무기, 재료, 소모품',text:input};
    }
    itemRecovery[field.key] = value;
  }
  return {itemRecovery,text:'',party:[]};
}

const ITEM_GRANT_EXAMPLE='「/치트 물먹은 삼실 2개」처럼 적어 줘.';
const ITEM_GRANT_ONLY='「/치트」는 다른 명령이나 롤플레이 문장과 나눠서 보내 줘.';

function readItemGrant(input,start,head,commandCount) {
  const body=standaloneItemBody(input,start,head,commandCount)?.normalize('NFKC');
  if (body===undefined) return {error:ITEM_GRANT_ONLY,text:input};
  if (body.includes('|')) return {error:'이름 뒤에 수량만 적어 줘. '+ITEM_GRANT_EXAMPLE,text:input};

  const suffix=/(?:^|\s|(?<=[\]」』”]))([+-]?(?:\d[\d.,]*(?:e[+-]?\d+)?|\.\d+|NaN|Infinity))\s*(?:개)?$/iu.exec(body);
  const quantity=suffix ? Number(suffix[1]) : 1;
  if (suffix && (!/^\d+$/u.test(suffix[1]) || !Number.isSafeInteger(quantity) || quantity<1 || quantity>99)) {
    return {error:'수량은 1~99 사이의 정수로 적어 줘. '+ITEM_GRANT_EXAMPLE,text:input};
  }

  const name=normalizeRpItemName(suffix ? body.slice(0,suffix.index) : body);
  if (!name || name.length>40) return {error:'물품 이름을 1~40자로 적어 줘. '+ITEM_GRANT_EXAMPLE,text:input};
  if (looksLikeItemNarration(name)) return {error:ITEM_GRANT_ONLY,text:input};
  return {itemGrant:{name,quantity},text:'',party:[]};
}

const standaloneItemCommands=new Map([['아이템',readItemRecovery],['치트',readItemGrant]]);

// 명령의 사용법도 물을 수 있으므로 질문 안의 슬래시나 별표를 해석하지 않는다.
export function readOoc(input) {
  const prefix = typeof input === 'string' && OOC_PREFIX.exec(input);
  if (!prefix) return null;
  const ooc = input.slice(prefix[0].length).trim();
  if (!ooc) return {error:'ooc- 뒤에 질문을 적어 줘. 예: ooc- 지금 진행 중인 의뢰는 뭐야?', text:input};
  if (input.trim().length > 2000) return {error:'질문은 명령을 포함해 2,000자 안으로 적어 줘.', text:input};
  return {ooc, text:'', party:[]};
}
// 한 턴의 성격을 정하는 명령은 하나만 쓴다. 동행 · 작별 · 지시는 함께 쓸 수 있다.
const TURN = new Set(['이동','대기','휴식','숙박','조사','상태','호감도','관계','신뢰']);
export const COMMAND_PATTERN = new RegExp('(^|[\\s*_(（[「“"\'~])\\/('+NAMES.map(name=>standaloneItemCommands.has(name) ? '[ \\t]*'+name : name).join('|')+')(?=$|[\\s*.,!?。，])', 'gu');
export const MAX_WAIT_MINUTES = 24 * 60;
export const MAX_DIRECTION = 300;

const compact = text => String(text).normalize('NFKC').replace(/[\s·]/gu,'');
const PARTICLE = /(?:으로|로|에게|에|까지|쪽으로|쪽|으로간다|로간다|간다|이동|가자)$/u;
const STOP = /[\n*/"“”「」『』()（）[\]]/u;
const NAME_PARTICLE = /(?:이랑|하고|에게|한테|랑|와|과|을|를|의)$/u;
const KOREAN_NUMBER = {한:1,두:2,세:3,네:4,다섯:5,여섯:6,일곱:7,여덟:8,아홉:9,열:10,열두:12,반:0.5};

const placeNames = PLACES.map(place => ({id:place.id, keys:[place.name,...(place.aliases || [])].map(compact)}));

function findPlace(key) {
  const exact = placeNames.filter(row => row.keys.includes(key));
  if (exact.length === 1) return exact[0].id;
  if (key.length < 2) return null;
  const partial = placeNames.filter(row => row.keys.some(name => name.includes(key)));
  return partial.length === 1 ? partial[0].id : null;
}

function findDistrict(state, key) {
  if (key === '어귀' || key === '마을어귀') {
    const here = inDistrict(state);
    return here ? {town:here.town, district:null, leave:true} : null;
  }
  const local = districtsOf(state.place).filter(d => compact(d.name) === key);
  const all = local.length ? local : DISTRICTS.filter(d => compact(d.name) === key);
  return all.length === 1 ? {town:all[0].town, district:all[0].id, name:all[0].name} : null;
}

// 앞에서부터 가장 긴 낱말 묶음이 장소 이름이 되는 곳까지 읽는다. 나머지 낱말은 서술로 남긴다.
function resolveTarget(state, words) {
  for (let take = words.length; take > 0; take--) {
    const raw = words.slice(0, take).join(' ').replace(/[.,!?。，~…]+$/u, '');
    for (const key of [compact(raw), compact(raw).replace(PARTICLE, '')]) {
      if (!key) continue;
      const district = findDistrict(state, key);
      if (district) return {...district, used:take};
      const place = findPlace(key);
      if (place) return {place, used:take};
    }
  }
  return null;
}

// 「2시간」 「30분」 「1시간 30분」 「두 시간」 「반나절」 「하루」.
function readDuration(words) {
  const text = words.join(' ');
  const match = /^(?:(\d+(?:\.\d+)?|열두|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|반)\s*시간)?\s*(?:(\d+)\s*분)?/u.exec(text);
  let minutes = 0, used = '';
  if (match && (match[1] || match[2])) {
    const hours = match[1] ? (KOREAN_NUMBER[match[1]] ?? Number(match[1])) : 0;
    minutes = Math.round(hours * 60) + (match[2] ? Number(match[2]) : 0);
    used = match[0];
  } else if (/^반나절/u.test(text)) { minutes = 360; used = '반나절'; }
  else if (/^하루/u.test(text)) { minutes = MAX_WAIT_MINUTES; used = '하루'; }
  if (!used.trim()) return null;
  return {minutes, used:used.trim().split(/\s+/u).length};
}

function readName(words) {
  if (!words.length) return null;
  let name = words[0].replace(/[.,!?。，~…]+$/u, '');
  const bare = name.replace(NAME_PARTICLE, '');
  if (bare.length >= 2) name = bare;
  return name ? {name, used:1} : null;
}

function commandPerson(state,raw) {
  const actor=state.player.name;
  if (raw===actor) return {error:'등반자 본인과는 관계를 설정할 수 없어.'};
  const names=[...listPartyNames(actor),...partyRoster(state).known];
  const person=names.includes(raw) ? raw : !raw.includes(' ') ? resolveSpeakerAlias(readName([raw])?.name,names) : null;
  if (!person) return {error:'「'+raw+'」'+josa(raw,'를')+' 찾지 못했어. 고정 인물이나 만난 사람의 정확한 이름을 적어 줘.'};
  return {person};
}

function readTrust(state,words) {
  if (!words.length) return {error:'「/신뢰 남라온 85」처럼 적어 줘. 이름만 적으면 현재 신뢰를 확인해.'};
  const index=words.findIndex((word,i)=>i>0 && /^[+\-−\d]/u.test(word));
  const raw=words.slice(0,index<0 ? words.length : index).join(' ');
  const {person,error}=commandPerson(state,raw);
  if (error) return {error};
  if (index<0) return {used:words.length,trust:{person,amount:null}};
  const amount=words[index].replace(/^−/u,'-').replace(/[.,!?。，]$/u,'');
  if (!/^[+-]?\d{1,3}$/u.test(amount) || Math.abs(Number(amount))>100) {
    return {error:'신뢰는 0~100 사이의 정수로 적어 줘. 더하거나 빼려면 +10, -20처럼 적어 줘.'};
  }
  return {used:index+1,trust:{person,amount}};
}

function readRelationship(state,words) {
  if (words.length<2) return {error:'이름과 관계를 「/관계 남라온 연인」처럼 적어 줘.'};
  // 띄어쓰기가 있는 이름과 「헤어진 사이」 같은 관계를 모두 읽고 뒤의 서술은 그대로 둔다.
  for (let i=1; i<words.length; i++) {
    const raw=words.slice(0,i).join(' ');
    if (raw.length>40) break;
    for (let end=Math.min(i+3,words.length); end>i; end--) {
      const value=words.slice(i,end).join(' ').replace(/[.,!?。，~…]+$/u,'');
      if (!relationStatus.test(value)) continue;
      const {person,error}=commandPerson(state,raw);
      if (error) return {error};
      return {used:end,relationship:{person,value}};
    }
  }
  return {error:'수첩에 기록할 수 있는 관계를 적어 줘. 동료, 친구, 절친, 연인, 약혼자, 부부, 헤어진 사이 등이 있어.'};
}

function readCommand(state, command, body) {
  const words = body.trim().split(/\s+/u).filter(Boolean);
  if (command === '신뢰') return readTrust(state,words);
  if (command === '관계') return readRelationship(state,words);
  if (command === '이동') {
    if (!words.length) return {error:'「/이동」 다음에 갈 곳을 적어 줘. 예: /이동 돛나루'};
    const target = resolveTarget(state, words);
    if (!target) return {error:'「'+words.slice(0, 3).join(' ')+'」이라는 곳을 지도에서 찾지 못했어. 장소 이름으로 적어 줘. 예: /이동 돛나루'};
    const {used, ...move} = target;
    return {used, move};
  }
  if (command === '대기') {
    const duration = readDuration(words);
    if (!duration) return {error:'「/대기」 다음에 보낼 시간을 적어 줘. 예: /대기 2시간, /대기 30분'};
    if (duration.minutes < 5 || duration.minutes > MAX_WAIT_MINUTES) return {error:'대기는 5분에서 24시간 사이로 적어 줘.'};
    return {used:duration.used, wait:duration.minutes};
  }
  if (command === '휴식') {
    const hour = /^(?:(?:아침|새벽|오전)\s*)?(\d{1,2}|네|여섯|여덟)\s*시(?:까지)?[.,!]?$/u.exec(words[0] || '');
    if (!hour) return {used:0, rest:8};
    const value = KOREAN_NUMBER[hour[1]] ?? Number(hour[1]);
    if (![4,6,8].includes(value)) return {error:'일어날 시각은 4시, 6시, 8시 가운데 하나로 적어 줘.'};
    return {used:1, rest:value};
  }
  if (command === '숙박') return {used:0, inn:true};
  if (command === '조사') return {used:0, inspect:true};
  if (command === '상태') return {used:0, sheet:true};
  if (command === '지시') {
    const direction = body.trim().slice(0, MAX_DIRECTION);
    if (!direction) return {error:'「/지시」 다음에 진행자에게 전할 말을 적어 줘. 예: /지시 분위기를 더 차분하게'};
    return {used:words.length, direction};
  }
  if (command === '퀘스트') {
    const note = body.trim().slice(0, MAX_DIRECTION);
    return {used:note ? words.length : 0, quest:{note}};
  }
  const person = readName(words);
  if (!person) return {error:'「/'+command+'」 다음에 이름을 적어 줘. 예: /'+command+' 사현서'};
  if (command === '호감도') return {used:1, affinity:person.name};
  return {used:1, party:{action:command === '동행' ? 'join' : 'leave', name:person.name}};
}

// 입력에 명령이 없으면 null. 있으면 {text, move?, wait?, rest?, inn?, inspect?, sheet?, affinity?, relationship?, party[], direction?} 또는 {error}.
export function readRpCommands(state, input) {
  const ooc = readOoc(input);
  if (ooc) return ooc;
  if (typeof input !== 'string' || !input.includes('/')) return null;
  const matches = [...input.matchAll(COMMAND_PATTERN)];
  const item=matches.find(match=>standaloneItemCommands.has(match[2].trimStart()));
  if (item) {
    const start=item.index+item[1].length;
    return standaloneItemCommands.get(item[2].trimStart())(input,start,start+item[2].length+1,matches.length);
  }
  const found = [];
  for (const match of matches) {
    const command = match[2].trimStart();
    const start = match.index + match[1].length;
    const head = start + 1 + command.length;
    const rest = input.slice(head);
    // 지시·퀘스트는 줄 끝(또는 나레이션 끝)까지, 다른 명령은 인자만 읽는다.
    const stop = command === '지시' || command === '퀘스트' ? rest.search(/[\n*]|\s\/(?=\S)/u) : rest.search(STOP);
    const body = stop < 0 ? rest : rest.slice(0, stop);
    const read = readCommand(state, command, body);
    if (read.error) return {error:read.error, text:input};
    const words = body.trim().split(/\s+/u).filter(Boolean);
    let consumed = body.length - body.trimStart().length;
    for (let i = 0; i < read.used; i++) consumed = body.indexOf(words[i], consumed) + words[i].length;
    found.push({command, start, end:head + (read.used ? consumed : 0), read});
  }
  if (!found.length) return null;
  const turns = found.filter(row => TURN.has(row.command));
  const key = row => JSON.stringify({...row.read, used:0, c:row.command});
  if (new Set(turns.map(key)).size > 1) return {error:'이동 · 대기 · 휴식 · 숙박 · 조사 · 상태 · 호감도 · 관계 · 신뢰 명령은 한 번에 하나만 적어 줘.', text:input};
  const result = {party:[]};
  for (const row of found) {
    const {used, party, ...rest} = row.read;
    void used;
    if (party && !result.party.some(p => p.action === party.action && p.name === party.name)) result.party.push(party);
    Object.assign(result, rest);
  }
  let text = input;
  for (const row of [...found].reverse()) text = text.slice(0, row.start) + text.slice(row.end);
  text = text.replace(/\*\s*\*/gu, '').replace(/[ \t]{2,}/gu, ' ').replace(/ +([.,!?。，])/gu, '$1')
    .replace(/ +\*(?=\s|$)/gu, '*').replace(/(^|\s)\* +/gu, '$1*').replace(/\n{3,}/gu, '\n\n').trim();
  // 명령 뒤에 남은 「가자」 같은 이동 말 한 마디는 서술이 아니므로 지운다.
  if (/^(?:가자|간다|갑니다|가요|이동|이동한다|이동합니다|출발|출발한다)[.!~]*$/u.test(text)) text = '';
  if ((result.rest || result.inn) && (result.party.length || result.direction || result.quest)) return {error:'휴식 · 숙박은 동행 · 작별 · 지시 · 퀘스트와 함께 쓸 수 없어. 먼저 따로 보내 줘.', text:input};
  return {...result, text};
}

// 이동 명령만 꺼내 읽는다. 이동 명령이 있으면 {place|district|leave…, text}, 없으면 null.
export function readRpCommand(state, input) {
  const read = readRpCommands(state, input);
  if (!read) return null;
  if (read.error) return read;
  return read.move ? {...read.move, text:read.text} : null;
}

// 이동 명령을 실제 이동으로 바꾼다. 장소 이동 · 다른 마을 구역 · 이 마을 구역(행동 ID) 가운데 하나.
export function rpCommandMove(state, command) {
  if (command.place) {
    if (command.place === state.place && !inDistrict(state)) throw Error('이미 '+placeById[command.place].name+'에 있어.');
    if (command.place === state.place) return {kind:'district', id:districtLeaveId(state.place)};
    return {kind:'place', place:command.place};
  }
  if (command.leave) return {kind:'district', id:districtLeaveId(command.town)};
  if (command.town === state.place) {
    if (inDistrict(state)?.id === command.district) throw Error('이미 '+command.name+'에 있어.');
    return {kind:'district', id:districtGoId(command.district)};
  }
  return {kind:'place', place:command.town, district:command.district};
}

export function durationLabel(minutes) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h ? h+'시간' : '', m ? m+'분' : ''].filter(Boolean).join(' ');
}

function josa(word, pair) {
  const code = String(word).charCodeAt(String(word).length - 1) - 0xAC00;
  const final = code >= 0 && code <= 11171 ? code % 28 : -1;
  if (pair === '로') return final <= 0 || final === 8 ? '로' : '으로';
  if (pair === '를') return final === -1 ? '을(를)' : final === 0 ? '를' : '을';
  return final === -1 ? '와(과)' : final === 0 ? '와' : '과';
}

// 입력줄 미리보기 한 줄.
export function describeRpCommands(read) {
  if (read.ooc) return '현재 기록으로 장면 밖에서 대화한다';
  if (read.itemGrant) {
    const {name,quantity}=read.itemGrant;
    return '기존 물품 「'+name+'」 '+quantity+'개를 가방에 추가한다';
  }
  if (read.itemRecovery) {
    const {name,quantity,turn}=read.itemRecovery;
    const target='「'+name+'」'+(quantity===undefined ? '' : ' ×'+quantity);
    return (turn===undefined ? '' : turn+'턴 장면 · ')+target+'의 누락된 소지품 기록을 정정한다';
  }
  const parts = [];
  if (read.move) {
    const name = read.move.place ? placeById[read.move.place]?.name : read.move.leave ? (placeById[read.move.town]?.name || '')+' 어귀' : read.move.name;
    parts.push(name+josa(name,'로')+' 옮긴다');
  }
  if (read.wait) parts.push(durationLabel(read.wait)+' 동안 시간을 보낸다');
  if (read.rest) parts.push('다음 날 '+read.rest+'시까지 잔다');
  if (read.inn) parts.push('여관에서 아침까지 묵는다');
  if (read.inspect) parts.push('이곳을 조사한다');
  if (read.sheet) parts.push('등반자 시트를 읽는다');
  if (read.affinity) parts.push(read.affinity+josa(read.affinity,'과')+'의 관계를 읽는다');
  if (read.trust) {
    const {person,amount}=read.trust;
    const action=amount==null ? '확인한다' : /^[+-]/u.test(amount) ? amount+'점 조정한다' : Number(amount)+'점으로 정한다';
    parts.push(person+'의 신뢰를 '+action);
  }
  if (read.relationship) {
    const {person,value}=read.relationship;
    parts.push(person+josa(person,'과')+'의 관계를 「'+value+'」'+josa(value,'로')+' 확정한다');
  }
  for (const party of read.party || []) parts.push(party.name+(party.action === 'join' ? josa(party.name,'를')+' 일행에 넣는다' : josa(party.name,'과')+' 동행을 마친다'));
  if (read.direction) parts.push('진행자에게만 지시를 전한다');
  if (read.quest) parts.push(read.quest.note ? '「'+read.quest.note+'」 맥락을 퀘스트로 등록한다' : '지금 대화 맥락을 퀘스트로 등록한다');
  return parts.join(' · ');
}

// 입력줄 뱃지용: 입력 속 명령마다 [시작, 끝) 위치. 읽지 못한 명령은 명령 낱말만 잡고 bad를 붙인다.
export function rpCommandSpans(state, input) {
  const prefix = typeof input === 'string' && OOC_PREFIX.exec(input);
  if (prefix) return [{start:prefix[1].length, end:prefix[0].length, command:'ooc-', bad:Boolean(readOoc(input).error)}];
  if (typeof input !== 'string' || !input.includes('/')) return [];
  const spans = [];
  const matches = [...input.matchAll(COMMAND_PATTERN)];
  for (const match of matches) {
    const command = match[2].trimStart();
    const start = match.index + match[1].length;
    const head = start + 1 + match[2].length;
    const readItemCommand=standaloneItemCommands.get(command);
    if (readItemCommand) {
      const bad=!isBareRpItemCommand(input) && Boolean(readItemCommand(input,start,head,matches.length).error);
      spans.push({start,end:bad ? head : input.trimEnd().length,command,bad});
      continue;
    }
    const rest = input.slice(head);
    const stop = command === '지시' || command === '퀘스트' ? rest.search(/[\n*]|\s\/(?=\S)/u) : rest.search(STOP);
    const body = stop < 0 ? rest : rest.slice(0, stop);
    const read = readCommand(state, command, body);
    if (read.error) { spans.push({start, end:head, command, bad:true}); continue; }
    const words = body.trim().split(/\s+/u).filter(Boolean);
    let consumed = body.length - body.trimStart().length;
    for (let i = 0; i < read.used; i++) consumed = body.indexOf(words[i], consumed) + words[i].length;
    spans.push({start, end:head + (read.used ? consumed : 0), command, bad:false});
  }
  return spans;
}
