// Synthetic empty rows and hand-written rewards only. No engine or Worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,mockWave} from './ug-seed-play.fixture.mjs';
import {progressSources} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {initialTeams,searchSeedWave} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {guestOptions,guestPool,withGuest} from '../docs/.vitepress/theme/utils/ugSeedPlanner.mjs';
import {partyIssue} from '../docs/.vitepress/theme/utils/boxTeam/party.mjs';

const raw=(supreme=0,candy=0,ms=1000,plates=[])=>({floor:201,cleared:200,ms,geodes:[0,0,0,0,supreme],shards:0,candy,plates});
const ids=team=>team.map(m=>m.key).join('|');
const guest=team=>team.find(m=>m.source==='loan');
function fixture(size,sent=0,borrowed=[]){
  const {box,seed,revision,friendship}=sample(sent);
  box.underground={slots:size,extra:size-1,top:150,best:150};
  box.eliteProgress={zones:{},leagues:{},access:{forms:false,underground:true,regions:['kanto','johto','hoenn','sinnoh','unova','kalos']}};
  const progress={v:1,open:63,done:63,fossils:15,plate:true,side:null};
  const {game,build,script}=progressSources.find(s=>s.game==='0.6.421');
  const shown=seed.shown.slice(0,size);
  Object.assign(seed,{game,build,script,shown,rows:seed.rows.slice(0,[0,8,9,10,10][size]-sent)});
  delete box.undergroundSeed;
  const q={box,seed,revision,friendship,progress,shown,used:seed.used,sent,plates:seed.plates,borrowTier:4,keepSlots:true};
  const {trips}=mockWave(q,shown.map((_,i)=>i),borrowed);
  const groups=initialTeams(box,revision,trips,shown,q.used,friendship,[],progress);
  const pool=guestPool(q);
  return {q:{...q,trips},groups,pool};
}

for(const size of [1,2,3,4])test(size+' bay(s): every shortlisted replacement travels with its own bay, partners and bans',async()=>{
  const {q,groups,pool}=fixture(size);
  const last=size-1;
  const options=g=>g.index===last&&!g.trip.loan?guestOptions(q,pool,g):[];
  const choices=options(groups[last]);
  assert.ok(choices.length>=3);
  const target=ids(choices.at(-1).team),attempts=new Map(choices.map(c=>[ids(c.team),new Set()]));
  const events=[];
  const result=await searchSeedWave({...q,guestOptions:options,compareStarts:false,onProgress:e=>events.push(e),
    predict:({team,theme,row})=>{
      assert.ok(!partyIssue('underground',team));
      if(theme===q.shown[last])attempts.get(ids(team))?.add(row.n);
      return raw(Number(ids(team)===target&&row.n===q.seed.n&&theme===q.shown[last]),1);
    }});
  for(const rows of attempts.values())assert.equal(rows.size,size);
  assert.deepEqual(result.trips[0].order,choices.at(-1).trip.order);
  assert.deepEqual(result.trips[0].bans,choices.at(-1).trip.bans);
  assert.deepEqual([result.geodes[4],result.candy,result.trips[0].slot],[1,size+.15,last]);
  assert.equal(result.trips.filter(t=>t.loan).length,1);
  assert.ok(events.every(({done,total},i)=>done<=total&&(!i||done>=events[i-1].done)));
  assert.equal(events.at(-1).done,events.at(-1).total);
  if(size>1){
    assert.ok(result.stats.loanReused>0);
    // One replacement can add at most one quote per ticket per choice here.
    assert.ok(result.stats.loanCalls<=size*result.stats.loanChoices);
  }
});

test('changing a borrowed seat in the middle needs both a different earlier start and a repriced successor',async()=>{
  const {q,groups,pool}=fixture(3,0,[2]);
  const options=g=>g.index===2?guestOptions(q,pool,g):[];
  const target=ids(options(groups[2]).at(-1).team);
  const predict=({team,theme,row,plates,fromFloor})=>{
    const i=row.n-q.seed.n;
    if(!i&&theme===q.shown[1]&&fromFloor===50)return raw(0,0,1000,['ice']);
    if(i===1&&ids(team)===target&&theme===q.shown[2]&&fromFloor===75&&plates.includes('ice'))return raw(0,2,2700,['water']);
    return raw(Number(i===2&&theme===q.shown[0]&&fromFloor===25&&plates.includes('water')),10);
  };
  predict.reprice=predict;
  const solve=extra=>searchSeedWave({...q,guestOptions:options,predict,...extra});
  const yes=await solve({elapsedMs:86400000-2701});
  assert.equal(yes.geodes[4],1);
  assert.deepEqual(yes.trips.map(t=>[t.slot,t.fromFloor]),[[1,50],[2,75],[0,25]]);
  assert.equal(yes.trips[1].order.join('|'),target);
  assert.deepEqual(yes.trips[2].bans[0],['ember']);
  assert.ok(yes.stats.repriceCalls>0);
  assert.equal((await solve({elapsedMs:86400000-2700})).geodes[4],0);
  assert.equal((await solve({compareStarts:false})).geodes[4],0);
});

test('a previous dispatch consumes a physical loan and the third seat exhausts its owner, not the template',async()=>{
  const {q,groups,pool}=fixture(2,3);
  const template=pool.find(m=>groups.every(g=>withGuest(q,g,m,2)));
  const options=g=>g.trip.loan?[]:[withGuest(q,g,template,2)].filter(Boolean);
  const {owner,key}=options(groups[1])[0].trip.loan;
  const solve=priorLoans=>searchSeedWave({...q,priorLoans,guestOptions:options,predict:({team,row})=>{
    const m=guest(team);
    assert.ok(team.every(p=>!q.used.includes(p.index)));
    assert.ok(row.n>=1204&&row.n<=1205);
    if(m&&m.owner===owner)assert.ok(priorLoans.length<3&&!priorLoans.some(l=>l.key===m.loanKey));
    return raw(Number(m?.owner===owner&&row.n===1204),1);
  }});
  const a={owner,key:'a'},b={owner,key:'b'},c={owner,key:'c'};
  for(const used of [[a,b,c],[{owner,key}]]){
    const blocked=await solve(used);
    assert.equal(blocked.geodes[4],0);
    assert.equal(blocked.trips.filter(t=>t.loan).length,1);
    assert.notEqual(blocked.trips.find(t=>t.loan).loan.owner,owner);
  }
  const free=await solve([a,b]);
  assert.equal(free.geodes[4],1);
  assert.equal(free.trips[0].loan.owner,owner);
  assert.equal(free.trips[0].loan.key,free.trips[1].loan.key);
  assert.notEqual(free.trips[0].loan.owner,free.trips[1].loan.owner);
  assert.deepEqual(free.trips.map(t=>t.seedResult.n),[1204,1205]);
});

test('stable incumbent, strict candy improvement, no loan, fixed modes and cancellation in the extra pass',async()=>{
  const {q,groups,pool}=fixture(2);
  const options=g=>g.index===1&&!g.trip.loan?guestOptions(q,pool,g):[];
  const target=ids(options(groups[1]).at(-1).team);
  const solve=(delta,extra={})=>searchSeedWave({...q,guestOptions:options,compareStarts:false,
    predict:({team,row})=>raw(1,guest(team)?100+Number(ids(team)===target&&row.n===q.seed.n)*delta:115),...extra});
  const tie=await solve(0);
  assert.deepEqual(tie.trips.map(t=>t.order),q.trips.map(t=>t.order));
  const win=await solve(1);
  assert.equal(win.trips[0].order.join('|'),target);
  assert.deepEqual([win.geodes[4],win.candy],[2,231.15]);
  for(const mode of [{dispatchSearch:'fixed'},{dispatchSearch:'before'},{dispatchSearch:'after'},{swap:false},{guestOptions:undefined}]){
    const fixed=await solve(1,mode);
    assert.deepEqual(fixed.trips,tie.trips);
    assert.equal(fixed.stats.loanOrders,undefined);
  }
  let stop=false;
  await assert.rejects(solve(1,{cancelled:()=>stop,predict:({team,row})=>{
    if(ids(team)===target&&row.n===q.seed.n)stop=true;
    return raw(0);
  }}),{name:'AbortError'});
});

test('a change cannot introduce a duplicate party member or a second loan',async()=>{
  const {q,groups,pool}=fixture(2,0,[0]);
  const duplicate={...pool[0],id:groups[1].team[0].id,shiny:groups[1].team[0].shiny};
  assert.equal(withGuest(q,groups[1],duplicate,2),null);
  assert.equal(withGuest(q,groups[0],pool[0],0),null);
  const result=await searchSeedWave({...q,guestOptions:g=>guestOptions(q,[duplicate],g),predict:({team})=>{
    assert.ok(!partyIssue('underground',team));
    return raw(1,10);
  }});
  assert.equal(result.geodes[4],2);
});
