(function(root){
'use strict';
const DIFFICULTY={
  easy:{name:'EASY',playerHP:20,playerSpeed:6,enemyShootMin:110,enemyShootMax:200,enemyBulletSpeed:2.8,bossBaseHP:55,bossHPPerLevel:18,bossShootBase:70,bossShootPhaseDec:7,spawnDelayBase:80,spawnDelayReduce:3,scoreMult:0.8,color:'#0f0'},
  normal:{name:'NORMAL',playerHP:10,playerSpeed:5,enemyShootMin:60,enemyShootMax:130,enemyBulletSpeed:4,bossBaseHP:80,bossHPPerLevel:30,bossShootBase:50,bossShootPhaseDec:10,spawnDelayBase:60,spawnDelayReduce:4,scoreMult:1.0,color:'#0af'},
  hard:{name:'HARD',playerHP:6,playerSpeed:4.5,enemyShootMin:30,enemyShootMax:70,enemyBulletSpeed:5.5,bossBaseHP:120,bossHPPerLevel:50,bossShootBase:30,bossShootPhaseDec:12,spawnDelayBase:40,spawnDelayReduce:5,scoreMult:1.6,color:'#f44'}
};

const SHOP_ITEMS=[
  {id:'hp',icon:'❤️',name:'护体强化',desc:'初始HP +2（最多3次）',cost:150,max:3,effect:()=>{}},
  {id:'speed',icon:'🚀',name:'推进器升级',desc:'移速 +0.5（最多3次）',cost:120,max:3,effect:()=>{}},
  {id:'bomb',icon:'💣',name:'弹药补给',desc:'初始炸弹 +1（最多3次）',cost:100,max:3,effect:()=>{}},
  {id:'pickup',icon:'🧲',name:'磁铁系统',desc:'道具吸附范围 ×2',cost:200,max:1,effect:()=>{}},
  {id:'shield',icon:'🛡️',name:'应急护盾',desc:'初始携带护盾（最多2次）',cost:180,max:2,effect:()=>{}},
  {id:'score',icon:'⭐',name:'得分加成',desc:'所有得分 ×1.2',cost:300,max:2,effect:()=>{}},
  {id:'wingman1', icon:'🛸', name:'一号僚机', desc:'花费解锁第1架僚机跟随射击', cost:500, max:1, effect:()=>{}},
  {id:'wingman2', icon:'🛸', name:'二号僚机', desc:'花费解锁第2架僚机+散射升级', cost:1000, max:1, effect:()=>{}},
  {id:'ship_viper',   icon:'🐍', name:'毒蛇战机',  desc:'双翼夹击射击，火力提升',    cost:2000,  max:1, effect:()=>{}},
  {id:'ship_phoenix', icon:'🔥', name:'凤凰战机',  desc:'扇形5发火焰弹，压制力强',   cost:6000,  max:1, effect:()=>{}},
  {id:'ship_phantom', icon:'👻', name:'幻影战机',  desc:'三连激光，高频精准打击',    cost:8000, max:1, effect:()=>{}},
  {id:'ship_titan',   icon:'⚙️', name:'泰坦战机',  desc:'螺旋散射，全屏覆盖',       cost:8000, max:1, effect:()=>{}},
];

const ACHIEVEMENTS=[
  {id:'first_kill',icon:'💥',name:'初露锋芒',desc:'击杀第一个敌人',cond:s=>s.totalKills>=1},
  {id:'combo20',icon:'⚡',name:'连击之王',desc:'达成20连击',cond:s=>s.maxCombo>=20},
  {id:'nodamage',icon:'🛡',name:'金刚不坏',desc:'通关一个Boss未受伤',cond:s=>s.bossNoDamage},
  {id:'allweapons',icon:'🎒',name:'武器收藏家',desc:'一局内使用全部7种武器',cond:s=>s.weaponsUsed>=7},
  {id:'boss3',icon:'👑',name:'战神',desc:'击败3个Boss',cond:s=>s.bossKills>=3},
  {id:'score100k',icon:'💎',name:'百万英雄',desc:'单局得分超过100000',cond:s=>s.score>=100000},
  {id:'kill100',icon:'🔥',name:'百杀先锋',desc:'单局击杀100个敌人',cond:s=>s.totalKills>=100},
  {id:'level5',icon:'🌟',name:'老兵',desc:'通关第5关',cond:s=>s.level>=5},
  {id:'endless10',icon:'♾',name:'无尽之路',desc:'无尽模式坚持到关卡10',cond:s=>s.endlessLevel>=10},
  {id:'daily',icon:'📅',name:'每日一战',desc:'完成今日挑战',cond:s=>s.dailyDone},
];

const SHIPS = {
  default: { name:'标准战机', icon:'🛩', color:'#0af', wingColor:'#068', shootMode:'default', cooldown:8 },
  viper: { name:'毒蛇战机', icon:'🐍', color:'#0f8', wingColor:'#074', shootMode:'viper', cooldown:7 },
  phoenix: { name:'凤凰战机', icon:'🔥', color:'#f84', wingColor:'#a40', shootMode:'phoenix', cooldown:12 },
  phantom: { name:'幻影战机', icon:'👻', color:'#a0f', wingColor:'#608', shootMode:'phantom', cooldown:6 },
  titan: { name:'泰坦战机', icon:'⚙️', color:'#fa0', wingColor:'#840', shootMode:'titan', cooldown:18 },
};

const WEAPONS={
  normal:{name:'NORMAL',icon:'🔫',color:'#0ff',duration:Infinity,maxLevel:3},
  spread:{name:'SPREAD',icon:'🌀',color:'#0f8',duration:600,maxLevel:3},
  laser:{name:'LASER',icon:'⚡',color:'#ff0',duration:400,maxLevel:3},
  homing:{name:'HOMING',icon:'🎯',color:'#f80',duration:500,maxLevel:3},
  flame:{name:'FLAME',icon:'🔥',color:'#f40',duration:450,maxLevel:3},
  triple:{name:'TRIPLE',icon:'💣',color:'#a0f',duration:550,maxLevel:3},
  wave:{name:'WAVE',icon:'🌊',color:'#08f',duration:500,maxLevel:3},
};

const BASE_ENEMY_TYPES=[
  {type:'fighter',w:24,h:28,hp:1,speed:1.5,score:10,color:'#f4a',shape:'fighter'},
  {type:'bomber',w:34,h:30,hp:3,speed:0.9,score:25,color:'#fa4',shape:'bomber'},
  {type:'scout',w:18,h:20,hp:1,speed:2.5,score:15,color:'#4af',shape:'scout'},
  {type:'heavy',w:40,h:36,hp:6,speed:0.6,score:50,color:'#f44',shape:'heavy'},
  {type:'zigzag',w:20,h:22,hp:1,speed:2,score:20,color:'#af4',shape:'fighter'},
];

const ELITE_VARIANTS=[
  {eliteType:'shielded',hpMult:2,scoreMult:3,color:'#88f',shieldHp:2,label:'🛡'},
  {eliteType:'teleporter',hpMult:1.5,scoreMult:2.5,color:'#f8f',label:'⚡'},
  {eliteType:'splitter',hpMult:2,scoreMult:3,color:'#f84',label:'💥'},
  {eliteType:'bounty', hpMult:4, scoreMult:1, color:'#ff0', label:'💰', isBounty:true},
];
root.ZeroDrift.config={DIFFICULTY,SHOP_ITEMS,ACHIEVEMENTS,SHIPS,WEAPONS,BASE_ENEMY_TYPES,ELITE_VARIANTS};
})(globalThis);
