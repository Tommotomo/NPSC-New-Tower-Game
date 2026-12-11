import {escapeHTML as h,actionButton,renderDisclosure} from './shared.js';
import {travellingParty} from '../game/party.js';
import {npcEffectiveStats,npcGrowthPower,npcProgress} from '../game/npc-progression.js';
import {companionCombatEffectSummary} from '../game/companion-equipment.js';
import {npcActivityContext,npcGrowthActions,npcTrainingRequirements} from '../game/npc-activities.js';
import {STAT_FIELDS} from '../game/stat-fields.js';
import {GROWTH_CAP,companionGrowthPlan} from '../game/companion-growth.js';

const row=(label,value)=>'<div><dt>'+h(label)+'</dt><dd>'+h(value)+'</dd></div>';

export function npcGrowthPanel(state,name) {
  if (!travellingParty(state).includes(name)) return '';
  const progress=npcProgress(state,name);
  if (!progress) return '';
  const {ready,profile,requirements}=npcTrainingRequirements(state,name);
  const activity=npcActivityContext(state,name);
  const actions=npcGrowthActions(state).filter(action=>action.npcActivity?.kind==='training' && action.people.includes(name));
  const eff=npcEffectiveStats(state,name);
  const gearSummary=companionCombatEffectSummary(state,name);
  const stats=STAT_FIELDS.map(({key,label})=>label+' '+eff.stats[key]+(eff.equip[key]>0 ? ' (+'+eff.equip[key]+')' : '')).join(' · ');
  const plan=companionGrowthPlan(name),power=npcGrowthPower(state,name);
  const label=key=>STAT_FIELDS.find(field=>field.key===key)?.label || key;
  const gained=STAT_FIELDS.map(({key,label})=>progress.stats[key]>progress.baseStats[key] ? label+' +'+(progress.stats[key]-progress.baseStats[key]) : '').filter(Boolean).join(' · ');
  const effects=[power.damagePct>100 ? '피해 +'+(power.damagePct-100)+'%'+(power.flatDamage ? ' (직접 +'+power.flatDamage+')' : '') : (power.flatDamage ? '피해 직접 +'+power.flatDamage : ''),
    power.healPct>100 ? '회복 +'+(power.healPct-100)+'%'+(power.flatHeal ? ' (+'+power.flatHeal+')' : '') : '',
    power.pct ? '효과 +'+power.pct+'%p' : '',power.hp ? '최대 HP +'+power.hp : '',power.armor ? '피격 방어 +'+power.armor : ''].filter(Boolean).join(' · ');
  const planRows=plan ? row('자동 투자',plan.roleLabel+' · '+label(plan.roleStat)+' 중심 · '+plan.order.map(label).join(' → '))+
    row('투자·장비 결과',(gained || (gearSummary.statSummary ? '장비 보정' : '아직 없음'))+(effects ? ' → '+effects : ''))+
    (gearSummary.statSummary ? row('장착 장비 보정',gearSummary.statSummary+(gearSummary.effectsSummary ? ' → '+gearSummary.effectsSummary : '')) : '')+
    row('성장 규칙','오른 1점마다 '+label(plan.attack)+' 피해 +2% · '+label('WIS')+' 회복 +2% · '+label('VIT')+' 최대 HP +3 · '+label(plan.roleStat)+' 기술 효과 +0.5%p (성장 각 '+GROWTH_CAP+'점까지 · 장비 능력치 별도 합산)') : '';
  const buttons=actions.map(action=>actionButton(action.label,'discover-city','','tower-btn secondary',
    'data-id="'+h(action.id)+'" data-turn="'+h(state.turn)+'"'+(state.pendingReply ? ' disabled' : ''))).join('');
  const reason=progress.lastGrowth?.reason || '아직 확인된 성장 활동이 없어.';
  const body='<dl class="vx-facts">'+row('레벨','Lv. '+progress.level+' · 출발 Lv. '+progress.baseLevel)+
    row('경험치',progress.nextXp ? progress.xp+' / '+progress.nextXp+' XP · 다음 레벨까지 '+(progress.nextXp-progress.xp)+' XP' : '최고 레벨')+
    row('성장 방향',profile.growthType)+row('현재 능력치',stats)+row('레벨 성장',progress.statPoints+' 포인트'+(plan ? ' · 역할에 맞춰 자동 투자' : '를 전문 분야에 배분'))+planRows+
    row('최근 성장 이유',reason)+row('다음 수련',profile.trainingLabel+' · 서로 다른 관련 사건 '+Math.min(ready.count,ready.required)+' / '+ready.required+'건')+
    row('숙련',progress.mastery+'회 수련 완료 · 동행 지원의 전문성 향상')+
    (activity.current ? row('현재 활동',activity.current.goal+' · 남은 '+activity.current.remainingMinutes+'분') : '')+
    (activity.recent ? row('최근 독립 활동',activity.recent.goal+' · '+(activity.recent.status==='completed' ? '완료' : '중단')) : '')+'</dl>'+
    (requirements.length ? '<p>'+requirements.map(h).join(' · ')+'</p>' : '')+
    '<p>'+profile.limits.map(h).join(' ')+'</p>'+(buttons ? '<div class="city-discoveries">'+buttons+'</div>' :
      '<p>'+h(ready.ready ? '참가자와 장소·관계 조건을 갖추면 수련을 시작할 수 있어.' : '관련 현장 사건을 더 겪은 뒤 후속 수련을 진행할 수 있어.')+'</p>');
  return renderDisclosure({summary:'성장과 수련 · Lv. '+progress.level,className:'npc-growth',bodyHTML:body});
}
