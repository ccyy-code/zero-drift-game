/* Independent game primitives; classic scripts support file://. */
(function(root){
  'use strict';
  const Z=root.ZeroDrift=root.ZeroDrift||{};
  const STEP=1000/60;
  Z.createClock=function(step=STEP,maxSteps=5){
    let last=null,acc=0;
    return {reset(){last=null;acc=0;}, advance(now,active,tick){
      if(!active){last=null;acc=0;return 0;}
      if(last===null){last=now;return 0;}
      acc+=Math.max(0,Math.min(now-last,step*maxSteps));last=now;
      let count=0;
      while(acc+1e-7>=step&&count<maxSteps){acc-=step;count++;if(tick()===false){acc=0;break;}}
      return count;
    }};
  };
  Z.createScheduler=function(){
    let tasks=[],generation=0;
    return {clear(){tasks=[];generation++;},after(frames,fn){tasks.push({left:frames,fn});},
      tick(){const g=generation,due=[];tasks=tasks.filter(t=>{if(--t.left<=0){due.push(t);return false;}return true;});
        for(const t of due){if(g!==generation)break;t.fn();}}
    };
  };
  Z.createRng=function(seed){let state=seed>>>0;return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/0x100000000;};};
  Z.createGrid=function(size=128){
    const cells=new Map();
    return {clear(){cells.clear();}, insert(o){const key=Math.floor(o.x/size)+','+Math.floor(o.y/size);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(o);},
      query(x,y,rx=size,ry=rx){const out=[];for(let a=Math.floor((x-rx)/size);a<=Math.floor((x+rx)/size);a++)for(let b=Math.floor((y-ry)/size);b<=Math.floor((y+ry)/size);b++){const cell=cells.get(a+','+b);if(cell)out.push(...cell);}return out;}
    };
  };
  Z.clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  Z.dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  Z.norm=(a,b)=>{const d=Z.dist(a,b)||1;return{x:(b.x-a.x)/d,y:(b.y-a.y)/d};};
  Z.fmt=n=>String(Math.floor(n)).padStart(6,'0');
})(globalThis);
