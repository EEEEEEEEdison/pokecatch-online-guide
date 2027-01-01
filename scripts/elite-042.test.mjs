// Static contracts and fixed counts. No live player, Worker or battle.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {simulatorImport} from './simulator-snapshot.mjs';
import snapshot from '../docs/.vitepress/data/simulator/win-rules.json' with {type:'json'};
import party from '../docs/.vitepress/data/simulator/box-rules.json' with {type:'json'};
import {eliteSource} from '../docs/.vitepress/theme/utils/eliteBoxStages.mjs';
import {currentEliteTable,sameEliteRelease} from '../docs/.vitepress/theme/utils/eliteBoxRelease.mjs';
import {throwBudget} from '../docs/.vitepress/theme/utils/captureClock.mjs';

const release={version:'0.6.42',build:'25df107092',sha256:'5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'};
const old={version:'0.6.41',build:'8d943327fc',sha256:'b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'};
const eq=assert.deepEqual;
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' vs '+b);
const cards=eliteSource.groups.flat().map(id=>({id}));
const available={zone:[...eliteSource.approach,383].map(id=>({id})),mega:cards,roam:[{id:243}],chroma:[...cards,{id:716}]};
const battle={activeRage:true,jointSwitch:true};
const util=name=>new URL('../docs/.vitepress/theme/utils/'+name+'.mjs',import.meta.url).href;
const asData=(body,type='text/javascript')=>({shortCircuit:true,url:'data:'+type+','+encodeURIComponent(body)});
let index=0;
// Deliberately incomplete metadata and one hand-built enemy. The fixture
// cannot be used as a real snapshot or produce a battle outcome.
async function fixture(opts={}){
  const suffix='?static42='+index++;
  const tables={
    'win-rules':{...release,battle,rageTeam:true,powerHp:true,...opts.rules},
    'win-targets':{...release,world:{catch:.01},normalCatch:3/255,roamCatch:.04,catchRate:.01,dexSteps:10,dexMax:20,...opts.targets},
    'box-rules':opts.box??release,
    'elite-wild':{game:opts.wild??release,zones:{145:{}},count:4}
  };
  const hook=registerHooks({resolve(name,ctx,next){
    if(ctx.parentURL?.endsWith(suffix)){
      const table=tables[name.match(/data\/([^/]+)\.json$/)?.[1]];
      if(table)return asData(JSON.stringify(table),'application/json');
      if(name==='./winModes.mjs')return asData(
        'export const sameBuild='+(opts.sameBuild??true)+',available='+JSON.stringify(available)+
        ',battlePlan=q=>({catchRate:q.encounter?3/255:0,groups:[{power:q.encounter ? 0.352 : '+(opts.power??.867)+
        ',team:[{level:100,shiny:false,id:'+(opts.id??145)+',rank:q.tier,hpPower:q.encounter?6.156:'+(opts.hp??4.6413)+'}]}]})');
      if(name==='./captureClock.mjs')return next(name+suffix,ctx);
      if(/^\.\/eliteBox(Compat|Clock|Guest)\.mjs$/.test(name))return next(name+suffix,ctx);
    }
    return next(name,ctx);
  }});
  try{
    const get=name=>import(util(name)+suffix);
    return {...await get('eliteBoxCompat'),...await get('eliteBoxClock'),...await get('eliteBoxGoal'),
      ...await get('eliteBoxGuest'),...await get('eliteBoxGate')};
  }finally{hook.deregister()}
}

test('release and plan admission distinguish 0.6.42, old snapshots, hotfixes and missing behaviour',async()=>{
  eq(eliteSource.release,release);
  for(const table of [old,{...release,build:old.build},{...release,sha256:old.sha256}]){
    assert(!currentEliteTable(table));
    assert(!sameEliteRelease(release,table)&&!sameEliteRelease(table,release));
  }
  const t={id:145,tier:1},zone={...t,tier:0,encounter:'zone'};
  assert((await fixture()).eliteModelReady(t));
  for(const x of [{targets:old},{box:old},{rules:old},{sameBuild:false},{power:1},{hp:1},{id:144},
    {rules:{powerHp:null}},{rules:{rageTeam:false}},{rules:{battle:{activeRage:true}}},{rules:{battle:{jointSwitch:true}}},
    {rules:{sha256:old.sha256}},{targets:{build:old.build}}]){
    assert(!(await fixture(x)).eliteModelReady(t),JSON.stringify(x));
  }
  assert((await fixture()).eliteModelReady(zone));
  const mixed=await fixture({wild:old});
  assert(!mixed.eliteModelReady(zone)&&mixed.eliteModelReady(t));
});

test('a stale or missing model stamp cannot reach a 0.6.42 goal search',async()=>{
  const {guestVersion,eliteScope}=await fixture();
  assert(guestVersion.endsWith([release.version,release.build,release.sha256].join('/')));
  for(const eliteGoal of ['rate','time','capture'])for(const eliteModel of [undefined,guestVersion.replace('0.6.42','0.6.41')]){
    eq(eliteScope({box:{},context:{eliteModel,eliteGoal}}).reason,'RULE_MISMATCH');
  }
});

test('fixed 4× metrics cover three goals, two Mega counters, base chance and retries',async()=>{
  const {pityCounter,captureMetrics,objectiveSeconds}=await fixture();
  const stats={n:100,wins:80,rate:.8,steps:2000,avgSteps:20,directDefeats:5,catchRate:.01};
  const at=(target,encounter)=>({mode:'elite',target,encounter,tier:0,misses:250});
  for(const {id} of cards)for(const [mode,store] of [['mega','mc'],['chroma','cx']]){
    eq(pityCounter(mode,id),store);
    const q=at(id,mode),{nextRate,expectedThrows}=throwBudget(store,.01,250);
    near(nextRate,.011);
    eq(objectiveSeconds('rate',q,stats),null);
    eq(objectiveSeconds('time',q,stats),28);
    near(objectiveSeconds('capture',q,stats),1.12*(20.95*expectedThrows/.8-1));
    eq(objectiveSeconds('capture',q,{...stats,directDefeats:undefined}),null);
    eq(objectiveSeconds('capture',q,{...stats,wins:0}),null);
    eq(objectiveSeconds('capture',q,{...stats,directDefeats:21}),null);
  }
  eq(pityCounter('zone',383),'legTries');
  eq(pityCounter('chroma',716),null);
  near(objectiveSeconds('capture',at(716,'chroma'),stats),1.12*(20.95*125-1));
  for(const q of [at(243,'roam'),...eliteSource.approach.map(id=>at(id,'zone'))]){
    eq(captureMetrics(q,stats).scope,'boss-only');
    eq(objectiveSeconds('capture',q,stats),null);
  }
  for(const x of [{sameBuild:false},{targets:old},{targets:{sha256:old.sha256}}]){
    const mixed=await fixture(x);
    eq(mixed.pityCounter('mega',71501),null);
    eq(mixed.objectiveSeconds('capture',at(71501,'mega'),stats),null);
  }
});

// Exercise the real import routing with the installed tables. Re-run this
// with ELITE_REQUIRE_042=1 on the integration tree to require the new model.
test('installed '+snapshot.version+' snapshot: Box → simulator for 1–6 members, all three goals and both sources',async t=>{
  if(process.env.ELITE_REQUIRE_042==='1')assert(currentEliteTable(snapshot),'0.6.42 required');
  const hook=registerHooks({resolve(name,ctx,next){return next(simulatorImport(name,ctx.parentURL)??name,ctx)}});
  t.after(()=>hook.deregister());
  const load=x=>import(util(x)+'?simulator');
  const {pickBox}=await load('box');
  const {eliteScope}=await load('eliteBoxGate');
  const {receiveTeam}=await load('teamSimulation');
  const {prepare}=await load('winRate');
  const {objectiveSeconds}=await load('eliteBoxGoal');
  const {guestVersion,boxSimulation}=await import(util('eliteSimulation'));
  const box=pickBox({autoSwitch:true,mons:[25,9,65,68,76,80].map((id,i)=>({id,level:100,rank:3,shiny:true,ban:i?[]:['growl']}))});
  box.shinyDex=party.pools.kanto.slice(0,Math.ceil(party.pools.kanto.length*.3));
  const target={id:145,tier:0,encounter:'chroma'};
  const stats={n:100,wins:50,steps:980,directDefeats:0,catchRate:.01};
  for(const eliteGoal of ['rate','time','capture'])for(const guest of [false,true]){
    const context={simulation:true,linkTo:null,eliteModel:guestVersion,eliteGoal,eliteTeamCount:1,
      ...eliteGoal==='capture'&&{eliteCanThrow:true},
      ...guest?{eliteRoster:'guest',eliteGuest:{rank:4,bonus:10,taste:false}}:{eliteRoster:'own'}};
    const input={mode:'elite',revision:4,target,box,context,night:false};
    const checked=eliteScope(input);
    eq(checked.status,'ready');
    const {scope}=checked;
    for(let size=1;size<=6;size++){
      const order=scope.stock.members.slice(0,size).map(m=>m.key),slot=Math.min(size-1,2);
      if(guest)order[slot]=scope.loans.find(m=>m.id===6).key;
      const request=boxSimulation(input,{order,opening:order.toReversed(),selected:{first:23001,n:100}});
      let raw=JSON.stringify({version:1,request});
      const received=receiveTeam('?from=team',()=>({getItem:()=>raw,removeItem:()=>{raw=null}}));
      eq(received.request,request);
      eq(request.mode,'elite');eq(request.autoSwitch,true);
      eq(request.team.map(m=>m.id),order.map((_,i)=>guest&&i===slot?6:box.mons[i].id));
      eq(request.team.map(m=>m.shinyBonus),order.map((_,i)=>guest&&i===slot?10:6));
      eq(request.team[0].ban,guest&&!slot?[]:['growl']);
      eq(request.team.filter(m=>m.eliteGuest).length,Number(guest));
      const model=prepare(received.request);
      eq(model.groups.length,1);eq(model.weather,'storm');
      const result=objectiveSeconds(eliteGoal,request,stats);
      if(eliteGoal==='rate')eq(result,null);
      else near(result,eliteGoal==='time'?1.12*980/50:1.12*(980*2+199));
    }
    if(guest){
      const replay=eliteScope({...input,target:{id:145,tier:5},context:{...context,eliteBest:5}});
      eq(replay.scope.guestReason,'replay');eq(replay.scope.loans.length,0);
    }
  }
});
