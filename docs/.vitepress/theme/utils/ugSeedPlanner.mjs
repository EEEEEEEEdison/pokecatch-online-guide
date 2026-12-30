import {inventory,availability} from './boxTeam/request.mjs';
import {ownedSlate} from './undergroundBoxCandidates.mjs';
import {partyIssue} from './boxTeam/party.mjs';

// Assign distinct teams to the visible bays. Skipping a team keeps its
// all-cave mean in reserve. No future cave, loot draw or battle is inspected.
function match({teams,ratings},shown,fromFloor){
  const states=new Map([[0,{score:0,trips:[]}]]);
  for(const team of teams){
    const scores=team.map(m=>ratings.get(m));
    for(const [mask,state] of [...states]){
      for(const [slot,theme] of shown.entries()){
        const next=mask|1<<slot;
        if(mask===next)continue;
        const score=state.score+scores.reduce((v,r)=>v+r.scores[theme]-r.mean,0);
        if(states.has(next)&&score<=states.get(next).score)continue;
        const ordered=[...scores].sort((a,b)=>b.scores[theme]-a.scores[theme]);
        const trip={theme,slot,fromFloor,order:ordered.map(r=>r.m.key),bans:ordered.map(r=>r.m.ban)};
        states.set(next,{score,trips:[...state.trips,trip]});
      }
    }
  }
  return [...states.values()].sort((a,b)=>b.trips.length-a.trips.length||b.score-a.score)[0].trips
    .sort((a,b)=>a.slot-b.slot).map((trip,dispatchOrder)=>({...trip,dispatchOrder}));
}

export function waveCandidates({box,revision,shown,used,sent,trips=[]}){
  const stock=inventory(revision,box);
  const context={snapshot:'now',inCandy:stock.factory};
  const away=new Set(used);
  const free=stock.members.filter((m,i)=>!away.has(i)&&
    !availability(m,'underground',null,context,stock.linkTo));
  const remaining=stock.underground.maxTrips-sent;
  const starts=stock.underground.starts;
  // Ordinary plans can include hypothetical guests, recalled members or a
  // different opening. Only inherit an executable, disjoint owned wave.
  const keys=new Set(free.map(m=>m.key));
  if(trips.length&&trips.length<=remaining&&new Set(trips.map(t=>t.slot)).size===trips.length&&
    trips.every(t=>!t.loan&&shown[t.slot]===t.theme&&starts.includes(t.fromFloor)&&
      t.order.length===3&&t.order.every(k=>keys.delete(k))&&
      !partyIssue('underground',t.order.map(k=>stock.byKey.get(k)))))return trips;
  const limit=Math.min(remaining,Math.floor(free.length/3));
  if(!limit)throw new RangeError('NO_SEED_TEAM');
  const slate=ownedSlate(free,limit);
  if(!slate.teams.length)throw new RangeError('NO_SEED_TEAM');
  return match(slate,shown,Math.max(...starts));
}
