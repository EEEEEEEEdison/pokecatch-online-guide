// The 0.6.341 raid adjustment survived in the archived 0.6.342 tables.
// It is not a constraint on the installed simulator or its Mega pity clock.
import './fixtures/battle-0342.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const {default:targets}=await import('../docs/.vitepress/data/win-targets.json',{with:{type:'json'}});
const {battlePlan,challengeStage,defaultMember,sameBuild}=await import('../docs/.vitepress/theme/utils/winModes.mjs');
const {captureMetrics,auditedBuild}=await import('../docs/.vitepress/theme/utils/captureClock.mjs');
const previous={
  71501:[3,.925,.965],71502:[3.6,.87,.97],73801:[3.9,.89,.97],73811:[4.2,.875,.98],
  73821:[3.9,.64,.96],73831:[3.6,.55,.96],73841:[3.6,.615,.96],77191:[4.5,1.225,.96]
};
test('historical shiny Mega adjustments, original ladder and fixed throw odds',()=>{
  assert.equal(targets.version,'0.6.342');
  assert.ok(sameBuild&&auditedBuild(targets,targets));
  const raids=targets.extraZones.filter(z=>z.mega);
  assert.deepEqual(raids.map(r=>r.id).sort(),Object.keys(previous).map(Number).sort());
  for(const z of raids){
    const {id}=z,[hp,power,factor]=previous[id];
    assert.ok(Math.abs(z.chroma.hp-hp*.8)<1e-12);
    assert.ok(Math.abs(z.chroma.power-power*factor)<1e-12);
    const q={target:id,night:false,team:[defaultMember(625)]};
    const shiny={...q,...challengeStage(z,6)};
    const plan=battlePlan(shiny);
    assert.equal(plan.groups[0].power,z.chroma.power);
    assert.equal(plan.groups[0].team[0].hpPower,z.chroma.hp);
    assert.equal(plan.catchRate,.01);
    for(let stage=0;stage<=5;stage++){
      const normal=battlePlan({...q,...challengeStage(z,stage)}),row=z.tiers[Math.max(0,stage-1)];
      assert.equal(normal.groups[0].power,row.power);
      assert.equal(normal.groups[0].team[0].hpPower,row.hp);
      assert.equal(normal.groups[0].team[0].shiny,false);
    }
    const metrics=captureMetrics(shiny,{n:100,rate:.5,avgSteps:60,catchRate:.01,directDefeats:0},{misses:400});
    assert.deepEqual([metrics.baseRate,metrics.attempts,metrics.scope],[.01,200,'continuous']);
    assert.ok(Math.abs(metrics.battleSeconds-67.2)<1e-10);
  }
});
