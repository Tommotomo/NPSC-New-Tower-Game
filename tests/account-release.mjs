import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {runInNewContext} from 'node:vm';
const run=promisify(execFile);
const builder=fileURLToPath(new URL('../scripts/build-release.mjs',import.meta.url));

test('account releases contain the login app and retired worker without a shared password',async t=>{
  const root=await mkdtemp(join(tmpdir(),'npsc-account-release-'));
  t.after(async()=>{assert.ok(resolve(root).startsWith(resolve(tmpdir())+'\\npsc-account-release-') || resolve(root).startsWith(resolve(tmpdir())+'/npsc-account-release-'));await rm(root,{recursive:true,force:true});});
  const input=join(root,'client'),output=join(root,'release');await mkdir(input);
  await writeFile(join(input,'index.html'),'<title>account login fixture</title>');
  const worker=await readFile(new URL('../dist/access-worker.js',import.meta.url),'utf8');await writeFile(join(input,'access-worker.js'),worker);
  await run(process.execPath,[builder,input,output,'Test'],{env:{...process.env,SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_1234567890'},windowsHide:true});
  assert.equal(await readFile(join(output,'index.html'),'utf8'),'<title>account login fixture</title>');
  assert.equal(await readFile(join(output,'access-worker.js'),'utf8'),worker);
  await assert.rejects(run(process.execPath,[builder,input,join(root,'secret'),'Test'],{env:{...process.env,SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_secret_do_not_publish'},windowsHide:true}));
});

test('retiring the old gate keeps saves, other sites and active pages intact',async()=>{
  const worker=await readFile(new URL('../dist/access-worker.js',import.meta.url),'utf8'),events=new Map(),calls=[];
  const self={registration:{scope:'https://example.test/NPSC-New-Tower-Game/',unregister:async()=>calls.push('unregister')},clients:{claim:async()=>calls.push('claim')},skipWaiting:async()=>calls.push('skip'),addEventListener:(name,handler)=>events.set(name,handler)};
  const caches={keys:async()=>['npsc-pages-cipher:/NPSC-New-Tower-Game/:old','npsc-pages-cipher:/another/:keep','unrelated-cache'],delete:async name=>calls.push(name)};
  runInNewContext(worker,{self,caches,URL});
  let done;events.get('install')({waitUntil:p=>done=p});await done;
  events.get('activate')({waitUntil:p=>done=p});await done;
  assert.deepEqual(calls,['skip','npsc-pages-cipher:/NPSC-New-Tower-Game/:old','claim','unregister']);
  let intercept=false;events.get('fetch')({respondWith:()=>intercept=true});assert.equal(intercept,false);
});
