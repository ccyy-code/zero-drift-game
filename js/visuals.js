// Source rectangles are the opaque bounds of the nine hulls in the fleet atlas.
(function(Z){
  'use strict';
  const tiles={
    default:[38,0,348,371],viper:[461,4,332,369],phoenix:[837,5,413,370],
    phantom:[48,389,328,336],titan:[416,392,419,327],fighter:[878,388,330,338],
    heavy:[23,728,377,495],reactor:[412,727,427,442],crown:[844,725,409,492]
  };
  const aliases={scout:'fighter',bomber:'heavy',original:'heavy',swarm:'crown',
    chaos:'reactor',rotlaser:'reactor',cross:'heavy',amalgam:'crown'};
  const hulls=new Map(),lights=new Map();
  const atlas=document.getElementById('atlas');
  const sky=document.getElementById('sky');
  const tau=Math.PI*2;
  function surface(w,h){
    const canvas=document.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    return canvas.getContext('2d');
  }
  function hull(id,flash){
    const name=aliases[id]||id;
    const key=name+(flash?'Hit':'');
    if(!hulls.has(key)){
      const tile=tiles[name]||tiles.fighter;
      const size=name==='heavy'||name==='crown'||name==='reactor'?240:112;
      const layer=surface(size,size);
      layer.imageSmoothingQuality='high';
      layer.drawImage(atlas,...tile,0,0,size,size);
      if(flash){
        layer.globalCompositeOperation='source-atop';
        layer.fillStyle='#fff4c28c';
        layer.fillRect(0,0,size,size);
      }
      hulls.set(key,layer.canvas);
    }
    return hulls.get(key);
  }
  Z.drawShip=function(c,id,tint,w,h){
    if(!atlas.naturalWidth){
      c.fillStyle=tint;
      c.beginPath();c.moveTo(0,-h/2);c.lineTo(w/2,h/2);c.lineTo(0,h*.28);c.lineTo(-w/2,h/2);c.fill();
      return;
    }
    c.drawImage(hull(id,tint==='#fff'),-w/2,-h/2,w,h);
  };
  Z.preview=function(c,id){
    if(!atlas.naturalWidth)return;
    const tile=tiles[id];
    const scale=268/Math.max(tile[2],tile[3]);
    const w=tile[2]*scale,h=tile[3]*scale;
    c.clearRect(0,0,540,340);
    c.save();
    c.translate(270,170);
    c.rotate(.42);
    c.drawImage(atlas,...tile,-w/2,-h/2,w,h);
    c.restore();
  };
  function light(color){
    if(!lights.has(color)){
      const layer=surface(64,64);
      const glow=layer.createRadialGradient(32,32,0,32,32,32);
      glow.addColorStop(0,'#fff');
      glow.addColorStop(.22,color);
      glow.addColorStop(1,'transparent');
      layer.fillStyle=glow;
      layer.fillRect(0,0,64,64);
      lights.set(color,layer.canvas);
    }
    return lights.get(color);
  }
  Z.flare=function(c,x,y,w,h,color){
    if(!atlas.naturalWidth)return;
    c.drawImage(light(color),x-w/2,y-h/2,w,h);
  };
  let sector=-1;
  function paintSky(zone){
    const source=document.getElementById(zone?'sectors':'orbit');
    if(!source.naturalWidth)return;
    const columns=zone?2:1;
    const w=Math.floor(source.naturalWidth/columns),h=Math.floor(source.naturalHeight/columns);
    sky.width=w-4;
    sky.height=h-4;
    const x=zone?(zone-1)%2*w:0;
    const y=zone>2?h:0;
    sky.getContext('2d').drawImage(source,x+2,y+2,w-4,h-4,0,0,w-4,h-4);
    sector=zone;
  }
  // Independent coordinates avoid visible rows at common viewport sizes.
  const stars=Array.from({length:110},(_,i)=>({
    x:Math.sin(i*71.753)*3971%1+.5,
    y:Math.cos(i*41.273)*5347%1+.5,
    layer:i%3+1
  }));
  Z.scene=function(c,w,h,zone,time,low){
    if(sector!==zone)paintSky(zone);
    c.clearRect(0,0,w,h);
    c.fillStyle='#cff5ff99';
    for(let i=1;i<=(low?35:110);i++){
      const {x,y,layer}=stars[i-1];
      c.fillRect(((x+1)%1)*w,((y+1)*h+time*layer*.84)%h,layer*.46,layer*1.45);
    }
  };
  let hostile;
  function hostileShot(){
    const layer=surface(64,64);
    layer.drawImage(light('#ff302d'),0,0);
    for(const [r,color] of [[13,'#ff5537'],[7.5,'#fff7ac']]){
      layer.fillStyle=color;
      layer.beginPath();
      layer.arc(32,32,r,0,tau);
      layer.fill();
    }
    return layer.canvas;
  }
  Z.drawShots=function(c,bullets,low){
    for(const b of bullets){
      if(b.owner==='enemy'){
        if(!hostile)hostile=hostileShot();
        const size=b.r*5;
        c.drawImage(hostile,b.x-size/2,b.y-size/2,size,size);
      }else{
        const length=b.stretch?28:15;
        if(!low)c.drawImage(light(b.color),b.x-b.r*1.6,b.y-length,b.r*3.2,length*2);
        c.strokeStyle=b.color;
        c.lineWidth=b.r*.94;
        c.beginPath();c.moveTo(b.x,b.y);c.lineTo(b.x-b.vx,b.y-b.vy);c.stroke();
        c.fillStyle='#edffff';
        c.fillRect(b.x-1,b.y-2,2,5);
      }
    }
  };
})(globalThis.ZeroDrift);
