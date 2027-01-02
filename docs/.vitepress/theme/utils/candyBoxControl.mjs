import {moveOptions} from './boxTeam/party.mjs';
import {orderedTeam} from './boxTeam/request.mjs';
import {compareCandy,receipts} from './candyBoxRewards.mjs';

// openRequest intentionally clears every owned ban before search. Retain only
// enabled-form edits by import position for a post-ranking, same-order control.
export function candyMoveControl(box){
  const bans={};
  box.mons.forEach((m,index)=>{
    if(!m.ban.length||m.away)return;
    const active=moveOptions(m).filter(k=>m.ban.includes(k));
    if(active.length)bans[index]=active.sort();
  });
  return bans;
}

// Never send the control through assess(): the comparison needs its actual
// payout even if the scheduler would reject these edits as a recommendation.
export async function compareImportedMoves(scheduler,req,scope,plan,imported,progress){
  const {order,team,selected}=plan;
  const bans=order.map(key=>imported[key.split(':')[1]]??[]);
  if(!bans.some(list=>list.length))return;
  if(bans.every((list,i)=>list.length===team[i].ban.length&&list.every(k=>team[i].ban.includes(k))))return;
  const candidate={order,bans};
  const control=orderedTeam(scope,candidate);
  if(control.status!=='ready')return {status:'invalid-original'};
  const check=await scheduler.start({...req,candidates:[candidate]},progress).result;
  if(check.status!=='complete')return check;
  const row=check.plans[0];
  // The baseline is the open copy. It can never stand in for the imported arm.
  if(!row.adjusted||row.adjusted.first!==selected.first||row.adjusted.n!==selected.n||
    row.order.length!==order.length||row.order.some((k,i)=>k!==order[i])||
    JSON.stringify(row.proposed)!==JSON.stringify(control.changes)||
    Object.keys(plan.condition).some(k=>row.condition[k]!==plan.condition[k]))
    throw Error('Mismatched candy comparison samples');
  const {first,n,rare,xl,big}=row.adjusted;
  const result={status:'complete',original:{first,n,rare,xl,big},computed:check.computed};
  // No roster reranking. A floor-only improvement does not justify a move edit.
  if(compareCandy(row.adjusted,selected,plan.metric??'rare')<=0){
    result.keep={team:control.team,changes:control.changes,selected:receipts(row.adjusted)};
  }
  return result;
}
