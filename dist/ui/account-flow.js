import {createAccountClient} from '../game/account-client.js';
import {openCloudGameStore} from '../game/cloud-game-store.js';
import {openGameStore} from '../game/game-store.js';
import {MAX_BACKUP_BYTES} from '../game/save-backup.js';
import {accountView,accountStatusLabel} from './account.js';

export function createAccountFlow({config,preview=false,getState,getStore,setStore,setGame,show,closePanels,beforeSwitch,blocked,onIdentity=()=>{},onError=()=>{},accountFactory=createAccountClient,cloudStoreFactory=openCloudGameStore,localStoreFactory=openGameStore}) {
  let screen=false,busy=false,resuming=false,error='',message='',local=null,localRecords=[],epoch=0,initialized=false,authReady=false;
  let scopeId=null;
  const client=preview ? null : accountFactory(config,{onChange:change=>{
    if (!authReady) return;
    if ((change.user?.id || null)!==scopeId) void changeAccount(change.user);
  }});
  const paint=()=>{if (initialized) show();};
  const recordList=()=>getStore()?.cloud ? getStore().list() : [];
  function savedStatus(status) {
    for (const node of document.querySelectorAll('[data-account-status]')) node.textContent=status.message;
    for (const node of document.querySelectorAll('[data-account-label]')) {
      node.textContent=accountStatusLabel(status);
      node.title=status.message;
    }
  }
  async function readLocal() {
    try {local ??= await localStoreFactory();await local.refresh();localRecords=local.list();}
    catch {localRecords=[];message='이 기기의 기존 기록을 열지 못했어요. 브라우저 저장 권한을 확인해 주세요.';}
  }
  async function connect(token,{resume=false}={}) {
    const store=await cloudStoreFactory(client,{onStatus:savedStatus});
    if (token!==epoch) {store.close();return;}
    setStore(store);
    if (resume) {
      let state=await store.load();
      if (token!==epoch) return;
      if (!state && store.list().length) state=await store.select(store.list()[0].id);
      if (token!==epoch) return;
      if (state) {setGame(state);screen=false;}
    }
    await readLocal();
  }
  async function changeAccount(user) {
    const token=++epoch;
    scopeId=user?.id || null;screen=true;busy=true;resuming=Boolean(user);error='';message='';
    getStore()?.close();setStore(null);setGame(null);closePanels();onIdentity(scopeId);
    paint();
    try {if (user) await connect(token,{resume:true});}
    catch (failure) {if (token===epoch) error=failure.message;}
    finally {if (token===epoch) {busy=false;resuming=false;paint();}}
  }
  async function ready(readOnly=false) {
    if (busy || blocked()) return false;
    return await beforeSwitch(readOnly);
  }
  async function operation(work) {
    if (busy) return;
    const token=epoch;busy=true;error='';message='';paint();
    try {await work();}
    catch (failure) {if (token===epoch) {error=failure.message;if (failure.recoveryBackup || !screen) onError(failure);}}
    finally {if (token===epoch) {busy=false;paint();}}
  }
  return {
    configured:Boolean(client),get scopeId(){return scopeId;},get user(){return client?.user;},get rememberLogin(){return client?.rememberLogin ?? true;},
    get screen(){return screen;},get busy(){return busy;},
    get markup() {
      const state=getState(),records=recordList();
      return accountView({user:client?.user,busy,resuming,rememberLogin:client?.rememberLogin ?? true,error,message,records,localRecords,
        canBack:Boolean(state && records.some(record=>record.id===state.id && record.revision===state.revision)),
        status:getStore()?.status,connected:Boolean(getStore()?.cloud)});
    },
    async initialize() {
      if (!client) return false;
      initialized=true;screen=true;busy=true;
      try {await client.initialize();authReady=true;await changeAccount(client.user);}
      catch (failure) {authReady=true;error=failure.message;busy=false;paint();}
      return true;
    },
    async setRememberLogin(value) {
      if (!client) return;
      if (!await ready(true)) {paint();return;}
      await operation(()=>client.setRememberLogin(Boolean(value)));
    },
    async action(button) {
      const action=button.dataset.act?.replace(/^account-/,'');
      if (!client || !button.dataset.act?.startsWith('account-')) return false;
      if (!await ready(action==='open' || action==='refresh')) return true;
      if (action==='google') {
        await operation(()=>client.signIn());
      } else if (action==='open') {
        closePanels();screen=true;paint();
        await operation(async()=>{if (client.user) {if (!getStore()) await connect(epoch);else await getStore().refresh();await readLocal();}});
      } else if (action==='back') {
        const state=getState(),record=recordList().find(record=>record.id===state?.id);
        if (state && record?.revision===state.revision) {screen=false;paint();}
      } else if (action==='create') {
        if (getStore()?.cloud) {setGame(null);screen=false;paint();}
      } else if (action==='select') {
        await operation(async()=>{const state=await getStore().select(button.dataset.id);setGame(state);screen=false;window.scrollTo(0,0);});
      } else if (action==='refresh') {
        await operation(async()=>{if (!getStore()) await connect(epoch);else await getStore().refresh();message='최신 기록을 확인했어요.';});
      } else if (action==='migrate') {
        await operation(async()=>{
          if (!local || !getStore()?.cloud) throw Error('계정 저장소를 먼저 열어 주세요.');
          await getStore().migrateSlot(await local.exportSlot(button.dataset.id));
          message='캐릭터와 전체 일지를 계정으로 가져왔어요. 이 기기의 원본도 보관돼 있어요.';
        });

      } else if (action==='logout') {
        await operation(async()=>{await client.signOut();await changeAccount(null);});
      }
      return true;
    },
    async importFile(file) {
      if (!client || !await ready()) return;
      await operation(async()=>{
        if (!file || file.size>MAX_BACKUP_BYTES) throw Error('64MB 이하의 게임 JSON 백업을 골라 주세요.');
        if (!getStore()?.cloud) throw Error('계정 저장소를 먼저 열어 주세요.');
        await getStore().importSlot(await file.text());message='백업을 새 캐릭터 기록으로 가져왔어요.';
      });
    },
  };
}
