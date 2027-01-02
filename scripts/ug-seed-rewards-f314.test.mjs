// Hand-written replies only. No ticket contains a random stream or a game save.
import assert from 'node:assert/strict';
import test from 'node:test';
import {sample,mockWave} from './ug-seed-play.fixture.mjs';
import {progressSources} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {seedProgress} from '../docs/.vitepress/theme/utils/ugSeedProgress.mjs';
const source=progressSources.find(s=>s.game==='0.6.421');
import {searchSeedWave} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {guestOptions,guestPool,waveOpenings} from '../docs/.vitepress/theme/utils/ugSeedPlanner.mjs';
import {readMenus,readSelection} from '../docs/.vitepress/theme/utils/ugSeedUiCycle.mjs';
import {startSeedDay,waveInput,readWave,confirmTrip,collectWave,refreshOptions} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';
import {combine,summarize,dailyTotals} from '../docs/.vitepress/theme/utils/ugSeedRange.mjs';

const raw=(supreme,candy,fields={})=>({floor:301,cleared:300,ms:60000,geodes:[0,0,0,0,supreme],shards:0,candy,plates:[],...fields});
const guest=team=>team.find(m=>m.source==='loan');
function fixture(size=4,sent=0,tier=2){
  const data={...sample(sent),friendship:[0,1,15,40,80][tier]};
  const {box,seed}=data;
  const regions=['kanto','johto','hoenn','sinnoh','unova','kalos'];
  box.underground={slots:size,extra:size-1,best:150,top:150};
  box.eliteProgress={zones:{},leagues:{},access:{underground:true,forms:false,regions}};
  data.progress={v:1,open:63,done:63,fossils:15,plate:true,side:null};
  Object.defineProperty(seed,'progress',{value:data.progress});
  const {game,build,script}=source;
  Object.assign(seed,{game,build,script,shown:seed.shown.slice(0,size),rows:seed.rows.slice(0,[0,8,9,10,10][size]-sent)});
  return {...waveInput(data,startSeedDay(data)),borrowTier:tier};
}
async function port(t){
  const saved=globalThis.self;
  globalThis.self={postMessage:()=>assert.fail('unexpected port')};
  t.after(()=>{if(saved===undefined)delete globalThis.self;else globalThis.self=saved;});
  const {seedHandler}=await import('../docs/.vitepress/theme/utils/ugSeed.worker.mjs');
  return async(data,reply)=>{
    const messages=[];
    const unsupported=()=>assert.fail('wrong input path');
    const factory=profile=>{seedProgress(profile);return reply;};
    await seedHandler(m=>{if(!m.progress)messages.push(structuredClone(m));},unsupported,factory)(
      {data:structuredClone({...data,source,trainerRoll:true})});
    assert.equal(messages.length,1);
    assert.equal(messages[0].error,undefined);
    return messages[0].result;
  };
}

for(const size of [1,2,3,4])test(size+' bays: equal Supremes reward eligible guests, never at the expense of a Supreme',async t=>{
  const send=await port(t),q=fixture(size),state=startSeedDay(q);
  for(const delta of [0,-1,1]){
    const result=await send(q,({row,team,friendship})=>{
      const borrowed=!!guest(team);
      assert.equal(friendship,borrowed?15:0);
      return raw(1+Number(row.n===1201)+delta*Number(borrowed),
        borrowed&&delta<0?999999:[20,20,20,18][row.n-1201]);
    });
    const rows=readWave(q,state,result),totals=summarize(rows);
    assert.equal(rows.length,size);
    assert.equal(rows.filter(r=>r.guest).length,delta<0?0:size);
    assert.equal(totals.geodes[4],1+size*(delta>0?2:1));
    assert.equal(totals.candy,(size===4?78:size*20)*(delta<0?100:106)/100);
    assert.equal(result.candy,totals.candy);
    assert.deepEqual(result.trips.map(t=>t.candy),rows.map(r=>r.candy*(100+r.bonus)/100));
    assert.equal(new Set(rows.flatMap(r=>r.own)).size,rows.length*(delta<0?3:2));
  }
});

test('all five tiers, exact ties, a three-hundredth improvement, no loan and no regional permission',async t=>{
  const send=await port(t);
  for(const [tier,expected] of [1,1.03,1.06,1.10,1.15].entries()){
    const q=fixture(1,0,tier);
    const result=await send(q,()=>raw(0,1));
    assert.equal(!!result.trips[0].loan,tier>0);
    assert.equal(result.candy,expected);
  }
  // In binary floating point 100*1.1 > 110. Both are exactly 110 here.
  const q=fixture(1,0,3);
  const draw=await send(q,({team})=>guest(team)?raw(2,100,{shards:90000,ms:10}):raw(2,110));
  assert.equal(draw.trips[0].loan,undefined);
  assert.equal(draw.candy,110);
  const onlyOwned=({team,friendship})=>{assert.equal(guest(team),undefined);assert.equal(friendship,0);return raw(1,1);};
  await send({...q,borrowTier:null,friendship:undefined},onlyOwned);
  q.box.eliteProgress.access.regions.length=3;
  await send({...q,progress:{...q.progress,open:15,done:7,plate:false}},onlyOwned);
});

test('a guest-filled slate still compares a feasible owned opening of the same size',async t=>{
  const send=await port(t),q=fixture();
  q.box.mons.length=12;
  const {trips,owned}=waveOpenings(q,guestPool(q));
  assert.equal(trips.filter(t=>t.loan).length,4);
  assert.equal(owned.filter(t=>!t.loan).length,4);
  const all=await send(q,({team})=>guest(team)?raw(0,999):raw(1,2));
  assert.deepEqual([all.geodes[4],all.candy,all.trips.some(t=>t.loan)],[4,8,false]);
  const partial=await send(q,({row,team})=>raw(guest(team)?(row.n===1201?0:2):1,3));
  assert.deepEqual([partial.geodes[4],partial.trips.filter(t=>t.loan).length],[7,3]);
  q.box.mons.length=10;
  const mixed=await send(q,({team})=>guest(team)?raw(1,0):raw(1,2));
  assert.equal(mixed.trips.length,4);
  assert.equal(mixed.trips.filter(t=>t.loan).length,2);
});

test('same plate prefix retains the best candy start, but a different prefix may still win downstream',async()=>{
  const q=fixture(2),{trips}=mockWave(q,[0,1],[]);
  const solve=bonus=>searchSeedWave({...q,trips,swap:false,compareStarts:true,predict:({row,plates,fromFloor})=>{
    if(row.n===1201)return raw(0,fromFloor===50?9:1,{plates:[fromFloor===75?'water':'ice']});
    return raw(plates.includes('water')?bonus:0,fromFloor===25?9:0);
  }});
  const sweet=await solve(0),more=await solve(1);
  assert.deepEqual(sweet.trips.map(t=>t.fromFloor),[50,25]);
  assert.deepEqual(more.trips.map(t=>t.fromFloor),[75,25]);
  assert.deepEqual([sweet.candy,more.candy,more.geodes[4]],[18,10,1]);
  const tie=await searchSeedWave({...q,trips,compareStarts:true,predict:({fromFloor})=>raw(0,1,
    fromFloor===150?{}:{shards:1e5,ms:5,floor:999,cleared:998})});
  assert.deepEqual(tie.trips.map(t=>[t.order,t.slot,t.fromFloor]),trips.map(t=>[t.order,t.slot,150]));
});

test('reassign two owners and reverse dispatch for candy alone; day time and bans still follow the legs',async()=>{
  const q=fixture(2),{trips}=mockWave(q,[0,1],[]);
  const r=await searchSeedWave({...q,trips,keepSlots:true,predict:({row,theme,team})=>{
    const slot=q.shown.indexOf(theme),later=row.n-1201;
    const exchanged=team.map(m=>m.index).join()===['3,1,2','0,4,5'][slot];
    return raw(1,exchanged&&slot!==later?10:1,{ms:later?125000:60000});
  }});
  assert.deepEqual([r.geodes[4],r.candy,r.ms],[2,20,125000]);
  assert.deepEqual(r.trips.map(t=>t.slot),[1,0]);
  assert.deepEqual(r.trips[0].bans[0],['ember']);
  assert.ok(r.trips.every(t=>t.claim===125000/60000));
});

test('a tempting guest blocks a later owner swap on the original route: retain all 83 Supremes',async()=>{
  const q=fixture(3),{trips}=mockWave(q,[0,1,2],[]),pool=guestPool(q);
  const score=[{'0,1,2':5,'3,1,2':8,'3,7,2':10},{'3,4,5':5,'0,4,5':7},{'6,7,8':5,'6,1,8':6}];
  const predict=({team,theme,row})=>{
    const i=row.n-1201;
    const borrowed=!!guest(team);
    const keys=team.map(m=>m.index).join();
    const sweets=borrowed&&team[0].index===3&&team[2].index===2;
    return raw((q.shown[i]===theme?20:0)+(sweets?8:score[i][keys]??0),sweets?500:1);
  };
  const r=await searchSeedWave({...q,trips,predict,guestOptions:g=>guestOptions(q,pool,g).filter(x=>x.team[1].source==='loan').slice(0,1)});
  assert.equal(r.geodes[4],83);
  assert.deepEqual(r.trips[0].order,['77:3','77:7','77:2']);
});

test('the first tied guest can unlock a better reverse order after refining replacements',async()=>{
  const q=fixture(2),{trips}=mockWave(q,[0,1],[]),pool=guestPool(q);
  const favoured=new Map();
  const options=g=>{
    const choices=guestOptions(q,pool,g).filter(x=>x.team[2].source==='loan');
    if(!g.trip.loan)favoured.set(g.index,choices[0].trip.loan.id);
    return choices.slice(0,2);
  };
  const predict=({team,theme,row})=>{
    const i=q.shown.indexOf(theme),m=guest(team);
    if(team[0].index!==3*i||team[1].index!==3*i+1)return raw(0,0);
    const reverse=row.n-1201!==i,first=m?.id===favoured.get(i);
    return raw(reverse?(m&&first?7:0):(m?5:4),m&&!first?100:1);
  };
  const r=await searchSeedWave({...q,trips,predict,guestOptions:options});
  assert.deepEqual(r.trips.map(t=>t.slot),[1,0]);
  assert.equal(r.geodes[4],14);
  assert.ok(r.trips.every(t=>t.loan.id===favoured.get(t.slot)));
});

test('0/1/3/5/10 guest menus rank both rewards, manual lower offers stay selected and reprice the next leg',async t=>{
  const send=await port(t),q=fixture(2),state=startSeedDay(q);
  const base=(await send(q,()=>raw(1,10))).trips;
  const ids=[];
  const price=({team,row,plates})=>{
    const id=guest(team).id;
    if(row.n!==1201)return raw(1,plates.includes('ice')?1:10);
    if(!ids.includes(id))ids.push(id);
    const rank=ids.indexOf(id);
    return raw(rank===2?2:1,rank===4?100:rank,{plates:[rank===2?'water':'ice']});
  };
  const cycle=loanCycle=>send({...q,loanCycle:{base,...loanCycle}},price);
  let full;
  for(const count of [10,5,3,1,0]){
    const {menus}=await cycle({count});
    readMenus(base,count,menus);
    full??=menus[0];
    assert.deepEqual(menus[0],full.slice(0,count));
  }
  assert.deepEqual(full.slice(0,3).map(t=>t.loan.id),[ids[2],ids[4],ids.at(-1)]);
  const selected=[full[1],base[1]],fixed=await cycle({selected});
  const rows=readSelection(q,state,selected,fixed);
  assert.equal(fixed.trips[0].loan.id,ids[4]);
  assert.deepEqual(rows.map(r=>r.candy),[100,1]);
  assert.equal(summarize(rows).candy,107.06);
  assert.equal((await cycle({selected:[full[0],base[1]]})).trips[1].seedResult.candy,10);
});

test('ten independent guests, confirmed history and forecasts all credit only the actual borrowed legs',async t=>{
  const send=await port(t),q=fixture(),history=[];
  let state=startSeedDay(q);
  const seen=new Set(),paid=()=>raw(1,3);
  for(const size of [4,4,2]){
    const data={...waveInput(q,state),borrowTier:2};
    const result=await send(data,paid),rows=readWave(q,state,result);
    assert.equal(rows.length,size);
    assert.equal(rows.filter(r=>r.guest).length,size);
    for(const row of rows){
      assert.ok(!seen.has(row.guest.owner));
      seen.add(row.guest.owner);
      state=confirmTrip(q.seed,state,row);
    }
    history.push(summarize(rows));
    if(state.sent===8){
      const range=await send({...q,forecastState:state},paid);
      assert.equal(range.paths.length,8);
      for(const path of range.paths)assert.deepEqual([path.count,path.candy,path.geodes[4]],[2,6.36,2]);
      assert.ok(dailyTotals(combine(history),false,{...range,finished:true}).every(t=>t.candy===31.8));
    }
    state=collectWave(state,refreshOptions(state).slice(0,4));
  }
  assert.equal(seen.size,10);
  assert.equal(new Set(state.used).size,20);
  assert.equal(combine(history).candy,31.8);
});
