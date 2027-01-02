import {waveOpenings,guestPool,guestOptions} from './ugSeedPlanner.mjs';
import {searchSeedWave} from './ugSeedSearch.mjs';
import {predictSeedTrip,createProgressSeedPredictor as progressFactory} from './ugSeedEngine.mjs';
import {reuseSeedPlates} from './ugSeedPlateReuse.mjs';
import {seedLoanCycle} from './ugSeedLoanCycle.mjs';
import {matchesSeed} from './ugSeedRules.mjs';
import {forecast} from './ugSeedRange.mjs';

function solve(data,onProgress,predict){
  const pool=guestPool(data);
  const {trips,owned}=waveOpenings(data,pool);
  return searchSeedWave({...data,trips,owned,predict,compareStarts:true,
    guestOptions:pool.length?group=>guestOptions(data,pool,group):undefined,
    onProgress,cancelled:()=>false});
}

export function seedHandler(post,predict,createProgressSeedPredictor){
  const progress=value=>post({progress:value});
  return async({data})=>{
    try{
      if(!matchesSeed(data.seed))throw new RangeError('SEED_VERSION');
      // A receipt stays on the main thread. Neither a ticket property nor a
      // partial context enables the progress path. Standalone test solvers
      // can consume bare projections.
      const {source,progress:projection,trainerRoll}=data;
      if(data.seed.progress!==undefined||(!source&&trainerRoll!==undefined)||
        (source!==undefined&&(!projection||!createProgressSeedPredictor))||
        (projection!==undefined&&!source&&(createProgressSeedPredictor||predict===predictSeedTrip)))
        throw new RangeError('UNSUPPORTED_PROGRESS');
      if(source&&typeof trainerRoll!=='boolean')throw new RangeError('INVALID_PROGRESS');
      // A forecast visits several waves per sample. Their plate prefixes
      // differ even within a single segment. Keep reprice on the same
      // predictor as the first quote, but never share it across solves.
      function predictor({box,borrowTier,plates}){
        if(!source)return predict;
        const view={source,box,progress:projection,trainerRoll,borrowTier,plates};
        const price=createProgressSeedPredictor(view);
        // Injected predictors can have different price semantics.
        return createProgressSeedPredictor===progressFactory && !data.loanCycle
          ?reuseSeedPlates(view,price):price;
      }
      const plan=(input,report)=>solve(input,report,predictor(input));
      let result;
      if(data.forecastState)result=await forecast(data,data.forecastState,plan,progress,data.sampleRange);
      else if(data.loanCycle)result=await seedLoanCycle(data,{predict:predictor(data),onProgress:progress});
      else result=await plan(data,progress);
      post({result});
    }catch(error){
      post({error:error.message||'SEED_WORKER_FAILED'});
    }
  };
}

self.onmessage=seedHandler(message=>self.postMessage(message),predictSeedTrip,progressFactory);
