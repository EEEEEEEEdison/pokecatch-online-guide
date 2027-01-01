import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,mockWave} from './ug-seed-play.fixture.mjs';
import {deviceSource,seedRules} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';
import {searchSeedWave} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {guestPool,waveCandidates} from '../docs/.vitepress/theme/utils/ugSeedPlanner.mjs';
import {seedLoanCycle} from '../docs/.vitepress/theme/utils/ugSeedLoanCycle.mjs';
import {forecast,scenarioScreen,dailyTotals} from '../docs/.vitepress/theme/utils/ugSeedRange.mjs';
import {runSeedWave} from '../docs/.vitepress/theme/utils/ugSeedClient.mjs';

const regions=['kanto','johto','hoenn','sinnoh','unova','kalos'];
const caps=[0,8,9,10,10];
function fixture(slots,sent=0){
  const {box,revision,seed}=sample(sent);
  box.underground={slots,extra:slots-1,best:150,top:150};
  box.eliteProgress={zones:{},leagues:{},access:{underground:true,forms:false,regions:regions.slice(0,4)}};
  Object.assign(seed,deviceSource,{shown:seed.shown.slice(0,slots),rows:seed.rows.slice(0,caps[slots]-sent)});
  const progress={v:1,open:31,done:15,fossils:1,plate:true,side:null};
  return {box,revision,seed,progress,sent,used:seed.used,shown:seed.shown,plates:seed.plates,friendship:80,borrowTier:4};
}
const raw=(ms=500)=>({ms,geodes:[1,1,0,2,1],shards:100,candy:20,plates:[],floor:202,cleared:201});
const forbidden=()=>assert.fail('no observation expected');
function pending(input,slot=0){
  const {shown,used,plates,sent}=input;
  return {sent:sent+1,shown,used:[...used,sent*3,sent*3+1,sent*3+2],plates,
    elapsed:0,pending:[{slot,ms:60000}],guests:[]};
}
const reply=(args,slots)=>({...mockWave(args,slots,[]),stats:{predictCalls:0}});

test('each released position sees every outside cave; preserve all 960 four-bay cases',()=>{
  for(const size of [1,2,3,4]){
    const {shown}=fixture(size);
    const outside=seedRules.themes.filter(t=>!shown.includes(t));
    for(let mask=1;mask<1<<size;mask++){
      const pending=shown.flatMap((_,slot)=>mask>>slot&1?[{slot}]:[]);
      for(let depth=0;depth<8;depth++){
        const seen=shown.map(()=>new Set());
        for(let index=0;index<outside.length;index++){
          const screen=scenarioScreen({shown,pending},index,depth);
          assert.equal(new Set(screen).size,size);
          screen.forEach((v,i)=>seen[i].add(v));
          if(size===4){
            const perm=depth%2?[3,1,4,7]:[0,1,3,4];
            let k=0;
            assert.deepEqual(screen,shown.map((v,i)=>mask>>i&1?
              outside[(perm[k++]+index*(depth%2?3:1)+depth)%8]:v));
          }
        }
        seen.forEach((set,i)=>assert.deepEqual(set,new Set(mask>>i&1?outside:[shown[i]])));
      }
    }
  }
});

test('partial wave near the daily limit uses the matching row suffix at every bay count',async()=>{
  for(const size of [1,2,3,4]){
    const input=fixture(size,caps[size]-1);
    const trips=mockWave(input,[size-1],[]).trips;
    const calls=[];
    const answer=await searchSeedWave({...input,trips,keepSlots:true,predict:q=>{
      assert.deepEqual(q.progress,input.progress);
      calls.push([q.row.n,q.fromFloor]);
      return raw();
    }});
    assert.deepEqual(calls,[150,1,25,50,75,100].map(floor=>[input.seed.n,floor]));
    assert.equal(answer.trips[0].slot,size-1);
    assert.equal(waveCandidates(input).length,1);
  }
});

test('only complete paths are eligible for daily totals, no padding for empty stock',async()=>{
  for(const size of [1,2,3,4]){
    const q=fixture(size,caps[size]-2);
    let i=0;
    const events=[];
    const res=await forecast(q,pending(q),args=>{
      assert.deepEqual(args.progress,q.progress);
      assert.equal(args.sent,caps[size]-1);
      assert.equal(args.elapsedMs,60000);
      if(++i===1)throw Error('NO_SEED_TEAM');
      return reply(args,[size-1]);
    },e=>events.push(e));
    assert.equal(res.paths.length,12-size-1);
    assert.ok(res.paths.every(path=>path.count===1));
    assert.deepEqual(events.at(-1),{done:12-size,total:12-size});
    const stop=await forecast(q,pending(q),()=>{throw Error('DAY_LIMIT');},()=>{});
    assert.deepEqual(dailyTotals({},false,{...stop,finished:true}),[]);
  }
});

test('do not guess the slot count or progress from a screen',async()=>{
  const q=fixture(2);
  delete q.progress;
  assert.throws(()=>waveCandidates(q),/PROGRESS/);
  delete q.box.underground.extra;
  assert.throws(()=>waveCandidates(q),/INVALID_SLOTS/);
});

test('validated projection required, region masks and source cannot be mixed',async()=>{
  const q=fixture(3);
  const trips=mockWave(q,[2],[]).trips;
  const reject=(changes,error)=>assert.rejects(searchSeedWave({...q,trips,predict:forbidden,...changes}),error);
  for(const patch of [{open:29},{done:31},{plate:null},{fossils:16},{v:2},{other:0},{side:'to'}]){
    await reject({progress:{...q.progress,...patch}},/PROGRESS|REGIONS|LINK/);
  }
  await reject({seed:{...q.seed,...seedRules}},/SEED_VERSION/);
  await reject({box:{...q.box,underground:{extra:1,slots:3}}},/INVALID_SLOTS/);
  await reject({seed:{...q.seed,rows:q.seed.rows.slice(1)}},/INVALID_PREFIX/);
  await reject({shown:q.shown.slice(1)},/INVALID_SCREEN/);
  await reject({trips:[{...trips[0],slot:3,theme:undefined}]},/INVALID_TRIP/);
  await reject({used:[0]},/REUSED_TODAY/);
  await reject({trips:mockWave(q,[1,1],[]).trips},/INVALID_SCREEN/);
  await reject({sent:9,trips:mockWave(q,[1,2],[]).trips},/INVALID_PREFIX/);
  const later=fixture(2,4);
  const manual=mockWave(later,[1],[]).trips;
  await assert.rejects(searchSeedWave({...later,used:[],trips:manual,predict:forbidden}),/INVALID_PREFIX/);
  await assert.rejects(searchSeedWave({...later,plates:[],trips:manual,predict:forbidden}),/INVALID_PREFIX/);
  const bad=structuredClone(later);
  bad.seed.rows[0].n++;
  await assert.rejects(searchSeedWave({...bad,trips:manual,predict:forbidden}),/SEED_ROW_MISSING/);
  const stale=fixture(2);
  stale.box.underground.best=1;
  stale.box.underground.top=1;
  await assert.rejects(searchSeedWave({...stale,trips:mockWave(stale,[0],[]).trips,predict:forbidden}),/INVALID_TRIP/);
});

test('prefix offsets, owner locks, colours, precise 24h boundary and different cave on a reused bay',async()=>{
  const q=fixture(2,4);
  const later={...q,sent:5,used:q.used.concat(12,13,14),shown:['frozen',q.shown[1]],plates:['fire','ice']};
  const trips=mockWave(later,[1,0],[]).trips;
  const seen=[];
  const predict=({row,theme,plates})=>{
    seen.push([row.n,theme,plates]);
    return {...raw(999),plates:plates.includes('water')?[]:['water']};
  };
  const args={...later,trips,swap:false,keepSlots:true,elapsedMs:86400000-1000};
  const result=await searchSeedWave({...args,predict});
  assert.deepEqual(result.trips.map(t=>t.seedResult.n),[1206,1207]);
  assert.ok(seen.some(([n,t])=>n===1206&&t==='frozen'));
  assert.ok(seen.filter(([n])=>n===1207).every(([,t,p])=>p.includes('water')&&p.includes('ice')));
  await assert.rejects(searchSeedWave({...args,predict:()=>raw(1000)}),/DAY_LIMIT/);
  const first=fixture(2,1);
  first.box.mons[0].id=493;
  first.box.mons[3].id=49301;
  first.box.mons[3].shiny=first.box.mons[0].shiny;
  const god={...first,trips:mockWave(first,[1],[]).trips};
  await assert.rejects(searchSeedWave({...god,predict:forbidden}),/REUSED_TODAY/);
  first.box.mons[3].shiny=!first.box.mons[0].shiny;
  assert.equal((await searchSeedWave({...god,predict:()=>raw()})).trips.length,1);
});

test('no invented extra teams when the remaining roster is small, or no legal borrower exists',()=>{
  for(const size of [1,2,3,4]){
    const q=fixture(size);
    q.box.mons=q.box.mons.slice(0,3);
    assert.equal(waveCandidates(q).length,1);
    assert.throws(()=>waveCandidates({...q,used:[0]}),/NO_SEED_TEAM/);
    assert.throws(()=>waveCandidates({...q,sent:caps[size]}),/NO_SEED_TEAM/);
    assert.deepEqual(guestPool({...q,borrowTier:null}),[]);
    const pool=guestPool(q);
    assert.ok(pool.length);
    assert.ok(waveCandidates({...q,used:[0]},pool)[0].loan);
    q.progress={...q.progress,open:15,done:7,plate:false};
    q.box.eliteProgress.access.regions=regions.slice(0,3);
    assert.deepEqual(guestPool(q),[]);
  }
});

test('loan menus and fixed reselection preserve two owners, bans, priced order and earlier plates',async()=>{
  for(const size of [1,2,3,4]){
    const n=Math.min(2,size);
    const q=fixture(size,caps[size]-n);
    const slots=Array.from({length:n},(_,i)=>size-i-1);
    const base=mockWave(q,slots,[0]).trips;
    const original=structuredClone(base);
    const run=(options,predict)=>seedLoanCycle({...q,loanCycle:{base,...options}},{predict});
    const off=await run({count:0},forbidden);
    assert.equal(off.stats.predictCalls,0);
    const menus=(await run({count:3},input=>{
      assert.deepEqual(input.progress,q.progress);
      return raw();
    })).menus;
    assert.equal(menus[0].length,3);
    assert.equal(new Set([base[0],...menus[0]].map(t=>t.loan.id)).size,4);
    const selected=base.with(0,menus[0][0]),observed=[];
    const out=await run({selected},args=>{
      observed.push([args.row.n,args.friendship,args.plates]);
      assert.deepEqual(args.progress,q.progress);
      return {...raw(),plates:args.plates.includes('ice')?[]:['ice']};
    });
    assert.deepEqual(observed,n===1?[[q.seed.n,80,['fire']]]:
      [[q.seed.n,80,['fire']],[q.seed.n+1,0,['fire','ice']]]);
    assert.deepEqual(base,original);
    assert.deepEqual(out.trips.map(t=>t.slot),slots);
    assert.deepEqual(out.trips[0].order.slice(0,2),base[0].order.slice(0,2));
    assert.deepEqual(out.trips[0].bans.slice(0,2),base[0].bans.slice(0,2));
    assert.equal(out.trips[0].loan.owner,base[0].loan.owner);
    assert.equal(out.trips[0].loan.id,selected[0].loan.id);
    assert.equal(out.trips[0].candy,23);
    assert.equal(out.trips[0].shards,100*1.15);
    assert.deepEqual(out.trips[0].geodes,raw().geodes);
    if(n>1)assert.equal(out.trips[1].candy,20);
    await assert.rejects(run({selected},()=>raw(86400000)),/DAY_LIMIT/);
  }
});

test('guest access, quota, disjoint loan copies and all five friendship levels',async()=>{
  const q=fixture(3);
  const trips=mockWave(q,[2,0,1],[0,1,2]).trips;
  const options={...q,trips,keepSlots:true,swap:false};
  const first=trips[0].loan;
  await assert.rejects(searchSeedWave({...options,priorLoans:[first],predict:forbidden}),/REUSED_TODAY/);
  const priorLoans=[1,2,3].map(i=>({owner:first.owner,key:'old'+i}));
  await assert.rejects(searchSeedWave({...options,priorLoans,predict:forbidden}),/LOAN_QUOTA/);
  for(const [i,friendship] of [0,1,15,40,80].entries()){
    const mixed=mockWave({...q,friendship},[2,0,1],[0,1,2]).trips;
    const out=await searchSeedWave({...options,trips:mixed,friendship,borrowTier:i,predict:()=>raw()});
    assert.equal(new Set(out.trips.map(t=>t.loan.id)).size,1);
    assert.equal(new Set(out.trips.map(t=>t.loan.owner)).size,3);
    assert.equal(out.trips[0].seedResult.fb,[0,.03,.06,.10,.15][i]);
  }
  q.progress={...q.progress,open:15,done:7,plate:false};
  q.box.eliteProgress.access.regions=regions.slice(0,3);
  await assert.rejects(searchSeedWave({...options,progress:q.progress,predict:forbidden}),/REGION/);
});

test('full and partial screen forecasts stay in order with single lane and reversed segments',async t=>{
  const ports=[];
  class Port {
    constructor(){ports.push(this);}
    postMessage(message){this.data=structuredClone(message);}
    terminate(){this.closed=true;}
    async deliver(){
      const d=this.data;
      const result=await forecast(d,d.forecastState,solve,p=>this.onmessage({data:{progress:p}}),d.sampleRange);
      this.onmessage({data:{result}});
    }
  }
  for(const [key,value] of Object.entries({Worker:Port,navigator:{hardwareConcurrency:16,deviceMemory:16}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  function solve(args){
    assert.equal(args.progress.v,1);
    const slots=args.shown.length;
    assert.equal(args.shown.length,args.box.underground.extra+1);
    const n=Math.min(caps[slots]-args.sent,slots);
    const out=reply(args,Array.from({length:n},(_,i)=>slots-1-i));
    out.trips[0].seedResult.candy=seedRules.themes.indexOf(args.shown[slots-1]);
    return out;
  }
  for(const size of [1,2,3,4]){
    const q=fixture(size);
    const forecastState=pending(q,size-1), saved=structuredClone(forecastState);
    const expected=await forecast(q,forecastState,solve,()=>{});
    assert.equal(expected.paths.length,12-size);
    assert.ok(expected.paths.every(p=>p.count===caps[size]-1));
    for(const width of [1,2,4,8]){
      const events=[];
      const job=runSeedWave({...q,forecastState,workerLimit:width,onProgress:p=>events.push(p)});
      const batch=ports.splice(0);
      assert.equal(batch.length,width);
      const ids=batch.flatMap(p=>{
        const {start=0,end=12-size}=p.data.sampleRange??{};
        return Array.from({length:end-start},(_,i)=>start+i);
      });
      assert.deepEqual(ids,Array.from({length:12-size},(_,i)=>i));
      for(const port of batch.reverse())await port.deliver();
      assert.deepEqual(await job,expected);
      assert.deepEqual(events,Array.from({length:12-size},(_,i)=>({done:i+1,total:12-size})));
      assert.ok(batch.every(p=>p.closed));
    }
    assert.deepEqual(forecastState,saved);
  }
});

test('invalid prefix, impossible duration or truncated future never creates a daily value',async()=>{
  const q=fixture(2),s=pending(q);
  const call=(state,solve=forbidden,range)=>forecast(q,state,solve,()=>{},range);
  await assert.rejects(call({...s,pending:[...s.pending,...s.pending]}),/INVALID_PREFIX/);
  await assert.rejects(call({...s,sent:10}),/INVALID_PREFIX/);
  await assert.rejects(call(s,forbidden,{start:0,end:11}),/INVALID_RANGE/);
  assert.deepEqual((await call({...s,elapsed:86400000-60000})).paths,[]);
  assert.deepEqual((await call(s,args=>reply(args,[0,1]))).paths.length,10);
  assert.deepEqual((await call(s,args=>{
    if(args.sent>=3)throw Error('NO_SEED_TEAM');
    return reply(args,[0,1]);
  })).paths,[]);
});

test('real message handler forwards projected progress to the injected adapter only',async t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'self');
  globalThis.self={postMessage:forbidden};
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'self',descriptor);else delete globalThis.self;});
  const {seedHandler}=await import('../docs/.vitepress/theme/utils/ugSeed.worker.mjs');
  async function request(data,quote){
    const messages=[];
    const run=seedHandler(m=>messages.push(m),quote);
    await run({data:structuredClone(data)});
    return messages.at(-1);
  }
  for(const size of [1,2,3,4]){
    const input=fixture(size,caps[size]-1);
    const numbers=new Set();
    const quote=({row,progress,team})=>{
      assert.deepEqual(progress,input.progress);
      numbers.add(row.n);
      return {...raw(),geodes:[0,0,0,0,Number(team.some(m=>m.source==='loan'))]};
    };
    const answer=await request(input,quote);
    assert.equal(answer.error,undefined);
    const base=answer.result.trips;
    assert.equal(base.length,1);
    assert.ok(base[0].loan);
    assert.deepEqual([...numbers],[input.seed.n]);
    const menu=await request({...input,loanCycle:{base,count:1}},quote);
    assert.equal(menu.result.menus[0].length,1);
    const noLoans=await request({...input,borrowTier:null},quote);
    assert.ok(!noLoans.result.trips[0].loan);
    const previous=fixture(size,caps[size]-2);
    const range=await request({...previous,borrowTier:null,forecastState:pending(previous),sampleRange:{start:0,end:1}},quote);
    assert.equal(range.result.paths[0].count,1);
    const invalid=await request({...input,progress:{...input.progress,plate:null}},forbidden);
    assert.equal(invalid.error,'INVALID_PROGRESS');
  }
});

test('ten identical loan templates are distinct across waves and the day is not shortened',async()=>{
  const q=fixture(3);
  const row=mockWave(q,[0],[0]).trips[0];
  const first={...pending(q),used:[0,1],guests:[{owner:'assumed_1',key:'guest_1'}]};
  let last;
  const out=await forecast(q,first,args=>{
    last=args;
    assert.equal(new Set(args.priorLoans.map(g=>g.owner)).size,args.sent);
    assert.equal(args.used.length,2*args.sent);
    const slots=Array.from({length:Math.min(3,10-args.sent)},(_,i)=>i);
    const wave=mockWave(args,slots,slots);
    assert.ok(wave.trips.every(t=>t.loan.id===row.loan.id));
    return {...wave,stats:{predictCalls:0}};
  },()=>{},{start:0,end:1});
  assert.equal(last.sent,7);
  assert.equal(out.paths[0].count,9);
  assert.deepEqual(out.paths[0].geodes,[18,0,9,27,3]);
});

test('locked IDs, tampered rows and forbidden loans stop before any quote',async()=>{
  const q=fixture(2,7);
  const base=mockWave(q,[0,1],[0]).trips;
  const cycle=update=>seedLoanCycle({...q,loanCycle:{base,count:1},...update},{predict:forbidden});
  await assert.rejects(cycle({used:[...q.used,21]}),/REUSED_TODAY/);
  const duplicate=structuredClone(base);
  duplicate[1].slot=0;
  duplicate[1].theme=duplicate[0].theme;
  await assert.rejects(cycle({loanCycle:{base:duplicate,count:1}}),/INVALID_SCREEN/);
  await assert.rejects(cycle({sent:8}),/INVALID_PREFIX/);
  await assert.rejects(cycle({borrowTier:null,loanCycle:{base,selected:base}}),/INVALID_LOAN_CHOICE/);
  const tooMany=fixture(1);
  await assert.rejects(cycle({...tooMany}),/INVALID_LOAN_CHOICE/);
});

test('a terminal wave still needs an intact imported prefix and a legal wave clock',async()=>{
  for(const size of [1,2,3,4]){
    const q=fixture(size,caps[size]-1);
    const state=pending(q,size-1);
    const run=changes=>forecast(q,{...state,...changes},forbidden,()=>{});
    const valid=await run({elapsed:86400000-60001});
    assert.equal(valid.paths.length,12-size);
    assert.ok(valid.paths.every(path=>path.count===0));
    assert.deepEqual((await run({elapsed:86400000-60000})).paths,[]);
    await assert.rejects(run({used:[]}),/INVALID_PREFIX/);
    await assert.rejects(run({plates:[]}),/INVALID_PREFIX/);
    await assert.rejects(run({pending:[{slot:0,ms:-1}]}),/INVALID_PREFIX/);
    await assert.rejects(run({shown:['frozen',...q.shown.slice(1)]}),/INVALID_SCREEN/);
  }
});

test('the shipped full-pool adapter refuses projected inputs before any planning',async t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'self');
  const messages=[];
  globalThis.self={postMessage:m=>messages.push(m)};
  t.after(()=>{if(before)Object.defineProperty(globalThis,'self',before);else delete globalThis.self;});
  await import('../docs/.vitepress/theme/utils/ugSeed.worker.mjs?f273-guard');
  // No inventory or finite row material is supplied, even if the guard regresses.
  const {seed,progress}=fixture(1);
  await self.onmessage({data:{seed,progress}});
  assert.deepEqual(messages,[{error:'UNSUPPORTED_PROGRESS'}]);
});
