// Only finite planning inputs cross the thread boundary. In particular the
// roster is a view after pickup, not the paired Box or its device receipt.
const pick=(row,keys)=>Object.fromEntries(keys.filter(k=>row[k]!==undefined).map(k=>[k,row[k]]));
const prefix=['shown','sent','used','plates'];
const stats=['id','level','rank','shiny','up','h','ban'];
function stock(box){
  const {format,autoSwitch,linkTo,shinyDex,factoryIndices}=box;
  const access=pick(box.eliteProgress.access,['underground','regions','forms']);
  return {format,autoSwitch,linkTo,shinyDex,factoryIndices,
    mons:box.mons.map(m=>pick(m,[...stats,'source','away','support','lay'])),
    underground:pick(box.underground,['slots','extra','best','top']),
    eliteProgress:{zones:{},leagues:{},access}};
}

function anonymous({owner,key}){
  if(!/^assumed_\d+$/.test(owner)||!/^guest_\d+$/.test(key))throw new RangeError('GUEST');
  return {owner,key};
}

function trip(t){
  const row=pick(t,['slot','theme','order','bans','dispatchOrder','fromFloor','protected','borrowTier','loanShinyBonus']);
  if(t.loan){
    if(!/^assumed_\d+$/.test(t.loan.owner))throw new RangeError('GUEST');
    row.loan=pick(t.loan,[...stats,'owner','key','regionOk','away','usedToday']);
  }
  if(t.seedResult)row.seedResult=pick(t.seedResult,['n','ms','floor','cleared','geodes','shards','candy','plates']);
  return row;
}

export function waveSnapshot(args,source,trainerRoll){
  const {box,seed,progress,goal,forecastState:state,loanCycle:cycle}=args;
  // Preserve the full day index required by stateRows, but disclose finite
  // row material only for departures this request can actually price.
  const start=(state??args).sent-seed.sent;
  const end=state?seed.rows.length:start+(cycle?.base.length??box.underground.slots);
  const rows=seed.rows.map((r,i)=>i>=start&&i<end?pick(r,['n','plan','fight','loot53']):{n:r.n});
  const data={
    ...pick(args,['revision','borrowTier','friendship','night','focus']),
    source:pick(source,['game','build','script','sha256']),trainerRoll,
    progress:pick(progress,['v','open','done','fossils','plate','side']),
    seed:{...pick(seed,['version','game','build','script','n',...prefix]),rows},
    box:stock(box),
    goal:goal&&pick(goal,['stones','candy'])
  };
  if(state){
    data.forecastState={...pick(state,[...prefix,'elapsed']),guests:state.guests.map(anonymous),
      pending:state.pending.map(p=>pick(p,['slot','ms']))};
  }else{
    Object.assign(data,pick(args,[...prefix,'elapsedMs']));
    data.priorLoans=args.priorLoans.map(anonymous);
    if(cycle)data.loanCycle={base:cycle.base.map(trip),count:cycle.count,selected:cycle.selected?.map(trip)};
    else data.trips=args.trips.map(trip);
  }
  return data;
}
