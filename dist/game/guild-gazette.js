// 등반자 길드 G3 회보 「돌아온 이름」 (GUILD-PLAN.md 5절). 열흘마다 한 호, 기고자는 한 호에 기사 세 편까지.
// 기사 원고(주제·인물·각도·제목)는 field.guild.gazette.articles에 둔다. 제목을 손으로 적으므로 일지에서 다시 만들 수 없다.
// 정산(원고료·XP)은 일지 영수증으로 센다. 고정 칸은 원고 틀과 게임 상태로 만들고 모델을 부르지 않는다.
import {placeById} from './data.js';
import {adventureDay, advanceWorldClock, worldEpochForAdventureDay} from './world-clock.js';
import {sharedGazetteGuestSnapshot} from './account-world.js';
import {formatMoney} from './currency.js';
import {travellingParty} from './party.js';
import {castCanon} from './cast-canon-data.js';
import {npcOnActivity} from './npc-activities.js';
import {characterAffinities} from './affinity.js';
import {derivedView} from './derived-cache.js';
import {GUILD_BRANCHES} from './guild-data.js';
import {currentGuildBranch, guildLedger, hashSeed, highestCleared, initialGuild, withSubject, withTopic} from './guild.js';
import {expeditionLedger, expeditionPostings, guildPromptContext} from './guild-expedition.js';
import {
  ANGLES, ARTICLES_PER_ISSUE, ARTICLE_COINS, ARTICLE_XP, BET_PARTIES, GAZETTE_DAYS, GAZETTE_NAME, GAZETTE_TOPICS,
  INTERVIEW_MINUTES, LOST_NOTICES, MAIL_NOTES, OMENS, REVIEW_MINUTES, REVIEW_WORDINGS, TITLE_MAX, angleById, gazetteTopicById,
} from './guild-gazette-data.js';
import {GUILD_CLUB_DRESSCODES} from './guild-hall-data.js';

export {ANGLES, GAZETTE_NAME, REVIEW_WORDINGS, TITLE_MAX, validGazette} from './guild-gazette-data.js';
export const GAZETTE_ACTIONS = Object.freeze(['guild-interview', 'guild-article-submit', 'guild-article-drop']);
export const GAZETTE_COPY_ITEM = Object.freeze({id:'item.guild.gazette-copy', name:'회보 한 부', category:'기념품', subcategory:'선물·기념품',
  description:'표지에 기고자 이름이 실린 길드 회보 「돌아온 이름」 한 부. (길드 회보 기념품 · 팔거나 건넬 수 없다)', bound:true});

const MAX_ARTICLES = 60;
const today = state => adventureDay(state.clock) + 1;
const hauntsOf = new Map(castCanon.map(entry => [entry.name, entry.haunts || []]));
export const issueOf = day => Math.floor((day - 1) / GAZETTE_DAYS) + 1;
export const publishDay = issue => issue * GAZETTE_DAYS + 1;
const issueRange = issue => [(issue - 1) * GAZETTE_DAYS + 1, issue * GAZETTE_DAYS];

// ---------------------------------------------------------------- 저장


function gazetteOf(state) {
  return state.field?.guild?.gazette ?? {articles:[]};
}

function ensureGazette(state) {
  if (!state.field.guild) state.field.guild = initialGuild();
  if (!state.field.guild.gazette) state.field.guild.gazette = {articles:[]};
  return state.field.guild.gazette;
}

// ---------------------------------------------------------------- 취재 과제

function recentRescued(state) {
  return [...guildLedger(state).done.values()].filter(info => !info.named && info.person?.origin).slice(-3).reverse();
}

function recentLeaders(state) {
  const seen = new Set(), list = [];
  for (const info of [...expeditionLedger(state).done.values()].reverse()) {
    if (seen.has(info.leader)) continue;
    seen.add(info.leader);
    list.push(info);
    if (list.length >= 3) break;
  }
  return list;
}

// 주제의 인물 후보. 구한 사람과 원정 대장은 게임 상태에서 고른다.
function topicPeople(state, topic) {
  if (topic.id === 'returned') return recentRescued(state).map(info => ({name:info.person.name, origin:info.person.origin, generated:true,
    say:info.floor + '층에서 들것에 실려 나왔어요. 지금은 다시 ' + info.person.job + ' 일을 해요.',
    more:(info.solo ? '혼자 와 준 분' : '구조 짝이었던 ' + info.partner + ' 씨') + '한테도 고맙다고 전해 주세요.', floor:info.floor}));
  if (topic.id === 'afterword') return recentLeaders(state).map(info => ({name:info.leader,
    say:'「' + (info.title || '원정') + '」 말인가요. ' + (info.note ? info.note + '.' : '일은 잘 끝났어요.'),
    more:'다음 공고에도 일손이 필요하면 길드에 붙일게요.'}));
  return Object.entries(topic.people).map(([name, lines]) => ({name, ...lines}));
}

function topicOpen(state, topic) {
  if (topic.need === 'explored38') return Boolean(state.tower?.exploredFloors?.includes(38));
  if (topic.need === 'rescue') return recentRescued(state).length > 0;
  if (topic.need === 'expedition') return recentLeaders(state).length > 0;
  return true;
}

export function issueAssignments(state, issue = issueOf(today(state))) {
  const open = GAZETTE_TOPICS.filter(topic => topicOpen(state, topic));
  const seed = hashSeed(state.id || 'slot', 'gazette', issue);
  // 구조·원정 주제가 열려 있으면 먼저 하나 넣는다(이어지는 고리, 6절).
  const linked = open.filter(topic => topic.need === 'rescue' || topic.need === 'expedition');
  const rest = open.filter(topic => !linked.includes(topic)).sort((a, b) => hashSeed(seed, a.id) - hashSeed(seed, b.id));
  const picked = [...(linked.length ? [linked[seed % linked.length]] : []), ...rest].slice(0, ARTICLES_PER_ISSUE);
  return picked.map(topic => ({topic, people:topicPeople(state, topic)}));
}

// 인물이 허락하는 만큼(5.2). 서먹 이하는 거절, 얼굴만은 익명, 아는 사이는 이름, 동료 이상은 한 마디 더.
export function interviewTier(state, person) {
  if (person.generated) return 'name';
  const score = characterAffinities(state).get(person.name)?.score ?? 0;
  return score < 0 ? 'refuse' : score < 10 ? 'anon' : score < 30 ? 'name' : 'more';
}

// 그 인물을 지금 여기서 취재할 수 있는지. 장면에 함께 있거나, 지점 단골이거나, 그 사람이 드나드는 마을·층에 있을 때.
export function interviewWhere(state, person) {
  if (person.generated) return {ok:state.place === person.origin, where:placeById[person.origin]?.name || person.origin};
  const present = new Set([state.companion, state.encounter, ...(state.scenePeople || []), ...travellingParty(state)].filter(Boolean));
  if (present.has(person.name)) return {ok:true, where:'이 장면'};
  if (npcOnActivity(state, person.name)) return {ok:false, where:'독립 활동을 마친 뒤'};
  const branch = currentGuildBranch(state);
  if (branch?.regulars.some(([name]) => name === person.name)) return {ok:true, where:branch.name};
  const haunts = (hauntsOf.get(person.name) || []).filter(id => placeById[id]);
  if (haunts.includes(state.place)) return {ok:true, where:placeById[state.place].name};
  const home = GUILD_BRANCHES.find(entry => entry.regulars.some(([name]) => name === person.name));
  return {ok:false, where:home ? home.name : haunts.map(id => placeById[id].name).slice(0, 2).join(' · ') || '그 사람이 드나드는 곳'};
}

export function gazetteDeskView(state) {
  const issue = issueOf(today(state));
  const articles = gazetteOf(state).articles.filter(a => a.issue === issue);
  const assignments = issueAssignments(state, issue).map(({topic, people}) => {
    const article = articles.find(a => a.topic === topic.id) || null;
    return {id:topic.id, name:topic.name, review:Boolean(topic.review), article,
      people:people.map(person => ({...person, tier:interviewTier(state, person), ...interviewWhere(state, person)}))};
  });
  return {issue, publishDay:publishDay(issue), today:today(state), assignments,
    submitted:articles.filter(a => a.status === 'submitted').length, atBranch:Boolean(currentGuildBranch(state)), revision:state.field?.revision ?? 0};
}

// 사고·구조 기사 검토(5.4)에서 태사랑이 전해 오는 답. 「고개를 끄덕였어요」와 「좋다고 했어요」.
export function consentAnswer(state, article) {
  return hashSeed(state.id || 'slot', 'consent', article.issue, article.person) % 2 ? 'nod' : 'yes';
}

// ---------------------------------------------------------------- 행동

export function performGazetteAction(state, {type, id, choice, form = {}}) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  const gazette = ensureGazette(state);
  const issue = issueOf(today(state));
  if (type === 'guild-interview') {
    const assignment = issueAssignments(state, issue).find(entry => entry.topic.id === id);
    if (!assignment) throw Error('이번 호 취재 과제가 아니야.');
    if (gazette.articles.some(a => a.issue === issue && a.topic === id)) throw Error('이 과제는 이미 취재했어.');
    if (gazette.articles.filter(a => a.issue === issue).length >= ARTICLES_PER_ISSUE) throw Error('한 호에는 기사 세 편까지 쓸 수 있어.');
    const person = assignment.people.find(entry => entry.name === choice);
    if (!person) throw Error('취재할 인물을 다시 골라 줘.');
    const where = interviewWhere(state, person);
    if (!where.ok) throw Error(withTopic(person.name) + ' 지금 여기 없어. ' + where.where + '에서 취재할 수 있어.');
    const tier = interviewTier(state, person);
    if (tier === 'refuse') throw Error(withSubject(person.name) + ' 고개를 젓는다. "회보에 실릴 얘기는 없어요." 사이가 서먹해 취재를 거절했다.');
    gazette.articles.push({issue, topic:id, person:person.name, tier, status:'interviewed', day:today(state), say:person.say,
      ...(tier === 'more' && person.more ? {more:person.more} : {})});
    while (gazette.articles.length > MAX_ARTICLES) gazette.articles.shift();
    advanceWorldClock(state, INTERVIEW_MINUTES);
    const quote = tier === 'anon' ? '"이름은 빼 주세요." ' : '';
    return {text:'회보 취재 · ' + assignment.topic.name + ' · ' + person.name + '. ' + quote + '"' + person.say + '"' + (tier === 'more' && person.more ? ' "' + person.more + '"' : '') + ' (' + INTERVIEW_MINUTES + '분)',
      extra:{guildArticle:{action:'interview', issue, topic:id, person:person.name}}};
  }
  if (type === 'guild-article-drop') {
    const index = gazette.articles.findIndex(a => a.issue === issue && a.topic === id && a.status === 'interviewed');
    if (index < 0) throw Error('넘기지 않은 원고만 버릴 수 있어.');
    gazette.articles.splice(index, 1);
    return {text:'취재 메모를 접어 둔다. 이 과제는 다시 취재할 수 있다.', extra:{guildArticle:{action:'drop', issue, topic:id}}};
  }
  if (type === 'guild-article-submit') {
    if (!currentGuildBranch(state)) throw Error('원고는 길드 지점 창구에서 넘긴다.');
    const article = gazette.articles.find(a => a.issue === issue && a.topic === id && a.status === 'interviewed');
    if (!article) throw Error('넘길 원고가 없어. 먼저 취재해 줘.');
    const topic = gazetteTopicById.get(id);
    const angle = angleById.get(form.angle || choice);
    if (!angle) throw Error('기사 각도를 골라 줘.');
    const title = String(form.title ?? '').replace(/\s+/gu, ' ').trim().slice(0, TITLE_MAX) || defaultTitle(topic, article);
    let minutes = 0, review = '';
    if (topic.review) {
      const wording = REVIEW_WORDINGS.find(row => row.id === form.wording);
      if (!wording) throw Error('주연호가 고르게 한 문장을 골라 줘.');
      const consent = consentAnswer(state, article);
      const anon = consent === 'nod' ? form.anon === 'anon' : false;
      article.wording = wording.id;
      article.anon = anon;
      minutes = REVIEW_MINUTES;
      review = ' 검토 · 주연호가 ' + wording.label + '로 문장을 고른다. 태사랑이 다녀와 전한다. "' + (consent === 'nod' ? '고개를 끄덕였어요.' : '좋다고 했어요.') + '"'
        + (anon ? ' 이름은 빼기로 했다.' : '') + ' 연혜성이 찻잔을 내려놓으며 "망설인 건 거기까지죠?" 한다.';
    }
    article.angle = angle.id;
    article.title = title;
    article.status = 'submitted';
    if (!Number.isSafeInteger(state.field.coins + ARTICLE_COINS)) throw Error('보유금이 저장 한도에 도달했어.');
    state.field.coins += ARTICLE_COINS;
    const full = gazette.articles.filter(a => a.issue === issue && a.status === 'submitted').length === ARTICLES_PER_ISSUE;
    if (full) state.items[GAZETTE_COPY_ITEM.id] = (state.items[GAZETTE_COPY_ITEM.id] || 0) + 1;
    if (minutes) advanceWorldClock(state, minutes);
    const cast = hauntsOf.has(article.person) && article.tier !== 'anon' && !article.anon;
    return {text:'원고 넘기기 · 「' + title + '」(' + topic.name + ' · ' + angle.label + ').' + review + ' 제' + issue + '호(등반 ' + publishDay(issue) + '일차 아침 발행)에 실린다. '
      + formatMoney(ARTICLE_COINS) + ' 원고료' + (cast ? ' · ' + article.person + ' 호감도 +2' : '') + (full ? ' · 이번 호 표지에 이름이 실린다 · ' + GAZETTE_COPY_ITEM.name + ' ×1' : '')
      + ' 획득 · 원정 +' + ARTICLE_XP + ' XP.',
    extra:{guildArticle:{action:'submit', issue, topic:id, person:article.person}, ...(cast ? {questAffinity:{person:article.person, points:2}} : {})}};
  }
  throw Error('알 수 없는 회보 행동이야.');
}

function defaultTitle(topic, article) {
  return topic.name + ', ' + (article.tier === 'anon' ? '이름 없는 한 사람' : article.person) + '의 말';
}

export function gazetteXp(log = []) {
  const keys = new Set();
  for (const line of log) {
    const a = line?.role === 'system' ? line.guildArticle : null;
    if (a?.action === 'submit' && Number.isSafeInteger(a.issue) && typeof a.topic === 'string') keys.add(a.issue + ':' + a.topic);
  }
  return ARTICLE_XP * keys.size;
}

// ---------------------------------------------------------------- 발행된 호

export function publishedIssues(state, limit = 5) {
  const latest = issueOf(today(state)) - 1;
  const list = [];
  for (let n = latest; n >= 1 && list.length < limit; n--) list.push(n);
  return list;
}

export function gazetteIssue(state, issue) {
  return derivedView(state, 'gazette-issue:' + issue, s => buildIssue(s, issue));
}

function articleBody(state, article) {
  const topic = gazetteTopicById.get(article.topic);
  const angle = angleById.get(article.angle) || ANGLES[0];
  const named = article.tier !== 'anon' && !article.anon;
  const who = named ? article.person : '이름을 밝히지 말아 달라는 한 사람';
  const parts = [];
  if (topic.review) {
    const wording = article.wording === 'late' ? '귀환 예정을 넘겼다' : '귀환 예정이 지났다';
    parts.push((named ? withTopic(article.person) : '장부의 한 사람은') + ' ' + wording + '. 길드가 행선지를 알고 있었다.');
  }
  if (angle.id === 'fact') parts.push(withSubject(who) + ' 말했다. "' + article.say + '"');
  else if (angle.id === 'people') parts.push(who + '의 말에는 그 사람의 하루가 묻어 있었다. "' + article.say + '"');
  else parts.push('기자가 묻자 ' + withSubject(who) + ' 잠깐 웃었다. "' + article.say + '" 기자도 따라 웃었다.');
  if (article.more && named) parts.push('그리고 한마디를 더 보탰다. "' + article.more + '"');
  return parts.join(' ');
}

function buildIssue(state, issue) {
  const [from, to] = issueRange(issue);
  const playerName = state.player?.name || '등반자';
  const articles = gazetteOf(state).articles.filter(a => a.issue === issue && a.status === 'submitted')
    .map(a => ({topic:gazetteTopicById.get(a.topic).name, title:a.title, angle:angleById.get(a.angle)?.label || '', body:articleBody(state, a),
      person:a.person, named:a.tier !== 'anon' && !a.anon}));
  const seed = hashSeed(state.id || 'slot', 'gazette-issue', issue);
  const dayOf = minute => adventureDay(state.clock, minute) + 1;
  const rescues = [...guildLedger(state).done.values()].filter(info => Number.isSafeInteger(info.minute) && dayOf(info.minute) >= from && dayOf(info.minute) <= to);
  const expeditions = [...expeditionLedger(state).done.values()].filter(info => Number.isSafeInteger(info.day) && info.day >= from && info.day <= to);
  const changedRoads = [
    ...rescues.filter(info => info.kind === 'vanished').map(info => info.floor + '층에서 주저앉은 골목을 지나 사람을 데려왔다. 옛 골목 이름은 지도 여백에 남긴다.'),
    ...expeditions.filter(info => info.id === 'gx03').map(() => '주저앉은 층의 길드 지도를 고쳤다. 지붕 위와 지붕 아래가 한 장에 맞는다.'),
  ];
  const highest = highestCleared(state);
  const issuePubEpoch = state.clock ? worldEpochForAdventureDay(state.clock, publishDay(issue) - 1, 8 * 60) : 0;
  const guest = state.clock ? sharedGazetteGuestSnapshot(state, issuePubEpoch) : {bets: [], guestArticles: []};
  const guestBets = guest.bets.map((b, idx) => ({
    who: b.who,
    line: '지금 ' + b.highestFloor + '층 · 다음 층 배당 1.' + (3 + ((seed + idx) % 6)),
  }));
  const bets = [
    {who:playerName, line:'지금 ' + highest + '층 · 다음 층 배당 1.' + (2 + seed % 7)},
    ...guestBets,
    ...[0, 1].slice(0, Math.max(1, 2 - guestBets.length)).map(i => ({who:BET_PARTIES[(seed + i * 3) % BET_PARTIES.length], line:'배당 ' + (2 + (seed >>> (i + 2)) % 4) + '.' + ((seed >>> (i + 5)) % 10)})),
  ];
  const council = [...(state.log || [])].reverse().find(line => line?.role === 'system' && line.worldEvent?.resolved);
  const nextStories = expeditionPostings(state, GUILD_BRANCHES[0]).filter(entry => entry.kind === 'story' && !entry.accepted).map(entry => '「' + entry.title + '」 · ' + entry.leader + ' · ' + entry.floorName);
  const columns = [
    {id:'roads', name:'바뀐 길', by:'단우주', lines:changedRoads.length ? changedRoads : ['지난 열흘 동안 길드 지도에 새로 그을 줄은 없었다. 바깥 길은 사흘이면 달라지니 늘 어제 지도로 읽을 것.']},
    {id:'omen', name:'짧은 징조', by:'하늘', lines:[OMENS[seed % OMENS.length]]},
    {id:'bets', name:'내기판 배당', by:'위재이', lines:bets.map(bet => bet.who + ' — ' + bet.line)},
    {id:'lost', name:'유실물 공고', by:'소해', lines:[LOST_NOTICES[(seed >>> 3) % LOST_NOTICES.length] + ' 감정대에 맡겨져 있다. 주인은 소해에게.']},
    {id:'mail', name:'우편 소식', by:'원새벽 · 모로', lines:[MAIL_NOTES[(seed >>> 5) % MAIL_NOTES.length]]},
    {id:'returned', name:'돌아온 이름', by:'본부 서기', lines:rescues.length ? rescues.map(info => (info.named ? (info.person?.name || '') : info.person?.name + '(' + (placeById[info.person?.origin]?.name || '') + ')') + ' · ' + info.floor + '층에서 돌아왔다.')
      : ['지난 열흘 동안 장부에서 붉은 줄을 그은 이름은 없었다.']},
    {id:'next', name:'다음 원정', by:'본부 서기', lines:nextStories.length ? nextStories : ['다음 열흘에 붙을 이야기 공고는 아직 없다. 정기 공고는 지점마다 사흘에 하나.']},
    {id:'council', name:'회합 기록', by:'위새봄', lines:[council ? String(council.text || '').slice(0, 80) : '지난 열흘 종루 소식 회합은 조용했다.']},
    ...(guest.guestArticles.length ? [{
      id:'peers',
      name:'동료 등반자 기고',
      by:'지부 통신',
      lines:guest.guestArticles.map(a => `「${a.title}」 (${a.author} 기고${a.person ? ' · ' + a.person + ' 취재' : ''})${a.say ? ' — "' + a.say + '"' : ''}`),
    }] : []),
    ...(() => {
      const hall = state.field?.guild?.hall;
      const unlockedClubs = GUILD_CLUB_DRESSCODES.filter(c => hall?.seenBanters?.includes(c.id));
      const hungFrames = (hall?.frames || []).filter(Boolean);
      if (!unlockedClubs.length && !hungFrames.length) return [];
      return [{
        id:'lounge',
        name:'휴게실 동정',
        by:'태사랑 · 연혜성',
        lines:[
          ...unlockedClubs.slice(-2).map(c => c.gazetteLine || `「${c.name}」 차림을 맞춘 단원들이 휴게실 탁자에 모여 한참 이야기를 나누었다.`),
          ...hungFrames.slice(-1).map(f => `휴게실 벽 액자에 새 기념 화폭 「${f.title}」이 걸렸다.`),
        ],
      }];
    })(),
  ];
  return {issue, name:GAZETTE_NAME, publishDay:publishDay(issue), range:[from, to], articles, cover:articles.length >= ARTICLES_PER_ISSUE ? playerName : null, columns,
    expeditionsDone:expeditions.length};
}

// 장면 문맥: 지금 장면에 있는 사람이 최근 회보에 실렸으면 한 줄. 최근 기사 제목 하나.
export function gazettePrompt(state) {
  const latest = publishedIssues(state, 1)[0];
  if (!latest) return null;
  const present = new Set([state.companion, state.encounter, ...(state.scenePeople || []), ...travellingParty(state)].filter(Boolean));
  const articles = gazetteOf(state).articles.filter(a => a.issue === latest && a.status === 'submitted');
  const featured = articles.filter(a => present.has(a.person) && a.tier !== 'anon' && !a.anon)
    .map(a => withTopic(a.person) + ' 길드 회보 제' + latest + '호 기사 「' + a.title + '」에 실렸다. 다음 만남 인사에서 한 번 언급할 수 있다.');
  const headline = articles[0] ? '최근 회보 기사: 「' + articles[0].title + '」' : null;
  return featured.length || headline ? {featured, headline} : null;
}

export const GAZETTE_ITEMS = Object.freeze([GAZETTE_COPY_ITEM]);

// 장면 서술에 넣을 길드 문맥 전체(구조·원정·사이 기록·회보).
export function guildSceneContext(state) {
  const base = guildPromptContext(state);
  const gazette = gazettePrompt(state);
  if (!gazette) return base;
  return {guild:{...(base.guild || {}), gazette}};
}
