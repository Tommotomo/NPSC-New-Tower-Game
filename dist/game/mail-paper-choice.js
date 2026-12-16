import {characterAffinities} from './affinity.js';
import {canaanUnlocked} from './canaan.js';
import {castCanon} from './cast-canon-data.js';
import {hashSeed} from './guild.js';
import {HOME_CITY_SET} from './home-city-data.js';
import {fixedMailProfile, mailTierRules} from './mail-data.js';

// 우편함의 신뢰 등급을 따른다. 탑 안 특별 인물은 신뢰 수치 없이 소식에 따라 고른다.
const paperChance = {acquaintance:5, ally:15, friend:25, best:35, lover:45};
const personalTopics = new Set(['memory_spark', 'specific_checkin', 'small_wish', 'pet_growth', 'town_scene']);

function paperTown(state, entry) {
  const place = entry.fromPlaceId || fixedMailProfile(entry.from)?.receivePlace;
  const hometown = castCanon.find(person => person.name === entry.from)?.hometown?.place;
  if (entry.cause?.startsWith('home_event:') && HOME_CITY_SET.has(hometown)) return hometown;
  if (place === 'canaan_board' || place === 'promisehold') return canaanUnlocked(state) ? 'promisehold' : 'bellgate';
  if (place === 'tower0' || HOME_CITY_SET.has(place)) return place;
  // 전용 종이가 없는 탑 안에서는 고향의 편지지나 문턱도시의 종이를 쓴다.
  return HOME_CITY_SET.has(hometown) ? hometown : 'tower0';
}

// 본문은 개봉 시에 생성되므로, 발송할 때 확정된 주제와 곁들임만 사용한다.
// 편지 ID마다 한 번만 결정하고 저장해 열람과 다시 쓰기로 종이가 바뀌지 않게 한다.
export function chooseMailStationery(state, entry, affinities) {
  if (entry.fromKind !== 'fixed' && entry.fromKind !== 'special') return 'plain';
  if (entry.cause?.startsWith('conflict:')) return 'plain';

  const affinity = entry.fromKind === 'fixed' ? (affinities ?? characterAffinities(state)).get(entry.from) : null;
  const base = paperChance[mailTierRules(affinity).band];
  if (!base) return 'plain';
  const bonus = entry.kind === 'event' ? 35
    : entry.appointment || entry.enclosed || entry.apologyReply ? 25
    : personalTopics.has(entry.topicId) ? 15 : 0;
  return hashSeed('mail-paper', entry.id) % 100 < base + bonus ? paperTown(state, entry) : 'plain';
}
