import {waveCandidates,guestPool,guestOptions} from './ugSeedPlanner.mjs';
import {searchSeedWave} from './ugSeedSearch.mjs';
import {predictSeedTrip} from './ugSeedEngine.mjs';

import {forecast} from './ugSeedRange.mjs';

function solve(data,onProgress){
  const pool=guestPool(data);
  const trips=waveCandidates(data,pool);
  return searchSeedWave({...data,trips,predict:predictSeedTrip,
    guestOptions:pool.length?group=>guestOptions(data,pool,group):undefined,
    onProgress,cancelled:()=>false});
}

self.onmessage=async({data})=>{
  const progress=value=>self.postMessage({progress:value});
  try{
    const result=data.forecastState
      ? await forecast(data,data.forecastState,solve,progress)
      : await solve(data,progress);
    self.postMessage({result});
  }catch(error){
    self.postMessage({error:error.message||'SEED_WORKER_FAILED'});
  }
};
