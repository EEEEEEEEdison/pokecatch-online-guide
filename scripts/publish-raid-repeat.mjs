import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { context, readData, dataPath, signature, summarizeHoldouts, wilson } from './raid-repeat.mjs';
import { validateMegaRaids } from './validate-mega-raid-challenges.mjs';
import { quotaGroups } from '../shared/challenge-quotas.mjs';
import { evalTeamCostV2 } from './elite-cost-model.mjs';
import { readCorePool } from './elite-core-preference.mjs';
import { mergeScreens, sourceStats } from './union-raid-repeat.mjs';

const [dir]=process.argv.slice(2);
const read=n=>JSON.parse(fs.readFileSync(path.join(dir,n+'.json'),'utf8'));
const {foeId,build,final}=read('verified');
const base=read('baseline');
const {old}=base;
const search=read('search');
const supplements=['refinement','value','trim','budget'].filter(n=>fs.existsSync(path.join(dir,n+'.json'))).map(read);
for(const input of [base,search,...supplements]){
  assert.equal(input.build,build);
  assert.equal(input.foeId,foeId);
}
const {cfg,ctx,g,legal}=await context(foeId);
assert.equal(build,cfg.build);
const special=[final,...supplements.map(x=>x.final)];
const union=read('union');
const core=readCorePool();
assert.equal(union.foeId,foeId);
assert.equal(union.build,build);
assert.deepEqual(union.coreIds,[...core].sort((a,b)=>a-b));
const branches=['regular','preferred'].map(name=>{
  const archive=read('union-'+name);
  assert.equal(archive.source,name);
  assert.equal(archive.foeId,foeId);
  assert.deepEqual(archive.cfg,cfg);
  assert.deepEqual(archive.coreIds,name==='preferred'?union.coreIds:[]);
  return archive.result.bucket.qualifiedArchive;
});
const screened=mergeScreens(...branches,cfg.minRate);
const bySignature=new Map(screened.map(({row,screens})=>[signature(row),Object.keys(screens)]));
const previous=new Set(special.flat().map(signature));
const expected=screened.map(x=>signature(x.row)).filter(key=>!previous.has(key));
assert.deepEqual(union.final.map(signature),expected,'Missing independent checks for union candidates');
const measured=summarizeHoldouts({cfg,g},search.results,...special,union.final);
const categories=measured.categories;
const eligible=measured.eligible.map(row=>{
  const key=signature(row);
  const sources=[...(bySignature.get(key)??[]),...(previous.has(key)?['special']:[])];
  assert(sources.length);
  return {...row,sources};
});
const statsBySource=sourceStats(eligible,core);
assert.deepEqual(statsBySource,union.stats);
assert.deepEqual(eligible.map(x=>[signature(x),x.sources]),union.origins);
const preserved=read('union-before');
const included=new Map(eligible.map(row=>[signature(row),row]));
for(const squad of preserved.squads)for(const variant of squad.variants){
  const oldRow=included.get(signature({...variant,ids:variant.orderIds??squad.ids}));
  assert(oldRow?.sources.includes('special'),'Prior specialist variant missing');
  assert.deepEqual(oldRow.evidence,variant.evidence);
}
const data=readData(), target=data.bosses.find(b=>b.foeId===foeId);
const before=structuredClone(data);
if(!target.elites[1].repeat)assert.deepEqual(target.elites[1],old);
else if(!target.elites[1].repeat.union)assert.deepEqual(target.elites[1],preserved,'Unexpected changes to specialist bucket');
const labels={all:['不限','Any team'],zeroLegend:['零传说','No Legendary'],zeroShiny:['零异色','No Shiny'],zeroTaste:['零口味','No flavor'],zeroRank:['零进阶','No ranks'],zeroShinyTaste:['零异色、零口味','No Shiny or flavor'],zeroRankTaste:['零进阶、零口味','No ranks or flavor'],zeroShinyRank:['零异色、零进阶','No Shiny or ranks'],zeroAll:['零进阶、零口味、零异色','No ranks, flavor or Shiny'],noMega:['无 Mega','No Mega'],noLegendMega:['无传说 Mega','No Legendary Mega'],noRegularMega:['不含刷取 Mega','No RNG Mega']};
const misses=categories.filter(x=>x.minimum===null).map(({lane,peak,n,wins,ci95})=>({lane,label:labels[lane][0],en:labels[lane][1],rate:peak,n,wins,ci95}));
const groups=new Map(),top10=[];
for(const x of eligible){
  const {ids,namesZh,legendCount,isZeroLegend,_wins,rank,...entry}=x;
  const {wins,n,ci95}=entry.evidence;
  assert(n>=10000&&wins===_wins&&entry.winRate===100*wins/n&&ci95[0]>=cfg.minRate);
  assert.deepEqual(ci95,wilson(wins,n));
  assert(legal(ids,entry.monBuilds));
  assert.equal(evalTeamCostV2(ctx.metasFor(ids),entry.monBuilds),entry.costScore);
  const compKey=[...ids].sort((a,b)=>a-b).join(',');
  if(!groups.has(compKey))groups.set(compKey,{compKey,ids,namesZh,legendCount,isZeroLegend,coreCount:ids.filter(id=>core.has(id)).length,variants:[]});
  const group=groups.get(compKey);
  const variant={...entry,variantIdx:group.variants.length+1,isZeroRank:entry.monBuilds.every(b=>!b.r),isZeroShiny:entry.monBuilds.every(b=>!b.s),isZeroTaste:entry.monBuilds.every(b=>!b.t)};
  if(ids.some((id,i)=>group.ids[i]!==id))variant.orderIds=ids;
  group.variants.push(variant);
  if(top10.length<10 && (!top10.length || (entry.costScore>top10.at(-1).costScore&&entry.winRate>top10.at(-1).winRate))) {
    top10.push({...entry,rank:top10.length+1,ids,namesZh,legendCount,isZeroLegend});
  }
}
assert(top10.length,'No independently verified team at the requested threshold');
const squads=[...groups.values()].map((s,i)=>{
  const a=s.variants, cheapest=a[0], nonShiny=a.find(x=>x.isZeroShiny);
  return {...s,rank:i+1,hasZeroShiny:!!nonShiny,hasZeroRank:a.some(x=>x.isZeroRank),hasZeroTaste:a.some(x=>x.isZeroTaste),
    maxWinRate:Math.max(...a.map(x=>x.winRate)),minCostScore:cheapest.costScore,minCostSummary:cheapest.costSummary,
    ...(nonShiny?{minNoShinyCostScore:nonShiny.costScore}:{})};
});
const first=top10[0];
assert.equal(new Set(eligible.map(signature)).size,eligible.length);
target.elites[1]={elite:1,repeat:{...cfg,misses,union:statsBySource},minTierKey:first.tierKey,minTierLabel:first.tierLabel,minCostScore:first.costScore,
  minCostSummary:first.costSummary,bossHp:first.bossHp,top10,squads,quotaGroups:quotaGroups(squads),bestTestedWinRate:Math.max(...eligible.map(v=>v.winRate))};
data.rules.elite=data.rules.elite.replace('I 阶首通直接获得普通 Mega/原始形态','I 阶每次击败后有 1% 概率捕获，失败须重打 I 阶').replace('每套配置均用固定种子终验 100 局，至少 2 胜入围。','重复挑战按各关标注的通关率与样本数验收；其余首通配置按原规则保留。');
const stats=validateMegaRaids(data,g);
const current=readData();
assert.deepEqual(current,before,'Source data changed while generating recommendations');
for(const boss of current.bosses)for(const [level,bucket] of Object.entries(boss.elites)){
  if(boss.foeId!==foeId||level!=='1')assert.deepEqual(data.bosses.find(x=>x.foeId===boss.foeId).elites[level],bucket);
}
fs.writeFileSync(dataPath,JSON.stringify(data));
fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify({build,foeId,union:statsBySource,categories,eligible},null,2));
console.log(JSON.stringify({stats,squads:squads.length,variants:eligible.length,first,misses}));
