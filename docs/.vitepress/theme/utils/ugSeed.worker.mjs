import {waveCandidates,guestPool,guestOptions} from './ugSeedPlanner.mjs';
import {searchSeedWave} from './ugSeedSearch.mjs';
import {predictSeedTrip} from './ugSeedEngine.mjs';

self.onmessage=async({data})=>{
  try{
    const pool=guestPool(data);
    const trips=waveCandidates(data,pool);
    const result=await searchSeedWave({...data,trips,predict:predictSeedTrip,
      guestOptions:pool.length?group=>guestOptions(data,pool,group):undefined,
      onProgress:progress=>self.postMessage({progress}),cancelled:()=>false});
    self.postMessage({result});
  }catch(error){
    self.postMessage({error:error.message||'SEED_WORKER_FAILED'});
  }
};
