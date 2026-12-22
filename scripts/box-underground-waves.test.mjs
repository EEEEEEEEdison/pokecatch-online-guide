import assert from 'node:assert/strict';
import test from 'node:test';
import {example,nodeSolver} from './box-underground-example.mjs';
import {themes,planWaves} from '../docs/.vitepress/theme/utils/undergroundBoxDay.mjs';
import {restoreDispatch,waveGroups,conditions,freshDay} from '../docs/.vitepress/theme/utils/undergroundBoxPage.mjs';
import daily from '../docs/.vitepress/data/underground-daily-batches.json' with {type:'json'};

function subsets(pool,n){
  if(!n)return [[]];
  return pool.flatMap((k,i)=>subsets(pool.slice(i+1),n-1).map(rest=>[k,...rest]));
}

// Enumerate the actual missing sets separately from the planner's union
// of unavailable caves. The four-bay oracle matches verify-ug-waves.py.
function verify(opening,waves){
  const absent=themes.length-opening.length;
  let branches=[themes.filter(k=>!opening.includes(k))];
  for(const sent of waves){
    assert.equal(new Set(sent).size,sent.length);
    assert.ok(sent.length>0&&sent.length<=opening.length);
    branches=branches.flatMap(missing=>{
      assert.ok(sent.every(k=>!missing.includes(k)),JSON.stringify({opening,missing,sent}));
      if(sent.length>=absent)return subsets(sent,absent);
      return subsets(missing,absent-sent.length).map(tail=>sent.concat(tail));
    });
  }
  return branches.length;
}

test('the independent branch check reproduces both public profiles on all 15 openings',()=>{
  for(const profile of Object.values(daily.profiles)){
    const byId=new Map(profile.teams.map(row=>[row.id,row.key]));
    for(const r of profile.routes){
      const opening=themes.filter(k=>!r.missing.includes(k));
      assert.equal(verify(opening,r.waves.map(w=>w.map(id=>byId.get(id)))),r.verifiedBranches);
    }
  }
});

function checkPlan(opening,plan){
  const groups=waveGroups(plan);
  assert.equal(new Set(plan.trips.flatMap(t=>t.order)).size,plan.count*3);
  assert.equal(plan.conditional,false);
  let now=0;
  for(const group of groups){
    assert.equal(group.start,now);
    now+=Math.max(...group.trips.map(t=>t.minutes));
    for(const trip of group.trips){
      assert.equal(trip.start,group.start);
      assert.equal(trip.claim,now);
      if(group.wave===0)assert.equal(opening[trip.slot],trip.theme);
    }
  }
  assert.equal(plan.minutes,now);
  assert.equal(plan.visits,groups.length);
  verify(opening,groups.map(g=>g.trips.map(t=>t.theme)));
}

test('Box schedules cover every three- and four-bay opening under every whole-wave refresh',()=>{
  const rows=new Map(themes.map((theme,i)=>[theme,Array.from({length:10},(_,j)=>({
    theme,order:[0,1,2].map(k=>String(3*j+k)),packed:true,eq:100-(i+j)%7,
    minutes:15+2*i+j,shards:10,geodeEq:20,geodes:[0,0,0,0,0]
  }))]));
  for(const slots of [3,4])for(const opening of subsets(themes,slots)){
    const initial={bays:opening.map(theme=>({theme})),now:0,trips:[],used:new Set(),eq:0,wave:0};
    for(const easy of [false,true]){
      const plan=planWaves(initial,rows,{limit:10,width:12,window:1440,easy});
      assert.equal(plan.count,10);
      if(easy)assert.equal(plan.visits,slots===4?3:4);
      checkPlan(opening,plan);
    }
  }
});

test('opening from the screenshot produces a full verified day and preserves an old first dispatch',async t=>{
  const solver=nodeSolver();t.after(()=>solver.close());
  const q=example(30,4);
  const opening=['dark','crystal','galleries','ancient'];
  const form={...freshDay(q.box),simulation:true,returned:true,themes:opening};
  const input={...q,...conditions(form,q.box)};
  const report=await solver.start(input).result;
  assert.equal(report.forecast,'fixed-waves');
  for(const plan of [report.income,report.easy]){
    assert.equal(plan.count,10);
    checkPlan(opening,plan);
  }
  assert.ok(report.income.eq>=report.easy.eq);
  assert.ok(report.easy.visits<=report.income.visits);
  const {revision}=q;
  const trip={...report.easy.trips.find(t=>t.wave===0&&t.slot===2),wave:0,slot:2,theme:'galleries',
    start:0,minutes:178,end:178,claim:178,protected:true,projectedNext:'flooded',replay:{night:false,seed:23001}};
  const saved={revision,form,pending:{revision,trips:[trip],now:0},collected:[]};
  const restored=restoreDispatch(saved);
  assert.equal(restored.pending,undefined);
  assert.equal(saved.form.resume,null);
  const resumed=await solver.start({...q,...conditions(restored.form,q.box)}).result;
  assert.equal(resumed.forecast,'fixed-waves');
  for(const plan of [resumed.income,resumed.easy]){
    assert.equal(plan.count,10);
    assert.deepEqual(plan.trips[0].order,trip.order);
    assert.equal(plan.trips[1].start,178);
    assert.equal(new Set(plan.trips.flatMap(t=>t.order)).size,30);
    verify(opening,[['galleries'],...waveGroups(plan).map(g=>g.trips.map(t=>t.theme))]);
  }
});
