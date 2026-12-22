import {randomStream} from './winFloors.mjs';
import {available} from './winModes.mjs';
import {orderedTeam,validateDay} from './boxTeam/request.mjs';

export const themes=available.underground.map(x=>x.id);
const sum=(xs,f)=>xs.reduce((s,x)=>s+f(x),0);
const visits=s=>s.wave+Number(s.bays.some(b=>b.job!=null));
// Return an exclusion set to the pool in reverse priority order, as in
// Underground.theme / send. The seed is a scenario, never a save RNG.
export function drawTheme(seed,...groups){
  const roll=randomStream(seed)();
  for(let count=groups.length;count>=0;count--){
    const excluded=new Set(groups.slice(0,count).flat());
    const pool=themes.filter(key=>!excluded.has(key));
    if(pool.length)return pool[Math.floor(roll*pool.length)];
  }
}
const keyFor=(seed,slot,i)=>seed+7919*slot+104729*i;
function reveal(bays,slot,seed){
  const b=bays[slot],other=bays.filter((_,i)=>i!==slot);
  if(!b.theme||bays.some((x,i)=>i!==slot&&x.theme===b.theme&&(x.job!=null||i<slot))){
    b.theme=drawTheme(keyFor(seed,slot,b.n),other.map(x=>x.theme),other.map(x=>x.next));
    b.conditional=true;
  }
}
function launch(state,slot,row,seed){
  const bays=state.bays.slice(),b=bays[slot],other=bays.filter((_,i)=>i!==slot);
  const excludes=[[b.theme],other.map(x=>x.theme),other.map(x=>x.next)];
  const hypothesis=b.forecast[b.n];
  const next=hypothesis&&!excludes.flat().includes(hypothesis)?hypothesis:
    drawTheme(keyFor(seed,slot,b.n+1),...excludes);
  const trip={...row,slot,wave:state.wave,start:state.now,end:state.now+row.minutes,
    conditional:b.conditional,projectedNext:next};
  bays[slot]={...b,job:state.trips.length,next,n:b.n+1};
  const used=new Set(state.used);
  for(const key of row.order)used.add(key);
  return {...state,trips:[...state.trips,trip],bays,used,eq:state.eq+row.eq};
}
function collect(state,time,seed){
  const trips=state.trips.slice(),bays=state.bays.map(b=>({...b}));
  for(const b of bays){
    if(b.job==null||trips[b.job].end>time)continue;
    trips[b.job]={...trips[b.job],claim:time};
    b.job=null;b.theme=b.next;b.next=null;b.conditional=true;
  }
  for(const [i,b] of bays.entries())if(b.job==null)reveal(bays,i,seed);
  return {...state,bays,trips,wave:state.wave+1,now:time};
}

export function checkDay(scope,trips){
  if(trips.length>scope.target.maxTrips)return 'TRIP_COUNT';
  // B1 refuses partial days at the count guard. Keep the real target and
  // validate all other constraints here until the shared contract accepts them.
  const used=new Set(),busy=new Map(),waves=new Set();
  let lastWave=-1,lastStart=0;
  for(const t of trips){
    const r=orderedTeam(scope,t);
    if(r.status!=='ready')return r.reason;
    if(!Number.isInteger(t.wave)||t.wave<0||!Number.isInteger(t.slot)||t.slot<0||
      t.slot>=scope.target.slots||waves.has(t.wave+':'+t.slot))return 'INVALID_SLOT';
    if(![t.start,t.end,t.claim].every(Number.isFinite)||t.start<(busy.get(t.slot)??0)||
      t.end<t.start||t.claim<t.end)return 'SLOT_TIME';
    if(t.start<lastStart||t.wave<lastWave||(t.wave===lastWave&&t.start!==lastStart))return 'WAVE_TIME';
    lastStart=t.start;lastWave=t.wave;
    busy.set(t.slot,t.claim);waves.add(t.wave+':'+t.slot);
    for(const k of t.order){
      if(used.has(k))return 'REUSED_TODAY';
      used.add(k);
    }
  }
  if(trips.length===scope.target.maxTrips){
    const checked=validateDay(scope,trips);
    if(checked.status!=='ready')return checked.reason;
  }
  return null;
}

// Resume only from a prefix of this solver's own template, not under.used.
// Keep trips that are still out until their next collection.
export function initialState(scope,visible,seed,resume){
  const trips=resume?.trips??[],now=resume?.now??0;
  if(resume&&(resume.revision!==scope.stock.revision||!Array.isArray(trips)||
    !Number.isFinite(now)||now<0||trips.some(t=>t.start>now||!Number.isFinite(t.eq))||
    checkDay(scope,trips)))throw new RangeError('INVALID_PREFIX');
  const bays=Array.from({length:scope.target.slots},(_,i)=>({
    n:0,forecast:visible.filter((_,j)=>j>=scope.target.slots&&j%scope.target.slots===i),theme:visible[i],conditional:!visible[i],job:null,next:null
  }));
  for(const [j,t] of trips.entries()){
    const b=bays[t.slot];b.n++;
    if(t.claim>now){
      b.job=j;b.theme=t.theme;b.next=t.projectedNext;
    }
  }
  const known=bays.filter(b=>b.theme).map(b=>b.theme);
  if(new Set(known).size!==known.length)throw new RangeError('CONFLICTING_THEMES');
  bays.forEach((b,i)=>{if(b.job==null)reveal(bays,i,seed);});
  const returns=new Set(trips.filter(t=>t.claim<=now).map(t=>t.claim));
  return {now,bays,trips:trips.map(t=>({...t,protected:true})),eq:sum(trips,t=>t.eq),
    wave:trips.length?Math.max(returns.size,...trips.map(t=>t.wave+1)):0,
    used:new Set(trips.flatMap(t=>t.order))};
}
function finish(state){
  const end=Math.max(state.now,...state.trips.map(t=>t.end));
  const trips=state.trips.map(t=>t.claim<=state.now?t:{...t,claim:end});
  const returns=[...new Set(trips.map(t=>t.claim))].sort((a,b)=>a-b);
  return {trips,count:trips.length,returns,visits:returns.length,minutes:end,eq:state.eq,
    shards:sum(trips,t=>t.shards),geodeEq:sum(trips,t=>t.geodeEq),
    geodes:Array.from({length:5},(_,i)=>sum(trips,t=>t.geodes[i])),
    changes:sum(trips,t=>t.changes?.length??0),conditional:trips.some(t=>t.conditional)};
}
export function comparePlans(a,b,easy){
  return b.count-a.count||(easy?a.visits-b.visits:0)||b.eq-a.eq||
    a.visits-b.visits||a.minutes-b.minutes||a.changes-b.changes;
}

// Same fixed-wave rule as scripts/verify-ug-waves.py. A theme is usable
// only if it is visible after *every* possible refresh of the previous wave.
const all=(1<<themes.length)-1;
const bit=theme=>1<<themes.indexOf(theme);
const mask=keys=>keys.reduce((m,k)=>m|bit(k),0);
const size=Array.from({length:all+1},(_,m)=>m.toString(2).split('1').length-1);
function guaranteedAfter(known,sent,slots){
  // The first (6 - slots) distinct rolls exhaust all absent themes.
  // Until then only idle caves are guaranteed to remain visible.
  return size[sent]>=themes.length-slots ? all^sent : known&~sent;
}

// Count future visits assuming enough teams. Keep a feasible short route
// in the beam even when a valuable early single would strand the other trips.
function visitBound(slots){
  const memo=new Map();
  function remaining(known,sent,left){
    if(!left)return 0;
    const id=known*100+sent*10+left;
    if(memo.has(id))return memo.get(id);
    let min=Infinity;
    if(sent){
      const next=sent>=themes.length-slots?themes.length-sent:known-sent;
      if(next)min=1+remaining(next,1,left-1);
    }
    if(sent<known)min=Math.min(min,remaining(known,sent+1,left-1));
    memo.set(id,min);
    return min;
  }
  return remaining;
}

function closeWave(s,slots){
  return {...s,now:s.end,wave:s.wave+1,known:guaranteedAfter(s.known,s.sent,slots),sent:0,
    trips:s.trips.map(t=>t.claim===undefined?{...t,claim:s.end}:t)};
}

export function planWaves(initial,rows,{limit,window,width,easy=false}){
  const slots=initial.bays.length,opening=initial.bays.map(b=>b.theme);
  const remaining=visitBound(slots);
  const first={...initial,known:mask(opening),sent:0,end:initial.now,packed:true};
  // A saved v0.9.2 first dispatch can finish as a single batch. Its
  // projectedNext is a guess and must never select a subsequent cave.
  const active=first.trips.filter(t=>t.claim>first.now);
  if(active.length){
    first.known=guaranteedAfter(first.known,mask(active.map(t=>t.theme)),slots);
    first.now=first.end=Math.max(...active.map(t=>t.end));
    first.trips=first.trips.map(t=>t.claim>initial.now?{...t,claim:first.now}:t);
  }
  let best=finish(first),frontier=[first],expanded=0,pruned=0;
  const rank=(a,b)=>Number(b.feasible)-Number(a.feasible)||(easy?a.bound-b.bound:0)||
    b.eq-a.eq||a.bound-b.bound||a.end-b.end;
  for(let n=first.trips.length;n<limit&&frontier.length;n++){
    const next=new Map();
    for(const source of frontier){
      for(const state of source.sent?[source,closeWave(source,slots)]:[source]){
        const {known,now,wave}=state;
        for(const [theme,options] of rows){
          const flag=bit(theme);
          if(!(known&flag)||state.sent&flag)continue;
          const sent=state.sent|flag;
          const bound=wave+1+remaining(size[known],size[sent],limit-n-1);
          // A later wave is matched by cave name, never by predicted bay.
          // slot is then only a distinct position for the shared validator.
          const slot=wave===0?opening.indexOf(theme):size[state.sent];
          for(const row of options){
            const end=now+row.minutes;
            if(end>window||row.order.some(key=>state.used.has(key)))continue;
            expanded++;
            const used=new Set([...state.used,...row.order]);
            const finishAt=Math.max(state.end,end);
            const id=[...used].sort().join(',')+'|'+[known,sent,now,finishAt,wave].join('/');
            const eq=state.eq+row.eq;
            if(next.has(id)&&next.get(id).eq>=eq)continue;
            next.set(id,{used,known,sent,now,wave,eq,end:finishAt,bound,feasible:Number.isFinite(bound),
              packed:state.packed&&row.packed,trips:[...state.trips,{...row,slot,wave,start:now,end,conditional:false}]});
          }
        }
      }
    }
    const sorted=[...next.values()].sort(rank);
    frontier=sorted.slice(0,width);
    const pack=sorted.find(s=>s.packed);
    const fast=sorted.reduce((a,b)=>!a||b.end<a.end?b:a,null);
    for(const s of [pack,fast])if(s&&!frontier.includes(s))frontier.push(s);
    pruned+=sorted.length-frontier.length;
    for(const state of frontier){
      const plan=finish(state);
      if(comparePlans(plan,best,easy)<0)best=plan;
    }
  }
  // Present the opening in the same bay order as the player's inputs.
  if(!initial.trips.length)best.trips.sort((a,b)=>a.wave-b.wave||a.slot-b.slot);
  return {...best,expanded,pruned};
}

// Enumerate dispatch/collection decisions, not just independent trips.
// The exact mode is restricted by the caller to tiny diagnostic pools.
export function planDay(initial,rows,{limit,window,seed,width=64,easy=false,greedy=false}){
  let frontier=[initial],best=finish(initial),expanded=0,pruned=0;
  for(let n=initial.trips.length;n<limit&&frontier.length;n++){
    const next=new Map();
    for(const source of frontier){
      const active=source.bays.filter(b=>b.job!=null).map(b=>source.trips[b.job].end);
      const states=[source];
      for(const at of new Set(active.map(t=>Math.max(t,source.now)))){
        if(at>source.now||active.some(t=>t<=source.now))states.push(collect(source,at,seed));
      }
      for(const state of states){
        for(const [i,b] of state.bays.entries()){
          if(b.job!=null)continue;
          for(const row of rows.get(b.theme)??[]){
            if(state.now+row.minutes>window||row.order.some(k=>state.used.has(k)))continue;
            const child=launch(state,i,row,seed);
            expanded++;
            // Different past orders are interchangeable only with identical
            // remaining inventory, clocks, current and pending cave themes.
            const id=[...child.used].sort().join(',')+'|'+[child.now,child.wave,...child.bays.map(x=>
              [x.theme,x.next,x.n,x.job==null?'':child.trips[x.job].end].join('/'))].join('|');
            if(!next.has(id)||next.get(id).eq<child.eq)next.set(id,child);
          }
          if(greedy)break;
        }
        if(greedy&&next.size)break;
      }
    }
    const rank=(a,b)=>(easy?visits(a)-visits(b):0)||b.eq-a.eq||visits(a)-visits(b)||a.now-b.now;
    const all=[...next.values()].sort(rank);
    if(!all.length)break;
    frontier=all.slice(0,width);
    if(!greedy&&all.length>width){
      // Retain an extendable packing and a fast schedule even when early
      // high-value rows would consume every useful substitute.
      const pack=all.find(s=>s.trips.every(t=>t.protected||t.packed));
      const fast=all.reduce((a,b)=>a.now+a.trips.at(-1).end<=b.now+b.trips.at(-1).end?a:b);
      for(const s of [pack,fast])if(s&&!frontier.includes(s))frontier.push(s);
    }
    pruned+=all.length-frontier.length;
    for(const state of frontier){
      const plan=finish(state);
      if(comparePlans(plan,best,easy)<0)best=plan;
    }
  }
  return {...best,expanded,pruned};
}
