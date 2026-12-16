import assert from 'node:assert/strict';
import fs from 'node:fs';
import {plan,hold,g,G,U,C,e,replay} from './ug247-engine.mjs';
const {manifest}=e;
const key=t=>t.j+'_'+t.ids.join('_');const teams=[...new Map(Object.values(plan.profiles).flatMap(p=>p.teams).map(t=>[key(t),t])).values()];
const output={gameVersion:g.CONFIG.VERSION,build:manifest.build,baseline:plan.build,matched:{},changed:{},controls:{}};
for(const t of teams.sort((a,b)=>Number(b.key==='ancient')-Number(a.key==='ancient'))){
 const ref=hold.entries.find(x=>key(x)===key(t));assert(ref);const baseline=ref.rows.map(x=>[x[5],x[4]]);
 const sample=[];let changed=false;
 for(const [i,r] of hold.replicates.entries()){
  if(i>=3&&!changed&&t.key!=='ancient')break;
  const row=await replay(t.ids,t.j,r);sample.push(row);
  if(row.some((v,k)=>v!==baseline[i][k]))changed=true;
  if(t.key==='ancient'&&i<4)(output.controls[key(t)]??=[]).push([baseline[i],await replay(t.ids,t.j,r,true),row]);
 }
 if(changed)output.changed[key(t)]=sample;else output.matched[key(t)]=sample.length;
 console.log(key(t),sample.length,changed?'diff':'match',baseline[0],sample[0]);
}
const regions=g.STORY.REGIONS.filter(x=>x.dex&&!x.follows&&G.regionDone(x.key));
const pool=(types,lo,hi)=>Object.values(G.DEX).filter(x=>x.id>=lo&&x.id<=hi&&!x.legendary&&!x.mythical&&!x.baby&&!x.unique&&x.types.some(y=>types.includes(y))&&!(g.EVOLUTIONS[x.id]||[]).some(y=>y.to<=hi&&G.DEX[y.to]));
const bst=x=>Object.values(x.stats).reduce((a,b)=>a+b,0);
const ids=list=>list.map(x=>x.id);const src=C.THEMES.find(x=>x.key==='ancient');const sinnoh=g.STORY.REGIONS.find(x=>x.key==='sinnoh').dex;
output.enemy=[src.types.filter(x=>x!=='fairy'),src.types].map(types=>({types,wild:ids(pool(types,1,Math.max(151,...regions.map(x=>x.dex[1])))),guards:ids(pool(types,...sinnoh).sort((a,b)=>bst(b)-bst(a)).slice(0,C.GUARD_POOL))}));
output.gemKinds=U.gemKinds();output.plateTypes=Object.keys(C.LOOT.PLATES);output.teams=teams.length;
console.log('pools',output.enemy.map(x=>[x.wild.length,x.guards]),output.controls,output.gemKinds.map(x=>x.length));
fs.writeFileSync(new URL('./ug-daily-fixtures/ug247-replay.json',import.meta.url),JSON.stringify(output)+'\n');
