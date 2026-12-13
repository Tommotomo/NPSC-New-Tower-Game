// 우표 그림에는 테두리·액면이 이미 포함된다. 소인은 우표와 따로 기울인다.
import {ANNEX_STAMP_PLACES} from '../game/annex-data.js';
import {escapeHTML as h} from './shared.js';
const artists = new Set('차무연 사현서 사현우 원새벽 사공묵 백해든 위재이 편도아 단우주 하늘 남라온 채이레 도의현 위새봄 해원결 천태율 권파도 연혜성 주연호 태사랑 명이한 탁나비 남궁헌 강서하 모세 미리암 카인 윤가람 마고 도톰'.split(' '));
export const diaryOrnamentUrl=name=>artists.has(name)?`./assets/diary/ornaments/diary-${name}.png`:'';
export const diaryStampUrl=id=>ANNEX_STAMP_PLACES.includes(id)?`./assets/diary/stamps/${id}.png`:'';
export function mark(placeId,city) {
  const url=diaryStampUrl(placeId) || diaryStampUrl('tower0');
  return `<span class="post"><img data-diary-art src="${url}" alt="${h(city||'탑 우편')} 우표" width="88" height="100"></span>`;
}

// 시안의 48px 선화 순서. 한 장의 마스크로 묶어 선택 상태에 따라 글자색을 따른다.
const glyphs='lock book cloche music heart star moon sun dusk cup focus arrow close talk quill fire compass pin home cat add previous next'.split(' ');
export function icon(key,size=24) {
  const index=glyphs.indexOf(key);
  if (index<0) return '';
  const offset=100*index/(glyphs.length-1);
  return '<span aria-hidden="true" class="diary-glyph" style="--size:'+size+'px;--offset:'+offset+'%"></span>';
}
export const chevron=dir=>icon(dir===1?'next':'previous',15);
