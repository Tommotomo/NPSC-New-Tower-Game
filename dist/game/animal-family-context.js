import {catById,coatLabel,recordSheet,recordBaseName} from './cat-data.js';
import {catNestState,isFixedNpcRecipient,petAdoptedInfo,petBirthInfo} from './cats.js';
import {backyardMinutes} from './world-clock.js';

const familyWords = /분양|새끼|출산|짝짓|교배|번식|동물|고양이|강아지|반려|멍멍|야옹|입양|생일/u;
const entry = rec=>rec?.stray || catById.get(rec?.id);
const nameOf = rec=>rec?.nickname || recordBaseName(rec) || '동물';
const description = rec=>{
  const animal=entry(rec);
  return {name:nameOf(rec),species:animal?.species==='dog' ? '강아지' : '고양이',
    coat:animal ? coatLabel(recordSheet(rec) || animal.sheet) : ''};
};

// 분양 기록은 소유 관계를 알려 준다. 그 동물이 현재 장면에 있다는 뜻은 아니다.
export function animalFamilyPromptContext(state,{present=[],words=''}={}) {
  const cats=state?.tower?.cats;
  if (!cats) return null;
  const text=String(words), people=new Set(present), general=familyWords.test(text);
  const relevant=(cats.homes || []).filter(rec=>people.has(rec.recipient.name) ||
    text.includes(rec.recipient.name) || text.includes(nameOf(rec)) || general);
  const rehomed=relevant.slice(-8).map(rec=>{
    const birth=petBirthInfo(state,rec);
    const adopted=petAdoptedInfo(state,rec);
    const fixedNpc=isFixedNpcRecipient(rec.recipient);
    return {
      id:rec.id,
      ...description(rec),
      ...(birth ? {birthday:birth.shortLabel,...(birth.iso ? {bornDate:birth.label} : {}),...(birth.today ? {isBirthdayToday:true} : {})} : {}),
      ...(adopted ? {adoptedDate:adopted.label} : {}),
      recipient:rec.recipient,
      recipientPresent:people.has(rec.recipient.name),
      ...(fixedNpc ? {fixedNpcAdopter:true} : {}),
    };
  });
  const breeding=cats.breeding;
  const showNursery=breeding && (general || catNestState(state).atNest ||
    breeding.parents.some(id=>text.includes(nameOf(cats.owned.find(rec=>rec.id===id)))));
  if (!rehomed.length && !showNursery) return null;
  return {
    ...(rehomed.length ? {rehomed,...(relevant.length>rehomed.length ? {remainingRehomed:relevant.length-rehomed.length} : {})} : {}),
    ...(showNursery ? {nursery:{parents:breeding.parents.map(id=>nameOf(cats.owned.find(rec=>rec.id===id))),
      remainingMinutes:Math.max(0,breeding.due-backyardMinutes(state.clock)),child:description(breeding.child)}} : {}),
  };
}
