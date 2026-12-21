import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultMember} from '../docs/.vitepress/theme/utils/winModes.mjs';
import {fight} from '../docs/.vitepress/theme/utils/winCombat.mjs';
import {randomStream} from '../docs/.vitepress/theme/utils/winFloors.mjs';
import {prepare,simulate} from '../docs/.vitepress/theme/utils/winRate.mjs';
import data from '../docs/.vitepress/data/win-targets.json' with {type:'json'};

const solo={...defaultMember(64602),rank:5};
const climb={mode:'underground',target:'flooded',date:'2026-12-21',seed:1260000,runs:100,night:false,team:[solo],fromFloor:1};

test('Last cleared floor excludes the failed encounter even when starting above 1',()=>{
  assert.deepEqual(data.underground.starts,[1,25,50,75,100,150]);
  const r=simulate({...climb,fromFloor:150,team:[defaultMember(1,1)]});
  assert.equal(r.avgStage,0);
  assert.deepEqual(r.failures,{'#150':100});
  assert.deepEqual(r.depth,{mean:149,reached:150,low:149,high:149,median:149,lowest:149,best:149,stdDev:0,limit:1000});
  assert.deepEqual(r.guardLosses,{}); // Wild defeat before the guard on the same floor.
  const first=simulate({...climb,team:[defaultMember(1,1)]});
  assert.equal(first.depth.lowest,0);
  assert.equal(first.depth.reached,1);
});

test('A full climb draws independent underground routes and matches the equivalent full range',()=>{
  const progress=[];
  const r=simulate(climb,p=>progress.push(p));
  assert.ok(r.depth.mean>50);
  assert.equal(r.depth.mean,r.avgStage);
  assert.equal(progress.at(-1).mean,r.depth.mean);
  const last=Object.entries(r.failures).flatMap(([k,n])=>Array(n).fill(Number(k.slice(1))-1)).sort((a,b)=>a-b);
  assert.equal(last.length,100);
  assert.equal(r.depth.lowest,last[0]);
  const variance=last.reduce((s,x)=>s+x*x,0)/r.n-r.depth.mean**2;
  assert.ok(Math.abs(r.depth.stdDev-Math.sqrt(variance))<1e-9);
  assert.equal(last.reduce((a,b)=>a+b)/100,r.depth.mean);
  assert.equal(r.depth.reached,r.depth.mean+1);
  assert.deepEqual([r.depth.low,r.depth.median,r.depth.high,r.depth.best],[last[9],(last[49]+last[50])/2,last[89],last[99]]);
  const ranged=simulate({...climb,toFloor:1000});
  assert.equal(ranged.depth,undefined);
  assert.deepEqual(ranged.failures,r.failures);
  assert.deepEqual(ranged.damage,r.damage);
  assert.notDeepEqual(simulate({...climb,target:'crystal'}).failures,r.failures);
});

test('Only losses during guard fights count toward the underground guard breakdown',()=>{
  const team=[[598,4,8],[64601,1,0],[103,5,12]].map(([id,rank,shinyBonus])=>({
    ...defaultMember(id),rank,shiny:!!shinyBonus,shinyBonus
  }));
  const r=simulate({...climb,team,seed:2026});
  const onGuardFloors=Object.entries(r.failures).reduce((n,[floor,count])=>
    n+(Number(floor.slice(1))%data.underground.guard===0?count:0),0);
  const guards=Object.entries(r.guardLosses);
  const pool=data.underground.themes.find(x=>x.key===climb.target).guard;
  assert.ok(guards.every(([id])=>pool.includes(Number(id))));
  const losses=guards.reduce((n,[,count])=>n+count,0);
  assert.ok(losses>0&&losses<onGuardFloors);
});

test('Burn can end a run on a knockout when a trainer still has reserves',()=>{
  // 0.6.29 replay. White Kyurem starts floor 2 burned at 640 HP and takes
  // 248 damage after each of the first three knockouts in a single battle.
  const q={...climb,mode:'candy',target:'fire',toFloor:2,seed:1270077};
  const r=fight(prepare(q),randomStream(q.seed));
  assert.equal(r.failure,'#2');
  assert.equal(r.stage,1);
  assert.equal(r.cleared,9);
});

test('Candy rewards do not add a phantom battle or a floor above the cutoff',()=>{
  const r=simulate({...climb,mode:'candy',target:'fire',fromFloor:1000});
  assert.equal(r.wins,100);
  assert.equal(r.avgTurns,0);
  assert.equal(r.depth.reached,1000);
  assert.equal(r.depth.mean,1000);
  assert.equal(r.depth.lowest,1000);
  assert.equal(r.depth.stdDev,0);
});

test('The tower and factory retain their scheduled opponents between trials',()=>{
  for(const [mode,target] of [['tower','normal'],['candy','fire']]){
    const q={...climb,mode,target};
    const r=simulate(q);
    const partial=simulate({...q,toFloor:20});
    const sum=Object.entries(r.failures).reduce((n,[k,count])=>n+count*Math.min(20,Number(k.slice(1))-1),0);
    assert.equal(partial.avgStage,(sum+r.wins*20)/r.n);
    assert.deepEqual(simulate(q),r);
  }
});
