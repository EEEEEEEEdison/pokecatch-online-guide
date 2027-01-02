// Empty rows and hand scores. No production predictor or worker is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,mockWave} from './ug-seed-play.fixture.mjs';
import {hand,fourBays,later,deeper} from './ug-seed-loan-coverage.fixture.mjs';
import {progressSources} from '../docs/.vitepress/theme/utils/ugSeedExportProgress.mjs';
import {searchSeedWave} from '../docs/.vitepress/theme/utils/ugSeedSearch.mjs';
import {joinWave} from '../docs/.vitepress/theme/utils/ugSeedWaveJoin.mjs';
import {startSeedDay,readWave,confirmTrip} from '../docs/.vitepress/theme/utils/ugSeedUi.mjs';

const raw=(s,candy=0,plates=[],ms=1000)=>({floor:201,cleared:200,geodes:[0,0,0,0,s],candy,shards:0,ms,plates});
const keys=team=>team.map(m=>m.key).join('|');
const matches=(q,t)=>q.theme===t.theme && keys(q.team)===t.order.join('|');
function opening(size,loans=false){
  const {box,revision,seed}=sample();
  const shown=seed.shown.slice(0,size);
  const {game,build,script}=progressSources.find(s=>s.game==='0.6.421');
  Object.assign(seed,{game,build,script,shown,rows:seed.rows.slice(0,[0,8,9,10,10][size])});
  box.underground={slots:size,extra:size-1,best:150,top:150};
  box.eliteProgress={access:{underground:true,regions:['kanto','johto','hoenn','sinnoh','unova','kalos']}};
  const data={box,revision,seed,shown,sent:0,used:[],plates:seed.plates,keepSlots:true,
    progress:{v:1,open:63,done:63,fossils:15,plate:true,side:null},friendship:loans?15:0};
  Object.defineProperty(seed,'progress',{value:data.progress});
  const slots=shown.map((_,i)=>size-i-1);
  const {trips}=mockWave(data,slots,loans?[0]:[]);
  const owned=mockWave(data,slots,loans?[1]:[]).trips.map(t=>({...t,
    order:t.order.map(k=>k.startsWith('loan:')?k:revision+':'+(Number(k.split(':')[1])+12))}));
  return {...data,trips,owned};
}

for(const size of [1,2,3,4])test(size+' bays: preserve evaluated rows, physical order, starts and disabled moves',async()=>{
  const data=opening(size),{seed,trips,owned}=data;
  const target=trips.map((t,i)=>i%2?owned[i]:t);
  const floors=[75,25,100,50];
  const calls=[];
  const predict=q=>{
    const i=q.row.n-seed.n;
    calls.push([i,q.fromFloor,q.theme,keys(q.team)]);
    return raw(1,Number(q.fromFloor===floors[i]&&matches(q,target[i])));
  };
  const answer=await searchSeedWave({...data,predict});
  assert.equal(calls.length,answer.stats.prices);
  assert.deepEqual([answer.geodes[4],answer.candy],[size,size]);
  assert.deepEqual(answer.trips.map(t=>t.order),target.map(t=>t.order));
  assert.deepEqual(answer.trips.map(t=>t.slot),target.map(t=>t.slot));
  assert.deepEqual(answer.trips.map(t=>t.fromFloor),floors.slice(0,size));
  assert.deepEqual(answer.trips[0].bans,[['ember'],[],[]]);
  const start=startSeedDay(data),rows=readWave(data,start,answer);
  const final=rows.reduce((s,row)=>confirmTrip(seed,s,row),start);
  assert.equal(final.sent,size);
  assert.equal(new Set(final.used).size,3*size);
  if(size>1){
    const baseline=await searchSeedWave({...data,predict,dispatchSearch:'fixed'});
    assert.ok(baseline.candy<size);
  }
});

test('no crossing a missing held set, dispatch number, bay, party order or day limit',async()=>{
  for(const reason of ['ok','held','number','bay','order','time','uid','colour','other colour']){
    const q=opening(2),[first]=q.trips,last=q.owned[1];
    if(reason==='uid')last.order[1]=first.order[0];
    if(reason.includes('colour')){
      Object.assign(q.box.mons[0],{id:493,ban:[],shiny:true});first.bans[0]=[];
      Object.assign(q.box.mons[16],{id:49301,shiny:reason==='colour'});
    }
    const seen=new Set();
    function replay(x){
      const pos=x.row.n-q.seed.n;
      if(!pos&&matches(x,first))return raw(1,1,[reason==='held'?'rock':'ice']);
      const wanted=reason==='order'?last.order.slice().reverse():last.order;
      if(pos===(reason==='number'?0:1)&&x.theme===(reason==='bay'?first.theme:last.theme)&&keys(x.team)===wanted.join('|')){
        seen.add(x.plates.join());
        if(x.plates.includes('ice')||reason==='number')return raw(1,9,[],2000);
      }
      return raw(0,0,pos?[]:['ice']);
    }
    replay.reprice=replay;
    const answer=await searchSeedWave({...q,predict:replay,elapsedMs:86400000-(reason==='time'?2000:2001)});
    const ok=['ok','other colour'].includes(reason);
    assert.equal(answer.geodes[4],ok?2:1,reason);
    if(reason!=='order')assert.ok(seen.size>0,reason);
    if(ok){assert.equal(answer.ms,2000);assert.equal(answer.candy,10);}
  }
});

test('same template on two sources, prior guests and physical guest locks',async()=>{
  for(const mode of ['independent','duplicate','third','fourth','reserved']){
    const q=opening(2,true),a=q.trips[0],b=q.owned[1];
    const priorLoans=[];
    if(mode!=='independent'){
      b.loan.owner=a.loan.owner;
      if(mode==='duplicate')b.loan.key=a.loan.key;
      b.order[2]='loan:'+q.revision+':'+b.loan.owner+':'+b.loan.key;
      if(mode==='third'||mode==='fourth')priorLoans.push({owner:a.loan.owner,key:'before'});
      if(mode==='fourth')priorLoans.push({owner:a.loan.owner,key:'before2'});
      if(mode==='reserved')priorLoans.push(b.loan);
    }
    const solve=()=>searchSeedWave({...q,priorLoans,predict:x=>raw(Number(matches(x,a)||matches(x,b)),100)});
    if(mode==='reserved'){await assert.rejects(solve(),/REUSED_TODAY/);continue;}
    const r=await solve(),both=mode==='independent'||mode==='third';
    assert.deepEqual([r.geodes[4],r.candy],[both?2:1,both?212:206],mode);
    if(both)assert.deepEqual(r.trips.map(t=>t.order),[a.order,b.order]);
  }
});

test('unavailable owners, tied incumbents, strictly primary score and stable complete replies',async()=>{
  const q=opening(2);
  const tie=await searchSeedWave({...q,predict:()=>raw(0,0)});
  assert.deepEqual(tie.trips.map(t=>t.order),q.trips.map(t=>t.order));
  const predict=x=>matches(x,q.owned[1])?raw(0,999999):raw(1,0);
  const win=await searchSeedWave({...q,predict});
  assert.deepEqual([win.geodes[4],win.candy],[2,0]);
  await assert.rejects(searchSeedWave({...q,used:[16],predict}),/REUSED_TODAY/);
});

test('F330 coverage keeps the later win, the unseen deep win and the unfinished layout separate',async()=>{
  for(const [target,score] of [[later,5],[deeper,4],[{leg:2,order:'3/7/0'},4]]){
    const {input}=fourBays(),{quote,seen}=hand(input,target);
    const r=await searchSeedWave({...input,predict:quote});
    assert.equal(r.stats.reteamCalls+r.stats.reteamReprices,720);
    assert.deepEqual([r.geodes[4],r.candy],[score,424]);
    if(target===deeper)assert.equal(seen.size,0);
    if(score===4)assert.deepEqual(r.trips.map(t=>t.order),input.trips.map(t=>t.order));
  }
});

test('a late conflict cannot turn a missing continuation into a zero or an incomplete winner',()=>{
  const observed=[],stats={};
  const winner={legs:[0,1,2,3],geodes:[0,0,0,0,0],hundredths:0};
  const args={winner,observed,shown:['dark','ancient','flooded','volcanic'],plates:[],priorLoans:[],
    remaining:5000,units:r=>r.candy*100,stats,check(){}};
  // Every high last leg needs the same UID as the first. Even with many
  // alternative middle teams the join must remain bounded and cancellable.
  for(let i=0;i<4;i++)for(let j=0;j<25;j++){
    const team=[i===0||i===3?'shared':i+'a',i+'b',i+'c'+j].map(key=>({key}));
    observed.push({i,slot:i,group:{team,trip:{}},prices:new Map([['',raw(Number(i===3))]])});
  }
  assert.throws(()=>joinWave({...args,check(){throw new DOMException('Aborted','AbortError');}}),{name:'AbortError'});
  assert.equal(joinWave(args),undefined);
  assert.equal(stats.joinTruncated,true);
  const compact={...args,stats:{},observed:observed.filter(c=>c.i!==3)};
  assert.equal(joinWave(compact),undefined);
  assert.equal(compact.stats.joinTruncated,undefined);
});
