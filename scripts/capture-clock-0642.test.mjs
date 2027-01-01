import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {simulatorImport} from './simulator-snapshot.mjs';
import rules from '../docs/.vitepress/data/simulator/win-rules.json' with {type:'json'};
import targets from '../docs/.vitepress/data/simulator/win-targets.json' with {type:'json'};

test('0.6.42 simulator clock keeps the three counters separate and refuses a mixed snapshot',async t=>{
  const hook=registerHooks({resolve(name,ctx,next){return next(simulatorImport(name,ctx.parentURL)??name,ctx)}});
  t.after(()=>hook.deregister());
  const {auditedBuild,pityCounter,captureClock,captureMetrics}=
    await import('../docs/.vitepress/theme/utils/captureClock.mjs?simulator');
  assert.equal(rules.version,'0.6.42');
  assert.equal(auditedBuild(rules,targets),true);
  for(const changed of [{version:'0.6.41'},{build:'8d943327fc'},{sha256:'0'.repeat(64)}])
    assert.equal(auditedBuild(rules,{...targets,...changed}),false);
  const stats={n:100,avgSteps:11,rate:.8,catchRate:.01,directDefeats:4};
  for(const [mode,target,id] of [['zone',383,'legTries'],['mega',71501,'mc'],['chroma',71501,'cx']]){
    assert.equal(pityCounter(mode,target),id);
    const q={mode:'elite',encounter:mode,target,tier:0};
    const before=captureClock(q,stats,{speed:4,misses:249});
    const after=captureClock(q,stats,{speed:4,misses:250});
    assert.equal(after.stepMs,1120);
    assert(after.expectedThrows<before.expectedThrows);
    assert.equal(captureMetrics(q,stats,{misses:250}).attempts,after.expectedRuns);
  }
  assert.equal(pityCounter('chroma',716),null);
});
