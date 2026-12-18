import {uncertaintyFor} from './rp-evidence.js';

const uncertain=uncertaintyFor('item');
const quotations=/“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const ring=/반\s*지|(?<![\p{L}\p{N}])링/u;
const fittedPair=/(?:반\s*지(?:를|가)?\s*(?:낀|끼운|착용한|끼고\s*있는)\s*두\s*(?:왼손|오른손|손가락|손)|두\s*(?:왼손|오른손|손가락)(?:에|에는|마다).{0,28}반\s*지(?:가|를)?.{0,15}(?:낀|안착|끼워졌))/u;
const fingerOwner=/(?<![\p{L}\p{N}])([\p{L}·]{2,24})의\s*(?:(?:왼손|오른손)\s*)?(?:(?:넷째|네\s*번째|4번째|약지인)\s*)?(?:약지|손가락)/u;
const seated=/(?:미끄러지듯\s*)?(?:(?:제자리에\s*)?안착(?:했|한다|하였)|밀어\s*넣(?:었|는다)|끼워\s*(?:넣었|주었|줬|준다)|꼈(?:다|고)|끼웠(?:다|고))/u;
const interrupted=/아직|끼지\s*않|못\s*끼|끼우지\s*(?:않|못)|끼워\s*보(?:려|려고|았다)|시험\s*삼아|번갈아|교대로|빼냈|되돌려\s*뺐|다시\s*끼/u;

export function witnessedFitting(lines,{kind,playerName}) {
  if (kind!=='ring') return null;
  const self=new Set([playerName]);
  if (/^[가-힣]{3}$/u.test(playerName)) self.add(playerName.slice(1));
  const statements=lines.flatMap(line=>{
    const text=line.text.normalize('NFKC').replace(quotations,match=>' '.repeat(match.length));
    return [...text.matchAll(/[^.!?。！？\n]+[.!?。！？]*/gu)].map(match=>({line,text:match[0],offset:match.index}));
  });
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
