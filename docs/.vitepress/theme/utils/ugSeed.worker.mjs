import {waveCandidates} from './ugSeedPlanner.mjs';
import {searchSeedWave} from './ugSeedSearch.mjs';
import {predictSeedTrip} from './ugSeedEngine.mjs';

self.onmessage=async({data})=>{
  try{
    const trips=waveCandidates(data);
    // Taking a plate changes later drops, but never the combat rolls.
    const prices=new WeakMap();
    function predict(input){
      const quote=predictSeedTrip.split(input);
      const first=quote(input.plates);
      prices.set(first,quote);
      return first;
    }
    predict.reprice=({plates},first)=>prices.get(first)(plates);
    const result=await searchSeedWave({...data,trips,predict,
      onProgress:progress=>self.postMessage({progress}),cancelled:()=>false});
    self.postMessage({result});
  }catch(error){
    self.postMessage({error:error.message||'SEED_WORKER_FAILED'});
  }
};
