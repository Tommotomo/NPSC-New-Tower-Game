// Party round (v5) panel: enemy intent, companion roster cards and the turn
// queue. Every control is a data-act button handled by the game (combat-plan,
// combat-tactic, combat-combo), so the panel holds no state of its own.
import {combatRoundView} from '../game/combat-round.js';
import {COMBO_SKILLS,companionKit} from '../game/companion-kits.js';
import {localNpcPortrait,npcPortraitUrl} from '../game/portraits.js';
import {animalIcon} from './animal-sprite.js';
import {escapeHTML as h, dsIcon, dsBadge} from './shared.js';

const STAGES=['즉발','선제 의도','준비','공격','일반 의도','회복·종료'];
const SLOT_CODE={attack:'공격',defend:'방어',role:'역할',ability:'이능'};
const GLYPH_ICON={
  attack:'sword',
  defend:'shield',
  role:'star',
  ability:'bolt',
  combo:'link',
  down:'x',
  check:'check',
  cross:'x',
};
const glyph=(name,cls='')=>GLYPH_ICON[name] ? dsIcon(GLYPH_ICON[name],{size:'xs',className:cls ? 'prc-glyph '+cls : 'prc-glyph'}) : '';

function cutoutPortrait(name, size = 'm') {
  const src=npcPortraitUrl(name);
  return src ? localNpcPortrait(src, {size, cutout:true}) : '';
}

function avatar(name,{player=false,cls='',size=''}={}) {
  const src=player ? '' : cutoutPortrait(name, 's');
  return `<span class="prc-avatar${player?' is-player':''}${cls?' '+cls:''}"${size?` style="--prc-size:${size}"`:''} aria-hidden="true">${src?`<img src="${h(src)}" alt="" loading="lazy">`:`<b>${h([...name][0] || '?')}</b>`}</span>`;
}

function stageOf(member) {
  const slot=member.chosen?.slot;
  if (!member.alive || slot==='down') return null;
  if (slot==='combo') return null;
  if (slot==='attack') return 4;
  if (slot==='defend') return 1;
  const kit=companionKit(member.name);
  const type=(slot==='role' ? kit.roleSkill : slot==='ability' ? kit.ability : null)?.effect?.type;
  if (['protect','taunt','absorb','guard','shield','evade','react'].includes(type)) return 1;
  if (['status','buff','rally','terrain','mark','cooldown','gauge'].includes(type)) return 3;
  if (['damage','bomb','dot'].includes(type)) return 4;
  return 6;
}

function comboStage(id) {
  const type=COMBO_SKILLS.find(row=>row.id===id)?.effect?.type;
  return ['shield','absorb'].includes(type) ? 1 : type==='status' ? 3 : 4;
}

// Resolution order the round will follow: stage first, then speed.
function timeline(view,playerName) {
  const rows=[];
  const speed=name=>view.order.indexOf(name);
  for (const name of view.order) {
    if (name===playerName) {rows.push({kind:'player',name,stage:4,label:'선택한 행동',note:'방어·물품이면 1 즉발'});continue;}
    const member=view.members.find(row=>row.name===name);
    if (!member) continue;
    if (!member.alive) {rows.push({kind:'down',name,stage:null,label:'행동 불능'});continue;}
    if (member.chosen?.slot==='combo') continue;
    rows.push({kind:'ally',name,stage:stageOf(member),label:member.chosen?.label || '',target:member.chosen?.target,auto:member.chosen?.auto,slot:member.chosen?.slot});
  }
  if (view.combo) rows.push({kind:'combo',name:view.combo.pair.join('·'),pair:view.combo.pair,stage:comboStage(view.combo.id),
    label:COMBO_SKILLS.find(row=>row.id===view.combo.id)?.name || '협동',sortKey:Math.min(...view.combo.pair.map(speed))});
  if (view.pet?.tokens?.length) {
    for (const tok of view.pet.tokens) {
      rows.push({kind:'pet',name:view.pet.name,stage:tok.stage,label:tok.label,sheet:view.pet.sheet,auto:true,sortKey:tok.stage<=3 ? -1 : 98});
    }
  }
  const intent=view.intent;
  if (intent.mult>0) {
    rows.push({kind:'enemy',name:view.enemy,stage:intent.preemptive ? 2 : 5,label:intent.label,target:intent.aoe ? '파티 전원' : intent.target?.name});
    if (intent.secondary) rows.push({kind:'enemy',name:view.enemy,stage:intent.preemptive ? 2 : 5,label:'추격 ×0.6',target:intent.secondary.target?.name,secondary:true});
  } else rows.push({kind:'enemy',name:view.enemy,stage:null,label:intent.label,passive:true});
  const rank=row=>row.sortKey ?? (row.kind==='enemy' ? 99 : speed(row.name));
  return rows.sort((a,b)=>(a.stage ?? 9)-(b.stage ?? 9) || rank(a)-rank(b));
}

function hpPct(member) {return member.maxHp ? Math.max(0,Math.min(100,Math.round(member.hp/member.maxHp*100))) : 0;}
function hpTone(pct) {return pct<=25 ? 'is-low' : pct<=55 ? 'is-mid' : '';}

function slotButtons(member,chosen,locked,{compact=false}={}) {
  return member.slots.map(slot=>{
    const pressed=chosen?.slot===slot.slot && member.manual;
    const auto=chosen?.slot===slot.slot && chosen.auto;
    const note=slot.blocked || slot.text;
    const disabled=slot.blocked || locked;
    return `<button type="button" class="prc-slot${auto?' is-auto':''}${slot.remaining?' is-cooling':''}" data-act="combat-plan" data-name="${h(member.name)}" data-slot="${h(slot.slot)}" data-tooltip="${h(note)}"
      aria-pressed="${pressed}" aria-label="${h(slot.slotLabel+' '+slot.label+(slot.blocked?' · '+slot.blocked:''))}"${disabled?' disabled':''}>
      ${glyph(slot.slot)}<span class="prc-slot-text"><small class="dossier-mono">${compact ? h(SLOT_CODE[slot.slot] || slot.slotLabel) : h(slot.slotLabel)}</small><span>${h(slot.label)}</span></span>
      ${slot.remaining?`<i class="prc-cool dossier-mono">${h(slot.remaining)}R</i>`:''}</button>`;
  }).join('');
}

function targetPicker(view,member,playerName,locked) {
  const chosen=member.chosen;
  const slot=member.slots.find(row=>row.slot===chosen?.slot);
  if (!slot?.targetKind || !member.alive || member.unwilling) return '';
  const names=view.order.filter(name=>name!==member.name || slot.targetKind==='self');
  return `<div class="prc-targets" role="group" aria-label="${h(member.name)} 대상"><small class="dossier-mono">대상</small>${names.map(name=>
    `<button type="button" class="prc-target" data-act="combat-plan" data-name="${h(member.name)}" data-slot="${h(slot.slot)}" data-target="${h(name)}" aria-pressed="${chosen?.target===name}" data-tooltip="대상 · ${h(name)}" aria-label="대상 ${h(name)}"${locked}>${avatar(name,{player:name===playerName})}<span>${h(name)}</span></button>`).join('')}</div>`;
}

// The slot grid already marks the chosen action (dashed = auto, accent = order),
// so the roster has no action line; only states the grid cannot show sit beside the name.
function rosterTags(member,locked) {
  const chosen=member.chosen;
  if (!member.alive) return '<em class="ds-badge ds-badge--status prc-rtag is-down" data-tone="danger">행동 불능</em>';
  if (member.unwilling) return '<em class="ds-badge ds-badge--status prc-rtag" data-tone="neutral" data-tooltip="협력을 받아들이지 않는 관계 · 자기 판단으로 행동">자기 판단</em>';
  if (chosen?.slot==='combo') return `<em class="ds-badge ds-badge--status prc-rtag is-combo" data-tone="warning">${glyph('combo')}${h(chosen.label || '협동')}</em>`;
  if (member.manual) return `<button type="button" class="ds-btn ds-btn--icon ds-btn--xs prc-creset" data-act="combat-plan" data-name="${h(member.name)}" data-slot="auto" data-tooltip="자동 추천으로 되돌리기" aria-label="${h(member.name)} 자동으로"${locked}>${dsIcon('arrow-back-up',{size:'xs'})}</button>`;
  return '';
}

// 리뉴얼 전투 지휘줄(두 줄 · 12월 20일): 동료 행동 · 동행 동물 · 진형 · 협동 기술 · 순서는 「편성」 서랍 하나에 모은다.
// 서랍은 종이 위로 뜨고(종이를 밀지 않는다), 다시 그려도 열린 채로 남는다. 바깥을 누르거나 Esc를 누르거나 공방이 넘어가면 닫힌다.
let squadOpen=false,squadKey='';
function syncSquad() {
  for (const box of document.querySelectorAll('[data-squad]')) box.classList.toggle('is-open',squadOpen);
  for (const chip of document.querySelectorAll('[data-squad-toggle]')) chip.setAttribute('aria-expanded',String(squadOpen));
}
globalThis.document?.addEventListener?.('click',event=>{
  // 「자세히」·기술·물품 목록은 바깥을 누르면 닫는다.
  for (const pop of document.querySelectorAll('details[name="d3-combat-pop"][open]')) if (!pop.contains(event.target)) pop.open=false;
  if (event.target.closest?.('[data-squad-close]')) {
    if (squadOpen) { squadOpen=false; syncSquad(); }
    return;
  }
  const next=event.target.closest?.('[data-squad-toggle]') ? !squadOpen : squadOpen && Boolean(event.target.closest?.('[data-squad]'));
  if (next===squadOpen) return;
  squadOpen=next;
  syncSquad();
});
globalThis.document?.addEventListener?.('keydown',event=>{
  if (event.key!=='Escape' || !squadOpen || !document.querySelector('[data-squad]')) return;
  squadOpen=false;
  syncSquad();
  document.querySelector('[data-squad-toggle]')?.focus({preventScroll:true});
});

function rosterCards(view,playerName,locked) {
  return `<ul class="prc-roster" aria-label="동료 행동">${view.members.map((member,index)=>{
    const pct=hpPct(member),speed=view.order.indexOf(member.name)+1;
    return `<li class="prc-rcard${member.alive?'':' is-down'}${member.unwilling?' is-unwilling':''}${member.manual?' is-manual':''}" data-role="${h(member.role)}" data-member="${h(member.name)}">
      <div class="prc-rart">${cutoutPortrait(member.name)?`<img src="${h(cutoutPortrait(member.name))}" alt="">`:''}<span class="prc-role dossier-mono">${h(member.roleLabel || '')}</span></div>
      <div class="prc-rbody">
        <header class="prc-rhead"><b>${h(member.name)}</b><small class="prc-rrole d3-only">${h(member.roleLabel || '')}</small>${member.equippedCount>0 ? `<span class="prc-gear dossier-mono" data-tooltip="${h(member.gearNotes || '장착 장비 '+member.equippedCount+'파츠')}">장비 ${h(member.equippedCount)}</span>` : ''}${rosterTags(member,locked)}<span class="prc-speed dossier-mono" title="행동 순서">순서 ${h(speed)}</span></header>
        <div class="prc-hp ${hpTone(pct)}"><span class="prc-hp-bar"><i style="width:${pct}%"></i></span><small class="dossier-mono">${h(member.hp)}<span>/${h(member.maxHp)}</span></small></div>
        <div class="prc-rplan">
          <div class="prc-slots" role="group" aria-label="${h(member.name)} 행동">${slotButtons(member,member.chosen,locked)}</div>
          ${targetPicker(view,member,playerName,locked)}
        </div>
      </div>
    </li>`;
  }).join('')}</ul>`;
}

function comboConditions(combo,gauge) {
  const blocked=combo.blocked || '';
  const trust=!/신뢰|협력 대상/.test(blocked),fill=gauge>=100,ready=!blocked;
  return {trust,fill,ready,other:blocked && trust && fill ? blocked : ''};
}

// B · turn queue, compact: one header line (gauge ring, combos, party tactic)
// and the round's actions grouped by resolution stage on one wrapping line.
function queueStrip(view,playerName,locked) {
  const rows=timeline(view,playerName).filter(row=>row.stage!=null);
  const ring=Math.max(0,Math.min(100,view.gauge));
  const combos=view.combos.map(combo=>{
    const c=comboConditions(combo,view.gauge),selected=view.combo?.id===combo.id;
    const why=c.ready ? '준비 완료' : !c.trust ? '신뢰 60 필요' : !c.fill ? '게이지 '+view.gauge+'/100' : c.other;
    return `<button type="button" class="prc-qcombo${c.ready?' is-ready':''}" data-act="combat-combo" data-combo="${h(selected?'':combo.id)}" aria-pressed="${selected}"${c.ready && !locked || selected ? '' : ' disabled'}
      data-tooltip="${h(combo.name+' · '+combo.pair.join('·')+' — '+combo.text+(selected?' (다시 누르면 취소)':''))}">
      <span class="prc-pair is-chain">${avatar(combo.pair[0])}${avatar(combo.pair[1])}</span><b>${h(combo.name)}</b><small>${h(selected?'사용':why)}</small></button>`;
  }).join('');
  const tactics=Object.entries(view.tactics).map(([id,label])=>
    `<button type="button" class="prc-qtactic" data-act="combat-tactic" data-tactic="${h(id)}" aria-pressed="${view.tactic===id}"${locked}>${h(label)}</button>`).join('');
  const groups=[];
  for (const row of rows) {
    const last=groups.at(-1);
    if (last?.stage===row.stage) last.rows.push(row); else groups.push({stage:row.stage,rows:[row]});
  }
  const token=row=>{
    const face=row.kind==='enemy' ? `<span class="prc-avatar is-enemy" aria-hidden="true">${glyph('attack')}</span>` :
      row.kind==='pet' ? `<span class="prc-avatar is-pet" aria-hidden="true">${animalIcon(row.sheet,{size:16})}</span>` :
      row.kind==='combo' ? `<span class="prc-pair is-mini">${row.pair.map(name=>avatar(name)).join('')}</span>` : avatar(row.name,{player:row.kind==='player'});
    const name=row.kind==='combo' ? row.label : row.kind==='enemy' ? (row.secondary ? '추격' : '적') : row.name;
    const action=row.kind==='combo' ? row.pair.join('·') : row.kind==='enemy' ? (row.secondary ? '→ ' : row.label+' → ')+(row.target || '') : row.label+(row.target?' → '+row.target:'');
    return `<li class="prc-qtoken is-${row.kind}${row.auto?' is-auto':''}" data-tooltip="${h(name+' · '+action+(row.note?' ('+row.note+')':''))}">${face}<span><b>${h(name)}</b><small>${h(action)}</small></span></li>`;
  };
  // Alone, the climber has no gauge, combos or party tactic to set.
  const party=view.members.length>0;
  return `<div class="prc-q">
    <div class="prc-qhead">
      ${party?`<span class="prc-ring" style="--prc-fill:${ring}" role="img" aria-label="연계 게이지 ${h(view.gauge)}/100" data-tooltip="연계 게이지 ${h(view.gauge)}/100 · 100이면 협동 기술"><b class="dossier-mono">${h(view.gauge)}</b></span>`:''}
      ${combos?`<span class="prc-qcombos" role="group" aria-label="협동 기술">${combos}</span>`:''}
      ${view.shield?`<span class="ds-badge ds-badge--status prc-qshield dossier-mono" data-tone="info">결계 −${h(view.shield)}%</span>`:''}
      ${party?`<span class="prc-qtactics" role="group" aria-label="파티 작전">${tactics}</span>`:''}
    </div>
    <ol class="prc-qrow" aria-label="이번 라운드 해결 순서">${groups.map(group=>
      `<li class="prc-qstage${group.rows.some(row=>row.kind==='enemy')?' is-enemy':''}"><span class="prc-qstage-name dossier-mono">${h(group.stage)} ${h(STAGES[group.stage-1])}</span><ol>${group.rows.map(token).join('')}</ol></li>`).join('')}</ol>
  </div>`;
}

function intentCard(view) {
  const intent = view.intent;
  const target = intent.aoe ? '파티 전원' : intent.target?.name || '';
  const secondary = intent.secondary ? `<span class="exp-intent-extra">추격 · ${h(intent.secondary.target?.name || '')} (위력 60%)</span>` : '';
  const statuses = view.enemyStatuses.length ? `<span class="exp-intent-status">${view.enemyStatuses.map(label => `<span class="ds-badge ds-badge--status exp-charge-pill dossier-mono" data-tone="warning">${h(label)}</span>`).join('')}</span>` : '';
  return `<div class="exp-intent-card${intent.preemptive ? ' is-preemptive' : ''}${intent.mult > 0 ? '' : ' is-passive'}" role="status">
    <span class="exp-intent-round d3-only" aria-hidden="true">Round ${h(view.round)}</span>
    <span class="exp-intent-kicker dossier-mono"><span class="d3-hide">${h(view.round)}라운드 · </span>${view.phase === 2 ? '2페이즈 · ' : ''}적 의도</span>
    <strong>${h(intent.label)}${target ? ' → ' + h(target) : ''}${intent.preemptive ? ' <small>선제</small>' : ''}</strong>
    <span class="exp-intent-hint">${h(intent.hint || '')}</span>
    ${secondary}${statuses}
  </div>`;
}

function petCombatBar(view) {
  const pet = view.pet;
  if (!pet) return '';
  const chips = [
    `<span class="ds-badge ds-badge--status prc-pet-chip" data-tone="neutral">${h(pet.bondStage)}</span>`,
    pet.cozyBonusPct ? `<span class="ds-badge ds-badge--status prc-pet-chip" data-tone="info">포근함 +${h(pet.cozyBonusPct)}%</span>` : '',
    pet.happy ? dsBadge({variant: 'status', tone: 'success', icon: 'heart-filled', label: '기분 최고', className: 'prc-pet-chip is-happy'}) : '',
    `<span class="ds-badge ds-badge--status prc-pet-chip dossier-mono" data-tone="neutral">×${h(pet.scale.toFixed(2))}</span>`,
  ].filter(Boolean).join('');
  return `<div class="prc-pet-bar" role="status" aria-label="동행 동물 자동 참전">
    <span class="prc-pet-face">${animalIcon(pet.sheet, {size: 32, label: pet.name})}</span>
    <div class="prc-pet-copy">
      <div class="prc-pet-head"><b>${h(pet.name)}</b><span class="prc-pet-role">${h(pet.familyLabel)} · ${h(pet.role)}</span><span class="prc-pet-chips">${chips}</span></div>
      <p class="prc-pet-desc">${h(pet.summary)}</p>
    </div>
    <span class="ds-badge ds-badge--status prc-pet-auto dossier-mono" data-tone="info">자동 합산 · 무적</span>
  </div>`;
}

function roundPanel(view,state) {
  const locked = state.pendingReply ? ' disabled' : '';
  return `<div class="exp-round-panel">
    ${intentCard(view)}
    ${petCombatBar(view)}
    ${view.members.length ? rosterCards(view, state.player.name, locked) : ''}
    ${queueStrip(view, state.player.name, locked)}
  </div>`;
}

export function partyRoundPanel(state) {
  const view = combatRoundView(state);
  return view ? roundPanel(view, state) : '';
}

// 「편성」 칩: 서랍을 열지 않아도 일행 체력 · 쓰러진 동료 · 진형이 보인다. 협동 기술이 준비되면 모서리에 점이 뜬다.
// 줄을 한 줄로 지키려고 폭을 얼굴 · 진형 · 화살표로만 쓴다. 협공 게이지 숫자는 도움말과 서랍 안에 있다.
function squadChip(view) {
  const party = view.members.length > 0;
  const faces = view.members.map(member => {
    const pct = hpPct(member), src = cutoutPortrait(member.name, 's');
    return `<span class="d3-squad-face${member.alive ? '' : ' is-down'}${member.manual ? ' is-manual' : ''}${hpTone(pct) ? ' ' + hpTone(pct) : ''}">${src ? `<img src="${h(src)}" alt="" loading="lazy">` : `<b>${h([...member.name][0] || '?')}</b>`}<i class="d3-squad-hp"><i style="width:${pct}%"></i></i></span>`;
  }).join('') + (view.pet ? `<span class="d3-squad-face is-pet">${animalIcon(view.pet.sheet, {size: 16})}</span>` : '');
  const down = view.members.filter(member => !member.alive).length;
  const ready = view.combos.some(combo => !combo.blocked);
  const label = party || view.pet ? '편성' : '순서';
  const tactic = party ? view.tactics[view.tactic] || '' : '';
  const summary = [party && '동료 ' + view.members.length + '명', down && '행동 불능 ' + down + '명', view.pet && view.pet.name + ' 자동 참전',
    tactic && '진형 ' + tactic, party && '협공 게이지 ' + view.gauge + '/100', ready && '협동 기술 준비'].filter(Boolean).join(' · ');
  return `<button type="button" class="d3-squad-chip${ready ? ' is-ready' : ''}${down ? ' is-alert' : ''}" data-squad-toggle aria-expanded="${squadOpen}" aria-controls="d3-squad" aria-label="${h(label + ' 열기' + (summary ? ' · ' + summary : ''))}"
    data-tooltip="${h(label)}" data-tooltip-sub="${h(summary || '이번 공방의 해결 순서')}">
    ${faces ? `<span class="d3-squad-faces" aria-hidden="true">${faces}</span>` : `<span class="d3-squad-label">${h(label)}</span>`}
    ${tactic ? `<b class="d3-squad-tactic">${h(tactic)}</b>` : ''}
    <i class="d3-squad-chev" aria-hidden="true">${dsIcon('chevron-up', {size: 'xs'})}</i>
  </button>`;
}

// 리뉴얼 전투 지휘줄용: 「내 행동」 줄 끝에 붙는 칩과, 그 칩이 여는 서랍.
// 좁은 화면(960px 이하)에서는 칩을 숨기고 서랍 내용을 지금처럼 펼쳐 둔다.
export function partyRoundDock(state) {
  const view = combatRoundView(state);
  if (!view) return {chip: '', panel: ''};
  const key = view.enemy + ':' + view.round;
  if (squadKey !== key) { squadKey = key; squadOpen = false; }
  const label = view.members.length || view.pet ? '편성' : '순서';
  return {
    chip: squadChip(view),
    panel: `<div class="d3-squad${squadOpen ? ' is-open' : ''}${view.members.length ? '' : ' is-solo'}" id="d3-squad" data-squad role="group" aria-label="${h(label)}">
      <header class="ds-section-head d3-squad-top"><h3 class="ds-section-head__title">${h(label)}</h3><span class="ds-section-head__meta">${view.members.length ? '동료 행동 · 진형 · 협동 기술 · 이번 공방 순서' : '이번 공방 순서'}</span><button type="button" class="ds-btn ds-btn--ghost ds-btn--xs ds-section-head__trail d3-squad-esc d3-squad-close" data-squad-close aria-label="${h(label)} 닫기"><kbd class="ds-kbd ds-kbd--outline">Esc</kbd><span>닫기</span></button></header>
      ${roundPanel(view, state)}
    </div>`,
  };
}
