import { restingColours, claimColour } from './ugSeedRules.mjs';
import { formRoster } from './ugSeedArceus.mjs';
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

function exchanges(original, baseline, byOrder) {
  const [a,b] = baseline ? baseline.legs.slice()
    .sort((l,r) => l.result.geodes[4] - r.result.geodes[4]).map(l=>l.group) : byOrder;
  return Array.from(trades(a,b),([x,y])=>original.with(a.index,x).with(b.index,y));
}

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
    adjustedShards:shards*(1+fb), adjustedCandy:candy*(1+fb), bonusEstimated:fb>0};
}

function aggregate(legs) {
  const geodes = [0,0,0,0,0];
  let shards=0, candy=0, ms=0;
  for (const {result:r} of legs) {
    for (let i=0;i<5;i++) geodes[i]+=r.geodes[i];
    shards+=r.adjustedShards;
    candy+=r.adjustedCandy;
    ms=Math.max(ms,r.ms);
  }
  return {legs,geodes,shards,candy,ms,scores:[geodes[4]]};
}

// Direct Supreme drops only. Other rewards and the wave clock are for
// display and feasibility, never a tie-breaker.
function select(plans) {
  let best;
  for (const plan of plans) {
    if (!best || plan.geodes[4]>best.geodes[4]) best=plan;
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
  sent=seed.sent, trips, night=false, friendship=0,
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
  const byOrder=original.slice().sort((a,b)=>(a.trip.dispatchOrder??a.index)-(b.trip.dispatchOrder??b.index));
  const slots=byOrder.map(g=>g.trip.slot);
  const teams=orders(byOrder.map(g=>g.index),n);
  const bays=orders(keepSlots ? slots : [...slots,...shown.map((_,i)=>i).filter(i=>!slots.includes(i))],n);
  const roster=formRoster(box);
  const cache=new Map(), plans=[];
  const stats={cells:0,prices:0,reused:0,predictCalls:0,repriceCalls:0,layouts:0,overTime:0,swaps:0,refinements:0,refineOverTime:0,orders:0,orderOverTime:0};
  let tick=performance.now();
  async function quote(group,i,slot,held) {
    const theme=shown[slot], row=rows[i], {team,trip}=group;
    const key=[i,theme,trip.fromFloor,...team.map(m=>m.key)].join('|');
    let cell=cache.get(key);
    if (!cell) {
      cell={prices:new Map()};
      cache.set(key,cell);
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
    stats.prices++;
    return result;
  }

  // The upper bound includes illegal swaps until the baseline pair has been selected.
  // Publish progress only on this bounded search, never partial team recommendations.
  const perGroup=teams.length*bays.length;
  let total=perGroup*(swap && n>1?10:1);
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
  // Keep the first highest count per distinct prefix, in encounter order.
  async function price(layout) {
    let states=[{held:plates,legs:[],count:0}];
    for(const [i,leg] of layout.entries()){
      const next=new Map();
      for(const state of states)for(const group of options(leg.group)){
        const {slot}=leg;
        const result=await quote(group,i,slot,state.held);
        if(startMs+result.ms>=dayMs)continue;
        const held=[...state.held,...result.plates];
        const key=i===n-1?'':held.slice().sort().join(',');
        const count=state.count+result.geodes[4];
        const prior=next.get(key);
        if(prior && prior.count>=count)continue;
        if(prior)next.delete(key);
        next.set(key,{held,count,legs:[...state.legs,{group,slot,theme:shown[slot],result}]});
      }
      if(!next.size)return;
      states=[...next.values()];
    }
    return aggregate(states[0].legs);
  }

  async function visit(groups) {
    for (const order of teams) for (const pits of bays) {
      check();
      const plan=await price(order.map((g,i)=>({group:groups[g],slot:pits[i]})));
      stats.layouts++;
      if (plan) plans.push(plan);
      else stats.overTime++;
      if (performance.now()-tick>=16) {
        onProgress?.({done:stats.layouts,total});
        await new Promise(resolve=>setTimeout(resolve,0));
        tick=performance.now();
      }
    }
  }
  onProgress?.({done:0,total});
  await visit(original);
  if (swap && n>1) {
    // With no legal intact layout, try the first pair without ranking
    // infeasible layouts by time.
    const variants=exchanges(original,select(plans),byOrder);
    stats.swaps=variants.length;
    total=perGroup*(1+variants.length);
    for (const groups of variants) await visit(groups);
  }
  check();
  requireState(plans.length>0,'DAY_LIMIT');
  let selected=select(plans);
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
  async function compareGuests(selected,filled){
    if(!guestOptions)return selected;
    for(let i=0;i<n;i++){
      const group=selected.legs[i].group;
      if(!!group.trip.loan!==filled)continue;
      const candidates=[selected];
      const others=reserved.concat(selected.legs.filter((_,j)=>i!==j).map(l=>l.group.trip));
      for(const choice of guestOptions(group)){
        const {loan}=choice.trip;
        if(progress)checkLoanRegion(box,loan);
        if(others.some(t=>t.loan?.owner===loan.owner&&t.loan.key===loan.key)||
           overQuota({},[...others,choice.trip]))continue;
        await compareFixed(selected,[[i,choice]],candidates);
      }
      selected=select(candidates);
    }
    return selected;
  }

  async function refine(base){
    const candidates=[base];
    if(swap && n>1){
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
        for(const [x,y] of trades(base.legs[i].group,base.legs[j].group)){
          await compareFixed(base,[[i,x],[j,y]],candidates);
        }
      }
    }
    return compareGuests(select(candidates),true);
  }

  // Permute whole (team, bay) pairs. A new row and a different plate
  // prefix can change even a leg whose position has stayed the same.
  async function reorder(base){
    const candidates=[base];
    for(const order of orders(base.legs,n).slice(1)){
      check();
      const plan=await price(order);
      stats.orders++;
      if(plan)candidates.push(plan);
      else stats.orderOverTime++;
    }
    return select(candidates);
  }

  const first=await compareGuests(selected,false);
  selected=await refine(first);
  // Keep the incumbent first while comparing both refinement directions.
  if(swap && n>1 && dispatchSearch!=='fixed'){
    const choices=[selected];
    let after;
    if(dispatchSearch!=='before'){
      after=await reorder(selected);
      choices.push(after);
    }
    if(dispatchSearch!=='after'){
      const prior=first===selected && after ? after : await reorder(first);
      if(prior!==first)choices.push(prior,await refine(prior));
    }
    selected=select(choices);
  }
  const changedTeam=selected.legs.some(l=>l.group.team!==original[l.group.index].team);
  onProgress?.({done:total,total});
  check();
  return {trips:materialize(selected,startMs/60000),ms:selected.ms,
    scores:selected.scores,geodes:selected.geodes,shards:selected.shards,candy:selected.candy,
    swapped:changedTeam,stats};
}
