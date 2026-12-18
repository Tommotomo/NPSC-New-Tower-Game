// 길드 「Ⅲ 훈련장」 0턴 목인 1합 모의전 & 파티 전술 시너지 점검기 (GUILD-HALL-PLAN.md 5절).
// 실제 전투 수치나 게임 시간·턴을 전혀 바꾸지 않고, 현재 장착 장비·마력석·동료 성장 상태만으로 1라운드 기대 합을 검산한다.
import {effectiveStat} from './stat-growth.js';
import {getJobView} from './job-system.js';
import {playResourceValues} from './play-resources.js';
import {travellingParty} from './party.js';
import {COMBO_SKILLS,COMPANION_ROLES,companionKit,mutualPartners} from './companion-kits.js';
import {npcEffectiveStats,npcGrowthPower,npcProgress} from './npc-progression.js';
import {companionGrowthPlan} from './companion-growth.js';
import {NPC_GROWTH_PROFILES} from './npc-growth-data.js';

export const DUMMY_TIERS = Object.freeze([
  Object.freeze({id:'straw', minMastery:0, name:'짚 허수아비 목인', note:'기본 연무장 짚 목인 · 타격 자세와 기본 합 점검'}),
  Object.freeze({id:'clockwork', minMastery:5, name:'노을쇠 태엽 목인', note:'누적 합동 수련 5회 달성 · 관절 반동으로 연계 타이밍 측정'}),
  Object.freeze({id:'golem', minMastery:15, name:'마석 골렘 목인', note:'누적 합동 수련 15회 달성 · 고층 중장갑 저항 모사'}),
]);

export function totalCompanionMastery(state) {
  let sum = 0;
  for (const name of Object.keys(NPC_GROWTH_PROFILES)) {
    sum += npcProgress(state, name)?.mastery || 0;
  }
  return sum;
}

export function currentDummyTier(state) {
  const mastery = totalCompanionMastery(state);
  let cur = DUMMY_TIERS[0];
  for (const tier of DUMMY_TIERS) if (mastery >= tier.minMastery) cur = tier;
  const next = DUMMY_TIERS.find(tier => tier.minMastery > mastery) || null;
  return {mastery, tier:cur, next};
}

// 등반자 본인의 1합 기준 타격·유지 기대치 (표시 전용 결정론적 산식).
function playerRoundEstimate(state) {
  const str = effectiveStat(state, 'STR') || 10;
  const dex = effectiveStat(state, 'DEX') || 10;
  const intStat = effectiveStat(state, 'INT') || 10;
  const wis = effectiveStat(state, 'WIS') || 10;
  const vit = effectiveStat(state, 'VIT') || 10;
  const career = getJobView(state);
  const res = playResourceValues(state);
  const peak = Math.max(str, dex, intStat);
  const sub = [...[str, dex, intStat].sort((a, b) => b - a)][1] || 10;
  const baseDmg = Math.round(14 + peak * 1.45 + sub * 0.4 + (career.level || 1) * 0.85);
  const sustain = Math.round(vit * 0.9 + wis * 0.8);
  const mainAxis = peak === intStat ? '마력 시전' : peak === dex ? '정밀 연타' : '정면 강타';
  return {
    who:'',
    name:state?.player?.name || '등반자',
    isPlayer:true,
    level:career.level || 1,
    roleId:'leader',
    roleLabel:career.title || '등반자',
    skillName:mainAxis,
    damage:baseDmg,
    support:sustain,
    hp:res.maxHp || 100,
    note:`주력 능력치 ${peak} · 최대 HP ${res.maxHp}`,
  };
}

function companionRoundEstimate(state, name) {
  const prog = npcProgress(state, name);
  const level = prog?.level || 1;
  const kit = companionKit(name, level);
  const roleSpec = COMPANION_ROLES[kit.role] || COMPANION_ROLES.support;
  const power = npcGrowthPower(state, name);
  const eff = npcEffectiveStats(state, name);
  const plan = companionGrowthPlan(name);
  const mainStat = plan ? (eff?.stats?.[plan.attack] || 12) : 12;
  const roleSkill = kit.roleSkill;
  const abilitySkill = kit.ability;
  const mult = abilitySkill?.effect?.mult || roleSkill?.effect?.mult || (kit.role === 'dealer' ? 1.5 : 1.0);
  const rawBase = Math.round((12 + mainStat * (1 + roleSpec.coefficient * 3) + level * 0.65) * Math.min(2.2, Math.max(0.85, mult * 0.72)));
  const damage = Math.round(rawBase * (power.damagePct || 100) / 100 + (power.flatDamage || 0));

  let support = 0;
  for (const sk of [roleSkill, abilitySkill]) {
    if (!sk?.effect) continue;
    const fx = sk.effect;
    if (fx.type === 'heal' || fx.type === 'regen' || fx.type === 'react') {
      support += Math.round(((fx.pct || 12) * 1.2) * (power.healPct || 100) / 100 + (power.flatHeal || 0));
    } else if (fx.type === 'shield' || fx.type === 'guard' || fx.type === 'protect' || fx.type === 'taunt' || fx.type === 'evade' || fx.type === 'absorb') {
      support += Math.round((fx.pct || 25) * 0.85 + (power.armor || 0) * 2);
    } else if (fx.type === 'buff' || fx.type === 'rally' || fx.type === 'status' || fx.type === 'terrain' || fx.type === 'mark' || fx.type === 'gauge') {
      support += Math.round((fx.pct || fx.amount || 18) * 0.7 + (power.pct || 0) * 2);
    }
  }

  return {
    who:name,
    name,
    isPlayer:false,
    level,
    mastery:prog?.mastery || 0,
    roleId:kit.role,
    roleLabel:kit.roleLabel || roleSpec.label,
    skillName:abilitySkill?.name || roleSkill?.name || '기본 지원',
    roleSkillName:roleSkill?.name || '',
    abilityText:abilitySkill?.text || roleSkill?.text || '',
    damage,
    support,
    note:`${roleSkill?.name || '역할기'} · ${abilitySkill?.name || '이능기'}`,
  };
}

export function simulateGuildDummyRound(state) {
  const playerRow = playerRoundEstimate(state);
  const partyNames = travellingParty(state).filter(n => n !== state?.player?.name).slice(0, 4);
  const compRows = partyNames.map(name => companionRoundEstimate(state, name));

  // 지휘/버프형 동료가 파티에 있으면 1합 시너지 배율 반영
  let rallyPct = 0;
  for (const name of partyNames) {
    const kit = companionKit(name, npcProgress(state, name)?.level || 1);
    if (kit.roleSkill?.effect?.type === 'buff') rallyPct += kit.roleSkill.effect.pct || 15;
    if (kit.ability?.effect?.type === 'buff') rallyPct += kit.ability.effect.buff || 0;
    if (kit.roleSkill?.effect?.tag === 'expose' || kit.ability?.effect?.tag === 'expose') rallyPct += 10;
  }
  const activeCombos = COMBO_SKILLS.filter(c => c.pair.every(p => partyNames.includes(p)));
  const nearCombos = COMBO_SKILLS
    .filter(c => !c.pair.every(p => partyNames.includes(p)) && c.pair.some(p => partyNames.includes(p)))
    .map(c => ({...c, missing:c.pair.filter(p => !partyNames.includes(p))}));
  const mutualPairs = [];
  for (let i = 0; i < partyNames.length; i++) {
    for (let j = i + 1; j < partyNames.length; j++) {
      if (mutualPartners(partyNames[i], partyNames[j])) mutualPairs.push([partyNames[i], partyNames[j]]);
    }
  }
  const comboBonusPct = activeCombos.length * 12;
  const totalMult = 1 + Math.min(0.6, (rallyPct + comboBonusPct) / 100);

  const lineup = [playerRow, ...compRows].map((row, idx) => ({
    ...row,
    order:idx + 1,
    finalDamage:Math.round(row.damage * (row.isPlayer || row.roleId === 'dealer' ? totalMult : 1 + Math.min(0.3, rallyPct / 200))),
  }));

  const baseDamage = lineup.reduce((sum, r) => sum + r.damage, 0);
  const totalDamage = lineup.reduce((sum, r) => sum + r.finalDamage, 0);
  const comboDamage = Math.max(0, totalDamage - baseDamage);
  const totalSupport = lineup.reduce((sum, r) => sum + r.support, 0);

  const frontHolders = [...((effectiveStat(state, 'VIT') || 0) >= 18 ? [playerRow.name] : []), ...compRows.filter(r => r.roleId === 'tank').map(r => r.name)];
  const burstHolders = [...(playerRow.damage >= 30 ? [playerRow.name] : []), ...compRows.filter(r => r.roleId === 'dealer').map(r => r.name)];
  const sustainHolders = compRows.filter(r => r.roleId === 'healer' || r.support >= 24).map(r => r.name);
  const tacticHolders = compRows.filter(r => r.roleId === 'control' || r.roleId === 'info').map(r => r.name);

  const coverage = [
    {id:'front', label:'전열 · 방어', ok:frontHolders.length > 0, covered:frontHolders.length > 0, holders:frontHolders},
    {id:'burst', label:'화력 · 돌파', ok:burstHolders.length > 0, covered:burstHolders.length > 0, holders:burstHolders},
    {id:'sustain', label:'치유 · 구호', ok:sustainHolders.length > 0, covered:sustainHolders.length > 0, holders:sustainHolders},
    {id:'tactic', label:'제어 · 정보', ok:tacticHolders.length > 0, covered:tacticHolders.length > 0, holders:tacticHolders},
  ];
  const dummy = currentDummyTier(state);

  return {
    lineup,
    baseDamage,
    totalDamage,
    comboDamage,
    totalSupport,
    synergyPct:Math.round((totalMult - 1) * 100),
    activeCombos,
    nearCombos,
    mutualPairs,
    coverage,
    dummy,
  };
}
