const sentenceEnd=/(?:(?<!\p{N})[.．]|[.．](?!\p{N})|[!?…⋯。！？])+["'’”»」』）)\]]*/gu;

function sentences(text) {
  if (typeof text!=='string') return [];
  const parts=[];
  let start=0;
  for (const ending of text.matchAll(sentenceEnd)) {
    const end=ending.index+ending[0].length;
    parts.push(text.slice(start,end).trim());
    start=end;
  }
  parts.push(text.slice(start).trim());
  return parts.filter(Boolean);
}

function sentenceKey(sentence) {
  return sentence.normalize('NFKC').toLowerCase().replace(/\s|(?<!\p{N})\p{P}|\p{P}(?!\p{N})/gu,'');
}

function sentenceKeys(text) {
  return new Set(sentences(text).map(sentenceKey).filter(Boolean));
}

export function repeatsAnnexDiarySentence(text,previousText) {
  const previous=sentenceKeys(previousText);
  return previous.size>0 && sentences(text).some(sentence=>previous.has(sentenceKey(sentence)));
}

export function withoutRepeatedAnnexDiarySentences(text,previousText) {
  const previous=sentenceKeys(previousText);
  if (!previous.size) return text;
  const parts=sentences(text);
  const fresh=parts.filter(sentence=>!previous.has(sentenceKey(sentence)));
  return fresh.length===parts.length ? text : fresh.join(' ');
}

export function previousAnnexDiaryText(state,partner,day) {
  return state?.tower?.yard?.annex?.diary?.find(entry=>
    entry.partner===partner && entry.day===day-1)?.text ?? '';
}
