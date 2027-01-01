import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,mockWave} from './ug-seed-play.fixture.mjs';
import {startSeedDay,waveInput,readWave,confirmTrip} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';
import {searchSeedWave} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {seedLoanCycle} from '../docs/.vitepress/theme/utils/ugSeedLoanCycle.mjs';
import {waveCandidates} from '../docs/.vitepress/theme/utils/ugSeedPlanner.mjs';
import {forecast} from '../docs/.vitepress/theme/utils/ugSeedRange.mjs';
import {evaluate} from '../docs/.vitepress/theme/utils/undergroundGoals.mjs';

const stale={goal:{stones:[],candy:true},focus:'candy'};
const raw=(n,extra={})=>({floor:201,cleared:200,ms:2000,shards:0,candy:0,plates:[],geodes:[0,0,0,0,n],...extra});
const rich=n=>raw(n,{floor:999,cleared:998,ms:50,candy:99999,shards:99999,geodes:[999,999,999,999,n]});
function input(slots=[0],loanAt=[],sent=0){
  const data={...sample(sent),...stale},state=startSeedDay(data);
  const args=waveInput(data,state);
  const {trips}=mockWave(args,slots,loanAt);
  return {...args,...stale,trips,borrowTier:loanAt.length?4:null,swap:false,compareStarts:true};
}

test('a single direct Supreme beats any conversions, but a tie including zero retains the first legal layout',async()=>{
  const q=input();
  for(const n of [0,1]){
    const r=await searchSeedWave({...q,predict:({theme,fromFloor})=>
      theme===q.shown[0]&&fromFloor===150?raw(n):rich(n)});
    assert.deepEqual([r.trips[0].slot,r.trips[0].fromFloor,r.scores,r.ms],[0,150,[n],2000]);
  }
  const r=await searchSeedWave({...q,predict:({theme,fromFloor})=>
    theme===q.shown[2]&&fromFloor===75?raw(1):rich(0)});
  assert.deepEqual([r.trips[0].slot,r.trips[0].fromFloor,r.scores],[2,75,[1]]);
  assert.ok(evaluate(rich(0),[3,4]).scores[1]>0); // ordinary conversion remains available
});

test('the message handler applies the same objective to all eight futures and never prefers borrowing on ties',async t=>{
  const saved=globalThis.self;
  globalThis.self={postMessage:()=>assert.fail('unexpected worker post')};
  t.after(()=>{if(saved===undefined)delete globalThis.self;else globalThis.self=saved;});
  const {seedHandler}=await import('../docs/.vitepress/theme/utils/ugSeed.worker.mjs');
  async function send(data){
    let packet;
    const handle=seedHandler(msg=>{packet=msg;},({fromFloor,team})=>{
      const n=Number(fromFloor===75);
      return n && !team.some(m=>m.source==='loan') ? raw(n) : rich(n);
    });
    await handle({data});
    assert.equal(packet.error,undefined);
    return packet.result;
  }
  const q={...input([0],[],8),borrowTier:4,compareStarts:false};
  const result=await send(q);
  const [trip]=result.trips;
  assert.equal(trip.fromFloor,75);
  assert.equal(trip.loan,undefined);
  assert.deepEqual(result.scores,[1]);
  const state=startSeedDay(q);
  const [row]=readWave(q,state,result);
  const forecastState=confirmTrip(q.seed,state,row);
  const {paths}=await send({...q,forecastState});
  assert.equal(paths.length,8);
  for(const path of paths)assert.deepEqual([path.count,path.geodes[4]],[1,1]);
});

test('a different team, cave and order win only at F75, with the next row repriced from its plate prefix',async()=>{
  const q=input([0,1]),seen=new Set();
  const price=({theme,team,row,fromFloor,plates})=>{
    const key=team.map(m=>m.index).join('');
    if(row.n===q.seed.n){
      seen.add(fromFloor);
      return raw(0,{plates:key==='345'&&theme===q.shown[3]&&fromFloor===75?['water']:[]});
    }
    return raw(Number(key==='012'&&theme===q.shown[2]&&plates.includes('water')&&fromFloor===50));
  };
  const predict=Object.assign(args=>price(args),{reprice:args=>price(args)});
  const r=await searchSeedWave({...q,predict});
  assert.deepEqual([...seen].sort((a,b)=>a-b),[1,25,50,75,100,150]);
  assert.deepEqual(r.trips.map(t=>[t.order[0],t.slot,t.fromFloor,t.seedResult.n]),[['77:3',3,75,1201],['77:0',2,50,1202]]);
  assert.deepEqual(r.scores,[1]);
  assert.ok(r.stats.repriceCalls>0);
  assert.equal(r.swapped,false);
});

test('a legal lower start survives even when every full-height candidate misses the day',async()=>{
  const q=input();
  const predict=({fromFloor})=>fromFloor===75?raw(0):raw(50,{ms:3000});
  const r=await searchSeedWave({...q,predict,elapsedMs:86400000-3000});
  assert.deepEqual([r.scores,r.trips[0].fromFloor],[[0],75]);
  await assert.rejects(searchSeedWave({...q,predict,elapsedMs:86400000-2000}),/DAY_LIMIT/);
});

test('guest menus keep nomination order on ties and ignore stale candy priority',async()=>{
  const q=input([0],[0]),ids=[];
  const {menus}=await seedLoanCycle({...q,loanCycle:{base:q.trips,count:10}},{predict:({team})=>{
    ids.push(team.find(m=>m.source==='loan').id);
    return ids.length===4?raw(1):rich(0);
  }});
  assert.equal(ids.length,16);
  assert.deepEqual(menus[0].map(t=>t.loan.id),[ids[3],...ids.filter((_,i)=>i!==3).slice(0,9)]);
});

test('ordinary selection supplies only a starting lineup and future wave inputs omit the old priority',async()=>{
  const q=input([0,1],[],6),state=startSeedDay(q);
  const initialTrips=q.trips.map(t=>({...t,candy:9999,geodes:[0,0,0,0,999]}));
  const args=waveInput({...q,initialTrips},state);
  assert.equal('goal' in args||'focus' in args,false);
  const r=await searchSeedWave({...args,trips:waveCandidates(args),swap:false,compareStarts:true,
    predict:({fromFloor})=>fromFloor===75?raw(1):rich(0)});
  assert.deepEqual(r.scores,[2]);
  assert.ok(r.trips.every(t=>t.fromFloor===75));
  let pending=state;
  for(const row of readWave(q,state,r))pending=confirmTrip(q.seed,pending,row);
  let visited=0;
  const next=await forecast(q,pending,async future=>{
    assert.equal('goal' in future||'focus' in future,false);
    visited++;
    return {...mockWave(future,[0,1],[]),stats:{predictCalls:0}};
  },()=>{},{start:0,end:1});
  assert.equal(visited,1);
  assert.equal(next.paths.length,1);
});
