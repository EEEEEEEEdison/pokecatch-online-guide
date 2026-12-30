import {collectWave, confirmTrip, readWave, refreshOptions, waveInput, waveTime} from './ugSeedUi.mjs';

export function summarize(rows) {
  const sum = fn => rows.reduce((v,r)=>v+fn(r),0);
  return {
    count:rows.length, ms:waveTime(rows), floors:sum(r=>r.floor),
    geodes:Array.from({length:5},(_,i)=>sum(r=>r.geodes[i])),
    candy:sum(r=>r.candy*(1+r.bonus/100)),
    shards:sum(r=>r.shards*(1+r.bonus/100)),
    estimated:rows.some(r=>r.bonus>0)
  };
}

export function combine(waves) {
  const sum = fn => waves.reduce((v,w)=>v+fn(w),0);
  return {
    count:sum(w=>w.count), ms:sum(w=>w.ms), floors:sum(w=>w.floors),
    geodes:Array.from({length:5},(_,i)=>sum(w=>w.geodes[i])),
    candy:sum(w=>w.candy), shards:sum(w=>w.shards), estimated:waves.some(w=>w.estimated)
  };
}

// The first refresh uses a balanced rotation. Each of the eight eligible
// themes visits each released bay once. These scenarios never consume or
// predict a game refresh. Retain the real order of all unoccupied bays.
export const sampleCount=8;
export function scenarioScreen(state, sample, depth) {
  const choices=refreshOptions(state);
  const permutation=depth%2 ? [3,1,4,7,2,6,0,5] : [0,1,3,4,6,2,5,7];
  let k=0;
  return state.shown.map((theme,i)=>state.pending.some(r=>r.slot===i)
    ? choices[(permutation[k++]+sample*(depth%2?3:1)+depth)%8] : theme);
}

// Begin with the proposed dispatch already locked. The full planner sees
// only one new screen at a time. Never quote an unfinished path as a low.
export async function forecast(input, pending, solve, report) {
  const values=[];
  let calls=0;
  for(let sample=0;sample<sampleCount;sample++){
    let state=pending, supreme=0, depth=0;
    while(state.sent<10){
      state=collectWave(state,scenarioScreen(state,sample,depth++));
      let result;
      try {
        result=await solve({...waveInput(input,state),borrowTier:input.borrowTier});
      } catch(e) {
        if(e.message==='NO_SEED_TEAM'||e.message==='DAY_LIMIT')break;
        throw e;
      }
      calls+=result.stats.predictCalls;
      const rows=readWave(input,state,result);
      for(const row of rows){
        state=confirmTrip(input.seed,state,row);
        supreme+=row.geodes[4];
      }
    }
    if(state.sent===10)values.push(supreme);
    report({done:sample+1,total:sampleCount,values:[...values]});
  }
  return {values,calls};
}
