// Dependency-free simulated DOM and clock; tests production app.mjs callbacks.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Board,generate,seedFor} from './engine.mjs';
let now=1000,nextId=0;const frames=new Map(),timers=new Map(),events={},nodes={},saved={};
const context=()=>({strokes:0,setTransform(){},clearRect(){this.strokes=0},fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){this.strokes++},setLineDash(){},arc(){},fill(){}});
function node(id){
 const c=context();
 return {id,style:{},textContent:'',value:'',open:false,checked:false,disabled:false,events:{},parentNode:{setAttribute(){}},setAttribute(){},addEventListener(t,f){this.events[t]=f},getBoundingClientRect(){return {width:370,height:600,left:0,top:0}},showModal(){this.open=true},close(){this.open=false},setPointerCapture(){},click(){this.onclick?.()},closest(){return null},getContext(){return c},context:c};
}
for(const m of fs.readFileSync(new URL('./index.html',import.meta.url),'utf8').matchAll(/id="([^"]+)"/g))nodes[m[1]]=node(m[1]);
const close=node('close');
globalThis.document={hidden:false,getElementById:id=>nodes[id],querySelector:()=>close,addEventListener(t,f){events[t]=f}};
globalThis.window={devicePixelRatio:3,isSecureContext:false};
globalThis.matchMedia=()=>({matches:false});
globalThis.localStorage={getItem:k=>saved[k]||null,setItem:(k,v)=>saved[k]=v};
globalThis.ResizeObserver=class{constructor(cb){this.cb=cb}observe(){this.cb()}};
globalThis.requestAnimationFrame=f=>{let id=++nextId;frames.set(id,f);return id};
globalThis.cancelAnimationFrame=id=>frames.delete(id);
globalThis.setTimeout=(f,delay)=>{const id=++nextId;timers.set(id,{f,at:now+delay});return id};
globalThis.clearTimeout=id=>timers.delete(id);
Object.defineProperty(globalThis,'performance',{value:{now:()=>now},configurable:true});
function frameAt(t,stamp=t){now=t;for(const [id,fn] of [...frames]){if(frames.delete(id))fn(stamp)}}
function advanceTimers(t){
 let due;
 while((due=[...timers].filter(([,o])=>o.at<=t).sort((a,b)=>a[1].at-b[1].at)[0])){
  now=due[1].at;timers.delete(due[0]);due[1].f();
 }
 now=t;
}
const offlineCase=process.argv.find(a=>a.startsWith('--offline-'))?.slice(10);
if(offlineCase){
 const listeners={};const worker={state:offlineCase==='failed'?'redundant':offlineCase==='timeout'?'installing':'activated',addEventListener(){}};
 const sw={controller:offlineCase==='timeout'||offlineCase==='failed'?null:worker,addEventListener:(n,f)=>listeners[n]=f,register:async()=>({scope:'https://example.test/game/',active:worker.state==='activated'?worker:null,installing:worker.state==='activated'?null:worker,addEventListener(){}})};
 globalThis.window.isSecureContext=true;
 globalThis.caches={has:async()=>true,open:async()=>({match:async url=>offlineCase==='icons'&&url.endsWith('.png')?undefined:{ok:true}})};
 globalThis.window.caches=globalThis.caches;
 Object.defineProperty(globalThis,'navigator',{value:{serviceWorker:sw},configurable:true});
}
const savedErrors=process.argv.includes('--saved-errors');
const legacy=process.argv.includes('--legacy')||process.argv.includes('--restart')||savedErrors;
const mode=legacy?'expert':'normal',level=legacy?2:1;
const b=new Board(generate(mode,seedFor(mode,level),legacy?1:2));
if(legacy){
 for(let i=0;i<3;i++)assert(b.remove(b.hint()));
 saved['outward-save-v1']=JSON.stringify({version:1,mode,animate:false,quality:'saver',progress:{expert:{level,removed:[...b.removed],...(savedErrors?{generator:1,errors:7}:{})},easy:{level:4,removed:[]}}});
 globalThis.confirm=()=>true;
}
await import('./app.mjs');
if(offlineCase){
 for(let i=0;i<20;i++)await Promise.resolve();
 if(offlineCase==='timeout'){advanceTimers(now+12001);assert.match(nodes.offline.textContent,/not ready/)}
 else if(offlineCase==='failed')assert.match(nodes.offline.textContent,/installation failed/);
 else if(offlineCase==='icons')assert.match(nodes.offline.textContent,/ready.*icons missing/);
 else assert.equal(nodes.offline.textContent,'Offline cache: ready.');
 assert.equal(timers.size,0);console.log('PASS: offline status '+offlineCase+': '+nodes.offline.textContent);process.exit(0);
}
const initial=b.remaining;
assert.equal(nodes.remaining.textContent,initial);
assert.equal(nodes.errors.textContent,savedErrors?7:0);
assert(!nodes.undo&&!nodes.stay);

const sc=Math.min((370-16)/b.w,(600-16)/b.h),ox=(370-b.w*sc)/2,oy=(600-b.h*sc)/2;
function pointer(id,pointerId=1){
 const [x,y]=b.arrows[id].path.at(-1);
 return {pointerId,clientX:ox+(x+.5)*sc,clientY:oy+(y+.5)*sc,target:nodes.surface,button:0,pointerType:'touch'};
}
function tap(id){const e=pointer(id);nodes.surface.events.pointerdown(e);nodes.surface.events.pointerup(e)}
function remove(){const i=b.hint();assert(i>=0);tap(i);assert(b.remove(i));assert.equal(nodes.remaining.textContent,b.remaining)}
assert.equal(frames.size,0);assert.equal(timers.size,0);
if(legacy){
 const before=[...b.removed];remove();
 const migrated=JSON.parse(saved['outward-save-v1']);
 assert.equal(migrated.progress.expert.generator,1);
 assert.equal(migrated.progress.expert.errors,savedErrors?7:0);
 assert.deepEqual(migrated.progress.expert.removed.slice(0,3),before);
 assert.equal(migrated.progress.easy.generator,2);
 if(process.argv.includes('--restart')){
  nodes.restart.click();
  assert.equal(nodes.remaining.textContent,generate('expert',seedFor('expert',2),2).arrows.length);
  assert.equal(JSON.parse(saved['outward-save-v1']).progress.expert.generator,2);
 }else{
  while(b.remaining)remove();
  assert(nodes.winDialog.open);assert.equal(nodes.winErrors.textContent,savedErrors?7:0);nodes.next.click();
  assert.equal(nodes.levelLabel.textContent,'Level 3');
  assert.equal(nodes.remaining.textContent,generate('expert',seedFor('expert',3),2).arrows.length);
  assert.equal(JSON.parse(saved['outward-save-v1']).progress.expert.generator,2);
 }
 assert.equal(nodes.errors.textContent,0);
 assert.equal(frames.size,0);assert.equal(timers.size,0);
 console.log('PASS: old saved Expert moves preserved; untouched level migrated; '+(process.argv.includes('--restart')?'restart':'next level')+' uses dense generator.');
 process.exit(0);
}
const blocked=b.arrows.find(a=>!b.canRemove(a.id));
if(process.argv.includes('--hit-zones')){
 nodes.settings.click();nodes.animate.onchange({target:{checked:false}});nodes.done.click();
 function pt(cell,dx,dy){
  const [x,y]=cell;return {pointerId:1,clientX:ox+(x+.5+dx)*sc,clientY:oy+(y+.5+dy)*sc,target:nodes.surface,button:0,pointerType:'touch'};
 }
 function click(e){nodes.surface.events.pointerdown(e);nodes.surface.events.pointerup(e)}
 for(const [dx,dy] of [[-.48,-.48],[-.48,.48],[.48,-.48],[.48,.48]]){
  click(pt(blocked.path[0],dx,dy));assert.equal(nodes.remaining.textContent,initial);
 }
 assert.equal(nodes.errors.textContent,4);
 const arrow=b.arrows[b.hint()];
 click(pt(arrow.path[0],.48,.48));assert(b.remove(arrow.id));assert.equal(nodes.remaining.textContent,initial-1);
 click(pt(arrow.path[0],.48,.48));assert.equal(nodes.errors.textContent,4);assert.equal(nodes.remaining.textContent,initial-1);
 click(pt([-1,0],.48,.48));assert.equal(nodes.remaining.textContent,initial-1);
 assert.equal(frames.size,0);assert.equal(timers.size,0);
 console.log('PASS: all four cell corners select correct arrow, cleared cells and outside board ignored.');process.exit(0);
}
const e=pointer(blocked.id),free=pointer(b.hint());
for(const p of [e,free]){
 nodes.surface.events.pointerdown(p);advanceTimers(now+399);
 assert.equal(nodes.motion.context.strokes,0);advanceTimers(now+1);
 assert.equal(nodes.motion.context.strokes,3,'Guide and highlighted arrow are painted');
 assert.equal(frames.size,0);assert.equal(timers.size,0);
 nodes.surface.events.pointerup(p);
 assert.equal(nodes.motion.context.strokes,0);assert.equal(nodes.remaining.textContent,initial);assert.equal(nodes.errors.textContent,0);
}
nodes.surface.events.pointerdown(e);now+=450;nodes.surface.events.pointerup(e);
assert.equal(nodes.errors.textContent,0,'A stalled hold callback must not become a tap');
nodes.surface.events.pointerdown(e);advanceTimers(now+400);nodes.surface.events.pointercancel(e);
assert.equal(nodes.motion.context.strokes,0);assert.equal(nodes.errors.textContent,0);
nodes.surface.events.pointerdown(e);nodes.surface.events.pointermove({...e,clientX:e.clientX+15});advanceTimers(now+450);
nodes.surface.events.pointerup({...e,clientX:e.clientX+15});nodes.fit.click();frameAt(now+1);
assert.equal(timers.size,0);assert.equal(nodes.motion.context.strokes,0);assert.equal(nodes.errors.textContent,0);
nodes.surface.events.pointerdown(e);const e2={...free,pointerId:2};nodes.surface.events.pointerdown(e2);
advanceTimers(now+450);nodes.surface.events.pointerup(e2);nodes.surface.events.pointerup(e);
assert.equal(nodes.errors.textContent,0);assert.equal(nodes.remaining.textContent,initial);
tap(blocked.id);assert.match(nodes.status.textContent,/Blocked/);assert.equal(nodes.remaining.textContent,initial);assert.equal(nodes.errors.textContent,1);
assert.equal(JSON.parse(saved['outward-save-v1']).progress.normal.errors,1);
frameAt(now+10,now-10);assert.equal(nodes.motion.context.strokes,2);
advanceTimers(now+200);assert.equal(frames.size,0);assert.equal(timers.size,0);
tap(blocked.id);advanceTimers(now+200);assert.equal(nodes.errors.textContent,2);
nodes.settings.click();nodes.mode.onchange({target:{value:'easy'}});assert.equal(nodes.errors.textContent,0);
nodes.mode.onchange({target:{value:'normal'}});nodes.done.click();assert.equal(nodes.errors.textContent,2);
remove();assert.equal(nodes.motion.context.strokes,2);
frameAt(now+10,now-10); // Previous animation frame timestamp (the prior bug).
now+=10;remove();assert.equal(nodes.motion.context.strokes,4,'Rapid second tap must retain both animations');
assert.equal(frames.size,1);assert.equal(timers.size,1);
frameAt(now+40);assert.equal(nodes.motion.context.strokes,4);
advanceTimers(now+400);assert.equal(nodes.motion.context.strokes,0);assert.equal(frames.size,0);assert.equal(timers.size,0);
while(b.remaining>2){remove();advanceTimers(now+400)}
remove();now+=15; // Earlier escape is still active when the final move is made.
// Last move, but simulate a stalled rAF: only the one-shot timer gets to run.
const finalStart=now;remove();
assert(!nodes.winDialog.open);assert.equal(nodes.remaining.textContent,0);
advanceTimers(finalStart+174);assert(nodes.winDialog.open,'Win dialog must open within 174 ms even when rAF never runs');assert.equal(nodes.winErrors.textContent,2);
assert.equal(frames.size,0);assert.equal(timers.size,0);
nodes.next.click();assert.equal(nodes.levelLabel.textContent,'Level 2');
assert.equal(JSON.parse(Object.values(saved)[0]).progress.normal.level,2);assert.equal(nodes.errors.textContent,0);assert.equal(JSON.parse(saved['outward-save-v1']).progress.normal.errors,0);
assert.equal(frames.size,0);assert.equal(timers.size,0);
console.log('PASS: long-press guide (blocked and free), release, delayed hold, cancellation, pan/pinch, error counters, per-mode persistence, rapid animations, win errors, next-level reset, zero idle frames/timers.');
