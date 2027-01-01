import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderer,h,reactive,toRaw} from 'vue';
import {example,limits} from './ug-seed-ui-f277.fixture.mjs';
import {sample} from './ug-seed-play.fixture.mjs';
import {bindDay,cursors,marker} from '../docs/.vitepress/theme/utils/ugSeedDays.mjs';
import {deviceSource,seedRules} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';
import * as client from '../docs/.vitepress/theme/utils/ugSeedClient.mjs';
import {useSeedWave} from '../docs/.vitepress/theme/utils/ugSeedUiSession.mjs';
import {waveInput,startSeedDay,confirmTrip,readWave,collectWave,refreshOptions} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';

const source={...deviceSource,sha256:'b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'};
const points=[0,1,15,40,80];
const forbidden=()=>assert.fail('unexpected execution');
const fake='local-only-marker';
const restore=(t,key,value)=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
};

// The real parent gives beginDay and waveRoster the very same Vue proxy.
// This adapter models only identity and receipt binding, never device storage.
function approved(size,sent=1,borrowed=1,early=false,trainerRoll=false){
  const q=example(size,sent,borrowed);
  const {progress,revision}=q;
  if(early){
    Object.assign(progress,{open:15,done:7,plate:false,fossils:0});
    q.box.eliteProgress.access.regions.pop();
    q.seed.plates=[];
  }
  const seed={...q.seed,progress:Object.freeze(progress),extraField:fake};
  Object.defineProperty(seed,'priorGuests',{value:borrowed});
  seed.rows.forEach(row=>Object.assign(row,{plan:[1,2,3,4],fight:[4,3,2,1],loot53:'fixed',secret:fake}));
  q.box.eliteProgress={...q.box.eliteProgress,zones:{},leagues:{}};
  q.box.eliteProgress.access.forms=true;
  delete q.box.undergroundSeed;
  const box=reactive({...q.box,undergroundDevice:fake,undergroundReserve:fake});
  box.mons[0].source='under';
  box.mons[0].uid=fake;
  const record={revision,layout:{progress,trainerRoll},grant:fake};
  bindDay(seed,record);
  const counts={source:0,roster:0};
  function requireSame(b,s){if(b!==box||s!==seed)throw new Error('STALE');}
  const device={
    waveRoster(b,s){
      requireSame(b,s);
      counts.roster++;
      return {...b,mons:b.mons.map(m=>m.source==='under'?{...m,source:'box'}:m)};
    },
    checkProgressReceipt(s,r){
      if(s!==seed||r.grant!==record.grant||r.layout!==record.layout)throw new Error('STALE');
    },
    progressSource(b,s){
      requireSame(b,s);
      counts.source++;
      return {...source,extra:fake};
    }
  };
  const roster=device.waveRoster(box,seed);
  return {box,seed,roster,revision,device,counts,record};
}
function open(q,tier=null){
  const {box,runWave}=client.reviewedWaveClient(q,q.device);
  const input={box,seed:q.seed,revision:q.revision,progress:q.seed.progress,priorGuests:q.seed.priorGuests,
    borrowTier:tier,friendship:points[tier],goal:{stones:[3,4],candy:true},focus:'stones',night:false};
  const state=startSeedDay(input);
  const request=s=>({...waveInput(input,s),borrowTier:tier});
  return {input,state,request,runWave};
}
function mount(t,props,ready=true){
  let app;
  t.after(()=>app?.unmount());
  const store=new Map(ready?[[marker,String(props.revision)]]:[]);
  restore(t,'localStorage',{getItem:key=>store.get(key)});
  restore(t,'window',{setInterval:()=>1,clearInterval(){},addEventListener(){},removeEventListener(){}});
  restore(t,'document',{addEventListener(){},removeEventListener(){}});
  const view=createRenderer({createElement:()=>({}),insert(){},remove(){},parentNode(){},nextSibling(){}});
  let ui;
  app=view.createApp({setup(){ui=useSeedWave(reactive(props));return ()=>h('div');}});
  app.mount({});
  return ui;
}

test('a Vue-wrapped seed still finds its bound day when the readiness marker is gone',t=>{
  const q=approved(2);
  const ui=mount(t,{...q,box:q.roster,runWave:forbidden},false);
  assert.equal(ui.blocked.value,'STALE');
});
test('neither a cloned credential nor the roster, raw Box or a claimed source proves approval',async t=>{
  const q=approved(2);
  restore(t,'Worker',class {constructor(){forbidden();}});
  const clone=bindDay({...q.seed},q.record);
  for(const patch of [{seed:clone},{box:q.roster},{box:toRaw(q.box)},{revision:78}]){
    assert.throws(()=>client.reviewedWaveClient({...q,...patch},q.device),/STALE/);
  }
  assert.throws(()=>client.reviewedWaveClient({...q,seed:sample().seed},q.device),/STALE/);
  assert.throws(()=>client.reviewedWaveClient({...q,roster:undefined},q.device),/UNSUPPORTED_PROGRESS/);
  for(const method of ['waveRoster','progressSource','checkProgressReceipt']){
    assert.throws(()=>client.reviewedWaveClient(q,{...q.device,[method]:undefined}),/UNSUPPORTED_PROGRESS/);
  }
  const {request,state,runWave}=open(q);
  const args=request(state);
  for(const patch of [{seed:clone},{box:q.box},{box:{...args.box}},{progress:{...args.progress}},{revision:78},{source}]){
    await assert.rejects(runWave({...args,...patch}),/STALE|UNSUPPORTED_PROGRESS/);
  }
  await assert.rejects(client.runSeedWave(args),/UNSUPPORTED_PROGRESS/);
  await assert.rejects(client.runSeedWave({...sample(),source}),/UNSUPPORTED_PROGRESS/);
  cursors.set(q.seed,{...q.record,grant:'replaced'});
  await assert.rejects(runWave(args),/STALE/);
});

// No computational worker: deliver one structured clone at a time, backwards
// within a partitioned forecast. The installed production handler is separate.
async function harness(t){
  const ports=[],snapshots=[],messages=[];
  restore(t,'self',{postMessage:m=>messages.push(m)});
  const {seedHandler}=await import('../docs/.vitepress/theme/utils/ugSeed.worker.mjs?bridge-f279');
  restore(t,'navigator',{hardwareConcurrency:16,deviceMemory:16});
  restore(t,'Worker',class Port{
    constructor(){ports.push(this);}
    postMessage(data){this.data=structuredClone(data);}
    terminate(){this.closed=true;}
    async deliver(factory){
      if(!this.closed)await seedHandler(data=>this.onmessage({data:structuredClone(data)}),forbidden,factory)({data:this.data});
    }
  });
  function factory(context){
    assert.deepEqual(Object.keys(context).sort(),['borrowTier','box','plates','progress','source','trainerRoll']);
    assert.equal(typeof context.trainerRoll,'boolean');
    if(JSON.stringify(context.source)!==JSON.stringify(source))throw new Error('WRONG_SOURCE');
    const {box,progress,plates,borrowTier}=context;
    const seen=new Set(),quotes=[],reprices=[];
    snapshots.push({context,quotes,reprices});
    function fixed(q){
      assert.deepEqual(q.progress,progress);
      assert.ok(plates.every(p=>q.plates.includes(p)));
      assert.equal(q.friendship,q.team.some(m=>m.source==='loan')?points[borrowTier]:0);
      assert.ok(q.team.every(m=>m.source==='loan'||(!box.factoryIndices?.includes(m.index)&&m.source==='box')));
      const guest=q.team.find(m=>m.source==='loan');
      const drop=guest?seedRules.plates[1+guest.id%16]:q.team[0].id%2?'ice':'grass';
      const row={floor:220,cleared:219,ms:60000,shards:20,candy:10+q.theme.charCodeAt(0),
        geodes:[0,1,0,2,Number(!!guest)],plates:q.plates.includes(drop)?[]:[drop]};
      quotes.push({n:q.row.n,plates:q.plates,theme:q.theme,team:q.team.map(m=>m.key)});
      seen.add(row);
      return row;
    }
    fixed.reprice=(q,first)=>{
      assert.ok(seen.has(first),'reprice must reuse this wave’s instance');
      reprices.push(q.plates);
      return fixed(q);
    };
    return fixed;
  }
  async function deliver(job,width=1){
    const batch=ports.splice(0);
    assert.equal(batch.length,width);
    for(const p of batch.reverse()){
      assert.ok(!JSON.stringify(p.data).includes(fake));
      await p.deliver(factory);
    }
    const value=await job;
    assert.ok(batch.every(p=>p.closed));
    return value;
  }
  return {ports,snapshots,deliver,factory,seedHandler,messages};
}

test('projected worker refuses partial capabilities and never falls back to a full pool',async t=>{
  const {ports,seedHandler,messages,factory}=await harness(t);
  const {request,state,runWave}=open(approved(1,7));
  const task=runWave(request(state));
  const [port]=ports, data=port.data;
  for(const [message,adapter,expected] of [
    [data,undefined,'UNSUPPORTED_PROGRESS'],
    [{...data,source:undefined},factory,'UNSUPPORTED_PROGRESS'],
    [{...data,progress:undefined},factory,'UNSUPPORTED_PROGRESS'],
    [{...data,trainerRoll:undefined},factory,'INVALID_PROGRESS'],
    [{...data,trainerRoll:0},factory,'INVALID_PROGRESS'],
    [{...data,source:{...source,sha256:'stale'}},factory,'WRONG_SOURCE'],
    [{...data,progress:{...data.progress,extra:true}},factory,'INVALID_PROGRESS']
  ]){
    const out=[];
    await seedHandler(m=>out.push(m),forbidden,adapter)({data:message});
    assert.deepEqual(out,[{error:expected}]);
  }
  await self.onmessage({data:{...data,trainerRoll:undefined}});
  await self.onmessage({data:{...data,source:undefined}});
  await self.onmessage({data:{...data,source:{...source,sha256:'stale'}}});
  assert.deepEqual(messages,[{error:'INVALID_PROGRESS'},{error:'UNSUPPORTED_PROGRESS'},{error:'WRONG_SOURCE'}]);
  port.onmessage({data:{error:'rejected'}});
  await assert.rejects(task,/rejected/);
  assert.ok(port.closed);
});

test('finite wire view keeps active slots and factory locks, excluding credentials and private fields',async t=>{
  const {ports,deliver,snapshots}=await harness(t);
  const q=approved(1,0,0);
  q.roster.factoryIndices=[1];
  q.roster.mons[2]={...q.roster.mons[2],source:'under'};
  q.roster.mons=q.roster.mons.slice(0,5);
  const {request,state,runWave}=open(q);
  const args=request(state);
  const job=runWave({...args,record:q.record,privateKey:fake,goal:{...args.goal,extra:fake}});
  const data=ports[0].data;
  assert.equal(q.box.mons[0].source,'under');
  assert.equal(data.box.mons[0].source,'box');
  assert.equal(data.box.mons[2].source,'under');
  assert.equal(data.seed.progress,undefined);
  assert.equal(data.box.undergroundSeed,undefined);
  assert.deepEqual(data.source,source);
  assert.deepEqual(data.progress,q.seed.progress);
  assert.deepEqual(Object.keys(data.seed.rows[0]),['n','plan','fight','loot53']);
  assert.ok(data.seed.rows.slice(1).every(r=>Object.keys(r).join()==='n'));
  assert.equal((await deliver(job)).trips.length,1);
  assert.deepEqual(new Set(snapshots[0].quotes[0].team),new Set(['77:0','77:3','77:4']));
  assert.deepEqual(q.counts,{source:1,roster:1});
});

test('1–4 bays, all guest tiers and no borrowing reach only their own context',async t=>{
  const {deliver,ports,snapshots}=await harness(t);
  for(const size of [1,2,3,4]){
    const q=approved(size,limits[size]-1);
    const {request,state,runWave}=open(q);
    for(const tier of [null,0,1,2,3,4]){
      const args={...request(state),borrowTier:tier,friendship:points[tier]};
      const job=runWave(args);
      assert.equal(Object.keys(q.seed).includes('priorGuests'),false);
      assert.deepEqual(ports[0].data.priorLoans,[{owner:'assumed_1',key:'guest_1'}]);
      const {trips}=await deliver(job);
      assert.equal(trips.length,1);
      const {context,quotes}=snapshots.at(-1);
      assert.equal(context.borrowTier,tier);
      assert.equal(context.trainerRoll,false);
      assert.deepEqual(context.progress,q.seed.progress);
      assert.deepEqual(context.plates,['fire']);
      assert.deepEqual([...new Set(quotes.map(v=>v.n))],[q.seed.n]);
      assert.ok(quotes.every(v=>v.team.every(k=>!state.used.includes(+k.split(':')[1]))));
      assert.equal(!!trips[0].loan,tier!==null);
      assert.deepEqual(trips[0].seedResult.geodes,[0,1,0,2,Number(tier!==null)]);
      assert.equal(trips[0].seedResult.adjustedShards,20*(1+([0,3,6,10,15][tier]??0)/100));
    }
    assert.deepEqual(q.counts,{roster:1,source:1});
  }
  assert.equal(snapshots.length,24);
});

test('changing the first guest reprices later departures, pickup preserves actual slots and locks',async t=>{
  const {ports,deliver,snapshots}=await harness(t);
  const q=approved(2,6,1,false,true);
  const {input,state,request,runWave}=open(q,4);
  const args=request(state);
  const {trips:base,stats}=await deliver(runWave(args));
  assert.equal(base.length,2);
  assert.ok(stats.repriceCalls>0);
  assert.equal(stats.repriceCalls,snapshots[0].reprices.length);
  const cycle=patch=>runWave({...args,loanCycle:{base,...patch}});
  const {menus}=await deliver(cycle({count:5}));
  const other=menus[0].find(t=>t.seedResult.plates[0]!==base[0].seedResult.plates[0]);
  assert.ok(other);
  const selected=[other,base[1]];
  const change=cycle({selected});
  assert.deepEqual(ports[0].data.priorLoans,state.guests);
  const result=await deliver(change);
  const rows=readWave(input,state,result);
  assert.equal(result.trips[0].loan.id,other.loan.id);
  const quotes=snapshots[2].quotes;
  assert.deepEqual(quotes.map(x=>x.n),[q.seed.n,q.seed.n+1]);
  assert.deepEqual(quotes[1].plates,['fire',...rows[0].plates]);
  const restored=await deliver(cycle({selected:base}));
  assert.deepEqual(restored.trips.map(t=>t.seedResult),base.map(t=>t.seedResult));
  const one=confirmTrip(q.seed,state,rows[0]);
  const held=one.shown.slice();
  held[rows[0].slot]=refreshOptions(one)[1];
  const next=collectWave(one,held),after=request(next);
  const task=runWave(after);
  assert.deepEqual(ports[0].data.shown,held);
  assert.deepEqual(ports[0].data.seed.rows.map(r=>!!r.loot53),[false,true,true]);
  assert.deepEqual(ports[0].data.priorLoans,[{owner:'assumed_1',key:'guest_1'},{owner:'assumed_7',key:'guest_7'}]);
  const last=await deliver(task);
  assert.equal(snapshots.length,5);
  assert.ok(snapshots.every(s=>s.context.trainerRoll===true));
  assert.deepEqual(snapshots.at(-1).context.plates,one.plates);
  assert.deepEqual(last.trips.map(t=>t.seedResult.n),[q.seed.n+1,q.seed.n+2]);
  assert.ok(readWave(input,next,last).every(r=>r.own.every(i=>!one.used.includes(i))));
  assert.deepEqual(q.counts,{roster:1,source:1});
});

test('each route and future wave gets its own prefix, in sample order even with reversed slices',async t=>{
  const {ports,deliver,snapshots}=await harness(t);
  for(const size of [1,2,3,4]){
    const q=approved(size,limits[size]-(size===1?3:2),1,false,true);
    const {input,state,runWave,request}=open(q);
    const first=await deliver(runWave(request(state)));
    const row=readWave(input,state,first)[0];
    const pending=confirmTrip(q.seed,state,row);
    const saved=structuredClone(pending);
    const samples=12-size;
    let single;
    for(const width of [1,2,4,8]){
      const events=[],start=snapshots.length;
      const job=runWave({...input,forecastState:pending,workerLimit:width,onProgress:p=>events.push(p)});
      assert.ok(ports.every(p=>p.data.forecastState.guests.length===1));
      assert.ok(ports.every(p=>p.data.priorGuests===undefined));
      assert.ok(ports.every(p=>p.data.seed.rows.every((r,i)=>!!r.loot53===(i>0))));
      const out=await deliver(job,width);
      assert.equal(out.paths.length,samples);
      assert.deepEqual(events,Array.from({length:samples},(_,i)=>({done:i+1,total:samples})));
      if(width===1)single=out;
      else assert.deepEqual(out,single);
      const sections=snapshots.slice(start);
      const depth=size===1?2:1;
      assert.equal(sections.length,depth*samples);
      for(const [i,part] of sections.entries()){
        const step=i%depth;
        assert.deepEqual(part.context.progress,input.progress);
        assert.equal(part.context.borrowTier,null);
        assert.equal(part.context.trainerRoll,true);
        assert.deepEqual(part.context.plates.slice(0,pending.plates.length),pending.plates);
        if(step===0)assert.deepEqual(part.context.plates,pending.plates);
        assert.deepEqual([...new Set(part.quotes.map(q=>q.n))],[q.seed.n+1+step]);
      }
      assert.deepEqual(pending,saved);
    }
  }
});

test('a different approved profile with the same row and tier cannot inherit another pool',async t=>{
  const {deliver,snapshots}=await harness(t);
  for(const early of [true,false,true]){
    const q=approved(1,7,0,early);
    const {state,request,runWave}=open(q,4);
    const result=await deliver(runWave(request(state)));
    assert.equal(!!result.trips[0].loan,!early);
    const {context,quotes}=snapshots.at(-1);
    assert.equal(context.progress.plate,!early);
    assert.equal(context.progress.done,early?7:15);
    assert.deepEqual(context.plates,early?[]:['fire']);
    assert.equal(quotes[0].n,1208);
  }
});

test('projected cancellation and failed segments terminate siblings, never presenting a partial day',async t=>{
  const {ports,deliver}=await harness(t);
  const {input,state,request,runWave}=open(approved(2,7));
  const row=readWave(input,state,await deliver(runWave(request(state))))[0];
  const forecastState=confirmTrip(input.seed,state,row);
  for(const cancel of [true,false]){
    const ctrl=new AbortController();
    const job=runWave({...input,forecastState,workerLimit:4,signal:ctrl.signal});
    const batch=ports.splice(0);
    assert.equal(batch.length,4);
    if(cancel)ctrl.abort();
    else batch[2].onmessage({data:{error:'INVALID_PREFIX'}});
    await assert.rejects(job,cancel?/Aborted/:/INVALID_PREFIX/);
    assert.ok(batch.every(p=>p.closed));
  }
});

test('the legacy four-bay client never constructs a projected context',async t=>{
  const {ports,seedHandler}=await harness(t);
  const input=sample(9);
  const state=startSeedDay(input);
  const job=client.runSeedWave({...waveInput(input,state),borrowTier:null});
  assert.equal(ports[0].data.source,undefined);
  assert.equal(ports[0].data.trainerRoll,undefined);
  const [port]=ports;
  await seedHandler(data=>port.onmessage({data}),()=>({
    floor:200,cleared:199,ms:10000,geodes:[1,0,0,0,0],candy:0,shards:0,plates:[]
  }),forbidden)({data:port.data});
  assert.equal((await job).trips[0].seedResult.n,input.seed.n);
  assert.ok(port.closed);
});

test('Vue session sends the same reviewed snapshot for menus, a choice and its new forecast',async t=>{
  const {ports,snapshots,factory}=await harness(t);
  const q=approved(1,6,1);
  const {input,runWave}=open(q,2);
  const ui=mount(t,{...input,loanCount:3,runWave:args=>runWave({...args,borrowTier:2,workerLimit:2})});
  assert.equal(ui.blocked.value,'');
  assert.equal(ui.seed.value,q.seed);
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  async function finishStage(kind,width=1){
    await flush();
    const batch=ports.splice(0);
    assert.equal(batch.length,width,kind+' port count');
    for(const p of batch.reverse()){
      const d=p.data;
      assert.equal(d.forecastState?'routes':d.loanCycle?.selected?'selected':d.loanCycle?'menu':'main',kind);
      assert.deepEqual(d.progress,q.seed.progress);
      assert.equal(d.borrowTier,2);
      assert.ok(!JSON.stringify(d).includes(fake));
      if(d.forecastState){
        assert.deepEqual(d.forecastState.plates,['fire',...ui.rows.value[0].plates]);
        assert.equal(d.forecastState.guests.length,2);
        assert.equal(d.forecastState.sent,7);
      }
      await p.deliver(factory);
      assert.ok(p.closed);
    }
    await flush();
  }
  const first=ui.calculate();
  await finishStage('main');
  await first;
  await finishStage('menu');
  await finishStage('routes',2);
  assert.equal(ui.range.value.paths.length,11);
  const old=ui.rows.value[0].members.find(m=>m.source==='loan').id;
  const job=ui.cycle.advance(0);
  assert.equal(ui.range.value,null);
  await finishStage('selected');
  await job;
  await finishStage('routes',2);
  assert.notEqual(ui.rows.value[0].members.find(m=>m.source==='loan').id,old);
  assert.equal(ui.range.value.paths.length,11);
  assert.ok(ui.range.value.paths.every(p=>p.count===1&&p.estimated));
  assert.equal(ui.state.value.sent,6);
  assert.equal(snapshots.length,25);
  assert.ok(snapshots.every(s=>s.context.trainerRoll===false));
  assert.deepEqual(q.counts,{source:1,roster:1});
});

test('used Arceus colour stays locked after collection while the other colour can start',async t=>{
  const {ports,deliver,factory}=await harness(t);
  for(const same of [false,true]){
    const q=approved(1,1,0);
    q.roster.mons=q.roster.mons.slice(0,6);
    Object.assign(q.roster.mons[0],{id:493,shiny:false});
    Object.assign(q.roster.mons[3],{id:49301,shiny:!same});
    const {runWave,state,request}=open(q);
    const task=runWave(request(state));
    if(same){
      const [port]=ports.splice(0);
      await port.deliver(factory);
      await assert.rejects(task,/NO_SEED_TEAM/);
      assert.ok(port.closed);
    }else{
      const result=await deliver(task);
      assert.ok(result.trips[0].order.includes('77:3'));
    }
  }
});
