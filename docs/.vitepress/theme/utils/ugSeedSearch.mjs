import { restingColours, claimColour } from './ugSeedRules.mjs';
import { formRoster } from './ugSeedArceus.mjs';
import { reteamLayouts } from './ugSeedReteam.mjs';
import { joinWave } from './ugSeedWaveJoin.mjs';
import { undergroundStarts } from './box.mjs';
import { partyIssue } from './boxTeam/party.mjs';
import { availability } from './boxTeam/request.mjs';
import { loanIssue } from './boxTeam/loans.mjs';
import { dispatchMembers, overQuota } from './undergroundBoxLoans.mjs';
import { seedSlots, stateRows, checkLoanRegion } from './ugSeedSlots.mjs';
import { friendBonus, geodeValue } from './undergroundBoxLoot.mjs';

const tiers = [0, 1, 15, 40, 80];
const dayMs = 86400000;
const distinct = a => new Set(a).size === a.length;
const requireState = (ok, reason) => { if (!ok) throw new RangeError(reason); };

// The guest cycle prices a fixed wave with the same locks, scoring and
// dispatch snapshots as the main search, without running its permutations.
export {stateRows,initialTeams,credited,aggregate,select,materialize};

// Resolve the original party once, including the actual dex, loan snapshot and final bans.
// Exchanges only move the complete member objects, never an isolated species or attack list.
function initialTeams(box, revision, trips, shown, used, friendship, priorLoans, progress) {
  const colours = restingColours(box.mons, used);
  const context = {snapshot:'now', inCandy:box.factoryIndices?.map(i => revision + ':' + i)};
  const locked = new Set(used.map(i => revision + ':' + i));
  const levels = undergroundStarts(box.underground);
  const reserved = priorLoans.map(loan => ({loan}));
  for (const loan of priorLoans) locked.add('loan:' + revision + ':' + loan.owner + ':' + loan.key);
  requireState(!overQuota({}, [...reserved, ...trips]), 'LOAN_QUOTA');
  requireState(distinct(trips.map(t => t.slot)), 'INVALID_SCREEN');
  return trips.map((t,index) => {
    requireState(!t.protected && t.order.length === 3 && Number.isInteger(t.slot) && t.slot>=0 &&
      t.slot<shown.length && shown[t.slot] === t.theme && levels.includes(t.fromFloor),
      'INVALID_TRIP');
    if (t.loan) {
      if(progress)checkLoanRegion(box,t.loan);
      const matches = t.borrowTier === undefined ? friendBonus(t.loan.points) === friendBonus(friendship)
        : tiers[t.borrowTier] === friendship;
      requireState(matches, 'INVALID_FRIENDSHIP');
    }
    const team = dispatchMembers(box, t);
    const issue = partyIssue('underground', team);
    requireState(!issue, issue);
    for (const m of team) {
      const guest = m.source === 'loan';
      const key = guest ? 'loan:' + revision + ':' + m.owner + ':' + m.loanKey : revision + ':' + m.index;
      requireState(m.key === key, 'STALE_REVISION');
      requireState(!locked.has(key), 'REUSED_TODAY');
      if (!guest) requireState(claimColour(colours, m), 'REUSED_TODAY');
      locked.add(key);
      const reason = guest ? loanIssue(m, {loanDay:'today'}, box.linkTo)
        : availability(m, 'underground', {}, context, box.linkTo);
      requireState(!reason, ['DAYCARE','UNDERGROUND_BUSY','FACTORY_BUSY'].includes(reason) ? 'OCCUPIED' : reason);
    }
    return {index, trip:t, team};
  });
}

// Keep the original all-layout pass bounded. Reuse the same legal member
// exchange in the subsequent fixed-order pass, including final move bans.
function* trades(a,b) {
  for (const [i,left] of a.team.entries()) for (const [j,right] of b.team.entries()) {
    if (left.source === 'loan' || right.source === 'loan') continue;
    const x = a.team.slice(), y = b.team.slice();
    x[i] = right;
    y[j] = left;
    if (partyIssue('underground', x) || partyIssue('underground', y)) continue;
    yield [{...a,team:x},{...b,team:y}];
  }
}

function exchangePair(baseline, byOrder, primaryOnly) {
  const [a,b] = baseline ? baseline.legs.slice()
    .sort((l,r) => compare(l.result,r.result,primaryOnly)).map(l=>l.group) : byOrder;
  return [a,b];
}

function exchanges(original, [a,b]) {
  return Array.from(trades(a,b),([x,y])=>original.with(a.index,x).with(b.index,y));
}

// Reuse single-guest quotes for nominations only. Keep one offer per released
// individual, even when the incumbent beats or ties every offer on its own.
function nominate(releases,group,choice,result){
  const member=group.team[choice.team.findIndex(m=>m.source==='loan')];
  const prior=releases.get(member.key);
  if(!prior||compare(result,prior.result)>0)releases.set(member.key,{member,choice,result});
}

// Four teams give six donor pairs and two possible recipients per pair.
// Up to six in-slate orders and four reserve partners per recipient. The
// whole extra pass shares this allowance, even with multiple bindings.
const reteamLimit=6*2*(6+4);

function orders(items, size) {
  if (!size) return [[]];
  return items.flatMap((x,i) => orders(items.filter((_,j) => i !== j), size-1).map(rest => [x,...rest]));
}

function credited(raw, n, friendship, held) {
  const {floor,cleared,ms,geodes,shards,candy,plates} = raw;
  requireState(Number.isInteger(cleared) && floor === Math.min(1000,cleared+1) &&
    Number.isSafeInteger(ms) && ms > 0 && geodes.length === 5 &&
    [shards,candy,...geodes].every(x => Number.isFinite(x) && x >= 0) &&
    distinct(plates) && plates.every(p => !held.includes(p)), 'INVALID_SEED_RESULT');
  const fb = friendBonus(friendship);
  // The native claim rounds stochastically. Never report these expectations as raw receipts.
  return {n,floor,cleared,ms,geodes:[...geodes],shards,candy,plates:[...plates],friendship,fb,
    adjustedShards:shards*(1+fb), adjustedCandy:candyUnits(candy,fb)/100, bonusEstimated:fb>0};
}

// Raw candy is integral. Accumulate hundredths, including the borrowed leg's
// exact percentage once. No rounded receipts or binary-float sums decide ties.
const candyUnits=(raw,fb)=>raw*(100+Math.round(100*fb));
const units=r=>candyUnits(r.candy,r.fb);
function aggregate(legs) {
  const geodes = [0,0,0,0,0];
  let shards=0, hundredths=0, ms=0;
  for (const {result:r} of legs) {
    for (let i=0;i<5;i++) geodes[i]+=r.geodes[i];
    shards+=r.adjustedShards;
    hundredths+=units(r);
    ms=Math.max(ms,r.ms);
  }
  return {legs,geodes,shards,hundredths,candy:hundredths/100,ms,scores:[geodes[4]]};
}

// Positive means a wins. Keep the first candidate for a complete tie.
function compare(a,b,primaryOnly=false) {
  return a.geodes[4]-b.geodes[4] || (primaryOnly?0:(a.hundredths??units(a))-(b.hundredths??units(b)));
}
function select(plans,primaryOnly=false) {
  let best;
  for (const plan of plans) {
    if (!best || compare(plan,best,primaryOnly)>0) best=plan;
  }
  return best;
}

function materialize(plan, start) {
  return plan.legs.map(({group,slot,theme,result},dispatchOrder) => {
    const {trip,team}=group;
    const order=team.map(m=>m.key);
    const minutes=result.ms/60000;
    const geodeEq=geodeValue(result.geodes);
    // Build a new dispatch snapshot. The old histogram, clock and experimental
    // move gains describe a different run and must not leak into the seeded result.
    return {order,slot,theme,dispatchOrder,fromFloor:trip.fromFloor,bans:team.map(m=>[...m.ban]),
      ...(trip.loan && {loan:trip.loan,loanShinyBonus:trip.loanShinyBonus,borrowTier:trip.borrowTier}),
      experienceKeys:team.filter(m=>m.source!=='loan').map(m=>m.key),
      start,end:start+minutes,claim:start+plan.ms/60000,minutes,
      meanFloor:result.cleared,cleared:result.cleared-trip.fromFloor+1,
      geodes:result.geodes,geodeEq,shards:result.adjustedShards,eq:geodeEq+result.adjustedShards,
      candy:result.adjustedCandy,fb:result.fb,seedResult:result};
  });
}

// Optional predict.reprice(input, firstRaw) can reuse combat for a new occupied-plate
// set. A plain predictor remains valid: call it only on distinct full price keys.
// No cached predictor input, private seed row or previous wave escapes this invocation.
export async function searchSeedWave({
  box, seed=box.undergroundSeed, revision, shown=seed.shown, used=seed.used, plates=seed.plates,
  sent=seed.sent, trips, owned, night=false, friendship=0,
  predict, onProgress, cancelled, priorLoans=[], elapsedMs, swap=true, keepSlots=false, guestOptions,
  dispatchSearch='joint',compareStarts=true,progress
}) {
  function check() {
    if (cancelled?.()) throw new DOMException('Aborted','AbortError');
  }
  check();
  const layout=seedSlots({box,seed,progress});
  requireState(trips?.length>0 && trips.length<=layout.slots,'INVALID_TRIP');
  requireState(tiers.includes(friendship),'INVALID_FRIENDSHIP');
  const n=trips.length, rows=stateRows(seed,shown,used,plates,sent,n,layout);
  const startMs=elapsedMs ?? Math.round((trips[0].start??0)*60000);
  requireState(Number.isSafeInteger(startMs) && startMs>=0 && startMs<dayMs,'DAY_LIMIT');
  const original=initialTeams(box,revision,trips,shown,used,friendship,priorLoans,progress);
  const alternate=owned&&initialTeams(box,revision,owned,shown,used,friendship,priorLoans,progress);
  const byOrder=original.slice().sort((a,b)=>(a.trip.dispatchOrder??a.index)-(b.trip.dispatchOrder??b.index));
  const slots=byOrder.map(g=>g.trip.slot);
  const teams=orders(byOrder.map(g=>g.index),n);
  const bays=orders(keepSlots ? slots : [...slots,...shown.map((_,i)=>i).filter(i=>!slots.includes(i))],n);
  const roster=formRoster(box);
  const cache=new Map(), plans=[];
  // Keep the actual team and bay of each new cell, without parsing cache
  // keys or retaining a second copy of every plate-dependent result.
  const observed=swap && n>1 && dispatchSearch==='joint' ? [] : null;
  let pending,interrupted;
  const stats={cells:0,prices:0,reused:0,predictCalls:0,repriceCalls:0,layouts:0,overTime:0,swaps:0,refinements:0,refineOverTime:0,orders:0,orderOverTime:0};
  let tick=performance.now();
  async function quote(group,i,slot,held) {
    const theme=shown[slot], row=rows[i], {team,trip}=group;
    const key=[i,theme,trip.fromFloor,...team.map(m=>m.key)].join('|');
    let cell=cache.get(key);
    if (!cell) {
      cell={prices:new Map()};
      cache.set(key,cell);
      observed?.push({i,slot,group,prices:cell.prices});
      stats.cells++;
    }
    const prefix=held.slice().sort().join(',');
    if (cell.prices.has(prefix)) {
      stats.reused++;
      return cell.prices.get(prefix);
    }
    const input={row,theme,fromFloor:trip.fromFloor,team,...roster(team),plates:[...held],night,friendship:trip.loan?friendship:0};
    if(progress)input.progress=progress;
    check();
    let raw;
    if (cell.first && predict.reprice) {
      stats.repriceCalls++;
      raw=await predict.reprice(input,cell.first);
    } else {
      stats.predictCalls++;
      raw=await predict(input);
    }
    check();
    const result=credited(raw,row.n,input.friendship,held);
    cell.first??=raw;
    cell.prices.set(prefix,result);
    pending?.add(result);
    stats.prices++;
    return result;
  }

  // Estimate nine swaps until the two rankings nominate their exchange pairs.
  // Publish progress only on this bounded search, never partial team recommendations.
  const perGroup=teams.length*bays.length;
  const loanSteps=guestOptions && swap && n>1 && dispatchSearch==='joint' ? n : 0;
  let total=perGroup*((swap && n>1?10:1)+(alternate?1:0))+loanSteps;
  const levels=compareStarts ? undergroundStarts(box.underground) : [];
  const starts=new WeakMap();
  function options(group) {
    if(!starts.has(group))starts.set(group,[group,...levels
      .filter(f=>f!==group.trip.fromFloor)
      .map(fromFloor=>({...group,trip:{...group.trip,fromFloor}}))]);
    return starts.get(group);
  }

  // For a fixed assignment the next ticket depends on the plate set, not
  // earlier floors. Every leg must fit the same remaining wave time (max).
  // A better tied prefix can change which members will be exchanged later.
  // Retain its input for a lazy replay of the original first-Supreme winner.
  const ties=new WeakMap();
  async function price(layout,primaryOnly=false,priceLimit=Infinity) {
    let changed=false;
    let states=[{held:plates,legs:[],count:0,hundredths:0}];
    for(const [i,leg] of layout.entries()){
      const next=new Map();
      for(const state of states)for(const group of options(leg.group)){
        // Discard an unfinished layout, never score an unquoted leg as zero.
        if(stats.prices>=priceLimit){
          // Don't introduce a candidate from the unfinished final layout.
          // Hits from completed layouts remain eligible.
          interrupted=pending;
          return;
        }
        const {slot}=leg;
        const result=await quote(group,i,slot,state.held);
        if(startMs+result.ms>=dayMs)continue;
        const held=[...state.held,...result.plates];
        const key=i===n-1?'':held.slice().sort().join(',');
        const count=state.count+result.geodes[4];
        const hundredths=state.hundredths+units(result);
        const prior=next.get(key);
        if(prior && prior.count>count)continue;
        if(prior && prior.count===count){
          if(primaryOnly||prior.hundredths>=hundredths)continue;
          changed=true;
        }
        if(prior)next.delete(key);
        next.set(key,{held,count,hundredths,legs:[...state.legs,{group,slot,theme:shown[slot],result}]});
      }
      if(!next.size)return;
      states=[...next.values()];
    }
    const plan=aggregate(states[0].legs);
    if(changed)ties.set(plan,layout);
    return plan;
  }

  // Changing a tied winner can steer greedy swaps and guest replacements
  // away from a later Supreme. Preserve the old route, sharing the quote
  // cache. Only replay starts for its chosen layout, never the entire grid.
  let winner,diverged=false;
  async function pick(candidates,primaryOnly=false){
    const best=select(candidates);
    if(!best)return;
    if(!winner||compare(best,winner)>0)winner=best;
    const first=select(candidates,true);
    const layout=ties.get(first);
    if(first!==best||layout)diverged=true;
    if(!primaryOnly)return best;
    return layout?price(layout,true):first;
  }

  async function visit(groups) {
    // Only the two winners of each group can survive either comparison.
    let best,first;
    for (const order of teams) for (const pits of bays) {
      check();
      const plan=await price(order.map((g,i)=>({group:groups[g],slot:pits[i]})));
      stats.layouts++;
      if (plan) {
        if(!first || compare(plan,first,true)>0)first=plan;
        if(!best || compare(plan,best)>0)best=plan;
      } else stats.overTime++;
      if (performance.now()-tick>=16) {
        onProgress?.({done:stats.layouts,total});
        await new Promise(resolve=>setTimeout(resolve,0));
        tick=performance.now();
      }
    }
    if(first)plans.push(first);
    if(best!==first)plans.push(best);
  }
  onProgress?.({done:0,total});
  await visit(original);
  let anchor;
  if (swap && n>1) {
    const oldPair=exchangePair(await pick(plans,true),byOrder,true);
    const pair=exchangePair(select(plans),byOrder,false);
    const variants=exchanges(original,oldPair);
    const samePair=pair.every(g=>oldPair.some(old=>old.index===g.index));
    const more=samePair?[]:exchanges(original,pair);
    stats.swaps=variants.length+more.length;
    total=perGroup*(1+stats.swaps+(alternate?1:0))+loanSteps;
    for (const groups of variants) await visit(groups);
    anchor=await pick(plans,true);
    for (const groups of more) await visit(groups);
  }
  if(!anchor&&guestOptions)anchor=await pick(plans,true);
  let ownerStart;
  if(alternate){
    const index=plans.length;
    await visit(alternate);
    ownerStart=select(plans.slice(index));
  }
  check();
  requireState(plans.length>0,'DAY_LIMIT');
  const base=await pick(plans);
  if(anchor&&base!==anchor)diverged=true;
  // Changing a late team can make a different earlier plate prefix win.
  async function compareFixed(base, changes, candidates) {
    check();
    const legs=base.legs.slice();
    for(const [i,group] of changes)legs[i]={...legs[i],group};
    const plan=await price(legs);
    if(plan)candidates.push(plan);
    else stats.refineOverTime++;
    stats.refinements++;
    if(performance.now()-tick>=16){
      await new Promise(resolve=>setTimeout(resolve,0));
      tick=performance.now();
    }
  }

  const reserved=priorLoans.map(loan=>({loan}));
  function* eligibleGuests(legs,i){
    const others=reserved.concat(legs.filter((_,j)=>i!==j).map(l=>l.group.trip));
    for(const choice of guestOptions(legs[i].group)){
      const {loan}=choice.trip;
      if(progress)checkLoanRegion(box,loan);
      if(others.some(t=>t.loan?.owner===loan.owner&&t.loan.key===loan.key)||
         overQuota({},[...others,choice.trip]))continue;
      yield choice;
    }
  }
  async function compareGuests(selected,filled,primaryOnly){
    if(!guestOptions)return selected;
    for(let i=0;i<n;i++){
      const group=selected.legs[i].group;
      if(!!group.trip.loan!==filled)continue;
      const candidates=[selected];
      for(const choice of eligibleGuests(selected.legs,i)){
        await compareFixed(selected,[[i,choice]],candidates);
      }
      selected=await pick(candidates,primaryOnly);
    }
    return selected;
  }

  async function refine(base,primaryOnly){
    const candidates=[base];
    if(swap && n>1){
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
        for(const [x,y] of trades(base.legs[i].group,base.legs[j].group)){
          await compareFixed(base,[[i,x],[j,y]],candidates);
        }
      }
    }
    return compareGuests(await pick(candidates,primaryOnly),true,primaryOnly);
  }

  // Permute whole (team, bay) pairs. A new row and a different plate
  // prefix can change even a leg whose position has stayed the same.
  async function reorder(base,primaryOnly){
    const candidates=[base];
    for(const order of orders(base.legs,n).slice(1)){
      check();
      const plan=await price(order);
      stats.orders++;
      if(plan)candidates.push(plan);
      else stats.orderOverTime++;
    }
    return pick(candidates,primaryOnly);
  }

  async function improve(start,primaryOnly){
    const first=await compareGuests(start,false,primaryOnly);
    const selected=await refine(first,primaryOnly);
    if(!swap||n===1||dispatchSearch==='fixed')return;
    let after;
    if(dispatchSearch!=='before')after=await reorder(selected,primaryOnly);
    if(dispatchSearch!=='after'){
      const prior=first===selected && after ? after : await reorder(first,primaryOnly);
      if(prior!==first)await refine(prior,primaryOnly);
    }
  }
  await improve(base,false);
  // An all-guest opening can beat a wholly owned one while losing to a
  // partial fill. Let the owner-first lineup compare individual guest seats.
  if(ownerStart&&ownerStart!==base)await compareGuests(ownerStart,false,false);
  if(diverged&&anchor)await improve(anchor,true);
  // A guest tied at the current ticket may win at any other ticket. Freeze
  // the existing solutions first: one pass can change only one guest seat,
  // never feed its own winner back into another round of replacements.
  if(loanSteps){
    const bindings=new Map();
    for(const legs of [byOrder.map(group=>({group,slot:group.trip.slot})),base.legs,ownerStart?.legs,winner.legs]){
      if(!legs)continue;
      const key=JSON.stringify(legs.map(({group,slot})=>[slot,group.index,
        compareStarts?null:group.trip.fromFloor,...group.team.map(m=>m.key)]).sort((a,b)=>a[0]-b[0]));
      if(!bindings.has(key))bindings.set(key,legs);
    }
    stats.loanChoices=stats.loanOrders=0;
    const calls=stats.predictCalls,hits=stats.reused,donors=[];
    let step=0;
    for(const legs of bindings.values()){
      const choices=legs.map(({group},i)=>[group,...eligibleGuests(legs,i)]);
      const releases=legs.map(()=>new Map());
      stats.loanChoices+=choices.reduce((sum,list)=>sum+list.length-1,0);
      // Each change was checked against the entire unchanged roster. For a
      // given set of dispatched pairs and plate prefix, only availability of
      // the single change matters to later rows. All legs share the time cap.
      let states=[{mask:0,changed:false,held:plates,legs:[]}];
      for(let i=0;i<n;i++){
        onProgress?.({done:stats.layouts+Math.floor(step++/bindings.size),total});
        check();
        const next=new Map();
        for(const state of states)for(const [j,{group,slot}] of legs.entries()){
          if(state.mask & (1<<j))continue;
          const mask=state.mask|(1<<j);
          for(const choice of state.changed?[group]:choices[j]){
            const changed=state.changed||choice!==group;
            if(!changed && i===n-1)continue;
            stats.loanOrders++;
            if(performance.now()-tick>=16){
              await new Promise(resolve=>setTimeout(resolve,0));
              tick=performance.now();
            }
            check();
            for(const variant of options(choice)){
              const result=await quote(variant,i,slot,state.held);
              if(startMs+result.ms>=dayMs)continue;
              if(n>=3&&i===j&&!group.trip.loan&&choice!==group){
                nominate(releases[j],group,choice,result);
              }
              const held=[...state.held,...result.plates];
              const key=i===n-1?'':mask+':'+changed+':'+held.slice().sort().join(',');
              const plan=aggregate([...state.legs,{group:variant,slot,theme:shown[slot],result}]);
              if(!next.has(key)||compare(plan,next.get(key))>0)next.set(key,{...plan,mask,changed,held});
            }
          }
        }
        states=next.values();
      }
      for(const plan of states)if(compare(plan,winner)>0)winner=plan;
      if(releases.filter(m=>m.size).length>=2){
        const lists=releases.map(m=>[...m.values()].sort((a,b)=>compare(b.result,a.result)));
        donors.push({legs,lists});
      }
    }
    stats.loanCalls=stats.predictCalls-calls;
    stats.loanReused=stats.reused-hits;
    if(donors.length){
      // One shared cap across all bindings, including plate repricing. Never
      // feed a new winner back into nominations or consult another screen.
      const limit=stats.prices+reteamLimit*6,prior=stats.predictCalls,reprices=stats.repriceCalls;
      stats.reteams=0;
      for(const layout of reteamLayouts(donors,reserved,{box,revision,shown,used})){
        if(stats.reteams>=reteamLimit||stats.prices>=limit)break;
        if(performance.now()-tick>=16){
          await new Promise(resolve=>setTimeout(resolve,0));
          tick=performance.now();
        }
        check();
        stats.reteams++;
        pending=new Set();
        const plan=await price(layout,false,limit);
        if(plan&&compare(plan,winner)>0)winner=plan;
      }
      stats.reteamCalls=stats.predictCalls-prior;
      stats.reteamReprices=stats.repriceCalls-reprices;
    }
  }
  const joined=observed && joinWave({observed,pending:interrupted,winner,shown,plates,priorLoans,
    remaining:dayMs-startMs,units,check,stats});
  const selected=joined?aggregate(joined):winner;
  const changedTeam=selected.legs.some(l=>l.group.team!==original[l.group.index].team);
  onProgress?.({done:total,total});
  check();
  return {trips:materialize(selected,startMs/60000),ms:selected.ms,
    scores:selected.scores,geodes:selected.geodes,shards:selected.shards,candy:selected.candy,
    swapped:changedTeam,stats};
}
