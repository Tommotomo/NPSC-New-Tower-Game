export const REPLY_PHASES=Object.freeze({queue:'저장 대기',prepare:'행동 준비',saveBefore:'요청 전 저장',lock:'기기 동시 진행 확인',prompt:'요청 구성',model:'모델 응답',apply:'답변 반영',saveAfter:'답변 저장',render:'화면 표시'});
const finite=value=>Number.isFinite(value) && value>=0;
export function cleanReplyTiming(value) {
  if (!value || !finite(value.totalMs)) return null;
  const phases={},transfers={};
  for (const key of Object.keys(REPLY_PHASES)) {
    if (finite(value.phases?.[key])) phases[key]=Math.round(value.phases[key]);
    if (['saveBefore','saveAfter'].includes(key) && Number.isSafeInteger(value.transfers?.[key]) && value.transfers[key]>=0) transfers[key]=value.transfers[key];
  }
  return {totalMs:Math.round(value.totalMs),phases,transfers,complete:value.complete===true,
    outcome:['shown','failed','interrupted'].includes(value.outcome) ? value.outcome : ''};
}

export function createReplyTiming({now=()=>performance.now()}={}) {
  const start=now(),phases={},transfers={},listeners=new Set();
  let ended=null,outcome='';
  const snapshot=()=>cleanReplyTiming({totalMs:Math.max(0,(ended ?? now())-start),phases,transfers,complete:ended!==null,outcome});
  function publish(){const value=snapshot();for(const fn of listeners)try{fn(value);}catch{}}
  function add(key,elapsed){if(ended!==null || !Object.hasOwn(REPLY_PHASES,key) || !finite(elapsed))return;phases[key]=(phases[key]||0)+elapsed;publish();}
  return {now,snapshot,add,
    transfer(key,bytes){if(ended!==null || !['saveBefore','saveAfter'].includes(key) || !Number.isSafeInteger(bytes) || bytes<0)return;transfers[key]=(transfers[key]||0)+bytes;publish();},
    measure(key,work){const before=now();let value;try{value=work();}catch(error){add(key,now()-before);throw error;}
      if(value && typeof value.then==='function')return Promise.resolve(value).finally(()=>add(key,now()-before));
      add(key,now()-before);return value;},
    subscribe(fn){listeners.add(fn);try{fn(snapshot());}catch{}return ()=>listeners.delete(fn);},
    finish(result='shown'){if(ended!==null)return;ended=now();outcome=result;publish();listeners.clear();},
  };
}
