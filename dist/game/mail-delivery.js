// 시계와 우편함이 같은 기관 우편 서식과 중복 방지 규칙을 사용한다.
import {INSTITUTION_MAIL_PROFILES} from './mail-data.js';

export function hash32(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function deterministicMailId(slotId, sender, cause, seq = 0) {
  const hex = hash32(`${slotId || 'slot'}|${sender}|${cause}|${seq}`).toString(16).padStart(8, '0');
  return `mail-${hex}-${seq}`;
}

// ------------------------------------------------------------------ 저장 구조 · 검증 · 이관

export function initialMail() {
  return {
    version: 1,
    settings: {frequency: '보통', loverGreetingDays: null, institutions: true, useGuide: false, letterModel: 'scene'},
    outbox: [],
    inbox: [],
    appointments: [],
    bodies: {},
    meta: {syncedAt: 0, seededTriggers: [], lastSeenDay: {}},
  };
}

export function markTrigger(mail, key) {
  if (mail.meta.seededTriggers.includes(key)) return false;
  mail.meta.seededTriggers.push(key);
  return true;
}

export function postInstitutionMail(mail, {slotId, playerName, now, dateText}, profKey, triggerKey, subject, must, templateParagraphs = null) {
  if (!markTrigger(mail, triggerKey)) return;
  const prof = INSTITUTION_MAIL_PROFILES[profKey];
  const id = deterministicMailId(slotId, prof.sender, triggerKey, 0);
  const entry = {
    id,
    kind: prof.kind,
    from: prof.sender,
    fromKind: 'institution',
    fromPlace: prof.fromPlace,
    cause: triggerKey,
    instId: profKey,
    sentAt: now,
    arriveAt: now + (prof.deliveryMinutes ?? (prof.modelWritten ? 180 : 60)),
    must,
    enclosed: null,
    appointment: null,
    openedAt: null,
    envelopeDesc: prof.envelope,
    formal: {sender: prof.sender, recipient: `등반자 ${playerName}`, subject, date: dateText},
    tone: '공문',
  };
  if (!mail.inbox.some(m => m.id === id)) mail.inbox.unshift(entry);
  // 통지(원고 서식)는 모델 호출 없이 원고를 즉시 보관해 둔다.
  if (!prof.modelWritten && templateParagraphs) {
    mail.bodies[id] = {
      greeting: `등반자 ${playerName} 귀하,`,
      paragraphs: templateParagraphs,
      closing: '통지는 별도 회신이 필요하지 않습니다.',
      signature: prof.sender,
      postscript: '',
      gist: subject.slice(0, 60),
      source: 'template',
      provider: '',
      model: '',
      writtenAt: now,
    };
  }
}

// 날짜를 여러 번 건넌 장면도 정산일별 원고를 따로 보관한다.
// 아직 확정하지 않은 장면의 우편이 원래 세이브에 섞이지 않도록 변경하는 부분만 복사한다.
export function postInterestNotices(original, slotId, playerName, payments) {
  const source = original ?? initialMail();
  if (source.settings.institutions === false) return source;
  const mail = {
    ...source,
    inbox:[...source.inbox],
    bodies:{...source.bodies},
    meta:{...source.meta, seededTriggers:[...(source.meta?.seededTriggers ?? [])]},
  };
  for (const {day, amount, balance, now, dateText} of payments) {
    const credit = amount.toLocaleString('ko-KR') + '동';
    const total = balance.toLocaleString('ko-KR') + '동';
    const subject = `예금 이자 ${credit} 입금 안내`;
    const paragraphs = [
      `등반 ${day + 1}일차에 예금 이자 ${credit}을 계좌에 입금했습니다.`,
      `입금 직후 예금 잔액은 ${total}입니다.`,
      '이번에 받으신 이자도 다음 정산부터 예금에 포함됩니다.',
    ];
    postInstitutionMail(mail, {slotId,playerName,now,dateText}, 'bank', `inst:bank:interest:${day}`,
      subject, [subject, `입금 직후 예금 잔액 ${total}`], paragraphs);
  }
  return mail;
}
