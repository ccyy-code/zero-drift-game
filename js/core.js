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
      // RAF timestamps like 16.6/16.7 ms should not alternate skipped and double frames.
      // Retain any fractional debt so the simulation still tracks elapsed time.
      while(acc+0.25>=step&&count<maxSteps){acc-=step;count++;if(tick()===false){acc=0;break;}}
      return count;
    }};
  };
  Z.createScheduler=function(){
    let tasks=[],generation=0;
    return {clear(){tasks=[];generation++;},after(frames,fn){tasks.push({left:frames,fn});},
      tick(){if(!tasks.length)return;const g=generation,due=[];tasks=tasks.filter(t=>{if(--t.left<=0){due.push(t);return false;}return true;});
        for(const t of due){if(g!==generation)break;t.fn();}}
    };
  };
  Z.createRng=function(seed){let state=seed>>>0;return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/0x100000000;};};
  Z.createGrid=function(size=128){
    const cells=new Map(), pool=[];
    const cellKey=(x,y)=>x*65536+y;
    return {
      clear(){
        for(const cell of cells.values()){
          cell.length=0;
          pool.push(cell);
        }
        cells.clear();
      },
      insert(o){
        const key=cellKey(Math.floor(o.x/size),Math.floor(o.y/size));
        let cell=cells.get(key);
        if(!cell){
          cell=pool.pop()||[];
          cells.set(key,cell);
        }
        cell.push(o);
      },
      query(x,y,rx=size,ry=rx,out=[]){
        out.length=0;
        const endX=Math.floor((x+rx)/size),endY=Math.floor((y+ry)/size);
        for(let a=Math.floor((x-rx)/size);a<=endX;a++){
          for(let b=Math.floor((y-ry)/size);b<=endY;b++){
            const cell=cells.get(cellKey(a,b));
            if(cell)out.push(...cell);
          }
        }
        return out;
      }
    };
  };
  Z.clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  Z.dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  Z.norm=(a,b)=>{const d=Z.dist(a,b)||1;return{x:(b.x-a.x)/d,y:(b.y-a.y)/d};};
  Z.fmt=n=>String(Math.floor(n)).padStart(6,'0');
})(globalThis);
