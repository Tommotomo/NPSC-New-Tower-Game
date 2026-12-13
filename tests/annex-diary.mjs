import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,setLocation,validateRecord} from '../dist/game/engine.js';
import {adventureDay} from '../dist/game/world-clock.js';
import {ANNEX_STAMP_PLACES,initialAnnex,restoreAnnex,validAnnex} from '../dist/game/annex-data.js';
import {withDerivedCache} from '../dist/game/derived-cache.js';
import {
  annexDiaryEntries,annexStampPlace,annexViewData,archiveAnnexDiary,claimAnnexNote,prepareAnnexAiVoiceRequest,
  saveAnnexAiVoice,saveAnnexDiaryReply,selectAnnexPartner,setAnnexTimeOverride,
} from '../dist/game/annex.js';

function resident({mate='사현서',lovers=[],homeCity='bellgate'}={}) {
  const s=createGame({name:'일기 검수',homeCity});
  const floors=Array.from({length:24},(_,n)=>n);
  s.place='tower0';
  s.visited=[...new Set([...s.visited,'bellgate',...floors.map(n=>'tower'+n)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:0,highestFloor:23,exploredFloors:floors,
    clearedFloors:floors.slice(0,23),observedFloors:floors.slice(1,23),hornObserved:true});
  s.clock.elapsedMinutes=40*1440+120;
  if (mate) s.tower.yard.home={mate,solo:false};
  lovers.forEach((name,i)=>s.log.push({
    id:'rel-'+i,role:'system',place:'bellgate',turn:0,text:name+'과 연인이 되었다.',
    giftAction:{person:name,points:80-i,bypassDailyCap:true,relationSet:'연인',day:5+i},
  }));
  validateRecord(s);
  return s;
}

test('old rooms stay unchanged on render; diary writes do not rewrite old fields or erase empty slot aliases',()=>{
  const s=resident();
  const a=s.tower.yard.annex=initialAnnex();
  for (const key of ['diary','theme','aiVoice','claimedMilestones','lastMealDay','lastNoteDay','vowCelebratedDay']) delete a[key];
  a.slots={table:null,crate:null,bedside:'yarn-basket',shelf:'pocket-watch',wall:null,audio:null};
  a.memories=[{id:'old',day:1,partner:'사현서',kind:'memo',text:'지난 추억'}];
  const original=structuredClone(s);
  const view=annexViewData(s);
  assert.equal(view.diary[0].archived,false);
  assert.equal(view.slots.find(x=>x.id==='window').itemId,null);
  assert.deepEqual(s,original);
  const entry=archiveAnnexDiary(s).entry;
  assert.equal(entry.text,view.note.text);
  assert.equal(entry.giftLabel,view.note.gift.label);
  assert.equal(entry.day,adventureDay(s.clock));
  assert.equal(entry.dday,view.dday);
  assert.equal(archiveAnnexDiary(s).changed,false);
  saveAnnexDiaryReply(s,'첫 줄\n둘째 줄',entry);
  const {diary,...legacy}=a;
  assert.deepEqual(legacy,original.tower.yard.annex);
  assert.equal(diary.length,1);
  assert.equal(diary[0].reply,'첫 줄\n둘째 줄');
  const loaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(loaded.tower.yard.annex,a);
  restoreAnnex(loaded.tower.yard);
  assert.equal(loaded.tower.yard.annex.slots.window,null);
  assert.equal(loaded.tower.yard.annex.slots.rug,'yarn-basket');
  assert.deepEqual(loaded.tower.yard.annex.diary,diary);
  validateRecord(loaded);
});

test('only today can be edited; history keeps the note, date, D+, lighting, title, gift and the last reply',()=>{
  const s=resident();
  setAnnexTimeOverride(s,'sunset');
  const entry=archiveAnnexDiary(s).entry;
  assert.equal(entry.time,'노을');
  assert.throws(()=>saveAnnexDiaryReply(s,'  ',entry));
  assert.throws(()=>saveAnnexDiaryReply(s,'가'.repeat(121),entry));
  saveAnnexDiaryReply(s,'가'.repeat(120),entry);
  const saved=saveAnnexDiaryReply(s,'다시 쓴 <글> & 답장',entry).entry;
  setAnnexTimeOverride(s,'night-rain');
  s.clock.elapsedMinutes+=1440;
  assert.equal(archiveAnnexDiary(s).entry.time,'밤비');
  const before=structuredClone(s);
  assert.throws(()=>saveAnnexDiaryReply(s,'과거 수정',entry));
  assert.throws(()=>claimAnnexNote(s,entry));
  const entries=annexDiaryEntries(s);
  assert.equal(entries.length,2);
  assert.equal(entries[0].reply,'');
  assert.deepEqual(entries[1],{...saved,archived:true});
  entries[1].text='변조';
  assert.deepEqual(s,before);
  validateRecord(s);
});

test('partner switching isolates archives and drafts, while a single room-wide reward survives reload',()=>{
  const s=resident({lovers:['사현서','남라온']});
  selectAnnexPartner(s,'사현서');
  const first=archiveAnnexDiary(s).entry;
  const before=structuredClone([s.field.coins,s.player.sheet.resources,s.turn,s.clock]);
  saveAnnexDiaryReply(s,'현서에게',first);
  selectAnnexPartner(s,'남라온');
  const second=archiveAnnexDiary(s).entry;
  assert.equal(second.partner,'남라온');
  assert.equal(second.reply,'');
  assert.throws(()=>saveAnnexDiaryReply(s,'잘못된 답장',first));
  assert.throws(()=>claimAnnexNote(s,first));
  assert.deepEqual([s.field.coins,s.player.sheet.resources,s.turn,s.clock],before);
  const result=claimAnnexNote(s,second);
  assert.ok(result.message.includes(second.giftLabel));
  assert.equal(s.tower.yard.annex.lastNoteDay,second.day);
  const loaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  selectAnnexPartner(loaded,'사현서');
  const view=annexViewData(loaded);
  assert.equal(view.diary.length,1);
  assert.equal(view.diary[0].reply,'현서에게');
  assert.equal(view.diary[0].claimed,true);
  const snapshot=structuredClone(loaded);
  assert.throws(()=>claimAnnexNote(loaded,first));
  assert.deepEqual(loaded,snapshot);
  assert.equal(loaded.tower.yard.annex.memories.filter(m=>m.kind==='note').length,1);
});

test('AI replies are tied to the requesting partner and day; refreshed dialogue cannot overwrite an answered note',()=>{
  const s=resident();
  const req=prepareAnnexAiVoiceRequest(s);
  const target={partner:req.partnerName,day:req.day};
  const voice={quote:'반가워.',lines:['어서 와.'],noteText:'새로 쓴 글.'};
  archiveAnnexDiary(s);
  saveAnnexAiVoice(s,voice,target);
  assert.equal(annexDiaryEntries(s)[0].text,voice.noteText);
  const saved=saveAnnexDiaryReply(s,'원래의 답장',target).entry;
  saveAnnexAiVoice(s,{...voice,noteText:'다른 글.'},target);
  assert.deepEqual(annexDiaryEntries(s)[0],{...saved,archived:true});
  s.tower.yard.home.mate='남라온';
  const switched=structuredClone(s);
  assert.throws(()=>saveAnnexAiVoice(s,voice,target));
  assert.deepEqual(s,switched);
  s.tower.yard.home.mate=null;
  assert.equal(annexDiaryEntries(s).length,0);
  assert.throws(()=>saveAnnexAiVoice(s,voice,target));
  s.tower.yard.home.mate='사현서';
  s.clock.elapsedMinutes+=1440;
  assert.throws(()=>saveAnnexAiVoice(s,voice,target));
  assert.equal(annexDiaryEntries(s)[1].reply,'원래의 답장');
});

test('solo, locked or read-only visits never create an archive or a gift',()=>{
  for(const s of [resident({mate:null}),resident({homeCity:null}),resident()]) {
    if (annexViewData(s).companion) s.place='tower1';
    const before=structuredClone(s);
    assert.equal(archiveAnnexDiary(s).changed,false);
    assert.throws(()=>saveAnnexDiaryReply(s,'남길 수 없는 글',{day:adventureDay(s.clock),partner:'사현서'}));
    assert.throws(()=>claimAnnexNote(s));
    assert.deepEqual(s,before);
  }
});

test('v1 diary validation rejects duplicate identities, bad times, forged gifts and overlong replies',()=>{
  const s=resident();
  const first=archiveAnnexDiary(s).entry;
  const a=s.tower.yard.annex;
  assert.ok(validAnnex(a));
  assert.equal(validAnnex({...a,diary:[first,first]}),false);
  assert.equal(validAnnex({...a,diary:[{...first,placeId:'unknown'}]}),false);
  for (const patch of [{time:'낮'},{giftLabel:'금화 1만닢'},{day:1.5},{dday:-1},{partner:''},{reply:'나'.repeat(121)},{fromAi:1}]) {
    assert.equal(validAnnex({...a,diary:[{...first,...patch}]}),false);
  }
});

test('a stamp follows confirmed presence on capture and remains in that city through travel, edits and reload',()=>{
  const s=resident();
  s.partyMembers=['사현서'];s.companion='사현서';
  setLocation(s,'sailport');
  const first=archiveAnnexDiary(s).entry;
  assert.equal(first.placeId,'sailport');
  setLocation(s,'bellgate');
  assert.equal(annexStampPlace(s),'bellgate');
  assert.equal(annexDiaryEntries(s)[0].placeId,'sailport');
  saveAnnexDiaryReply(s,'집에 돌아왔어.',first);
  s.clock.elapsedMinutes+=1440;
  archiveAnnexDiary(s);
  const loaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(annexDiaryEntries(loaded).map(e=>e.placeId),['bellgate','sailport']);
  for (const id of ANNEX_STAMP_PLACES) {
    loaded.place=id;
    assert.equal(annexStampPlace(loaded),id);
  }
  loaded.place='havvik';
  assert.equal(annexStampPlace(loaded),'bellgate');
  loaded.home.city=loaded.player.homeCity=null;
  assert.equal(annexStampPlace(loaded),'tower0');
});

test('a disclosed offstage activity supplies the stamp; changes of partner in one cache scope never cross archives',()=>{
  const s=resident({lovers:['사현서','남라온']});
  s.place='sailport';s.scenePeople=['사현서'];
  const goal={names:['남라온'],place:'redforge',disclosed:true,dueAt:s.clock.elapsedMinutes+120};
  s.career.npcActivities={version:1,scheduled:[goal],completed:[]};
  withDerivedCache(()=>{
    selectAnnexPartner(s,'사현서');
    const one=archiveAnnexDiary(s).entry;
    assert.equal(one.partner,'사현서');
    assert.equal(one.placeId,'sailport');
    selectAnnexPartner(s,'남라온');
    const two=archiveAnnexDiary(s).entry;
    assert.equal(two.partner,'남라온');
    assert.equal(two.placeId,'redforge');
  });
  goal.disclosed=false;
  assert.equal(annexStampPlace(s),'bellgate');
  assert.equal(annexDiaryEntries(s)[0].placeId,'redforge');
});

test('old diary entries without stamps show a residence fallback without changing the saved data',()=>{
  const s=resident();
  archiveAnnexDiary(s);
  delete s.tower.yard.annex.diary[0].placeId;
  const old=restoreRecord(JSON.parse(JSON.stringify(s)));
  old.place='sailport';old.scenePeople=['사현서'];
  const before=structuredClone(old.tower.yard.annex);
  assert.equal(annexDiaryEntries(old)[0].placeId,'bellgate');
  assert.equal(archiveAnnexDiary(old).changed,false);
  old.clock.elapsedMinutes+=1440;
  assert.deepEqual(annexDiaryEntries(old).map(e=>e.placeId),['sailport','bellgate']);
  assert.deepEqual(old.tower.yard.annex,before);
});
