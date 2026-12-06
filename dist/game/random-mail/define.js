// 잡우편 원고 한 종을 정의할 때 쓰는 도우미. 갈래별 파일이 이 함수로 목록을 만든다.
// 형식 설명은 ../random-mail-data.js 맨 위 주석을 본다.

export function defineTemplates(cat, list) {
  return Object.freeze(list.map(spec => Object.freeze({
    weight: 3,
    once: false,
    cooldownDays: null,
    when: {},
    place: null,
    vars: {},
    reactions: [],
    postscript: [''],
    look: null,
    formal: false,
    chain: null,
    ...spec,
    cat,
  })));
}
