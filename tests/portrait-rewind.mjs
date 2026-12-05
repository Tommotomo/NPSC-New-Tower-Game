import test from 'node:test';
import assert from 'node:assert/strict';
import {captureTurnDomain, turnDomainChanges} from '../dist/game/turn-rewind.js';

// 반신 이미지도 두상처럼 턴 기록에서 빠져야 되감기·장면 다시 받기에서 지워지지 않는다.
test('턴 기록은 두상·반신 이미지를 담지 않는다', () => {
  const before = {player: {name: '백영원', avatar: 'data:image/png;base64,AAA', bodyAvatar: 'data:image/png;base64,BBB'}};
  const domain = captureTurnDomain(before);
  assert.equal(domain.player.name, '백영원');
  assert.ok(!('avatar' in domain.player));
  assert.ok(!('bodyAvatar' in domain.player));
});

test('이미지만 바꾼 변화는 되감기 대상이 아니다', () => {
  const before = {player: {name: '백영원', avatar: ''}};
  const after = {player: {name: '백영원', avatar: 'data:image/png;base64,AAA', bodyAvatar: 'data:image/png;base64,BBB'}};
  assert.deepEqual(turnDomainChanges(before, after), []);
});
