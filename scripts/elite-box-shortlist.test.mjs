// One synthetic, single-slot Quick regression on the site's simulator snapshot.
// This is a model test, not a player's inventory or a native game record.
import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
import {simulatorImport} from './simulator-snapshot.mjs';
import rules from '../docs/.vitepress/data/simulator/box-rules.json' with {type:'json'};

const hook=registerHooks({resolve(name,ctx,next){
  return next(simulatorImport(name,ctx.parentURL)??name,ctx);
}});
const load=name=>import('../docs/.vitepress/theme/utils/'+name+'.mjs?simulator');
const {createEliteSolver}=await load('eliteBox');
const {guestVersion}=await load('eliteBoxGuest');
const {pickBox}=await load('box');
const {withOpenMoves}=await load('boxTeam/openMoves');
const {createBlockComputer}=await load('boxTeam/computeBlock');
const {boxSimulation}=await load('boxTeam/simulationLink');
const {teamSimulation}=await load('teamSimulation');
hook.deregister();

function request(){
  const dex={};
  const mons=[72821,226,589,376,250,282,130,248,430].map((id,i)=>{
    const shiny=[0,3,5].includes(i);
    if(shiny){
      const pool=rules.pools[rules.regions[id]];
      for(const species of pool.slice(0,Math.ceil(pool.length*.3)))dex[species]={shiny:true};
    }
    const special=[0,1,5].includes(i);
    const up={[special?'spa':'atk']:25};
    return {id,level:100,rank:id===250?4:5,shiny,taste:{up,h:i===1?'atk':i===0||i===5?'def':'spa'},ban:[]};
  });
  return {mode:'elite',box:pickBox({mons,autoSwitch:true,dex}),revision:58,quality:'quick',
    target:{id:71501,tier:0,encounter:'chroma'},night:false,
    context:{simulation:true,linkTo:null,eliteRoster:'own',eliteModel:guestVersion,eliteGoal:'rate',eliteTeamCount:10}};
}

test('Quick: retain the sixth-ranked Mewtwo X pilot and reproduce its independent result',async t=>{
  const blocks=[];
  const workerFactory=()=>{
    const compute=createBlockComputer();
    return {terminate(){},postMessage(packet){
      const data=structuredClone(packet);
      queueMicrotask(()=>compute(data,result=>{
        if(result.result)blocks.push({input:data.input,wins:result.result.wins});
        this.onmessage({data:structuredClone(result)});
      }));
    }};
  };
  workerFactory.limit=1;
  const solver=withOpenMoves(createEliteSolver({workerFactory}));
  t.after(()=>solver.dispose());
  const q=request();
  const report=await solver.start(q).result;
  assert.equal(report.status,'complete',report.reason);
  const {coverage,pilot,plans}=report;
  const rows=plans.map(plan=>{
    const transfer=boxSimulation(q,plan);
    assert.deepEqual(teamSimulation({version:1,request:transfer}).request,transfer);
    const {wins,n,first}=plan.selected;
    const ids=transfer.team.map(m=>m.id);
    const bans=transfer.team.map(m=>m.ban);
    assert(blocks.some(b=>b.input.seed===first&&b.input.runs===n&&b.wins===wins&&
      b.input.team.every((m,i)=>m.id===ids[i]&&m.ban.join()===bans[i].join())&&b.input.team.length===ids.length));
    assert.equal(plan.counts.caught,null);
    return {ids,bans,wins,n,first};
  });
  t.diagnostic(JSON.stringify({model:report.model,coverage,pilot,
    blockTrials:blocks.reduce((n,b)=>n+b.input.runs,0),rows}));
  assert.deepEqual(coverage.sizes,[1,2,3,4,5,6]);
  assert(coverage.finalists<=11);
  assert.equal(new Set(rows.map(r=>r.ids.toSorted().join())).size,rows.length);
  const other=rows.find(r=>r.ids.join()==='248,72821,282,376,130,250');
  assert(other,'eligible winning six-member pilot was dropped before verification');
  assert.deepEqual(other.bans,[[],[],[],[],[],[]]);
  assert.deepEqual([other.wins,other.n,other.first],[26,100,23001]);
  assert(rows.every((r,i)=>r.wins>0&&(!i||rows[i-1].wins>=r.wins)));
});
