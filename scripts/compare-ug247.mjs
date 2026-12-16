import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createUgLootCalculator, ugStarts } from '../../sim/analyzers/growth-rules.mjs';
import {plan,hold,g,replay} from './ug247-engine.mjs';
const free=plan.profiles.allRobust.teams.flatMap(t=>t.ids).filter(id=>!plan.profiles.fourWaves.teams.some(t=>t.ids.includes(id)));
const old=plan.profiles.fourWaves.teams.find(t=>t.key==='ancient');
const path=new URL('./ug-daily-fixtures/ug247-alternatives.json',import.meta.url);
const startsOnly=process.argv.includes('--starts-only')||process.argv.includes('--confirm-start');
const output=startsOnly?JSON.parse(fs.readFileSync(path)):{baseline:old.ids,free,screen:[],check:[]};
assert.deepEqual(output.baseline,old.ids);
assert.deepEqual(output.free,free);
const price=f=>hold.expectedEqAtFloor[f];
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const score=async(ids,begin,n)=>{let rows=[];for(let i=begin;i<begin+n;i++)rows.push(await replay(ids,old.j,i));return {ids,rows,mean:mean(rows.map(([f])=>price(f))),floor:mean(rows.map(([f])=>f))}};
if(!startsOnly){
const candidates=[old.ids];for(let id of [...free,49317])for(let i=0;i<3;i++){
 const ids=old.ids.with(i,id);if(ids.filter(x=>g.FORMS.isMega(x)).length>1)continue;
 if(g.CONFIG.TEAM_APART.some(([x,ys])=>ids.includes(x)&&ys.some(y=>ids.includes(y))))continue;
 candidates.push(ids);
}
for(const ids of candidates){const result=await score(ids,901,8);output.screen.push(result);console.log('screen',ids,Math.round(result.mean))}
const sorted=output.screen.slice(1).sort((a,b)=>b.mean-a.mean);
const tests=[old.ids,...[false,true].map(allowed=>sorted.find(t=>t.ids.includes(49317)===allowed).ids)];
for(const ids of tests){const result=await score(ids,951,32);output.check.push(result);console.log('holdout',ids,result.floor,result.mean)}
}
// Keep all ten assignments fixed. Compare only the affected trip and pair it with the existing scout seeds.
const starts=ugStarts(150);
assert(starts.includes(150));
if (!process.argv.includes('--confirm-start')) {
output.starts=[];
for(const start of starts){
 const rows=[];
 if(start===150)rows.push(...output.screen[0].rows);
 else for(let r=901;r<909;r++)rows.push(await replay(old.ids,old.j,r,false,start));
 const calc=createUgLootCalculator(g,null,{plates:true,supreme:true});
 const score=calc(start,rows.map(row=>row[0])).val;
 output.starts.push({start,rows,score});
 console.log(start,score);
}
}
const best = output.starts.filter(t=>t.start!==150).sort((a,b)=>b.score-a.score)[0];
const rows=[];
for(let i=951;i<983;i++) rows.push(await replay(old.ids,old.j,i,false,best.start));
const calc=createUgLootCalculator(g,null,{plates:true,supreme:true});
const deltas=rows.map(([floor,seconds],i)=>[calc(best.start,[floor]).val-price(output.check[0].rows[i][0]), (seconds-output.check[0].rows[i][1])/60]);
const summary=[0,1].map(j=>{
 const values=deltas.map(r=>r[j]),delta=mean(values);
 const span=2.039513446396408*Math.sqrt(mean(values.map(x=>(x-delta)**2))/31);
 return {delta,ci95:[delta-span,delta+span]};
});
output.confirmedStart={start:best.start,rows,summary};
console.log('paired vs 150F: eq, minutes',summary);
fs.writeFileSync(path,JSON.stringify(output)+'\n');
