import test from 'node:test';
import assert from 'node:assert/strict';
import {typicalClear} from '../docs/.vitepress/theme/utils/undergroundFloorRange.mjs';
import data from '../docs/.vitepress/data/underground-public.json' with {type:'json'};
import ranges from '../docs/.vitepress/data/underground-floor-ranges.json' with {type:'json'};

test('typical last clears use the nearest ranks and include losses on the first floor',()=>{
  assert.deepEqual(typicalClear({300:10,149:10,210:80}),[149,210]);
  assert.deepEqual(typicalClear({300:11,149:9,210:80}),[210,300]);
  assert.deepEqual(typicalClear({9:1,10:7,100:1}),[9,100]);
  assert.deepEqual(typicalClear({149:10000}),[149,149]);
  assert.deepEqual(typicalClear({0:11,1:89}),[0,1]);
  assert.equal(typicalClear(undefined),null);
  assert.equal(typicalClear({}),null);
});

test('both public trip sets have matched floor ranges for the published revision',()=>{
  assert.equal(ranges.revision,data.revision);
  const all={...data.columns,...data.trips};
  assert.deepEqual(Object.keys(ranges.byTrip).sort(),Object.keys(all).sort());
  for (const [k,t] of Object.entries(all)) {
    const [low,high]=ranges.byTrip[k];
    assert.ok(Number.isInteger(low)&&Number.isInteger(high)&&t.fromFloor-1<=low&&low<=high,k);
  }
});
