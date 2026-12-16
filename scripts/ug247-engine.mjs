import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createEngine} from '../../sim/core/engine.mjs';
import {buildTasteObject} from '../../sim/core/taste-config.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const data=k=>read('../docs/.vitepress/data/'+k+'.json');
const plan=data('underground-daily-batches'),hold=read('./ug-daily-fixtures/ug232-holdout-701-732.json'),dex=new Map(data('pokedex-full').list.map(x=>[x.id,x]));
export const e=await createEngine({autoUpdate:false,indexStoryForSimulation:true});
const {g,manifest}=e,G=g.Game,U=g.Underground,C=g.CONFIG.UNDERGROUND;
assert.equal(g.CONFIG.VERSION,'0.6.247');assert.equal(manifest.build,'c3fc96bd86');assert.equal(plan.build,hold.build);
for(const region of g.STORY.REGIONS)if(region.key&&g.STORY.firstChapterOf(region.key)>=0)region.open=true;
const spec=id=>({id,level:100,rank:5,reg:'sinnoh',shiny:id!==64903&&!g.SPECIALS?.noShiny?.(id),taste:buildTasteObject(id,dex,5,{mode:'ug'})});
export async function replay(ids,j,r,old=false,start=150){
 const t=C.THEMES[j];const theme=old?{...t,types:t.types.filter(x=>x!=='fairy')}:t.key;
 const seed=(Math.imul(982317+r*131+j*17,0x9e3779b1)+1347249)>>>0;
 const req={mode:'underground',theme,fromFloor:start,team:ids.map(spec),env:{time:Date.UTC(2027,1,8+r,9),badges:'all',shinyDex:10,syncNodeRng:true}};
 const res=(await e.runOnce(req,seed,false)).extra.ugResult;
 assert.equal(G.teamMons().map(x=>x.id).join(),ids.join());assert.equal(U.canSend([...G.S.team]),null);
 assert(G.S.team.every(u=>G.keepOne(G.S.team,u,G.beingOf)==null));
 assert(U.arceusOut()&&g.Mega.open());
 const end=(Math.max(res.end??0,res.at.at(-1)??res.steps)+1)*C.STEP_MS;
 const slot={res,start:0,end},floor=U.progress(slot,end).floor;
 assert.equal(floor,res.floors);return [floor,end/1000];
}

export {plan,hold,g,G,U,C,spec,dex};
