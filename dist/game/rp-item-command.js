import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {findFixedItem,grantDynamicItem} from './field-kit.js';
import {extractCurrencyTotal,parseKoreanNumber} from './rp-currency.js';
import {uncertaintyFor} from './rp-evidence.js';
import {normalizeRpItemName} from './rp-commands.js';

const uncertain=uncertaintyFor('item');
const quotes=/“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const nonPurchase=/(?:선물|증정|무료|공짜|무상|덤으로|외상|빌려|예약금|계약금|(?:숙박|수리|치료|입장|통행)비|요금|팁)/u;
const refused=/(?:구매하|구입하|사지|받지|건네지|챙기지|결제하|지불하)(?:지)?\s*(?:않|못)|거절|무산|취소|환불|되물렸|돌려보냈|아직|(?:(?:구매|구입|수령|결제)하|사|받|건네|챙기|담|넣)(?:려(?:고|던|했)|기로|고\s*싶)/u;
const payment=/(?:대금|물건값|값)(?:을|를)?\s*(?:치렀|치른다|치르[고며]|냈|낸다|지불|건넸)|(?:지불|결제|계산)(?:을\s*(?:끝냈|마쳤)|했|하였|한다|하고|하며)|(?:동화|은화|금화|보석|동전).{0,18}?(?:을|를)\s*(?:냈|낸다|내고|건넸|건네고|올려놓았)/u;
const buy=/(?:구매|구입|장만)(?:했|하였|한다|하고|하며|해\s*(?:챙겼|챙긴다|넣었|넣는다))|샀(?:다|고|으며|는데)|사\s*(?:들였|들인다|들여|서\s*(?:챙겼|받았|넣었))/u;
const take=/(?:건네받|넘겨받|수령했|수령한다|받았|받는다|받고|받으며|받아\s*(?:들|쥐|챙|가방|품에)|챙겼|챙긴다|손에\s*(?:쥐었|쥔다|넣었)|(?:가방|짐꾸러미|주머니|품)에\s*(?:넣었|넣는다|담았|담는다|들어갔|담겼))/u;
const give=/(?:건네\s*(?:주었|줬|준다|주고)|건넸|건넨다|건네고|넘겨\s*(?:주었|줬|준다)|넘겼|쥐여\s*(?:주었|줬|준다)|건네어진|인도(?:했|하였다|되었|됐다))/u;
const wear=/(?:끼웠|끼운다|끼우고|끼우며|꼈|낀다|끼워\s*(?:주었|줬|준다|주고|주며|졌|진다))/u;
const wearForAnother=/끼워\s*(?:주었|줬|준다|주고|주며|졌|진다)/u;
const receiveRing=/(?:받아(?:\s|들)|건네받|넘겨받|받았|받는다|받고|받으며|수령했)/u;
const shareRing=/나누어\s*(?:가졌|가진다)|나눠\s*(?:가졌|가진다)|주고받았|주고받는다/u;
const shared=/서로|각자|하나씩|한\s*개씩|나누어|나눠/u;
const pairMember='[\\p{L}\\p{N}·]{1,24}';
const pairLink='(?:와|과|랑|이랑|하고|및)\\s+';
const anonymousPair='(?:두\\s*사람|두\\s*분|둘|그들|둘이서)';
const impliedPair=new RegExp(`(?:^|[\\s,，])${anonymousPair}(?:이|가|은|는|도|이서)?\\s`,'u');
const ringExchange=/서로|각자|하나씩|주고받|교환|나누|함께\s*(?:반지를|끼우|꼈)/u;
const presentedPair=/^\s*[\]」』”]?\s*(?:한|1)\s*쌍(?:이|은)?\s+(?:놓여|들어|담겨)\s*있(?:다|었다)[.!。！]*\s*$/u;
const nextSentenceShare=new RegExp(`^\\s*((?:${anonymousPair}|${pairMember}${pairLink}${pairMember})(?:은|는|이|가))\\s+`+
  '(?:(?:그\\s+)?반지를\\s+)?(?:하나씩|한\\s*개씩)\\s*(?:나누어|나눠)\\s*','u');
const singleRing=/^\s*[\]」』”]?\s*(?:한|1)\s*개(?!씩)(?=\s|[을를이가는은.,!?]|$)/u;
const triedOrOwned=/(?:이미|기존에|원래|예전에|지난번에).{0,25}(?:끼|꼈|착용|소유|받았|가졌)|(?:끼고|차고|가지고|갖고)\s*있던|(?:다시|도로)\s*(?:끼|꼈)|(?:껴|끼워)\s*보(?:았|려고|려|는|고|기|자)|껴\s*봤|시험\s*삼아|잠깐\s*(?:끼|꼈)|빌려|번갈아|교대로|끼우(?:지|려고|려다|고\s*싶)|끼워\s*(?:주지|주려|줄까)|착용(?:하지|하려)|(?:꼈|끼웠)다고\s*(?:말|전하|듣)/u;
const subject=/(?<![\p{L}\p{N}])([\p{L}\p{N}·]+?)(?:은|는|이|가)(?=\s|[,，])/gu;
const settings=/^(?:상점|시장|거리|가격|대금|값|돈|동화|은화|금화|동전|손|계산대|가방|주머니|짐|물건|이번|그것|이것|한쪽|[0-9]+|개|병|자루|권|개수|두께|하나)$/u;
const relative=/^\s*(?:내민|내놓은|놓아둔|건넨|건네준|가져온|들고\s*온)\s/u;
const anotherObject=/(?:뒤|다음|다가|며|고)(?:에)?\s+[^,，.!?]{1,45}(?:을|를)\s*$/u;
const nonNames=/^(?:것|물건|아이템|소지품|도구|돈|동화|은화|금화|동전|보석|값|대금)$/u;
const quantityWord='[0-9]+|[가-힣]+';
const unit='(?:개|병|자루|송이|묶음|권|장|알|덩이|갑|봉지|봉|벌|켤레|잔|그릇|쪽|조각|마리|통|대|채|세트)';
const itemNameEnd='(?=$|[^\\p{L}\\p{N}]|(?:을|를|이|가|은|는|도|만|의|과|와|랑)(?=$|\\s|[,，.!?]))';
const escapePattern=text=>text.replace(/[.*+?^${}()|[\]\\]/gu,'\\$&');
const itemKey=text=>String(text ?? '').normalize('NFKC').replace(/\s+/gu,'').toLowerCase();
const ringLabel=/(?:반\s*지|(?:약혼|결혼|커플)\s*링)$/u;
const accessoryAlias=/^(?:악세사리|악세서리|액세사리|액세서리)$/u;
const genericRingNames={
  nameInText:new RegExp('(?:반\\s*지|링)'+itemNameEnd,'gu'),
  isLabel:label=>/^[\p{L}\p{N} ·-]{0,38}(?:반\s*지|링)$/u.test(label.trim()),
};

function purchaseNames(name,fixed) {
  const aliases=[...new Set([name,fixed?.name].filter(label=>label && label!==fixed?.id))];
  const words=aliases.sort((a,b)=>b.length-a.length).map(label=>[...label.replace(/\s+/gu,'')].map(escapePattern).join('\\s*'));
  return {ring:aliases.some(label=>ringLabel.test(label)),
    isLabel:label=>aliases.some(name=>itemKey(name)===itemKey(label)),
    nameInText:new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})`+itemNameEnd,'giu')};
}

function playerPatterns(state) {
  const names=[state.player.name,'등반자','플레이어','당신','너'].filter(Boolean).map(escapePattern).join('|');
  const ringNames=names+'|네';
  const ringOwner=`(?<![\\p{L}\\p{N}])(?:${ringNames})`;
  return {
    ownSubject:new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})(?=(?:은|는|이|가)(?:\\s|[,，]))`,'gu'),
    recipient:new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})(?:에게|한테|께|의?\\s*(?:손|가방|품)에)(?=$|\\s|[,，])`,'u'),
    ringSubject:new RegExp(`${ringOwner}(?=(?:은|는|이|가)(?:\\s|[,，]))`,'gu'),
    finger:new RegExp(`${ringOwner}(?:의)?\\s*(?:(?:왼|오른)(?:쪽)?\\s*(?:손(?:의)?\\s*)?)?(?:(?:네|넷째|네\\s*번째)\\s*)?(?:약지|손가락)에(?=$|\\s|[,，])`,'u'),
    joint:new RegExp(`(?:${ringOwner}${pairLink}${pairMember}|${pairMember}${pairLink}(?:${ringNames}))(?:은|는|이|가)(?=\\s|[,，])`,'u'),
    namedPair:new RegExp(`${pairMember}${pairLink}${pairMember}(?:은|는|이|가|(?=[,，]))(?=\\s|[,，])`,'u'),
  };
}

function statedActor(prefix,patterns) {
  const tags=prefix.replace(patterns.ownSubject,'등반자');
  let actor=null;
  for (const match of tags.matchAll(subject)) {
    const name=match[1];
    if (name==='등반자') actor='player';
    else if (!settings.test(name) && !/(?:하|되|있|없|많|작|크|부른|고른|낡)$/u.test(name) &&
        !relative.test(tags.slice(match.index+match[0].length))) actor='other';
  }
  return actor;
}

function quantityIn(sentence,match) {
  const start=match.index, end=start+match[0].length;
  const trailing=sentence.slice(end);
  const counted=new RegExp(`^\\s*(?:(?:을|를|이|가|은|는|도|만)\\s*)?(${quantityWord})\\s*${unit}(?=$|[^\\p{L}\\p{N}]|을|를|이|가|은|는)`, 'u').exec(trailing);
  const multiplier=/^\s*[×xX*]\s*(\d+)/u.exec(trailing);
  const leading=new RegExp(`(?:^|\\s)(${quantityWord})\\s*${unit}(?:의)?\\s*$`, 'u').exec(sentence.slice(0,start));
  const raw=(multiplier || counted || leading)?.[1];
  return raw ? parseKoreanNumber(raw) || 0 : 1;
}

function* evidenceSentences(lines,names) {
  for (const line of lines) {
    const narrative=line.text.normalize('NFKC').replace(quotes, text=>
      names.isLabel(text.slice(1,-1)) ? ' '+text.slice(1,-1)+' ' : ' '.repeat(text.length));
    for (const part of narrative.matchAll(/[^.!?。！？\n]+[.!?。！？]*/gu)) yield {sentence:part[0],line,offset:part.index};
  }
}

function itemReference(line,offset,mention) {
  return line.id+':'+(offset+mention.index+mention[0].length);
}

function purchaseEvidence(lines,names,patterns) {
  let paid=false;
  let previousActor=null;
  const acquired=[];
  for (const {sentence,line,offset} of evidenceSentences(lines,names)) {
    if (uncertain.test(sentence) || refused.test(sentence) || nonPurchase.test(sentence)) continue;
    const paymentVerb=payment.exec(sentence);
    if (paymentVerb && (statedActor(sentence.slice(0,paymentVerb.index),patterns) ?? previousActor)!=='other' &&
        (extractCurrencyTotal(sentence)>0 || /대금|물건값|값|결제|계산/u.test(paymentVerb[0]))) paid=true;
    for (const mention of sentence.matchAll(names.nameInText)) {
      const suffix=sentence.slice(mention.index+mention[0].length);
      const offer=buy.exec(suffix);
      const receive=take.exec(suffix);
      const handover=give.exec(suffix);
      const verb=[offer,receive,handover].filter(Boolean).sort((a,b)=>a.index-b.index)[0];
      if (!verb || verb.index>100) continue;
      const gap=suffix.slice(0,verb.index);
      if (statedActor(gap,patterns) || anotherObject.test(gap)) continue;
      const before=sentence.slice(0,mention.index);
      const actor=statedActor(before,patterns) ?? previousActor;
      const toPlayer=patterns.recipient.test(before+' '+gap);
      if (verb===handover ? !toPlayer : actor==='other' && (verb===offer || !toPlayer)) continue;
      const quantity=quantityIn(sentence,mention);
      // A shortened name can match the same item mention as its full name.
      const reference=itemReference(line,offset,mention);
      if (quantity>0) acquired.push({quantity,direct:verb===offer,name:mention[0],evidence:sentence.trim(),reference});
    }
    previousActor=statedActor(sentence,patterns) ?? previousActor;
  }
  return acquired.filter(hit=>hit.direct || paid).reduce((max,hit)=>hit.quantity>(max?.quantity || 0) ? hit : max,null);
}

function* ringEvidence(lines,names,patterns,declaration) {
  const words=typeof declaration==='string' ? declaration.replace(quotes,' ') : '';
  const ringActor={ownSubject:patterns.ringSubject};
  const namedPair=patterns.joint.test(words);
  const declaredExchange=/반지/u.test(words) && ringExchange.test(words) && !uncertain.test(words) && !refused.test(words) &&
    !triedOrOwned.test(words) && (namedPair || statedActor(words,ringActor)!=='other' || impliedPair.test(words));
  const includesPlayer=clause=>patterns.joint.test(clause) ||
    (declaredExchange && impliedPair.test(clause) && !patterns.namedPair.test(clause));
  let pair=null;
  for (const {sentence,line,offset} of evidenceSentences(lines,names)) {
    const precedingPair=pair;
    pair=null;
    if (uncertain.test(sentence) || refused.test(sentence) || triedOrOwned.test(sentence)) continue;
    const share=precedingPair && nextSentenceShare.exec(sentence);
    if (share && includesPlayer(share[1]+' ') && wear.exec(sentence.slice(share[0].length))?.index===0) {
      yield {...precedingPair,quantity:2,evidence:precedingPair.evidence+' '+sentence.trim()};
    }
    for (const mention of sentence.matchAll(names.nameInText)) {
      const before=sentence.slice(0,mention.index);
      const suffix=sentence.slice(mention.index+mention[0].length);
      const finding={name:mention[0],evidence:sentence.trim(),reference:itemReference(line,offset,mention)};
      if (presentedPair.test(suffix)) pair=finding;
      const placement=wear.exec(suffix);
      const distribution=shareRing.exec(suffix);
      const worn=distribution && (!placement || distribution.index<placement.index) ? distribution : placement;
      if (!worn || worn.index>100) continue;
      const gap=suffix.slice(0,worn.index);
      if (anotherObject.test(gap)) continue;
      const clause=before+' '+gap;
      const actor=statedActor(before,ringActor);
      const nextActor=statedActor(gap,ringActor);
      const paired=(shared.test(sentence) || worn===distribution) && includesPlayer(clause) &&
        !singleRing.test(suffix) && !/(?:하나의|(?:한|1)\s*개의)\s*$/u.test(before);
      const placed=worn===placement && ((actor==='other' || wearForAnother.test(worn[0])) && patterns.finger.test(clause) ||
        wearForAnother.test(worn[0]) && patterns.recipient.test(clause));
      const received=worn===placement && !wearForAnother.test(worn[0]) &&
        (nextActor ?? actor)==='player' && receiveRing.test(gap);
      if (paired || placed || received) yield {...finding,quantity:paired ? 2 : 1};
    }
  }
}

function uniqueRingEvidence(lines,patterns,declaration) {
  let found=null;
  for (const candidate of ringEvidence(lines,genericRingNames,patterns,declaration)) {
    if (found && candidate.reference!==found.reference) return {ambiguous:true};
    found=candidate;
  }
  return found;
}

function acquisitionEvidence(lines,names,patterns,action,paid) {
  const purchase=paid && purchaseEvidence(lines,names,patterns);
  const [ring]=names.ring ? ringEvidence(lines,names,patterns,action.text) : [];
  if (purchase && (!ring || purchase.quantity>ring.quantity || ring.quantity===1)) return {kind:'purchase',...purchase};
  return ring && {kind:'ring',...ring};
}

function findAcquisition(state,fixed,name,turn,patterns) {
  const paidIds=new Set(state.log.filter(line=>line.role==='system' && line.rpCurrencyOf &&
    line.currencyChange?.action==='spend' && Number.isSafeInteger(line.currencyChange.amount) && line.currencyChange.amount>0)
    .map(line=>line.rpCurrencyOf));
  const names=purchaseNames(name,fixed);
  let end=state.log.length;
  for (let index=end-1;index>=0;index--) {
    const action=state.log[index];
    if (action.role!=='player') continue;
    const paid=paidIds.has(action.id);
    if ((paid || names.ring) && (turn==null || turn===action.turn)) {
      const lines=state.log.slice(index+1,end).filter(line=>line.role==='gm' && line.turn===action.turn &&
        line.place===action.place && (!line.replyTo || line.replyTo===action.id));
      const evidence=acquisitionEvidence(lines,names,patterns,action,paid);
      if (evidence) return {action,lines,paid,...evidence};
      if (turn!=null && names.ring && !fixed) {
        const ring=uniqueRingEvidence(lines,patterns,action.text);
        if (ring?.ambiguous) throw Error(turn+'턴에 반지를 받은 기록이 여러 건 있어. 일지에 나온 이름으로 구분해 줘.');
        if (ring) return {action,lines,paid,...ring,kind:'ring',customName:true};
      }
    }
    end=index;
  }
  return null;
}

export function recoverPurchasedItem(state,{name,quantity,category,subcategory,description,optionText,turn}={}) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (combatEngaged(state) && !usesLegacyCombatRules(state)) throw Error('전투를 마친 뒤 가방에 기록해 줘.');
  const clean=normalizeRpItemName(name);
  if (!clean || clean.length>40 || /[\u0000-\u001f\u007f]/u.test(clean) || nonNames.test(clean)) throw Error('가방에 기록할 물품의 정확한 이름을 적어 줘.');
  if (turn!=null && (!Number.isSafeInteger(turn) || turn<0 || turn>state.turn)) throw Error('물품을 받은 턴 번호를 다시 확인해 줘.');
  if (quantity!=null && (!Number.isSafeInteger(quantity) || quantity<1 || quantity>99)) throw Error('수량은 1~99 사이의 정수로 적어 줘.');
  const fixed=findFixedItem(clean) || (['마력포션','마나포션','mp포션'].includes(itemKey(clean)) ? findFixedItem('작은 마력 포션') : null);
  const patterns=playerPatterns(state);
  const acquisition=findAcquisition(state,fixed,clean,turn,patterns);
  if (!acquisition) {
    if (turn!=null && !fixed && ringLabel.test(clean)) throw Error(turn+'턴에서 반지를 받거나 나눠 낀 장면을 찾지 못했어.');
    throw Error('등반자가 「'+(fixed?.name ?? clean)+'」을(를) 받은 장면을 찾지 못했어. 일지의 이름을 확인하거나 획득 턴을 적어 줘.');
  }
  const matchedName=fixed?.name ?? (acquisition.customName ? clean : acquisition.name);
  const uniqueSourceRing=acquisition.kind==='ring' && (acquisition.customName ||
    uniqueRingEvidence(acquisition.lines,patterns,acquisition.action.text)?.reference===acquisition.reference);
  const prior=state.log.filter(line=>{
    const original=line.rpItemOf===acquisition.action.id;
    if ((!original && line.rpItemRecoveryOf!==acquisition.action.id) || line.itemChange?.action!=='add') return false;
    const {id,name:recordedName}=line.itemChange;
    if ((fixed && id===fixed.id) || itemKey(recordedName)===itemKey(matchedName) || line.rpItemPurchaseRef===acquisition.reference) return true;
    if (typeof recordedName!=='string' || !recordedName.trim()) return false;
    if (original) {
      const recorded=acquisitionEvidence(acquisition.lines,purchaseNames(recordedName,null),patterns,acquisition.action,acquisition.paid);
      return recorded ? recorded.reference===acquisition.reference : uniqueSourceRing && ringLabel.test(recordedName);
    }
    return uniqueSourceRing && line.rpItemSourceTurn===acquisition.action.turn && ringLabel.test(recordedName);
  });
  const canonical=prior[0]?.itemChange.name ?? matchedName;
  const recorded=prior.reduce((sum,line)=>sum+(line.itemChange.quantity || 0),0);
  const remaining=acquisition.quantity-recorded;
  const sourceTurn=acquisition.action.turn;
  if (remaining<=0) throw Error(sourceTurn+'턴의 「'+canonical+'」은(는) 이미 전부 기록됐어.');
  const count=quantity ?? remaining;
  if (count>remaining) throw Error(sourceTurn+'턴에서 가방에 기록할 수 있는 수량은 '+remaining+'개야.');
  if (count>99) throw Error('한 번에 99개까지 기록할 수 있어. 수량을 적어 줘.');
  const existing=state.field.dynamicItems?.find(item=>itemKey(item.name)===itemKey(canonical));
  const itemCategory=category || prior[0]?.itemChange.category || (acquisition.kind==='ring' ? '장비' : undefined);
  const itemSubcategory=subcategory || prior[0]?.itemChange.subcategory;
  const normalizedSubcategory=accessoryAlias.test(itemSubcategory ?? '') &&
    (!itemCategory || ['장비','equipment','장신구·부적'].includes(itemCategory)) ? '장신구·부적' : itemSubcategory;
  const itemSpec=fixed ? {id:fixed.id} : existing ? {id:existing.id} : {
    category:itemCategory,subcategory:normalizedSubcategory,
    description,optionText,
  };
  const granted=grantDynamicItem(state,{name:canonical,quantity:count,...itemSpec});
  if (!granted) throw Error('이 물품은 가방에 기록할 수 없어. 보유 한도와 물품 이름을 확인해 줘.');
  state.field.revision++;
  const itemChange={action:'add',id:granted.id,name:granted.name,quantity:granted.quantity,
    category:granted.category,subcategory:granted.subcategory,categoryLabel:granted.categoryLabel};
  const purchased=acquisition.kind==='purchase';
  const origin=purchased ? '구매' : '획득';
  const receipt={id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,source:'local',
    text:'물품 기록 · ['+granted.categoryLabel+'] '+granted.name+' ×'+granted.quantity+' · '+sourceTurn+'턴 '+origin,
    fieldAction:'rp-item-recovery',fieldId:granted.id,rpItemRecoveryOf:acquisition.action.id,
    ...(purchased ? {rpItemPurchaseTurn:sourceTurn} : {rpItemSourceTurn:sourceTurn}),rpItemPurchaseRef:acquisition.reference,
    evidence:acquisition.evidence.slice(0,600),itemChange};
  state.log.push(receipt);
  return {itemChange,receipt,sourceTurn,...(purchased ? {purchaseTurn:sourceTurn} : {})};
}
