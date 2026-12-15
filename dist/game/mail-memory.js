// 받은 편지의 기준은 봉투 ID에 현재 보관된 원고다. 열지 않은 원고(되감기 캐시 포함)는 호출 쪽에서 제외한다.
export function letterText(body, limit = 180) {
  const text = [
    body?.greeting,
    ...(body?.paragraphs || []),
    body?.closing,
    body?.postscript ? `추신: ${body.postscript}` : '',
  ].filter(Boolean).join(' ').replace(/\s+/gu, ' ').trim();
  if (text.length <= limit) return text;
  const tail = Math.floor(limit / 3);
  return text.slice(0, limit - tail - 3) + ' … ' + text.slice(-tail);
}

export function letterGist(body) {
  return body?.gist?.trim() || body?.paragraphs?.join(' ').trim().slice(0, 80) || body?.postscript || '';
}

// 같은 게임 시각에도 연달아 다시 쓸 수 있으므로 작성 시각으로 원고를 구별하지 않는다.
// 이전 장에서 넘어온 기억 쪽지도 요약 입력에 포함되므로 이번 장의 mailIds만 검사하면 부족하다.
export function mailRevision(state, mailIds) {
  const bodies = state.field?.mail?.bodies;
  const prior = state.field?.chronicle?.chapters || [];
  const ids = new Set([...prior.flatMap(ch => ch.mailIds || []), ...mailIds]);
  return [...ids].map(id => bodies?.[id]?.rewriteId).filter(Boolean).join('/');
}

// 장 요약은 자유 문장이므로 이전 원고에만 있는 구절로 해당 문장을 찾는다.
// 발신자가 같은 다른 편지나 플레이어가 보낸 원문에도 있는 구절은 근거로 쓰지 않는다.
const condensed = text => String(text || '').replace(/[^\p{L}\p{N}]/gu, '');
export function letterReference(mail, entry) {
  const body = mail?.bodies?.[entry.id];
  if (!body || entry.openedAt == null) return () => false;
  const gist = condensed(letterGist(body));
  const previous = [gist, ...body.paragraphs, body.postscript].map(condensed).join('|');
  const siblings = mail.inbox.filter(m => m.from === entry.from && m.id !== entry.id && m.openedAt != null);
  const others = [
    ...siblings.flatMap(m => {
      const other = mail.bodies[m.id];
      return other ? [other.gist, ...other.paragraphs, other.postscript] : [];
    }),
    ...mail.outbox.filter(m => m.to === entry.from).map(m => m.text),
  ].map(condensed).join('|');

  return line => {
    if (!siblings.length && (line.startsWith(`${entry.from}의 편지 · `) ||
        line.startsWith(`${entry.from}의 편지에는`) || line.startsWith(`${entry.from}의 편지에 따르면`))) return true;
    const text = condensed(line);
    if (gist && text.includes(gist) && !others.includes(gist) &&
        (gist.length >= 4 || line.includes(`${entry.from}의 편지 · `))) return true;
    // 조사·어미가 달라진 요약도 인식한다. 일반 대화는 본문 일부가 우연히 겹칠 수 있어 더 길게 대조한다.
    const width = /편지|답장|서신|추신|썼다|적었다/u.test(line) ? 6 : 10;
    for (let i = 0; i <= text.length - width; i++) {
      const part = text.slice(i, i + width);
      if (previous.includes(part) && !others.includes(part)) return true;
    }
    return false;
  };
}
