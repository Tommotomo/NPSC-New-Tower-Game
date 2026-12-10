import {cp,mkdir,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildAccountConfig} from './account-build-config.mjs';

const [input,output,title,base='']=process.argv.slice(2);
if(!input || !output || !title)throw Error('Usage: build-release.mjs <client> <new output> <title> [base path]');
if(!buildAccountConfig()) {
  const child=spawnSync(process.execPath,[fileURLToPath(new URL('./build-pages.mjs',import.meta.url)),input,output,title,base],{stdio:'inherit'});
  if(child.error)throw child.error;process.exitCode=child.status ?? 1;
} else {
  const source=resolve(input),target=resolve(output);
  if(target===source || target.startsWith(source+'/') || target.startsWith(source+'\\'))throw Error('Release output must be outside the client directory.');
  await readFile(join(source,'index.html'));
  // A fresh output avoids publishing stale protected or unprotected files.
  await mkdir(target);
  await cp(source,target,{recursive:true});
}
