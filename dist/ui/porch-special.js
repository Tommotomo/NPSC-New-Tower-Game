import {escapeHTML as h} from './shared.js';
import {dsButton} from './ds/primitives.js';

export function porchDialogue(dialogue,{person,action,blocked='',attrs='',greet=false}={}) {
  if (!dialogue) return '';
  const base=[attrs,`data-visit="${h(dialogue.visitKey || '')}"`,blocked ? `title="${h(blocked)}"` : ''].filter(Boolean).join(' ');
  const choiceButton=(choice,label,variant='secondary')=>dsButton({
    label,variant,size:'sm',action,id:person,disabled:Boolean(blocked),attrs:`${base} data-choice="${h(choice)}"`,
  });
  if (dialogue.reply) return `<div class="gate-block gate-dialogue">
    ${dialogue.choiceLabel ? `<p class="gate-step-line"><b>${h(dialogue.choiceLabel)}</b></p>` : ''}
    <p class="gate-say">“${h(dialogue.reply)}”</p>
    <span class="gate-panel-meta">평상 기록에 남겼어.</span>
  </div>`;
  return `<div class="gate-block gate-dialogue">
    <p class="gate-say">“${h(dialogue.greeting)}”</p>
    <div class="gate-acts">${dialogue.choices.map(option=>choiceButton(option.id,option.label)).join('')}
      ${greet ? choiceButton('','가볍게 인사하기') : ''}</div>
    ${blocked ? `<span class="gate-panel-meta">${h(blocked)}</span>` : ''}
  </div>`;
}

export function porchSpecialControls(view,blocked='') {
  const revision=`data-revision="${view.revision}"`;
  const button=(kind,choice,label,reason='')=>dsButton({
    label,size:'sm',action:'gate-special',id:view.person,disabled:Boolean(blocked || reason),
    attrs:`data-visit="${h(view.visitKey)}" ${revision} data-kind="${kind}" data-choice="${h(choice)}"${blocked || reason ? ` title="${h(blocked || reason)}"` : ''}`,
  });
  const step=(title,body,done=false)=>`<div class="gate-step${done ? ' is-done' : ''}"><div class="gate-step-head"><b>${title}</b></div>${body}</div>`;
  let content='';
  if (view.kind==='bori') {
    content+=step('작은 냄비 간보기',view.done.taste ? `<p class="gate-step-line">${h(view.done.taste)}</p>`
      : `<p class="gate-step-line">혀가 없는 영감 대신 한 술 맛보고 알려 줘. 다음 방문에도 네 입맛을 기억할 거야.</p><div class="gate-acts">${view.tastes.map(taste=>button('taste',taste.id,taste.label)).join('')}</div>`,Boolean(view.done.taste));
    content+=step('두 수저 도시락',view.done.lunch ? `<p class="gate-step-line">${h(view.done.lunch)}</p>`
      : `<p class="gate-step-line">영감이 가져온 재료에 내 식재료 1개를 보태 도시락 한 끼를 싸자. 방문마다 한 번 받을 수 있어.</p>
        ${view.foods.length ? `<div class="gate-acts">${view.foods.map(food=>button('lunch',food.id,`${food.name} 1개 보태기 · 보유 ${food.owned}`,view.lunchBlocked)).join('')}</div>` : '<p class="gate-panel-meta">가방에 요리 식재료를 챙겨 오면 도시락을 부탁할 수 있어.</p>'}`,Boolean(view.done.lunch));
  } else {
    content+=step('처마 아래 빗소리',view.done.story ? `<p class="gate-step-line">“${h(view.done.story)}”</p>`
      : `<p class="gate-step-line">소해가 작은 우산을 거꾸로 받치고 유실물 장부를 펼쳐.</p><div class="gate-acts">${button('story','','유실물 이야기 듣기')}</div>`,Boolean(view.done.story));
    content+=step('유실물 장부',view.done.appraisal ? `<p class="gate-step-line">${h(view.done.appraisal)}</p>`
      : `<p class="gate-step-line">물건 한 점의 빗소리를 듣거나, 표시된 곳에 다녀온 후일담을 전할 수 있어. 감정한 물건은 그대로 돌려줘.</p>
        ${view.appraisals.length ? `<div class="gate-acts">${view.appraisals.map(offer=>button('appraise',offer.id,offer.label)).join('')}</div>` : '<p class="gate-panel-meta">양철 단추나 탑에서 얻은 기념품을 가져와 봐. 감정했던 장소에 다녀오면 그 뒤의 이야기도 전할 수 있어.</p>'}`,Boolean(view.done.appraisal));
  }
  const dialogue=porchDialogue(view.dialogue,{person:view.person,action:'gate-special-talk',blocked,attrs:revision});
  return `<div class="gate-steps">${dialogue || `<p class="gate-say">“${h(view.greeting)}”</p>`}${content}</div>`;
}
