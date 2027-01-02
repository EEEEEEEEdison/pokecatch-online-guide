import {collectWave, confirmTrip, readWave, refreshOptions, waveInput, waveTime} from './ugSeedUi.mjs';
import {seedSlots,stateRows} from './ugSeedSlots.mjs';

export function summarize(rows) {
  const sum = fn => rows.reduce((v,r)=>v+fn(r),0);
  return {
    count:rows.length, ms:waveTime(rows), floors:sum(r=>r.floor),
    geodes:Array.from({length:5},(_,i)=>sum(r=>r.geodes[i])),
    candy:sum(r=>r.candy*(100+r.bonus))/100,
    shards:sum(r=>r.shards*(1+r.bonus/100)),
    estimated:rows.some(r=>r.bonus>0)
  };
}

export function combine(waves) {
  const sum = fn => waves.reduce((v,w)=>v+fn(w),0);
  return {
    count:sum(w=>w.count), ms:sum(w=>w.ms), floors:sum(w=>w.floors),
    geodes:Array.from({length:5},(_,i)=>sum(w=>w.geodes[i])),
    candy:sum(w=>Math.round(w.candy*100))/100, shards:sum(w=>w.shards), estimated:waves.some(w=>w.estimated)
  };
}

// Legacy four-bay consumer. Progress requests use seedSlots(input).samples.
export const sampleCount=8;
export function scenarioScreen(state, sample, depth) {
  const choices=refreshOptions(state);
  const permutation=depth%2 ? [3,1,4,7] : [0,1,3,4];
  // Stride 3 would visit only three of nine themes on a three-bay screen.
  const stride=depth%2 && choices.length%3!==0 ? 3 : 1;
  let k=0;
  return state.shown.map((theme,i)=>state.pending.some(r=>r.slot===i)
    ? choices[(permutation[k++]+sample*stride+depth)%choices.length] : theme);
}

// Begin with the proposed dispatch already locked. The full planner sees
// only one new screen at a time. Never quote an unfinished path as a low.
export async function forecast(input, pending, solve, report, range={}) {
  const layout=seedSlots(input);
  const {slots,limit,samples}=layout;
  const {start=0,end=samples}=range;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>samples)
    throw new RangeError('INVALID_RANGE');
  const bays=pending.pending.map(r=>r.slot);
  if(new Set(bays).size!==bays.length||
    bays.some(i=>!Number.isInteger(i)||i<0||i>=slots)||
    !Number.isFinite(pending.elapsed)||pending.elapsed<0||
    pending.pending.some(row=>!Number.isFinite(row.ms)||row.ms<0))
    throw new RangeError('INVALID_PREFIX');
  // Even a terminal wave has to fit its original prefix and day clock.
  stateRows(input.seed,pending.shown,pending.used,pending.plates,pending.sent-bays.length,bays.length,layout);
  const fits=pending.elapsed+waveTime(pending.pending)<86400000;
  const paths=[];
  let calls=0;
  for(let sample=start;sample<end;sample++){
    const waves=[];
    let state=pending, depth=0;
    while(fits&&state.sent<limit){
      state=collectWave(state,scenarioScreen(state,sample,depth++));
      let rows;
      try {
        const args={...waveInput(input,state),borrowTier:input.borrowTier};
        if(input.progress)args.progress=input.progress;
        const result=await solve(args);
        calls+=result.stats.predictCalls;
        if(result.trips.length>Math.min(slots,limit-state.sent))throw new RangeError('INVALID_PREFIX');
        rows=readWave(input,state,result);
      } catch(e) {
        if(e.message==='NO_SEED_TEAM'||e.message==='DAY_LIMIT'||e.message==='LIMIT')break;
        throw e;
      }
      for(const row of rows)state=confirmTrip(input.seed,state,row);
      waves.push(summarize(rows));
    }
    if(fits&&state.sent===limit)paths.push(combine(waves));
    // A partial sample can still widen any of the seven ranges.
    report({done:sample-start+1,total:end-start});
  }
  return {paths,calls};
}

// Paths contain only future trips. Add the known waves once, then take
// extrema of complete route totals rather than summing wave extrema.
export function dailyTotals(current,final,range){
  if(final)return [current];
  if(!range?.finished)return [];
  return range.paths.map(path=>combine([current,path]));
}
