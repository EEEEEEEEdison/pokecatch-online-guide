import {auditedBuild} from './captureClock.mjs';
import {eliteSource} from './eliteBoxStages.mjs';

// 0.6.41 has identical encounter parameters. Keep its identity separate from
// the latest snapshot, and leave the older earnings model on its own powers.
export function currentEliteTable(table){
  const {version,build,sha256}=eliteSource.release;
  return table.version===version&&table.build===build&&table.sha256===sha256;
}

export function sameEliteRelease(rules,table){
  if(currentEliteTable(rules))return currentEliteTable(table);
  return (rules.version==='0.6.41'||rules.version==='0.6.401')&&auditedBuild(rules,table);
}
