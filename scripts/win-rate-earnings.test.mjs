import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {after,test} from 'node:test';
import {simulatorImport} from './simulator-snapshot.mjs';
import rules from '../docs/.vitepress/data/simulator/win-rules.json' with {type:'json'};
import boxRules from '../docs/.vitepress/data/box-rules.json' with {type:'json'};

// Follow the actual per-importer Vite mapping, including the owner's local
// slot. Finding a table anywhere in a mixed bundle doesn't identify its use.
const base=new URL('../docs/.vitepress/theme/',import.meta.url);
const util=name=>new URL('utils/'+name+'.mjs',base).href;
const edges=new Map();
const hook=registerHooks({resolve(source,ctx,next){
  const resolved=next(simulatorImport(source,ctx.parentURL)??source,ctx);
  if(source.startsWith('.'))edges.set(ctx.parentURL+' '+source,resolved.url);
  return resolved;
}});
const prior={self:globalThis.self,Worker:globalThis.Worker};
after(()=>{
  hook.deregister();
  for(const [key,value] of Object.entries(prior)){
    if(value===undefined)delete globalThis[key];else globalThis[key]=value;
  }
});
function edge(parent,source){
  const url=edges.get(parent+' '+source);
  assert.ok(url,'Missing import '+source+' from '+parent);
  return url;
}
function view(name,symbol){
  const vue=new URL('components/'+name+'.vue',base);
  const imports=readFileSync(vue,'utf8').matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g);
  const [,,source]=Array.from(imports).find(([,fields])=>fields.split(',').some(f=>f.trim()===symbol));
  return new URL(simulatorImport(source,vue.href)??source,vue).href;
}

const earnings=view('EliteEarningsView','stageRequest');
const {stageRequest,ladders,tiers,captures,bestPlan}=await import(earnings);
const {createEarningsRun,qualities,scanQueue}=await import(util('eliteEarningsRun'));
const {guestVersion}=await import(view('EliteBoxSettings','guestVersion'));
const {eliteScope}=await import(view('EliteBoxSettings','eliteScope'));
const {createRecommendationClient}=await import(util('boxTeam/recommendationClient'));
const {version}=await import(util('boxTeam/request'));
const {pickBox}=await import(util('box'));
const {winModel}=await import(view('WinRateView','winModel'));
const {teamSimulation}=await import(view('WinRateView','receiveTeam'));
const link=view('EliteEarningsView','boxSimulation');
const {boxSimulation}=await import(link);

const ids=[72821,226,589,376,250,282];
const order=ids.map((_,i)=>'58:'+i);
const mons=ids.map((id,i)=>({id,level:100,rank:i===4?4:5,shiny:[0,3,5].includes(i),
  taste:{up:{[[0,1,5].includes(i)?'spa':'atk']:25},h:[0,5].includes(i)?'def':i===1?'atk':'spa'},
  ban:i===4?['fire-spin']:[]}));
const dex={};
for(const region of new Set(mons.filter(m=>m.shiny).map(m=>boxRules.regions[m.id]))){
  const pool=boxRules.pools[region];
  const owned=mons.filter(m=>m.shiny&&boxRules.regions[m.id]===region).map(m=>boxRules.forms[m.id]??m.id);
  for(const id of [...new Set([...owned,...pool])].slice(0,Math.ceil(pool.length*.3)))dex[id]={shiny:true};
}
const box=pickBox({mons:[...mons,{id:150,level:100}],dex,autoSwitch:true});
const input={revision:58,box,night:false,linkTo:null,forme:38602};
const bulk=stageRequest(input,71501,0);
const personal={...bulk,context:{simulation:true,linkTo:null,eliteModel:guestVersion,
  eliteTeamCount:1,eliteGoal:'rate',eliteRoster:'own'}};

// Capture the selected entry point without starting a thread. Only the
// transport acknowledgement is synthetic. Battle blocks below run for real.
async function route(query){
  let owner;
  globalThis.Worker=class{
    constructor(url){owner=url;}
    postMessage({id,request}){
      assert.deepEqual(request,query);
      this.onmessage({data:{id,result:'received'}});
    }
    terminate(){}
  };
  const client=createRecommendationClient();
  try{assert.equal(await client.start(query).result,'received');}
  finally{client.dispose();}
  globalThis.self={};
  await import(owner);
  return owner;
}
const owner=await route(bulk);
const interactive=await route(personal);
const editor=util('winRate.worker');
globalThis.self={};
await import(editor);
const simulate=self.onmessage;
const combat=edge(editor,'./winRate.mjs');

test('earnings routes all ranked and chroma requests through the same battle imports as Elite Box',()=>{
  assert.equal(owner.href,interactive.href);
  assert.equal(owner.href,util('boxTeam/eliteRecommend.worker'));
  assert.ok(guestVersion.endsWith([rules.version,rules.build,rules.sha256].join('/')));
  assert.ok(winModel.includes(rules.sha256));
  const stages=scanQueue(ladders,captures,{},'quick');
  assert.equal(stages.length,ladders.length*tiers.length+captures.length);
  assert.equal(new Set(stages.map(({id,tier})=>id+'/'+tier)).size,stages.length);
  assert.deepEqual(captures.filter(z=>z.kind==='drive').map(z=>z.id).sort(),[64901,64902,64903,64904]);
  for(const {id,tier} of stages){
    const request=stageRequest(input,id,tier);
    assert.equal(request.context.eliteModel,guestVersion);
    assert.equal(request.context.eliteGoal,undefined);
    assert.equal(eliteScope(request).status,'ready',id+'/'+tier);
  }
  const solver=edge(owner.href,'../eliteBox.mjs');
  assert.equal(edge(solver,'./winRate.mjs'),combat);
  const modes=edge(combat,'./winModes.mjs');
  for(const name of ['win-rules','win-targets','win-reference','box-rules']){
    assert.equal(edge(modes,'../../data/'+name+'.json'),new URL('../data/simulator/'+name+'.json',base).href);
  }
  assert.equal(edge(util('eliteSimulation'),'./winModes.mjs'),modes);
  assert.equal(edge(edge(solver,'./eliteBoxCandidates.mjs'),'./winRate.mjs'),combat);
  const scheduler=edge(solver,'./boxTeam/scheduler.mjs');
  assert.equal(edge(edge(scheduler,'./statistics.mjs'),'../winRate.mjs'),combat);
  const host=edge(owner.href,'./recommendHost.mjs');
  assert.equal(edge(edge(host,'./computeBlock.mjs'),'../winRate.mjs'),combat);
  const transfer=edge(link,'./boxTeam/simulationLink.mjs');
  assert.equal(edge(transfer,'./request.mjs'),edge(scheduler,'./request.mjs'));
  assert.equal(edge(earnings,'../../data/pokemon-index.json'),new URL('../data/pokemon-index.json',base).href);
  assert.equal(simulatorImport('./computeBlock.mjs',util('boxTeam/compute.worker')),undefined);
  assert.equal(eliteScope({...bulk,context:{...bulk.context,eliteModel:guestVersion+'/stale'}}).reason,'RULE_MISMATCH');
});

test('the snapshot keeps the same-region guest bonus separate and excludes occupied and replay guests',async()=>{
  const {prepare}=await import(combat);
  const {eliteLoanTeam}=await import(edge(edge(util('eliteSimulation'),'./eliteBoxGuest.mjs'),'./boxTeam/loans.mjs'));
  const owned=eliteScope(bulk).scope;
  assert.equal(owned.loans,undefined);
  const context={...personal.context,eliteRoster:'guest',eliteGuest:{rank:4,bonus:10,taste:false}};
  const guestInput={...personal,context};
  const {scope}=eliteScope(guestInput);
  const guest=scope.loans.find(m=>m.id===260);
  const slots=order.with(1,guest.key);
  const plan={order:slots,selected:{first:23001,n:100}};
  const request=boxSimulation(guestInput,plan);
  assert.equal(boxSimulation(bulk,plan),null);
  assert.equal(boxSimulation(guestInput,{...plan,order:slots.with(0,guest.key)}),null);
  assert.deepEqual(teamSimulation({version:1,request}).request,request);
  const {team}=request;
  assert.equal(team[1].source,'loan');
  assert.ok(team[1].eliteGuest);
  assert.equal(team[1].rank,4);
  assert.equal(boxRules.regions[team[1].id],boxRules.regions[team[3].id]);
  assert.deepEqual(team.map(m=>m.shinyBonus),[6,10,0,6,0,6]);
  const panel=prepare(request).allies;
  const changed=prepare({...request,team:team.with(1,{...team[1],shinyBonus:6})}).allies;
  assert.ok(panel[1].stats.atk>changed[1].stats.atk);
  assert.deepEqual(panel[3].stats,changed[3].stats);
  const replay=eliteScope({...guestInput,target:{id:150,tier:5},context:{...context,eliteBest:5}});
  assert.equal(replay.scope.guestReason,'replay');
  assert.equal(replay.scope.loans.length,0);
  const card={owner:'guest',key:'card',id:260,shiny:true,sb:10,level:100,rank:4,up:{},h:'',ban:[],
    points:0,regionOk:true,away:false,usedToday:false};
  for(const [flag,reason] of [['away','LOAN_BUSY'],['usedToday','LOAN_USED']]){
    assert.equal(eliteLoanTeam({revision:58,linkTo:null,target:bulk.target,team:[],slot:0,
      loan:{...card,[flag]:true}}).reason,reason);
  }
});

// Freeze the already selected formation. Run the real owner slot, scheduler
// and nested worker entry serially, without starting a search or a Worker.
async function finalist(entry,query,nested){
  const host=edge(entry.href,'./recommendHost.mjs');
  const solver=entry.href===util('boxTeam/eliteRecommend.worker')?edge(entry.href,'../eliteBox.mjs'):
    edge(edge(entry.href,'./recommendations.mjs'),'../eliteBox.mjs');
  const {serveRecommendations}=await import(host);
  const {createScheduler}=await import(edge(solver,'./boxTeam/scheduler.mjs'));
  const {withOpenMoves}=await import(edge(edge(solver,'./boxTeam/request.mjs'),'./openMoves.mjs'));
  const child=new URL(readFileSync(entry,'utf8').match(/new URL\('([^']+\.worker\.mjs)'/)[1],entry);
  globalThis.self={};
  if(nested)await import(child);
  const receive=self.onmessage;
  const channel=self;
  let scheduler,report,spawned=false;
  globalThis.self={postMessage:m=>{if(m.result)report=m.result;}};
  serveRecommendations((mode,opts)=>scheduler=withOpenMoves(createScheduler(opts)),()=>{
    spawned=true;
    return {terminate(){},postMessage(data){
      const parent=globalThis.self;
      globalThis.self=channel;
      channel.postMessage=value=>queueMicrotask(()=>this.onmessage({data:structuredClone(value)}));
      try{receive({data:structuredClone(data)});}finally{globalThis.self=parent;}
    }};
  });
  try{
    await self.onmessage({data:{id:1,device:{hardwareConcurrency:12,deviceMemory:16},limit:nested?3:1,
      request:structuredClone({...query,candidates:[{order}]})}});
    assert.equal(report.status,'complete',report.reason);
    assert.equal(spawned,nested);
    const plan=bestPlan(report);
    assert.deepEqual(plan.changes,[{key:'58:4',disable:[],restore:['fire-spin']}]);
    assert.deepEqual(plan.order,order);
    assert.equal(plan.selected.first,23001);
    assert.equal(report.plans[0].screen.baseline.first,13001);
    return plan;
  }finally{scheduler.dispose();}
}
const stats=r=>[r.n,r.wins,r.avgDamage,r.avgTurns,r.avgFainted,r.avgWinTurns,r.damage,r.alive];
test('#58 same formation, enabled moves and verification seeds give identical reports',async t=>{
  const plan=await finalist(owner,bulk,false);
  const other=await finalist(interactive,personal,true);
  const request=boxSimulation(bulk,plan);
  const {boxSimulation:personalLink}=await import(view('BoxTeamPanel','boxSimulation as eliteSimulation'));
  assert.deepEqual(personalLink(personal,other),request);
  const {request:q}=teamSimulation({version:1,request});
  assert.deepEqual(q,request);
  assert.deepEqual(q.team.map(m=>m.id),ids);
  assert.deepEqual(q.team.map(m=>m.shiny),mons.map(m=>m.shiny));
  assert.deepEqual(q.team.map(m=>({up:m.up,h:m.h})),mons.map(m=>m.taste));
  assert.deepEqual(q.team.map(m=>m.shinyBonus),[6,0,0,6,0,6]);
  assert.deepEqual(q.team.map(m=>m.rank),[5,5,5,5,4,5]);
  assert.ok(q.team.every(m=>!m.ban.length&&!m.eliteGuest));
  assert.deepEqual([q.encounter,q.tier,q.night,q.autoSwitch,q.seed,q.runs],['chroma',0,false,true,23001,100]);
  const {prepare}=await import(combat);
  const model=prepare(q);
  assert.equal(model.weather,'psyche');
  assert.ok(model.allies[4].moves.some(m=>m.key==='fire-spin'));
  const {opening}=await import(edge(edge(interactive.href,'../eliteBox.mjs'),'./eliteBoxCandidates.mjs'));
  const leads=opening(eliteScope(bulk).scope,plan);
  assert.deepEqual(leads,opening(eliteScope(personal).scope,other));
  let reply;
  globalThis.self={postMessage:m=>{if(!m.progress)reply=m;}};
  simulate({data:{model:winModel,request:structuredClone(q)}});
  assert.equal(reply.model,winModel);
  const rows=[plan.selected,other.selected,reply.result].map(stats);
  t.diagnostic(JSON.stringify({winModel,leads,earnings:rows[0],personal:rows[1],simulator:rows[2]}));
  assert.deepEqual(rows[0],rows[2]);
  assert.deepEqual(rows[1],rows[2]);
  assert.equal(edge(edge(util('boxTeam/eliteCompute.worker'),'./computeBlock.mjs'),'../winRate.mjs'),combat);
});

test('all earnings qualities discard old or foreign-model results before deciding to skip a stage',async()=>{
  const saved=new Map(),calls=[];
  const runner=()=>createEarningsRun({read:(mode,key)=>saved.get(mode+'|'+key),
    write:(mode,key,value)=>saved.set(mode+'|'+key,value),
    clientFor:()=>({dispose(){},start(request){
      calls.push(request);
      return {result:{status:'complete',plans:[{order,selected:{n:100,first:23001}}]}};
    }})});
  for(const quality of qualities){
    const mode='elite-earnings'+(quality==='quick'?'':'-'+quality);
    const legacy=JSON.stringify(['earnings-3',58,null,false,38602,quality,version]);
    saved.set(mode+'|'+legacy,{results:{'71501/0':{quality}}});
  }
  const first=runner();
  await first.restore(input);
  assert.equal(first.captureCount.value,0);
  for(const quality of qualities)await first.review(input,71501,0,quality);
  assert.deepEqual(calls.map(q=>q.quality),qualities);
  assert.ok(calls.every(q=>q.context.eliteModel===guestVersion));
  const hit=runner();
  await hit.restore({...input,workers:3});
  await hit.review(input,71501,0,'quick');
  assert.equal(hit.results.value['71501/0'].quality,'deep');
  assert.equal(calls.length,3);
  const keys=[...saved.keys()].filter(k=>k.includes(guestVersion));
  assert.equal(keys.length,3);
  for(const key of keys){
    const stale=guestVersion.slice(0,-rules.sha256.length)+'0'.repeat(64);
    saved.set(key.replace(guestVersion,stale),saved.get(key));
    saved.delete(key);
  }
  const miss=runner();
  await miss.restore(input);
  await miss.review(input,71501,0,'quick');
  assert.equal(calls.length,4);
});
