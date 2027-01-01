import {targets} from './ugBoxModel.mjs';
import {undergroundMultiplier} from './winFloors.mjs';
import {drawPool,checkedLoot} from './undergroundLootTables.mjs';

const cave=targets.underground;
const loot=cave.loot;
const plateOrder=targets.types.filter(type=>type!=='normal');

// These are the four words *after* the exporter's derivation. Do not
// hash, xor, advance or reseed them with the pit number.
export function seedDraw(words){
  let [a,b,c,d]=words;
  return ()=>{
    const value=(a+b+d)>>>0;
    a=b^(b>>>9);
    b=(9*c)>>>0;
    c=((c<<21|c>>>11)+value)>>>0;
    d=(d+1)>>>0;
    return value/4294967296;
  };
}

// A floor has its own block, including skipped floors. Never truncate
// the numerator to the 32 bits used by the plan and combat streams.
export function decodeLoot(text){
  if(typeof text!=='string'||text.length!==195068)throw new RangeError('INVALID_SEED_LOOT');
  let bytes;
  try{bytes=atob(text);}catch{throw new RangeError('INVALID_SEED_LOOT');}
  if(bytes.length!==146300||btoa(bytes)!==text)throw new RangeError('INVALID_SEED_LOOT');
  for(let i=0;i<bytes.length;i+=7)if(bytes.charCodeAt(i)>31)throw new RangeError('INVALID_SEED_LOOT');
  return (floor,index)=>{
    if(!Number.isInteger(floor)||floor<1||floor>1000||!Number.isInteger(index)||index<0||index>=(floor%10?19:38))throw new RangeError('SEED_LOOT_OVERFLOW');
    const p=7*(19*(floor-1+Math.floor((floor-1)/10))+index);
    let x=bytes.charCodeAt(p);
    for(let i=1;i<7;i++)x=x*256+bytes.charCodeAt(p+i);
    return x/9007199254740992;
  };
}

export function freePlates(plates,reserved=[]){
  if(!Array.isArray(plates)||plates.some(p=>!plateOrder.includes(p)))throw new RangeError('INVALID_SEED_PLATES');
  return plateOrder.filter(p=>!plates.includes(p)&&!reserved.includes(p));
}

function table(items,weight){
  let total=0;
  const weights=items.map(weight);
  for(const w of weights)total+=w;
  return r=>{
    // Repeated subtraction matches native rounding at a bucket boundary.
    let x=r*total;
    for(let i=0;i<weights.length;i++)if((x-=weights[i])<0)return items[i];
    return items.at(-1);
  };
}
function buildBands(flags){
  return checkedLoot().bands.map((_,i)=>{
    const pick=guard=>{
      const select=table(drawPool(loot,i,guard,flags),entry=>entry.weight);
      return r=>select(r).item;
    };
    return {wall:pick(false),guard:pick(true)};
  });
}
let fullBands;
const byProfile=new WeakMap();
export function seedLootBands(profile){
  if(profile===undefined)return fullBands??=buildBands();
  if(!byProfile.has(profile))byProfile.set(profile,buildBands(profile.flags));
  return byProfile.get(profile);
}

// A sub-pool costs one draw even when only one entry remains. The
// aggregate does not credit a fossil as a candy or as a geode.
export function seedSubdrop(profile,item,roll){
  const list=item.kind==='fossil'?profile.fossils:profile.of[item.id];
  return list[Math.floor(roll*list.length)];
}

// The fallback is reserved only if an actual plate was available.
export function takeSeedPlate(available,theme,next){
  if(!available.length)return;
  const type=table(available,k=>theme.types.includes(k)?loot.plateTheme:1)(next());
  available.splice(available.indexOf(type),1);
  next();
  return type;
}

// Reprice from the first dug floor whenever the prefix changes. Exhausting
// the plates skips two draws and can change later loot on the same floor.
export function seedRewards(sample,theme,fromFloor,cleared,available,profile){
  const bands=seedLootBands(profile);
  const multiplier=undergroundMultiplier(fromFloor);
  const result={geodes:[0,0,0,0,0],shards:0,candy:0,plates:[]};
  let band,index,floor;
  const next=()=>sample(floor,index++);
  function pick(select,guard){
    const item=select(next());
    switch(item.kind){
      case 'money':break;
      case 'shards':
        result.shards+=loot.shards[band]*(guard?loot.guardMult:1);
        break;
      case 'geode':result.geodes[item.tier]++;break;
      case 'item':
      case 'fossil':{
        const roll=next();
        const selected=profile?seedSubdrop(profile,item,roll):item.id;
        if(selected==='rare-candy')result.candy++;
        break;
      }
      case 'plate':{
        const type=takeSeedPlate(available,theme,next);
        if(type)result.plates.push(type);
        break;
      }
      default:throw new RangeError('UNSUPPORTED_SEED_LOOT');
    }
  }
  function group(select,count,guard){
    for(let j=0;j<count;j++){
      next(); // First loop test is unconditional but still consumes one roll.
      pick(select,guard);
      if(next()<multiplier-1){
        pick(select,guard);
        next(); // Terminal loop test.
      }
    }
  }
  for(floor=fromFloor;floor<=cleared;floor++){
    index=0;
    band=loot.bands.findLastIndex(f=>floor>=f);
    next(); // Coin rounding.
    group(bands[band].wall,loot.wallRolls,false);
    if(floor%cave.guard===0){
      const shards=loot.guardShards[band]*multiplier;
      result.shards+=Math.floor(shards)+Number(next()<shards%1);
      group(bands[band].guard,loot.guardRolls,true);
    }
  }
  return result;
}
