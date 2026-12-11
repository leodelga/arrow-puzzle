import {Board, generate, seedFor, MODES, DIRS, VERSION, GENERATOR_VERSION} from './engine.mjs';
const $=id=>document.getElementById(id),KEY='outward-save-v1';
const defaults=()=>({version:VERSION,mode:'normal',quality:'balanced',animate:!matchMedia('(prefers-reduced-motion: reduce)').matches,dots:false,brightness:80,progress:Object.fromEntries(Object.keys(MODES).map(k=>[k,{level:1,removed:[],generator:GENERATOR_VERSION,errors:0}]))});
function normalize(raw){
 if(!raw||raw.version!==VERSION||!raw.progress)throw Error('Unsupported save format');
 const s=defaults();
 if(Object.hasOwn(MODES,raw.mode))s.mode=raw.mode;
 if(['saver','balanced','sharp'].includes(raw.quality))s.quality=raw.quality;
 if(typeof raw.animate==='boolean')s.animate=raw.animate;
 if(typeof raw.dots==='boolean')s.dots=raw.dots;
 if(typeof raw.brightness==='number'&&Number.isFinite(raw.brightness))s.brightness=Math.min(100,Math.max(45,raw.brightness));
 for(const k of Object.keys(MODES)){
  const p=raw.progress[k];if(!p||!Number.isSafeInteger(p.level)||p.level<1||p.level>1000000000||!Array.isArray(p.removed))continue;
  // Old saves without a generator tag refer to version 1 if moves exist.
  // A previously untouched level can upgrade to dense generation immediately.
  const generator=p.generator===1||p.generator===GENERATOR_VERSION?p.generator:p.removed.length?1:GENERATOR_VERSION;
  const removed=[];
  if(p.removed.length){
   const b=new Board(generate(k,seedFor(k,p.level),generator));
   for(const i of p.removed)if(!Number.isInteger(i)||!b.remove(i))throw Error('Invalid move history');
   removed.push(...b.removed);
  }
  const errors=Number.isSafeInteger(p.errors)&&p.errors>=0?p.errors:0;
  s.progress[k]={level:p.level,removed,generator,errors};
 }
 return s;
}
let s;
try{const raw=localStorage.getItem(KEY);s=raw?normalize(JSON.parse(raw)):defaults()}catch{ s=defaults() }
let board,highlight=-1,raf=0,paintRAF=0,motionTimer=0,view={w:1,h:1,dpr:1,scale:1,offsetX:0,offsetY:0,zoom:1,panX:0,panY:0},saveError=false;
const motions=new Map();
let guide=-1,holdTimer=0;
const surface=$('surface'),base=$('board'),moving=$('motion'),ctx=base.getContext('2d',{alpha:false}),fx=moving.getContext('2d');
function save(){try{localStorage.setItem(KEY,JSON.stringify(s));saveError=false}catch{saveError=true;$('status').textContent='Storage unavailable — export your save in Settings.'}}
function current(){return s.progress[s.mode]}
function setStatus(t){$('status').textContent=saveError?'Storage unavailable — export your save in Settings.':t}
function updateUI(){
 $('modeLabel').textContent=MODES[s.mode].label.toUpperCase();
 $('levelLabel').textContent='Level '+current().level;
 $('remaining').textContent=board.remaining;
 $('errors').textContent=current().errors;
 const n=Math.round(100*(1-board.remaining/board.arrows.length));
 $('progress').style.width=n+'%';$('progress').parentNode.setAttribute('aria-valuenow',String(n));
 $('hint').disabled=board.remaining===0&&motions.size>0;
 $('hintText').textContent=board.remaining?'Hint':'Next level';
 $('restart').disabled=motions.size>0;
}
function load(fit=true){
 cancelGesture();finishMotion(false);const p=current();board=new Board(generate(s.mode,seedFor(s.mode,p.level),p.generator),p.removed);
 highlight=-1; if(fit){view.zoom=1;view.panX=0;view.panY=0}
 updateUI();geometry();drawBoard();clearMotion();
 setStatus(board.remaining?'Tap to escape · hold to preview direction.':'Level cleared.');if(!board.remaining)showWin();
}
function geometry(){
 if(!board)return;
 const padding=8,usable=Math.max(20,view.h);
 const fit=Math.min((view.w-2*padding)/board.w,(usable-2*padding)/board.h);
 view.scale=Math.max(1,fit)*view.zoom;
 view.offsetX=(view.w-board.w*view.scale)/2+view.panX;
 view.offsetY=(usable-board.h*view.scale)/2+view.panY;
}
function resize(){
 const r=surface.getBoundingClientRect();
 const cap=s.quality==='saver'?1:s.quality==='balanced'?2:window.devicePixelRatio||1;
 const dpr=Math.min(window.devicePixelRatio||1,cap);
 if(view.w===r.width&&view.h===r.height&&view.dpr===dpr&&base.width===Math.round(r.width*dpr))return;
 Object.assign(view,{w:r.width,h:r.height,dpr});
 for(const c of [base,moving]){c.width=Math.max(1,Math.round(r.width*dpr));c.height=Math.max(1,Math.round(r.height*dpr))}
 geometry();drawBoard();renderMotions();
}
function setTransform(c){c.setTransform(view.dpr,0,0,view.dpr,0,0)}
function clearMotion(){setTransform(fx);fx.clearRect(0,0,view.w,view.h)}
function xy(p){return [view.offsetX+(p[0]+.5)*view.scale,view.offsetY+(p[1]+.5)*view.scale]}
function arrowColor(){const t=Math.round(s.brightness*2.35);return 'rgb('+Math.round(t*.91)+','+t+','+Math.round(t*.99)+')'}
function drawPath(c,path,dir,color,alpha=1){
 if(!path.length)return;
 const sc=view.scale,stroke=Math.max(1.1,Math.min(sc*.14,5)),head=Math.max(2.6,sc*.28);
 c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=stroke;c.lineCap='round';c.lineJoin='round';
 c.beginPath();let p=xy(path[0]);c.moveTo(...p);
 for(let i=1;i<path.length;i++){p=xy(path[i]);c.lineTo(...p)}c.stroke();
 const [dx,dy]=DIRS[dir],h=xy(path.at(-1));
 c.beginPath();c.moveTo(h[0]-dx*head-dy*head*.78,h[1]-dy*head+dx*head*.78);c.lineTo(...h);c.lineTo(h[0]-dx*head+dy*head*.78,h[1]-dy*head-dx*head*.78);c.stroke();
 c.globalAlpha=1;
}
function drawBoard(){
 if(!board)return;
 setTransform(ctx);ctx.fillStyle='#000';ctx.fillRect(0,0,view.w,view.h);
 if(s.dots){ctx.fillStyle='#26302e';const r=Math.max(.65,Math.min(1.15,view.scale*.045));ctx.beginPath();for(let y=0;y<board.h;y++)for(let x=0;x<board.w;x++){const p=xy([x,y]);ctx.moveTo(p[0]+r,p[1]);ctx.arc(...p,r,0,Math.PI*2)}ctx.fill()}
 const color=arrowColor();
 for(const a of board.arrows)if(!board.removed.has(a.id)&&!motions.get(a.id)?.blocked)drawPath(ctx,a.path,a.dir,a.id===highlight?'#78d9bd':color);
}
function requestPaint(){if(!paintRAF)paintRAF=requestAnimationFrame(()=>{paintRAF=0;geometry();drawBoard();renderMotions()})}
function snakeAt(a,dist){
 dist=Math.max(0,dist);
 const path=a.path,n=path.length-1,head=path[n],[dx,dy]=DIRS[a.dir];
 function at(t){if(t>=n)return [head[0]+dx*(t-n),head[1]+dy*(t-n)];const i=Math.floor(t),f=t-i;return [path[i][0]+(path[i+1][0]-path[i][0])*f,path[i][1]+(path[i+1][1]-path[i][1])*f]}
 const points=[at(dist)];
 for(let i=Math.floor(dist)+1;i<=Math.min(n,dist+n);i++)points.push(at(i));
 points.push(at(dist+n));return points;
}
function renderMotions(now=performance.now()){
 clearMotion();
 // The static guide is drawn on the existing overlay; it needs no frame loop.
 if(guide>=0&&board&&!board.removed.has(guide)){
  const a=board.arrows[guide],p=a.path.at(-1),[dx,dy]=DIRS[a.dir],from=xy(p);
  const to=xy([dx>0?board.w-.5:dx<0?-.5:p[0],dy>0?board.h-.5:dy<0?-.5:p[1]]);
  fx.strokeStyle='#78d9bd';fx.globalAlpha=.9;fx.lineWidth=Math.max(1.2,Math.min(3,view.scale*.10));
  fx.lineCap='round';fx.setLineDash([Math.max(3,view.scale*.32),Math.max(2,view.scale*.22)]);
  fx.beginPath();fx.moveTo(...from);fx.lineTo(...to);fx.stroke();fx.setLineDash([]);fx.globalAlpha=1;
  drawPath(fx,a.path,a.dir,'#78d9bd');
 }
 for(const m of motions.values()){
  const {a,blocked,travel}=m,p=Math.max(0,Math.min(1,(now-m.start)/m.duration));
  if(p>=1)continue;
  if(blocked){
   const amount=Math.sin(p*Math.PI*3)*.12*(1-p);
   const shifted=a.path.map(([x,y])=>[x+DIRS[a.dir][0]*amount,y+DIRS[a.dir][1]*amount]);
   drawPath(fx,shifted,a.dir,'#f29689');
  }else drawPath(fx,snakeAt(a,travel*p),a.dir,arrowColor());
 }
}
function finishMotion(check=true){
 if(raf)cancelAnimationFrame(raf);raf=0;
 if(motionTimer)clearTimeout(motionTimer);motionTimer=0;
 const hadMotion=motions.size>0;motions.clear();renderMotions();
 if(hadMotion&&board){updateUI();drawBoard();if(check&&!board.remaining)showWin()}
}
function showWin(){
 if(!$('winDialog').open&&!$('settingsDialog').open){$('winText').textContent='All '+board.arrows.length+' arrows found their way out.';$('winErrors').textContent=current().errors;$('winDialog').showModal()}
}
let lastPaint=-Infinity;
function expireMotions(now){
 let changed=false,redraw=false;
 for(const [id,m] of motions){
  if(now>=m.start+m.duration){motions.delete(id);changed=true;redraw||=m.blocked}
 }
 if(redraw)drawBoard();
 if(changed)updateUI();
 if(!motions.size){
  finishMotion(false);
  if(!board.remaining)showWin();
 }
 return changed;
}
function armMotionDeadline(){
 if(motionTimer)clearTimeout(motionTimer);
 motionTimer=0;
 if(!motions.size)return;
 const deadline=Math.min(...Array.from(motions.values(),m=>m.start+m.duration));
 // One-shot fallback: completion never depends solely on a new animation frame.
 motionTimer=setTimeout(()=>{
  motionTimer=0;const now=performance.now();
  expireMotions(now);
  if(motions.size){renderMotions(now);armMotionDeadline()}
 },Math.max(1,Math.ceil(deadline-performance.now())+8));
}
function animationFrame(){
 raf=0;
 if(!motions.size)return;
 // rAF timestamps can predate the pointer callback that created an animation.
 // A monotonic clock and clamped progress prevent negative path indices.
 const now=performance.now(),changed=expireMotions(now);
 if(!motions.size)return;
 const fps=s.quality==='saver'?30:60;
 if(changed||now-lastPaint>=1000/fps-1){renderMotions(now);lastPaint=now}
 raf=requestAnimationFrame(animationFrame);
}
function animate(a,blocked){
 if(!s.animate||document.hidden){if(!blocked&&!board.remaining)showWin();return}
 const [hx,hy]=a.path.at(-1),[dx,dy]=DIRS[a.dir];
 const [px,py]=xy([hx,hy]);
 const edge=dx>0?(view.w-px)/view.scale:dx<0?px/view.scale:dy>0?(view.h-py)/view.scale:py/view.scale;
 const travel=Math.max(1,edge)+a.path.length;const now=performance.now();
 const final=!blocked&&!board.remaining;
 const duration=blocked?135:final?165:Math.min(285,Math.max(150,125+travel*5));
 motions.set(a.id,{a,blocked,travel,start:now,duration});
 // If the final move is fast, no earlier animation may hold the win dialog open.
 if(final)for(const m of motions.values()){
  const cap=now+duration;
  if(m.start+m.duration>cap)m.duration=cap-m.start;
 }
 updateUI();if(blocked)drawBoard();
 renderMotions(now);lastPaint=now;
 if(!raf)raf=requestAnimationFrame(animationFrame);
 armMotionDeadline();
}
function removeArrow(id){
 if(id<0||board.removed.has(id))return;
 const a=board.arrows[id];highlight=-1;
 if(!board.remove(id)){current().errors=Math.min(Number.MAX_SAFE_INTEGER,current().errors+1);save();updateUI();highlight=-1;drawBoard();setStatus('Blocked. Clear the arrows in its path first.');animate(a,true);return}
 current().removed.push(id);save();updateUI();drawBoard();setStatus(board.remaining?'Keep clearing the way.':'Level cleared.');animate(a,false);
}
function fit(){view.zoom=1;view.panX=0;view.panY=0;requestPaint()}
function zoomAt(factor,x=view.w/2,y=view.h/2){
 const old=view.zoom,newZoom=Math.min(8,Math.max(.65,old*factor));
 if(newZoom===old)return;
 const gx=(x-view.offsetX)/view.scale,gy=(y-view.offsetY)/view.scale;
 view.zoom=newZoom;geometry();view.panX+=x-(view.offsetX+gx*view.scale);view.panY+=y-(view.offsetY+gy*view.scale);geometry();requestPaint();
}
function hit(x,y){
 // Every occupied grid cell owns its entire square. Adjacent arrows have
 // non-overlapping touch regions, including the gaps around their line.
 const gx=Math.floor((x-view.offsetX)/view.scale),gy=Math.floor((y-view.offsetY)/view.scale);
 if(gx<0||gy<0||gx>=board.w||gy>=board.h)return -1;
 return board.cells[gy*board.w+gx]-1;
}
const pointers=new Map();let gesture=null;
const HOLD_MS=400;
function cancelHold(){
 if(holdTimer){clearTimeout(holdTimer);holdTimer=0}
 if(guide!==-1){guide=-1;renderMotions()}
}
function cancelGesture(){cancelHold();pointers.clear();gesture=null}
function beginHold(id){
 if(id<0)return;
 holdTimer=setTimeout(()=>{
  holdTimer=0;
  if(gesture&&!gesture.moved&&pointers.size===1&&!board.removed.has(id)){
   gesture.held=true;guide=id;renderMotions();
  }
 },HOLD_MS);
}
function local(e){const r=surface.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
surface.addEventListener('pointerdown',e=>{
 if(e.target.closest('button')||e.button!==0&&e.pointerType==='mouse')return;
 if(!board.remaining)return;const p=local(e);pointers.set(e.pointerId,p);surface.setPointerCapture(e.pointerId);
 if(pointers.size===1){const arrowId=hit(p.x,p.y);gesture={start:p,last:p,moved:false,held:false,arrowId,started:performance.now()};beginHold(arrowId)}
 else if(pointers.size===2){cancelHold();const [a,b]=[...pointers.values()];gesture={moved:true,pinch:true,distance:Math.hypot(a.x-b.x,a.y-b.y),mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2}}}
});
surface.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId)||!gesture)return;const p=local(e);pointers.set(e.pointerId,p);
 if(pointers.size===2){
 const [a,b]=[...pointers.values()],mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2},d=Math.hypot(a.x-b.x,a.y-b.y);
 if(gesture.pinch&&gesture.distance>0){view.panX+=mid.x-gesture.mid.x;view.panY+=mid.y-gesture.mid.y;geometry();zoomAt(d/gesture.distance,mid.x,mid.y);requestPaint()}
 Object.assign(gesture,{pinch:true,moved:true,distance:d,mid});return;
 }
 if(pointers.size!==1)return;
 if(!gesture.last){gesture.last=p;return}
 if(!gesture.moved&&Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)>6){gesture.moved=true;cancelHold()}
 if(gesture.moved){view.panX+=p.x-gesture.last.x;view.panY+=p.y-gesture.last.y;geometry();requestPaint()}
 gesture.last=p;
});
function endPointer(e,allowTap){
 if(!pointers.has(e.pointerId))return;const p=local(e);pointers.delete(e.pointerId);cancelHold();
 if(!pointers.size){if(allowTap&&gesture&&!gesture.held&&!gesture.moved&&!(gesture.arrowId>=0&&performance.now()-gesture.started>=HOLD_MS)&&Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)<9)removeArrow(gesture.arrowId);gesture=null}
 else if(pointers.size===1){const last=[...pointers.values()][0];gesture={start:last,last,moved:true}}
}
surface.addEventListener('pointerup',e=>endPointer(e,true));surface.addEventListener('pointercancel',e=>endPointer(e,false));surface.addEventListener('lostpointercapture',e=>endPointer(e,false));
surface.addEventListener('contextmenu',e=>e.preventDefault());
surface.addEventListener('wheel',e=>{e.preventDefault();const p=local(e);zoomAt(Math.exp(-e.deltaY*.002),p.x,p.y)},{passive:false});
$('zoomIn').onclick=()=>zoomAt(1.3);$('zoomOut').onclick=()=>zoomAt(1/1.3);$('fit').onclick=fit;
$('hint').onclick=()=>{if(!board.remaining){nextLevel();return}highlight=board.hint();drawBoard();setStatus(highlight>=0?'The green arrow has a clear exit.':'No arrows remaining.')};
$('restart').onclick=()=>{if((current().removed.length||current().errors)&&!confirm('Restart this level?'))return;current().removed=[];current().errors=0;current().generator=GENERATOR_VERSION;save();load()};
function nextLevel(){if($('winDialog').open)$('winDialog').close();current().level++;current().removed=[];current().errors=0;current().generator=GENERATOR_VERSION;save();load()}
$('next').onclick=nextLevel;
$('settings').onclick=()=>{cancelGesture();finishMotion(false);$('mode').value=s.mode;$('quality').value=s.quality;$('animate').checked=s.animate;$('dots').checked=s.dots;$('brightness').value=s.brightness;$('brightnessValue').textContent=s.brightness+'%';$('saveStatus').textContent='';$('settingsDialog').showModal()};
function closeSettings(){$('settingsDialog').close();if(!board.remaining)showWin()}
$('done').onclick=closeSettings;document.querySelector('.close').onclick=closeSettings;
$('mode').onchange=e=>{s.mode=e.target.value;save();load()};
$('quality').onchange=e=>{s.quality=e.target.value;save();resize()};
$('animate').onchange=e=>{s.animate=e.target.checked;save()};
$('dots').onchange=e=>{s.dots=e.target.checked;save();drawBoard()};
$('brightness').oninput=e=>{s.brightness=Number(e.target.value);$('brightnessValue').textContent=s.brightness+'%';drawBoard()};
$('brightness').onchange=save;
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='arrow-puzzle-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>1000000)throw Error('Save too large');const imported=normalize(JSON.parse(await f.text()));if(confirm('Replace saved progress with this backup?')){s=imported;save();load();resize();$('mode').value=s.mode;$('quality').value=s.quality;$('animate').checked=s.animate;$('dots').checked=s.dots;$('brightness').value=s.brightness;$('brightnessValue').textContent=s.brightness+'%';$('saveStatus').textContent='Backup imported.'}}catch(err){$('saveStatus').textContent='Import failed: '+err.message}e.target.value=''};
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelGesture();finishMotion(false);if(paintRAF)cancelAnimationFrame(paintRAF);paintRAF=0}else{resize();drawBoard();if(!board.remaining)showWin()}});
new ResizeObserver(resize).observe(surface);
load();resize();
async function setupOffline(){
 const status=$('offline');
 if(!('serviceWorker' in navigator)||!window.isSecureContext||!('caches' in window)){
  status.textContent='Offline cache: unavailable (HTTPS or localhost required).';return;
 }
 const sw=navigator.serviceWorker,cacheName='outward-shell-v1.4';
 const required=['index.html','style.css','app.mjs','engine.mjs','manifest.webmanifest'];
 const optional=['icon-192.png','icon-512.png'];
 let reg,finished=false,reloaded=false;const watched=new WeakSet();
 const finish=message=>{if(finished)return;finished=true;clearTimeout(deadline);status.textContent=message};
 const deadline=setTimeout(()=>finish('Offline cache: not ready. Reload online and check that all app files are uploaded.'),12000);
 const verify=async()=>{
  if(finished||!reg?.active||!sw.controller)return;
  try{
   if(!(await caches.has(cacheName)))return;
   const cache=await caches.open(cacheName);
   const present=async files=>Promise.all(files.map(f=>cache.match(new URL(f,reg.scope).href)));
   if(!(await present(required)).every(Boolean))return;
   const icons=(await present(optional)).every(Boolean);
   finish(icons?'Offline cache: ready.':'Offline cache: ready (app icons missing; upload both PNG files).');
  }catch{finish('Offline cache: storage unavailable. Check browser settings.')}
 };
 const watch=worker=>{
  if(!worker||watched.has(worker))return;watched.add(worker);
  const changed=()=>{
   if(worker.state==='redundant'&&!finished){
    finish('Offline cache: installation failed. Check that all app files are uploaded.');
   }else if(worker.state==='activated')verify();
  };
  worker.addEventListener('statechange',changed);changed();
 };
 const hadController=!!sw.controller;
 sw.addEventListener('controllerchange',()=>{
  if(hadController&&!reloaded){reloaded=true;location.reload()}
  else verify();
 });
 try{
  reg=await sw.register('./sw.js',{updateViaCache:'none'});
  reg.addEventListener('updatefound',()=>watch(reg.installing));
  watch(reg.installing);watch(reg.waiting);watch(reg.active);
  await verify();
 }catch(err){
  finish('Offline cache: registration failed. '+(err?.message||'Check HTTPS and sw.js.'));
 }
}
setupOffline();
