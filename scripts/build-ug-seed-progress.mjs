// Offline only. Run with an explicit isolated cache. Never read the default cache.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {battleSource} from './win-battle-source.mjs';
import {seedRules} from '../docs/.vitepress/theme/utils/ugSeedExport.mjs';
import {targets} from '../docs/.vitepress/theme/utils/ugBoxModel.mjs';

const file=new URL('../docs/.vitepress/data/ug-seed-progress.json',import.meta.url);
const expected={version:'0.6.41',build:'8d943327fc',
  sha256:'b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9'};
const plain=x=>JSON.parse(JSON.stringify(x));

export function progressTables(g,identity){
  assert.deepEqual(identity,expected);
  assert.equal(g.CONFIG.VERSION,identity.version);
  const {Game:G,EVOLUTIONS:evolutions,STORY}=g,{DEX:dex}=G;
  const {THEMES,GUARD_POOL,LOOT}=g.CONFIG.UNDERGROUND;
  const regions=STORY.REGIONS.filter(r=>r.dex&&!r.follows).map(r=>[r.key,r.dex[1]]);
  assert.deepEqual(plain(regions),[['kanto',151],['johto',251],['hoenn',386],
    ['sinnoh',493],['unova',649],['kalos',721]]);
  const wild={};
  assert.deepEqual(plain(THEMES.map(t=>t.key)),seedRules.themes);
  for(const {key,types} of THEMES){
    // A species can leave this list as soon as its evolution is in range.
    const pool=(lo,hi)=>Object.values(dex).filter(m=>m.id>=lo&&m.id<=hi&&
      !m.legendary&&!m.mythical&&!m.baby&&!m.unique&&m.types.some(t=>types.includes(t))&&
      !(evolutions[m.id]??[]).some(e=>e.to<=hi&&dex[e.to])).map(m=>m.id);
    const total=id=>Object.values(dex[id].stats).reduce((a,b)=>a+b,0);
    const guard=pool(387,493).sort((a,b)=>total(b)-total(a)).slice(0,GUARD_POOL);
    const current=targets.underground.themes.find(t=>t.key===key);
    assert.deepEqual(plain(guard),current.guard);
    assert.deepEqual(plain(types),current.types);
    assert.deepEqual(pool(1,721),current.wild);
    for(const hi of [386,493,649]){
      const list=pool(1,hi);
      (wild[hi]??={})[key]=list.length?list:guard;
    }
  }
  const items={};
  for(const x of LOOT.ITEMS.filter(x=>x.kind==='item')){
    items[x.id]=(x.of??[x.id]).map(id=>{
      const required=id.endsWith('-stone')&&!/^(fire|water|thunder|leaf|moon)-/.test(id)
        ?[id==='sun-stone'?'johto':'sinnoh']
        :[...new Set(Object.values(evolutions).flat().filter(e=>e.item===id).map(e=>G.regionOfDex(e.to)))];
      return [id,required.reduce((m,r)=>{
        const i=regions.findIndex(([name])=>name===r);
        assert(i>=0);return m|1<<i;
      },0)];
    });
  }
  const fossils=[];
  for(const [r,rows] of Object.entries(LOOT.FOSSILS)){
    for(const [id,lv] of rows){
      const flag=LOOT.FOSSIL_AFTER.includes(r)?[564,566,696,698].indexOf(id):null;
      assert.notEqual(flag,-1);
      fossils.push({id,lv,reg:r,flag});
    }
  }
  assert.deepEqual(Object.keys(LOOT.PLATES),seedRules.plates);
  assert.equal(g.Mega.open(),true);
  const {version,build,sha256}=identity;
  return plain({source:{game:version,build,script:'/bundle/app.'+sha256.slice(0,10)+'.js',sha256},
    model:targets.sha256,regions,wild,items,fossils,geo4:true});
}

export async function generate(cacheDir,write=false){
  if(!cacheDir)throw Error('Supply an isolated cache directory');
  const identity=battleSource(cacheDir);
  assert.deepEqual(identity,expected);
  const {createEngine}=await import('../../sim/core/engine.mjs');
  const {g}=await createEngine({autoUpdate:false,cacheDir,indexStoryForSimulation:false});
  g.Game.stopSaving();
  const data=progressTables(g,identity);
  const text=JSON.stringify(data)+'\n';
  if(write)writeFileSync(file,text);
  else assert.equal(readFileSync(file,'utf8').replace(/\r\n/g,'\n'),text);
  return {source:data.source,bytes:Buffer.byteLength(text)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [, ,cache,mode='--check']=process.argv;
  assert(cache&&['--check','--write'].includes(mode));
  console.log(JSON.stringify(await generate(resolve(cache),mode==='--write')));
}
