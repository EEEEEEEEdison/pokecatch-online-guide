import dex from '../../data/pokemon-index.json' with {type:'json'};
import {boxMembers} from './box.mjs';
import {partyIssue} from './boxTeam/party.mjs';
import {ranges} from './boxTeam/statistics.mjs';
import {available} from './winModes.mjs';
import {rateLoan} from './undergroundBoxCandidates.mjs';
import {chooseGoal,goalModel,normalizeGoal} from './undergroundBoxGoals.mjs';
import {lootModel} from './undergroundBoxLoot.mjs';
import {createUndergroundSamples} from './undergroundBoxSamples.mjs';
import {loanPool} from './undergroundLoanPool.mjs';
import {canCycle,cycleInput,measuredTrip,replaceGuest} from './undergroundLoanSwap.mjs';

const yieldPage=()=>new Promise(resolve=>setTimeout(resolve,0));
const spawn=()=>new Worker(new URL('./boxTeam/compute.worker.mjs',import.meta.url),{type:'module'});

// A cheap cave rating only nominates guests. Compare the complete three
// members with the original order, moves, start, verification seeds and tier.
function nominate(base,stock,ratings,count){
  const owners=base.order.filter(k=>!k.startsWith('loan:')).map(k=>stock.mons[Number(k.split(':')[1])]);
  const sorted=ratings.slice().sort((a,b)=>b.scores[base.theme]-a.scores[base.theme]||a.m.id-b.m.id);
  const forms=new Set([base.loan.id]),species=new Set([dex[base.loan.id].num]);
  const picks=[],fallback=[];
  for(const {m} of sorted){
    if(forms.has(m.id)||partyIssue('underground',[...owners,m]))continue;
    forms.add(m.id);
    const family=dex[m.id].num;
    if(species.has(family))fallback.push(m);
    else {species.add(family);picks.push(m);}
    if(picks.length===count*2)break;
  }
  // Allow distinct forms only when the species pool cannot fill the request.
  return picks.length<count?picks.concat(fallback.slice(0,count-picks.length)):picks;
}

export function createLoanCycle({workerFactory=spawn,templates=loanPool}={}){
  const factory=()=>workerFactory();
  let samples,serial=0;
  const cancel=()=>{serial++;samples?.release();};
  const dispose=()=>{cancel();samples?.dispose();samples=undefined;};
  async function prepare({report,box,trips,count,night,workerLimit,progress}){
    cancel();
    const token=serial;
    const active=trips.filter(canCycle);
    if(![1,3,5,10].includes(count)||!active.length)return {};
    const stock={mons:boxMembers(box)};
    const mons=templates({linkTo:box.linkTo});
    const guests=boxMembers({mons,shinyDex:box.shinyDex});
    const caves=available.underground.filter(c=>active.some(t=>t.theme===c.id));
    const ratings=[];
    for(const [i,m] of guests.entries()){
      if(i%96===0)await yieldPage();
      if(token!==serial)return;
      ratings.push(rateLoan({...m,source:'loan'},caves));
    }
    const jobs=[],result={};
    for(const base of active){
      result[base.slot]=[];
      for(const guest of nominate(base,stock,ratings,count)){
        const trip=replaceGuest(base,guest);
        jobs.push({base,trip,input:cycleInput(stock,trip,night)});
      }
    }
    if(!jobs.length)return result;
    factory.limit=workerLimit;
    samples??=createUndergroundSamples(factory,{admitted:true});
    const parts=ranges(report.quality,'verify',report.seeds);
    const panel=await samples.scan(report.revision,jobs.map(j=>j.input),parts,progress);
    if(token!==serial)return;
    samples.release();
    if(panel.status!=='complete')throw new Error(panel.reason??panel.status);
    const goal=normalizeGoal(report.goal),model=goalModel(goal,report.profile),value=lootModel(report.profile);
    const ranked=new Map();
    for(const [i,{base,trip,input}] of jobs.entries()){
      if(i%4===0)await yieldPage();
      if(token!==serial)return;
      const row=measuredTrip(base,trip,input,report,panel.stats[i].clock,value);
      const {goalTotals}=model.price({trips:[row]});
      if(!ranked.has(base.slot))ranked.set(base.slot,[]);
      ranked.get(base.slot).push({trips:[row],count:1,visits:1,minutes:row.minutes,goalTotals});
    }
    for(const [slot,choices] of ranked){
      while(choices.length&&result[slot].length<count){
        const next=chooseGoal(goal,choices,false,report.focus);
        result[slot].push(next.trips[0]);
        choices.splice(choices.indexOf(next),1);
      }
    }
    return result;
  }
  return {prepare,cancel,dispose};
}
