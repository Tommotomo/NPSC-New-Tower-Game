// 롤플레이 입력 속 명령어. 서술 한가운데(*…* 안이든 밖이든)에 「/이동 장소」를 적으면
// 문장을 어떻게 썼든 그 장소로 옮긴다. 명령 글자는 장면 글에서 지우고 나머지 서술은 그대로 남긴다.
// 장소 이름 · 별칭 · 「3층」 같은 층 이름, 마을 안 구역 이름(「/이동 허수아비 둑」), 「어귀」를 받는다.
import {PLACES,placeById} from './data.js';
import {DISTRICTS,districtGoId,districtLeaveId,districtsOf,inDistrict} from './districts.js';

const compact = text => String(text).normalize('NFKC').replace(/[\s·]/gu,'');
const PARTICLE = /(?:으로|로|에게|에|까지|쪽으로|쪽|으로간다|로간다|간다|이동|가자)$/u;
const STOP = /[\n*/"“”「」『』()（）[\]]/u;
const COMMAND = /(^|[\s*_(（[「“"'~])\/이동(?=$|[\s*.,!?。，])/gu;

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

// 입력에 명령이 없으면 null. 있으면 {text, place?, district?, leave?, error?}.
export function readRpCommand(state, input) {
  if (typeof input !== 'string' || !input.includes('/이동')) return null;
  const targets = [];
  let text = input;
  let error = '';
  const cuts = [];
  for (const match of input.matchAll(COMMAND)) {
    const start = match.index + match[1].length;
    let end = start + '/이동'.length;
    const rest = input.slice(end);
    const stop = rest.search(STOP);
    const body = stop < 0 ? rest : rest.slice(0, stop);
    const words = body.trim().split(/\s+/u).filter(Boolean);
    if (!words.length) { error = '「/이동」 다음에 갈 곳을 적어 줘. 예: /이동 돛나루'; continue; }
    const target = resolveTarget(state, words);
    if (!target) { error = '「'+words.slice(0, 3).join(' ')+'」이라는 곳을 지도에서 찾지 못했어. 장소 이름으로 적어 줘. 예: /이동 돛나루'; continue; }
    const lead = body.length - body.trimStart().length;
    let consumed = lead;
    for (let i = 0; i < target.used; i++) {
      const at = body.indexOf(words[i], consumed);
      consumed = at + words[i].length;
    }
    end += consumed;
    cuts.push([start, end]);
    targets.push(target);
  }
  if (!targets.length && !error) return null;
  if (error) return {error, text:input};
  const key = row => row.place || (row.leave ? 'leave:'+row.town : row.district);
  if (new Set(targets.map(key)).size > 1) return {error:'이동 명령은 한 번에 한 곳만 적어 줘.', text:input};
  for (const [start, end] of cuts.reverse()) text = text.slice(0, start) + text.slice(end);
  text = text.replace(/\*\s*\*/gu, '').replace(/[ \t]{2,}/gu, ' ').replace(/ +([.,!?。，])/gu, '$1')
    .replace(/ +\*(?=\s|$)/gu, '*').replace(/(^|\s)\* +/gu, '$1*').replace(/\n{3,}/gu, '\n\n').trim();
  // 명령 뒤에 남은 「가자」 같은 이동 말 한 마디는 서술이 아니므로 지운다.
  if (/^(?:가자|간다|갑니다|가요|이동|이동한다|이동합니다|출발|출발한다)[.!~]*$/u.test(text)) text = '';
  return {...targets[0], text};
}

// 명령을 실제 이동으로 바꾼다. 장소 이동 · 다른 마을 구역 · 이 마을 구역(행동 ID) 가운데 하나.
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
