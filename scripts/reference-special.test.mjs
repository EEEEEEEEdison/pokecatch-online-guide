import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createEngine } from '../../sim/core/engine.mjs';

const view = readFileSync(new URL('../docs/.vitepress/theme/components/SecretsGuideView.vue', import.meta.url), 'utf8');

test('旧的断牙、天气团战和主动退回说明不再展示', () => {
  for (const stale of ['每次前进有 10%', '取回超级石', '双向切换', '2.7%', '0.3%', 'retrieve the Mega Stone', 'every step has a 10%']) {
    assert.equal(view.includes(stale), false, stale);
  }
});

import { createRequire } from 'node:module';
import { parse, compileScript } from 'vue/compiler-sfc';
import { createSSRApp, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { transformSync } from 'esbuild';
import * as special from './reference-special.mjs';

const { g, manifest } = await createEngine({ autoUpdate: false });
const { worldTrade, localWorldTrade, specialNotes, questTrades, patternRegions, worldForms, raidOnly } = special;
const allIds = [...special.deoxysForms, ...special.genesectDrives, ...questTrades].map(row => row.id).concat([649, 490, 716, 717, 718]);

test('本地指纹、交换参数与已核验的独立版本不混用', () => {
  assert.equal(g.CONFIG.VERSION, localWorldTrade.sourceVersion);
  assert.equal(manifest.build, localWorldTrade.build);
  const bytes = readFileSync(new URL('../../cache/app.js', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), localWorldTrade.sha256);
  const params = r => [r.offerWeights.perSpecies, r.offerWeights.max, r.lifetime.minutes, r.lifetime.max,
    r.heldPreference, r.shiny, r.mystery, r.offers, r.wishes];
  const c = g.CONFIG.WORLD_TRADE;
  assert.deepEqual(params(localWorldTrade), [c.PER_SPECIES, c.PER_MAX, c.LIFE, c.LIFE_MAX, c.HELD, c.BOARD_SHINY, c.MYSTERY_SHARE, c.OFFERS, c.WISH_MAX]);
  assert.deepEqual(params(worldTrade), [2, 8, 30, 90, 0.1, 0.2, 0.02, 3, 5]);
  special.checkTradeSource({ sourceVersion: '0.6.241', build: 'f2c4ba62a1', sha256: '0f1c482e35197abe0cb1c630a6d5632dd1fa3feb19394e2be1d9802e7da5d40b' });
  assert.throws(() => special.checkTradeSource(null), /重新核验/);
  assert.throws(() => special.checkTradeSource({ ...worldTrade, sha256: localWorldTrade.sha256 }), /重新核验/);
  const state = g.Game.reset();
  state.adv = { badges: [] };
  assert.deepEqual([...g.WorldTrade.caps()], worldTrade.dailyCaps);
  for (const [i, league] of ['Johto', 'Sinnoh', 'Kalos'].entries()) {
    state.adv.badges.push(`Maître ${league}`);
    assert.deepEqual([...g.WorldTrade.caps()], [i + 3, 2, 1]);
  }
});

test('神秘异色排除非异色、愿望、任意异色和同种换形态', () => {
  for (const rules of [localWorldTrade, worldTrade]) {
    const cases = [{ shiny: false }, { shiny: true, wish: true }, { shiny: true, anyShiny: true }, { shiny: true, formSwap: true }, { shiny: true }];
    assert.deepEqual(cases.map(input => special.mysteryRate(input, rules)), [0, 0, 0, 0, rules.mystery]);
  }
});

test('13 个任务 ID 逐一验证普通登记、异色送出和排除条件', () => {
  const state = g.Game.reset();
  assert.deepEqual(questTrades.map(q => q.id), [...g.CONFIG.ONLINE_TRADE.QUEST]);
  const keys = new Set(Object.values(g.HABITATS).flatMap(pool => Object.keys(pool)));
  for (const q of questTrades) {
    state.adv = { gifts: {} };
    state.dex = {};
    assert.equal(q.oneOnly, g.CONFIG.PENSION.ONE_ONLY.includes(q.id));
    assert.equal(g.Game.questTrade(q.id, false), false);
    assert.equal(g.Game.questTrade(q.id, true), false);
    if (q.questKey) {
      assert.ok(keys.has(`quest:${q.questKey}`));
      state.adv.gifts[q.questKey] = true;
      assert.equal(g.Game.questTrade(q.id, true), true, q.questKey);
      assert.equal(g.Game.questTrade(q.id, false), false);
      if (q.id === 47902) assert.equal(g.Game.questTrade(47903, true), false);
    }
    state.adv.gifts = {};
    state.dex[q.id] = { n: 1 };
    assert.equal(g.Game.questTrade(q.id, false), !q.oneOnly);
    assert.equal(g.Game.questTrade(q.id, true), !q.oneOnly);
  }
  assert.equal(g.Game.questTrade(132, true), false);
  assert.equal(g.Game.questTrade(132, false), true);
});

test('彩粉蝶本地分区、第 29/30 天、同区不续期、团战和世界交换互斥', () => {
  const state = g.Game.reset();
  assert.equal(special.zoneChangeDays, 30);
  assert.deepEqual(worldForms, [...g.FORMS.vivillonAll()]);
  assert.equal(new Set(worldForms).size, 18);
  assert.deepEqual(raidOnly, [...g.Raids.RAID_FORMS[666]]);
  assert.ok(raidOnly.every(id => !worldForms.includes(id)));
  for (const region of patternRegions) {
    state.vivz = { z: region.key, at: g.Game.time() };
    assert.deepEqual([...g.FORMS.vivillonPool()], region.tiers.flat());
  }
  delete state.vivz;
  const current = g.FORMS.vivillonZone(true);
  const other = patternRegions.find(row => row.key !== current).key;
  const now = g.Game.time();
  state.vivz = { z: other, at: now - 29 * 86400000 };
  assert.equal(g.FORMS.vivillonZone(true), other);
  state.vivz.at = now - 30 * 86400000;
  assert.equal(g.FORMS.vivillonZone(true), current);
  state.vivz.at = now - 31 * 86400000;
  assert.equal(g.FORMS.vivillonZone(true), current);
  assert.equal(state.vivz.at, now - 31 * 86400000);
});

test('代欧奇希斯普通优先、UTC 周一轮换、分形态捕获记录', () => {
  const state = g.Game.reset();
  const zone = g.LegendZones.zoneOf(386);
  assert.deepEqual(special.deoxysForms.map(f => f.id), [...zone.forms]);
  assert.equal(g.LegendZones.foe(zone), 386);
  const start = Date.UTC(2026, 11, 21);
  for (let week = 0; week < 5; week++) {
    for (const delta of [-1, 0, 86400000]) {
      const time = start + week * 604800000 + delta;
      const i = Math.floor(Date.parse(g.Tower.weekKey(time)) / 604800000) % 4;
      assert.equal(special.deoxysWeek(time).id, zone.forms[i]);
    }
  }
  assert.equal(special.deoxysWeek(g.Game.time()).id, g.LegendZones.eliteFoe(zone));
  state.elite = { 386: { t: 5, cxf: { 38601: { won: true }, 38602: { won: true, caught: true } } } };
  assert.deepEqual([...zone.forms].map(id => g.LegendZones.chromaStage(386, id)), [1, 2, 3, 1]);
});

test('盖诺赛克特卡带对应阶数，缺任一捕获条件不能挑战', () => {
  const state = g.Game.reset();
  for (const drive of special.genesectDrives) {
    const zone = g.LegendZones.zoneOf(drive.id);
    assert.equal(zone.chromaOf, 649);
    assert.ok(zone.noElite);
    const item = zone.cond.list.find(c => c.kind === 'item');
    assert.equal(item.item, drive.key);
    assert.ok(item.text.endsWith(` ${drive.tier}`));
    state.elite = { 649: { t: 5, cx: { won: true } } };
    state.dex = { [drive.id]: { n: 1 } };
    state.mons = [{ id: drive.id, uid: 1 }];
    assert.equal(g.LegendZones.chromaStage(drive.id), 0);
    state.elite[649].cx.caught = true;
    state.mons = [];
    assert.equal(g.LegendZones.chromaStage(drive.id), 0);
    state.mons = [{ id: drive.id, uid: 1 }];
    assert.equal(g.LegendZones.chromaStage(drive.id), 2);
  }
});

test('孵蛋以联盟为起点，击败数累计，群战和细胞按战斗判定', () => {
  for (const [id, badge, count] of [[490, 'Maître Sinnoh', 20], [716, 'Maître Kalos', 50]]) {
    const state = g.Game.reset();
    state.adv = { badges: [] };
    state.stats.hatched = 100;
    assert.equal(g.Game.questEggs(`legend:${id}`, badge), 0);
    state.adv.badges.push(badge);
    assert.equal(g.Game.questEggs(`legend:${id}`, badge), 0);
    state.stats.hatched += count;
    assert.equal(g.Game.questEggs(`legend:${id}`, badge), count);
    assert.ok(specialNotes(id).zh.includes(`${count} 颗`));
  }
  const ko = g.LegendZones.zoneOf(717).cond.list[1];
  assert.equal(ko.field, 'ko');
  assert.equal(ko.need, 30000);
  assert.deepEqual([...g.CONFIG.CELLS.owns], [716, 717]);
  assert.equal(g.CONFIG.CELLS.rate, 0.05);
  assert.equal(g.CONFIG.CELLS.need, 100);
  assert.equal(g.CONFIG.HORDE.CHANCE, 0.025);
  assert.deepEqual([...g.CONFIG.HORDE.ONLY], [703]);
  assert.match(specialNotes(718).zh, /5%.*群战整场只判一次/);
  const find = g.STORY.CHAPTERS[72].steps.find(s => s.questFind)?.questFind;
  assert.equal(find.item, 'axew-fang');
  assert.equal(find.p, 0.1);
  assert.equal(find.upTo, 10);
  assert.equal(g.CONFIG.SOULS.rate, 0.2);
  assert.equal(g.CONFIG.ITEM_EVENT_CHANCE, 0.7);
  assert.match(view, /70% 概率触发道具事件/);
  assert.match(view, /70% chance of an item event/);
  assert.equal(g.CONFIG.SOULS.need, 108);
});

test('图鉴接口只返回指定的 26 条双语说明', () => {
  assert.equal(new Set(allIds).size, 26);
  for (const id of allIds) {
    const note = specialNotes(id);
    assert.ok(note.zh && note.en, String(id));
    assert.doesNotMatch(note.en, /[\u4e00-\u9fff]|undefined/);
    assert.deepEqual(note, specialNotes(String(id)));
  }
  for (const id of [0, 1, 132, 666, 64905, 38604, 'unknown']) assert.equal(specialNotes(id), null);
});

// Compile only this component. Stub site routing and sprites; do not start Vite or a browser.
const filename = new URL('../docs/.vitepress/theme/components/SecretsGuideView.vue', import.meta.url);
const require = createRequire(filename);
function compileView(en, location) {
  const { descriptor, errors } = parse(view, { filename: filename.pathname });
  assert.deepEqual(errors, []);
  const script = compileScript(descriptor, { id: 'secrets', inlineTemplate: true });
  const code = transformSync(script.content, { loader: 'ts', format: 'cjs' }).code;
  const t = (zh, english) => en ? english : zh;
  const stubs = {
    ...(location ? { vue: { ...require('vue'), onMounted: callback => callback() } } : {}),
    vitepress: { withBase: url => `/site${url}`, useRoute: () => ({ hash: '' }) },
    './PokemonSlot.vue': { render: () => null },
    '../utils/pageContext': { secretCategory: ref('all') },
    '../utils/i18n': { useLocale: () => ({ t, isEn: ref(en), localePath: path => en ? '/en' + path : path,
      tf: (zh, english, data) => t(zh, english).replace(/\{(\w+)\}/g, (_, k) => data[k]) }) },
    '../../../../scripts/reference-special.mjs': special
  };
  const mod = { exports: {} };
  const win = { location, addEventListener() {} };
  const doc = { getElementById: () => null };
  new Function('require', 'module', 'window', 'document', code)(id => stubs[id] ?? require(id), mod, win, doc);
  return mod.exports.default;
}

test('模拟图鉴深链：只展开目标卡片，并返回原形态 ID', async () => {
  for (const en of [false, true]) {
    const location = { href: '' };
    const component = compileView(en, location);
    for (const [id, key, marker] of [
      [38602, 'col-deoxys', '00:00 UTC'], [64901, 'col-genesect', '64901'],
      [66613, 'col-kalos-vivillon-goodra', '66613'], [49316, 'col-arceus', en ? 'Iron Plate' : '钢铁石板'],
      [718, 'col-kalos-zygarde-cells', '5%'], [490, 'col-manaphy', '70%'],
      [612, 'col-axew', '10%'], [637, 'col-larvesta', '637'], [47903, 'col-rotom', '47903'],
      [378, 'riddle-regice', '120'], [703, 'col-kalos-horde-carbink', '2.5%'],
      [74481, 'col-kalos-mega-encounters', '22.90']
    ]) {
      location.href = `https://example.invalid/reference/secrets?id=${id}#${key}`;
      const html = await renderToString(createSSRApp(component));
      const card = html.split(`aria-labelledby="${key}"`)[1];
      assert.ok(card?.includes(marker), key);
      assert.equal(html.match(/class="sc-steps"/g)?.length, 1);
      assert.ok(html.includes(`/reference/pokedex?id=${id}"`), `${key} ${id}`);
      assert.doesNotMatch(html, /undefined|\[object Object\]/);
    }
    location.href = 'https://example.invalid/reference/secrets#world-trade';
    const html = await renderToString(createSSRApp(component));
    for (const record of [worldTrade, localWorldTrade]) assert.ok(html.includes(record.sha256));
    assert.match(html, /2%/);
  }
});

test('双语 Vue 渲染保留六个谜题锚点和带站点前缀的返回链接', async () => {
  for (const en of [false, true]) {
    const html = await renderToString(createSSRApp(compileView(en)));
    for (const [key, riddle] of Object.entries(g.LegendZones.RIDDLES)) {
      assert.ok(html.includes(`id="riddle-${key}"`), key);
      assert.ok(html.includes(`href="/site${en ? '/en' : ''}/reference/pokedex?id=${riddle.legend}"`), key);
    }
    for (const anchor of ['world-trade', 'quest-trade', 'col-deoxys', 'col-genesect', 'col-kalos-zygarde-cells', ...questTrades.map(t => t.anchor)]) {
      assert.ok(html.includes(`id="${anchor}"`), anchor);
    }
    assert.doesNotMatch(html, /undefined|\[object Object\]/);
    assert.ok(html.includes(en ? 'Mystery Shinies' : '神秘异色'));
  }
});
