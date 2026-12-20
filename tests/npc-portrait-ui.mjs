import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame, PLACES, restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {extraNpcPortrait, fullNpcPortrait, localNpcPortrait, NPC_PORTRAITS, PORTRAIT_SIZES, towerNpcPortrait} from '../dist/game/portraits.js';
import {towerNpcs} from '../dist/game/tower-npc-data.js';
import {npcPortrait, renderPresenceIntelPanel} from '../dist/ui/tactical-intel.js';
import {companionView, sceneView} from '../dist/ui/views.js';

function checkPortraits(state, name, expectedText, expectedLabel, {inPresence = true} = {}) {
  const cards = renderPresenceIntelPanel(state).match(/<article class="presence-card"[\s\S]*?<\/article>/g) || [];
  const card = cards.find(html=>html.includes('class="presence-name">'+name+'</strong>'));
  const profile = companionView({state,places:PLACES});
  if (inPresence) assert.ok(card, name+' must have a presence card');
  else assert.equal(card, undefined, name+' must stay hidden from presence panel');
  assert.ok(profile.includes('class="vx-person-name">'+name+'</h3>'));
  const targets = inPresence ? [[card,'presence-avatar'],[profile,'vx-person-avatar']] : [[profile,'vx-person-avatar']];
  for (const [html,container] of targets) {
    const portrait = html.split('class="'+container+'">')[1].split('</div>')[0];
    if (expectedText === null) {
      assert.doesNotMatch(portrait,/sb-lv-badge/);
    } else {
      assert.ok(portrait.includes('aria-label="'+expectedLabel+'"'));
      assert.ok(portrait.includes('>'+expectedText+'</span>'));
    }
    if (expectedText === '???') assert.doesNotMatch(html,/lv\.\s*42|레벨\s*42/i);
  }
}

test('encountered and cooperating NPC portraits conceal levels until joining the party',()=>{
  let state = createGame({name:'단비'},{firstMeeting:'남라온'});
  checkPortraits(state,'남라온','???','레벨 미확인');
  changeParty(state,'cooperate','남라온');
  checkPortraits(state,'남라온','???','레벨 미확인');
  changeParty(state,'join','남라온');
  checkPortraits(state,'남라온','LV.42','레벨 42');
  state = restoreRecord(structuredClone(state));
  checkPortraits(state,'남라온','LV.42','레벨 42');
  changeParty(state,'leave','남라온');
  changeParty(state,'meet','남라온');
  checkPortraits(state,'남라온','???','레벨 미확인');
});

test('a traveller without a configured level gets a visible level even with a fallback portrait',()=>{
  const state = createGame({name:'단비'},{firstMeeting:'새 길잡이'});
  checkPortraits(state,'새 길잡이',null,null,{inPresence:false});
  changeParty(state,'join','새 길잡이');
  checkPortraits(state,'새 길잡이','LV.01','레벨 1');
});

test('presence avatar level badges stay bold for both hidden (???) and numeric levels',()=>{
  const css = readFileSync(new URL('../dist/ui/tactical-dossier.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.presence-avatar\s+\.sb-lv-badge\s*\{[^}]*font-weight\s*:\s*[1-5]00/);
  assert.match(css, /\.presence-avatar\s+\.sb-lv-badge\s*\{[^}]*font-weight\s*:\s*(?:700|800|900|bold)\b/);
});

test('all NPC portraits and cutouts have s/m/l size variants on disk and resolve cleanly',()=>{
  for (const size of PORTRAIT_SIZES) {
    assert.ok(existsSync(new URL('../dist/' + extraNpcPortrait(size), import.meta.url)), `missing extra silhouette ${size}`);
    for (const [name, src] of Object.entries(NPC_PORTRAITS)) {
      for (const cutout of [false, true]) {
        const rel = localNpcPortrait(src, {size, cutout});
        assert.ok(rel, `${name} ${cutout ? 'cutout' : 'bg'} ${size} path should be non-empty`);
        assert.ok(existsSync(new URL('../dist/' + rel, import.meta.url)), `missing ${rel}`);
      }
    }
  }
  assert.match(npcPortrait('남라온', null, {size: 's'}), /assets\/portraits\/s\/npc-11\.webp/);
  assert.match(npcPortrait('남라온', null, {size: 'm'}), /assets\/portraits\/m\/npc-11\.webp/);
  assert.match(npcPortrait('남라온', null, {size: 'l'}), /assets\/portraits\/npc-11\.webp/);
  assert.match(npcPortrait('남라온', null, {size: 's', cutout: true}), /assets\/portraits-cutout\/s\/npc-11\.webp/);
});

test('all 10 unofficial random tower NPCs have bust (s/m/l) and full silhouette portraits on disk',()=>{
  for (const npc of towerNpcs) {
    for (const size of PORTRAIT_SIZES) {
      const bust = towerNpcPortrait(npc.id, {size});
      assert.ok(bust, `missing bust path for ${npc.id} ${size}`);
      assert.ok(existsSync(new URL('../dist/' + bust, import.meta.url)), `missing file ${bust}`);
    }
    const full = fullNpcPortrait(npc.name);
    assert.ok(full, `missing full portrait path for ${npc.name}`);
    assert.ok(existsSync(new URL('../dist/' + full, import.meta.url)), `missing full file ${full}`);
    assert.match(npcPortrait(npc.name, null, {size: 'm'}), /assets\/portraits\/m\/npc-r\d{2}\.webp/);
    assert.match(npcPortrait(npc.name, null, {size: 's', cutout: true}), /assets\/portraits\/s\/npc-r\d{2}\.webp/);
  }
  const s = createGame({name: '단비'}, {opening: 'tower'});
  s.place = 'tower75';
  s.tower.activeFloor = 75;
  s.tower.exploredFloors = [75];
  s.tower.regionalNpcStops = [{floor: 75, npcId: 'NPC02', met: false}];
  const html = sceneView({state: s, places: PLACES});
  assert.match(html, /npc-room-stop side-door-stop is-unmet has-npc-art/);
  assert.match(html, /--npc-stop-art:url\('\.\/assets\/portraits\/m\/npc-r02\.webp'\)/);
  assert.match(html, /--npc-stop-pos:50% 4%/);
  assert.match(html, /<i class="npc-room-stop-art" aria-hidden="true"><\/i>/);

  // 곁 공간 안에서도 전신 실루엣을 절대 위치 .npc-room-stop-art 배경으로만 깔아 카드 높이가 늘어나지 않는다.
  s.tower.inNpcRoom = 75;
  s.tower.regionalNpcStops = [{floor: 75, npcId: 'NPC02', met: true}];
  const insideHtml = sceneView({state: s, places: PLACES});
  assert.match(insideHtml, /npc-room-stop side-door-stop is-inside is-met has-npc-art[^>]*data-npc-full="1"/);
  assert.match(insideHtml, /--npc-stop-art:url\('\.\/assets\/portraits-full\/npc-r02\.webp'\)/);
  assert.doesNotMatch(insideHtml, /npc-room-full-vignette|<img[^>]*portraits-full/);
  const polishCss = readFileSync(new URL('../dist/ui/aesthetic-polish.css', import.meta.url), 'utf8');
  assert.match(polishCss, /\.side-door-stop > \.side-door-actions \{\s*flex: 0 0 auto;/);
});
