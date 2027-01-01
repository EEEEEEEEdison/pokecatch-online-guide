import { poolLimit } from './boxTeam/blockPool.mjs';
import { correctionFor } from './ugSeedUi.mjs';
import { seedSlots } from './ugSeedSlots.mjs';
import { cursors } from './ugSeedDays.mjs';
import { waveSnapshot } from './ugSeedWaveSnapshot.mjs';

// The prompt has already called waveRoster
// once and bound the day. Its original Box can be a Vue proxy: retain that
// exact object for the receipt and use only the returned roster for planning.
export function reviewedWaveClient({box:original,seed,roster,revision},device){
  if(!roster||!device?.waveRoster||!device.progressSource||!device.checkProgressReceipt)
    throw new RangeError('UNSUPPORTED_PROGRESS');
  function checkDay(){
    const record=cursors.get(seed);
    if(!record?.grant||record.revision!==revision||!seed.progress)throw new RangeError('STALE');
    device.checkProgressReceipt(seed,record);
    // Badge eligibility belongs to this receipt, outside the six progress fields.
    const flag=record.layout?.trainerRoll;
    if(typeof flag!=='boolean')throw new RangeError('INVALID_PROGRESS');
    return flag;
  }
  const trainerRoll=checkDay();
  const source=device.progressSource(original,seed);
  if(!source)throw new RangeError('UNSUPPORTED_PROGRESS');
  const box=Object.defineProperty({...roster},'undergroundSeed',{value:seed});
  seedSlots({box,seed,progress:seed.progress});
  async function runWave(args){
    if(checkDay()!==trainerRoll||args.box!==box||args.seed!==seed||args.revision!==revision||
       args.progress!==seed.progress||args.source!==undefined||args.trainerRoll!==undefined)
      throw new RangeError('STALE');
    return dispatch(waveSnapshot(args,source,trainerRoll),args);
  }
  return {box,runWave};
}

// Each refresh route is independent. Keep all waves of a route in one
// worker, and merge contiguous slices in sample order, never finish order.
export async function runSeedWave({signal,onProgress,box,seed,workerLimit,goal,focus,...options}){
  if(options.source!==undefined||options.trainerRoll!==undefined||seed?.progress!==undefined)
    throw new RangeError('UNSUPPORTED_PROGRESS');
  const {undergroundSeed,undergroundDevice,undergroundReserve,...stock}=box;
  return dispatch({...options,box:stock,seed},{signal,onProgress,workerLimit,seed});
}

async function dispatch(request,{signal,onProgress,workerLimit,seed}){
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  const payload=JSON.parse(JSON.stringify(request));
  // Only the detached planning copy uses an explicitly confirmed opening.
  // stateRows still rejects any other mismatch at the first dispatch.
  const state=request.forecastState??request;
  const correction=correctionFor(seed,state.shown);
  if(correction){
    if(state.sent-(state.pending?.length??0)===seed.sent)payload.seed.shown=[...state.shown];
    if(payload.forecastState && correction.sentScreen)
      payload.forecastState.sentScreen=[...correction.sentScreen];
  }
  const sampleCount=payload.forecastState?seedSlots(payload).samples:1;
  const width=payload.forecastState?Math.min(sampleCount,poolLimit(workerLimit)):1;
  if(width===1)return runWorker(payload,signal,onProgress);

  const group=new AbortController();
  const stop=()=>group.abort();
  signal?.addEventListener('abort',stop,{once:true});
  let done=0;
  const report=()=>onProgress?.({done:++done,total:sampleCount});
  const boundary=i=>Math.floor(i*sampleCount/width);
  try{
    const parts=await Promise.all(Array.from({length:width},(_,i)=>{
      const sampleRange={start:boundary(i),end:boundary(i+1)};
      return runWorker({...payload,sampleRange},group.signal,report);
    }));
    return {paths:parts.flatMap(part=>part.paths),calls:parts.reduce((n,part)=>n+part.calls,0)};
  }finally{
    signal?.removeEventListener('abort',stop);
    stop();
  }
}

// Stop synchronous combat immediately on cancellation. The finite seed
// rows stay out of ordinary result caches.
function runWorker(payload,signal,onProgress){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./ugSeed.worker.mjs',import.meta.url),{type:'module'});
    function finish(error,value){
      signal?.removeEventListener('abort',abort);
      worker.terminate();
      if(error)reject(error);
      else resolve(value);
    }
    const abort=()=>finish(new DOMException('Aborted','AbortError'));
    signal?.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data})=>{
      if(data.progress)onProgress?.(data.progress);
      else if(data.error)finish(new Error(data.error));
      else finish(null,data.result);
    };
    worker.onerror=worker.onmessageerror=()=>finish(new Error('SEED_WORKER_FAILED'));
    try{worker.postMessage(payload);}
    catch(error){finish(error);}
  });
}
