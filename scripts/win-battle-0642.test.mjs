import test from 'node:test';
import assert from 'node:assert/strict';
import {battle42,combatRules,usesActiveRage,zoneRules} from './win-battle-rules.mjs';
import {chapterArchive,validateReferenceInputs} from './win-battle-source.mjs';
import {compatibleTables} from '../docs/.vitepress/theme/utils/winModes.mjs';
import {partyIssue} from '../docs/.vitepress/theme/utils/boxTeam/party.mjs';
import {matchupRating,rageGain} from '../docs/.vitepress/theme/utils/winCombat.mjs';
import archive from '../docs/.vitepress/data/win-rules.json' with {type:'json'};

// No old sample is relabelled. These miniature fixtures only exercise contracts.
const current={version:'0.6.42',build:'25df107092',sha256:'5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e'};
function game(){
  const CONFIG={VERSION:current.version,TEAM_SIZE:6,COINS:{},ELITE:{},UNDERGROUND:{},WEATHER:{TYPES:{}},BOSS_STATUS:{},
    LEGEND_ZONE:{RAGE_TEAM:true,RAGE:8}};
  return {CONFIG,BUILD:current.build,Game:{DEX:{}},MOVES:{},WEATHER:{},
    Adventure:{fightKit:{faceOff(){},WEAK:{2:.5,4:1.5}}}};
}
test('The live six-slot rage and joint switching require the exact battle build and switch inputs',()=>{
  assert.deepEqual(battle42,current);
  const rules=combatRules(game(),current);
  assert.equal(rules.battle.activeRage,true);
  assert.equal(rules.battle.jointSwitch,true);
  assert.deepEqual([6,5,4,3,2,1].map(n=>rageGain(rules,6,n)),[1,1.2,1.5,2,3,6]);
  for(const mutate of [g=>g.CONFIG.LEGEND_ZONE.RAGE_TEAM=false,g=>g.CONFIG.TEAM_SIZE=5,
    g=>g.CONFIG.LEGEND_ZONE.RAGE=7,g=>delete g.Adventure.fightKit,g=>g.Adventure.fightKit.WEAK[4]=1]){
    const g=game();mutate(g);assert.throws(()=>combatRules(g,current),/party/);
  }
  for(const k of Object.keys(current)){
    const wrong={...current,[k]:archive[k]};
    assert.equal(usesActiveRage(wrong),false);
    assert.throws(()=>combatRules(game(),wrong),/party/);
    assert.throws(()=>chapterArchive(wrong,archive),/archive/);
  }
  const options=[2,16].map((turns,i)=>({out:{turns},incoming:{turns:8,main:{eff:i?2:4}},value:Math.log2(8/turns)}));
  assert.equal(matchupRating(options,true),-.5);
  assert.equal(matchupRating(options,false),.5);
});
test('Each drive has a shiny override and no elite ladder. A missing drive or flag blocks the candidate',()=>{
  const g=game(),ids=[64901,64902,64903,64904];
  const Z=g.LegendZones={ZONES:ids.map(id=>({id,chromaOf:649})),ROAM_ZONES:[],MEGA_ZONES:[],ELITE_ADJ:{},
    get:id=>Z.ZONES.find(z=>z.id===id),eliteFoe:z=>z.id,
    eliteKnobs(id,foe,tier,stage){assert.deepEqual([foe,tier,stage],[id,5,2]);return {hp:2,power:id===64901?.719862:1.357502};}};
  const targets={...current,...zoneRules(g,Object.fromEntries(ids.map(id=>[id,{}]))),gyms:[{}],chapters:[{id:1}]};
  const rules={...current,...combatRules(g,current),powerHp:{},chapterRoutes:{1:Array.from({length:12},()=>[['gym']])}};
  assert.deepEqual(targets.shinyTargets,ids);
  assert.deepEqual(targets.zones.map(x=>x.chroma.power),[.719862,1.357502,1.357502,1.357502]);
  assert(targets.zones.every(z=>!z.tiers));
  assert(compatibleTables(targets,rules,current,current));
  validateReferenceInputs(current,targets,rules,current);
  for(const flag of ['activeRage','jointSwitch']){
    const bad={...rules,battle:{...rules.battle,[flag]:false}};
    assert.throws(()=>validateReferenceInputs(current,targets,bad,current),/party|rage/);
    assert(!compatibleTables(targets,bad,current,current));
  }
  for(const id of ids)assert(!compatibleTables({...targets,shinyTargets:ids.filter(k=>k!==id)},rules,current,current));
  for(const key of ['build','sha256'])assert(!compatibleTables(...[targets,rules,current,current].map(r=>({...r,[key]:'wrong'}))));
});
test('Primal forms and Mega loans occupy the same single slot, including fixed teams',()=>{
  for(const mode of ['underground','elite']){
    const card={id:70801,key:'friend',source:'loan',eliteGuest:true,ban:[]};
    assert.equal(partyIssue(mode,[{id:73831},card]),'MEGA_LIMIT');
    assert.equal(partyIssue(mode,[{id:248},card]),null);
    assert.equal(partyIssue(mode,[{id:248,key:'friend'},card]),'DUPLICATE_INDIVIDUAL');
  }
});
