import {cp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {versionClient} from './version-client.mjs';
import {buildAccountConfig} from './account-build-config.mjs';
import {resolveBuildInfo, stampBuildVersionInHtml} from './build-info.mjs';
const account=buildAccountConfig();

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root,'dist');
const client = join(dist,'client');
const server = join(dist,'server');
const metadata = join(dist,'.openai');
const publicEntries = [
  'index.html','design-system.html','game-app.js',
  'game','ui','assets','downloads',...(account ? ['access-worker.js'] : []),
];
const manifest = JSON.parse(await readFile(join(root,'.openai/hosting.json'),'utf8'));
if (manifest.static || manifest.d1 !== 'DB') throw new Error('The game Worker requires the DB binding.');

for (const target of [client,server,metadata]) {
  await rm(target,{recursive:true,force:true});
  await mkdir(target,{recursive:true});
}
for (const name of publicEntries) await cp(join(dist,name),join(client,name),{recursive:true});
const buildInfo = resolveBuildInfo({cwd:root});
await writeFile(join(client,'game/account-config.js'),'export const accountConfig=Object.freeze('+JSON.stringify(account || {url:'',publishableKey:''})+');\n');
await writeFile(join(client,'game/build-info.js'),'export const buildInfo=Object.freeze('+JSON.stringify(buildInfo)+');\n');
const clientIndexPath = join(client,'index.html');
await writeFile(clientIndexPath,stampBuildVersionInHtml(await readFile(clientIndexPath,'utf8'),buildInfo));
await versionClient(client);
for (const file of await readdir(join(root,'server'),{withFileTypes:true})) {
  if (file.isFile() && /\.m?js$/u.test(file.name)) {
    await cp(join(root,'server',file.name),join(server,file.name));
  }
}
for (const name of ['model-limits.js','model-effort.js','prompt-cache.js','provider-telemetry.js','provider-errors.js','scene-schema.js','scene-response.js','letter-schema.js','summary-schema.js']) await cp(join(dist,'game',name),join(server,name));
await cp(join(root,'drizzle'),join(metadata,'drizzle'),{recursive:true});
await cp(join(root,'.openai/hosting.json'),join(metadata,'hosting.json'));
await writeFile(join(client,'_headers'),[
  '/*',
  '  Cache-Control: no-cache',
  '/bundles/*',
  '  ! Cache-Control',
  '  Cache-Control: public, max-age=31536000, immutable',
  '/assets/fonts/*',
  '  ! Cache-Control',
  '  Cache-Control: public, max-age=31536000, immutable',
  '/assets/*',
  '  ! Cache-Control',
  '  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000',
  '',
].join('\n'));
await writeFile(join(server,'wrangler.json'),JSON.stringify({
  name:'npsc-tower',main:'index.js',compatibility_date:'2026-05-15',no_bundle:true,
  rules:[{type:'ESModule',globs:['**/*.js','**/*.mjs']}],
  assets:{directory:'../client',binding:'ASSETS',run_worker_first:['/api/*']},
  d1_databases:[{binding:'DB',database_name:'npsc-game-model',
    database_id:'00000000-0000-4000-8000-000000000000',migrations_dir:'../../drizzle'}],
},null,2)+'\n');
