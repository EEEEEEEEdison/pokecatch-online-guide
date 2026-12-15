// Cross-check persisted variants against the branch archives, not the published counts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readCorePool } from './elite-core-preference.mjs';
import { readData, signature, wilson } from './raid-repeat.mjs';

const [dir]=process.argv.slice(2);
const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8'));
const {foeId,build,final}=read('union');
const target=readData().bosses.find(b=>b.foeId===foeId).elites[1];
assert.equal(target.repeat.build,build);
const core=readCorePool();
const rows=b=>b.squads.flatMap(s=>s.variants.map(v=>({...v,ids:v.orderIds??s.ids})));
const original=rows(read('union-before'));
const archived=name=>read('union-'+name).result.bucket.qualifiedArchive;
const bySource={regular:archived('regular'),preferred:archived('preferred'),special:original};
const key=row=>[...row.ids].sort((a,b)=>a-b).join(',');
const measured=new Map();
for(const name of ['verified','refinement','value','trim','budget','union']){
  if(!fs.existsSync(path.join(dir,name+'.json')))continue;
  const d=read(name);
  assert(d.build===build&&d.foeId===foeId);
  for(const row of d.final)if(!measured.has(signature(row)))measured.set(signature(row),row);
}
const posted=new Map(rows(target).map(row=>[signature(row),row]));
const sources=new Map();
const groups={};
for(const [name,items] of Object.entries(bySource)){
  const teams=new Set();
  for(const item of items){
    const sig=signature(item), result=measured.get(sig);
    assert(result,'Missing independent verification: '+name+' '+sig);
    const {n,wins,ci95}=result.evidence;
    assert(n>=10000);assert.deepEqual(ci95,wilson(wins,n));
    if(ci95[0]<target.repeat.minRate){assert(!posted.has(sig));continue;}
    assert(posted.has(sig),'Missing published build: '+sig);
    assert.deepEqual(posted.get(sig).evidence,result.evidence);
    assert.equal(posted.get(sig).costScore,item.costScore);
    if(!sources.has(sig))sources.set(sig,new Set());
    sources.get(sig).add(name);teams.add(key(item));
  }
  groups[name]=teams;
}
assert.equal(posted.size,sources.size);
for(const [sig,r] of posted)assert.deepEqual(r.sources,[...sources.get(sig)]);
for(const existing of original)assert.deepEqual(posted.get(signature(existing)).evidence,existing.evidence);
const dual=groups.regular.union(groups.preferred);
const overall=dual.union(groups.special);
assert.equal(target.squads.length,overall.size);
const stats=set=>{
  const counts=[...set].map(k=>k.split(',').filter(id=>core.has(Number(id))).length);
  return {teams:set.size,meanCore:counts.length?+(counts.reduce((s,n)=>s+n,0)/counts.length).toFixed(3):null,
    fourOrMore:counts.filter(n=>n>=4).length};
};
const report={foeId,build,regular:stats(groups.regular),preferred:stats(groups.preferred),
  regularOnly:groups.regular.difference(groups.preferred).size,shared:groups.regular.intersection(groups.preferred).size,
  preferredOnly:groups.preferred.difference(groups.regular).size,dual:stats(dual),specialOnly:groups.special.difference(dual).size,
  combined:stats(overall),variants:posted.size,previousVariants:original.length,newTeams:overall.difference(groups.special).size,
  holdouts:final.length,additionalTrials:final.reduce((s,v)=>s+v.evidence.n,0),
  expanded:final.filter(r=>r.evidence.n>=40000).length};
const teams=target.squads.map(s=>({members:s.namesZh,core:s.ids.filter(id=>core.has(id)),
  sources:Object.keys(groups).filter(name=>groups[name].has(key(s))),
  variants:s.variants.map(v=>({order:v.orderIds??s.ids,training:v.monBuilds.map(b=>b.lbl),cost:v.costScore,rate:v.winRate,
    wins:v.evidence.wins,n:v.evidence.n,ci95:v.evidence.ci95,sources:v.sources}))}));
fs.writeFileSync(path.join(dir,'union-audit.json'),JSON.stringify({report,teams},null,2));
console.log(JSON.stringify(report));
console.log('Cheapest',JSON.stringify(teams[0].variants[0]));
