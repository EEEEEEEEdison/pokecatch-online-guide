import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine } from '../../sim/core/engine.mjs';

const data = name => JSON.parse(readFileSync(new URL(`../docs/.vitepress/data/${name}.json`, import.meta.url), 'utf8'));
const { list, habitatQuests } = data('pokedex-full');
const dex = new Map(list.map(p => [p.id, p]));
const mega = data('mega-guide');
const safari = data('friend-safari');
const honey = data('honey-tree');
const casino = data('casino');
const engine = await createEngine({ autoUpdate: false });
const { g } = engine;
g.Game.load();

test('stone sources agree with both the dex and Mega.DROPS, independently of base encounters', () => {
  assert.equal(mega.build, engine.manifest.build);
  assert.equal(mega.gameVersion, g.CONFIG.VERSION);
  assert.equal(dex.size, 908);
  assert.equal(mega.forms.length, 50);
  assert.equal(mega.stones.length, 42);
  for (const stone of mega.stones) {
    const p = dex.get(stone.megaId);
    assert.equal(p.megaInfo.stoneKey, stone.key);
    assert.deepEqual(p.megaInfo.sources, stone.sources);
    for (const lang of ['Zh', 'En']) {
      const descriptions = [...new Set([...stone[`normalSources${lang}`], ...stone[`shinySources${lang}`]])];
      descriptions.push(...stone.wildLocations.map(l => l[lang.toLowerCase()]));
      assert.deepEqual(p.megaInfo[`sources${lang}`], descriptions);
      assert.deepEqual(lang === 'Zh' ? p.habitats : p.habitatsEn, descriptions);
      assert.doesNotMatch(descriptions.join(' '), /重复色作废|duplicate color discarded|取回进化石|2,000 枚/);
    }
    const drops = g.Mega.DROPS.filter(d => [].concat(d.gem).includes(stone.key));
    const wild = stone.sources.filter(s => s.channel === 'wild');
    assert.equal(wild.length, drops.length);
    for (const [i, s] of wild.entries()) {
      const d = drops[i];
      assert.deepEqual(s.familyIds, [...d.fam]);
      assert.deepEqual(s.allowedAt, d.at ? [...d.at] : null);
      assert.equal(s.conditions.when, d.when ?? null);
      assert.equal(s.conditions.afterLeague, 'kalos');
      assert.equal(s.rate, d.rate);
      for (const l of s.locations) {
        assert.ok(!d.at || d.at.includes(l.name) || d.at.includes(`${l.region}:${l.name}`));
        assert.ok(l.windows.length && l.windows.every(w => d.fam.includes(w.id)));
      }
    }
  }
  assert.ok(dex.get(214).encounterWindows.some(w => w.sourceKind === 'safari' && w.phase.includes('night')));
  const [source] = dex.get(72141).megaInfo.sources;
  assert.deepEqual(source.locations.map(l => l.chapter), [16, 21]);
  assert.equal(source.rate, 0.03);
  assert.ok(source.locations.every(l => l.windows.every(w => !w.phase.includes('night'))));
  const heracross = dex.get(72141);
  assert.doesNotMatch(heracross.habitats.join(' '), /朋友狩猎|蜜树/);
  for (const [chapter, route] of [[16, 33], [21, 42]]) {
    assert.ok(heracross.habitats.some(h => h.startsWith(`Ch.${chapter} `) && h.includes(`${route}号道路`) && h.includes('白天（含早晨）')));
    assert.ok(heracross.habitatsEn.some(h => h.startsWith(`Ch.${chapter} `) && h.includes(`Route ${route}`) && h.includes('including morning')));
  }
});

test('chapter pity and the Coin Pusher survive serialization in all consumers', () => {
  assert.equal(mega.chapterRaids.filter(r => r.dropPolicy === 'fixed').length, 1);
  const raids = mega.chapterRaids.filter(r => r.dropPolicy !== 'fixed');
  assert.equal(raids.length, 9);
  for (const r of raids) assert.deepEqual([r.pity.normal.guarantee, r.pity.shiny.guarantee], [79, 15]);
  assert.equal(casino.coinPusher.eligibleThreshold, 3300);
  assert.deepEqual(casino.coinPusher, mega.mechanics.coinPusher);
  assert.deepEqual(casino.coinPusher, mega.stones.find(s => s.key === 'alakazite').sources.find(s => s.channel === 'casino').coinPusher);
  assert.deepEqual(casino.casinos.map(c => c.prizes.length), [6, 7, 6, 5, 4, 4]);
});

test('all 15 Safari migrations agree with the banner without dropping rainy evolutions', () => {
  const ids = [222, 280, 296, 297, 322, 375, 425, 525, 597, 607, 613, 614, 669, 705, 714];
  const rows = Object.values(safari.pools).flat().filter(r => ids.includes(r.id));
  assert.equal(rows.length, 23);
  for (const row of rows) assert.deepEqual(row.conds, ['storm'], String(row.id));
  const windows = id => dex.get(id).encounterWindows.filter(w => w.sourceKind === 'safari');
  for (const id of ids) {
    assert.ok(rows.some(r => r.id === id));
    const direct = windows(id).filter(w => w.method === 'direct');
    assert.ok(direct.length && direct.every(w => w.weather.includes('storm') && !w.weather.includes('rain')), String(id));
  }
  for (const id of [375, 525]) assert.ok(windows(id).some(w => w.method === 'evolved' && w.weather.includes('rain')));
});

test('quest steps, shiny unlocks and sunny Honey Tree sources reach the published dex', () => {
  assert.equal(Object.keys(habitatQuests).length, 9);
  for (const q of Object.values(habitatQuests)) {
    assert.ok(q.questSteps.length);
    for (const id of q.relatedIds) assert.ok(dex.get(id).encounterWindows.some(w => w.questKey === q.questKey));
  }
  for (const id of [442, 610, 611, 612, 636, 637]) assert.ok(dex.get(id).questSteps.zh && dex.get(id).questSteps.en);
  assert.equal(list.filter(p => p.legendInfo?.shinyUnlock).length, 9);
  for (const id of [64901, 64902, 64903, 64904]) assert.deepEqual(dex.get(id).legendInfo.shinyUnlock.requiresCaught, [649, id]);
  assert.deepEqual([honey.pools.base.length, honey.pools.sun.length, honey.days.length], [7, 8, 1826]);
  const sunny = honey.locations.filter(l => l.allowedWeather.day.includes('sun'));
  assert.equal(sunny.length, 13);
  const cherrim = dex.get(42101);
  assert.equal(cherrim.formSources.find(s => s.sourceKind === 'honey').locations.length, sunny.length);
  assert.deepEqual(cherrim.formSources.map(s => s.sourceKind), ['wild', 'honey', 'egg']);
  for (const loc of sunny) assert.ok(cherrim.habitats.some(h => h.startsWith(`Ch.${loc.chapter} ${loc.zh}`)));
  assert.doesNotMatch(cherrim.habitats.join(' '), /215号道路/);
});
