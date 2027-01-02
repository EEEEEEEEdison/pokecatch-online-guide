// Empty rows and explicit synthetic scores. No production predictor or game runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,mockWave} from './ug-seed-play.fixture.mjs';
import {progressSources} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {searchSeedWave,initialTeams} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {guestPool,withGuest,guestOptions} from '../docs/.vitepress/theme/utils/ugSeedPlanner.mjs';
import {startSeedDay,readWave,confirmTrip,collectWave,refreshOptions} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';
import {partyIssue} from '../docs/.vitepress/theme/utils/boxTeam/party.mjs';
import {seedLoanCycle} from '../docs/.vitepress/theme/utils/ugSeedLoanCycle.mjs';

const raw=(supreme,candy,plates=[],ms=1000)=>({floor:201,cleared:200,ms,geodes:[0,0,0,0,supreme],shards:0,candy,plates});
const points=[0,1,15,40,80],percent=[0,3,6,10,15];
const guest=m=>m.source==='loan';
const ids=team=>team.map(m=>guest(m)?'g':m.index).join('/');
function fixture(size=3,tier=2){
  const {box,seed,revision}=sample();
  const friendship=points[tier];
  box.underground={slots:size,extra:size-1,top:150,best:150};
  box.eliteProgress={zones:{},leagues:{},access:{forms:false,underground:true,regions:['kanto','johto','hoenn','sinnoh','unova','kalos']}};
  const progress={v:1,open:63,done:63,fossils:15,plate:true,side:null};
  const {game,build,script}=progressSources.find(s=>s.game==='0.6.421');
  const shown=seed.shown.slice(0,size);
  Object.assign(seed,{game,build,script,shown,rows:seed.rows.slice(0,[0,8,9,10,10][size])});
  Object.defineProperty(seed,'progress',{value:progress});
  delete box.undergroundSeed;
  const q={box,seed,revision,friendship,progress,shown,used:[],sent:0,plates:seed.plates,borrowTier:tier,keepSlots:true};
  const {trips}=mockWave(q,shown.map((_,i)=>i),[]);
  const groups=initialTeams(box,revision,trips,shown,[],friendship,[],progress);
  const pool=guestPool(q);
  const template=pool.find(m=>groups.slice(0,2).every((g,i)=>withGuest(q,g,m,i)));
  assert.ok(template);
  const offer=g=>g.index<2&&!g.trip.loan?[withGuest(q,g,template,g.index)].filter(Boolean):[];
  return {q:{...q,trips,guestOptions:offer},groups,pool,template};
}

// Both loans tie their original at +6%. Their two independent releases must
// join a third party, with the two new plates credited in departure order.
function scores(q,mode='supreme'){
  const predict=({team,theme,row,plates,fromFloor})=>{
    const pos=row.n-q.seed.n,keys=ids(team),add=[];
    if(pos===0&&theme===q.shown[0]&&keys==='g/1/2'&&fromFloor===75)add.push('ice');
    if(pos===1&&theme===q.shown[1]&&keys==='3/g/5'&&fromFloor===50&&plates.includes('ice'))add.push('water');
    if(pos===2&&theme===q.shown[2]&&keys==='0/4/8'&&fromFloor===25&&plates.includes('water')){
      if(mode==='supreme')return raw(2,0,[],2000);
      if(mode==='candy')return raw(1,101+percent[q.borrowTier],[],2000);
      if(mode==='loss')return raw(0,999999);
    }
    return raw(1,team.some(guest)?100:100+percent[q.borrowTier],add);
  };
  predict.reprice=predict;
  return predict;
}

function record(t,label,result){
  t.diagnostic(JSON.stringify({label,score:[result.geodes[4],result.candy],ms:result.ms,stats:result.stats,
    trips:result.trips.map(x=>({slot:x.slot,n:x.seedResult.n,order:x.order,from:x.fromFloor,plates:x.seedResult.plates,
      owner:x.loan?.owner,supreme:x.geodes[4],candy:x.candy}))}));
}

test('two neutral loans unlock a third team and a new plate prefix in searchSeedWave',async t=>{
  const {q,groups}=fixture();
  const predict=scores(q);
  for(const only of [-1,0,1]){
    const one=await searchSeedWave({...q,predict,guestOptions:g=>g.index===only?q.guestOptions(g):[]});
    record(t,'single '+only,one);
    assert.deepEqual(one.trips.map(x=>x.order),q.trips.map(x=>x.order));
    assert.deepEqual([one.geodes[4],one.candy],[3,318]);
  }
  const trips=groups.slice(0,2).map(g=>q.guestOptions(g)[0].trip);
  const team=[groups[0].team[0],groups[1].team[1],groups[2].team[2]];
  trips.push({...q.trips[2],order:team.map(m=>m.key),bans:team.map(m=>m.ban)});
  const witness=await searchSeedWave({...q,trips,guestOptions:undefined,swap:false,predict});
  record(t,'legal witness',witness);
  assert.deepEqual([witness.geodes[4],witness.candy],[4,212]);
  const answer=await searchSeedWave({...q,predict});
  record(t,'joint',answer);
  assert.deepEqual(answer.trips,witness.trips);
  assert.deepEqual(answer.trips.map(x=>x.fromFloor),[75,50,25]);
  assert.deepEqual(answer.trips.map(x=>x.seedResult.plates),[['ice'],['water'],[]]);
  assert.deepEqual(answer.trips[2].bans,[['ember'],[],[]]);
  assert.ok(answer.stats.repriceCalls>0);
  readWave(q,startSeedDay(q),answer);
});

for(const tier of points.keys())test('same Supreme, expected candy once at '+points[tier]+' friendship',async t=>{
  const {q}=fixture(tier===4?4:3,tier);
  const size=q.trips.length;
  const r=await searchSeedWave({...q,predict:scores(q,'candy')});
  record(t,'tier '+tier,r);
  const rows=readWave(q,startSeedDay(q),r);
  assert.deepEqual([r.geodes[4],r.candy],[size,size*(100+percent[tier])+1]);
  assert.deepEqual(rows.slice(0,3).map(row=>row.bonus),[percent[tier],percent[tier],0]);
  assert.equal(new Set(rows.flatMap(row=>row.own)).size,3*size-2);
  assert.equal(r.trips[0].loan.key,r.trips[1].loan.key);
  assert.notEqual(r.trips[0].loan.owner,r.trips[1].loan.owner);
  assert.ok(r.stats.reteamCalls+r.stats.reteamReprices<=720);
});

test('no compulsory loans, no trade of Supreme for candy, strict wave maximum and stable ties',async()=>{
  const {q}=fixture();
  const original=q.trips.map(t=>t.order);
  for(const mode of ['tie','loss']){
    const ans=await searchSeedWave({...q,predict:scores(q,mode)});
    assert.deepEqual(ans.trips.map(t=>t.order),original);
  }
  const solve=extra=>searchSeedWave({...q,predict:scores(q),...extra});
  const near=86400000-2000;
  assert.equal((await solve({elapsedMs:near-1})).geodes[4],4);
  assert.equal((await solve({elapsedMs:near})).geodes[4],3);
  for(const mode of [{compareStarts:false},{swap:false},{dispatchSearch:'fixed'},{guestOptions:()=>[]},
    {borrowTier:null,friendship:0,guestOptions:undefined}]){
    assert.deepEqual((await solve(mode)).trips.map(t=>t.order),original);
  }
});

for(const size of [1,2])test(size+' bay(s) have no third party to rebuild',async()=>{
  const {q}=fixture(size);
  const r=await searchSeedWave({...q,predict:scores(q)});
  assert.equal(r.stats.reteams,undefined);
  assert.deepEqual(r.trips.map(t=>t.order),q.trips.map(t=>t.order));
});

test('new nominations cannot exceed three copies per friend or reuse a guest UID',async()=>{
  const {q,template}=fixture();
  const owner='same';
  const solve=(sameKey,priorLoans)=>searchSeedWave({...q,priorLoans,predict:scores(q),guestOptions:g=>{
    if(g.index>=2||g.trip.loan)return [];
    const opt=withGuest(q,g,template,g.index);
    if(!opt)return [];
    const key=sameKey?'one':'copy'+g.index;
    const id='loan:'+q.revision+':'+owner+':'+key;
    opt.trip.loan={...opt.trip.loan,owner,key};
    opt.trip.order[g.index]=id;
    Object.assign(opt.team[g.index],{key:id,owner,loanKey:key});
    return [opt];
  }});
  const a={owner,key:'a'},b={owner,key:'b'};
  assert.equal((await solve(false,[a])).geodes[4],4);
  assert.equal((await solve(true,[])).geodes[4],3);
  assert.equal((await solve(false,[a,b])).geodes[4],3);
  assert.equal((await solve(false,[{owner,key:'copy0'}])).geodes[4],3);
});

test('bench partner respects day locks, factory, busy members, colour, primal and final bans',async()=>{
  const {q}=fixture();
  q.box.mons.length=16;
  q.box.factoryIndices=[10];
  const set=(i,patch)=>Object.assign(q.box.mons[i],patch);
  set(9,{id:493,shiny:false});set(11,{source:'under'});set(12,{source:'daycare'});
  set(13,{id:49301,shiny:false});set(14,{id:49302,shiny:true});set(15,{away:true});
  set(0,{id:73831,ban:[]});set(4,{id:445,shiny:true});set(6,{id:73821});
  q.trips[0].bans[0]=[];
  const pool=guestPool(q);
  const offer=g=>g.index<2&&!g.trip.loan?guestOptions(q,pool,g).filter(o=>guest(o.team[g.index])).slice(0,1):[];
  const r=await searchSeedWave({...q,used:[9],guestOptions:offer,compareStarts:false,predict:({team,forms})=>{
    assert.ok(!partyIssue('underground',team));
    assert.ok(!team.some(m=>!guest(m)&&[9,10,11,12,13,15].includes(m.index)));
    if(ids(team)==='0/4/14'){
      assert.deepEqual(team.map(m=>m.id),[73831,445,49302]);
      assert.equal(team[2].shiny,true);
      assert.ok(forms.faces.every(m=>m.shiny));
      return raw(1,1);
    }
    return raw(0,0);
  }});
  assert.equal(r.geodes[4],1);
  assert.ok(r.trips.some(t=>t.order.join()==='77:0,77:4,77:14'));
});

test('cancellation and missing quotes propagate from the joint phase',async()=>{
  const {q}=fixture();
  for(const stop of [false,true]){
    let halted=false;
    const predict=input=>{
      assert.ok(!halted);
      if(ids(input.team)==='0/4/8'){
        if(!stop)throw new Error('UNQUOTED');
        halted=true;
      }
      return raw(1,0);
    };
    await assert.rejects(searchSeedWave({...q,predict,cancelled:()=>halted}),stop?{name:'AbortError'}:/UNQUOTED/);
  }
});

test('manual cycling keeps rebuilt partners; collection locks owners for the next visible screen',async()=>{
  const {q}=fixture();
  const predict=scores(q),{trips:base}=await searchSeedWave({...q,predict});
  const run=fields=>seedLoanCycle({...q,loanCycle:{base,...fields}},{predict});
  const {menus}=await run({count:10});
  assert.equal(menus[0].length,10);
  assert.deepEqual(menus[2],[]);
  const changed=await run({selected:base.with(0,menus[0][0])});
  assert.notEqual(changed.trips[0].loan.id,base[0].loan.id);
  assert.deepEqual(changed.trips[2].order,base[2].order);
  assert.deepEqual((await run({selected:base})).trips,base);
  const start=startSeedDay(q);
  const state=readWave(q,start,changed).reduce((s,row)=>confirmTrip(q.seed,s,row),start);
  const next=collectWave(state,refreshOptions(state).slice(0,3));
  assert.deepEqual([next.sent,next.elapsed,next.guests.length],[3,2000,2]);
  assert.deepEqual(next.plates,['fire','ice','water']);
  const args={...q,...next,elapsedMs:next.elapsed,priorLoans:next.guests,predict:()=>raw(1,0)};
  const {trips}=mockWave(args,[0,1,2],[]);
  await assert.rejects(searchSeedWave({...args,trips:trips.with(0,{...trips[0],order:base[2].order})}),/REUSED_TODAY/);
  const shortlist=guestPool(args).slice(0,1);
  const result=await searchSeedWave({...args,trips,guestOptions:g=>guestOptions(args,shortlist,g),compareStarts:false});
  const rows=readWave(q,next,result);
  assert.deepEqual(rows.map(row=>row.n),[1204,1205,1206]);
  assert.ok(rows.every(row=>row.own.every(i=>!state.used.includes(i))));
});

test('four bays with the complete visible guest shortlist obey the shared price limit',async t=>{
  const {q,pool}=fixture(4);
  let calls=0;
  const predict=({team,theme,row,fromFloor,plates})=>{
    calls++;
    const key=ids(team);
    if(key==='0/4/8'&&theme===q.shown[2]&&row.n===1203&&fromFloor===75)return raw(2,0);
    if(!team.some(guest))return raw(1,106);
    const donor=key==='g/1/2'||key==='3/g/5';
    return raw(Number(donor),100,donor&&fromFloor===25&&!plates.includes('ice')?['ice']:[]);
  };
  predict.reprice=predict;
  const answer=await searchSeedWave({...q,predict,guestOptions:g=>guestOptions(q,pool,g)});
  record(t,'shortlist',answer);
  const {stats}=answer;
  assert.equal(calls,stats.predictCalls+stats.repriceCalls);
  assert.equal(answer.geodes[4],5);
  assert.equal(answer.trips[2].fromFloor,75);
  assert.ok(stats.reteams<=120);
  assert.equal(stats.reteamCalls+stats.reteamReprices,720);
  readWave(q,startSeedDay(q),answer);
});

test('a rebuilt receiver retains its existing guest and the two donors keep separate providers',async()=>{
  const {q}=fixture();
  const {trips}=mockWave(q,[0,1,2],[2]);
  const r=await searchSeedWave({...q,trips,compareStarts:false,predict:({team,theme})=>
    raw(Number(ids(team)==='0/4/g'&&theme===q.shown[2]),0)});
  assert.equal(r.geodes[4],1);
  assert.deepEqual(r.trips[2].loan,trips[2].loan);
  assert.deepEqual(r.trips[2].order,['77:0','77:4',trips[2].order[2]]);
  assert.equal(new Set(r.trips.map(t=>t.loan.owner)).size,3);
  readWave(q,startSeedDay(q),r);
});
