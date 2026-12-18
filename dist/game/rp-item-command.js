import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {findFixedItem,grantDynamicItem} from './field-kit.js';
import {extractCurrencyTotal,parseKoreanNumber} from './rp-currency.js';
import {uncertaintyFor} from './rp-evidence.js';

const uncertain=uncertaintyFor('item');
const quotes=/“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const nonPurchase=/(?:선물|증정|무료|공짜|무상|덤으로|외상|빌려|예약금|계약금|(?:숙박|수리|치료|입장|통행)비|요금|팁)/u;
const refused=/(?:구매하|구입하|사지|받지|건네지|챙기지|결제하|지불하)(?:지)?\s*(?:않|못)|거절|무산|취소|환불|되물렸|돌려보냈|아직|(?:(?:구매|구입|수령|결제)하|사|받|건네|챙기|담|넣)(?:려(?:고|던|했)|기로|고\s*싶)/u;
const payment=/(?:대금|물건값|값)(?:을|를)?\s*(?:치렀|치른다|치르[고며]|냈|낸다|지불|건넸)|(?:지불|결제|계산)(?:을\s*(?:끝냈|마쳤)|했|하였|한다|하고|하며)|(?:동화|은화|금화|보석|동전).{0,18}?(?:을|를)\s*(?:냈|낸다|내고|건넸|건네고|올려놓았)/u;
const buy=/(?:구매|구입|장만)(?:했|하였|한다|하고|하며|해\s*(?:챙겼|챙긴다|넣었|넣는다))|샀(?:다|고|으며|는데)|사\s*(?:들였|들인다|들여|서\s*(?:챙겼|받았|넣었))/u;
const take=/(?:건네받|넘겨받|수령했|수령한다|받았|받는다|받고|받으며|받아\s*(?:들|쥐|챙|가방|품에)|챙겼|챙긴다|손에\s*(?:쥐었|쥔다|넣었)|(?:가방|짐꾸러미|주머니|품)에\s*(?:넣었|넣는다|담았|담는다|들어갔|담겼))/u;
const give=/(?:건네\s*(?:주었|줬|준다|주고)|건넸|건넨다|건네고|넘겨\s*(?:주었|줬|준다)|넘겼|쥐여\s*(?:주었|줬|준다)|건네어진|인도(?:했|하였다|되었|됐다))/u;
const subject=/(?<![\p{L}\p{N}])([\p{L}\p{N}·]+?)(?:은|는|이|가)(?=\s|[,，])/gu;
const settings=/^(?:상점|시장|거리|가격|대금|값|돈|동화|은화|금화|동전|손|계산대|가방|주머니|짐|물건|이번|그것|이것|한쪽|[0-9]+|개|병|자루|권|개수|두께|하나)$/u;
const relative=/^\s*(?:내민|내놓은|놓아둔|건넨|건네준|가져온|들고\s*온)\s/u;
const anotherObject=/(?:뒤|다음|다가|며|고)(?:에)?\s+[^,，.!?]{1,45}(?:을|를)\s*$/u;
const nonNames=/^(?:것|물건|아이템|소지품|도구|돈|동화|은화|금화|동전|보석|값|대금)$/u;
const quantityWord='[0-9]+|[가-힣]+';
const unit='(?:개|병|자루|송이|묶음|권|장|알|덩이|갑|봉지|봉|벌|켤레|잔|그릇|쪽|조각|마리|통|대|채|세트)';
const escapePattern=text=>text.replace(/[.*+?^${}()|[\]\\]/gu,'\\$&');
const itemKey=text=>String(text ?? '').normalize('NFKC').replace(/\s+/gu,'').toLowerCase();

function purchaseNames(name,fixed) {
  const aliases=[...new Set([name,fixed?.name].filter(label=>label && label!==fixed?.id))];
  const words=aliases.sort((a,b)=>b.length-a.length).map(label=>[...label.replace(/\s+/gu,'')].map(escapePattern).join('\\s*'));
  return {aliases,nameInText:new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?=$|[^\\p{L}\\p{N}]|(?:을|를|이|가|은|는|도|만|의|과|와|랑)(?=$|\\s|[,，.!?]))`,'giu')};
}

function playerPatterns(state) {
  const names=[state.player.name,'등반자','플레이어','당신','너'].filter(Boolean).map(escapePattern).join('|');
  return {
    ownSubject:new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})(?=(?:은|는|이|가)(?:\\s|[,，]))`,'gu'),
    recipient:new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})(?:에게|한테|께|의?\\s*(?:손|가방|품)에)(?=$|\\s|[,，])`,'u'),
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

function purchaseEvidence(lines,names,patterns) {
  let paid=false;
  let previousActor=null;
  const acquired=[];
  for (const line of lines) {
    const narrative=line.text.normalize('NFKC').replace(quotes, text=>
      names.aliases.some(name=>itemKey(name)===itemKey(text.slice(1,-1))) ? ' '+text.slice(1,-1)+' ' : ' '.repeat(text.length));
    for (const part of narrative.matchAll(/[^.!?。！？\n]+[.!?。！？]*/gu)) {
      const sentence=part[0];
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
        const reference=line.id+':'+(part.index+mention.index+mention[0].length);
        if (quantity>0) acquired.push({quantity,direct:verb===offer,name:mention[0],evidence:sentence.trim(),reference});
      }
      previousActor=statedActor(sentence,patterns) ?? previousActor;
    }
  }
  return acquired.filter(hit=>hit.direct || paid).reduce((max,hit)=>hit.quantity>(max?.quantity || 0) ? hit : max,null);
}

function findPurchase(state,fixed,name,turn,patterns) {
  const paidIds=new Set(state.log.filter(line=>line.role==='system' && line.rpCurrencyOf &&
    line.currencyChange?.action==='spend' && Number.isSafeInteger(line.currencyChange.amount) && line.currencyChange.amount>0)
    .map(line=>line.rpCurrencyOf));
  const names=purchaseNames(name,fixed);
  let end=state.log.length;
  for (let index=end-1;index>=0;index--) {
    const action=state.log[index];
    if (action.role!=='player') continue;
    if (paidIds.has(action.id) && (turn==null || turn===action.turn)) {
      const lines=state.log.slice(index+1,end).filter(line=>line.role==='gm' && line.turn===action.turn &&
        line.place===action.place && (!line.replyTo || line.replyTo===action.id));
      const evidence=purchaseEvidence(lines,names,patterns);
      if (evidence) return {action,lines,...evidence};
    }
    end=index;
  }
  return null;
}

export function recoverPurchasedItem(state,{name,quantity,category,subcategory,description,optionText,turn}={}) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (combatEngaged(state) && !usesLegacyCombatRules(state)) throw Error('전투를 마친 뒤 가방에 기록해 줘.');
  const clean=typeof name==='string' ? name.normalize('NFKC').trim().replace(/\s+/gu,' ') : '';
  if (!clean || clean.length>40 || /[\u0000-\u001f\u007f]/u.test(clean) || nonNames.test(clean)) throw Error('구매한 물품의 정확한 이름을 적어 줘.');
  if (turn!=null && (!Number.isSafeInteger(turn) || turn<0 || turn>state.turn)) throw Error('구매가 있었던 턴 번호를 다시 확인해 줘.');
  if (quantity!=null && (!Number.isSafeInteger(quantity) || quantity<1 || quantity>99)) throw Error('수량은 1~99 사이의 정수로 적어 줘.');
  const fixed=findFixedItem(clean) || (['마력포션','마나포션','mp포션'].includes(itemKey(clean)) ? findFixedItem('작은 마력 포션') : null);
  const patterns=playerPatterns(state);
  const purchase=findPurchase(state,fixed,clean,turn,patterns);
  if (!purchase) throw Error('「'+(fixed?.name ?? clean)+'」의 대금 차감과 물품 인수를 확인할 수 있는 장면을 찾지 못했어.');
  const matchedName=fixed?.name ?? purchase.name;
  const prior=state.log.filter(line=>{
    const original=line.rpItemOf===purchase.action.id;
    if ((!original && line.rpItemRecoveryOf!==purchase.action.id) || line.itemChange?.action!=='add') return false;
    const {id,name:recordedName}=line.itemChange;
    if ((fixed && id===fixed.id) || itemKey(recordedName)===itemKey(matchedName) || line.rpItemPurchaseRef===purchase.reference) return true;
    return original && typeof recordedName==='string' && Boolean(recordedName.trim()) &&
      purchaseEvidence(purchase.lines,purchaseNames(recordedName,null),patterns)?.reference===purchase.reference;
  });
  const canonical=prior[0]?.itemChange.name ?? matchedName;
  const recorded=prior.reduce((sum,line)=>sum+(line.itemChange.quantity || 0),0);
  const remaining=purchase.quantity-recorded;
  if (remaining<=0) throw Error(purchase.action.turn+'턴에 구매한 「'+canonical+'」은(는) 이미 전부 기록됐어.');
  const count=quantity ?? remaining;
  if (count>remaining) throw Error(purchase.action.turn+'턴 구매에서 가방에 기록할 수 있는 수량은 '+remaining+'개야.');
  if (count>99) throw Error('한 번에 99개까지 기록할 수 있어. 수량을 적어 줘.');
  const existing=state.field.dynamicItems?.find(item=>itemKey(item.name)===itemKey(canonical));
  const itemSpec=fixed ? {id:fixed.id} : existing ? {id:existing.id} : {
    category:category || prior[0]?.itemChange.category,
    subcategory:subcategory || prior[0]?.itemChange.subcategory,
    description,optionText,
  };
  const granted=grantDynamicItem(state,{name:canonical,quantity:count,...itemSpec});
  if (!granted) throw Error('이 물품은 가방에 기록할 수 없어. 보유 한도와 물품 이름을 확인해 줘.');
  state.field.revision++;
  const itemChange={action:'add',id:granted.id,name:granted.name,quantity:granted.quantity,
    category:granted.category,subcategory:granted.subcategory,categoryLabel:granted.categoryLabel};
  const purchaseTurn=purchase.action.turn;
  const receipt={id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,source:'local',
    text:'구매 물품 기록 · ['+granted.categoryLabel+'] '+granted.name+' ×'+granted.quantity+' · '+purchaseTurn+'턴 구매',
    fieldAction:'rp-item-recovery',fieldId:granted.id,rpItemRecoveryOf:purchase.action.id,
    rpItemPurchaseTurn:purchaseTurn,rpItemPurchaseRef:purchase.reference,
    evidence:purchase.evidence.slice(0,600),itemChange};
  state.log.push(receipt);
  return {itemChange,receipt,purchaseTurn};
}
