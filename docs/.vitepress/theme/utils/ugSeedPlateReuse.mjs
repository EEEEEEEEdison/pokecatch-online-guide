import {freePlates} from './ugSeedEngineLoot.mjs';
import {seedProgress} from './ugSeedProgress.mjs';
import {targets} from './ugBoxModel.mjs';

const types=freePlates([]),{starts,themes}=targets.underground;
const caves=themes.map(t=>t.key);
const supported=types.length===17&&caves.length<=16&&starts.length<=8;
const rowStamp=row=>JSON.stringify([row.n,row.plan,row.fight]);
const tripStamp=q=>JSON.stringify([q.theme,q.fromFloor,q.team,q.forms,q.night,q.friendship]);

// Exact 30-bit key: material slot (2), cave (4), start (3), count - 1 (4),
// available types (17). freePlates always returns the canonical pool order.
function listKey(slot,q,count,available){
  const cave=caves.indexOf(q.theme),start=starts.indexOf(q.fromFloor);
  if(!supported||cave<0||start<0)return -1;
  let mask=0;
  for(const name of available)mask|=1<<types.indexOf(name);
  return (slot<<28)|(cave<<24)|(start<<21)|((count-1)<<17)|mask;
}

// One solve shares 32,768 entries across at most four departures. The
// directory takes 128 KiB, key/offset pages at most 256 KiB and ordered
// names at most 512 KiB (16 bytes per entry, since one plate must remain).
function plateLists(){
  let index,entries=0,bytes=0;
  const records=[],names=[];
  function locate(key){
    let at=Math.imul(key,0x9e3779b1)>>>16;
    for(let i=0;i<64;i++){
      const id=index[at]-1;
      if(id<0)return ~at;
      if(records[id>>>8][(id&255)*2]===key)return id;
      at=(at+1)&65535;
    }
    // Outside the range of complemented bucket positions. Do not evict.
    return -65537;
  }
  function get(key){
    if(!index||key<0)return;
    const id=locate(key);
    if(id<0)return;
    let offset=records[id>>>8][(id&255)*2+1];
    const result=[],count=1+((key>>>17)&15);
    for(let i=0;i<count;i++,offset++)result.push(types[names[offset>>>12][offset&4095]]);
    return result;
  }
  function put(key,plates){
    if(key<0||entries===32768||plates.length!==1+((key>>>17)&15))return;
    index??=new Uint16Array(65536);
    const found=locate(key);
    if(found>=0||found===-65537)return;
    const at=(entries&255)*2;
    if(at===0)records.push(new Uint32Array(512));
    const page=records[entries>>>8];
    page[at]=key;
    page[at+1]=bytes;
    for(const name of plates){
      if((bytes&4095)===0)names.push(new Uint8Array(4096));
      names[bytes>>>12][bytes&4095]=types.indexOf(name);
      bytes++;
    }
    index[~found]=++entries;
  }
  return {get,put};
}

// Wrap only a verified progress predictor. The search owns the first results
// and material objects. Never reuse their identities between solves.
export function reuseSeedPlates(view,predict){
  const {reserved}=seedProgress(view);
  const rows=new WeakMap(),firsts=new WeakMap(),lists=plateLists();
  let slots=0;
  function initial(q){
    const result=predict(q),{row}=q,stamp=rowStamp(row);
    let state=rows.get(row);
    if(!state||stamp!==state.stamp||row.loot53!==state.loot){
      // A changed stream invalidates the first results for this row. Its old
      // slot is never assigned again, even if the original data is restored.
      rows.delete(row);
      if(slots===4)return result;
      state={stamp,loot:row.loot53,slot:slots++};
      rows.set(row,state);
    }
    const available=freePlates(q.plates,reserved),count=result.plates.length;
    if(available.length>count){
      firsts.set(result,{state,trip:tripStamp(q)});
      if(count)lists.put(listKey(state.slot,q,count,available),result.plates);
    }
    return result;
  }
  initial.reprice=(q,first)=>{
    const ref=firsts.get(first);
    if(!ref||rows.get(q.row)!==ref.state||q.row.loot53!==ref.state.loot||
       rowStamp(q.row)!==ref.state.stamp||tripStamp(q)!==ref.trip)return predict.reprice(q,first);
    const available=freePlates(q.plates,reserved),count=first.plates.length;
    // An empty pool skips two draws and can change other rewards. Require
    // strict spare capacity in both pools, including the zero-drop case.
    if(available.length<=count)return predict.reprice(q,first);
    if(!count)return first;
    // With spare capacity each drop consumes two draws. Equal drop counts
    // share the ordered names for this prefix, never another team's outcome.
    const key=listKey(ref.state.slot,q,count,available),plates=lists.get(key);
    if(plates)return {...first,plates};
    const result=predict.reprice(q,first);
    lists.put(key,result.plates);
    return result;
  };
  return initial;
}
