import targets from '../../data/win-targets.json' with {type:'json'};

// Keep the batch in trial order. Replay only the first run at each extreme,
// so ties are deterministic and no full combat logs cross the worker boundary.
export function undergroundReport(input,depth,floors,guardLosses,allies,replay){
  const guardStep=targets.underground.guard;
  const milestone=Math.min(depth.limit,Math.ceil(Math.max(input.fromFloor,depth.median)/guardStep)*guardStep);
  const count=matches=>floors.reduce((sum,floor)=>sum+Number(matches(floor)),0);
  const fullHp=allies.reduce((n,a)=>n+a.max,0);
  const guards=Object.entries(guardLosses).map(([id,n])=>({id:Number(id),n})).sort((a,b)=>b.n-a.n);
  function example(cleared,compare){
    const trial=floors.indexOf(cleared);
    let end,crossing,guardWins=0,topGuardWins=0;
    let fightsSinceHeal=0;
    const result=replay(trial,(group,entryHp,{turns,loss},missedActions)=>{
      const {floor,guard,team}=group;
      const id=team[0].id;
      if(group.heal)fightsSinceHeal=0;
      if(guard&&!loss){
        guardWins++;
        if(id===guards[0]?.id)topGuardWins++;
      }
      if(loss){
        end={floor,id,guard,turns,partyHp:entryHp/fullHp,foeHp:loss.hp/loss.mon.max,
          fightsSinceHeal,missedActions};
      }
      fightsSinceHeal++;
      if(compare&&floor===compare.floor){
        crossing??={floor,battles:0,turns:0};
        crossing.battles++;
        crossing.turns+=turns;
        if(guard)crossing.guard=id;
      }
    });
    if(input.fromFloor-1+result.stage!==cleared)throw Error('Underground replay mismatch');
    return {trial:trial+1,cleared,ties:count(x=>x===cleared),end,crossing,guardWins,topGuardWins};
  }
  const lowest=example(depth.lowest);
  return {
    typical:count(x=>x>=depth.low&&x<=depth.high),
    milestone,passed:count(x=>x>=milestone),
    guards,guardDefeats:guards.reduce((sum,g)=>sum+g.n,0),
    lowest,highest:depth.lowest===depth.best?null:example(depth.best,lowest.end)
  };
}
