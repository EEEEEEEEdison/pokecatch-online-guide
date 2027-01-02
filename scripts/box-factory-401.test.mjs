import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {pickBox} from '../docs/.vitepress/theme/utils/box.mjs';
import {moveOptions} from '../docs/.vitepress/theme/utils/boxTeam/party.mjs';
import {openRequest,recommendationReport} from '../docs/.vitepress/theme/utils/boxTeam/openMoves.mjs';
import {orderedTeam,requestContext,version} from '../docs/.vitepress/theme/utils/boxTeam/request.mjs';
import {createScheduler} from '../docs/.vitepress/theme/utils/boxTeam/scheduler.mjs';
import {boxSimulation} from '../docs/.vitepress/theme/utils/boxTeam/simulationLink.mjs';
import {candyMoveControl,compareImportedMoves} from '../docs/.vitepress/theme/utils/candyBoxControl.mjs';
import db from '../docs/.vitepress/data/win-rules.json' with {type:'json'};

// Fixed histograms only. No worker, opponent generation or battle execution.
function fixture(){
  const box=pickBox({autoSwitch:false,mons:[{id:103,level:100,ban:['leaf-storm','overheat']},
    {id:254,level:100,ban:['leaf-storm']},{id:254,level:1,ban:['leaf-storm']}]});
  const request={mode:'candy',revision:4,quality:'quick',target:{type:'water',date:'2027-02-17',fromFloor:1},
    context:{simulation:true},night:true,box};
  const req=openRequest(request),scope=requestContext(req);
  const plan=orderedTeam(scope,{order:['4:1','4:0']});
  plan.selected={first:23001,n:100,rare:15,xl:51,big:13};
  plan.delta={};plan.baseline=plan.selected;
  return {request,req,scope,plan};
}

test('original moves use individual positions, ignoring unavailable and hidden moves',()=>{
  const {request,req}=fixture();
  assert.deepEqual(req.box.mons.map(m=>m.ban),[[],[],[]]);
  assert.deepEqual(candyMoveControl(request.box),{0:['leaf-storm'],1:['leaf-storm']});
  request.box.mons[1].away=true;
  assert.deepEqual(candyMoveControl(request.box),{0:['leaf-storm']});
  assert.deepEqual(request.box.mons[0].ban,['leaf-storm','overheat']);
  assert(version.includes(db.sha256));
});

test('fixed control keeps a worse original result, same seeds and exact order, reuses only matching blocks',async t=>{
  const {request,req,scope,plan}=fixture(), calls=[];
  const scheduler=createScheduler({events:null,workerFactory:()=>({terminate(){},postMessage(msg){
    const {input,jobId,block,revision}=msg;
    calls.push(input);
    const floor=input.team.some(m=>m.ban.length)?19:49;
    const result={seed:input.seed,n:input.runs,counts:{[floor]:input.runs},wins:0,exits:0,turns:1,damage:0};
    queueMicrotask(()=>this.onmessage({data:{jobId,block,revision,result}}));
  }})});
  t.after(()=>scheduler.dispose());
  const bans=candyMoveControl(request.box);
  const control=()=>compareImportedMoves(scheduler,req,scope,plan,bans);
  const first=await control();
  assert.deepEqual(first.original,{first:23001,n:100,rare:5,xl:27,big:0});
  assert.equal(first.computed,220);
  assert.equal(calls.length,4);
  assert.deepEqual(calls.map(x=>x.seed),[13001,13001,23001,23001]);
  for(const x of calls){
    assert.deepEqual(x.team.map(m=>m.id),[254,103]);
    assert.deepEqual([x.target,x.date,x.night,x.autoSwitch],['water','2027-02-17',true,false]);
  }
  assert.equal((await control()).computed,0);
  delete bans[0];
  assert.equal((await control()).computed,110);
  assert.deepEqual(calls.at(-1).team.map(m=>m.ban),[['leaf-storm'],[]]);
  req.target={...req.target,date:'2027-02-18'};
  await assert.rejects(control(),/Mismatched/);
  const nextScope=requestContext(req);
  const nextDay=orderedTeam(nextScope,{order:plan.order});
  nextDay.selected=plan.selected;
  assert.equal((await compareImportedMoves(scheduler,req,nextScope,nextDay,bans)).computed,0);
  assert.equal(calls.filter(x=>x.date==='2027-02-18').length,4);
  plan.original=first.original;
  recommendationReport(request,{finalists:[plan]});
  assert.deepEqual(plan.changes.map(c=>[c.key,c.restore]),[['4:1',['leaf-storm']],['4:0',['leaf-storm']]]);
  assert.equal(plan.delta.rare,0);
  assert.equal(plan.selected.rare-plan.original.rare,10);
});

test('identical and invalid imports never spend a comparison block or fabricate gains',async()=>{
  const {req,scope,plan}=fixture();
  const compare=bans=>compareImportedMoves(null,req,scope,plan,bans);
  assert.equal(await compare({}),undefined);
  assert.deepEqual(await compare({1:moveOptions(plan.team[0])}),{status:'invalid-original'});
  plan.team[0]={...plan.team[0],ban:['leaf-storm']};
  assert.equal(await compare({1:['leaf-storm']}),undefined);
});

test('control cancellation and sample mismatch cannot become a zero delta',async()=>{
  const {req,scope,plan}=fixture();
  const check=result=>compareImportedMoves({start:()=>({result})},req,scope,plan,{0:['leaf-storm']});
  assert.deepEqual(await check({status:'cancelled'}),{status:'cancelled'});
  await assert.rejects(check({status:'complete',plans:[{adjusted:{first:23002,n:100}}]}),/Mismatched/);
});

test('incompatible controls cannot use a different team, day, or all-open fallback',async()=>{
  const {req,scope,plan}=fixture();
  const compare=entry=>compareImportedMoves({start:()=>({result:{status:'complete',plans:[entry]}})},
    req,scope,plan,{0:['leaf-storm']});
  const control={order:plan.order,condition:plan.condition,adjusted:plan.selected,baseline:plan.baseline,
    proposed:[{key:'4:0',disable:['leaf-storm'],restore:[]}]};
  for(const entry of [{...control,order:plan.order.toReversed()},
    {...control,proposed:[{...control.proposed[0],key:'4:1'}]},
    {...control,condition:{...plan.condition,date:'2027-02-18'}},
    {...control,condition:{...plan.condition,autoSwitch:true}},
    {...control,adjusted:undefined},{...control,adjusted:{...control.adjusted,n:99}}]){
    await assert.rejects(compare(entry),/Mismatched/);
  }
});

test('same-order original wins equal rewards, extra large candy or the requested priority only',async()=>{
  const {req,scope,plan}=fixture();
  plan.selected={first:23001,n:100,rare:15,xl:51,big:17,mean:49};
  for(const [metric,rare,xl,big,keep] of [['rare',15,51,17,true],['rare',15,51,22,true],
    ['rare',15,51,12,false],['rare',14,52,22,false],['xl',14,52,22,true]]){
    plan.metric=metric;
    const adjusted={...plan.selected,mean:46,counts:{46:100},highest:46,rare,xl,big};
    const row={adjusted,order:plan.order,condition:plan.condition,
      proposed:[{key:'4:0',disable:['leaf-storm'],restore:[]}]};
    const scheduler={start:()=>({result:{status:'complete',plans:[row]}})};
    const check=await compareImportedMoves(scheduler,req,scope,plan,{0:['leaf-storm']});
    assert.equal(!!check.keep,keep);
    if(keep){
      assert.deepEqual(check.keep.team.map(m=>m.ban),[[],['leaf-storm']]);
      assert.deepEqual(check.keep.changes,[{key:'4:0',disable:['leaf-storm'],restore:[]}]);
    }
  }
});

test('factory controller keeps the better imported moves on the winning team through transfer',async t=>{
  // Substitute just the pilot, opponent ratings and opener. The real wrapper,
  // proposal, scheduling, comparison and report translation still run.
  const hook=registerHooks({resolve(id,context,next){
    if(context.parentURL?.endsWith('/recommendations.mjs?factory-fixture')&&id==='../candyBox.mjs')
      return next(id+'?factory-fixture',context);
    if(context.parentURL?.endsWith('/candyBox.mjs?factory-fixture')){
      const fixture=source=>({url:'data:text/javascript,'+encodeURIComponent(source),shortCircuit:true});
      if(id==='./winRate.mjs')return fixture(
        'export const simulateBatch=({seed,runs:n,team,night})=>({seed,n,counts:{[!night&&team.some(m=>m.ban.length)?50:49]:n},wins:0,turns:1,damage:0,exits:0});');
      if(id==='./candyBoxSearch.mjs')return fixture(
        'export {proposals,variants} from '+JSON.stringify(new URL(id,context.parentURL).href)+';'+
        'export const profileRows=members=>members.map(m=>({m,values:[1],mean:1})), openingSlots=team=>team.map(m=>m.ban);');
    }
    return next(id,context);
  }});
  t.after(()=>hook.deregister());
  const {createRecommendationSolver}=await import('../docs/.vitepress/theme/utils/boxTeam/recommendations.mjs?factory-fixture');
  const orders=[];
  const solver=createRecommendationSolver('candy',{events:null,workerFactory:()=>({terminate(){},postMessage(msg){
    const {input,jobId,block,revision}=msg;
    const original=input.team.filter(m=>m.ban.length).length===2;
    const {runs:n,seed}=input;
    orders.push([input.team.map(m=>m.key),original,seed]);
    const floor=original?(input.night?50:60):input.team.some(m=>m.ban.length)?50:49;
    const result={seed,n,counts:{[floor]:n},wins:0,turns:1,damage:0,exits:0};
    queueMicrotask(()=>this.onmessage({data:{jobId,block,revision,result}}));
  }})});
  t.after(()=>solver.dispose());
  const {request}=fixture();
  request.box.mons.pop();
  request.context.candyOriginal=candyMoveControl(request.box);
  const snapshot=structuredClone(request);
  const report=await solver.start(request).result;
  assert.equal(report.status,'complete');
  const p=report.recommendation;
  assert.deepEqual(p.order,['4:0','4:1']);
  assert.deepEqual([p.original.rare,p.selected.rare,p.baseline.rare,p.delta.rare],[20,20,15,5]);
  assert.deepEqual(p.selected.outcomes,[{last:50,count:100,rare:20,xl:51,big:22}]);
  assert.equal(p.selected.reach[50].count,100);
  assert.equal(p.keptOriginal,true);
  assert.equal(p.gain,5);
  assert.equal(report.work.controlComputed,110);
  assert.deepEqual(orders.filter(x=>x[1]),[[p.order,true,13001],[p.order,true,23001]]);
  assert.deepEqual(p.changes,[]);
  assert.deepEqual(p.bans,[['leaf-storm'],['leaf-storm']]);
  assert.deepEqual(p.opening,p.bans);
  const transfer=boxSimulation(request,p);
  assert.deepEqual(transfer.team.map(m=>m.ban),p.bans);
  assert.deepEqual([transfer.date,transfer.autoSwitch,transfer.seed,transfer.runs],['2027-02-17',false,23001,100]);
  const repeat=await solver.start(request).result;
  assert.equal(repeat.work.controlComputed,0);
  assert.deepEqual(repeat.recommendation,p);
  // Day fixture accepts a single edit over open moves. The import still beats it.
  const day={...request,night:false};
  const winner=(await solver.start(day).result).recommendation;
  assert.equal(winner.proposed.length,1);
  assert.deepEqual([winner.baseline.mean,winner.adjusted.mean,winner.selected.mean],[49,50,60]);
  assert.equal(winner.keptOriginal,true);
  assert.deepEqual(winner.changes,[]);
  assert.deepEqual(boxSimulation(day,winner).team.map(m=>m.ban),p.bans);
  assert.deepEqual(request,snapshot);
});
