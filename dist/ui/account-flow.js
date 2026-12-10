import {createAccountClient} from '../game/account-client.js';
import {openCloudGameStore} from '../game/cloud-game-store.js';
import {openGameStore} from '../game/game-store.js';
import {MAX_BACKUP_BYTES} from '../game/save-backup.js';
import {accountView} from './account.js';

export function createAccountFlow({config,preview=false,getState,getStore,setStore,setGame,show,closePanels,beforeSwitch,blocked,onIdentity=()=>{},onError=()=>{}}) {
  let screen=false,busy=false,error='',message='',email='',mode='signin',local=null,localRecords=[],epoch=0,initialized=false;
  let scopeId=null,lastRecovery=false;
  const client=preview ? null : createAccountClient(config,{onChange:change=>{
    if (!initialized) return;
    if (change.user?.id!==scopeId || change.recovery!==lastRecovery) void changeAccount(change.user,change.recovery);
  }});
  const paint=()=>{if (initialized) show();};
  const recordList=()=>getStore()?.cloud ? getStore().list() : [];
  function savedStatus(status) {
    for (const node of document.querySelectorAll('[data-account-status]')) node.textContent=status.message;
    for (const node of document.querySelectorAll('[data-account-label]')) {
      node.textContent=status.phase==='saving' ? '저장 중…' : status.phase==='error' ? '저장 확인' : '내 계정';
      node.title=status.message;
    }
  }
  async function readLocal() {
    try {local ??= await openGameStore();await local.refresh();localRecords=local.list();}
    catch {localRecords=[];message='이 기기의 기존 기록을 열지 못했어요. 브라우저 저장 권한을 확인해 주세요.';}
  }
  async function connect(token) {
    const store=await openCloudGameStore(client,{onStatus:savedStatus});
    if (token!==epoch) {store.close();return;}
    setStore(store);await readLocal();
  }
  async function changeAccount(user,recovery=false) {
    const token=++epoch;
    scopeId=user?.id || null;lastRecovery=recovery;screen=true;busy=true;error='';message='';
    getStore()?.close();setStore(null);setGame(null);closePanels();onIdentity(scopeId);
    paint();
    try {if (user && !recovery) await connect(token);}
    catch (failure) {if (token===epoch) error=failure.message;}
    finally {if (token===epoch) {busy=false;paint();}}
  }
  async function ready(readOnly=false) {
    if (busy || blocked()) return false;
    return await beforeSwitch(readOnly);
  }
  async function operation(work) {
    if (busy) return;
    busy=true;error='';message='';paint();
    try {await work();}
    catch (failure) {error=failure.message;if (failure.recoveryBackup) onError(failure);}
    finally {busy=false;paint();}
  }
  return {
    configured:Boolean(client),get scopeId(){return scopeId;},get user(){return client?.user;},
    get screen(){return screen;},get busy(){return busy;},
    get markup() {
      const state=getState(),records=recordList();
      return accountView({user:client?.user,mode,busy,error,message,email,records,localRecords,
        canBack:Boolean(state && records.some(record=>record.id===state.id && record.revision===state.revision)),
        status:getStore()?.status,recovery:client?.recovery,connected:Boolean(getStore()?.cloud)});
    },
    async initialize() {
      if (!client) return false;
      initialized=true;screen=true;busy=true;
      try {await client.initialize();await changeAccount(client.user,client.recovery);}
      catch (failure) {error=failure.message;busy=false;paint();}
      return true;
    },
    async action(button) {
      const action=button.dataset.act?.replace(/^account-/,'');
      if (!client || !button.dataset.act?.startsWith('account-')) return false;
      if (action==='mode') {if (!busy) {mode=button.dataset.id;error='';message='';paint();}return true;}
      if (!await ready(action==='open' || action==='refresh')) return true;
      if (action==='open') {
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
      } else if (action==='resend') {
        await operation(async()=>{await client.resend(email);message='가입 확인 메일을 요청했어요. 받은편지함을 확인해 주세요.';});
      } else if (action==='logout') {
        await operation(async()=>{await client.signOut();await changeAccount(null);mode='signin';});
      }
      return true;
    },
    async submit(form) {
      if (form.id!=='account-form' || !client) return false;
      if (busy) return true;
      const data=new FormData(form),kind=form.dataset.mode;
      email=String(data.get('email') || email);
      const password=String(data.get('password') || ''),confirmation=String(data.get('confirmation') || '');
      await operation(async()=>{
        if (kind==='signin') {
          await client.signIn(email,password);await changeAccount(client.user,client.recovery);
        } else if (kind==='signup') {
          const result=await client.signUp(email,password,confirmation);
          if (result.session) await changeAccount(client.user);
          else message='가입 확인 메일을 요청했어요. 메일의 링크를 누른 뒤 로그인해 주세요.';
        } else if (kind==='reset') {
          await client.reset(email);message='재설정 메일을 요청했어요. 가입한 주소라면 메일이 도착합니다.';
        } else if (kind==='password') {
          await client.password(password,confirmation);await changeAccount(client.user);message='비밀번호를 바꿨어요.';
        }
      });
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
