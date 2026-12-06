(()=>{
'use strict';
/* ═══════════════════════════════════════════════
   CANVAS SETUP
═══════════════════════════════════════════════ */
const canvas=document.getElementById('c');
const ctx=canvas.getContext('2d');
if(!ctx){document.getElementById('overlay').textContent='当前浏览器不支持 Canvas 2D，请更换浏览器。';return;}
let W,H;
function resize(){W=window.innerWidth;H=window.innerHeight;canvas.width=W;canvas.height=H;}
window.addEventListener('resize',()=>{resize();player.x=clamp(player.x,player.w/2,Math.max(player.w/2,W-player.w/2));player.y=clamp(player.y,player.h/2,Math.max(player.h/2,H-player.h/2));});
resize();

/* ═══════════════════════════════════════════════
   SEEDED RNG (for daily challenge)
═══════════════════════════════════════════════ */
let frameCount = 0;
let random=Math.random;
let dailyRunKey=null, dailyRunSeed=0;
function rnd(a,b){return a+random()*(b-a);}
function rndInt(a,b){return Math.floor(rnd(a,b+1));}
const visualRnd=(a,b)=>a+Math.random()*(b-a);
const visualInt=(a,b)=>Math.floor(visualRnd(a,b+1));

/* ═══════════════════════════════════════════════
   UTILITIES
═══════════════════════════════════════════════ */
const {clamp,dist,norm,fmt,readInt,readArray,createClock,createScheduler,createGrid,createRng}=ZeroDrift;
const LS=ZeroDrift.createStorage(()=>window.localStorage);
const clock=createClock(), scheduler=createScheduler();

function isLowPerf(){
  try{ return enemies.length>20 || bullets.length>180 || particles.length>120; }catch(e){return false;}
}

// === Spatial hash grid ===
const bulletGrid=createGrid(), enemyGrid=createGrid();
function clearGrids(){bulletGrid.clear();enemyGrid.clear();}
const insertBulletToGrid=b=>bulletGrid.insert(b);
const insertEnemyToGrid=e=>enemyGrid.insert(e);
const nearbyBullets=(x,y,rx,ry)=>bulletGrid.query(x,y,rx,ry);
const nearbyEnemies=(x,y,r)=>enemyGrid.query(x,y,r);

/* ═══════════════════════════════════════════════
   DIFFICULTY
═══════════════════════════════════════════════ */
const DIFFICULTY=ZeroDrift.config.DIFFICULTY;
let currentDiff='normal';
const diffDescText={easy:'🟢 简单：20点血量 · 敌人射速慢 · 适合新手练习',normal:'🔵 标准：10点血量 · 平衡的挑战体验',hard:'🔴 困难：6点血量 · 敌人射速快 · 高分挑战！'};
const diffDescEl=document.getElementById('diff-desc');
document.querySelectorAll('.diff-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.diff-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');currentDiff=btn.dataset.diff;
    diffDescEl.textContent=diffDescText[currentDiff];
    diffDescEl.style.color=DIFFICULTY[currentDiff].color;
  });
});

/* ═══════════════════════════════════════════════
   SHOP / PERSISTENT UPGRADES
═══════════════════════════════════════════════ */
let coins=readInt(LS.get('coins','0'));
const SHOP_ITEMS=ZeroDrift.config.SHOP_ITEMS;
function getUpgrade(id){const item=SHOP_ITEMS.find(i=>i.id===id);return item?readInt(LS.get('shop_'+id,'0'),item.max):0;}
function buyUpgrade(id){
  const item=SHOP_ITEMS.find(i=>i.id===id);if(!item)return;
  const cur=getUpgrade(id);if(cur>=item.max)return;
  const totalCost=item.cost*(cur+1);
  if(coins<totalCost)return;
  coins-=totalCost;LS.set('coins',coins);
  LS.set('shop_'+id,cur+1);
  buildShopUI();
}



/* ═══════════════════════════════════════════════
   ACHIEVEMENTS
═══════════════════════════════════════════════ */
const ACHIEVEMENTS=ZeroDrift.config.ACHIEVEMENTS;
let unlockedAch=new Set(readArray(LS.get('ach','[]')).filter(id=>ACHIEVEMENTS.some(a=>a.id===id)));
function checkAchievements(stats){
  for(const a of ACHIEVEMENTS){
    if(unlockedAch.has(a.id))continue;
    if(a.cond(stats)){
      unlockedAch.add(a.id);
      LS.set('ach',JSON.stringify([...unlockedAch]));
      showAchToast(a);
    }
  }
}
let achToastTimeout=null;
function showAchToast(a){
  const toast=document.getElementById('ach-toast');
  document.getElementById('ach-toast-name').textContent=a.icon+' '+a.name;
  document.getElementById('ach-toast-desc').textContent=a.desc;
  toast.style.opacity='1';
  clearTimeout(achToastTimeout);
  achToastTimeout=setTimeout(()=>toast.style.opacity='0',3500);
}

function getTodaySeed(){
  const d=new Date();
  return d.getFullYear()*10000+((d.getMonth()+1)*100)+d.getDate();
}
function getDailyKey(){return 'daily_'+getTodaySeed();}
let isDailyMode=false;

/* ═══════════════════════════════════════════════
   ULTIMATE SKILL (Kamehameha)
═══════════════════════════════════════════════ */
let ultCharge = 0;
const ULT_MAX = 200;
let ultActive = false;
let ultTimer = 0;
const ULT_DURATION = 180; // 3.0 seconds at 60fps

function addUltCharge(amt) {
  if(!ultActive && !player.dead) {
    ultCharge = Math.min(ULT_MAX, ultCharge + amt);
  }
}

function useUlt() {
  if(gameRunning&&!gamePaused&&ultCharge >= ULT_MAX && !ultActive && !player.dead) {
    ultCharge = 0;
    ultActive = true;
    ultTimer = ULT_DURATION;
    showPickupFlash('💥 终极等离子炮！');
    // Invincible during ultimate
    player.invincible = Math.max(player.invincible, ULT_DURATION);
  }
}

function updateUlt() {
  if(!ultActive) return;
  ultTimer--;
  if(ultTimer <= 0) {
    ultActive = false;
    return;
  }
  
  // Continuous beam collision detection
  const beamW = 80;
  const left = player.x - beamW/2;
  const right = player.x + beamW/2;
  
  // Damage basic enemies
  for(const e of enemies) {
    if(e.dead) continue;
    if(e.x + e.w/2 > left && e.x - e.w/2 < right && e.y < player.y) {
      e.hp -= 2; // High continuous damage (120 dps)
      e.flashTimer = 2;
      if(e.hp <= 0) {
        e.dead = true; addScore(e.score); stageKills++; stats.totalKills++; spawnPickup(e.x, e.y);
      }
    }
  }
  
  // Damage bosses
  if(bossObj && !bossObj.dead && bossObj.x + bossObj.w/2 > left && bossObj.x - bossObj.w/2 < right && bossObj.y < player.y) {
    bossObj.hp -= 0.9; bossObj.flashTimer = 2;
    if(bossObj.hp <= 0) killBoss(bossObj);
  }
  if(bossObj2 && !bossObj2.dead && bossObj2.x + bossObj2.w/2 > left && bossObj2.x - bossObj2.w/2 < right && bossObj2.y < player.y) {
    bossObj2.hp -= 0.9; bossObj2.flashTimer = 2;
    if(bossObj2.hp <= 0) killBoss(bossObj2);
  }
  
  // Evaporate enemy bullets
  for(let i=bullets.length-1; i>=0; i--) {
    const b = bullets[i];
    if(b.owner === 'enemy' && b.x > left - 10 && b.x < right + 10 && b.y < player.y) {
      bullets.splice(i, 1);
    }
  }
}

function drawUlt() {
  if(!ultActive) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  
  // Pulsating width
  const beamW = 90 + Math.sin(frameCount * 0.8) * 15;
  
  // Glow Gradient
  const grad = ctx.createLinearGradient(player.x - beamW/2, 0, player.x + beamW/2, 0);
  grad.addColorStop(0, 'rgba(0, 255, 255, 0)');
  grad.addColorStop(0.2, 'rgba(0, 200, 255, 0.8)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.8, 'rgba(0, 200, 255, 0.8)');
  grad.addColorStop(1, 'rgba(0, 255, 255, 0)');
  
  ctx.fillStyle = grad;
  ctx.fillRect(player.x - beamW/2, -50, beamW, player.y + 50); // Beam rect
  
  // Core bright beam
  ctx.fillStyle = '#fff';
  ctx.fillRect(player.x - beamW*0.15, -50, beamW*0.3, player.y + 50);
  
  // Energy explosion at base
  ctx.beginPath();
  ctx.arc(player.x, player.y, beamW*0.7, 0, Math.PI*2);
  ctx.fillStyle = 'rgba(0, 255, 255, 0.6)';
  ctx.fill();
  
  ctx.restore();
}

/* ═══════════════════════════════════════════════
   INPUT
═══════════════════════════════════════════════ */
const keys={};
function resetInput(){for(const k in keys)delete keys[k];for(const k in mobileKeys)mobileKeys[k]=false;touchDragging=false;touchId=null;mouseOnCanvas=false;chargeActive=false;chargeTimer=0;document.querySelectorAll('.dpad-btn').forEach(el=>el.classList.remove('pressed'));}
window.addEventListener('blur',()=>{resetInput();clock.reset();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();if(gameRunning&&!gamePaused)togglePause();clock.reset();}});
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){ e.preventDefault(); if(!e.repeat)togglePause(); return; }
  if(!gameRunning||gamePaused||player.dead)return;
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(e.key.toLowerCase()))mouseOnCanvas=false;
  keys[e.key.toLowerCase()]=true;
  if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(e.key.toLowerCase()))e.preventDefault();
  if(!e.repeat&&(e.key.toLowerCase()==='q'||e.key.toLowerCase()==='e'))useBomb();
  if(!e.repeat&&e.key.toLowerCase()==='r')useUlt(); // Ultimate keybinding
});
window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;});

let mouseX=0,mouseY=0,mouseOnCanvas=false;
window.addEventListener('mousemove',e=>{
  if(gamePaused||!gameRunning)return;
  mouseX=e.clientX;
  mouseY=e.clientY;
  mouseOnCanvas=true;
});
window.addEventListener('mouseleave',()=>{mouseOnCanvas=false;});
canvas.addEventListener('contextmenu',e=>e.preventDefault());

canvas.addEventListener('mousedown', ()=>{ if(gameRunning&&!gamePaused) chargeActive=true; });
window.addEventListener('mouseup', ()=>{ if(chargeActive) releaseCharge(); chargeActive=false; });


let touchDragging=false;
let touchId=null;
canvas.addEventListener('touchstart',e=>{
  if(!gameRunning||gamePaused)return;
  if(touchDragging)return;
  const t=e.changedTouches[0];
  chargeActive=true;touchDragging=true;
  touchId=t.identifier;
  mouseX=t.clientX;
  mouseY=t.clientY;
  mouseOnCanvas=true;
  e.preventDefault();
},{passive:false});

canvas.addEventListener('touchmove',e=>{
  if(!gameRunning||gamePaused||!touchDragging)return;
  for(const t of e.changedTouches){
    if(t.identifier===touchId){
      mouseX=t.clientX;
      mouseY=t.clientY;
      mouseOnCanvas=true;
      break;
    }
  }
  e.preventDefault();
},{passive:false});

canvas.addEventListener('touchend',e=>{
  for(const t of e.changedTouches){
    if(t.identifier===touchId){
      if(chargeActive)releaseCharge();chargeActive=false;
      touchDragging=false;
      touchId=null;
      break;
    }
  }
  e.preventDefault();
},{passive:false});

/* ═══════════════════════════════════════════════
   WEAPON SYSTEM (with levels)
═══════════════════════════════════════════════ */
const SHIPS=ZeroDrift.config.SHIPS;
let activeSkinId = LS.get('activeSkin','default');
if(!Object.prototype.hasOwnProperty.call(SHIPS,activeSkinId)||(activeSkinId!=='default'&&!getUpgrade('ship_'+activeSkinId)))activeSkinId='default';
const WEAPONS=ZeroDrift.config.WEAPONS;
const WEAPON_KEYS=Object.keys(WEAPONS).filter(k=>k!=='normal');

/* ═══════════════════════════════════════════════
   STARS / NEBULAE
═══════════════════════════════════════════════ */
const stars=[];const nebulae=[];
function initStars(){stars.length=0;for(let l=0;l<3;l++){const count=80+l*60;for(let i=0;i<count;i++)stars.push({x:visualRnd(0,W),y:visualRnd(0,H),r:0.5+l*0.5,speed:0.3+l*0.5,opacity:0.3+l*0.3});}}
function updateStars(){for(const s of stars){s.y+=s.speed;if(s.y>H){s.y=-2;s.x=visualRnd(0,W);}}}
function drawStars(){
  ctx.save();
  ctx.fillStyle='#fff';
  for(const s of stars){ ctx.globalAlpha=s.opacity; ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,2*Math.PI);ctx.fill(); }
  ctx.restore();
}
function initNebulae(){nebulae.length=0;for(let i=0;i<5;i++)nebulae.push({x:visualRnd(0,W),y:visualRnd(0,H),r:visualRnd(80,180),hue:visualInt(160,320),speed:0.07+Math.random()*0.05,opacity:visualRnd(0.04,0.09)});}
function updateNebulae(){for(const n of nebulae){n.y+=n.speed;if(n.y-n.r>H){n.y=-n.r;n.x=visualRnd(0,W);n.hue=visualInt(160,320);}}}
function drawNebulae(){for(const n of nebulae){const g=ctx.createRadialGradient(n.x,n.y,0,n.x,n.y,n.r);g.addColorStop(0,`hsla(${n.hue},80%,60%,${n.opacity})`);g.addColorStop(1,'transparent');ctx.save();ctx.fillStyle=g;ctx.beginPath();ctx.arc(n.x,n.y,n.r,0,2*Math.PI);ctx.fill();ctx.restore();}}

/* ═══════════════════════════════════════════════
   OBSTACLES
═══════════════════════════════════════════════ */
const obstacles=[];
let obstacleTimer=0,obstacleWarningTimer=0;
const OBS_TYPES=['asteroid','lasergate','slowzone'];

function spawnObstacleWave(type){
  if(type==='asteroid'){
    const count=3+rndInt(0,3);
    for(let i=0;i<count;i++){
      obstacles.push({type:'asteroid',x:rnd(30,W-30),y:rnd(-200,-50),r:rnd(18,36),vx:(rnd(-1,1)),vy:rnd(1.5,3),rot:0,rotSpeed:rnd(-0.05,0.05),hp:3,maxHp:3,age:0,dead:false});
    }
  } else if(type==='lasergate'){
    const gx=rnd(100,W-100);const gw=rnd(60,120);
    obstacles.push({type:'lasergate',x:gx,y:-20,gw,vy:1.5,age:0,dead:false,activeTimer:0,phase:0,life:300});
  } else if(type==='slowzone'){
    obstacles.push({type:'slowzone',x:rnd(60,W-60),y:-80,r:70,vy:0.8,age:0,dead:false,life:400});
  }
}

function updateObstacles(){
  obstacleTimer--;
  if(obstacleTimer<=0&&!bossMode){
    const interval=Math.max(400,900-level*40);
    obstacleTimer=interval;
    const type=OBS_TYPES[rndInt(0,OBS_TYPES.length-1)];
    obstacleWarningTimer=80;
    document.getElementById('obs-warning').textContent=
      type==='asteroid'?'⚠ 陨石带来袭！':type==='lasergate'?'⚠ 激光门出现！':'⚠ 减速区域！';
    scheduler.after(90,()=>spawnObstacleWave(type));
  }
  if(obstacleWarningTimer>0){
    obstacleWarningTimer--;
    document.getElementById('obs-warning').style.opacity=obstacleWarningTimer>0?'1':'0';
  }
  for(let i=obstacles.length-1;i>=0;i--){
    const o=obstacles[i];
    if(o.dead){obstacles.splice(i,1);continue;}
    o.age++;o.y+=o.vy||0;
    if(o.type==='asteroid'){o.x+=o.vx;o.rot+=o.rotSpeed;if(o.x<o.r||o.x>W-o.r)o.vx*=-1;if(o.y>H+80)o.dead=true;}
    else if(o.type==='lasergate'){o.activeTimer++;if(o.life--<=0)o.dead=true;if(o.y>H+40)o.dead=true;}
    else if(o.type==='slowzone'){if(o.life--<=0)o.dead=true;if(o.y>H+100)o.dead=true;}
  }
  if(!player.dead){
    for(const o of obstacles){
      if(o.dead)continue;
      if(o.type==='asteroid'){
        if(Math.hypot(o.x-player.x,o.y-player.y)<o.r+12){hitPlayer();}
      } else if(o.type==='lasergate'&&o.activeTimer%60<20){
        const gLeft=o.x-o.gw/2,gRight=o.x+o.gw/2;
        if(player.y>o.y-10&&player.y<o.y+30&&player.x>gLeft-8&&player.x<gRight+8)hitPlayer();
      } else if(o.type==='slowzone'){
        if(Math.hypot(o.x-player.x,o.y-player.y)<o.r)player._slowed=true;
      }
    }
  }
}

function drawObstacles(){
  for(const o of obstacles){
    if(o.dead)continue;
    ctx.save();
    if(o.type==='asteroid'){
      ctx.translate(o.x,o.y);ctx.rotate(o.rot);
      ctx.shadowColor='#a86';ctx.shadowBlur=12;
      ctx.fillStyle=`rgb(${100+o.hp*30},${80+o.hp*20},60)`;
      ctx.beginPath();
      const pts=7;for(let i=0;i<pts;i++){const a=i/pts*Math.PI*2;const r2=o.r*(0.75+0.25*Math.sin(i*2.3));ctx.lineTo(Math.cos(a)*r2,Math.sin(a)*r2);}
      ctx.closePath();ctx.fill();
      ctx.strokeStyle='#c9a';ctx.lineWidth=1;ctx.stroke();
      if(o.maxHp>1){ctx.fillStyle='rgba(0,0,0,0.5)';ctx.fillRect(-o.r,-o.r-6,o.r*2,3);ctx.fillStyle='#4f4';ctx.fillRect(-o.r,-o.r-6,o.r*2*(o.hp/o.maxHp),3);}
    } else if(o.type==='lasergate'){
      const active=o.activeTimer%60<20;
      const gLeft=o.x-o.gw/2,gRight=o.x+o.gw/2;
      ctx.strokeStyle=active?'#f44':'#844';ctx.lineWidth=active?4:2;
      ctx.shadowColor=active?'#f44':'#422';ctx.shadowBlur=active?20:8;
      ctx.beginPath();ctx.moveTo(gLeft,o.y);ctx.lineTo(gRight,o.y);ctx.stroke();
      ctx.strokeStyle='#a44';ctx.lineWidth=8;
      ctx.beginPath();ctx.moveTo(gLeft,o.y-30);ctx.lineTo(gLeft,o.y+30);ctx.stroke();
      ctx.beginPath();ctx.moveTo(gRight,o.y-30);ctx.lineTo(gRight,o.y+30);ctx.stroke();
    } else if(o.type==='slowzone'){
      const g=ctx.createRadialGradient(o.x,o.y,0,o.x,o.y,o.r);
      g.addColorStop(0,'rgba(100,200,255,0.12)');g.addColorStop(1,'transparent');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,2*Math.PI);ctx.fill();
      ctx.strokeStyle='rgba(100,200,255,0.3)';ctx.lineWidth=1;ctx.setLineDash([8,8]);
      ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,2*Math.PI);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle='rgba(100,200,255,0.6)';ctx.font='11px Share Tech Mono';ctx.textAlign='center';
      ctx.fillText('SLOW',o.x,o.y+4);
    }
    ctx.restore();
  }
}

function checkBulletObstacle(){
  for(let bi=bullets.length-1;bi>=0;bi--){
    const b=bullets[bi];if(b.owner!=='player')continue;
    for(const o of obstacles){
      if(o.dead||o.type!=='asteroid')continue;
      if(Math.hypot(o.x-b.x,o.y-b.y)<o.r+b.r){
        o.hp--;o.flashTimer=5;
        if(o.hp<=0){o.dead=true;addScore(8);} 
        bullets.splice(bi,1);break;
      }
    }
  }
}

/* ═══════════════════════════════════════════════
   PLAYER
═══════════════════════════════════════════════ */
let MAX_HP=5;
let levelTransitioning=false;
const player={x:0,y:0,w:28,h:36,speed:5,hp:MAX_HP,weapon:'normal',weaponLevel:1,weaponTimer:0,shootCooldown:0,invincible:0,thrusterPhase:0,dead:false,shield:false,bombs:3,_slowed:false,wingmen:[]};

function drawPlayer(){
  if(player.dead)return;
  if(player.invincible>0&&Math.floor(player.invincible/4)%2===0)return;
  const {x,y,w,h}=player;ctx.save();ctx.translate(x,y);
  const fl=10+8*Math.abs(Math.sin(player.thrusterPhase));const fl2=6+5*Math.abs(Math.sin(player.thrusterPhase+1));
  const tg=ctx.createLinearGradient(0,h/2,0,h/2+fl);tg.addColorStop(0,'rgba(0,200,255,0.9)');tg.addColorStop(0.5,'rgba(255,150,0,0.7)');tg.addColorStop(1,'transparent');
  ctx.fillStyle=tg;ctx.beginPath();ctx.moveTo(-6,h/2);ctx.lineTo(6,h/2);ctx.lineTo(2,h/2+fl);ctx.lineTo(-2,h/2+fl);ctx.closePath();ctx.fill();
  const tg2=ctx.createLinearGradient(0,h/2-4,0,h/2+fl2);tg2.addColorStop(0,'rgba(100,200,255,0.8)');tg2.addColorStop(1,'transparent');
  ctx.fillStyle=tg2;ctx.beginPath();ctx.moveTo(-w/2+4,h/2-4);ctx.lineTo(-w/2+10,h/2-4);ctx.lineTo(-w/2+8,h/2+fl2);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(w/2-4,h/2-4);ctx.lineTo(w/2-10,h/2-4);ctx.lineTo(w/2-8,h/2+fl2);ctx.closePath();ctx.fill();
  const ship=SHIPS[activeSkinId]||SHIPS.default;
  ctx.shadowColor=ship.color; ctx.shadowBlur=20; ctx.fillStyle=ship.color;
  ctx.beginPath();ctx.moveTo(0,-h/2);ctx.lineTo(w/2,h/2);ctx.lineTo(0,h/4);ctx.lineTo(-w/2,h/2);ctx.closePath();ctx.fill();
  ctx.fillStyle=ship.wingColor;ctx.beginPath();ctx.moveTo(-w/2,h/4);ctx.lineTo(-w*0.8,h/2);ctx.lineTo(-w/2,h/2);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(w/2,h/4);ctx.lineTo(w*0.8,h/2);ctx.lineTo(w/2,h/2);ctx.closePath();ctx.fill();
  ctx.fillStyle='rgba(0,255,255,0.4)';ctx.beginPath();ctx.ellipse(0,-h/8,6,8,0,0,2*Math.PI);ctx.fill();
  ctx.strokeStyle='rgba(0,255,255,0.8)';ctx.lineWidth=1;ctx.stroke();
  const wc=WEAPONS[player.weapon].color;ctx.shadowColor=wc;ctx.shadowBlur=12+player.weaponLevel*4;ctx.strokeStyle=wc;ctx.lineWidth=1+player.weaponLevel*0.4;
  ctx.beginPath();ctx.moveTo(0,-h/2);ctx.lineTo(w/2,h/2);ctx.lineTo(0,h/4);ctx.lineTo(-w/2,h/2);ctx.closePath();ctx.stroke();
  if(player.shield){
    ctx.shadowColor='#4ff';ctx.shadowBlur=25;ctx.strokeStyle='rgba(80,255,255,0.6)';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.arc(0,0,h*0.7,0,2*Math.PI);ctx.stroke();
    ctx.strokeStyle='rgba(80,255,255,0.2)';ctx.lineWidth=6;ctx.stroke();
  }
  ctx.restore();
  for(const wm of player.wingmen){
    ctx.save(); ctx.translate(wm.x, wm.y);
    const ww=20,wh=26;
    const wmFlame=6+4*Math.abs(Math.sin(player.thrusterPhase+1.5));
    const wmTg=ctx.createLinearGradient(0,wh/2,0,wh/2+wmFlame);
    wmTg.addColorStop(0,'rgba(0,200,255,0.8)');wmTg.addColorStop(1,'transparent');
    ctx.fillStyle=wmTg;ctx.beginPath();ctx.moveTo(-4,wh/2);ctx.lineTo(4,wh/2);ctx.lineTo(1,wh/2+wmFlame);ctx.lineTo(-1,wh/2+wmFlame);ctx.closePath();ctx.fill();
    ctx.shadowColor='#08f';ctx.shadowBlur=14;ctx.fillStyle='#08f';
    ctx.beginPath();ctx.moveTo(0,-wh/2);ctx.lineTo(ww/2,wh/2);ctx.lineTo(0,wh/4);ctx.lineTo(-ww/2,wh/2);ctx.closePath();ctx.fill();
    ctx.fillStyle='#046';
    ctx.beginPath();ctx.moveTo(-ww/2,wh/4);ctx.lineTo(-ww*0.8,wh/2);ctx.lineTo(-ww/2,wh/2);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(ww/2,wh/4);ctx.lineTo(ww*0.8,wh/2);ctx.lineTo(ww/2,wh/2);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(100,200,255,0.5)';ctx.beginPath();ctx.ellipse(0,-wh/8,4,5,0,0,2*Math.PI);ctx.fill();
    ctx.strokeStyle='rgba(0,200,255,0.9)';ctx.lineWidth=1;ctx.shadowBlur=8;
    ctx.beginPath();ctx.moveTo(0,-wh/2);ctx.lineTo(ww/2,wh/2);ctx.lineTo(0,wh/4);ctx.lineTo(-ww/2,wh/2);ctx.closePath();ctx.stroke();
    ctx.restore();
  }
}

/* ═══════════════════════════════════════════════
   BULLETS
═══════════════════════════════════════════════ */
const bullets=[];
function spawnBullet(x,y,vx,vy,type='normal',owner='player'){
  if(bullets.length >= 350) return;
  const lv=owner==='player'?player.weaponLevel:1;
  const cfg={
    normal:{r:4+lv,color:'#0ff',glow:'#0ff',dmg:lv,life:120},
    spread:{r:3+lv,color:'#0f8',glow:'#0f8',dmg:1,life:90},
    laser:{r:2+lv,color:'#ff0',glow:'#ff0',dmg:lv,life:160,stretch:2+lv},
    homing:{r:4+lv,color:'#f80',glow:'#f80',dmg:1,life:160+lv*20,homing:true},
    flame:{r:5+lv,color:'#f60',glow:'#f40',dmg:1,life:55+lv*10,grow:true},
    triple:{r:4+lv,color:'#c0f',glow:'#a0f',dmg:lv,life:110},
    wave:{r:3+lv,color:'#08f',glow:'#08f',dmg:1,life:100+lv*15,wave:true},
    enemy:{r:5,color:'#f44',glow:'#f22',dmg:1,life:130},
    boss:{r:7,color:'#f0a',glow:'#f0f',dmg:2,life:150},
  }[type]||{r:5,color:'#fff',glow:'#fff',dmg:1,life:100};
  bullets.push({x,y,vx,vy,type,owner,...cfg,age:0,hp:1});
}

function updateBullets(){
  for(let i=bullets.length-1;i>=0;i--){
    const b=bullets[i];
    if(b.hp<=0){b._dead=true;continue;}
    if(b.homing&&b.owner==='player'){
      let nearest=null,nd=Infinity;
      const sense=200+player.weaponLevel*60;
      const tgts=nearbyEnemies(b.x,b.y,sense).filter(e=>!e.dead);
      if(bossObj&&!bossObj.dead&&bossObj.arrived)tgts.push(bossObj);
      if(bossObj2&&!bossObj2.dead&&bossObj2.arrived)tgts.push(bossObj2);
      for(const e of tgts){const d=Math.hypot(b.x-e.x,b.y-e.y);if(d<nd){nd=d;nearest=e;}}
      if(nearest&&nd<sense){
        const n={x:(nearest.x-b.x)/Math.max(1,Math.hypot(nearest.x-b.x,nearest.y-b.y)),y:(nearest.y-b.y)/Math.max(1,Math.hypot(nearest.x-b.x,nearest.y-b.y))};
        const turnSpeed=0.05+player.weaponLevel*0.02;
        b.vx+=(n.x*0.8-b.vx)*turnSpeed;b.vy+=(n.y*0.8-b.vy)*turnSpeed;
        const sp=Math.hypot(b.vx,b.vy);const maxSp=12+player.weaponLevel*2; if(sp>maxSp){b.vx=b.vx/sp*maxSp;b.vy=b.vy/sp*maxSp;}
      }
    }
    if(b.wave) b.x+=Math.sin(b.age*0.3)*2;
    if(b.grow) b.r=Math.min(b.r+0.15,14+player.weaponLevel*2);
    b.x+=b.vx;b.y+=b.vy;b.age++;
    if(b.age>b.life||b.x<-20||b.x>W+20||b.y<-20||b.y>H+20)b._dead=true;
  }

  for(let i=bullets.length-1;i>=0;i--)if(bullets[i]._dead||bullets[i].hp<=0)bullets.splice(i,1);
  bulletGrid.clear();
  for(const b of bullets) insertBulletToGrid(b);

  for(let i=bullets.length-1;i>=0;i--){
    const pb=bullets[i]; if(!pb||pb.hp<=0||pb.owner!=='player')continue;
    const nearby = nearbyBullets(pb.x,pb.y);
    for(const eb of nearby){ if(!eb||eb.owner!=='enemy')continue; if(eb.hp<=0)continue; if(Math.hypot(pb.x-eb.x,pb.y-eb.y)<pb.r+eb.r){ pb.hp--; eb.hp--; if(pb.hp<=0)break; }}
  }
  for(let i=bullets.length-1;i>=0;i--){ if(bullets[i].hp<=0)bullets.splice(i,1); }


}

function drawBullets(){
  const low=isLowPerf();
  for(const b of bullets){
    ctx.save();
    const skinCol = b.color;
    if(low){
      ctx.fillStyle=skinCol;ctx.beginPath();ctx.arc(b.x,b.y,Math.max(1,b.r),0,2*Math.PI);ctx.fill();
    } else {
      ctx.shadowColor=b.glow;ctx.shadowBlur=14;ctx.fillStyle=skinCol;
      if(b.stretch&&b.stretch>1){ctx.translate(b.x,b.y);const ang=Math.atan2(b.vy,b.vx);ctx.rotate(ang);ctx.beginPath();ctx.ellipse(0,0,b.r*b.stretch,b.r,0,0,2*Math.PI);ctx.fill();}
      else{ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,2*Math.PI);ctx.fill();}
    }
    ctx.restore();
  }
}

/* ═══════════════════════════════════════════════
   ENEMIES (including Elite types)
═══════════════════════════════════════════════ */
const enemies=[];
const BASE_ENEMY_TYPES=ZeroDrift.config.BASE_ENEMY_TYPES;
const ELITE_VARIANTS=ZeroDrift.config.ELITE_VARIANTS;
let bossObj=null;
let bossObj2=null;

function spawnEnemy(levelMult=1){
  if(enemies.length >= 24) return;
  const typeIdx=rndInt(0,Math.min(BASE_ENEMY_TYPES.length-1,Math.floor(levelMult)+1));
  const t={...BASE_ENEMY_TYPES[typeIdx]};
  const x=rnd(t.w+10,W-t.w-10);
  const pattern=rndInt(0,3);
  const eliteChance=Math.min(0.3,0.05+level*0.04);
  const isElite=random()<eliteChance;
  let eliteData={};
  if(isElite){
    const ev=ELITE_VARIANTS[rndInt(0,ELITE_VARIANTS.length-1)];
    eliteData={elite:true,eliteType:ev.eliteType,shieldHp:ev.shieldHp||0,label:ev.label};
    t.hp=Math.ceil(t.hp*ev.hpMult);t.score=Math.ceil(t.score*ev.scoreMult);t.color=ev.color;
    if(ev.isBounty){ t.score = 0; eliteData.isBounty = true; eliteData.bountyCoins = rndInt(8,20); }
  }
  const diff=DIFFICULTY[currentDiff];
  enemies.push({...t,maxHp:t.hp,x,y:-t.h-10,vx:(random()-0.5)*1.5,vy:t.speed*(0.8+random()*0.4),pattern,phaseTimer:0,alive:true,dead:false,
    shootTimer:rndInt(diff.enemyShootMin,diff.enemyShootMax),glowPhase:Math.random()*Math.PI*2,flashTimer:0,...eliteData});
}

function spawnBoss(lvl){
  const diff=DIFFICULTY[currentDiff];
  const isFinal = !endlessMode && lvl >= 15;
  const isDual = lvl >= 11 && !isFinal;
  let def1, def2=null;
  if(isFinal){
    def1 = { name:'阿波罗·太阳神☀️', color:'#fff', w:120, h:120, atkMode:'amalgam' };
  } else if(isDual){
    const pool = [...BOSS_DEFS];
    const i1 = rndInt(0, pool.length-1);
    def1 = pool[i1];
    pool.splice(i1,1);
    const i2 = rndInt(0, pool.length-1);
    def2 = pool[i2];
  } else {
    def1 = getBossDef(lvl);
  }
  let hp1=diff.bossBaseHP+lvl*diff.bossHPPerLevel+(endlessMode?lvl*30:0);
  if(isFinal) hp1 = Math.floor(hp1 * 3.5);
  bossObj={
    x: isDual ? W*0.33 : W/2, y:-80, w:def1.w,h:def1.h, hp:hp1, maxHp:hp1, alive:true, dead:false,
    vx:1.5, vy:0, phase:0, phaseTimer:0, shootTimer:60, glowPhase:0, flashTimer:0,
    arrived:false, targetY:100, def:def1, atkMode:def1.atkMode, laserAngle:0, swarmTimer:0, dashTimer:0, label:def1.name,
    // 新增：预警激光系统
    warnLasers: [],      // 预警中的激光列表
    activeLasers: [],    // 激活中的激光列表
    laserCooldown: 120,  // 激光发射冷却
  };
  document.getElementById('boss-label').textContent=`⚡ ${def1.name} ⚡`;
  const bossBar2El=document.getElementById('boss-bar2');
  const bossLabel2El=document.getElementById('boss-label2');
  if(isDual && def2){
    const hp2=Math.round(hp1*0.85);
    bossObj2={
      x:W*0.67, y:-80, w:def2.w,h:def2.h, hp:hp2, maxHp:hp2, alive:true, dead:false,
      vx:-1.5, vy:0, phase:0, phaseTimer:0, shootTimer:90, glowPhase:0, flashTimer:0,
      arrived:false, targetY:100, def:def2, atkMode:def2.atkMode, laserAngle:0, swarmTimer:0, dashTimer:0, label:def2.name,
        // 新增：预警激光系统
        warnLasers: [],
        activeLasers: [],
        laserCooldown: 120,
    };
    if(bossLabel2El) bossLabel2El.textContent=`⚡ ${def2.name} ⚡`;
    if(bossBar2El) bossBar2El.style.display='block';
  } else {
    bossObj2=null;
    if(bossBar2El) bossBar2El.style.display='none';
  }
}

const BOSS_DEFS = [
  { name:'碎甲机', color:'#f0f', w:80, h:70, atkMode:'original' },
  { name:'十字炮台', color:'#f80', w:70, h:70, atkMode:'cross' },
  { name:'混沌核心', color:'#f44', w:90, h:90, atkMode:'chaos' },
  { name:'激光镜', color:'#ff0', w:75, h:75, atkMode:'rotlaser' },
  { name:'蜂巢母舰', color:'#4f4', w:100, h:80, atkMode:'swarm' },
];

function getBossDef(lvl){
  if (lvl <= 2) return BOSS_DEFS[0];
  if (lvl <= 4) return BOSS_DEFS[1];
  if (lvl <= 6) return BOSS_DEFS[2];
  if (lvl <= 8) return BOSS_DEFS[3];
  return BOSS_DEFS[4];
}

function updateEnemies(){
  for(let i=enemies.length-1;i>=0;i--){
    const e=enemies[i];if(e.dead){enemies.splice(i,1);continue;}
    e.phaseTimer++;e.glowPhase+=0.05;if(e.flashTimer>0)e.flashTimer--;
    if(e.pattern===0){e.x+=e.vx;e.y+=e.vy;}
    else if(e.pattern===1){e.x+=Math.sin(e.phaseTimer*0.04)*2.5+e.vx;e.y+=e.vy;}
    else if(e.pattern===2){if(e.phaseTimer%80===0)e.vx=-e.vx;e.x+=e.vx*2;e.y+=e.vy;}
    else{if(e.y<H*0.3){const n=norm(e,player);e.vx+=n.x*0.05;e.vy=Math.max(e.vy,0.5);}e.x+=e.vx;e.y+=e.vy;}
    if(e.eliteType==='teleporter'&&e.phaseTimer%120===0&&e.phaseTimer>0){ e.x=rnd(e.w,W-e.w);e.y=rnd(50,H*0.5);} 
    e.vx=clamp(e.vx,-4,4);if(e.x<e.w/2||e.x>W-e.w/2)e.vx*=-1;
    const diff=DIFFICULTY[currentDiff];
    if(e.type!=='scout'){
      e.shootTimer--;
      if(e.shootTimer<=0){
        e.shootTimer=rndInt(diff.enemyShootMin,diff.enemyShootMax);
        const ang=Math.atan2(player.y-e.y,player.x-e.x);
        spawnBullet(e.x,e.y+e.h/2,Math.cos(ang)*diff.enemyBulletSpeed,Math.sin(ang)*diff.enemyBulletSpeed,'enemy','enemy');
        if(e.type==='heavy'||e.elite){for(let a=-0.35;a<=0.35;a+=0.175)spawnBullet(e.x,e.y+e.h/2,Math.cos(ang+a)*diff.enemyBulletSpeed,Math.sin(ang+a)*diff.enemyBulletSpeed,'enemy','enemy');}
      }
    }
    if(e.y>H+60){enemies.splice(i,1);}
  }
  enemyGrid.clear();
  for(const e of enemies) insertEnemyToGrid(e);
}

function drawEnemy(e){
  if(e.dead)return;ctx.save();ctx.translate(e.x,e.y);
  const flash=e.flashTimer>0;
  ctx.shadowColor=flash?'#fff':e.color;ctx.shadowBlur=flash?30:(10+5*Math.sin(e.glowPhase));
  const col=flash?'#fff':e.color;
  if(e.shape==='fighter'){ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(0,e.h/2);ctx.lineTo(e.w/2,-e.h/4);ctx.lineTo(0,-e.h/2);ctx.lineTo(-e.w/2,-e.h/4);ctx.closePath();ctx.fill();ctx.fillStyle='rgba(255,100,100,0.4)';ctx.beginPath();ctx.arc(0,0,5,0,2*Math.PI);ctx.fill();}
  else if(e.shape==='bomber'){ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(0,e.h/2);ctx.lineTo(e.w/2,0);ctx.lineTo(e.w/2*0.6,-e.h/2);ctx.lineTo(-e.w/2*0.6,-e.h/2);ctx.lineTo(-e.w/2,0);ctx.closePath();ctx.fill();ctx.fillStyle='rgba(0,0,0,0.4)';ctx.beginPath();ctx.arc(0,-4,7,0,2*Math.PI);ctx.fill();}
  else if(e.shape==='scout'){ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(0,e.h/2);ctx.lineTo(e.w/2,-e.h/2);ctx.lineTo(-e.w/2,-e.h/2);ctx.closePath();ctx.fill();}
  else if(e.shape==='heavy'){ctx.fillStyle=col;ctx.beginPath();try{ctx.roundRect(-e.w/2,-e.h/2,e.w,e.h,6);}catch(er){ctx.rect(-e.w/2,-e.h/2,e.w,e.h);}ctx.fill();ctx.fillStyle='rgba(255,255,0,0.3)';for(let i=-1;i<=1;i++)ctx.fillRect(i*8-3,-e.h/2+4,6,10);}
  if(e.elite){ctx.font='12px serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(e.label||'★',0,-e.h/2-10);}
  if(e.eliteType==='shielded'&&e.shieldHp>0){ctx.strokeStyle='rgba(140,140,255,0.7)';ctx.lineWidth=3;ctx.shadowColor='#88f';ctx.shadowBlur=10;ctx.beginPath();ctx.arc(0,0,Math.max(e.w,e.h)*0.7,0,2*Math.PI);ctx.stroke();}
  if(e.maxHp>1){const bw=e.w;const pct=e.hp/e.maxHp;ctx.fillStyle='rgba(0,0,0,0.5)';ctx.fillRect(-bw/2,e.h/2+4,bw,4);ctx.fillStyle=pct>0.5?'#4f4':pct>0.25?'#ff4':'#f44';ctx.fillRect(-bw/2,e.h/2+4,bw*pct,4);}
  ctx.restore();
}

function updateBoss(){
  _updateSingleBoss(bossObj);
  _updateSingleBoss(bossObj2);
}
function _updateSingleBoss(b){
  if(!b||b.dead)return;b.glowPhase+=0.05;if(b.flashTimer>0)b.flashTimer--;b.phaseTimer++;
  if(!b.arrived){b.y+=2;if(b.y>=b.targetY)b.arrived=true;return;}
  const hpPct=b.hp/b.maxHp;
  if(b.phase===0&&hpPct<0.6)b.phase=1;else if(b.phase===1&&hpPct<0.3)b.phase=2;
  const speedMult=1+b.phase*0.3+(endlessMode?level*0.05:0);
  b.x+=b.vx*speedMult;if(b.x<b.w/2+20||b.x>W-b.w/2-20)b.vx*=-1;
  if(b.phase>=1)b.y=b.targetY+Math.sin(b.phaseTimer*0.02)*30;

  const diff=DIFFICULTY[currentDiff];
  b.shootTimer--;

  if(b.atkMode==='rotlaser'){
    const rotSpeed = b.phase===2 ? 3.5 : (b.phase===1 ? 2.5 : 1.8);
    b.laserAngle = (b.laserAngle+rotSpeed)%360;
    if(b.arrived){
      const playerAng = Math.atan2(player.y-b.y, player.x-b.x) * 180/Math.PI;
      const laserCount = b.phase>=2 ? 4 : 2;
      for(let k=0;k<laserCount;k++){
        const laserDir = (b.laserAngle + k*(360/laserCount)) % 360;
        let diff_ang = Math.abs(playerAng - laserDir) % 360;
        if(diff_ang > 180) diff_ang = 360-diff_ang;
        const playerDist = Math.hypot(player.x-b.x, player.y-b.y);
        if(diff_ang < 6 && playerDist < 400 && playerDist > 20){ hitPlayer(); }
      }
    }
  }

  if(b.atkMode==='swarm'){
    b.swarmTimer++;
    const spawnInterval = b.phase===2 ? 60 : (b.phase===1 ? 90 : 130);
    if(b.swarmTimer >= spawnInterval){
      b.swarmTimer=0;
      const count = b.phase+1;
      for(let i=0;i<count;i++) spawnEnemy(level*0.5);
    }
  }

  if(b.atkMode==='chaos' && b.phase>=1){
    b.dashTimer++;
    const dashInterval = b.phase===2 ? 60 : 100;
    if(b.dashTimer >= dashInterval){
      b.dashTimer=0;
      b.x = clamp(player.x + rnd(-150,150), b.w/2+20, W-b.w/2-20);
      b.y = clamp(player.y + rnd(-40,50), b.h/2+20, H*0.55);
      b.flashTimer=10;
      if(b.phase===2) b.vx = (random()>0.5?1:-1)*(1.5+random()*2);
    }
  }

  if(b.atkMode==='amalgam'){
        // === 新版：预警蓄力激光系统 ===
        if(!b.warnLasers) b.warnLasers=[];
        if(!b.activeLasers) b.activeLasers=[];
        if(b.laserCooldown===undefined) b.laserCooldown=120;

        // 更新预警激光（红色预警线）
        for(let i=b.warnLasers.length-1;i>=0;i--){
          const wl=b.warnLasers[i];
          wl.timer--;
          if(wl.timer<=0){
            // 预警结束 -> 激活激光
            b.activeLasers.push({
              angle: wl.angle,
              timer: b.phase>=2 ? 30 : 22, // 激光存在帧数（约0.4秒）
              sweepRange: b.phase>=2 ? 0.25 : 0.12, // 扫描角度范围（弧度）
              sweepDir: random()<0.5?1:-1,
            });
            b.warnLasers.splice(i,1);
          }
        }

        // 更新激活激光（真正打击 + 扇形扫描）
        for(let i=b.activeLasers.length-1;i>=0;i--){
          const al=b.activeLasers[i];
          al.timer--;
          // 激光扫描
          al.angle += al.sweepDir * (al.sweepRange / (b.phase>=2?30:22));
          // 碰撞检测（只在激活期间）
          if(b.arrived){
            const playerAng = Math.atan2(player.y-b.y, player.x-b.x);
            let diff_ang = Math.abs(playerAng - al.angle);
            if(diff_ang > Math.PI) diff_ang = Math.PI*2 - diff_ang;
            const playerDist = Math.hypot(player.x-b.x, player.y-b.y);
            if(diff_ang < 0.09 && playerDist < 600 && playerDist > 20) hitPlayer();
          }
          if(al.timer<=0) b.activeLasers.splice(i,1);
        }

        // 发射新预警激光
        if(b.arrived){
          b.laserCooldown--;
          if(b.laserCooldown<=0){
            // 冷却时间：phase越高越短
            const cooldownBase = b.phase===2 ? 90 : b.phase===1 ? 130 : 180;
            b.laserCooldown = cooldownBase + rndInt(-20,20);
            // 激光数量
            const laserCount = b.phase>=2 ? 4 : b.phase>=1 ? 2 : 1;
            const warnDuration = b.phase===2 ? 40 : b.phase===1 ? 55 : 70; // 预警帧数
            for(let k=0;k<laserCount;k++){
              // 锁定玩家角度 + 轻微偏移
              const baseAng = Math.atan2(player.y-b.y, player.x-b.x);
              const offset = (k-(laserCount-1)/2) * (b.phase>=2 ? 0.5 : 0.4);
              b.warnLasers.push({
                angle: baseAng + offset,
                timer: warnDuration,
              });
            }
          }
        }

        // 保留原有的召唤 / 子弹逻辑
        b.swarmTimer++;
        if(b.swarmTimer > (b.phase>=1?100:150)){ b.swarmTimer=0; spawnEnemy(level*0.8); if(b.phase>=2) spawnEnemy(level*0.8); }
        if(b.shootTimer<=0){
          b.shootTimer=Math.max(12, diff.bossShootBase - b.phase*15);
          const ang=Math.atan2(player.y-b.y,player.x-b.x);
          const spd=diff.enemyBulletSpeed;
          const roll=random();
          if(roll<0.33){
            const arms=8+b.phase*2;
            for(let k=0;k<arms;k++){
              const ca=b.phaseTimer*0.05 + k*(Math.PI*2/arms);
              spawnBullet(b.x,b.y,Math.cos(ca)*(spd+1.5),Math.sin(ca)*(spd+1.5),'boss','enemy');
            }
          } else if(roll<0.66){
            const count=5+b.phase*2;
            for(let i=0;i<count;i++) spawnBullet(b.x+(i-Math.floor(count/2))*15,b.y+b.h/2,Math.cos(ang+(i-Math.floor(count/2))*0.2)*(spd+1),Math.sin(ang+(i-Math.floor(count/2))*0.2)*(spd+1),'homing','enemy');
          } else {
            for(let a=0;a<Math.PI*2;a+=Math.PI/(5+b.phase)) spawnBullet(b.x,b.y,Math.cos(a)*spd,Math.sin(a)*spd,'enemy','enemy');
          }
          spawnBullet(b.x,b.y+b.h/2,Math.cos(ang)*spd*1.5,Math.sin(ang)*spd*1.5,'boss','enemy');
        }
  } else if(b.shootTimer<=0){
    const rate=Math.max(12,diff.bossShootBase-b.phase*diff.bossShootPhaseDec);
    b.shootTimer=rate;
    const ang=Math.atan2(player.y-b.y,player.x-b.x);
    const spd=diff.enemyBulletSpeed;

    if(b.atkMode==='original'){
      if(b.phase===0){
        spawnBullet(b.x,b.y+b.h/2,Math.cos(ang)*spd,Math.sin(ang)*spd,'homing','enemy');
      } else if(b.phase===1){
        spawnBullet(b.x,b.y+b.h/2,Math.cos(ang)*spd,Math.sin(ang)*spd,'homing','enemy');
        spawnBullet(b.x-20,b.y,Math.cos(ang-0.4)*spd,Math.sin(ang-0.4)*spd,'boss','enemy');
        spawnBullet(b.x+20,b.y,Math.cos(ang+0.4)*spd,Math.sin(ang+0.4)*spd,'boss','enemy');
      } else {
        for(let i=0;i<3;i++) spawnBullet(b.x+(i-1)*15,b.y+b.h/2,Math.cos(ang+(i-1)*0.25)*spd,Math.sin(ang+(i-1)*0.25)*spd,'homing','enemy');
        for(let a=0;a<Math.PI*2;a+=Math.PI/4) spawnBullet(b.x,b.y,Math.cos(a)*(spd*0.7),Math.sin(a)*(spd*0.7),'boss','enemy');
      }

    } else if(b.atkMode==='cross'){
      const rotOffset = (b.phaseTimer * (b.phase>=2 ? 3 : b.phase>=1 ? 2 : 1.2)) * Math.PI / 180;
      const arms = b.phase>=2 ? 8 : 4;
      for(let k=0;k<arms;k++){
        const ca = rotOffset + k*(Math.PI*2/arms);
        spawnBullet(b.x,b.y,Math.cos(ca)*(spd+0.8),Math.sin(ca)*(spd+0.8),'boss','enemy');
      }
      if(b.phase>=1){
        const arms2=6;
        for(let k=0;k<arms2;k++){
          const ca = -rotOffset*0.7 + k*(Math.PI*2/arms2);
          spawnBullet(b.x,b.y,Math.cos(ca)*(spd*0.5),Math.sin(ca)*(spd*0.5),'enemy','enemy');
        }
      }
      if(b.phase>=2){
        spawnBullet(b.x,b.y+b.h/2,Math.cos(ang)*spd*1.2,Math.sin(ang)*spd*1.2,'homing','enemy');
        spawnBullet(b.x,b.y+b.h/2,Math.cos(ang)*spd*1.2,Math.sin(ang)*spd*1.2,'homing','enemy');
      } else if(b.phase>=1){
        spawnBullet(b.x,b.y+b.h/2,Math.cos(ang)*spd,Math.sin(ang)*spd,'boss','enemy');
      }

    } else if(b.atkMode==='swarm'){
      const count = 5 + b.phase*2;
      for(let i=0;i<count;i++){
        const a = ang + (i-(count-1)/2)*0.2;
        spawnBullet(b.x,b.y+b.h/2,Math.cos(a)*(spd*0.7),Math.sin(a)*(spd*0.7),'enemy','enemy');
      }

    } else if(b.atkMode==='rotlaser'){
      if(b.phase>=1){
        for(let a=-0.3;a<=0.3;a+=0.3) spawnBullet(b.x,b.y+b.h/2,Math.cos(ang+a)*spd,Math.sin(ang+a)*spd,'boss','enemy');
      }

    } else if(b.atkMode==='chaos'){
      const roll = random();
      const extraSpd = 0.5 + b.phase*0.4;
      if(roll < 0.25){
        const bulletCount = 12 + b.phase*4;
        for(let a=0;a<Math.PI*2;a+=Math.PI*2/bulletCount) spawnBullet(b.x,b.y,Math.cos(a)*(spd+extraSpd),Math.sin(a)*(spd+extraSpd),'boss','enemy');
      } else if(roll < 0.5){
        b.laserAngle=(b.laserAngle+30)%360;
        const baseA = b.laserAngle*Math.PI/180;
        const spiralArms = 3+b.phase;
        for(let i=0;i<spiralArms;i++){
          const a=baseA+i*Math.PI*2/spiralArms;
          spawnBullet(b.x,b.y,Math.cos(a)*(spd+extraSpd),Math.sin(a)*(spd+extraSpd),'boss','enemy');
          spawnBullet(b.x,b.y,Math.cos(a+Math.PI)*(spd*0.7),Math.sin(a+Math.PI)*(spd*0.7),'enemy','enemy');
        }
      } else if(roll < 0.75){
        const fanCount = 5+b.phase*2;
        for(let i=0;i<fanCount;i++){
          const offset = (i-(fanCount-1)/2)*0.22;
          spawnBullet(b.x,b.y+b.h/2,Math.cos(ang+offset)*(spd+extraSpd+0.5),Math.sin(ang+offset)*(spd+extraSpd+0.5),'homing','enemy');
        }
      } else {
        for(let a=0;a<Math.PI*2;a+=Math.PI/3){
          spawnBullet(b.x,b.y,Math.cos(a)*spd,Math.sin(a)*spd,'boss','enemy');
          spawnBullet(b.x,b.y,Math.cos(a+Math.PI/6)*(spd*0.6),Math.sin(a+Math.PI/6)*(spd*0.6),'enemy','enemy');
        }
      }
      if(b.phase>=1){ spawnBullet(b.x,b.y+b.h/2,Math.cos(ang)*spd,Math.sin(ang)*spd,'homing','enemy'); }
      if(b.phase===2){
        spawnBullet(b.x,b.y,Math.cos(ang+Math.PI/2)*(spd+0.5),Math.sin(ang+Math.PI/2)*(spd+0.5),'boss','enemy');
        spawnBullet(b.x,b.y,Math.cos(ang-Math.PI/2)*(spd+0.5),Math.sin(ang-Math.PI/2)*(spd+0.5),'boss','enemy');
        spawnBullet(b.x,b.y,Math.cos(ang+Math.PI)*spd,Math.sin(ang+Math.PI)*spd,'boss','enemy');
      }
    }
  }
} 

function drawBoss(){
  _drawSingleBoss(bossObj);
  _drawSingleBoss(bossObj2);
}
function _drawSingleBoss(b){
  if(!b||b.dead)return;
  ctx.save(); ctx.translate(b.x,b.y);
  const flash=b.flashTimer>0;
  const hpPct=b.hp/b.maxHp;
  const col=flash?'#fff':hpPct>0.5?b.def.color:hpPct>0.25?'#f80':'#f44';
  ctx.shadowColor=flash?'#fff':b.def.color;
  ctx.shadowBlur=flash?40:(20+10*Math.sin(b.glowPhase));

  if(b.atkMode==='amalgam'){
        ctx.fillStyle='#333';
        ctx.beginPath();
        for(let i=0;i<8;i++){
            const a = i * Math.PI/4 + b.glowPhase*0.5;
            ctx.lineTo(Math.cos(a)*b.w/2, Math.sin(a)*b.h/2);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = `hsl(${(b.phaseTimer*2)%360}, 100%, 60%)`;
        ctx.lineWidth = 4; ctx.stroke();

        ctx.fillStyle='#f80';
        const offsets = [[-1,-1], [1,-1], [-1,1], [1,1]];
        for(let [ox, oy] of offsets){
            ctx.fillRect(ox*b.w/2.5 - 12, oy*b.h/2.5 - 12, 24, 24);
            ctx.fillStyle='#fff';
            ctx.beginPath(); ctx.arc(ox*b.w/2.5, oy*b.h/2.5, 6, 0, Math.PI*2); ctx.fill();
            ctx.fillStyle='#f80';
        }

        // 绘制预警激光（红色闪烁虚线）
        if(b.warnLasers && b.warnLasers.length>0){
          ctx.save();
          for(const wl of b.warnLasers){
            const pulse = 0.4 + 0.6*Math.abs(Math.sin(frameCount*0.2)); // 闪烁
            const warnProgress = 1 - wl.timer / (b.phase===2?40:b.phase===1?55:70);
            ctx.strokeStyle=`rgba(255,60,60,${pulse})`;
            ctx.lineWidth=3;
            ctx.shadowColor='#f00';ctx.shadowBlur=15;
            ctx.setLineDash([12,8]);
            ctx.beginPath();
            ctx.moveTo(0,0);
            ctx.lineTo(Math.cos(wl.angle)*700, Math.sin(wl.angle)*700);
            ctx.stroke();
            ctx.setLineDash([]);
            // 预警终点圆圈
            ctx.strokeStyle=`rgba(255,100,100,${pulse*0.8})`;
            ctx.lineWidth=2;ctx.shadowBlur=8;
            const tipX=Math.cos(wl.angle)*700, tipY=Math.sin(wl.angle)*700;
            ctx.beginPath();ctx.arc(tipX,tipY,12+warnProgress*8,0,Math.PI*2);ctx.stroke();
          }
          ctx.restore();
        }

        // 绘制激活激光（高亮实线）
        if(b.activeLasers && b.activeLasers.length>0){
          ctx.save();
          for(const al of b.activeLasers){
            const lifeRatio = al.timer / (b.phase>=2?30:22);
            const brightness = lifeRatio * (0.7+0.3*Math.sin(b.glowPhase*6));
            // 外层光晕
            ctx.strokeStyle=`rgba(255,120,255,${brightness*0.4})`;
            ctx.lineWidth=22; ctx.shadowColor='#f0f'; ctx.shadowBlur=0;
            ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(al.angle)*800,Math.sin(al.angle)*800);ctx.stroke();
            // 主激光
            ctx.strokeStyle=`rgba(255,30,255,${brightness})`;
            ctx.lineWidth=6; ctx.shadowColor='#f0f'; ctx.shadowBlur=30;
            ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(al.angle)*800,Math.sin(al.angle)*800);ctx.stroke();
            // 核心白线
            ctx.strokeStyle=`rgba(255,255,255,${brightness*0.9})`;
            ctx.lineWidth=2; ctx.shadowBlur=0;
            ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(al.angle)*800,Math.sin(al.angle)*800);ctx.stroke();
          }
          ctx.restore();
        }

        ctx.fillStyle='#4f4';
        ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle='#000'; ctx.lineWidth=3;
        ctx.beginPath(); ctx.moveTo(-10,-10); ctx.lineTo(10,10); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(10,-10); ctx.lineTo(-10,10); ctx.stroke();

        ctx.fillStyle='#f0f';
        ctx.beginPath(); ctx.moveTo(-b.w/2, 0); ctx.lineTo(-b.w/2 - 25, 15); ctx.lineTo(-b.w/2, 25); ctx.fill();
        ctx.beginPath(); ctx.moveTo(b.w/2, 0); ctx.lineTo(b.w/2 + 25, 15); ctx.lineTo(b.w/2, 25); ctx.fill();
  } else if(b.atkMode==='original'){
    ctx.fillStyle=col;
    ctx.beginPath();ctx.moveTo(0,-b.h/2);ctx.lineTo(b.w/2,0);ctx.lineTo(b.w/2*0.7,b.h/2);ctx.lineTo(-b.w/2*0.7,b.h/2);ctx.lineTo(-b.w/2,0);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(255,0,200,0.6)';ctx.fillRect(-b.w/2-15,-5,15,8);ctx.fillRect(b.w/2,-5,15,8);
    const cg=0.5+0.5*Math.sin(b.glowPhase*2);ctx.fillStyle=`rgba(255,${Math.floor(cg*200)},255,0.8)`;ctx.beginPath();ctx.arc(0,0,12,0,2*Math.PI);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,0.5)';ctx.beginPath();ctx.ellipse(0,-b.h/4,12,16,0,0,2*Math.PI);ctx.fill();
    for(let r=0;r<b.phase+1;r++){ctx.strokeStyle=`rgba(255,0,255,${0.3+r*0.2})`;ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,b.w/2+r*12+5*Math.sin(b.glowPhase+r),0,2*Math.PI);ctx.stroke();}

  } else if(b.atkMode==='cross'){
    ctx.fillStyle=col;ctx.fillRect(-b.w/2,-10,b.w,20);ctx.fillRect(-10,-b.h/2,20,b.h);
    const muzzleColor=`rgba(255,160,0,${0.5+0.5*Math.sin(b.glowPhase*3)})`;
    ctx.fillStyle=muzzleColor;ctx.beginPath();ctx.arc( b.w/2, 0,8,0,2*Math.PI);ctx.fill();ctx.beginPath();ctx.arc(-b.w/2, 0,8,0,2*Math.PI);ctx.fill();ctx.beginPath();ctx.arc(0, b.h/2,8,0,2*Math.PI);ctx.fill();ctx.beginPath();ctx.arc(0,-b.h/2,8,0,2*Math.PI);ctx.fill();
    ctx.save();ctx.rotate(b.glowPhase);ctx.strokeStyle=col;ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,18,0,2*Math.PI);ctx.stroke();ctx.restore();

  } else if(b.atkMode==='swarm'){
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,0,b.w/2,b.h/2,0,0,2*Math.PI);ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,0.4)';ctx.lineWidth=1.5;
    for(let hx=-1;hx<=1;hx++){for(let hy=-1;hy<=1;hy++){const px=hx*24, py=hy*22;ctx.beginPath();for(let k=0;k<6;k++){const a=k/6*Math.PI*2;ctx.lineTo(px+Math.cos(a)*10,py+Math.sin(a)*10);}ctx.closePath();ctx.stroke();}}
    ctx.fillStyle='rgba(0,0,0,0.7)';ctx.beginPath();ctx.arc(-20,b.h/2-6,7,0,2*Math.PI);ctx.fill();ctx.beginPath();ctx.arc(20,b.h/2-6,7,0,2*Math.PI);ctx.fill();

  } else if(b.atkMode==='rotlaser'){
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(0,-b.h/2);ctx.lineTo(b.w/2,0);ctx.lineTo(0,b.h/2);ctx.lineTo(-b.w/2,0);ctx.closePath();ctx.fill();
    ctx.save();ctx.rotate((b.laserAngle||0)*Math.PI/180);
    const laserCount = b.phase>=2 ? 4 : 2;
    for(let k=0;k<laserCount;k++){
      const a=k*(Math.PI*2/laserCount);
      const brightness = 0.6+0.4*Math.sin(b.glowPhase*2);
      ctx.strokeStyle=`rgba(255,255,0,${brightness})`;
      ctx.lineWidth=4;
      ctx.shadowColor='#ff0';ctx.shadowBlur=20;
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*800,Math.sin(a)*800);ctx.stroke();
      ctx.strokeStyle=`rgba(255,255,100,${brightness*0.3})`;
      ctx.lineWidth=12;ctx.shadowBlur=0;
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*800,Math.sin(a)*800);ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle='rgba(255,255,200,0.9)';ctx.beginPath();ctx.arc(0,0,14,0,2*Math.PI);ctx.fill();
    
  } else if(b.atkMode==='chaos'){
    for(let r=0;r<3;r++){ctx.save();ctx.rotate(b.glowPhase*(1+r*0.5)*(r%2===0?1:-1));const ringR=18+r*16;ctx.strokeStyle=`hsla(${r*120},80%,60%,${0.4+0.3*Math.sin(b.glowPhase+r)})`;ctx.lineWidth=4-r;ctx.beginPath();ctx.arc(0,0,ringR,0,2*Math.PI);ctx.stroke();for(let n=0;n<4+r*2;n++){const a=n/(4+r*2)*Math.PI*2;ctx.fillStyle=col;ctx.beginPath();ctx.arc(Math.cos(a)*ringR,Math.sin(a)*ringR,3+r,0,2*Math.PI);ctx.fill();}ctx.restore();}
    ctx.fillStyle=col;ctx.beginPath();ctx.arc(0,0,16,0,2*Math.PI);ctx.fill();ctx.fillStyle='rgba(255,255,255,0.8)';ctx.beginPath();ctx.arc(0,0,6,0,2*Math.PI);ctx.fill();
  }

  ctx.shadowBlur=0;
  ctx.fillStyle='rgba(255,255,255,0.85)';
  ctx.font='bold 11px Orbitron,monospace';
  ctx.textAlign='center';
  ctx.textBaseline='bottom';
  ctx.fillText(b.label||'BOSS', 0, -b.h/2-8);

  ctx.restore();
} 

/* ═══════════════════════════════════════════════
   PICKUPS
═══════════════════════════════════════════════ */
const BUFFS = { invisible: {name:'👻 隐身！', duration:300, color:'#aaf'}, berserk: {name:'💢 暴走！', duration:420, color:'#f44'}, greedy: {name:'💰 贪婪！', duration:600, color:'#fa0'} };
let activeBuff = null, buffTimer = 0;
let chargeTimer=0, chargeActive=false, chargeCooldown=0;
const CHARGE_MAX=90, CHARGE_COOLDOWN=300;


const CRIT_CHANCE = 0.15, CRIT_MULT = 2.0;
let nearMissStreak = 0, nearMissTimer = 0, nearMissMultiplier = 1;



const pickups=[];
function spawnPickup(x,y){
  if(random()>0.30)return;
  const roll=random();
  if(roll<0.12){ pickups.push({x,y,vy:1.5,kind:'shield',color:'#4ff',icon:'🛡',name:'SHIELD',r:14,age:0}); }
  else if(roll<0.22){ pickups.push({x,y,vy:1.5,kind:'bomb',color:'#fa0',icon:'💣',name:'BOMB',r:14,age:0}); }
  else if(roll<0.28){ pickups.push({x,y,vy:1.5,kind:'hp',color:'#f44',icon:'❤',name:'REPAIR',r:14,age:0}); }
  else if(roll<0.36){
    const buffKeys = Object.keys(BUFFS);
    const bk = buffKeys[rndInt(0,buffKeys.length-1)];
    pickups.push({x,y,vy:1.5,kind:'buff',buffKey:bk,color:BUFFS[bk].color,icon:'📜',name:BUFFS[bk].name,r:16,age:0});
  } else {
    const wk=WEAPON_KEYS[rndInt(0,WEAPON_KEYS.length-1)];
    pickups.push({x,y,vy:1.5,kind:'weapon',weapon:wk,color:WEAPONS[wk].color,icon:WEAPONS[wk].icon,name:WEAPONS[wk].name,r:14,age:0});
  }
}

function updatePickups(){
  const magnet=getUpgrade('pickup')>0;
  const magnetRange=magnet?180:80;
  for(let i=pickups.length-1;i>=0;i--){
    const p=pickups[i];p.y+=p.vy;p.age++;
    if(p.y>H+20){pickups.splice(i,1);continue;}
    const d=dist(p,player);
    if(d<magnetRange){const n=norm(p,player);p.x+=n.x*3;p.y+=n.y*3;}
    if(d<p.r+player.w/2){
      if(p.kind==='weapon'){
          if(player.weapon===p.weapon){
            if(player.weaponLevel<WEAPONS[p.weapon].maxLevel){
              player.weaponLevel++;
              showPickupFlash(`${p.icon} LVL ${player.weaponLevel}!`);
            } else {
              showPickupFlash(`${p.icon} MAX LEVEL!`);
            }
          } else {
            if(player.weaponLevel >= WEAPONS[player.weapon].maxLevel){
              showPickupFlash(`🔒 ${p.icon} BLOCKED (MAX LV)`);
            } else {
              setWeapon(p.weapon,1);
              showPickupFlash(p.icon+' '+p.name);
            }
          }
        stats.weaponsUsed=new Set([...(stats._weaponSet||new Set()),p.weapon]).size;
        stats._weaponSet=new Set([...(stats._weaponSet||new Set()),p.weapon]);
      } else if(p.kind==='shield'){
        player.shield=true;showPickupFlash('🛡 SHIELD ON');
      } else if(p.kind==='buff'){
        activeBuff = p.buffKey; buffTimer = BUFFS[p.buffKey].duration; showPickupFlash(BUFFS[p.buffKey].name);
      } else if(p.kind==='bomb'){
        player.bombs=Math.min(player.bombs+1,9);showPickupFlash('💣 BOMB +1');
      } else if(p.kind==='hp'){
        player.hp=Math.min(player.hp+2,MAX_HP);showPickupFlash('❤ REPAIR +2');
      }
      pickups.splice(i,1);
    }
  }
}

function drawPickups(){
  for(const p of pickups){
    ctx.save();ctx.translate(p.x,p.y);
    const pulse=0.8+0.2*Math.sin(p.age*0.15);ctx.shadowColor=p.color;ctx.shadowBlur=20*pulse;ctx.globalAlpha=pulse;
    ctx.strokeStyle=p.color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,p.r,0,2*Math.PI);ctx.stroke();
    ctx.fillStyle=`${p.color}44`;ctx.beginPath();ctx.arc(0,0,p.r,0,2*Math.PI);ctx.fill();
    ctx.font=`${p.r}px serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.globalAlpha=1;ctx.fillText(p.icon,0,1);
    ctx.restore();
  }
}

/* ═══════════════════════════════════════════════
   PARTICLES
═══════════════════════════════════════════════ */
const particles=[];
function explode(x,y,color,count=20,big=false){
  if(isLowPerf()) return; 
  for(let i=0;i<count;i++){const ang=visualRnd(0,Math.PI*2);const spd=visualRnd(big?2:1,big?8:5);particles.push({x,y,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd,r:visualRnd(big?3:1,big?7:4),color,life:visualRnd(30,big?70:50),age:0});}
  if(big)particles.push({x,y,r:5,maxR:big?80:40,color,life:30,age:0,type:'ring'});
}
function updateParticles(){
  for(let i=0;i<particles.length;i++){
    const p=particles[i];p.age++;
    if(p.type==='ring'){p.r+=p.maxR/p.life;}
    else if(p.type==='floatText'){p.y+=p.vy;}
    else{p.x+=p.vx;p.y+=p.vy;p.vy+=0.06;p.vx*=0.97;}
    if(p.age>=p.life)p._dead=true;
  }
  if(frameCount%3===0){for(let i=particles.length-1;i>=0;i--){if(particles[i]._dead)particles.splice(i,1);}}
}
function spawnFloatText(x, y, text, color, size){
  particles.push({type:'floatText', x, y, text, color, size, vy:-1.5, life:50, age:0});
}

function drawParticles(){
  if(isLowPerf())return;
  for(const p of particles){
    const alpha=1-p.age/p.life;
    ctx.save();ctx.globalAlpha=alpha;ctx.shadowColor=p.color;ctx.shadowBlur=8;
    if(p.type==='ring'){
      ctx.strokeStyle=p.color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,2*Math.PI);ctx.stroke();
    } else if(p.type==='floatText'){
      ctx.fillStyle=p.color;ctx.font=(p.size||18)+'px Orbitron,monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(p.text,p.x,p.y+p.age* -0.3);
    } else {
      ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,2*Math.PI);ctx.fill();
    }
    ctx.restore();
  }
}

/* ═══════════════════════════════════════════════
   COLLISION
═══════════════════════════════════════════════ */
function rectCircleCollide(rx,ry,rw,rh,cx,cy,cr){const nearX=clamp(cx,rx-rw/2,rx+rw/2);const nearY=clamp(cy,ry-rh/2,ry+rh/2);return Math.hypot(cx-nearX,cy-nearY)<cr;}

/* ═══════════════════════════════════════════════
   GAME STATE
═══════════════════════════════════════════════ */
let score=0,hiScore=0,combo=0,comboTimer=0;
let level=1,stageKills=0,stageKillTarget=20;
let spawnTimer=0,bossMode=false,bossWarning=0;
let gameRunning=false,gameOver=false,gamePaused=false;

/* ═══════════════════════════════════════════════
   PAUSE
═══════════════════════════════════════════════ */
const pauseOverlayEl=document.getElementById('pause-overlay');
const pauseBtnEl=document.getElementById('pause-btn');
function togglePause(){
  if(!gameRunning||gameOver)return;
  gamePaused=!gamePaused;resetInput();clock.reset();
  pauseOverlayEl.style.display=gamePaused?'flex':'none';
  pauseBtnEl.textContent=gamePaused?'▶':'⏸';
  pauseBtnEl.setAttribute('aria-label',gamePaused?'继续游戏':'暂停游戏');
}
pauseBtnEl.addEventListener('click',togglePause);
pauseBtnEl.addEventListener('touchend',e=>{e.preventDefault();togglePause();},{passive:false});
document.getElementById('resumeBtn').addEventListener('click',()=>{if(gamePaused)togglePause();});
document.getElementById('pauseMenuBtn').addEventListener('click',()=>{
  gamePaused=false;gameRunning=false;gameOver=false;
  scheduler.clear();clock.reset();resetInput();
  pauseOverlayEl.style.display='none';
  pauseBtnEl.style.display='none';
  buildMainMenu();
});

let endlessMode=false,endlessLevel=0;
let bossHpAtStart=0;
let stats={totalKills:0,maxCombo:0,bossNoDamage:false,weaponsUsed:0,_weaponSet:new Set(),bossKills:0,score:0,level:1,endlessLevel:0,dailyDone:false};
let playerHpBeforeBoss=0;

const scoreEl=document.getElementById('scoreVal');const hiEl=document.getElementById('hiVal');const levelEl=document.getElementById('levelVal');const comboEl=document.getElementById('combo-display');
const weaponNameEl=document.getElementById('weapon-name');const weaponIconEl=document.getElementById('weapon-icon');const weaponBarEl=document.getElementById('weapon-timer-bar');const weaponLvlEl=document.getElementById('weapon-level-stars');
const hpFillEl=document.getElementById('hp-fill');const hpLabelEl=document.getElementById('hp-label');const shieldIconEl=document.getElementById('shield-icon');const bombsEl=document.getElementById('bombs-display');
const bossBarEl=document.getElementById('boss-bar');const bossFillEl=document.getElementById('boss-fill');const overlay=document.getElementById('overlay');const endlessBadgeEl=document.getElementById('endless-badge');

function setWeapon(w,lv=1){
  player.weapon=w;player.weaponLevel=lv;
  player.weaponTimer=WEAPONS[w].duration===Infinity?Infinity:WEAPONS[w].duration;
  weaponNameEl.textContent=WEAPONS[w].name;weaponIconEl.textContent=WEAPONS[w].icon;
  weaponBarEl.style.background=`linear-gradient(to right,${WEAPONS[w].color},${WEAPONS[w].color}88)`;
  stats._weaponSet.add(w);stats.weaponsUsed=stats._weaponSet.size;
}

function updateHUD(){
  scoreEl.textContent=fmt(score);
  if(score>hiScore){hiScore=score;LS.set('hi',hiScore);}
  hiEl.textContent=fmt(hiScore);
  levelEl.textContent=String(level).padStart(2,'0');
  if(player.weapon!=='normal'&&player.weaponTimer!==Infinity){const dur=WEAPONS[player.weapon].duration;weaponBarEl.style.width=(player.weaponTimer/dur*100)+'%';}else{weaponBarEl.style.width='100%';}
  const ml=WEAPONS[player.weapon].maxLevel;const lv=player.weaponLevel;
  weaponLvlEl.textContent='★'.repeat(lv)+'☆'.repeat(ml-lv);
  const hpPct=player.hp/MAX_HP;
  hpFillEl.style.width=(hpPct*100)+'%';hpFillEl.style.background=hpPct>0.5?'linear-gradient(to right,#4f4,#4a4)':hpPct>0.25?'linear-gradient(to right,#ff4,#f84)':'linear-gradient(to right,#f44,#f04)';
  const hearts='❤'.repeat(Math.max(0,player.hp))+'🖤'.repeat(Math.max(0,MAX_HP-player.hp));
  hpLabelEl.textContent='SHIELD '+hearts;
  shieldIconEl.style.opacity=player.shield?'1':'0';
  bombsEl.textContent='💣×'+player.bombs;
  
  // Ultimate charge bar HUD
  const ultFillEl = document.getElementById('ult-fill');
  const ultBarEl = document.getElementById('ult-bar');
  const ultPct = (ultCharge / ULT_MAX) * 100;
  ultFillEl.style.width = ultPct + '%';
  if(ultCharge >= ULT_MAX) {
    ultFillEl.style.background = 'linear-gradient(to right, #fff, #0ff)';
    ultBarEl.style.boxShadow = '0 0 15px #0ff';
  } else {
    ultFillEl.style.background = 'linear-gradient(to right, #08f, #0ff)';
    ultBarEl.style.boxShadow = 'none';
  }

  if(bossObj&&!bossObj.dead&&bossObj.arrived){bossBarEl.style.opacity='1';bossFillEl.style.width=(bossObj.hp/bossObj.maxHp*100)+'%';}else{bossBarEl.style.opacity='0';}
  const bossBar2El=document.getElementById('boss-bar2');const bossFill2El=document.getElementById('boss-fill2');
  if(bossObj2&&!bossObj2.dead&&bossObj2.arrived){if(bossBar2El)bossBar2El.style.opacity='1';if(bossFill2El)bossFill2El.style.width=(bossObj2.hp/bossObj2.maxHp*100)+'%';}else{if(bossBar2El)bossBar2El.style.opacity='0';}
  if(combo>=3){comboEl.textContent=`× ${combo} COMBO!`;comboEl.style.opacity='1';comboEl.style.fontSize=(20+Math.min(combo,20))+'px';}else{comboEl.style.opacity='0';}
  endlessBadgeEl.style.opacity=endlessMode?'1':'0';
  stats.score=score;stats.level=level;
  checkAchievements(stats);
}

function addScore(pts){
  const diff=DIFFICULTY[currentDiff];const mult=(combo>=10?4:combo>=5?3:combo>=3?2:1)*diff.scoreMult*(1+getUpgrade('score')*0.2);
  const totalMult = mult * nearMissMultiplier;
  score+=Math.floor(pts*totalMult);combo++;if(combo>stats.maxCombo)stats.maxCombo=combo;
  if(activeBuff==='greedy'){ coins += 2; LS.set('coins',coins); }
  comboTimer=120;
}

function showNearMissEffect(){
  showPickupFlash('⚡ NEAR MISS x'+nearMissMultiplier.toFixed(1));
}

let pickupFlashTimeout=null;
function showPickupFlash(text){
  clearTimeout(pickupFlashTimeout);
  const el=document.getElementById('pickup-flash');el.textContent=text;el.style.color='#fff';
  el.style.opacity='1';el.style.transform='translate(-50%,-50%) scale(1.3)';el.style.transition='all 0s';
  pickupFlashTimeout=setTimeout(()=>{el.style.transition='all 0.8s';el.style.opacity='0';el.style.transform='translate(-50%,-80%) scale(0.9)';},60);
}

/* ═══════════════════════════════════════════════
   BOMB
═══════════════════════════════════════════════ */
let bombActive=false,bombTimer=0;
function useBomb(){
  if(!gameRunning||gamePaused||player.bombs<=0||bombActive||player.dead)return;
  player.bombs--;bombActive=true;bombTimer=60;
  for(let i=bullets.length-1;i>=0;i--){if(bullets[i].owner==='enemy')bullets.splice(i,1);}
  for(const e of enemies){if(!e.dead){e.hp-=5;e.flashTimer=20;if(e.hp<=0){e.dead=true;addScore(e.score);stageKills++;}}}
  if(bossObj&&!bossObj.dead&&bossObj.arrived){bossObj.hp-=15;bossObj.flashTimer=25;if(bossObj.hp<=0)killBoss(bossObj);}
  if(bossObj2&&!bossObj2.dead&&bossObj2.arrived){bossObj2.hp-=15;bossObj2.flashTimer=25;if(bossObj2.hp<=0)killBoss(bossObj2);}
  explode(W/2,H/2,'#ff8',80,true);explode(W/2,H/2,'#fa0',60,true);
}

function releaseCharge(){
  if(!gameRunning||gamePaused||player.dead){chargeTimer=0;return;}
  if(chargeCooldown>0 || chargeTimer<20) { chargeTimer=0; return; }
  const ratio = chargeTimer/CHARGE_MAX;
  nukeCharge(ratio);
  chargeCooldown = CHARGE_COOLDOWN;
  chargeTimer = 0;
}

function nukeCharge(ratio){
  for(let i=bullets.length-1;i>=0;i--) if(bullets[i].owner==='enemy') bullets.splice(i,1);
  const dmg = Math.ceil(3 + ratio * 8);
  for(const e of enemies){ if(!e.dead){e.hp-=dmg; e.flashTimer=20; if(e.hp<=0){e.dead=true;addScore(e.score);stageKills++;}} }
  if(bossObj&&!bossObj.dead) { bossObj.hp-=Math.ceil(20*ratio); bossObj.flashTimer=30; if(bossObj.hp<=0) killBoss(bossObj); }
  if(bossObj2&&!bossObj2.dead) { bossObj2.hp-=Math.ceil(20*ratio); bossObj2.flashTimer=30; if(bossObj2.hp<=0) killBoss(bossObj2); }
  explode(W/2,H/2,'#f0f',100,true);
  showPickupFlash(ratio>=0.9?'💥 FULL CHARGE！':ratio>=0.5?'⚡ 蓄力攻击！':'🔋 释放！');
}

function drawBombEffect(){
  if(!bombActive)return;
  const alpha=bombTimer/60;
  ctx.save();ctx.globalAlpha=alpha*0.25;ctx.fillStyle='#ff8';ctx.fillRect(0,0,W,H);ctx.restore();
}

/* ═══════════════════════════════════════════════
   SHOOTING
═══════════════════════════════════════════════ */
function fireWeapon(){
  if(player.dead||player.shootCooldown>0)return;
  const {x,y,weapon,weaponLevel:lv}=player;
  const top=y-player.h/2;
  const ship=SHIPS[activeSkinId]||SHIPS.default;
  const slowMod=player._slowed?1.5:1;

  if(weapon!=='normal'){
    if(weapon==='spread'){const shots=3+lv;for(let a=-(shots-1)*0.2;a<=(shots-1)*0.2+0.01;a+=0.2)spawnBullet(x,top,Math.sin(a)*12,-Math.cos(a)*12,'spread','player');player.shootCooldown=Math.round((13-lv)*slowMod);} 
    else if(weapon==='laser'){const count=lv+1;for(let i=0;i<count;i++)spawnBullet(x+(i-(count-1)/2)*5,top,0,-18,'laser','player');player.shootCooldown=Math.round((5-lv)*slowMod);} 
    else if(weapon==='homing'){const count=lv+1;for(let i=0;i<count;i++)spawnBullet(x+(i-(count-1)/2)*8,top,(i-(count-1)/2)*0.4,-12,'homing','player');player.shootCooldown=Math.round((15-lv*2)*slowMod);} 
    else if(weapon==='flame'){for(let k=0;k<lv;k++)spawnBullet(x+(random()-0.5)*10*(1+lv),top,(random()-0.5)*3,-rnd(8,12),'flame','player');player.shootCooldown=Math.round((4-lv)*slowMod);} 
    else if(weapon==='triple'){spawnBullet(x,top,0,-14,'triple','player');for(let s=-1;s<=1;s+=2)for(let l=0;l<lv;l++)spawnBullet(x,top,s*(2+l*1.5),-(12-l),'triple','player');player.shootCooldown=Math.round((11-lv)*slowMod);} 
    else if(weapon==='wave'){for(let l=0;l<lv;l++)spawnBullet(x+(l-(lv-1)/2)*6,top,0,-13,'wave','player');player.shootCooldown=Math.round((7-lv)*slowMod);} 
    return;
  }

  const cd=Math.round(ship.cooldown*slowMod);
  if(ship.shootMode==='default'){
    spawnBullet(x,top,0,-14,'normal','player');
    player.shootCooldown=cd;
  } else if(ship.shootMode==='viper'){
    spawnBullet(x-12,top, -1.5,-13,'normal','player');
    spawnBullet(x+12,top,  1.5,-13,'normal','player');
    player.shootCooldown=cd;
  } else if(ship.shootMode==='phoenix'){
    const angles=[-0.4,-0.2,0,0.2,0.4];
    for(const a of angles) spawnBullet(x,top,Math.sin(a)*11,-Math.cos(a)*11,'flame','player');
    player.shootCooldown=cd;
  } else if(ship.shootMode==='phantom'){
    for(let i=-1;i<=1;i++) spawnBullet(x+i*8,top,0,-18,'laser','player');
    player.shootCooldown=cd;
  } else if(ship.shootMode==='titan'){
    // 前方三道直射主炮（平行略微外扩）
    spawnBullet(x,   top, 0,   -15, 'triple','player');
    spawnBullet(x-12,top, -0.8,-15, 'triple','player');
    spawnBullet(x+12,top,  0.8,-15, 'triple','player');
    player.shootCooldown=cd;
  }
}

/* ═══════════════════════════════════════════════
   LEVEL SYSTEM
═══════════════════════════════════════════════ */
function checkLevel(){if(bossMode)return;if(stageKills>=stageKillTarget){bossMode=true;bossWarning=120;playerHpBeforeBoss=player.hp;spawnBoss(level);}}

function killBoss(whichBoss){
  if(!whichBoss||whichBoss.dead)return;
  whichBoss.dead=true;
  addScore(500+(level-1)*200+(endlessMode?level*100:0));
  stats.bossKills++;
  const other = (whichBoss===bossObj) ? bossObj2 : bossObj;
  if(other && !other.dead){
    showPickupFlash('⚠ ' + (other.label||'BOSS') + ' ENRAGED!');
    other.vx *= 1.4;
    other.shootTimer = Math.max(5, Math.floor((other.shootTimer||30)*0.6));
    return;
  }
  if(player.hp>=playerHpBeforeBoss)stats.bossNoDamage=true;
  const isFinalBoss = !endlessMode && level>=15;

  if(!levelTransitioning){
    levelTransitioning = true;
    if(isFinalBoss){
      scheduler.after(132,()=>{if(!player.dead)triggerVictory();});
    } else {
      scheduler.after(132,()=>{if(!player.dead)nextLevel();});
    }
  }
}

function nextLevel(){
  levelTransitioning = false;
  level++;stageKills=0;stageKillTarget=20+level*5+(endlessMode?level*3:0);bossMode=false;bossObj=null;bossObj2=null;
  if(endlessMode)stats.endlessLevel=level;
  setWeapon('normal',1);
  showPickupFlash('⭐ STAGE '+String(level).padStart(2,'0'));
  if(endlessMode&&level%2===0)player.hp=Math.min(player.hp+1,MAX_HP);
}

/* ═══════════════════════════════════════════════
   PLAYER UPDATE
═══════════════════════════════════════════════ */
const mobileKeys={up:false,down:false,left:false,right:false,fire:false};
window.addEventListener('touchcancel',resetInput);
function setupMobile(){
  const map={'dpad-up':'up','dpad-down':'down','dpad-left':'left','dpad-right':'right'};
  for(const [id,dir] of Object.entries(map)){const el=document.getElementById(id);el.addEventListener('touchstart',e=>{e.preventDefault();if(!gameRunning||gamePaused)return;mouseOnCanvas=false;mobileKeys[dir]=true;el.classList.add('pressed');},{passive:false});el.addEventListener('touchend',e=>{e.preventDefault();mobileKeys[dir]=false;el.classList.remove('pressed');},{passive:false});}
  document.getElementById('fire-btn').addEventListener('touchstart',e=>{e.preventDefault();mobileKeys.fire=true;},{passive:false});
  document.getElementById('fire-btn').addEventListener('touchend',e=>{e.preventDefault();mobileKeys.fire=false;},{passive:false});
  document.getElementById('bomb-btn').addEventListener('touchstart',e=>{e.preventDefault();useBomb();},{passive:false});
  document.getElementById('ult-btn').addEventListener('touchstart',e=>{e.preventDefault();useUlt();},{passive:false});
}
setupMobile();

function updatePlayer(){
  if(player.dead)return;
  player._slowed=obstacles.some(o=>!o.dead&&o.type==='slowzone'&&dist(o,player)<o.r);
  player.thrusterPhase+=0.25;
  const spd=player._slowed?player.speed*0.45:player.speed;
  if(mouseOnCanvas){
    const dx=mouseX-player.x,dy=mouseY-player.y;
    const md=Math.hypot(dx,dy);
    if(md>1){const ms=Math.min(md,spd*3);player.x=clamp(player.x+dx/md*ms,player.w/2,W-player.w/2);player.y=clamp(player.y+dy/md*ms,player.h/2,H-player.h/2);}
  } else {
    let mx=0,my=0;
    if(keys['w']||keys['arrowup']||mobileKeys.up)my=-1;if(keys['s']||keys['arrowdown']||mobileKeys.down)my=1;
    if(keys['a']||keys['arrowleft']||mobileKeys.left)mx=-1;if(keys['d']||keys['arrowright']||mobileKeys.right)mx=1;
    if(mx!==0&&my!==0){mx*=Math.SQRT1_2;my*=Math.SQRT1_2;}
    player.x=clamp(player.x+mx*spd,player.w/2,W-player.w/2);
    player.y=clamp(player.y+my*spd,player.h/2,H-player.h/2);
  }
  fireWeapon();
  if(player.shootCooldown>0)player.shootCooldown--;

  // 泰坦战机侧翼环形炮台（独立于武器系统，永久生效）
  if((SHIPS[activeSkinId]||SHIPS.default).shootMode==='titan'){
    if(player._titanAngle===undefined) player._titanAngle=0;
    player._titanAngle=(player._titanAngle+14)%360; // 始终递增，不依赖fireWeapon
    if(!player._sideCannonCd) player._sideCannonCd=0;
    player._sideCannonCd--;
    if(player._sideCannonCd<=0){
      player._sideCannonCd=6; // 每6帧发射一次侧翼炮
      const base=player._titanAngle*Math.PI/180;
      const slx=player.x-60, sly=player.y;
      const srx=player.x+60, sry=player.y;
      for(let i=0;i<4;i++){
        const a=base+i*(Math.PI/2);
        spawnBullet(slx, sly, Math.cos(a)*7, Math.sin(a)*7, 'spread','player');
      }
      for(let i=0;i<4;i++){
        const a=-base+i*(Math.PI/2);
        spawnBullet(srx, sry, Math.cos(a)*7, Math.sin(a)*7, 'spread','player');
      }
    }
  }
  if(player.weapon!=='normal'&&player.weaponTimer!==Infinity){player.weaponTimer--;if(player.weaponTimer<=0)setWeapon('normal',1);}
  if(player.invincible>0)player.invincible--;
  if(comboTimer>0){comboTimer--;if(comboTimer===0)combo=0;}
  if(chargeActive && chargeCooldown<=0){
    chargeTimer = Math.min(chargeTimer+1, CHARGE_MAX);
  } else {
    if(chargeCooldown>0) chargeCooldown--;
  }
  if(buffTimer>0){
    buffTimer--;
    if(activeBuff==='invisible') player.invincible=Math.max(player.invincible,2);
  } else { activeBuff=null; }
  for(const wm of player.wingmen){
    const tx = player.x + wm.offsetX;
    const ty = player.y + 30;
    wm.x += (tx - wm.x) * 0.15;
    wm.y += (ty - wm.y) * 0.15;
    if(wm.shootCooldown > 0){ wm.shootCooldown--; continue; }
    const bType = wm.weapon;
    if(bType === 'spread'){
      for(let a=-0.2; a<=0.2; a+=0.4) spawnBullet(wm.x, wm.y-15, Math.sin(a)*10, -Math.cos(a)*10, 'spread', 'player');
    } else {
      spawnBullet(wm.x, wm.y-15, 0, -13, 'normal', 'player');
    }
    wm.shootCooldown = 14;
  }
  if(nearMissTimer>0){nearMissTimer--; if(nearMissTimer===0){nearMissStreak=0;nearMissMultiplier=1;}}


}

function hitPlayer(){
  if(player.invincible>0||player.dead)return;
  if(player.shield){player.shield=false;explode(player.x,player.y,'#4ff',20);showPickupFlash('🛡 SHIELD BROKE!');player.invincible=60;return;}
  player.hp=Math.max(0,player.hp-1);player.invincible=90;
  addUltCharge(15); // taking damage gives large ult charge
  explode(player.x,player.y,'#0cf',15,false);
  if(player.hp<=0){player.dead=true;resetInput();explode(player.x,player.y,'#0ff',40,true);scheduler.clear();scheduler.after(90,triggerGameOver);}
}

/* ═══════════════════════════════════════════════
   COLLISIONS
═══════════════════════════════════════════════ */
function checkCollisions(){
  if(player.dead)return;
  bulletGrid.clear();const order=new Map(),used=new Set();
  for(let i=0;i<bullets.length;i++){const b=bullets[i];if(b.owner==='player'){order.set(b,i);insertBulletToGrid(b);}}
  for(let ei=enemies.length-1;ei>=0;ei--){
    const e=enemies[ei];if(e.dead)continue;
    const candidates=nearbyBullets(e.x,e.y,e.w/2+20,e.h/2+20).sort((a,b)=>order.get(b)-order.get(a));
    for(const b of candidates){
      if(used.has(b))continue;
      if(rectCircleCollide(e.x,e.y,e.w,e.h,b.x,b.y,b.r)){
        if(e.eliteType==='shielded'&&e.shieldHp>0){e.shieldHp--;e.flashTimer=4;used.add(b);continue;}
        let finalDmg = b.dmg;
        let isCrit = random() < CRIT_CHANCE;
        if(isCrit) finalDmg = Math.ceil(finalDmg * CRIT_MULT);
        e.hp -= finalDmg; e.flashTimer=6;
        addUltCharge(1); // dealing damage gives slight ult charge
        if(isCrit){ spawnFloatText(e.x, e.y, 'CRIT!', '#ff0', 22); }
        used.add(b);
        if(e.hp<=0){
          e.dead=true;
          addUltCharge(2); // kill gives bonus ult charge
          if(isCrit){ spawnFloatText(e.x, e.y, 'OVERKILL!', '#f0f', 28); }
          addScore(e.score);stageKills++;stats.totalKills++;

          if(e.eliteType==='splitter'){
            for(let s=0;s<2;s++){
              const mt={...BASE_ENEMY_TYPES[0],hp:1,maxHp:1,score:5,color:'#fa4'};
              enemies.push({...mt,x:e.x+(s*20-10),y:e.y,vx:(s===0?-2:2),vy:2,pattern:0,phaseTimer:0,dead:false,glowPhase:0,flashTimer:0,shootTimer:999,alive:true});
            }
          }
          if(e.isBounty){
            coins += e.bountyCoins;LS.set('coins',coins);
            showPickupFlash(`💰 悬赏 +${e.bountyCoins}金币！`);
            pickups.push({x:e.x, y:e.y, vy:1.5, kind:'hp', color:'#f44', icon:'❤', name:'REPAIR', r:14, age:0});
          }
          spawnPickup(e.x,e.y);
        }
        break;
      }
    }
  }
  for(let i=bullets.length-1;i>=0;i--)if(used.has(bullets[i]))bullets.splice(i,1);
  if(bossObj&&!bossObj.dead&&bossObj.arrived){
    for(let bi=bullets.length-1;bi>=0;bi--){
      const b=bullets[bi];if(b.owner!=='player')continue;
      if(rectCircleCollide(bossObj.x,bossObj.y,bossObj.w,bossObj.h,b.x,b.y,b.r)){
        bossObj.hp-=b.dmg;bossObj.flashTimer=4;bullets.splice(bi,1);
        addUltCharge(1);
        if(bossObj.hp<=0){killBoss(bossObj);break;}
      }
    }
  }
  if(bossObj2&&!bossObj2.dead&&bossObj2.arrived){
    for(let bi=bullets.length-1;bi>=0;bi--){
      const b=bullets[bi];if(b.owner!=='player')continue;
      if(rectCircleCollide(bossObj2.x,bossObj2.y,bossObj2.w,bossObj2.h,b.x,b.y,b.r)){
        bossObj2.hp-=b.dmg;bossObj2.flashTimer=4;bullets.splice(bi,1);
        addUltCharge(1);
        if(bossObj2.hp<=0){killBoss(bossObj2);break;}
      }
    }
  }
  for(let bi=bullets.length-1;bi>=0;bi--){
    const b=bullets[bi];if(b.owner!=='enemy')continue;
    const pd = Math.hypot(b.x-player.x, b.y-player.y);
    if(pd < player.w*0.3 + b.r){bullets.splice(bi,1);hitPlayer();}
    else if(!b.nearMissed&&pd < player.w*0.7 + b.r){
      b.nearMissed=true;
      nearMissStreak++;
      nearMissTimer = 180;
      nearMissMultiplier = Math.min(1 + nearMissStreak*0.1, 3.0);
      showNearMissEffect();
    }
  }
  for(const e of enemies){if(e.dead)continue;if(rectCircleCollide(player.x,player.y,player.w,player.h,e.x,e.y,Math.min(e.w,e.h)/2))hitPlayer();}
  checkBulletObstacle();
}

/* ═══════════════════════════════════════════════
   SPAWN
═══════════════════════════════════════════════ */
function updateSpawn(){
  if(bossMode)return;spawnTimer--;
  if(spawnTimer<=0){
    const diff=DIFFICULTY[currentDiff];
    const delay=Math.max(12,diff.spawnDelayBase-level*diff.spawnDelayReduce-Math.floor(score/500)-(endlessMode?level*2:0));
    spawnTimer=delay;const count=level>=3&&random()<0.3?2:1;
    for(let i=0;i<count;i++)spawnEnemy(level-1);
  }
}

/* ═══════════════════════════════════════════════
   BOSS WARNING
═══════════════════════════════════════════════ */
function drawBossWarning(){
  if(bossWarning<=0)return;
  ctx.save();ctx.globalAlpha=(bossWarning%20<10)?0.8:0.3;ctx.fillStyle='#f0f';ctx.font=`bold ${Math.floor(W*0.11)}px Orbitron,monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#f0f';ctx.shadowBlur=30;ctx.fillText('!! BOSS !!',W/2,H/2);ctx.restore();
}

/* ═══════════════════════════════════════════════
   GAME FLOW
═══════════════════════════════════════════════ */
function startGame(endless=false,dailySeed=0){
  scheduler.clear();clock.reset();resetInput();clearGrids();frameCount=0;
  activeBuff=null;buffTimer=0;chargeTimer=0;chargeCooldown=0;
  nearMissStreak=0;nearMissTimer=0;nearMissMultiplier=1;
  player._slowed=false;player.thrusterPhase=0;player._titanAngle=0;player._sideCannonCd=0;
  obstacleWarningTimer=0;document.getElementById('obs-warning').style.opacity='0';
  clearTimeout(pickupFlashTimeout);document.getElementById('pickup-flash').style.opacity='0';
  const diff=DIFFICULTY[currentDiff];
  endlessMode=endless;
  isDailyMode=dailySeed>0;
  levelTransitioning=false;
  dailyRunSeed=dailySeed; dailyRunKey=isDailyMode?'daily_'+dailySeed:null;
  random=isDailyMode?createRng(dailySeed):Math.random;
  MAX_HP=diff.playerHP+getUpgrade('hp')*2;
  score=0;level=1;combo=0;comboTimer=0;stageKills=0;stageKillTarget=20;
  bossMode=false;bossObj=null;bossObj2=null;bossWarning=0;
  player.x=W/2;player.y=H*0.8;player.hp=MAX_HP;mouseX=W/2;mouseY=H*0.8;
  player.speed=diff.playerSpeed+getUpgrade('speed')*0.5;
  player.dead=false;player.invincible=0;player.shootCooldown=0;
  player.shield=getUpgrade('shield')>0;
  player.bombs=3+getUpgrade('bomb');
  
  ultCharge = 0; ultActive = false; ultTimer = 0; // Ultimate reset
  
  player.wingmen = [];
  const wm1 = getUpgrade('wingman1');
  const wm2 = getUpgrade('wingman2');
  if(wm1 >= 1) player.wingmen.push({x: player.x-50, y: player.y, offsetX: -50, weapon: wm2>=1 ? 'spread' : 'normal', shootCooldown: 0});
  if(wm2 >= 1) player.wingmen.push({x: player.x+50, y: player.y, offsetX: +50, weapon: 'spread', shootCooldown: 0});
  bombActive=false;bombTimer=0;
  stats={totalKills:0,maxCombo:0,bossNoDamage:false,weaponsUsed:0,_weaponSet:new Set(['normal']),bossKills:0,score:0,level:1,endlessLevel:0,dailyDone:false};
  setWeapon('normal',1);
  bullets.length=0;enemies.length=0;particles.length=0;pickups.length=0;obstacles.length=0;
  spawnTimer=60;obstacleTimer=600;
  

  gameRunning=true;gameOver=false;gamePaused=false;
  overlay.style.display='none';
  pauseOverlayEl.style.display='none';
  pauseBtnEl.style.display='flex';
  pauseBtnEl.textContent='⏸';
  initStars();initNebulae();
  if(isDailyMode){const badge=document.getElementById('daily-badge');badge.textContent='📅 TODAY\'S CHALLENGE\nSEED: '+dailySeed;}else{document.getElementById('daily-badge').textContent='';}
}

function triggerGameOver(){
  if(!gameRunning||gameOver)return;
  scheduler.clear();resetInput();clock.reset();
  gameRunning=false;gameOver=true;
  gamePaused=false;
  pauseOverlayEl.style.display='none';
  pauseBtnEl.style.display='none';
  const earned=Math.floor(score/100);coins+=earned;LS.set('coins',coins);
  if(isDailyMode){const dk=dailyRunKey;const prev=readInt(LS.get(dk,'0'));if(score>prev){LS.set(dk,score);stats.dailyDone=true;checkAchievements(stats);}}
  const diff=DIFFICULTY[currentDiff];
  const earnedCoins=earned;
  overlay.innerHTML=`
    <h1 style="color:${diff.color};text-shadow:0 0 30px ${diff.color}">GAME OVER</h1>
    <div class="sub">MODE: ${endlessMode?'ENDLESS':'NORMAL'} · ${diff.name}${isDailyMode?' · DAILY':''}</div>
    <div id="gameover-score" style="font-family:'Orbitron',monospace;font-size:18px;color:#fa0;text-shadow:0 0 15px #fa0;letter-spacing:3px;margin-bottom:8px;text-align:center">
      SCORE: ${fmt(score)} &nbsp;|&nbsp; STAGE: ${String(level).padStart(2,'0')}<br>
      KILLS: ${stats.totalKills} &nbsp;|&nbsp; MAX COMBO: ×${stats.maxCombo}
    </div>
    <div style="color:rgba(255,200,0,0.5);font-size:12px;letter-spacing:2px;margin-bottom:6px;text-align:center">HI-SCORE: ${fmt(hiScore)}</div>
    <div style="color:#fa0;font-family:'Orbitron',monospace;font-size:13px;margin-bottom:16px;text-align:center">+${earnedCoins} 💰 COINS (余额: ${coins})</div>
    <div id="shop-wrap"></div>
    <div id="ach-wrap"></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:12px">
      <button class="btn" id="startBtn">↻ RETRY</button>
      <button class="btn btn-secondary" id="endlessBtnGO">∞ ENDLESS</button>
      <button class="btn btn-secondary" id="menuBtn">🏠 MENU</button>
    </div>`;
  overlay.style.display='flex';
  buildShopUI('shop-wrap');
  buildAchUI('ach-wrap');
  document.getElementById('startBtn').addEventListener('click',()=>startGame(endlessMode,isDailyMode?dailyRunSeed:0));
  document.getElementById('endlessBtnGO').addEventListener('click',()=>startGame(true));
  document.getElementById('menuBtn').addEventListener('click',buildMainMenu);
}

function triggerVictory(){
  if(!gameRunning||gameOver||player.dead)return;
  scheduler.clear();resetInput();clock.reset();
  gameRunning=false;gameOver=true;gamePaused=false;
  pauseOverlayEl.style.display='none';pauseBtnEl.style.display='none';
  const earned=Math.floor(score/80)+50; coins+=earned; LS.set('coins',coins);
  if(isDailyMode){const dk=dailyRunKey;const prev=readInt(LS.get(dk,'0'));if(score>prev){LS.set(dk,score);stats.dailyDone=true;checkAchievements(stats);}}
  const diff=DIFFICULTY[currentDiff];
  overlay.innerHTML=`
    <h1 style="color:${diff.color};text-shadow:0 0 30px ${diff.color}">YOU WIN</h1>
    <div class="sub">MODE: ${endlessMode?'ENDLESS':'NORMAL'} · ${diff.name}${isDailyMode?' · DAILY':''}</div>
    <div id="gameover-score" style="font-family:'Orbitron',monospace;font-size:18px;color:#fa0;text-shadow:0 0 15px #fa0;letter-spacing:3px;margin-bottom:8px;text-align:center">
      SCORE: ${fmt(score)} &nbsp;|&nbsp; STAGE: ${String(level).padStart(2,'0')}<br>
      KILLS: ${stats.totalKills} &nbsp;|&nbsp; MAX COMBO: ×${stats.maxCombo}
    </div>
    <div style="color:rgba(255,200,0,0.5);font-size:12px;letter-spacing:2px;margin-bottom:6px;text-align:center">HI-SCORE: ${fmt(hiScore)}</div>
    <div style="color:#fa0;font-family:'Orbitron',monospace;font-size:13px;margin-bottom:16px;text-align:center">+${earned} 💰 COINS (余额: ${coins})</div>
    <div id="shop-wrap"></div>
    <div id="ach-wrap"></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:12px">
      <button class="btn" id="startBtn">↻ PLAY AGAIN</button>
      <button class="btn btn-secondary" id="menuBtn">🏠 MENU</button>
    </div>`;
  overlay.style.display='flex';
  buildShopUI('shop-wrap');buildAchUI('ach-wrap');
  document.getElementById('startBtn').addEventListener('click',()=>startGame(false,isDailyMode?dailyRunSeed:0));
  document.getElementById('menuBtn').addEventListener('click',buildMainMenu);
}

/* ═══════════════════════════════════════════════
   UI BUILDERS
═══════════════════════════════════════════════ */
function buildShopUI(targetId='shop-wrap'){
  const wrap=document.getElementById(targetId);if(!wrap)return;
  wrap.innerHTML=`<div class="shop-panel"><div class="shop-title">🛒 HANGAR SHOP</div><div class="shop-currency">💰 COINS: ${coins}</div>${
    SHOP_ITEMS.map(item=>{
      const cur=getUpgrade(item.id);const maxed=cur>=item.max;
      const cost=item.cost*(cur+1);
      const isShip = item.id && item.id.startsWith && item.id.startsWith('ship_');
      const shipId = isShip? item.id.replace('ship_','') : null;
      const isEquipped = isShip && activeSkinId===shipId;
      return `<div class="shop-item${maxed?' maxed':''}" data-id="${item.id}">
        <div class="shop-item-icon">${item.icon}</div>
        <div class="shop-item-info"><div class="shop-item-name">${item.name} ${isEquipped?'<span style="color:#0f8">▶ 装备中</span>':''} ${'★'.repeat(cur)}${'☆'.repeat(item.max-cur)}</div><div class="shop-item-desc">${item.desc}</div></div>
        <div class="shop-item-cost">${isShip&&cur>0?(isEquipped?'<span style="color:#0f8">已装备</span>':'点击装备'):(maxed?'MAX':coins>=cost?`${cost}💰`:`<span style="opacity:0.4">${cost}💰</span>`)}</div>
      </div>`;
    }).join('')
  }</div>`;
  wrap.querySelectorAll('.shop-item').forEach(el=>{
    el.addEventListener('click',()=>{
      const id = el.dataset.id;
      if(!id) return;
      if(id.startsWith && id.startsWith('ship_')){
        const cur = getUpgrade(id);
        if(cur>0){
          // 已购买：切换装备
          activeSkinId = id.replace('ship_','');
          LS.set('activeSkin', activeSkinId);
          buildShopUI(targetId);
        } else {
          // 未购买：购买
          buyUpgrade(id); buildShopUI(targetId);
        }
        return;
      }
      // 普通升级项
      const cur = getUpgrade(id); const item = SHOP_ITEMS.find(i=>i.id===id);
      if(item && cur < item.max){ buyUpgrade(id); buildShopUI(targetId); }
    });
  });
}

function buildAchUI(targetId='ach-wrap'){
  const wrap=document.getElementById(targetId);if(!wrap)return;
  wrap.innerHTML=`<div class="ach-panel"><div class="ach-panel-title">🏆 ACHIEVEMENTS (${unlockedAch.size}/${ACHIEVEMENTS.length})</div>${
    ACHIEVEMENTS.map(a=>`<div class="ach-item"><div class="ach-item-icon${unlockedAch.has(a.id)?' unlocked':''}">${a.icon}</div><div class="ach-item-text"><div class="ach-item-name">${a.name}</div><div class="ach-item-cond">${a.desc}</div></div>${unlockedAch.has(a.id)?'<div style="color:#0f8;font-size:11px">✓</div>':''}</div>`).join('')
  }</div>`;
}

function buildDailyPanel(){
  const wrap=document.getElementById('daily-panel-wrap');if(!wrap)return;
  const seed=getTodaySeed();const best=readInt(LS.get(getDailyKey(),'0'));
  const d=new Date();
  wrap.innerHTML=`<div class="daily-panel"><div class="daily-title">📅 TODAY'S CHALLENGE</div>
    <div class="daily-info">${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日<br>每日固定种子 · 本地最佳</div>
    <div class="daily-best">今日最佳: ${best>0?fmt(best):'尚未挑战'}</div>
  </div>`;
}

function buildMainMenu(){
  overlay.innerHTML=`
    <h1>零界巡航 V5</h1>
    <div class="sub">Zero-Drift · DEFINITIVE EDITION</div>
    <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;justify-content:center">
      <button class="diff-btn easy" data-diff="easy">🟢 EASY</button>
      <button class="diff-btn normal" data-diff="normal">🔵 NORMAL</button>
      <button class="diff-btn hard" data-diff="hard">🔴 HARD</button>
    </div>
    <div id="diff-desc">${diffDescText[currentDiff]}</div>
    <div id="daily-panel-wrap"></div>
    <div id="shop-wrap"></div>
    <div id="ach-wrap"></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-bottom:12px">
      <button class="btn" id="startBtn">▶ 开始游戏</button>
      <button class="btn btn-secondary" id="endlessBtnMenu">∞ 无尽模式</button>
      <button class="btn btn-secondary" id="dailyBtn">📅 今日挑战</button>
      <button class="btn btn-secondary" id="clearSaveBtn" style="border-color:rgba(255,50,50,0.5);color:#f88;">🗑 清空存档</button>
    </div>`;
  overlay.style.display='flex';
  document.querySelectorAll('.diff-btn').forEach(btn=>{
    if(btn.dataset.diff===currentDiff)btn.classList.add('active');
    btn.addEventListener('click',()=>{document.querySelectorAll('.diff-btn').forEach(b=>b.classList.remove('active'));btn.classList.add('active');currentDiff=btn.dataset.diff;const dd=document.getElementById('diff-desc');if(dd){dd.textContent=diffDescText[currentDiff];dd.style.color=DIFFICULTY[currentDiff].color;}});
  });
  buildDailyPanel();buildShopUI();buildAchUI();
  document.getElementById('startBtn').addEventListener('click',()=>startGame(false));
  document.getElementById('endlessBtnMenu').addEventListener('click',()=>startGame(true));
  document.getElementById('dailyBtn').addEventListener('click',()=>startGame(false,getTodaySeed()));

  const clearBtn = document.getElementById('clearSaveBtn');
  if(clearBtn) clearBtn.addEventListener('click',()=>{
    if(confirm('确定要清空所有存档吗？金币、成就、战机、升级全部重置，不可恢复！')){
      LS.clear();
      location.reload();
    }
  });
}

hiScore=readInt(LS.get('hi','0'));hiEl.textContent=fmt(hiScore);
buildDailyPanel();buildShopUI();buildAchUI();
document.getElementById('startBtn').addEventListener('click',()=>startGame(false));
document.getElementById('endlessBtnMenu').addEventListener('click',()=>startGame(true));
document.getElementById('dailyBtn').addEventListener('click',()=>startGame(false,getTodaySeed()));

const clearBtnInit=document.getElementById('clearSaveBtn');
if(clearBtnInit) clearBtnInit.addEventListener('click',()=>{
  if(confirm('确定要清空所有存档吗？金币、成就、战机、升级全部重置，不可恢复！')){
    LS.clear();
    location.reload();
  }
});

/* ═══════════════════════════════════════════════
   MAIN LOOP
═══════════════════════════════════════════════ */
function update(){
  if(!gameRunning||gamePaused)return;
  scheduler.tick();
  if(!gameRunning)return;
  if(bombTimer>0&&--bombTimer===0)bombActive=false;
  if(bossWarning>0)bossWarning--;
  if(player.dead){updateParticles();updateHUD();return;}
  if(frameCount%2===0){updateStars();updateNebulae();}
  updatePlayer();updateSpawn();checkLevel();
  updateBoss();updateEnemies();updateBullets();updatePickups();updateParticles();
  updateObstacles();checkCollisions();
  if(!player.dead)updateUlt();
  updateHUD();
}

function draw(){
  ctx.clearRect(0,0,W,H);ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
  drawNebulae();drawStars();
  ctx.save();ctx.globalAlpha=0.03;ctx.strokeStyle='#08f';ctx.lineWidth=1;
  for(let x=0;x<W;x+=60){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
  for(let y=0;y<H;y+=60){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  ctx.restore();
  drawObstacles();drawBullets();
  drawUlt();
  enemies.forEach(e=>drawEnemy(e));
  drawBoss();drawPickups();drawPlayer();drawParticles();
  drawBombEffect();drawBossWarning();
}

function loop(now){
  clock.advance(now,gameRunning&&!gamePaused,()=>{frameCount++;update();return gameRunning&&!gamePaused;});
  draw();requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
})();
