import {escapeHTML as h} from './shared.js';

export function porchSpecialControls(view,blocked='') {
  const attrs=`data-id="${h(view.person)}" data-visit="${h(view.visitKey)}" data-revision="${view.revision}"`;
  const button=(kind,choice,label,reason='')=>`<button type="button" class="cat-btn is-mini" data-act="gate-special" ${attrs} data-kind="${kind}" data-choice="${h(choice)}"${blocked || reason ? ` disabled title="${h(blocked || reason)}"` : ''}><span>${h(label)}</span></button>`;
  const step=(title,body,done=false)=>`<div class="gate-step${done ? ' is-done' : ''}"><div class="gate-step-head"><b>${title}</b></div>${body}</div>`;
  let content='';
  if (view.kind==='bori') {
    content+=step('① 작은 냄비 간보기',view.done.taste ? `<p class="gate-step-line">${h(view.done.taste)}</p>`
      : `<p class="gate-step-line">혀가 없는 영감 대신 한 술 맛보고 알려 줘. 다음 방문에도 네 입맛을 기억할 거야.</p><div class="gate-acts">${view.tastes.map(taste=>button('taste',taste.id,taste.label)).join('')}</div>`,Boolean(view.done.taste));
    content+=step('② 두 수저 도시락',view.done.lunch ? `<p class="gate-step-line">${h(view.done.lunch)}</p>`
      : `<p class="gate-step-line">영감이 가져온 재료에 내 식재료 1개를 보태 도시락 한 끼를 싸자. 방문마다 한 번 받을 수 있어.</p>
        ${view.foods.length ? `<div class="gate-acts">${view.foods.map(food=>button('lunch',food.id,`${food.name} 1개 보태기 · 보유 ${food.owned}`,view.lunchBlocked)).join('')}</div>` : '<p class="gate-panel-meta">가방에 요리 식재료를 챙겨 오면 도시락을 부탁할 수 있어.</p>'}`,Boolean(view.done.lunch));
  } else {
    content+=step('① 처마 아래 빗소리',view.done.story ? `<p class="gate-step-line">“${h(view.done.story)}”</p>`
      : `<p class="gate-step-line">소해가 작은 우산을 거꾸로 받치고 유실물 장부를 펼쳐.</p><div class="gate-acts">${button('story','','유실물 이야기 듣기')}</div>`,Boolean(view.done.story));
    content+=step('② 유실물 장부',view.done.appraisal ? `<p class="gate-step-line">${h(view.done.appraisal)}</p>`
      : `<p class="gate-step-line">물건 한 점의 빗소리를 듣거나, 표시된 곳에 다녀온 후일담을 전할 수 있어. 감정한 물건은 그대로 돌려줘.</p>
        ${view.appraisals.length ? `<div class="gate-acts">${view.appraisals.map(offer=>button('appraise',offer.id,offer.label)).join('')}</div>` : '<p class="gate-panel-meta">양철 단추나 탑에서 얻은 기념품을 가져와 봐. 감정했던 장소에 다녀오면 그 뒤의 이야기도 전할 수 있어.</p>'}`,Boolean(view.done.appraisal));
  }
  return `<div class="gate-steps">${content}${step('③ 이야기 이어가기',`<div class="gate-acts"><button type="button" class="cat-btn is-primary" data-act="gate-special-talk" ${attrs}${blocked ? ` disabled title="${h(blocked)}"` : ''}><span>처마에서 이야기하기 · 장면</span></button></div>`)}</div>`;
}
