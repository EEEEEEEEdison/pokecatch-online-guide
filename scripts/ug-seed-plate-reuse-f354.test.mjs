// Synthetic receipts only. The worker tests replace the entire engine import.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {reuseSeedPlates} from '../docs/.vitepress/theme/utils/ugSeedPlateReuse.mjs';
import {seedProgress} from '../docs/.vitepress/theme/utils/ugSeedProgress.mjs';
import {freePlates} from '../docs/.vitepress/theme/utils/ugSeedEngineLoot.mjs';
import {progressSources} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {searchSeedWave} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {sample,mockWave} from './ug-seed-play.fixture.mjs';

import {targets} from '../docs/.vitepress/theme/utils/ugBoxModel.mjs';

const all=freePlates([]),regions=['kanto','johto','hoenn','sinnoh','unova','kalos'];
function profile(){
  const box={mons:[],linkTo:null,underground:{extra:3,top:150,best:150},
    eliteProgress:{zones:{},leagues:{},access:{regions,underground:true,forms:false}}};
  return {source:progressSources.find(s=>s.game==='0.6.421'),trainerRoll:true,box,borrowTier:2,plates:[],
    progress:{v:1,open:63,done:63,fossils:15,plate:true,side:null}};
}
const row=()=>({n:1,plan:[1,2,3,4],fight:[4,3,2,1],loot53:'fixture'});
const query=()=>({row:row(),theme:'dark',fromFloor:25,night:false,friendship:0,plates:[],
  team:[6,9,3].map(id=>({id,key:'mock:'+id,level:100,rank:5,ban:[],source:'box',away:false}))});
const result=(plates=[],t=1)=>({floor:201+t,cleared:200+t,ms:60000*t,geodes:[t,1,1,0,t],candy:10*t,shards:t,plates});
function rig(full,initial=()=>result(),view=profile()){
  let calls=0;
  const raw=q=>initial(q);
  raw.reprice=(q,first)=>{calls++;return full(q,first)};
  return {price:reuseSeedPlates(view,raw),calls:()=>calls};
}

test('no plate with slack keeps every reward, zero remaining types always asks for the full receipt',()=>{
  const {price,calls}=rig(()=>result([],2)),q=query(),first=price(q);
  assert.deepEqual(price.reprice({...q,plates:all.slice(0,-1)},first),first);
  assert.equal(calls(),0);
  assert.equal(price.reprice({...q,plates:all},first).candy,20);
  const empty=price({...q,plates:all});
  assert.equal(price.reprice(q,empty).candy,20);
  assert.equal(calls(),2);
});

test('equal remaining capacity is not equal identity; share names only and keep the other team’s own loot, duration and order',()=>{
  const {price,calls}=rig(q=>result(q.plates.includes('fire')?['poison','rock']:['ground','rock']),
    q=>result(['water','rock'],q.team[0].id===6?1:3));
  const a=query(),b={...a,team:a.team.slice().reverse()};
  const x=price(a),y=price(b);
  const first=price.reprice({...a,plates:['fire','grass']},x);
  first.plates.pop();
  assert.deepEqual(price.reprice({...b,plates:['grass','fire']},y),result(['poison','rock'],3));
  assert.deepEqual(price.reprice({...a,plates:['grass','ice']},x),result(['ground','rock']));
  assert.equal(calls(),2);
  assert.deepEqual(x.plates,['water','rock']);
});

test('pool exhaustion at, below or above the observed drop count is asymmetric',()=>{
  const q=query();
  for(const [a,b] of [[2,3],[3,2],[2,2],[3,1],[1,3],[0,2]]){
    const {price,calls}=rig(()=>result(all.slice(0,Math.min(2,b)),4),()=>result(all.slice(0,Math.min(2,a))));
    const from={...q,plates:all.slice(a)},to={...q,plates:all.slice(b)};
    price(to); // A warmed destination must not mask an exhausted first receipt.
    const before=price(from);
    assert.equal(price.reprice(to,before).candy,40);
    assert.equal(calls(),1);
  }
});

test('reserved initial plates and non-shiny Arceus forms count once, including overlap with held plates',()=>{
  const view=profile();view.plates=[all[0]];
  view.box.mons=[{id:49301,shiny:false},{id:49302,shiny:false},{id:49303,shiny:true},{id:493,shiny:false}];
  assert.deepEqual(seedProgress(view).reserved,all.slice(0,2));
  const {price,calls}=rig(()=>result([],3),()=>result(),view),q=query(),first=price(q);
  assert.equal(price.reprice({...q,plates:all.slice(3)},first).candy,10);
  assert.equal(price.reprice({...q,plates:all.slice(2)},first).candy,30);
  assert.equal(price.reprice({...q,plates:[all[0],...all.slice(2)]},first).candy,30);
  assert.equal(calls(),2);
});

test('same departure number cannot carry a first result across rows, plan, fight or loot changes',()=>{
  const q=query(),{price,calls}=rig(()=>{throw new RangeError('MISSING_SEED_TRIP')});
  const first=price(q);
  const rejects=input=>assert.throws(()=>price.reprice(input,first),/MISSING_SEED_TRIP/);
  rejects({...q,row:row()});
  q.row.fight[2]++;rejects(q);q.row.fight[2]--;
  q.row.plan[1]++;rejects(q);q.row.plan[1]--;
  q.row.loot53='new';rejects(q);price(q);
  q.row.loot53='fixture';rejects(q);
  assert.equal(calls(),5);
});

test('mismatched teams, forms, time, tier and anonymous sources still go through the checked path',()=>{
  const q=query(),{price,calls}=rig(()=>{throw new RangeError('checked fallback')});
  q.forms={bonus:0.1,faces:[{id:49302}]};
  const first=price(q),other=structuredClone(q.team);
  for(const patch of [{team:other.slice().reverse()},{forms:{...q.forms,bonus:0.2}},{night:true},
    {theme:'ancient'},{fromFloor:1},{friendship:15},{team:other.with(0,{...other[0],owner:'assumed_2'})}]){
    assert.throws(()=>price.reprice({...q,...patch},first),/checked fallback/);
  }
  q.team[1].ban.push('ember');assert.throws(()=>price.reprice(q,first),/checked fallback/);
  assert.throws(()=>price.reprice(q,{...first}),/checked fallback/);
  assert.equal(calls(),9);
});

test('missing source, invalid progress and invalid plate names surface real validators, and failed fallbacks are not cached',()=>{
  const bad=profile();bad.source={...bad.source,sha256:'0'.repeat(64)};
  assert.throws(()=>reuseSeedPlates(bad,assert.fail),/WRONG_SOURCE/);
  assert.throws(()=>reuseSeedPlates({...profile(),progress:{}},assert.fail),/PROGRESS/);
  assert.throws(()=>reuseSeedPlates({...profile(),plates:['bad']},assert.fail),/PLATES/);
  const view=profile(),checked=seedProgress(view),q=query();
  const {price,calls}=rig(input=>{checked.checkParty(input.team,input.friendship);throw new Error('receipt missing')},
    input=>{checked.target(input.theme,input.fromFloor);return result(['grass'])},view);
  const first=price(q);
  assert.throws(()=>price({...q,theme:'bad'}),/TRIP/);
  assert.throws(()=>price.reprice({...q,plates:['bad']},first),/INVALID_SEED_PLATES/);
  assert.throws(()=>price.reprice({...q,friendship:80},first),/INVALID_FRIENDSHIP/);
  for(let i=0;i<2;i++)assert.throws(()=>price.reprice({...q,plates:['fire']},first),/receipt missing/);
  assert.equal(calls(),3);
});

test('the same row and team never share a first receipt or plate list across solves',()=>{
  const q=query(),other={...q,plates:['ice']};
  const a=rig(()=>result(['poison']),()=>result(['fire']));
  const b=rig(()=>result(['water']),()=>result(['fire']));
  const x=a.price(q),y=b.price(q);
  assert.deepEqual(a.price.reprice(other,x).plates,['poison']);
  assert.deepEqual(b.price.reprice(other,y).plates,['water']);
  assert.equal(b.calls(),1);
  b.price.reprice(other,x);assert.equal(b.calls(),2);
});

const held=mask=>all.filter((_,i)=>mask&(1<<i));

test('one bounded solve keeps the oldest lists readable past 2048 and falls back beyond 32768',()=>{
  const {price,calls}=rig(()=>result(['fairy']),()=>result(['fairy']));
  const q=query(),first=price(q),at=mask=>price.reprice({...q,plates:held(mask)},first);
  for(let i=1;i<32768;i++)assert.deepEqual(at(i),first);
  assert.equal(calls(),32767);
  for(const mask of [1,255,256,2048,4095,4096,32767])assert.deepEqual(at(mask),first);
  assert.equal(calls(),32767);
  at(32768);at(32768);at(1);
  assert.equal(calls(),32769);
});

test('exact keys with a common bucket: 64 retained, overflow checks again, no overwriting',()=>{
  const {starts,themes}=targets.underground;
  const q=query(),samples=[];
  // Generate public queries for one bucket, using only legal counts, cave
  // indices and starts. All use material slot 0, which cannot be recycled.
  for(let low=0;low<65536&&samples.length<65;low++){
    const key=Math.imul(low,0x0e8b2f51)>>>0;
    if(key>>>28)continue;
    const cave=themes[(key>>>24)&15],fromFloor=starts[(key>>>21)&7];
    const names=held(key),count=1+((key>>>17)&15);
    if(!cave||!fromFloor||count>=names.length)continue;
    assert.equal(Math.imul(key,0x9e3779b1)>>>16,0);
    samples.push({...q,theme:cave.key,fromFloor,plates:all.filter(p=>!names.includes(p)),drop:names.slice(0,count).reverse()});
  }
  assert.equal(samples.length,65);
  const answer=x=>result(x.drop.slice()),{price,calls}=rig(answer,answer);
  const first=samples.map(price);
  for(const i of [...samples.keys(),64,0])assert.deepEqual(price.reprice(samples[i],first[i]),first[i]);
  assert.equal(calls(),2);
});

test('ordered 16-name lists keep the last type and do not alias cave, start or drop count',()=>{
  const q=query(),drops=all.slice(1).reverse();
  const {price,calls}=rig(()=>assert.fail(),x=>result(x.drop.slice()));
  for(const patch of [{drop:drops},{drop:all.slice(0,15)},{drop:all.slice(0,16),theme:'ancient'},
    {drop:all.slice(0,16),fromFloor:1}]){
    const a={...q,...patch},first=price(a),hit=price.reprice(a,first);
    assert.deepEqual(hit.plates,patch.drop);hit.plates.reverse();
    assert.deepEqual(price.reprice(a,first).plates,patch.drop);
  }
  assert.equal(calls(),0);
});

test('a fifth material or a restored row cannot reclaim an old slot',()=>{
  const q=query(),{price,calls}=rig(()=>result(['bug']),()=>result(['ice']));
  const old=price(q);
  for(let i=1;i<=4;i++){
    q.row.plan[1]++;
    const first=price(q);
    assert.deepEqual(price.reprice(q,first).plates,[i===4?'bug':'ice']);
  }
  q.row.plan[1]=2;
  assert.deepEqual(price.reprice(q,old).plates,['bug']);assert.equal(calls(),2);
});

function input(){
  const {box,seed,revision}=sample(),view=profile(),{game,build,script}=view.source;
  delete box.undergroundSeed;
  Object.assign(box,{eliteProgress:view.box.eliteProgress,underground:{extra:1,slots:2,top:25,best:25}});
  Object.assign(seed,{game,build,script,shown:seed.shown.slice(0,2),rows:seed.rows.slice(0,9)});
  const q={...view,box,seed,revision,borrowTier:null,friendship:0,night:false,sent:0,used:[],plates:seed.plates,shown:seed.shown};
  q.trips=mockWave(q,[0,1],[]).trips.map(t=>({...t,fromFloor:25}));
  return q;
}

test('a cancellation raised inside the remaining full path is never swallowed',async()=>{
  let stop=false;
  const q=input();
  const {price}=rig(()=>{stop=true;return result(['ice'])},x=>result(x.row.n===q.seed.n?(x.fromFloor===1?['grass']:[]):['ice']),q);
  await assert.rejects(searchSeedWave({...q,predict:price,swap:false,cancelled:()=>stop}),{name:'AbortError'});
});

test('worker leaves legacy and injected pricing intact; each progress solve gets a fresh reservation context',async t=>{
  let created=0,full=0;
  const make=()=>{
    created++;
    const f=x=>result(x.row.n===1201&&x.fromFloor===1?['water']:[]);
    f.reprice=()=>{full++;return result([],4)};
    globalThis.lastRaw=f;return f;
  };
  const hooks=registerHooks({load(url,ctx,next){
    // Drive the worker's wave callback twice with explicit fixture screens.
    // Do not infer the contents of any future screen or run a forecast.
    if(url.endsWith('/ugSeedLoanCycle.mjs'))return {format:'module',shortCircuit:true,
      source:'export function seedLoanCycle(q,{predict}){return predict===globalThis.lastRaw;}'};
    if(url.endsWith('/ugSeedRange.mjs'))return {format:'module',shortCircuit:true,
      source:'export async function forecast(input,next,solve){return [await solve(input),await solve(next)]}'};
    if(url.endsWith('/ugSeedEngine.mjs'))return {format:'module',shortCircuit:true,
      source:'export const predictSeedTrip=globalThis.unexpected,createProgressSeedPredictor=globalThis.fixtureFactory'};
    return next(url,ctx);
  }});
  globalThis.unexpected=()=>assert.fail('wrong input path');globalThis.fixtureFactory=make;
  let out;const send=m=>{if(!m.progress)out=m;};globalThis.self={postMessage:send};
  t.after(()=>{hooks.deregister();delete globalThis.self;delete globalThis.fixtureFactory;delete globalThis.unexpected;delete globalThis.lastRaw;});
  const {seedHandler}=await import('../docs/.vitepress/theme/utils/ugSeed.worker.mjs');
  const q=input();
  await self.onmessage({data:q});assert.equal(out.error,undefined);
  assert.ok(out.result.stats.repriceCalls>0);assert.equal(full,0);
  await self.onmessage({data:structuredClone(q)});assert.equal(created,2);assert.equal(full,0);
  const following={...q,plates:[...q.plates,'grass']};
  await self.onmessage({data:{...q,forecastState:following}});
  assert.equal(out.error,undefined);assert.equal(out.result.length,2);
  assert.equal(created,4);assert.equal(full,0);
  await seedHandler(send,globalThis.unexpected,()=>make())({data:q});
  assert.equal(out.error,undefined);assert.equal(full,out.result.stats.repriceCalls);assert.ok(full>0);
  await self.onmessage({data:{...q,loanCycle:true}});assert.equal(out.result,true);
  await self.onmessage({data:{...q,trainerRoll:undefined}});assert.equal(out.error,'INVALID_PROGRESS');
  await self.onmessage({data:{...q,source:undefined}});assert.equal(out.error,'UNSUPPORTED_PROGRESS');
  const other=input();other.box.mons=other.box.mons.slice(0,3);other.trips=[];
  await self.onmessage({data:other});assert.equal(out.result.trips.length,1);
  const old=sample();
  const legacy={...q,source:undefined,progress:undefined,trainerRoll:undefined,seed:old.seed,box:old.box,shown:old.seed.shown};
  delete legacy.box.undergroundSeed;
  const saved=full;
  await seedHandler(send,make())({data:legacy});
  assert.equal(out.error,undefined);assert.ok(full>saved);
  // With no progress, a short legacy inventory may send just one legal party.
  legacy.box.mons.length=3;legacy.trips=[];
  await seedHandler(send,make())({data:legacy});
  assert.equal(out.result.trips.length,1);
  legacy.box.mons.length=2;
  await seedHandler(send,make())({data:legacy});
  assert.equal(out.error,'NO_SEED_TEAM');
});
