import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {continentOf} from '../dist/game/continents-data.js';
import {GUILD_BRANCHES} from '../dist/game/guild-data.js';
import {OVERSEAS_EXPEDITIONS, OVERSEAS_REWARD, expeditionKeepsakeFor} from '../dist/game/guild-expedition-data.js';
import {activeExpeditionView, expeditionPostings, guildExpeditionXp, guildPromptContext, pairNotes} from '../dist/game/guild-expedition.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {guildWindowView, expeditionActions} from '../dist/ui/guild.js';

function goBranch(state, branchId) {
  const b = GUILD_BRANCHES.find(x => x.id === branchId);
  setLocation(state, b.place);
  if (b.district) state.tower.district = b.district;
}

function op(state, cmd) {
  performFieldAction(state, {expectedRevision: state.field.revision, ...cmd});
  validateRecord(state);
  return state.log.at(-1)?.text || '';
}

test('6 overseas guild expeditions cover all 6 continents and 6 guild branches with unique keepsakes', () => {
  assert.equal(OVERSEAS_EXPEDITIONS.length, 6);
  assert.deepEqual(
    OVERSEAS_EXPEDITIONS.map(e => e.continent).sort(),
    ['ardena', 'mirzar', 'nevra', 'sarawa', 'svalen', 'valtera'],
  );
  assert.equal(new Set(OVERSEAS_EXPEDITIONS.map(e => e.branch)).size, 6);
  assert.equal(new Set(OVERSEAS_EXPEDITIONS.map(e => e.keepsake.name)).size, 6);
  for (const entry of OVERSEAS_EXPEDITIONS) {
    assert.ok(placeById[entry.targetPlace], entry.targetPlace);
    assert.ok(placeById[entry.campPlace], entry.campPlace);
    assert.equal(continentOf(entry.targetPlace), entry.continent);
    assert.equal(continentOf(entry.campPlace), entry.continent);
    assert.ok(expeditionKeepsakeFor(entry.id));
  }
});

test('all 6 overseas expeditions can be joined, walked through 3 acts across continents, and settled cleanly', () => {
  const state = createGame({name: '여울'});
  state.field.coins = 100;

  for (const entry of OVERSEAS_EXPEDITIONS) {
    goBranch(state, entry.branch);
    const postings = expeditionPostings(state);
    const card = postings.find(p => p.id === entry.id);
    assert.ok(card, `${entry.id} should be posted at its home branch ${entry.branch}`);
    assert.equal(card.kind, 'overseas');

    const beforeCoins = state.field.coins;
    const beforeXp = guildExpeditionXp(state);

    op(state, {type: 'guild-expedition-join', id: entry.id});
    let view = activeExpeditionView(state);
    assert.equal(view.nextAct, 1);
    assert.equal(view.here, true);

    // Act 1: Departure check at guild branch
    op(state, {type: 'guild-expedition-act', id: entry.id, choice: 'check'});
    view = activeExpeditionView(state);
    assert.equal(view.nextAct, 2);
    assert.equal(view.here, false);

    // Travel to overseas targetPlace for Act 2
    setLocation(state, entry.targetPlace);
    view = activeExpeditionView(state);
    assert.equal(view.here, true);
    assert.match(expeditionActions(state, view, {open: true}), /원정 행동/u);
    op(state, {type: 'guild-expedition-act', id: entry.id, choice: entry.fork.options[0].key});

    // Travel to overseas campPlace for Act 3
    setLocation(state, entry.campPlace);
    view = activeExpeditionView(state);
    assert.equal(view.nextAct, 3);
    assert.equal(view.here, true);
    const endText = op(state, {type: 'guild-expedition-act', id: entry.id, choice: entry.camp.options[0].key});
    assert.match(endText, /현지 결말/u);

    assert.equal(activeExpeditionView(state), null);
    assert.equal(state.field.coins, beforeCoins + OVERSEAS_REWARD.coins);
    assert.equal(guildExpeditionXp(state), beforeXp + OVERSEAS_REWARD.xp);
    assert.equal(state.items['item.guild.' + entry.id], 1);
  }

  assert.equal(guildExpeditionXp(state), 6 * OVERSEAS_REWARD.xp);
  assert.equal(pairNotes(state).length, 6);

  // Pair note appears in prompt context when both NPCs are present
  state.scenePeople = ['단우주', '위새봄'];
  assert.ok(guildPromptContext(state).guild.pairNotes.some(n => n.includes('보크홀름')));

  const restored = restoreRecord(structuredClone(state));
  assert.equal(guildExpeditionXp(restored), 6 * OVERSEAS_REWARD.xp);
});

test('dropping an overseas expedition returns it to the board and guild UI renders overseas badge', () => {
  const state = createGame({name: '여울'});
  goBranch(state, 'fourways');
  const boardHtml = guildWindowView(state, {tab: 'board', pick: 'gxo01'});
  assert.match(boardHtml, /해외 원정/u);
  assert.match(boardHtml, /눈밭 위 해안 지도/u);
  assert.match(boardHtml, /스발렌 · 보크홀름/u);

  op(state, {type: 'guild-expedition-join', id: 'gxo01'});
  op(state, {type: 'guild-expedition-drop', id: 'gxo01'});
  assert.equal(activeExpeditionView(state), null);
  assert.ok(expeditionPostings(state).some(p => p.id === 'gxo01' && !p.accepted));
});
