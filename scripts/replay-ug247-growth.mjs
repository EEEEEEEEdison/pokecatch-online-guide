import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createEngine} from '../../sim/core/engine.mjs';
import {TRAIN_SEEDS,TRAIN_DATE_FOR,EXACT_SEED_COUNTS,HOLDOUT_DATE_FOR,HOLDOUT_SEEDS} from '../../sim/analyzers/holdout-stats.mjs';
import {summarizeUgRun,makeGrowthTaste,createRosterRules} from '../../sim/analyzers/growth-rules.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const route=read('../docs/.vitepress/data/growth-route.json');
const node=read('../../data/rankings/marginal-v4/node0-v7-kalos.json');
const dex=new Map(read('../docs/.vitepress/data/pokedex-full.json').list.map(d=>[d.id,d]));
const engine=await createEngine({autoUpdate:false,indexStoryForSimulation:true});
const {g,manifest}=engine,G=g.Game,U=g.Underground,C=g.CONFIG.UNDERGROUND;
assert.equal(manifest.build,'c3fc96bd86');
G.load();G.S.adv={unlocked:g.STORY.CHAPTERS.length,badges:['Forêt'],regionDone:Object.fromEntries(g.STORY.REGIONS.filter(r=>r.key).map(r=>[r.key,true]))};
const old={...U.themeOf('ancient'),types:['dragon','fighting']};
const cells=new Map();
const key=(t,s)=>[t.theme,t.startFloor,...t.ids.map(id=>{
 const events=route.actions.filter(a=>a.id===id&&a.eventIndex<=s.eventIndex);
 const rank=events.filter(e=>e.kind==='rank').at(-1)?.toRank??0;
 const taste=events.filter(e=>e.kind==='taste').at(-1)?.toTasteLv??0;
 return [id,rank,taste].join(':');
})].join('|');
const snapshots=route.stageSnapshots.map(s=>({col:s.col,keys:s.ugDetails.map(t=>{
 const k=key(t,s);if(!cells.has(k))cells.set(k,{...t,oldMean:t.avgClearedFloors});return k;
})}));
const box=node.initialBoxIds;
const core=node.initialTeams.filter(t=>t.mode==='ug');
console.log('core rows',core.length,JSON.stringify(core[0]),'unique legacy cells',cells.size,'training samples',EXACT_SEED_COUNTS.ug);
const out={build:manifest.build,version:g.CONFIG.VERSION,source:route.gameVersion,coreSource:node.build,snapshots,cells:{},core:[]};
const runs=async(k,legacy,n,holdout=false)=>{
 const [theme,start,...specs]=k.split('|');
 const team=specs.map(v=>{const [id,rank,taste]=v.split(':').map(Number); const t=makeGrowthTaste(id,dex,taste);return {id,rank,shiny:false,reg:'sinnoh',level:100,...(t?{taste:t}:{})}});
 const floors=[];
 for(let i=0;i<n;i++){
 const req={mode:'underground',theme:legacy?old:theme,fromFloor:+start,team,env:{time:(holdout?HOLDOUT_DATE_FOR:TRAIN_DATE_FOR)(i)+'T12:00:00Z',badges:'all',buffs:[],syncNodeRng:true}};
 const run=(await engine.runOnce(req,(holdout?HOLDOUT_SEEDS:TRAIN_SEEDS)[i],false)).extra.ugResult;
 assert.equal(G.teamMons().map(x=>x.id).join(),team.map(x=>x.id).join());
 floors.push(summarizeUgRun(run,+start,C.STEP_MS).floor);
 }
 return floors;
};
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
const N=EXACT_SEED_COUNTS.ug;
const ref=read('../../data/rankings/marginal-v4/exp2-baseline-w3.json').baseline;
assert.deepEqual(core.map(t=>[t.bucket,t.start,t.ids]),ref.ugDetails.map(t=>[t.theme,t.startFloor,t.ids]));
assert(core.every(t=>t.ids.every(id=>box.includes(id))));
assert.equal(new Set(core.flatMap(t=>t.ids)).size,30);
assert.equal(core.length,10);
assert.equal(box.length,68);
const path=new URL('./ug-daily-fixtures/ug247-growth.json',import.meta.url);
if(fs.existsSync(path)){
 const prev=read(path);assert.equal(prev.build,out.build);assert.deepEqual(prev.snapshots,snapshots);
 Object.assign(out,prev);
}
for(const t of ref.ugDetails){
 if(out.core.some(x=>x.k===key(t,{eventIndex:-1})))continue;
 const k=key(t,{eventIndex:-1});const ancient=t.theme==='ancient';
 const control=ancient?await runs(k,true,N):undefined;
 const floors=await runs(k,false,N);
 out.core.push({k,oldMean:t.avgFloor,control,floors});
 if(ancient)console.log('core baseline',k,t.avgFloor,avg(control),avg(floors),floors);
}
for(const [k,t] of cells)if(t.theme==='ancient'&&!out.cells[k]){
 const control=await runs(k,true,N),floors=await runs(k,false,N);out.cells[k]={control,floors};
 console.log('ancient',k,t.oldMean,avg(control),avg(floors));
}
console.log('pool',G.regionDone('kalos'),U.arceusOut(),g.Mega.open(),U.gemKinds().map(a=>a.length));
// The archived table has only rounded means, not the per-run floors required for banded rewards.
// All five non-Ancient controls also changed vs that source. Reuse matching run vectors for duplicate rows.
for(const [k,t] of cells){
 if(out.cells[k])continue;
 const prev=out.core.find(x=>x.k===k);
 out.cells[k]={floors:prev?.floors??await runs(k,false,N)};
}
fs.writeFileSync(path,JSON.stringify(out)+'\n');
console.log('unique snapshot vectors',cells.size);
// Keep all other teams, slots and unlocks fixed. Only test one-for-one swaps with idle opening units.
const original=core.find(x=>x.bucket==='ancient');
const occupied=new Set(core.flatMap(x=>x.ids));
const body=id=>g.FORMS.isMega(id)?g.FORMS.baseOf(id):id;
const busy=new Set([...occupied].map(body));
const roster=createRosterRules(g,node.ugRule);
const candidates=[original.ids];
for(const id of box)if(!busy.has(body(id)))for(let i=0;i<3;i++){
 const ids=original.ids.with(i,id);
 if(roster.legal('ug',ids))candidates.push(ids);
}
const run=async(ids,count,holdout=false)=>{
 const k=key({theme:'ancient',startFloor:original.start,ids},{eventIndex:-1});
 const floors=await runs(k,false,count,holdout);
 return {ids,floors,hits:floors.filter(f=>f>=100).length,mean:avg(floors)};
};
const ranking=(a,b)=>b.hits-a.hits||b.mean-a.mean;
let finalist=out.openingComparison?.finalist;
if(!finalist){
const scout=[];for(const ids of candidates.slice(1))scout.push(await run(ids,4));
finalist=[];for(const {ids} of scout.sort(ranking).slice(0,5))finalist.push(await run(ids,N));
}
assert(finalist.every(f=>candidates.some(c=>c.join()===f.ids.join())));
assert(!HOLDOUT_SEEDS.slice(0,32).some(seed=>TRAIN_SEEDS.includes(seed)));
const pair=[];for(const ids of [original.ids,finalist.sort(ranking)[0].ids])pair.push(await run(ids,32,true));
console.log('opening comparison',pair.map(x=>[x.ids,x.hits,x.mean]));
out.openingComparison={count:candidates.length-1,finalist,pair,holdoutSeeds:HOLDOUT_SEEDS.slice(0,32)};
fs.writeFileSync(path,JSON.stringify(out)+'\n');
