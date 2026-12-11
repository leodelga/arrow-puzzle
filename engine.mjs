// Deterministic, integer-grid puzzle generator. Paths run tail -> head.
export const VERSION=1; // Save format, unchanged.
export const GENERATOR_VERSION=2;
export const DIRS=[[1,0],[0,1],[-1,0],[0,-1]];
export const MODES={
  easy:{label:'Easy',w:8,h:10,min:2,max:5,fill:.75},
  normal:{label:'Normal',w:12,h:15,min:3,max:8,fill:.84},
  hard:{label:'Hard',w:18,h:22,min:3,max:12,fill:.88},
  expert:{label:'Expert',w:28,h:34,min:4,max:17,fill:.90}
};
export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296}}
export function seedFor(mode,level){let h=2166136261;for(const c of mode+':'+level+':'+VERSION){h=Math.imul(h^c.charCodeAt(0),16777619)}return h>>>0}
function generateAttempt(mode,seed){
 const cfg=MODES[mode]||MODES.normal, {w,h}=cfg, rand=rng(seed), occupied=new Uint16Array(w*h), arrows=[];
 const inside=(x,y)=>x>=0&&y>=0&&x<w&&y<h;
 const id=(x,y)=>y*w+x;
 const choose=a=>a[Math.floor(rand()*a.length)];
 let filled=0;
 while(filled<w*h*cfg.fill){
  // Enumerate every empty head whose outward ray is unobstructed.
  const candidates=[];
  for(let y=0;y<h;y++){
   for(let x=0;x<w&&!occupied[id(x,y)];x++)candidates.push([x,y,2]);
   for(let x=w-1;x>=0&&!occupied[id(x,y)];x--)candidates.push([x,y,0]);
  }
  for(let x=0;x<w;x++){
   for(let y=0;y<h&&!occupied[id(x,y)];y++)candidates.push([x,y,3]);
   for(let y=h-1;y>=0&&!occupied[id(x,y)];y--)candidates.push([x,y,1]);
  }
  const usable=candidates.filter(([x,y,d])=>{const [dx,dy]=DIRS[d];return inside(x-dx,y-dy)&&!occupied[id(x-dx,y-dy)]});
  if(!usable.length)break;
  let best=null;
  for(let trial=0;trial<Math.min(70,usable.length*3);trial++){
   const [hx,hy,d]=choose(usable),[dx,dy]=DIRS[d],tx=hx-dx,ty=hy-dy;
   if(!inside(tx,ty)||occupied[id(tx,ty)])continue;
   const cells=[[hx,hy],[tx,ty]],seen=new Set([id(hx,hy),id(tx,ty)]);
   const target=cfg.min+Math.floor(rand()*(cfg.max-cfg.min+1));
   let lastD=(d+2)%4,bends=0;
   while(cells.length<target){
    const [x,y]=cells.at(-1),options=[];
    for(let j=0;j<4;j++){
     const [a,b]=DIRS[j],nx=x+a,ny=y+b;
     if(!inside(nx,ny)||occupied[id(nx,ny)]||seen.has(id(nx,ny)))continue;
     // A snake must never occupy its own forward exit ray.
     if((nx-hx)*dy===(ny-hy)*dx&&(nx-hx)*dx+(ny-hy)*dy>0)continue;
     options.push(j); if(j===lastD)options.push(j);
    }
    if(!options.length)break;
    const j=choose(options),[a,b]=DIRS[j];
    if(j!==lastD)bends++;
    cells.push([x+a,y+b]);seen.add(id(x+a,y+b));lastD=j;
   }
   const exitDistance=d===0?w-1-hx:d===2?hx:d===1?h-1-hy:hy;
   const score=(cells.length>=cfg.min?3:0)+cells.length+Math.min(bends,4)*.35+exitDistance*.65+rand()*.6;
   if(!best||score>best.score)best={cells,d,score};
   if(cells.length>=target&&cells.length>=cfg.min&&trial>=23)break;
  }
  if(!best)break;
  const path=best.cells.reverse(), index=arrows.length;
  for(const [x,y] of path)occupied[id(x,y)]=index+1;
  arrows.push({id:index,path,dir:best.d});filled+=path.length;
 }
 return {w,h,arrows,seed,mode,filled};
}
function generateLegacy(mode,seed){
 const cfg=MODES[mode]||MODES.normal;let best=null;
 for(let i=0;i<5;i++){const g=generateAttempt(mode,(seed+Math.imul(i,0x9e3779b9))>>>0);g.seed=seed;if(!best||g.filled>best.filled)best=g;if(g.filled>=g.w*g.h*cfg.fill)break;}
 return best;
}
// Dense forward construction. Tile the board with dominoes, then peel
// orthogonal paths composed of whole dominoes in a guaranteed solution order.
// Removing whole pairs means no isolated cells or inaccessible holes remain.
function generateDense(mode,seed){
 const cfg=MODES[mode]||MODES.normal,{w,h}=cfg,n=w*h,rand=rng(seed);
 const mate=new Int16Array(n),alive=new Uint8Array(n).fill(1),arrows=[];
 const pick=a=>a[Math.floor(rand()*a.length)];
 const pair=(a,b)=>{mate[a]=b;mate[b]=a};
 const coords=i=>[i%w,Math.floor(i/w)];
 const neighbor=(i,d)=>{const x=i%w,y=Math.floor(i/w),[dx,dy]=DIRS[d],nx=x+dx,ny=y+dy;return nx>=0&&nx<w&&ny>=0&&ny<h?ny*w+nx:-1};
 // All four grids have even widths. Random 2x2 flips shuffle the perfect
 // matching so each board has a varied mix of horizontal and vertical pairs.
 for(let y=0;y<h;y++)for(let x=0;x<w;x+=2)pair(y*w+x,y*w+x+1);
 for(let t=0;t<n*12;t++){
  const x=Math.floor(rand()*(w-1)),y=Math.floor(rand()*(h-1));
  const a=y*w+x,b=a+1,c=a+w,d=c+1;
  if(mate[a]===b&&mate[c]===d){pair(a,c);pair(b,d)}
  else if(mate[a]===c&&mate[b]===d){pair(a,b);pair(c,d)}
 }
 let remaining=n;
 while(remaining){
  const heads=[];
  const add=(i,d)=>{if(neighbor(i,(d+2)%4)===mate[i])heads.push([i,d])};
  // First occupied cell from each edge has a clear ray through all paths
  // already peeled; never through another still-unassigned cell.
  for(let y=0;y<h;y++){
   for(let x=0;x<w;x++)if(alive[y*w+x]){add(y*w+x,2);break}
   for(let x=w-1;x>=0;x--)if(alive[y*w+x]){add(y*w+x,0);break}
  }
  for(let x=0;x<w;x++){
   for(let y=0;y<h;y++)if(alive[y*w+x]){add(y*w+x,3);break}
   for(let y=h-1;y>=0;y--)if(alive[y*w+x]){add(y*w+x,1);break}
  }
  // There is always a candidate: the leftmost cell on the topmost
  // nonempty row has its mate either below it or to its right.
  if(!heads.length)throw Error('Dense generator invariant: no exposed pair');
  const lo=mode==='expert'?4:mode==='hard'?3:2,hi=Math.max(lo,Math.ceil(cfg.max/2));
  const target=2*(lo+Math.floor(rand()*(hi-lo+1)));
  let best=null;
  for(let t=0;t<Math.min(20,heads.length*3);t++){
   const [head,dir]=pick(heads),tail=mate[head],path=[head,tail],seen=new Set(path);
   while(path.length<target){
    const last=path.at(-1),opts=[];
    for(let j=0;j<4;j++){
     const a=neighbor(last,j);if(a<0||!alive[a]||seen.has(a)||seen.has(mate[a]))continue;
     opts.push(a);
    }
    if(!opts.length)break;
    const a=pick(opts),b=mate[a];path.push(a,b);seen.add(a);seen.add(b);
   }
   const [hx,hy]=coords(head),dist=dir===0?w-1-hx:dir===2?hx:dir===1?h-1-hy:hy;
   let bends=0;for(let j=2;j<path.length;j++)if(path[j]-path[j-1]!==path[j-1]-path[j-2])bends++;
   const score=path.length*2+Math.min(bends,5)*.25+dist*.25+rand()*.5;
   if(!best||score>best.score)best={path,dir,score};
  }
  for(const i of best.path){alive[i]=0;remaining--}
  arrows.push({path:best.path.reverse().map(coords),dir:best.dir});
 }
 // Retain the engine's existing reverse-ID solution convention.
 arrows.reverse();arrows.forEach((a,i)=>a.id=i);
 return {w,h,arrows,seed,mode,filled:n};
}
export function generate(mode,seed,generator=GENERATOR_VERSION){
 if(generator===1)return generateLegacy(mode,seed);
 if(generator===GENERATOR_VERSION)return generateDense(mode,seed);
 throw Error('Unsupported generator version');
}
export class Board{
 constructor(level,removed=[]){
  Object.assign(this,level);this.removed=new Set(removed.filter(i=>Number.isInteger(i)&&i>=0&&i<this.arrows.length));
  this.cells=new Uint16Array(this.w*this.h);
  for(const a of this.arrows)if(!this.removed.has(a.id))for(const [x,y] of a.path)this.cells[y*this.w+x]=a.id+1;
  this.blockers=this.arrows.map(()=>new Set());this.dependents=this.arrows.map(()=>[]);
  for(const a of this.arrows){
   if(this.removed.has(a.id))continue;
   let [x,y]=a.path.at(-1);const [dx,dy]=DIRS[a.dir];
   for(x+=dx,y+=dy;x>=0&&y>=0&&x<this.w&&y<this.h;x+=dx,y+=dy){
    const n=this.cells[y*this.w+x]-1;
    if(n>=0&&n!==a.id)this.blockers[a.id].add(n);
   }
   for(const b of this.blockers[a.id])this.dependents[b].push(a.id);
  }
 }
 canRemove(i){return !!this.arrows[i]&&!this.removed.has(i)&&this.blockers[i].size===0}
 remove(i){if(!this.canRemove(i))return false;this.removed.add(i);for(const [x,y] of this.arrows[i].path)this.cells[y*this.w+x]=0;for(const dep of this.dependents[i])this.blockers[dep].delete(i);return true}
 hint(){return this.arrows.find(a=>this.canRemove(a.id))?.id??-1}
 get remaining(){return this.arrows.length-this.removed.size}
}
