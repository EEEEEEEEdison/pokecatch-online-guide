// Empty seed rows, no battle inputs. Detached from the choice of search order.
import assert from 'node:assert/strict';
import {sample,mockWave} from './ug-seed-play.fixture.mjs';
import {initialTeams} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {guestPool,withGuest} from '../docs/.vitepress/theme/utils/ugSeedPlanner.mjs';

export const ids=team=>team.map(m=>m.source==='loan'?'g':m.index).join('/');
export function fourBays(slots=[0,1,2,3]){
  const {box,seed,revision}=sample();
  const input={box,seed,revision,friendship:15,borrowTier:2,shown:seed.shown,used:[],sent:0,plates:seed.plates,keepSlots:true};
  const {trips}=mockWave(input,slots,[]);
  const groups=initialTeams(box,revision,trips,input.shown,[],15,[]);
  const guest=guestPool(input).find(m=>groups.every(g=>withGuest(input,g,m,0)));
  assert.ok(guest);
  const offer=g=>g.trip.loan?[]:[withGuest(input,g,guest,0)].filter(Boolean);
  return {input:{...input,trips,guestOptions:offer},groups};
}

// Four possible plate sets after the first departure. Each subsequent layout
// must price its starts under each surviving prefix. All donor seats tie.
export function hand(input,target){
  const seen=new Set();
  const quote=({row,theme,team,plates,fromFloor})=>{
    const pos=row.n-input.seed.n;
    const order=ids(team),guest=order.includes('g');
    const plate=pos===0&&({25:'ice',50:'rock',75:'water'})[fromFloor];
    const exact=pos===target.leg&&theme===input.trips[pos].theme&&order===target.order;
    if(exact)seen.add(fromFloor+'|'+plates.join(','));
    const hit=exact&&fromFloor===75&&plates.includes('ice');
    return {floor:201,cleared:200,ms:1000,geodes:[0,0,0,0,hit?2:1],shards:0,
      candy:guest?100:106,plates:plate?[plate]:[]};
  };
  quote.reprice=quote;
  return {quote,seen};
}
export const later={leg:1,order:'3/6/9'};
export const deeper={leg:2,order:'3/0/8'};
