const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const game=read('js/game.js').replace(/\}\)\(\);\s*$/, "globalThis.testApi={\n start:startGame,pause:togglePause,draw,end:triggerGameOver,\n step(){frameCount++;update();},queueLevel(){scheduler.after(132,nextLevel);},\n get(){return {coins,level,hp:player.hp,running:gameRunning,bossKills:stats.bossKills,endless:endlessMode,daily:isDailyMode};},\n move(slow){if(slow)obstacles.push({type:'slowzone',x:player.x,y:player.y,r:70,dead:false});keys.d=true;const x=player.x;updatePlayer();keys.d=false;return player.x-x;},\n boss(){const b={dead:false};killBoss(b);killBoss(b);},\n die(){player.hp=1;player.invincible=0;player.shield=false;hitPlayer();},\n seedTrace(){startGame(false,20261207);for(let i=0;i<12;i++){spawnEnemy();spawnPickup(10,10);}return {enemies:enemies.map(e=>[e.x,e.vx,e.vy,e.type,e.eliteType]),pickups:pickups.map(p=>[p.kind,p.weapon,p.buffKey])};}\n};\n})();\n");
const combat=game.replace('globalThis.testApi={',`
  globalThis.testApi={
    counter(){
      startGame();
      spawnBullet(player.x,player.y-17,0,0,'enemy','enemy');
      spawnBullet(player.x,player.y-22,0,0,'enemy','enemy');
      startBurst();
      dashStep();
      const result=[countered,drive,burstCooldown,bullets.filter(b=>b.owner==='enemy').length];
      powerUp(70);
      result.push(overdrive);
      startGame();
      return [...result,drive,overdrive,burstCooldown,burst,countered];
    },
    bounty(skill){
      startGame();
      const initial=coins;
      const target={x:player.x,y:100,w:24,h:24,hp:1,score:0,isBounty:true,bountyCoins:10};
      enemies.push(target);
      if(skill==='bomb')useBomb();
      if(skill==='charge')nukeCharge(1);
      if(skill==='beam'){ultCharge=ULT_MAX;useUlt();updateUlt();}
      killEnemy(target);
      return [stageKills,stats.totalKills,coins-initial];
    },
    healed(){
      startGame();
      bossMode=true;
      hitPlayer();
      player.hp=MAX_HP;
      killBoss({});
      return stats.bossNoDamage;
    },
    nextStage(){
      startGame();
      killBoss({});
      for(let i=0;i<135;i++)update();
      const frozen=choosing&&level===1;
      document.getElementById('cards').children[0].onclick();
      return frozen&&level===2&&!choosing&&mission===1;
    },
`);
const SOURCES=['js/core.js','js/storage.js','js/config.js','js/visuals.js'].map(read).join('\n')+'\nconst ZeroDrift=globalThis.ZeroDrift;\n'+combat;
function runRegression(load,check){
  const els=new Map(),listeners=new Map(),data=new Map([['tf2_ach','{bad'],['tf2_shop_hp','999'],['tf2_coins','-5'],['other_project','keep']]);
  const grad={addColorStop(){}};
  const ctx=new Proxy({createLinearGradient:()=>grad,createRadialGradient:()=>grad},{get:(o,k)=>k in o?o[k]:()=>{}});
  function el(id){if(!els.has(id))els.set(id,{children:[],appendChild(child){this.children.push(child);},style:{},dataset:{},classList:{add(){},remove(){}},getContext:()=>ctx,addEventListener(k,fn){listeners.set(id+':'+k,fn);},setAttribute(){},querySelectorAll:()=>[]});return els.get(id);}
  const document={createElement:()=>({}),getElementById:el,querySelectorAll:()=>[],addEventListener(k,fn){listeners.set('doc:'+k,fn);},hidden:false};
  const localStorage={get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
  const window={innerWidth:800,innerHeight:600,localStorage,addEventListener(k,fn){listeners.set('window:'+k,fn);}};
  const root={};
  const Z=load(root,window,document);
  Z.scene=Z.drawShip=Z.drawShots=()=>{};
  const tests=[];
  function t(name,fn){fn();tests.push(name);}
  const A=root.testApi;
  t('60/120 Hz fixed-step equivalence',()=>{for(const hz of [30,60,120,144]){const c=Z.createClock();let n=0;for(let i=0;i<=hz;i++)c.advance(i*1000/hz,true,()=>n++);check(n===60,hz+'Hz: '+n);}});
  t('rounded 60 Hz timestamps render one step per refresh',()=>{
    const clock=Z.createClock();
    clock.advance(0,true,()=>{});
    for(let i=1;i<=600;i++){
      const timestamp=Math.round(i*10000/60)/10;
      check(clock.advance(timestamp,true,()=>{})===1);
    }
  });
  t('scheduler cancellation and pause',()=>{const s=Z.createScheduler();let n=0;s.after(2,()=>n++);s.tick();check(n===0);s.clear();s.tick();check(n===0);s.after(1,()=>n++);s.tick();check(n===1);});
  t('storage validation and namespace isolation',()=>{check(Z.readArray('{bad').length===0);check(Z.readInt('999',3)===3);check(Z.readInt('-5')===0);const s=Z.createStorage(()=>localStorage);s.set('hi',10);s.clear();check(data.get('other_project')==='keep');check(!data.has('tf2_hi'));const blocked=Z.createStorage(()=>{throw Error('blocked');});blocked.set('a',4);check(blocked.get('a')==='4');});
  t('seeded RNG and extended spatial range',()=>{const a=Z.createRng(123),b=Z.createRng(123);for(let i=0;i<100;i++)check(a()===b());const g=Z.createGrid();const o={x:250,y:0};g.insert(o);check(g.query(0,0,300).includes(o));});
  t('menu initialization and basic game loop',()=>{check(A.get().coins===0);listeners.get('startBtn:click')();check(A.get().running);for(let i=0;i<300;i++)A.step();A.draw();check(Number.isFinite(A.get().hp));});
  t('pause freezes and restart clears tasks',()=>{A.start();A.queueLevel();A.pause();for(let i=0;i<150;i++)A.step();check(A.get().level===1);A.start();for(let i=0;i<150;i++)A.step();check(A.get().level===1);});
  t('slow zone changes movement speed',()=>{A.start();const normal=A.move(false);A.start();const slow=A.move(true);check(Math.abs(slow/normal-0.45)<1e-7,'slow ratio '+slow/normal);});
  t('boss death is idempotent',()=>{A.start();A.boss();check(A.get().bossKills===1);});
  t('daily run seed repeats enemy and pickup logic',()=>{const a=A.seedTrace(),b=A.seedTrace();check(JSON.stringify(a)===JSON.stringify(b));});
  t('death settlement runs once',()=>{A.start();A.die();for(let i=0;i<100;i++)A.step();check(!A.get().running);const c=A.get().coins;A.end();check(A.get().coins===c);});
  t('endless and daily menu entry',()=>{listeners.get('endlessBtnMenu:click')();check(A.get().endless);A.start(false,20261207);check(A.get().daily);});
  t('skill rewards settle exactly once',()=>{
    for(const skill of ['bomb','charge','beam'])assert.deepEqual(A.bounty(skill),[1,1,10]);
  });
  t('healing cannot restore a no-damage achievement',()=>check(!A.healed()));
  t('upgrade selection freezes combat until next mission',()=>check(A.nextStage()));
  t('one counter per dash, overdrive and restart',()=>{
    assert.deepEqual(A.counter(),[true,30,42,0,360,0,0,0,0,false]);
  });
  return tests;
}
function load(root,window,document){
  const run=new Function('globalThis','window','document','requestAnimationFrame','setTimeout','clearTimeout','location','confirm', SOURCES+'\n');
  run(root,window,document,()=>{},()=>1,()=>{}, {reload(){}},()=>true);
  return root.ZeroDrift;
}
for(const name of runRegression(load,(v,m)=>assert.ok(v,m)))console.log('PASS '+name);
