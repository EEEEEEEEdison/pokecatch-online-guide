import rules from '../../data/win-rules.json' with {type:'json'};
import targets from '../../data/win-targets.json' with {type:'json'};
import {sameBuild} from './winModes.mjs';
import {captureMetrics as sharedMetrics,pityCounter as sharedCounter} from './captureClock.mjs';
import {currentEliteTable} from './eliteBoxRelease.mjs';

// The common clock checks the battle source. The Elite planner also requires
// its party table and encounter targets to belong to the same snapshot.
const current=currentEliteTable(rules);
const stale=current&&(!sameBuild||!currentEliteTable(targets));

export function pityCounter(mode,id){
  return stale?null:sharedCounter(mode,id);
}

export function captureMetrics(condition,stats,options){
  if(current&&condition?.mode==='elite'&&(stale||condition.tier!==0||
     !['zone','mega','chroma','roam'].includes(condition.encounter))){
    return sharedMetrics(null);
  }
  return sharedMetrics(condition,stats,options);
}
