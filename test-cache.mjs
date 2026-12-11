// Simulate the service-worker lifecycle and cache failures without browser dependencies.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('./sw.js',import.meta.url),'utf8');
const scope='https://leodelga.github.io/arrow-puzzle/';
const required=['index.html','style.css','app.mjs','engine.mjs','manifest.webmanifest'];
const icons=['icon-192.png','icon-512.png'];
for(const file of [...required,...icons])assert(fs.existsSync(new URL(file,import.meta.url)));
async function scenario(missing=[]){
 const events={},storage=new Map(),deleted=[];let skipped=false,claimed=false;
 const cache={async addAll(list){
  assert(list.every(r=>r.cache==='reload'&&r.url.startsWith(scope)));
  if(list.some(r=>missing.includes(r.url.slice(scope.length))))throw Error('404');
  for(const r of list)storage.set(r.url,{ok:true,url:r.url});
 },async add(r){
  if(missing.includes(r.url.slice(scope.length)))throw Error('404');
  storage.set(r.url,{ok:true,url:r.url});
 },async match(r){return storage.get(typeof r==='string'?r:r.url)}};
 const self={registration:{scope},location:{origin:new URL(scope).origin},addEventListener:(n,f)=>events[n]=f,skipWaiting:async()=>{skipped=true},clients:{claim:async()=>{claimed=true}}};
 const caches={open:async name=>{assert.equal(name,'outward-shell-v1.4');return cache},keys:async()=>['outward-shell-v1.3','outward-shell-v1.4','unrelated'],delete:async k=>deleted.push(k)};
 vm.runInNewContext(source,{self,caches,URL,Request:class{constructor(url,o){this.url=url;this.cache=o.cache}},fetch:async()=>{throw Error('offline')}});
 let promise;
 events.install({waitUntil:p=>promise=p});
 if(missing.some(f=>required.includes(f))){
  await assert.rejects(promise);assert(!skipped);return;
 }
 await promise;assert(skipped);
 for(const f of required)assert(storage.has(scope+f));
 for(const f of icons)assert.equal(storage.has(scope+f),!missing.includes(f));
 events.activate({waitUntil:p=>promise=p});await promise;assert(claimed);assert.deepEqual(deleted,['outward-shell-v1.3']);
 events.fetch({request:{url:scope,method:'GET',mode:'navigate'},respondWith:p=>promise=p});assert.equal((await promise).url,scope+'index.html');
 events.fetch({request:{url:scope+'app.mjs',method:'GET',mode:'cors'},respondWith:p=>promise=p});assert.equal((await promise).url,scope+'app.mjs');
}
await scenario();await scenario(icons);await scenario(['app.mjs']);
console.log('PASS: subpath cache installation, offline navigation, optional missing icons, required-file failure and old-cache cleanup.');
