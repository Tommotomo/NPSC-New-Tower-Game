import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {findFixedItem,grantDynamicItem} from './field-kit.js';
import {extractCurrencyTotal,parseKoreanNumber} from './rp-currency.js';
import {uncertaintyFor} from './rp-evidence.js';
import {normalizeRpItemName} from './rp-commands.js';
import {witnessedFitting} from './rp-witnessed-fitting.js';

const uncertain=uncertaintyFor('item');
const quotes=/“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const nonPurchase=/(?:선물|증정|무료|공짜|무상|덤으로|외상|빌려|예약금|계약금|(?:숙박|수리|치료|입장|통행)비|요금|팁)/u;
const refused=/(?:구매하|구입하|사지|받지|건네지|챙기지|결제하|지불하)(?:지)?\s*(?:않|못)|거절|무산|취소|환불|되물렸|돌려보냈|아직|(?:(?:구매|구입|수령|결제)하|사|받|건네|챙기|담|넣)(?:려(?:고|던|했)|기로|고\s*싶)/u;
const payment=/(?:대금|물건값|값)(?:을|를)?\s*(?:치렀|치른다|치르[고며]|냈|낸다|지불|건넸)|(?:지불|결제|계산)(?:을\s*(?:끝냈|마쳤)|했|하였|한다|하고|하며)|(?:동화|은화|금화|보석|동전).{0,18}?(?:을|를)\s*(?:냈|낸다|내고|건넸|건네고|올려놓았)/u;
const buy=/(?:구매|구입|장만)(?:했|하였|한다|하고|하며|해\s*(?:챙겼|챙긴다|넣었|넣는다))|샀(?:다|고|으며|는데)|사\s*(?:들였|들인다|들여|서\s*(?:챙겼|받았|넣었))/u;
const take=/(?:건네받|넘겨받|수령했|수령한다|받았|받는다|받고|받으며|받아\s*(?:들|쥐|챙|가방|품에)|챙겼|챙긴다|손에\s*(?:쥐었|쥔다|넣었)|(?:가방|짐꾸러미|주머니|품)에\s*(?:넣었|넣는다|담았|담는다|들어갔|담겼))/u;
const give=/(?:건네\s*(?:주었|줬|준다|주고)|건넸|건넨다|건네고|넘겨\s*(?:주었|줬|준다)|넘겼|쥐여\s*(?:주었|줬|준다)|건네어진|인도(?:했|하였다|되었|됐다))/u;
const ringWear=/(?:끼웠|끼운다|끼우고|끼우며|꼈|낀다|착용(?:했|한다|하고)|(?:끼워|껴)\s*(?:주었|줬|준다|줍니다|주고|주며|졌|진다))/u;
const necklaceWear=/(?:걸었|건다|걸고|걸며|걸쳤|걸친다|걸치고|채웠|채운다|채우고|둘렀|두른다|두르고|맸|맨다|매고|착용(?:했|한다|하고)|(?:걸어|걸쳐|채워|둘러|매어|매)\s*(?:주었|줬|준다|줍니다|주고|주며|준\s*(?:뒤|다음|후)|졌|진다))/u;
const wearForAnother=/(?:끼워|껴|걸어|걸쳐|채워|둘러|매어|매)\s*(?:주었|줬|준다|줍니다|주고|주며|준\s*(?:뒤|다음|후)|졌|진다)/u;
const necklacePart=/(?:걸쇠|잠금쇠|잠금장치|고리|사슬|체인|양\s*끝)(?:을|를|이|가|은|는|도)?/u;
const necklaceClosure=/(?:잠갔|잠근다|잠그고|잠그며|여몄|여민다|여미고|맞물렸|맞물린다|닫았|닫는다|닫고|채웠|채운다|채우고|(?:잠가|여며|닫아|채워)\s*(?:주었|줬|준다|줍니다|주고|주며))/u;
const necklaceFinishingStep=/이어서|곧이어|뒤이어|그런\s*다음|마저|마지막으로/u;
const unfinishedNecklace=/(?:걸쳐|걸어|채워|둘러|잠가|여며)\s*(?:보(?:았|였|려고|려|고|며)|봤|주려|줄까|주지)|(?:걸쳤|걸었|채웠|잠갔)(?:던|을\s*때)|(?:걸어|걸쳐|채워)\s*(?:줄|주었던|주던|줬을)\s*때/u;
const reverseAccessoryDelivery=/(건넨|건네\s*준|넘겨\s*준|선물한|증정한|받은)\s*(?:것|물건|선물)(?:은|이|이자)\s*(?<labelPrefix>(?:[\p{L}\p{N}·-]{1,18}\s+){0,4})$/u;
const statedAccessory=/^\s*(?:(?:한|1|두|2)\s*(?:개|쌍))?\s*(?:였다|이었다|이다|였습니다)(?=$|[.!,?。\s])/u;
const receiveRing=/(?:받아(?:\s|들)|건네받|넘겨받|받았|받는다|받고|받으며|수령했)/u;
const gift=/(?:선물|증정)(?:했|하였|한다|하고|해\s*주었)|선물로\s*(?:주었|줬|준다)|건네(?:줍니다|주고)|건네고/u;
const shareRing=/나누어\s*(?:가졌|가진다)|나눠\s*(?:가졌|가진다)|주고받았|주고받는다/u;
const shared=/서로|각자|하나씩|한\s*개씩|나누어|나눠/u;
const pairMember='[\\p{L}\\p{N}·]{1,24}';
const pairLink='(?:와|과|랑|이랑|하고|및)\\s+';
const anonymousPair='(?:두\\s*사람|두\\s*분|둘|그들|둘이서)';
const impliedPair=new RegExp(`(?:^|[\\s,，])${anonymousPair}(?:이|가|은|는|도|이서)?\\s`,'u');
const ringExchange=/서로|각자|하나씩|주고받|교환|나누|함께\s*(?:차|매|걸|끼우|꼈|착용)/u;
const presentedPair=/^\s*[\]」』”]?\s*(?:한|1)\s*쌍(?:이|은)?\s+(?:놓여|들어|담겨)\s*있(?:다|었다)[.!。！]*\s*$/u;
const singleRing=/^\s*[\]」』”]?\s*(?:한|1)\s*개(?!씩)(?=\s|[을를이가는은.,!?]|$)/u;
const triedOrOwned=/(?:이미|기존에|원래|예전에|지난번에).{0,25}(?:끼|꼈|착용|소유|받았|가졌)|(?:끼고|차고|가지고|갖고)\s*있던|(?:다시|도로)\s*(?:끼|꼈)|(?:껴|끼워)\s*보(?:았|려고|려|는|고|기|자)|껴\s*봤|시험\s*삼아|잠깐\s*(?:끼|꼈)|빌려|번갈아|교대로|끼우(?:지|려고|려다|고\s*싶)|끼워\s*(?:주지|주려|줄까)|착용(?:하지|하려)|(?:꼈|끼웠)다고\s*(?:말|전하|듣)/u;
const accessoryUnfulfilled=/(?:걸어|채워|둘러|매어|껴|끼워)\s*(?:보았|봤|보려|주려|주지|줄까|주고\s*싶)|(?:걸|채우|끼우)(?:려고|려다|고\s*싶)|(?:받았|줬|끼웠|꼈|걸었|채웠)다고\s*(?:말|전하|듣)|돌려(?:줬|주었)|반납했/u;
const presentedAccessory=/(?:꺼냈|꺼내|열었다|열어|내밀|놓여|들어|담겨)\s*(?:있|보이|았|었|셨)?|(?:한|1)\s*쌍|(?:두|2)\s*개(?!씩)/u;
const twoCopies=/(?:한|1)\s*쌍|(?:두|2)\s*개(?!씩)|하나씩|한\s*개씩|서로(?:의)?/u;
const anaphoricAccessory=/(?:그\s*(?:것|걸|물건|장신구)|그것을|그걸|한쪽|나머지|다른\s*(?:하나|한\s*개)|한\s*짝|하나씩|한\s*개씩|서로|각자)/u;
const competingGift=/(?<![\p{L}\p{N}])(?:새|또\s*다른|또\s*하나|두\s*번째)\s/u;
const simpleModifier=/^(?:그|저|이|받은|건넨|건네받은|같은|서로의|각자의|한|두)$/u;
const subject=/(?<![\p{L}\p{N}])([\p{L}\p{N}·]+?)(?:은|는|이|가)(?=\s|[,，])/gu;
const settings=/^(?:상점|시장|거리|가격|대금|값|돈|동화|은화|금화|동전|손|계산대|가방|주머니|짐|물건|이번|그것|이것|한쪽|[0-9]+|개|병|자루|권|개수|두께|하나)$/u;
const relative=/^\s*(?:내민|내놓은|놓아둔|건넨|건네준|가져온|들고\s*온)\s/u;
const anotherObject=/(?:뒤|다음|다가|며|고)(?:에)?\s+[^,，.!?]{1,45}(?:을|를)\s*$/u;
const nonNames=/^(?:것|물건|아이템|소지품|도구|돈|동화|은화|금화|동전|보석|값|대금)$/u;
const quantityWord='[0-9]+|[가-힣]+';
const unit='(?:개|병|자루|송이|묶음|권|장|알|덩이|갑|봉지|봉|벌|켤레|잔|그릇|쪽|조각|마리|통|대|채|세트)';
const itemNameEnd='(?=$|[^\\p{L}\\p{N}]|(?:을|를|이|가|은|는|도|만|의|과|와|랑)(?=$|\\s|[,，.!?]))';
const accessoryNameEnd=`(?:${itemNameEnd}|(?=(?:였다|이었다|이다|였습니다)(?=$|[.!?,。\\s])))`;
const escapePattern=text=>text.replace(/[.*+?^${}()|[\]\\]/gu,'\\$&');
const itemKey=text=>String(text ?? '').normalize('NFKC').replace(/\s+/gu,'').toLowerCase();
const ringLabel=/(?:반\s*지|(?:약혼|결혼|커플)\s*링)$/u;
const necklaceLabel=/(?:목\s*걸이|펜\s*던트|팬\s*던트)(?:\s*\([^()]{1,24}\))?$/u;
const accessoryAlias=/^(?:악세사리|악세서리|액세사리|액세서리)$/u;
const accessories={
  ring:{label:ringLabel,token:'(?:반\\s*지|링)',wear:ringWear},
  necklace:{label:necklaceLabel,token:'(?:목\\s*걸이|펜\\s*던트|팬\\s*던트)',wear:necklaceWear},
};
const accessoryKind=name=>ringLabel.test(name) ? 'ring' : necklaceLabel.test(name) ? 'necklace' : null;

function genericAccessoryNames(kind) {
  const {token}=accessories[kind];
  const quotedLabel=new RegExp(`^[\\p{L}\\p{N} ·-]{0,38}${token}$`,'u');
  return {kind,generic:true,nameInText:new RegExp(token+accessoryNameEnd,'gu'),isLabel:label=>quotedLabel.test(label.trim())};
}

function purchaseNames(name,fixed) {
  const aliases=[...new Set([name,fixed?.name].filter(label=>label && label!==fixed?.id))];
  const words=aliases.sort((a,b)=>b.length-a.length).map(label=>[...label.replace(/\s+/gu,'')].map(escapePattern).join('\\s*'));
  const kind=aliases.map(accessoryKind).find(Boolean);
  return {kind,
    isLabel:label=>aliases.some(name=>itemKey(name)===itemKey(label)),
    nameInText:new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})`+(kind==='necklace' ? accessoryNameEnd : itemNameEnd),'giu')};
}

function playerPatterns(state) {
  const names=[state.player.name,'등반자','플레이어','당신','너'].filter(Boolean).map(escapePattern).join('|');
  const short=/^[가-힣]{3}$/u.test(state.player.name) ? '|'+state.player.name.slice(1) : '';
  const ringNames=names+short+'|네|나|내|저|제';
  const ringOwner=`(?<![\\p{L}\\p{N}])(?:${ringNames})`;
  return {
    ownSubject:new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})(?=(?:은|는|이|가)(?:\\s|[,，]))`,'gu'),
    recipient:new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})(?:에게|한테|께|의?\\s*(?:손|가방|품)에)(?=$|\\s|[,，])`,'u'),
    ringSubject:new RegExp(`${ringOwner}(?=(?:은|는|이|가)(?:\\s|[,，]))`,'gu'),
    finger:new RegExp(`${ringOwner}(?:의)?\\s*(?:(?:왼|오른)(?:쪽)?\\s*(?:손(?:의)?\\s*)?)?(?:(?:네|넷째|네\\s*번째)\\s*)?(?:약지|손가락)(?:\\s*(?:끝|첫마디|마디|뿌리))?에(?=$|\\s|[,，])`,'u'),
    neck:new RegExp(`${ringOwner}(?:의)?\\s*(?:목(?:덜미|둘레|가|\\s*(?:뒤(?:편)?|뒷부분|앞))?|쇄골(?:\\s*(?:위|아래))?)(?:에서|에다|에는|에도|에서부터|에|뒤로|로)(?=$|\\s|[,，])`,'u'),
    accessoryRecipient:new RegExp(`(?:${ringOwner}(?:에게|한테|께)|(?<![\\p{L}\\p{N}])(?:내게|제게|네게))(?=$|\\s|[,，])`,'u'),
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

function* accessoryEvidence(lines,names,patterns,declaration) {
  const {wear,token}=accessories[names.kind];
  const necklace=names.kind==='necklace';
  const body=necklace ? patterns.neck : patterns.finger;
  const typedWord=new RegExp(token,'u');
  const otherWord=new RegExp(accessories[names.kind==='ring' ? 'necklace' : 'ring'].token,'u');
  const ringActor={ownSubject:patterns.ringSubject};
  const includesPlayer=(clause,declaration)=>{
    if (patterns.joint.test(clause)) return true;
    if (!impliedPair.test(clause) || patterns.namedPair.test(clause)) return false;
    const words=typeof declaration==='string' ? declaration.replace(quotes,' ') : '';
    return typedWord.test(words) && ringExchange.test(words) && !uncertain.test(words) && !refused.test(words) &&
      !triedOrOwned.test(words) && (patterns.joint.test(words) || statedActor(words,ringActor)!=='other' || impliedPair.test(words));
  };
  let anchor=null;
  for (const {sentence,line,offset} of evidenceSentences(lines,names)) {
    const recent=anchor;
    if (anchor && --anchor.ttl<=0) anchor=null;
    if (uncertain.test(sentence) || refused.test(sentence) || triedOrOwned.test(sentence) || accessoryUnfulfilled.test(sentence) ||
        necklace && unfinishedNecklace.test(sentence)) continue;
    const currentDeclaration=line._action?.text ?? declaration;
    const mentions=[...sentence.matchAll(names.nameInText)];
    const anaphor=!mentions.length && recent && !otherWord.test(sentence) &&
      (anaphoricAccessory.test(sentence) || body.test(sentence) || necklace &&
        (recent.phase==='wear' || recent.phase==='clasp') && necklacePart.test(sentence));
    const mentionsToCheck=mentions.length ? mentions : anaphor ? [null] : [];
    for (const mention of mentionsToCheck) {
      const before=mention ? sentence.slice(0,mention.index) : '';
      const suffix=mention ? sentence.slice(mention.index+mention[0].length) : sentence;
      const modifier=names.generic && /([\p{L}\p{N}·]{1,20})\s+$/u.exec(before)?.[1];
      const descriptor=modifier && !simpleModifier.test(modifier) && !/(?:이|가|은|는|에게|께|의|에서|에|과|와|를|을)$/u.test(modifier) ? itemKey(modifier) : null;
      const priorAnchor=mention && recent && !competingGift.test(sentence) && !otherWord.test(sentence) &&
        (!descriptor || !recent.descriptor || descriptor===recent.descriptor) &&
        mentions.length===1 && (itemKey(mention[0])===itemKey(recent.name) || mention[0].length<recent.name.length) ? recent : null;
      const name=mention?.[0] ?? recent.name;
      const finding={name,sourceId:line.id,action:line._action,reference:mention ? itemReference(line,offset,mention) : recent.reference,
        evidence:sentence.trim(),descriptor:descriptor ?? priorAnchor?.descriptor ?? (anaphor ? recent.descriptor : null),
        pairCue:twoCopies.test(sentence) || Boolean((priorAnchor ?? (anaphor && recent))?.pairCue)};
      const origin=anaphor ? recent : priorAnchor;
      if (mention && (presentedPair.test(suffix) || presentedAccessory.test(sentence))) anchor={...finding,ttl:4};
      const placement=wear.exec(suffix);
      const distribution=shareRing.exec(suffix);
      const outgoing=(give.exec(suffix) || gift.exec(suffix));
      const incoming=receiveRing.exec(suffix);
      const closure=necklace ? necklaceClosure.exec(suffix) : null;
      const closureContext=closure && before+' '+suffix.slice(0,closure.index);
      const part=closure && necklacePart.test(closureContext);
      const followsWear=origin && (origin.phase==='wear' || origin.phase==='clasp');
      const closesClasp=closure && (part || body.test(closureContext) && /목\s*뒤/u.test(closureContext) ||
        followsWear && necklaceFinishingStep.test(closureContext));
      const shapedReverse=mention && necklace && statedAccessory.test(suffix) ? reverseAccessoryDelivery.exec(before) : null;
      const reverse=shapedReverse && !/(?:였고|이었으며|했으며|아니라)\s/u.test(shapedReverse.groups.labelPrefix) ? shapedReverse : null;
      const reverseClause=reverse ? before.slice(0,reverse.index) : '';
      const reverseActor=reverse ? statedActor(reverseClause,ringActor) : null;
      const reverseReceipt=reverse && (reverse[1]==='받은' ? reverseActor==='player' : reverseActor!=='player' &&
        (patterns.accessoryRecipient.test(reverseClause) || patterns.recipient.test(reverseClause)));
      const completed=[closesClasp && closure,placement,distribution,outgoing,incoming].filter(Boolean).sort((a,b)=>a.index-b.index)[0];
      if (!completed && reverseReceipt) {
        const event={...finding,quantity:quantityIn(sentence,mention),phase:'transfer',delivery:reverse[1]!=='받은'};
        if (event.quantity>0) {
          yield event;
          anchor={...event,ttl:4};
        }
        continue;
      }
      if (!completed || completed.index>100) continue;
      const gap=suffix.slice(0,completed.index);
      const claspStep=completed===closure;
      const objects=claspStep ? gap.replace(new RegExp(necklacePart.source,'gu'),' ') : gap;
      if (anotherObject.test(objects) || claspStep && /(?:^|\s)[\p{L}\p{N}·]{1,24}(?:을|를)\s*$/u.test(objects)) continue;
      const clause=before+' '+gap;
      const actor=statedActor(before,ringActor);
      const nextActor=statedActor(gap,ringActor) ?? actor;
      const toPlayer=patterns.accessoryRecipient.test(clause) || patterns.recipient.test(clause);
      const paired=(shared.test(sentence) || completed===distribution) && includesPlayer(clause,currentDeclaration) &&
        !singleRing.test(suffix) && !/(?:하나의|(?:한|1)\s*개의)\s*$/u.test(before);
      const placed=completed===placement && ((nextActor==='other' || wearForAnother.test(completed[0])) && body.test(clause) ||
        wearForAnother.test(completed[0]) && toPlayer);
      const clasped=claspStep && (body.test(clause) || wearForAnother.test(completed[0]) && toPlayer || followsWear);
      const received=(completed===incoming && nextActor==='player') || (completed===outgoing && toPlayer && nextActor!=='player');
      const delivery=received && completed===outgoing;
      const givenAway=nextActor==='player' && !toPlayer && !body.test(clause) &&
        (completed===outgoing || completed===placement && wearForAnother.test(completed[0]));
      if (!paired && !placed && !clasped && !received && !givenAway) continue;
      const phase=paired ? 'pair' : givenAway ? 'outgoing' : clasped ? 'clasp' : placed ? 'wear' : 'transfer';
      const acceptedDelivery=received && completed===incoming && origin?.delivery;
      const continuation=origin && (anaphor || !origin.phase || acceptedDelivery ||
        (phase==='wear' || phase==='clasp') && origin.phase==='transfer' || phase==='clasp' && followsWear);
      const namedPair=/^\s*(?:을|를)?\s*(?:한|1)\s*쌍/u.test(suffix) || /(?:^|\s)(?:한|1)\s*쌍(?:의)?\s*$/u.test(before);
      const receivedCount=received && mention ? (namedPair ? 2 : quantityIn(sentence,mention)) : 1;
      if (!receivedCount && !paired) continue;
      const event={...finding,quantity:paired ? 2 : givenAway ? 0 : receivedCount,phase,delivery,continuation:Boolean(continuation)};
      if (continuation) {
        event.linkedReferences=[origin.reference];
        event.linkedActions=origin.action ? [origin.action.id] : [];
      }
      yield event;
      if (!givenAway) anchor={...event,ttl:4};
    }
  }
}

function mergeAccessoryEvents(candidates) {
  const sources=[];
  for (const candidate of candidates) {
    const prior=sources.at(-1);
    const linked=prior && (candidate.reference===prior.reference ||
      candidate.linkedReferences?.includes(prior.reference) ||
      candidate.phase==='wear' && prior.phase==='transfer' && candidate.continuation ||
      (candidate.phase==='outgoing' || prior.phase==='outgoing') && (candidate.pairCue || prior.pairCue) &&
        !competingGift.test(candidate.evidence));
    if (!linked) {sources.push(candidate);continue;}
    const kept=prior.quantity ? prior : candidate;
    const other=kept===prior ? candidate : prior;
    sources[sources.length-1]={...kept,quantity:prior.phase==='outgoing' || candidate.phase==='outgoing' ?
      Math.max(2,prior.quantity,candidate.quantity) : Math.max(prior.quantity,candidate.quantity),
      linkedReferences:[...new Set([...(kept.linkedReferences || []),other.reference,...(other.linkedReferences || [])])],
      linkedActions:[...new Set([...(kept.linkedActions || []),other.action?.id,...(other.linkedActions || [])].filter(Boolean))],
      evidence:prior.evidence===candidate.evidence ? prior.evidence : prior.evidence+' '+candidate.evidence};
  }
  return sources.filter(candidate=>candidate.quantity>0);
}

function uniqueAccessoryEvidence(lines,kind,patterns,declaration) {
  const found=mergeAccessoryEvents(accessoryEvidence(lines,genericAccessoryNames(kind),patterns,declaration));
  return found.length>1 ? {ambiguous:true} : found[0];
}

function acquisitionEvidence(lines,names,patterns,action,paid) {
  const purchase=paid && purchaseEvidence(lines,names,patterns);
  const [item]=names.kind ? mergeAccessoryEvents(accessoryEvidence(lines,names,patterns,action.text)) : [];
  if (purchase && (!item || purchase.quantity>item.quantity || item.quantity===1)) return {kind:'purchase',...purchase};
  return item && {kind:'accessory',accessoryKind:names.kind,...item,action:item.action ?? action};
}

function findAcquisition(state,fixed,name,turn,patterns) {
  const paidIds=new Set(state.log.filter(line=>line.role==='system' && line.rpCurrencyOf &&
    line.currencyChange?.action==='spend' && Number.isSafeInteger(line.currencyChange.amount) && line.currencyChange.amount>0)
    .map(line=>line.rpCurrencyOf));
  const names=purchaseNames(name,fixed);
  const nearby=[];
  let exact=null;
  let end=state.log.length;
  for (let index=end-1;index>=0;index--) {
    const action=state.log[index];
    if (action.role!=='player') continue;
    const paid=paidIds.has(action.id);
    const selected=turn==null || turn===action.turn;
    const inWindow=turn!=null && names.kind && Math.abs(turn-action.turn)<=2;
    if (selected && (paid || names.kind) || inWindow) {
      const lines=state.log.slice(index+1,end).filter(line=>line.role==='gm' && line.turn===action.turn &&
        line.place===action.place && (!line.replyTo || line.replyTo===action.id));
      const row={action,lines,paid};
      if (inWindow) nearby.unshift(row);
      if (selected) {
        const evidence=acquisitionEvidence(lines,names,patterns,action,paid);
        if (evidence && (turn==null || evidence.kind==='purchase')) return {...row,...evidence};
        if (evidence) exact={...row,...evidence};
      }
    }
    end=index;
  }
  if (turn==null || !names.kind || !nearby.length) return exact;
  const closest=nearby.reduce((best,row,index)=>Math.abs(row.action.turn-turn)<Math.abs(nearby[best].action.turn-turn) ? index : best,0);
  const focus=nearby.findIndex(row=>row.action.turn===turn);
  const anchorIndex=focus<0 ? closest : focus;
  const place=nearby[anchorIndex].action.place;
  let start=anchorIndex,endAt=anchorIndex+1;
  while (start>0 && nearby[start-1].action.place===place) start--;
  while (endAt<nearby.length && nearby[endAt].action.place===place) endAt++;
  const scene=nearby.slice(start,endAt);
  const lines=scene.flatMap(row=>row.lines.map(line=>({...line,_action:row.action})));
  const proof=result=>{
    const action=result.action ?? lines.find(line=>line.id===result.sourceId)?._action ?? nearby[anchorIndex].action;
    return {...result,action,lines,paid:paidIds.has(action.id),kind:'accessory',accessoryKind:names.kind};
  };
  const sameEvent=(left,right)=>left.reference===right.reference || left.linkedReferences?.includes(right.reference) || right.linkedReferences?.includes(left.reference);
  const exactSources=mergeAccessoryEvents(accessoryEvidence(lines,names,patterns,'')).map(proof);
  const confirmed=exactSources.find(source=>exact && sameEvent(source,exact));
  if (fixed) return confirmed || exact || (exactSources.length===1 ? exactSources[0] : null);

  const fittingOptions={kind:names.kind,playerName:state.player.name};
  const fittingIn=row=>witnessedFitting(lines.filter(line=>line._action===row.action),fittingOptions);
  const fitting=focus<0 ? null : fittingIn(nearby[focus]);
  if (fitting && names.kind==='ring' && (!exact || exact.quantity<fitting.quantity)) return {...proof(fitting),customName:true};
  const generic=mergeAccessoryEvents(accessoryEvidence(lines,genericAccessoryNames(names.kind),patterns,'')).map(proof);
  const matching=generic.find(source=>exact && sameEvent(source,exact));
  if (matching && matching.quantity>(confirmed?.quantity || exact.quantity)) return {...matching,name:exact.name};
  if (confirmed || exact) return confirmed || exact;
  if (exactSources.length===1) return exactSources[0];
  const candidates=exactSources.length ? exactSources : generic;
  if (!exactSources.length && names.kind==='necklace') {
    const datedSource=candidates.some(source=>source.action.turn===turn);
    const nearbyFittings=fitting ? [fitting] : datedSource ? [] : scene.flatMap(row=>{
      if (row.action.turn===turn) return [];
      const event=fittingIn(row);
      return event ? [event] : [];
    });
    if (!nearbyFittings.length && !datedSource && !candidates.length) {
      const episode=witnessedFitting(lines,fittingOptions);
      if (episode) nearbyFittings.push(episode);
    }
    for (const event of nearbyFittings.map(proof)) {
      if (!candidates.some(source=>sameEvent(source,event))) candidates.push(event);
    }
  }
  const dated=names.kind==='necklace' ? candidates.filter(source=>source.action.turn===turn) : [];
  const matched=dated.length ? dated : candidates;
  if (matched.length===1) return {...matched[0],customName:!exactSources.length};
  if (matched.length>1) {
    const turns=[...new Set(matched.map(source=>source.action.turn))].join('·');
    const label=names.kind==='ring' ? '반지' : '목걸이';
    throw Error(turns+'턴에 '+label+'를 받은 기록이 여러 건 있어. 일지에 나온 이름이나 획득 턴으로 구분해 줘.');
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
    if (turn!=null && !fixed && accessoryKind(clean)) throw Error(turn+'턴 전후에서 장신구를 받은 장면을 찾지 못했어.');
    throw Error('등반자가 「'+(fixed?.name ?? clean)+'」을(를) 받은 장면을 찾지 못했어. 일지의 이름을 확인하거나 획득 턴을 적어 줘.');
  }
  const matchedName=fixed?.name ?? (acquisition.customName ? clean : acquisition.name);
  const linkedActions=new Set([acquisition.action.id,...(acquisition.linkedActions || [])]);
  const sourceReferences=new Set([acquisition.reference,...(acquisition.linkedReferences || [])]);
  const uniqueSourceAccessory=acquisition.kind==='accessory' && (acquisition.customName ||
    sourceReferences.has(uniqueAccessoryEvidence(acquisition.lines,acquisition.accessoryKind,patterns,acquisition.action.text)?.reference));
  const prior=state.log.filter(line=>{
    const original=linkedActions.has(line.rpItemOf);
    if ((!original && !linkedActions.has(line.rpItemRecoveryOf) && !sourceReferences.has(line.rpItemPurchaseRef)) || line.itemChange?.action!=='add') return false;
    const {id,name:recordedName}=line.itemChange;
    if ((fixed && id===fixed.id) || itemKey(recordedName)===itemKey(matchedName) || sourceReferences.has(line.rpItemPurchaseRef)) return true;
    if (typeof recordedName!=='string' || !recordedName.trim()) return false;
    if (original) {
      const recorded=acquisitionEvidence(acquisition.lines,purchaseNames(recordedName,null),patterns,acquisition.action,acquisition.paid);
      return recorded ? sourceReferences.has(recorded.reference) : uniqueSourceAccessory && accessoryKind(recordedName)===acquisition.accessoryKind;
    }
    return uniqueSourceAccessory && linkedActions.has(line.rpItemRecoveryOf) && accessoryKind(recordedName)===acquisition.accessoryKind;
  });
  const canonical=prior[0]?.itemChange.name ?? matchedName;
  const recorded=prior.reduce((sum,line)=>sum+(line.itemChange.quantity || 0),0);
  const remaining=acquisition.quantity-recorded;
  const sourceTurn=acquisition.action.turn;
  if (remaining<=0) throw Error(sourceTurn+'턴의 「'+canonical+'」은(는) 이미 전부 기록됐어.');
  const requestedFullAccessory=acquisition.kind==='accessory' && quantity===acquisition.quantity;
  const count=requestedFullAccessory ? remaining : quantity ?? remaining;
  if (count>remaining) throw Error(sourceTurn+'턴에서 가방에 기록할 수 있는 수량은 '+remaining+'개야.');
  if (count>99) throw Error('한 번에 99개까지 기록할 수 있어. 수량을 적어 줘.');
  const existing=state.field.dynamicItems?.find(item=>itemKey(item.name)===itemKey(canonical));
  const itemCategory=category || prior[0]?.itemChange.category || (acquisition.kind==='accessory' ? '장비' : undefined);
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
