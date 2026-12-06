/* Preserve tf2_ save keys; fall back to session memory on storage errors. */
(function(root){
  'use strict';
  const Z=root.ZeroDrift=root.ZeroDrift||{};
  Z.createStorage=function(access,prefix='tf2_'){
    const cache=new Map();
    return {
      get(k,d=''){if(!cache.has(k)){try{const v=access().getItem(prefix+k);cache.set(k,v===null?d:v);}catch{cache.set(k,d);}}
        return cache.get(k);},
      set(k,v){const value=String(v);cache.set(k,value);try{access().setItem(prefix+k,value);}catch{}},
      clear(){cache.clear();try{const s=access(),keys=[];for(let i=0;i<s.length;i++){const key=s.key(i);if(key&&key.startsWith(prefix))keys.push(key);}for(const key of keys)s.removeItem(key);}catch{}}
    };
  };
  Z.readInt=function(value,max=Number.MAX_SAFE_INTEGER){const s=String(value);if(!/^\d+$/.test(s))return 0;const n=Number(s);return Number.isSafeInteger(n)?Math.min(max,n):0;};
  Z.readArray=function(value){try{const a=JSON.parse(value);return Array.isArray(a)?a:[];}catch{return [];}};
})(globalThis);
