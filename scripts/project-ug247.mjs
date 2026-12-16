import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createEngine} from '../../sim/core/engine.mjs';
import {createUgLootCalculator,ugDailyTripCap} from '../../sim/analyzers/growth-rules.mjs';
const file=p=>new URL(p,import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(file(p),'utf8'));
const fixture=name=>read(`ug-daily-fixtures/${name}.json`);
const data=name=>read(`../docs/.vitepress/data/${name}.json`);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const round=(n,d=2)=>Number(n.toFixed(d));
const sum=a=>a.reduce((s,x)=>s+x,0),avg=a=>sum(a)/a.length;
const ci=a=>{assert.equal(a.length,32);const m=avg(a),z=2.039513446396408*Math.sqrt(sum(a.map(v=>(v-m)**2))/31/32);return [round(m-z),round(m+z)]};
const base=data('underground-daily-batches'),h=fixture('ug232-holdout-701-732'),report=fixture('ug247-replay');
const oldPlan=fixture('ug232-wall-v4-projection');
assert.deepEqual(base,oldPlan);assert.equal(base.build,h.build);assert.equal(base.build,report.baseline);
const {g,manifest}=await createEngine({autoUpdate:false,indexStoryForSimulation:true});
const G=g.Game,U=g.Underground,C=g.CONFIG.UNDERGROUND,L=C.LOOT;
G.load();
G.S.adv={unlocked:g.STORY.CHAPTERS.length,badges:['Forêt'],regionDone:Object.fromEntries(g.STORY.REGIONS.filter(r=>r.key).map(r=>[r.key,true]))};
assert.equal(manifest.build,report.build);assert.equal(g.CONFIG.VERSION,report.gameVersion);
assert.equal(g.FORMS.plateForm('fairy'),49317);assert.equal(g.FORMS.plateOf(49317),'fairy');
const themeMap=Object.fromEntries(C.THEMES.map(t=>[t.key,[...t.types]]));
assert.deepEqual(themeMap.ancient,['dragon','fighting','fairy']);assert.equal(Object.keys(L.PLATES).length,17);
const teamKey=t=>[t.j,...t.ids].join('_');
const byKey=new Map(h.entries.map(t=>[teamKey(t),t.rows.map(r=>[r[5],r[4]])]));
assert.deepEqual(Object.keys(report.changed),[teamKey(base.profiles.fourWaves.teams.find(t=>t.key==='ancient'))]);
for(const pair of Object.values(report.controls).flat())assert.deepEqual(pair[0],pair[1]);
for(const key of Object.keys(report.matched))assert(report.matched[key]>=3);
const plateWeights=Object.fromEntries(C.THEMES.map(t=>{
 const weights=Object.keys(L.PLATES).map(type=>t.types.includes(type)?L.PLATE_THEME:1);
 return [t.key,{total:sum(weights),fairy:(t.types.includes('fairy')?L.PLATE_THEME:1)/sum(weights)}];
}));
// Conditional on all regional drops being unlocked. Collectibles retain their draw weight even when no plate is missing.
function lootModel(plates){
const calc=createUgLootCalculator(g,report.gemKinds,{plates,supreme:true});
const tierSum=bank=>C.GEM_PRICE.map((_,i)=>sum(Object.values(bank).map(counts=>counts[i]||0)));
const extra=L.ITEMS.map(x=>x.id).filter(k=>!['shards','rare-candy'].includes(k));
const rolls=L.BANDS.map((_,b)=>[false,true].map(guard=>{
 const items=L.ITEMS.filter(x=>x.w[b]&&(plates||x.kind!=='plate')&&(!guard||x.guard)),total=sum(items.map(x=>x.w[b]));
 const out=Object.fromEntries(extra.map(k=>[k,0]));
 for(const x of items)if(x.id in out)out[x.id]+=x.w[b]/total*(x.kind==='money'?L.MONEY[b]*(guard?L.GUARD_MULT:1):1);
 return out;
}));
return function loot(start,floors){
 const res=calc(start,floors);const out={eq:res.val,shards:res.realShards,rareCandy:res.rareCandies,xp:res.expCandyXp};
 tierSum(res.gemsByTypeTier).forEach((v,i)=>out['gem'+i]=v);
 for(const k of extra)out[k]=0;
 const multiplier=C.LOOT_MULT*U.bonusOf(start)/floors.length;
 for(const end of floors)for(let f=start;f<=end;f++){
  const b=U.bandOf(f);out.money+=multiplier*L.FIGHT[b];
  for(const k of extra)out[k]+=multiplier*(rolls[b][0][k]*L.WALL_ROLLS+(f%C.GUARD_EVERY===0?rolls[b][1][k]*L.GUARD_ROLLS:0));
 }
 out.plateRolls=out.plate;delete out.plate;
 return out;
};
}
const loot=lootModel(true),openingLoot=lootModel(false);
const total=rows=>Object.fromEntries(Object.keys(rows[0]).map(k=>[k,round(sum(rows.map(row=>row[k])),5)]));
const gemBank=r=>Object.fromEntries(report.gemKinds.flatMap((keys,i)=>keys.map(key=>[key,round(r['gem'+i]/keys.length,6)])));
const compact=(r,d=4)=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,round(v,d)]));
const profiles={},paired=[];
for(const [name,p] of Object.entries(base.profiles)){
 const rows={},perTeam={},perTheme={};
 for(const t of p.teams){
  const k=teamKey(t);assert(report.changed[k]||report.matched[k]);
  const trials=report.changed[k]??byKey.get(k);assert.equal(trials.length,h.replicates.length);rows[t.id]=trials;
  const floors=trials.map(r=>r[0]),sec=trials.map(r=>r[1]),values=floors.map(f=>h.expectedEqAtFloor[f]);
  const r=loot(t.fromFloor,floors);assert(Math.abs(avg(values)-r.eq)<0.001,`loot scale ${r.eq} vs ${avg(values)}`);
  const previous=byKey.get(k);const hits=a=>a.filter(([f])=>f>=300).length;
  perTeam[t.id]={ids:t.ids,key:t.key,meanFloor:round(avg(floors),1),meanEq:round(r.eq),meanMin:round(avg(sec)/60),maxMin:round(Math.max(...sec)/60),runs:trials.length,hits300:hits(trials),oldHits300:hits(previous),resources:compact(r,7)};
  (perTheme[t.key]??=[]).push(r);
 }
 const daily=h.replicates.map((_,i)=>sum(p.teams.map(t=>h.expectedEqAtFloor[rows[t.id][i][0]])));paired.push(daily);
 const walls=[];
 const routes=p.routes.map(route=>{
  assert.equal(route.waves.flat().sort().join(''),'ABCDEFGHIJ');
  const times=h.replicates.map((_,i)=>{
   const waves=route.waves.map(w=>Math.max(...w.map(id=>rows[id][i][1]))/60);
   for(const horizon of [1380,1440]){
    let elapsed=0;for(const [j,m] of waves.entries()){
     const cap=Math.floor((horizon-15-elapsed)/(waves.length-j))-6;
     assert(m<=cap,'Recall needs separate simulation');elapsed+=6+Math.ceil(m);
    }assert(elapsed<=horizon-15);
   }
   return sum(waves);
  });
  walls.push(...times);return {missing:route.missing,holdoutWallMin:round(avg(times)),observedMaxWallMin:round(Math.max(...times))};
 });
 const resources=total(Object.values(perTheme).flat());assert.equal(round(resources.eq),round(avg(daily)));
 profiles[name]={teams:perTeam,routes,holdout:{meanEq:round(avg(daily)),ci95:ci(daily),runs:daily.length,meanWallMin:round(avg(walls)),maxWallMin:round(Math.max(...walls)),scenarioCount:walls.length,atOrOver24h:walls.filter(x=>x>=1440).length},resources,byTheme:Object.fromEntries(Object.entries(perTheme).map(([k,v])=>[k,total(v)])),gemBank:gemBank(resources)};
 console.log(name,profiles[name].holdout,resources);
}
assert.equal(profiles.allRobust.holdout.meanEq,base.profiles.allRobust.holdout.meanEq);
const diff=paired[0].map((v,i)=>v-paired[1][i]);
const comparison={pairs:diff.length,meanDelta:round(avg(diff)),ci95:ci(diff)};
const growth=fixture('ug247-growth'),route=data('growth-route');assert.equal(growth.build,manifest.build);
const roundTrip=(key,floors)=>{const [theme,start,...specs]=key.split('|');const ids=specs.map(s=>+s.split(':')[0]);return {theme,ids,startFloor:+start,avgClearedFloors:round(avg(floors),1),hits100:floors.filter(f=>f>=100).length,resources:openingLoot(+start,floors)}};
const core=growth.core.map(t=>roundTrip(t.k,t.floors));
const coreRates=total(core.map(x=>x.resources));
const coreWithPlates=total(growth.core.map((t,i)=>loot(core[i].startFloor,t.floors)));
assert.equal(growth.openingComparison.holdoutSeeds.length,32);
const [original,substitute]=growth.openingComparison.pair;
const floorDelta=substitute.floors.map((f,i)=>f-original.floors[i]);
const openingTrial={screened:growth.openingComparison.count,n:floorDelta.length,delta:round(avg(floorDelta)),ci95:ci(floorDelta)};
console.log('openingTrial',openingTrial,'coreWithPlates',coreWithPlates.shards);
const cells=Object.fromEntries(Object.entries(growth.cells).map(([k,v])=>[k,roundTrip(k,v.floors)]));
const stages=growth.snapshots.map(({col,keys},i)=>{
 const s=route.stageSnapshots[i];assert.equal(s.col,col);
 const candidates=keys.map((k,j)=>{const c=cells[k],t=s.ugDetails[j];assert(c,k);assert.deepEqual([c.ids,c.theme,c.startFloor],[t.ids,t.theme,t.startFloor]);return {...c,slot:t.slot}});
 const cap=ugDailyTripCap(C,s.ugSlots),active=[...candidates].sort((a,b)=>b.resources.eq-a.resources.eq).slice(0,cap);
 assert.equal(active.length,10);assert.equal(new Set(active.flatMap(t=>t.ids)).size,30);
 const resources=total(active.map(t=>t.resources));
 return {col,cap,activeSlots:active.map(t=>t.slot),resources,gemBank:gemBank(resources),rows:candidates.map(t=>({slot:t.slot,theme:t.theme,ids:t.ids,startFloor:t.startFloor,avgClearedFloors:t.avgClearedFloors,hits100:t.hits100,dailyShards:round(t.resources.eq,0),realShardsDaily:round(t.resources.shards,1)}))};
});
const ancient=growth.core.find(t=>t.k.startsWith('ancient|'));
console.log('core',coreRates,'100F before/after',ancient.control.filter(f=>f>=100).length,ancient.floors.filter(f=>f>=100).length,'legacy route',stages[0].resources,stages.at(-1).resources);
const alt=fixture('ug247-alternatives');const alternatives=alt.check.map(t=>{const delta=t.rows.map(([f],i)=>h.expectedEqAtFloor[f]-h.expectedEqAtFloor[alt.check[0].rows[i][0]]);return {ids:t.ids,mean:round(t.mean),delta:round(avg(delta)),ci95:ci(delta)}});
const review={enemy:report.enemy.map(x=>({wild:x.wild.length,guards:x.guards.length})),gameVersion:g.CONFIG.VERSION,build:manifest.build,sourceBuild:base.build,sourceHash:hash(base),rosterHash:base.certificate.trainingHash,themeMap,plateWeights,comparison,profiles,alternatives};
const resources={gameVersion:g.CONFIG.VERSION,build:manifest.build,source:route.gameVersion,stages,openingTrial,core:{withPlates:coreWithPlates,rows:core.map(t=>({...t,resources:compact(t.resources)})),resources:coreRates,gemBank:gemBank(coreRates)},openingComparison:growth.openingComparison?.pair.map(t=>({ids:t.ids,hits:t.hits,mean:t.mean}))};
for(const [name,doc] of Object.entries({'underground-review':review,'growth-underground':resources})){
 const dest=file('../docs/.vitepress/data/'+name+'.json');const content=JSON.stringify(doc)+'\n';
 if(process.argv.includes('--write'))fs.writeFileSync(dest,content);else assert.equal(fs.readFileSync(dest,'utf8').trim(),content.trim());
}
