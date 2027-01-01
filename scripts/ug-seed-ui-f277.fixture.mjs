// Synthetic in-memory fixtures. No seed material, save or battle invocation.
import {sample} from './ug-seed-play.fixture.mjs';
import {kindOf,mockAnswer} from './ug-seed-cycle-fixture.mjs';
import {deviceSource} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';

export const limits=[0,8,9,10,10];
export function example(slots,sent=0,borrowed=0){
  const input=sample(sent);
  const {box,seed}=input;
  box.underground={extra:slots-1,slots,best:150,top:150};
  box.eliteProgress={access:{underground:true,regions:['kanto','johto','hoenn','sinnoh']}};
  Object.assign(seed,deviceSource,{shown:seed.shown.slice(0,slots),used:seed.used.slice(0,3*sent-borrowed),
    rows:seed.rows.slice(0,limits[slots]-sent)});
  const progress={v:1,open:31,done:15,fossils:1,plate:true,side:null};
  Object.defineProperties(seed,{progress:{value:progress},priorGuests:{value:borrowed}});
  return {...input,progress,priorGuests:borrowed};
}
export function fixed(args,cap=Infinity){
  const slots=args.box.underground.slots;
  const limit=limits[slots], routes=12-slots;
  if(kindOf(args)==='range'){
    const count=limit-args.forecastState.sent;
    for(let done=1;done<=routes;done++)args.onProgress({done,total:routes});
    const paths=Array.from({length:routes},(_,i)=>({count,ms:120000*count,floors:200*count,
      geodes:[i,0,1,2,1],shards:100*count,candy:20*count,estimated:false}));
    return {paths,calls:0};
  }
  const n=Math.min(cap,slots,limit-args.sent);
  const order=Array.from({length:n},(_,i)=>slots-1-i);
  return mockAnswer(args,order,args.friendship==null?[]:[0]);
}
