import assert from 'node:assert/strict';
import {generate,Board,seedFor,MODES,DIRS} from './engine.mjs';
const runs=Number(process.argv[2]||100);
for(const mode of Object.keys(MODES)){
 let coverage=0,count=0;
 for(let i=1;i<=runs;i++){
  const seed=seedFor(mode,i),g=generate(mode,seed),seen=new Set();assert.deepEqual(g,generate(mode,seed));
  for(const a of g.arrows){
   assert(a.path.length>=2);
   for(let j=0;j<a.path.length;j++){
    const [x,y]=a.path[j];assert(x>=0&&x<g.w&&y>=0&&y<g.h);const k=y*g.w+x;assert(!seen.has(k));seen.add(k);
    if(j)assert.equal(Math.abs(x-a.path[j-1][0])+Math.abs(y-a.path[j-1][1]),1);
   }
   const [hx,hy]=a.path.at(-1),[px,py]=a.path.at(-2),[dx,dy]=DIRS[a.dir];assert.equal(hx-px,dx);assert.equal(hy-py,dy);
   for(const [x,y] of a.path)assert(!((x-hx)*dy===(y-hy)*dx&&(x-hx)*dx+(y-hy)*dy>0));
  }
  assert.equal(g.filled,seen.size);assert.equal(seen.size,g.w*g.h,'Dense board must use every cell');coverage+=g.filled/(g.w*g.h);count+=g.arrows.length;
  // Reverse placement order and arbitrary valid moves must both work.
  const reverse=new Board(g);for(let j=g.arrows.length-1;j>=0;j--)assert(reverse.remove(j));
  const b=new Board(g);
  for(let n=0;b.remaining;n++){
   const id=b.hint();assert(id>=0);assert(b.remove(id));if(n===2){const saved=new Board(g,[...b.removed]);assert.equal(saved.hint(),b.hint());assert.equal(saved.remaining,b.remaining)}
  }
 }
 console.log(mode+': '+runs+' deterministic, non-overlapping and solvable levels; mean occupancy '+Math.round(100*coverage/runs)+'%, mean arrow count '+Math.round(count/runs));
}
