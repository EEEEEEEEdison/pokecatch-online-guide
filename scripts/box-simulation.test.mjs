import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sample} from './box-team-fixtures.mjs';
import {simulationTime,sideForSimulation} from '../docs/.vitepress/theme/utils/boxTeam/simulation.mjs';
import {nextBlocDay} from '../docs/.vitepress/theme/utils/blocBoxRewards.mjs';
import {eliteScope} from '../docs/.vitepress/theme/utils/eliteBoxGate.mjs';
import {requestContext,orderedTeam} from '../docs/.vitepress/theme/utils/boxTeam/request.mjs';

test('the game day follows Paris while night follows the local battle clock',()=>{
  for(const [hour,night] of [[7,true],[8,false],[19,false],[20,true]])
    assert.equal(simulationTime(new Date(2026,11,21,hour)).night,night);
  assert.equal(simulationTime(new Date('2026-12-21T23:00Z')).date,'2026-12-22');
  assert.equal(simulationTime(new Date('2026-06-21T22:00Z')).date,'2026-06-22');
  assert.deepEqual(nextBlocDay('2026-12-21',143),{date:'2026-12-29',id:143,flavor:'spd'});
});

test('an old export only needs the side if usable rosters cannot be distinguished',()=>{
  const box=sample('underground').box;
  delete box.linkTo;
  assert.equal(sideForSimulation(box,'sinnoh'),null);
  box.mons[0].away=true;
  assert.equal(sideForSimulation(box,'sinnoh'),undefined);
  box.mons[0].source='under';
  assert.equal(sideForSimulation(box,'sinnoh'),'sinnoh');
  assert.equal(sideForSimulation(box,'unova'),undefined);
  box.mons[1].source='under';
  assert.equal(sideForSimulation(box,'sinnoh'),undefined);
  box.linkTo='unova';
  assert.equal(sideForSimulation(box,'sinnoh'),'unova');
});

test('elite simulations use the chosen encounter without claiming real access',()=>{
  const q=sample('elite');
  q.target={id:484,tier:5};
  assert.equal(eliteScope(q).reason,'TARGET_NOT_HELD');
  q.context={simulation:true};
  const test=eliteScope(q);
  assert.equal(test.status,'ready');
  assert.equal(test.request.night,true);
  assert.equal(test.gate.holders.length,0);
  assert.equal(test.gate.eliteBest,null);
  assert.equal(test.gate.unlocked,null);
  assert.equal(orderedTeam(test.scope,{order:[q.order[0],q.order[0]]}).reason,'DUPLICATE_INDIVIDUAL');
  for(const id of [483,488,71501,386]){
    const row=eliteScope({...q,target:{id,tier:4},night:true});
    assert.equal(row.status,'ready');
    if(id===483)assert.equal(row.scope.night,false);
  }
  assert.equal(eliteScope({...q,target:{id:484,tier:0}}).reason,'INVALID_TARGET');
  q.box.linkTo='sinnoh';
  assert.equal(eliteScope(q).reason,'NO_LEGAL_TEAM');
});

test('simulations respect existing exclusions and only release the modeled run',()=>{
  const q=sample('underground');
  q.box.mons[0].source='under';
  q.box.mons[1].source='daycare';
  q.box.factoryIndices=[2];
  q.box.mons[3].away=true;
  q.context={simulation:true,snapshot:'new-day',returnedBeforeStart:true};
  assert.deepEqual(requestContext(q).eligibility.slice(0,4).map(x=>x.reason),['','DAYCARE','FACTORY_BUSY','REGION']);
  const candy={...sample('candy'),box:q.box,context:{simulation:true,snapshot:'new-day',factoryRunning:false}};
  assert.deepEqual(requestContext(candy).eligibility.slice(0,4).map(x=>x.reason),['UNDERGROUND_BUSY','DAYCARE','','REGION']);
  assert.equal(requestContext({...candy,context:{unlocked:true}}).reason,'FACTORY_RUNNING');
});
