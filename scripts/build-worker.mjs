import { readdir,readFile,writeFile,mkdir,cp,rm } from 'node:fs/promises';
import { resolve,relative } from 'node:path';
const root=resolve('dist');
// Optional hosted build: supply your own .openai/hosting.json separately.
const files={};
async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){
 if(['server','.openai','drizzle'].includes(entry.name))continue;
 const path=resolve(dir,entry.name);
 if(entry.isDirectory())await walk(path);else files[relative(root,path)]=(await readFile(path)).toString('base64');
}}
await walk(root);
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
const api=(await readFile('worker/api.mjs','utf8')).replace('export async function api','async function api');
const entry=(await readFile('worker/index.mjs','utf8')).replace(/^import[^\n]+\n/gm,'');
await writeFile('dist/server/index.js','const assets='+JSON.stringify(files)+';\n'+api+'\n'+entry);
await cp('.openai/hosting.json','dist/.openai/hosting.json');
await rm('dist/drizzle',{recursive:true,force:true});await cp('drizzle','dist/drizzle',{recursive:true});
