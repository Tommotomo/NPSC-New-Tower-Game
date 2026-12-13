// 한 인물이 어느 종이에 쓰든 같은 필체를 사용한다. 미등록 발신인은 각 화면의 기본 서체를 유지한다.
const writers = {
  crisp:  ['사현서','백해든','채이레','주연호','명이한','윤가람'],
  letter: ['연혜성','남궁헌','모세','해원결','천태율','위새봄'],
  pencil: ['사현우','편도아','도의현','하늘','소해'],
  round:  ['남라온','태사랑','미리암','단우주','도톰'],
  swift:  ['원새벽','위재이','카인','탁나비','마고'],
  bold:   ['차무연','사공묵','권파도','강서하','보리 영감'],
};
const byName = new Map(Object.entries(writers).flatMap(([id,names]) => names.map(name => [name,id])));
export const handwritingFor = name => byName.get(name) || null;

// 매핑된 그룹 이름만 HTML로 내보낸다. 작성자 이름은 속성에 직접 넣지 않는다.
export function handwritingAttr(name) {
  const hand = handwritingFor(name);
  return hand ? ` data-hand="${hand}"` : '';
}

// CSS의 @font-face 이름과 동일하게 요청해야 실제 본문을 표시하기 전에 로딩을 확인할 수 있다.
const families = {
  crisp:'Nanum EongGeongKwiCe', letter:'Ownglyph Letter', pencil:'Griun Dolce',
  round:'Griun Gellyroll', swift:'Ownglyph Swift', bold:'Griun PolHumanrights',
};
const PROBE = '한글 편지';
const LOCAL_HAND = 'GangwonEduHyeonokSam';
const WAIT_MS = 2500;
const initialized = new WeakSet();

export function initHandwriting(doc = document) {
  if (initialized.has(doc)) return;
  initialized.add(doc);
  const win = doc.defaultView;
  const fonts = doc.fonts;
  const requests = new Map();
  let localReady = false;

  function load(name) {
    if (!requests.has(name)) {
      const spec = `400 20px "${name}"`;
      // check()는 등록되지 않은 이름에도 true를 줄 수 있어 실제로 매칭된 face까지 확인한다.
      const request = Promise.resolve().then(() => fonts.load(spec, PROBE))
        .then(faces => faces.length > 0 && faces.every(face => face.status === 'loaded') && fonts.check(spec, PROBE))
        .then(loaded => {
          if (name === LOCAL_HAND) localReady = loaded;
          return loaded;
        }).catch(() => false);
      requests.set(name, request);
    }
    return requests.get(name);
  }

  function prepare(id) {
    // 드문 음절이나 말줄임표가 빠진 서체도 본문과 함께 준비한다.
    return Promise.all([load(families[id]), load(LOCAL_HAND)]);
  }

  const mounted = new WeakMap();
  function reveal(el) {
    const id = el.dataset.hand;
    const previous = mounted.get(el);
    // 수첩의 부분 갱신은 기존 노드를 재사용하며 동적으로 붙인 속성을 지우기도 한다.
    if (previous && previous.id === id) {
      if (previous.state && el.dataset.handState !== previous.state) el.dataset.handState = previous.state;
      return;
    }
    if (previous) {
      win.clearTimeout(previous.timeout);
      mounted.delete(el);
      delete el.dataset.handState;
    }
    if (!id) return;
    const current = {id};
    mounted.set(el, current);
    function finish(state) {
      if (mounted.get(el) !== current || current.state) return;
      win.clearTimeout(current.timeout);
      current.state = state;
      el.dataset.handState = state;
    }
    if (!Object.hasOwn(writers,id) || !fonts?.load || !fonts.check) {
      finish('fallback');
      return;
    }
    // 제한 시간은 유휴 프리로드 시점이 아니라 실제로 편지/쪽지를 펼친 순간부터 센다.
    const fallback = () => finish(localReady ? 'local' : 'fallback');
    current.timeout = win.setTimeout(fallback, WAIT_MS);
    prepare(id).then(([loaded,local]) => {
      // 시간이 지나 이미 보이는 문장은 바꾸지 않는다. 새로 연 편지부터 완성된 웹폰트를 쓴다.
      if (loaded && local) finish('ready');
      else fallback();
    });
  }

  // 화면들이 innerHTML과 부분 교체를 함께 사용하므로 새로 붙는 본문만 처리한다.
  function scan(root) {
    if (root.hasAttribute('data-hand')) reveal(root);
    if (root.childElementCount) root.querySelectorAll('[data-hand]').forEach(reveal);
  }
  scan(doc.documentElement);
  const observer = new win.MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') { reveal(record.target); continue; }
      for (const node of record.addedNodes) if (node.nodeType === 1) scan(node);
    }
  });
  observer.observe(doc.documentElement, {childList:true, subtree:true, attributeFilter:['data-hand','data-hand-state']});
  if (fonts?.load && fonts.check) {
    const preload = () => Object.keys(writers).forEach(prepare);
    if (win.requestIdleCallback) win.requestIdleCallback(preload, {timeout:1500});
    else win.setTimeout(preload, 100);
  }
}

if (typeof document !== 'undefined' && document.defaultView?.MutationObserver) initHandwriting();
