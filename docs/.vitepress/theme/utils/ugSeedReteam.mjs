import {boxMembers} from './box.mjs';
import {availability} from './boxTeam/request.mjs';
import {partyIssue} from './boxTeam/party.mjs';
import {arceus,restingColours} from './ugSeedRules.mjs';
import {overQuota} from './undergroundBoxLoans.mjs';
import {rateLoan} from './undergroundBoxCandidates.mjs';
import {available} from './winModes.mjs';

// A third partner can be outside the opening slate. Rate free members once
// on visible themes only. The rating never contributes to the wave score.
function reserveLists({box,revision,used,shown}){
  const context={snapshot:'now',inCandy:box.factoryIndices?.map(i=>revision+':'+i)};
  const caves=available.underground.filter(c=>shown.includes(c.id));
  const members=box.shinyDex?boxMembers(box):box.mons;
  const free=members.map((m,index)=>({...m,index,key:revision+':'+index,restore:[]}))
    .filter(m=>!used.includes(m.index)&&!availability(m,'underground',null,context,box.linkTo));
  const ratings=free.map(m=>rateLoan(m,caves));
  return shown.map(theme=>ratings.slice().sort((a,b)=>b.scores[theme]-a.scores[theme]).map(r=>r.m));
}

function* partners(group,left,right,spares){
  // Retain a guest in its existing position, or keep one owner in place.
  for(const [pos,member] of group.team.entries()){
    if(group.trip.loan&&member.source!=='loan')continue;
    for(const team of [[left,right],[right,left]]){
      team.splice(pos,0,member);
      if(!partyIssue('underground',team))yield team;
    }
  }
  if(group.trip.loan)return;
  let count=0;
  for(const other of spares){
    const team=[left,right,other];
    if(partyIssue('underground',team))continue;
    yield team;
    if(++count===4)break;
  }
}

// Interleave lazy streams. An exhausted or infeasible stream costs no layout.
function* rotate(streams){
  let active=Array.from(streams);
  while(active.length){
    const next=[];
    for(const stream of active){
      const item=stream.next();
      if(item.done)continue;
      next.push(stream);
      yield item.value;
    }
    active=next;
  }
}

// The two single-guest quotes come from the already completed pass. They
// rank proposals only. The actual wave still needs its own plate prefixes.
const supreme=p=>p.left.result.geodes[4]+p.right.result.geodes[4];
const candy=p=>Math.round(p.left.result.adjustedCandy*100)+Math.round(p.right.result.adjustedCandy*100);
const priority=(a,b)=>supreme(b)-supreme(a)||candy(b)-candy(a);

function* rebuild(offers,leg,k,spares){
  for(const {left,right,layout} of offers){
    for(const team of partners(leg.group,left.member,right.member,spares)){
      yield layout.with(k,{...leg,group:{...leg.group,team}});
    }
  }
}

export function* reteamLayouts(bindings,reserved,input){
  const candidates=reserveLists(input),pairs=[];
  for(const {legs,lists} of bindings){
    const busy=legs.flatMap(l=>l.group.team.filter(m=>m.source!=='loan').map(m=>m.index));
    const colours=restingColours(input.box.mons,input.used.concat(busy));
    const spares=candidates.map(list=>list.filter(m=>!busy.includes(m.index)&&
      !(arceus(m)&&colours?.has(m.shiny))));
    for(let i=0;i<legs.length;i++)for(let j=i+1;j<legs.length;j++){
      // At most three nominated seats per side, one offer per released UID.
      const offers=[];
      for(const left of lists[i])for(const right of lists[j]){
        const l=left.choice.trip.loan,r=right.choice.trip.loan;
        if(l.owner===r.owner&&l.key===r.key)continue;
        const layout=legs.slice();
        layout[i]={...legs[i],group:left.choice};
        layout[j]={...legs[j],group:right.choice};
        if(!overQuota({},reserved.concat(layout.map(leg=>leg.group.trip))))offers.push({left,right,layout});
      }
      if(offers.length)pairs.push({legs,i,j,spares,offers:offers.sort(priority)});
    }
  }
  // One turn per visible donor pair, then per recipient within that pair.
  // Alternate bindings of the same three bays share a turn. Never interrupt
  // a price search to switch queues: only complete layouts can compete.
  const bays=new Map();
  pairs.sort((a,b)=>priority(a.offers[0],b.offers[0]));
  for(const {legs,i,j,spares,offers} of pairs){
    const pair=(1<<legs[i].slot)|(1<<legs[j].slot);
    if(!bays.has(pair))bays.set(pair,new Map());
    const receivers=bays.get(pair);
    for(const [k,leg] of legs.entries()){
      if(k===i||k===j)continue;
      if(!receivers.has(leg.slot))receivers.set(leg.slot,[]);
      receivers.get(leg.slot).push(rebuild(offers,leg,k,spares[leg.slot]));
    }
  }
  const turns=[];
  for(const receivers of bays.values()){
    const byReceiver=Array.from(receivers.values(),streams=>rotate(streams));
    turns.push(rotate(byReceiver));
  }
  yield* rotate(turns);
}
