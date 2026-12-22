(function (Z) {
  'use strict';
  const tau = Math.PI * 2;
  const colors = [
    ['#83faff','#166ab2','#493a95'],
    ['#fff197','#df4121','#972647'],
    ['#e6ffff','#178991','#436bc9'],
    ['#ffc9fe','#8630c2','#452cc1'],
    ['#fff4ab','#d6882f','#89462d']
  ];
  function surface(w,h) {
    const layer=document.createElement('canvas');
    layer.width=w;
    layer.height=h;
    return layer.getContext('2d');
  }
  function radial(c,x,y,r,...stops) {
    const gradient=c.createRadialGradient(x,y,0,x,y,r);
    stops.forEach((color,i)=>gradient.addColorStop(i/(stops.length-1),color));
    c.fillStyle=gradient;
    c.fillRect(x-r,y-r,2*r,2*r);
  }
  function backdrop(w,h,zone) {
    const c=surface(w,h);
    const rand=Z.createRng(349+zone);
    const [rim,sea,haze]=colors[zone];
    c.fillStyle='#030814';
    c.fillRect(0,0,w,h);
    for(let i=0;i<85;i++){
      const x=rand()*w;
      const y=h*(.75-.6*x/w+(rand()-.5)*.36);
      radial(c,x,y,h*(.06+.39*rand()),(i%2?sea:haze)+'21',haze+'00');
    }
    for(let i=0;i<w*h/410;i++){
      c.fillStyle=i%12?'#bcdfff62':'#ffffffce';
      c.fillRect(rand()*w,rand()*h,1,1);
    }
    const r=Math.min(w*.31,h*.34);
    c.translate(w*(zone%2?.25:.76),h*.36);
    c.rotate(zone%2?.38:-.32);
    radial(c,0,0,r*1.55,sea,sea+'af',sea+'00');
    function rings(front){
      for(let i=0;i<78;i++){
        c.strokeStyle=rim+(i%7?'36':'92');
        c.lineWidth=i%5?.65:1.6;
        const radius=r*(1.3+rand()*.77);
        c.beginPath();
        c.ellipse(0,0,radius,radius*.19,0,front?0:Math.PI,front?Math.PI:tau);
        c.stroke();
      }
    }
    if(zone!==2)rings(false);
    c.save();
    c.beginPath();
    c.arc(0,0,r,0,tau);
    c.clip();
    c.fillStyle=sea;
    c.fillRect(-r,-r,2*r,2*r);
    for(let i=0;i<240;i++){
      c.fillStyle=i%2?rim+'26':'#03091e31';
      c.fillRect(-r,rand()*2*r-r,r*2,rand()*r*.04);
    }
    if(zone===3)c.fillStyle='#010210';
    else {
      const shade=c.createRadialGradient(r*.32,r*.32,r*.22,r*.32,r*.32,r*1.46);
      shade.addColorStop(0,'#010615');
      shade.addColorStop(.62,'#020923e3');
      shade.addColorStop(.91,sea+'42');
      shade.addColorStop(1,rim);
      c.fillStyle=shade;
    }
    c.fillRect(-r,-r,2*r,2*r);
    c.strokeStyle=rim;
    c.lineWidth=zone===3?6:2;
    c.stroke();
    c.restore();
    if(zone!==2)rings(true);
    if(zone===2||zone===4){
      for(let i=0;i<28;i++){
        c.rotate(tau/28);
        c.fillStyle=rim+'74';
        c.fillRect(-r*.015,r*1.15,r*.03,r*(zone===4?.14:rand()*.54));
      }
    }
    return c.canvas;
  }
  function panel(c,color,...points){
    c.fillStyle=color;
    c.beginPath();
    c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();
    c.fill();
  }
  function drone(c,id,tint){
    for(const side of [-1,1]){
      c.save();
      c.scale(side,1);
      if(id==='heavy'||id==='bomber'){
        panel(c,'#24223a',0,-24,18,-15,25,7,13,21,0,16);
        panel(c,tint,5,-25,19,-15,24,1,11,-5);
        panel(c,'#8790aa',12,-1,22,4,13,18,8,12);
        if(id==='heavy'){
          c.fillStyle=tint;
          c.fillRect(19,-20,6,32);
          c.fillRect(13,-27,4,18);
        }
      }else{
        panel(c,tint,0,-25,7,-12,25,-19,14,13,0,19);
        panel(c,'#3d2448',0,-14,9,-4,21,-14,8,11,0,16);
        if(id==='scout')panel(c,tint,3,5,17,18,6,23);
      }
      c.restore();
    }
    c.fillStyle=tint;
    c.beginPath();
    c.arc(0,0,id==='bomber'?11:7,0,tau);
    c.fill();
    c.fillStyle='#fff';
    c.fillRect(-3,-4,6,8);
  }
  function craft(c,id,tint){
    if(!Object.hasOwn(Z.config.SHIPS,id)){
      drone(c,id,tint);
      return;
    }
    const sweep={viper:-16,phoenix:4,phantom:17,titan:-5}[id]??11;
    for(const side of [-1,1]){
      c.save();
      c.scale(side,1);
      panel(c,'#172b45',0,-25,9,-6,24,sweep,27,20,12,15,6,21,0,16);
      panel(c,tint,6,-5,23,sweep,26,17,12,11);
      panel(c,'#e4f6ff',5,-8,21,sweep+1,8,6);
      panel(c,'#304761',9,5,21,sweep+5,24,16,12,10);
      panel(c,'#829eb9',6,-6,12,-1,10,18,5,13);
      panel(c,'#14263f',7,-1,10,1,9,16,6,16);
      c.fillStyle=tint;
      c.fillRect(6,15,4,2);
      c.fillRect(19,sweep-3,2,9);
      if(id==='titan'){
        c.fillStyle='#8c9eb9';
        c.fillRect(14,-15,10,33);
        c.fillStyle=tint;
        c.fillRect(17,-19,4,28);
      }
      if(id==='phoenix')panel(c,tint,11,9,31,-10,24,6,30,4,20,17);
      if(id==='phantom')panel(c,tint,7,9,17,-21,15,6,12,15);
      panel(c,side===1?'#7292ae':'#eaf9ff',0,-29,6,-3,5,14,0,9);
      c.restore();
    }
    panel(c,'#03172b',0,-17,4,-2,0,7,-4,-2);
    panel(c,tint,0,-13,2,-3,0,3,-2,-3);
    c.fillStyle='#fff';
    c.fillRect(-1,-9,1.5,6);
  }
  const sprites=new Map();
  function sprite(key,paint){
    if(!sprites.has(key)){
      const c=surface(80,80);
      c.translate(40,40);
      paint(c);
      sprites.set(key,c.canvas);
    }
    return sprites.get(key);
  }
  let sky,skyZone;
  Z.scene=function(c,w,h,zone,time,low){
    if(!document.createElement)return;
    const scale=Math.min(1,1440/w,960/h);
    const width=Math.round(w*scale),height=Math.round(h*scale);
    if(!sky||zone!==skyZone||sky.width!==width||sky.height!==height){
      sky=backdrop(width,height,zone);
      skyZone=zone;
      sky.id='sky';
      sky.setAttribute('aria-hidden','true');
      const previous=document.getElementById('sky');
      if(previous)previous.replaceWith(sky);
      else c.canvas.before(sky);
    }
    c.clearRect(0,0,w,h);
    c.fillStyle='#ceeaff99';
    for(let i=1;i<=(low?38:125);i++){
      const layer=i%3+1;
      c.fillRect((i*7919.7)%w,(i*1219+time*layer*.49)%h,layer*.55,layer);
    }
  };
  Z.craft=craft;
  Z.drawShip=function(c,id,tint,w,h){
    if(!document.createElement)return;
    const hull=sprite(id+tint,layer=>craft(layer,id,tint));
    c.drawImage(hull,-w*.8,-h*.74,w*1.6,h*1.6);
  };
  Z.drawShots=function(c,bullets,low){
    if(!document.createElement)return;
    for(const b of bullets){
      const hostile=b.owner==='enemy';
      const color=hostile?'#ff455c':b.color;
      const shot=sprite(low?color+"lite":color,layer=>{
        if(!low)radial(layer,0,0,40,color,color+(color.length===4?'4':'44'),'#00000000');
        layer.fillStyle=color;
        layer.beginPath();
        layer.arc(0,0,14,0,tau);
        layer.fill();
        layer.fillStyle='#fffce8';
        layer.beginPath();
        layer.arc(0,0,8,0,tau);
        layer.fill();
      });
      const size=b.r*2.7;
      const length=hostile?size:size*(b.stretch||1.45);
      c.drawImage(shot,b.x-size,b.y-length,size*2,length*2);
    }
  };
})(globalThis.ZeroDrift);
