import {uncertaintyFor} from './rp-evidence.js';

const uncertain=uncertaintyFor('item');
const quotations=/“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const ring=/반\s*지|(?<![\p{L}\p{N}])링/u;
const fittedPair=/(?:반\s*지(?:를|가)?\s*(?:낀|끼운|착용한|끼고\s*있는)\s*두\s*(?:왼손|오른손|손가락|손)|두\s*(?:왼손|오른손|손가락)(?:에|에는|마다).{0,28}반\s*지(?:가|를)?.{0,15}(?:낀|안착|끼워졌))/u;
const fingerOwner=/(?<![\p{L}\p{N}])([\p{L}·]{2,24})의\s*(?:(?:왼손|오른손)\s*)?(?:(?:넷째|네\s*번째|4번째|약지인)\s*)?(?:약지|손가락)/u;
const seated=/(?:미끄러지듯\s*)?(?:(?:제자리에\s*)?안착(?:했|한다|하였)|밀어\s*넣(?:었|는다)|끼워\s*(?:넣었|주었|줬|준다)|꼈(?:다|고)|끼웠(?:다|고))/u;
const interrupted=/아직|끼지\s*않|못\s*끼|끼우지\s*(?:않|못)|끼워\s*보(?:려|려고|았다)|시험\s*삼아|번갈아|교대로|빼냈|되돌려\s*뺐|다시\s*끼/u;
const necklace=/목\s*걸이|[펜팬]\s*던트/u;
const neckline=/(?:목(?:덜미|둘레|가)?(?:\s*(?:뒤(?:편)?|아래|앞))?|쇄골(?:\s*(?:위|아래))?|가슴\s*위)(?:에|에서|으로|로|쪽)/u;
const clasp=/(?:걸쇠|잠금쇠|고리|잠금장치).{0,42}(?:맞물렸|맞물린다|잠갔|잠겼|잠근다|닫았|닫혔|닫는다|채웠|채워졌|딸깍)/u;
const placedNecklace=/(?:내려앉았|내려앉는다|자리를?\s*잡았|자리를?\s*잡는다|안착했|걸렸다|걸쳐졌|걸쳐\s*주었|걸어\s*(?:주었|줬|준다|준\s*뒤)|채워\s*(?:주었|줬|준다|준\s*뒤)|둘러\s*(?:주었|줬|준다))/u;
const incomingNecklace=/(?:꺼내|꺼냈|집어\s*올|손(?:바닥)?에\s*(?:올렸|놓았)|내밀|받았다|건네(?:줬|주었|받|고)|넘겨\s*받|선물|가져온|가져왔|상자.{0,25}(?:담겨|놓여))/u;
const oldNecklace=/(?:이미|평소|예전부터|늘)\s*.{0,18}(?:걸(?:고|려)|차(?:고|던)|끼고|착용)|(?:걸고|차고|착용하고)\s*있던|(?:다시|도로)\s*(?:걸|채우|매|잠그|잠갔)|(?:풀었|풀렸|풀어\s*주)|목걸이.{0,25}(?:빌렸|반납했)|(?:검집|망토|겉옷|허리띠|가방)의?\s*(?:걸쇠|잠금쇠|고리)/u;

function necklaceFitting(statements,self) {
  const names=[...self,'등반자','당신','그대','네'].map(name=>name.replace(/[.*+?^${}()|[\]\\]/gu,'\\$&')).join('|');
  const nameStart='(?<![\\p{L}\\p{N}])(?:'+names+')';
  const wearer=new RegExp(nameStart+'(?:의)?\\s*(?:목(?:덜미|둘레|가|\\s*(?:뒤|앞|아래))?|쇄골|가슴)','u');
  const fitter=new RegExp(nameStart+'(?:(?:의\\s*(?:두\\s*)?손)|(?:이|가|은|는)\\s+[^.!?]{0,65}(?:손|양끝|걸쇠|목걸이를))','u');
  const declarationFit=/(?:목\s*걸이|[펜팬]\s*던트).{0,90}(?:걸어|걸쳐|채워|둘러|매어)\s*(?:주|줬|드리)/u;
  const valid=text=>!uncertain.test(text) && !oldNecklace.test(text);
  const proofs=[];
  for (const [index,result] of statements.entries()) {
    if (!valid(result.text)) continue;
    const closure=clasp.test(result.text);
    if (!closure && !(necklace.test(result.text) && neckline.test(result.text) && placedNecklace.test(result.text))) continue;
    const nearby=statements.slice(Math.max(0,index-8),index+2).filter(part=>
      part.line.place===result.line.place && Math.abs(part.line.turn-result.line.turn)<=2);
    const placement=nearby.some(part=>valid(part.text) && neckline.test(part.text));
    if (!placement) continue;
    const items=nearby.filter(part=>valid(part.text) && necklace.test(part.text));
    const introduced=items.findLast(part=>incomingNecklace.test(part.text));
    const item=introduced ?? items.find(part=>part===result);
    if (!item) continue;
    const wearerPart=nearby.find(part=>valid(part.text) && wearer.test(part.text));
    const fitterPart=nearby.find(part=>valid(part.text) && neckline.test(part.text) && fitter.test(part.text) &&
      (introduced || part===result));
    const declared=typeof result.line._action?.text==='string' && declarationFit.test(result.line._action.text);
    if (!wearerPart && !fitterPart && !(introduced && declared)) continue;
    const mention=necklace.exec(item.text);
    const reference=item.line.id+':'+(item.offset+mention.index+mention[0].length);
    if (proofs.some(proof=>proof.reference===reference)) continue;
    const evidence=[item,wearerPart ?? fitterPart,result].filter(Boolean).map(part=>part.text.trim());
    const previousAction=item.line._action?.id;
    proofs.push({name:mention[0],quantity:1,sourceId:result.line.id,reference,
      linkedActions:previousAction ? [previousAction] : [],evidence:[...new Set(evidence)].join(' ')});
  }
  return proofs.length===1 ? proofs[0] : null;
}

export function witnessedFitting(lines,{kind,playerName}) {
  if (kind!=='ring' && kind!=='necklace') return null;
  const self=new Set([playerName]);
  if (/^[가-힣]{3}$/u.test(playerName)) self.add(playerName.slice(1));
  const statements=lines.flatMap(line=>{
    const text=line.text.normalize('NFKC').replace(quotations,match=>' '.repeat(match.length));
    return [...text.matchAll(/[^.!?。！？\n]+[.!?。！？]*/gu)].map(match=>({line,text:match[0],offset:match.index}));
  });
  if (kind==='necklace') return necklaceFitting(statements,self);
  for (const [index,summary] of statements.entries()) {
    if (!fittedPair.test(summary.text) || uncertain.test(summary.text) || interrupted.test(summary.text)) continue;
    const fitting=statements.slice(Math.max(0,index-24),index);
    const byRecipient=new Map();
    // The two rings may be seated in different paragraphs, then described together.
    for (const [offset,part] of fitting.entries()) {
      if (part.line.place!==summary.line.place || summary.line.turn-part.line.turn>2 ||
          uncertain.test(part.text) || interrupted.test(part.text)) continue;
      const owner=fingerOwner.exec(part.text)?.[1];
      const mention=ring.exec(part.text);
      if (!owner || !mention) continue;
      const result=fitting.slice(offset,offset+3).find(row=>row.line.place===part.line.place &&
        row.line.turn>=part.line.turn && row.line.turn<=part.line.turn+1 &&
        !uncertain.test(row.text) && !interrupted.test(row.text) && seated.test(row.text));
      if (result) byRecipient.set(self.has(owner) ? playerName : owner,{part,mention,result});
    }
    const mine=byRecipient.get(playerName);
    const other=[...byRecipient].find(([owner])=>owner!==playerName)?.[1];
    if (!mine || !other) continue;
    const {part,mention}=mine;
    const evidence=[other.part,part,mine.result,summary].map(row=>row.text.trim());
    return {name:mention[0],quantity:2,sourceId:part.line.id,
      reference:part.line.id+':'+(part.offset+mention.index+mention[0].length),
      evidence:[...new Set(evidence)].join(' ')};
  }
  return null;
}
