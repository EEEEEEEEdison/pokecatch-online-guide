import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { transformSync } from 'esbuild';
import * as vue from 'vue';
import { compileScript, compileStyle, compileTemplate, parse } from 'vue/compiler-sfc';
import * as renderer from 'vue/server-renderer';
import * as quotas from '../shared/challenge-quotas.mjs';
import * as recommendations from '../shared/challenge-recommendations.mjs';

const filename = 'LegendaryChallengesView.vue';
const file = new URL(`../docs/.vitepress/theme/components/${filename}`, import.meta.url);
const { descriptor, errors } = parse(readFileSync(file, 'utf8'), { filename });
assert.deepEqual(errors, []);
const id = 'data-v-challenge-test';
const script = compileScript(descriptor, { id });
const options = {
  filename, id, source: descriptor.template.content, scoped: true,
  compilerOptions: { bindingMetadata: script.bindings, expressionPlugins: ['typescript'] }
};
const ssr = compileTemplate({ ...options, ssr: true, ssrCssVars: descriptor.cssVars });
assert.deepEqual(ssr.errors, []);

// Run the SFC in memory with real Vue reactivity and the shared ranking rules.
function compile(source) {
  const { code } = transformSync(source, { loader: 'ts', format: 'cjs' });
  return new Function('module', 'require', 'navigator', 'setTimeout', 'window', code);
}
const setupModule = compile(script.content);
const renderModule = compile(ssr.code);

test('compiles client template, SSR, script and scoped styles', () => {
  const client = compileTemplate(options);
  assert.deepEqual(client.errors, []);
  compile(client.code);
  for (const style of descriptor.styles) {
    assert.deepEqual(compileStyle({ filename, id, scoped: style.scoped, source: style.content }).errors, []);
  }
});

function variant(variantIdx, costScore, winRate, avgTurns, shiny = 0) {
  return {
    variantIdx, costScore, winRate, avgTurns, costSummary: `cost${costScore}`,
    rankMaterials: { counts: [variantIdx, 0, 0, 0, 0], fusedCommon: variantIdx, counterValue: 0 },
    monBuilds: Array.from({ length: 6 }, (_, i) => ({ s: i ? 0 : shiny, t: 0, r: 0, lbl: `v${variantIdx}` }))
  };
}
function squad(first, ...variants) {
  const ids = [first, 21, 22, 23, 24, 25];
  return { ids, namesZh: ids.map(String), compKey: ids.join(','), variants };
}
function sample() {
  return { top10: [], squads: [
    squad(1, variant(1, 0, 80, 5), variant(2, 100, 98, 9, 1), variant(3, 200, 96, 3, 1), variant(4, 0, 79, 1)),
    squad(2, variant(1, 20, 94, 1), variant(2, 40, 100, 7, 1)),
    squad(3, variant(1, 50, 95, 2, 1))
  ] };
}

function view(ctx, normal = sample(), elite = sample(), chroma = sample(), raid = { foeId: 900 }) {
  const isEn = vue.ref(false);
  const t = (zh, en) => isEn.value ? en : zh;
  const tf = (zh, en, vars) => t(zh, en).replace(/\{(\w+)\}/g, (_, k) => vars[k]);
  const identity = value => value;
  const bosses = [720, 150].map(foeId => ({
    foeId, nameZh: String(foeId), region: 'kanto', hasElite: true, normal: structuredClone(normal), elites: { 1: structuredClone(elite) }
  }));
  const modules = {
    vue: { ...vue, onMounted() {}, onUnmounted() {} }, 'vue/server-renderer': renderer,
    vitepress: { useRouter: () => ({}) },
    '../../../../shared/challenge-quotas.mjs': quotas,
    '../../../../shared/challenge-recommendations.mjs': recommendations,
    '../../data/legend-challenges.json': { bosses },
    '../../data/legend-capture-challenges.json': { bosses: { 720: chroma }, catchRate: 0.1 },
    '../../data/league-challenges.json': { leagues: [] },
    '../../data/mega-raid-challenges.json': { bosses: [raid] },
    '../../data/chapter-mega-raids.json': { bosses: [{ foeId: 901 }] },
    '../../data/meta.json': { types: {} }, '../../data/pokedex-full.json': { list: [] },
    '../utils/pageContext': { challengeRegion: vue.ref('all') },
    '../utils/i18n': { useLocale: () => ({ isEn, t, tf, regionName: identity, pokeName: String }) },
    '../utils/domainI18n': { useDomainI18n: () => ({ trCostText: identity, trMove: identity, trTerm: identity }) },
    '../utils/legendChallengeMeta': { R5_MILESTONE_MEGA_IDS: new Set(), GEM_PRICES: [100, 170, 340, 1000, 5000], GEM_FUSE: 3, GEM_FUSE_TOP: 2 },
    '../utils/quickDex': {}, '../utils/sprite': { pokemonSpriteUrl: String },
    './TeamAvatarStrip.vue': {
      props: ['ids', 'captions'],
      render() { return vue.h('span', { 'data-order': this.ids.join(',') }, this.captions?.join('/')); }
    }
  };
  let clipboard;
  function load(factory) {
    const module = { exports: {} };
    factory(module, name => {
      assert.ok(Object.hasOwn(modules, name), `Unexpected import: ${name}`);
      return modules[name];
    }, { clipboard: { writeText: text => { clipboard = text; } } }, () => {}, {
      location: new URL('https://example.org/guide/legendary-challenges'),
      history: { state: null, replaceState() {} }
    });
    return module.exports;
  }
  const scope = vue.effectScope();
  ctx.after(() => scope.stop());
  const state = scope.run(() => load(setupModule).default.setup({}, { expose() {} }));
  const { ssrRender } = load(renderModule);
  const html = () => renderer.renderToString(vue.createSSRApp({ setup: () => state, ssrRender }));
  const vm = vue.proxyRefs(state);
  vm.selectDifficulty('0');
  return { vm, html, copied: () => clipboard };
}

function order(vm) {
  return vm.resolvedSquads.map(row => [row.squad.ids[0], row.activeVariant.variantIdx]);
}

test('repeat raid translates actual rank, gem, shiny Dex and taste requirements', () => {
  const source = readFileSync(new URL('../docs/.vitepress/theme/utils/domainI18n.ts', import.meta.url), 'utf8');
  const dictionary = JSON.parse(readFileSync(new URL('../docs/.vitepress/data/en-dict.json', import.meta.url)));
  const isEn = vue.ref(true);
  const module = { exports: {} };
  compile(source)(module, name => {
    if (name === '../../data/en-dict.json') return dictionary;
    if (name === './i18n') return { useLocale: () => ({ isEn, t: (zh, en) => isEn.value ? en : zh }) };
    throw new Error('Unexpected translation dependency: ' + name);
  });
  const { trCostText } = module.exports.useDomainI18n();
  const data = JSON.parse(readFileSync(new URL('../docs/.vitepress/data/mega-raid-challenges.json', import.meta.url)));
  const squads = data.bosses.find(b => b.foeId === 73821).elites[1].squads;
  for (const v of squads.flatMap(s => s.variants)) {
    for (const text of [v.costSummary, ...v.monBuilds.map(m => m.lbl)]) {
      assert.doesNotMatch(trCostText(text), /\p{Script=Han}/u, text);
    }
  }
  const summary = '共 7 阶/8 颗宝石(含传说1阶)';
  assert.equal(trCostText(summary), '7 ranks / 8 gems (1 Legendary rank)');
  assert.equal(trCostText('共 6 阶/6 颗宝石(0传说阶)'), '6 ranks / 6 gems (0 Legendary ranks)');
  isEn.value = false;
  assert.equal(trCostText(summary), summary);
});

test('repeat raid evidence follows the live build in both languages, never Elite II or Shiny', async ctx => {
  const data = JSON.parse(readFileSync(new URL('../docs/.vitepress/data/mega-raid-challenges.json', import.meta.url)));
  const raid = data.bosses.find(b => b.foeId === 73821);
  const {vm, html} = view(ctx, sample(), sample(), sample(), raid);
  vm.mode = 'mega-raid';
  vm.selectedMegaRaidId = 73821;
  vm.megaRaidDiff = '1';
  await vue.nextTick();
  assert.equal(vm.repeatRaid.minRate, 80);
  assert.equal(vm.resolvedSquads.length,raid.elites[1].squads.length);
  assert.equal(vm.resolvedSquads.flatMap(r=>r.eligibleVariants).length,raid.elites[1].squads.flatMap(s=>s.variants).length);
  const zh = await html();
  assert.match(zh, /80%通关率 · 重复挑战/);
  assert.match(zh, /95% 置信区间/);
  assert.match(zh, /1% 概率捕获/);
  const union=raid.elites[1].repeat.union;
  assert(zh.includes('阵容来源：共 '+union.combined.teams+' 队、'+union.combined.variants+' 套配置'));
  assert(zh.includes('常规算法 '+union.regular.teams+' 队，核心偏好算法 '+union.preferred.teams+' 队'));
  assert(zh.includes('两边重叠 '+union.shared+' 队，去重后 '+union.dual.teams+' 队'));
  assert.equal(vm.featuredBuild.costScore, raid.elites[1].minCostScore);
  assert.equal(vm.qualifiedBuild({winRate: 99}), false);
  assert.equal(vm.qualifiedBuild({winRate: 80, evidence:{n:10000,wins:8000,ci95:[79.2,80.8]}}), false);
  for (const miss of raid.elites[1].repeat.misses) assert(zh.includes(miss.label));
  for (const squad of raid.elites[1].squads) {
    for (const v of squad.variants) {
      vm.selectVariant(squad.compKey, v.variantIdx);
      await vue.nextTick();
      const row = vm.resolvedSquads.find(r => r.squad.compKey === squad.compKey);
      assert.deepEqual([...row.squad.ids], v.orderIds ?? squad.ids);
      assert.equal(row.activeVariant.costScore, v.costScore);
      const labels = { regular: '常规算法', preferred: '核心偏好算法', special: '专项搜索' };
      assert.equal(vm.repeatSource(row.activeVariant), v.sources.map(k => labels[k]).join(' / '));
      assert.deepEqual(row.activeVariant.monBuilds, v.monBuilds);
      assert.deepEqual(row.activeVariant.evidence, v.evidence);
      assert(vm.repeatEvidence(row.activeVariant).includes((100*v.evidence.n/v.evidence.wins).toFixed(1)));
    }
  }
  vm.isEn = true;
  const en = await html();
  assert.match(en, /80% clear rate · Repeat battles/);
  assert(en.includes('Team sources: '+union.combined.teams+' teams, '+union.combined.variants+' builds'));
  assert(en.includes('Core preference: '+union.preferred.teams+' teams.'));
  assert.equal(vm.repeatSource({sources:['regular','preferred','special']}), 'Standard search / Core preference / Targeted search');
  assert.match(en, /95% CI/);
  for (const diff of ['2','3','4','5','chroma']) {
    vm.megaRaidDiff = diff;
    await vue.nextTick();
    assert.equal(vm.repeatRaid, undefined);
    assert.equal(vm.repeatSource({sources:['preferred']}), '');
  }
});

test('uses one qualifying variant for ranking and display; bilingual SSR follows selection', async ctx => {
  const { vm, html } = view(ctx);
  await vue.nextTick();
  assert.deepEqual(order(vm), [[1, 1], [2, 1], [3, 1]]);
  assert.equal(vm.featuredBuild.winRate, 80);
  assert.equal(vm.resolvedSquads[0].eligibleVariants.length, 3);
  assert.match(await html(), /首捕推荐.*最低成本.*稳定通关.*快速通关/s);
  vm.recommendationMode = 'stable';
  assert.deepEqual(order(vm), [[2, 2], [1, 2], [3, 1]]);
  assert.equal(vm.featuredLabel, '稳定通关');
  vm.recommendationMode = 'fast';
  vm.isEn = true;
  await vue.nextTick();
  assert.deepEqual(order(vm), [[3, 1], [1, 3], [2, 2]]);
  assert.equal(vm.featuredBuild.winRate, 95);
  assert.equal(vm.featuredLabel, 'Fast clear');
  assert.match(await html(), /Lowest cost.*Reliable clear.*aria-pressed="true"[^>]*>Fast clear/s);
});

test('rare gems display the same conversion and counter cost as the measured variant', async ctx => {
  const build = variant(1, 34000, 85, 16.1);
  build.rankMaterials = { counts: [0, 0, 10, 0, 0], fusedCommon: 90, counterValue: 3400 };
  const { vm } = view(ctx, { top10: [], squads: [squad(1, build)] });
  await vue.nextTick();
  assert.match(vm.resolvedSquads[0].materialText, /稀有 ×10.*3 合 1.*普通 ×90.*3400 碎片/);
  vm.isEn = true;
  await vue.nextTick();
  assert.match(vm.resolvedSquads[0].materialText, /90 Common at 3:1/);
});

test('manual changes keep the recommendation on its own tier and copy the displayed build', async ctx => {
  const { vm, html, copied } = view(ctx);
  vm.recommendationMode = 'stable';
  await vue.nextTick();
  const key = vm.resolvedSquads[0].squad.compKey;
  assert.match(vm.resolvedSquads[0].materialText, /普通 ×2/);
  vm.selectVariant(key, 1);
  const { squad, activeVariant: v, materialText } = vm.resolvedSquads[0];
  assert.equal(squad.compKey, key);
  assert.match(materialText, /普通 ×1/);
  assert.equal(vm.featuredBuild.variantIdx, 2);
  const rendered = await html();
  assert.match(rendered, /class="vb-cost" data-v-challenge-test>稳定通关</);
  assert.doesNotMatch(rendered, /class="[^"]*pc-badge-purple[^"]*" data-v-challenge-test>稳定通关</);
  await vm.copyBuild(key, squad.ids, squad.namesZh, v.monBuilds, v.costSummary, v.winRate, v.avgTurns);
  assert.match(copied(), /cost20.*94%.*1 回合.*2\(v1\)/);
  vm.recommendationMode = 'fast';
  await vue.nextTick();
  assert.deepEqual(order(vm), [[3, 1], [1, 3], [2, 2]]);
  assert.equal(vm.copiedKey, '');
});

test('box and quick filters clear overrides; fast falls back to stable below 95%', async ctx => {
  const { vm } = view(ctx);
  vm.recommendationMode = 'fast';
  await vue.nextTick();
  const key = vm.resolvedSquads[1].squad.compKey;
  vm.selectVariant(key, 1);
  vm.toggleMemberConstraint(2, 'noShiny');
  await vue.nextTick();
  assert.deepEqual(order(vm), [[3, 1], [1, 3], [2, 1]]);
  vm.selectVariant(key, 2);
  vm.onlyZeroShiny = true;
  await vue.nextTick();
  assert.deepEqual(order(vm), [[2, 1], [1, 1]]);
  assert.equal(vm.featuredLabel, '稳定通关');
  vm.clearAllFilters();
  await vue.nextTick();
  vm.selectVariant(key, 1);
  vm.selectBoss(150);
  await vue.nextTick();
  assert.deepEqual(order(vm), [[3, 1], [1, 3], [2, 2]]);
});

test('one Normal card displays, filters and copies each actual order from the worker', async ctx => {
  const { prepareLegendCandidates, finalizeEntry, finishBucket } = await import('./prune-worker.mjs');
  const task = { elite: 0, spec: { zoneId: 720, foeId: 720, chroma: 0 } };
  const { metasFor } = prepareLegendCandidates(task);
  const roster = [248, 461, 553, 560, 625, 430];
  const orders = [roster, roster.toReversed(), [...roster.slice(1), roster[0]]];
  const entries = orders.map((ids, i) => {
    const wins = [100, 100, 95][i];
    const builds = ids.map((_, slot) => ({ s: 0, t: slot ? 0 : i, r: slot ? 0 : i }));
    return finalizeEntry(ids, metasFor(ids), builds, {
      wins, winRate: wins, avgTurns: [12, 6, 3][i], avgKo: 0, avgSteps: 24, bossHp: 100
    });
  });
  const { bucket } = finishBucket(task, new Map(entries.entries()), 80, quotas.QUOTA_KEYS);
  assert.equal(bucket.searchBattles, 0);
  assert.equal(bucket.top10.length, 1);
  const { vm, html, copied } = view(ctx, JSON.parse(JSON.stringify(bucket)));
  for (const [i, mode] of ['cost', 'stable', 'fast'].entries()) {
    vm.recommendationMode = mode;
    await vue.nextTick();
    assert.equal(vm.resolvedSquads.length, 1);
    const { squad, activeVariant: v, materialText } = vm.resolvedSquads[0];
    const entry = entries[i];
    assert.deepEqual(squad.ids, entry.ids);
    assert.deepEqual(squad.namesZh, entry.namesZh);
    assert.deepEqual(v.monBuilds, entry.monBuilds);
    assert.equal(vm.featuredBuild, v);
    assert.equal(v.avgTurns, entry.avgTurns);
    assert.equal(v.winRate, entry.winRate);
    assert.ok(materialText.includes(['无需进阶宝石', '×1', '×3'][i]));
    assert.ok((await html()).includes(`data-order="${entry.ids.join(',')}"`));
    await vm.copyBuild(squad.compKey, squad.ids, squad.namesZh, v.monBuilds, v.costSummary, v.winRate, v.avgTurns);
    assert.ok(copied().endsWith(entry.ids.map((id, j) => `${id}(${entry.monBuilds[j].lbl})`).join(' / ')));
  }
  assert.deepEqual(vm.bucketMembers.filter(m => m.everTaste).map(m => m.id).sort(), [430, 461]);
  vm.onlyZeroShiny = true;
  vm.toggleMemberConstraint(461, 'noTaste');
  await vue.nextTick();
  assert.deepEqual(vm.resolvedSquads[0].squad.ids, orders[1]);
  vm.selectVariant(vm.resolvedSquads[0].squad.compKey, 1);
  assert.deepEqual(vm.resolvedSquads[0].squad.ids, orders[0]);
});

test('elite and shiny keep their original sort and have no selector', async ctx => {
  const { vm, html } = view(ctx);
  vm.recommendationMode = 'fast';
  for (const diff of ['1', 'chroma']) {
    vm.selectDifficulty(diff);
    await vue.nextTick();
    assert.deepEqual(order(vm), [[1, 1], [2, 1], [3, 1]]);
    assert.equal(vm.resolvedSquads[0].eligibleVariants.length, diff === '1' ? 4 : 3);
    assert.equal(vm.featuredBuild, vm.lowestVerified);
    assert.doesNotMatch(await html(), /lc-recommendation/);
  }
});

test('legacy top10 groups tiers, excludes sub-80 builds and does not price missing costs at zero', async ctx => {
  const team = (id, cost, rate) => ({ ...squad(id), ...variant(1, cost, rate, 5) });
  const { vm } = view(ctx, { top10: [team(1, undefined, 100), team(2, 4, 80), team(2, 6, 95), team(3, 0, 79)] });
  await vue.nextTick();
  assert.deepEqual(order(vm), [[2, 1], [1, 1]]);
  vm.recommendationMode = 'stable';
  assert.deepEqual(order(vm), [[1, 1], [2, 2]]);
});

test('all six groups reserve the fastest team and refill after member exclusions', async ctx => {
  const squads = Array.from({ length: 12 }, (_, i) => squad(i + 1, variant(1, i, 96, 12 - i)));
  const quotaGroups = quotas.quotaGroups(squads);
  const { vm } = view(ctx, { top10: [], squads, quotaGroups });
  await vue.nextTick();
  vm.recommendationMode = 'fast';
  assert.equal(quotas.QUOTA_KEYS.length, 6);
  for (const key of quotas.QUOTA_KEYS) {
    vm.clearAllFilters();
    vm.onlyZeroRank = key.includes('Rank');
    vm.onlyZeroTaste = key.includes('Taste');
    vm.onlyZeroShiny = key.includes('Shiny');
    await vue.nextTick();
    assert.equal(quotas.quotaKeyFor(vm.activeQuickFilters), key);
    assert.equal(vm.resolvedSquads.length, 10);
    assert.deepEqual(order(vm).map(([id]) => id), [12, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    assert.equal(vm.lowestVerified.costScore, 0);
    vm.toggleMemberConstraint(12, 'missing');
    assert.deepEqual(order(vm).map(([id]) => id), [11, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    assert.equal(vm.filterStats.zeroShiny, 10);
    assert.equal(vm.featuredBuild.avgTurns, 2);
    assert.deepEqual(quotas.quotaGroups(squads), quotaGroups);
  }
  vm.onlyZeroRank = vm.onlyZeroShiny = vm.onlyZeroTaste = true;
  assert.equal(vm.resolvedSquads.length, 10);
  assert.equal(vm.featuredBuild.avgTurns, 2);
});

test('filtered peak follows all eligible builds, never the manually selected tier', async ctx => {
  const a = squad(1, variant(1, 10, 81, 9), variant(2, 20, 98, 7), variant(3, 30, 100, 6, 1));
  const { vm } = view(ctx, { squads: [a], top10: [] });
  await vue.nextTick();
  assert.equal(vm.bestWinRate, 100);
  vm.onlyZeroShiny = true;
  await vue.nextTick();
  assert.equal(vm.bestWinRate, 98);
  assert.equal(vm.featuredBuild.winRate, 81);
  vm.selectVariant(a.compKey, 2);
  assert.equal(vm.bestWinRate, 98);
  vm.selectVariant(a.compKey, 1);
  assert.equal(vm.bestWinRate, 98);
  vm.toggleMemberConstraint(1, 'missing');
  assert.equal(vm.bestWinRate, 0);
  assert.equal(vm.resolvedSquads.length, 0);
});

test('the ten displayed teams retain each reachable cost target and the best available peak', () => {
  const pool = Array.from({ length: 10 }, (_, i) => squad(i + 1, variant(1, i, 2, 40)));
  for (const rate of recommendations.WIN_RATE_TARGETS) pool.push(squad(100 + rate, variant(1, rate, rate, 30)));
  pool.push(squad(201, variant(1, 101, 100, 10)), squad(202, variant(1, 102, 95, 5)));
  const ids = entries => quotas.selectQuotaSquads(entries, { normal: false }).map(s => s.ids[0]);
  const selected = ids(pool);
  assert.deepEqual(selected, ids([...pool].reverse()));
  assert.equal(new Set(selected).size, 10);
  for (const id of [1, 120, 150, 180, 190, 195, 200, 201]) assert.ok(selected.includes(id));
  assert.ok(!selected.includes(202));
  const partial = pool.filter(s => s.variants[0].winRate < 95);
  partial.push(squad(203, variant(1, 120, 94, 10)));
  assert.ok(ids(partial).includes(203));
});

test('a new perfect team does not displace cheaper intermediate wins when slots remain', () => {
  const pool = Array.from({ length: 10 }, (_, i) => squad(i + 1, variant(1, i + 1, 2, 35)));
  pool.push(
    squad(11, variant(1, 11, 50, 30), variant(2, 15, 95, 26)),
    squad(12, variant(1, 12, 77, 28), variant(2, 16, 97, 25)),
    squad(13, variant(1, 13, 76, 28), variant(2, 17, 96, 25)),
    squad(14, variant(1, 18, 100, 25)),
    squad(15, variant(1, 19, 100, 22))
  );
  const selected = quotas.selectQuotaSquads(pool);
  assert.equal(selected.length, 10);
  assert.deepEqual(selected.map(s => s.ids[0]).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 11, 12, 14, 15]);
  assert.deepEqual(quotas.selectQuotaSquads(pool.toReversed()), selected);
});

// The pilot is supplied explicitly so the default suite never reads local or production data.
if (process.env.CHALLENGE_VIEW_PILOT) {
  test('all seven pilot matchups retain reachable costs and peaks in filtered team cards', async ctx => {
    const { buckets } = JSON.parse(readFileSync(process.env.CHALLENGE_VIEW_PILOT, 'utf8'));
    const totals = { groups: 0, targets: 0, normalModes: 0 };
    assert.equal(Object.keys(buckets).length, 7);
    for (const [name, bucket] of Object.entries(buckets)) {
      const normal = name.startsWith('normal:');
      const elite = name.startsWith('elite:');
      const floor = elite ? 2 : 80;
      const { vm } = view(ctx, normal ? bucket : sample(), elite ? bucket : sample(), !normal && !elite ? bucket : sample());
      await vue.nextTick();
      if (!normal) vm.selectDifficulty(elite ? '1' : 'chroma');
      await vue.nextTick();
      for (const key of quotas.QUOTA_KEYS) {
        vm.clearAllFilters();
        vm.onlyZeroRank = key.includes('Rank');
        vm.onlyZeroTaste = key.includes('Taste');
        vm.onlyZeroShiny = key.includes('Shiny');
        await vue.nextTick();
        const match = v => v.winRate >= floor && quotas.matchesQuota(key, v);
        const all = bucket.squads.flatMap(s => s.variants.filter(match));
        const distinct = new Set(bucket.squads.filter(s => s.variants.some(match)).map(s => [...s.ids].sort().join(',')));
        const label = `${name} ${key}`;
        const rows = vm.resolvedSquads;
        assert.equal(rows.length, Math.min(distinct.size, quotas.QUOTA_LIMIT), label);
        if (!all.length) continue;
        totals.groups++;
        const cards = rows.flatMap(r => r.eligibleVariants);
        assert.ok(cards.every(match), label);
        assert.equal(vm.bestWinRate, Math.max(...all.map(v => v.winRate)), label);
        assert.equal(Math.max(...cards.map(v => v.winRate)), vm.bestWinRate, label);
        const min = (vs, t) => Math.min(...vs.filter(v => v.winRate >= t).map(v => v.costScore));
        assert.equal(min(cards, floor), min(all, floor), label);
        for (const t of recommendations.WIN_RATE_TARGETS) {
          if (t < floor || !Number.isFinite(min(all, t))) continue;
          assert.equal(min(cards, t), min(all, t), `${label} >=${t}`);
          totals.targets++;
        }
        if (normal) for (const mode of ['stable', 'fast']) {
          vm.recommendationMode = mode;
          await vue.nextTick();
          const best = all.toSorted((a, b) => recommendations.compareRecommendation(a, b, mode))[0];
          assert.equal(recommendations.compareRecommendation(vm.featuredBuild, best, mode), 0, `${label} ${mode}`);
          totals.normalModes++;
        }
      }
    }
    ctx.diagnostic(JSON.stringify(totals));
  });
  test('normal:720 pilot ranks actual saved builds', async ctx => {
    const pilot = JSON.parse(readFileSync(process.env.CHALLENGE_VIEW_PILOT, 'utf8'));
    const bucket = pilot.buckets['normal:720'];
    const historyFirst = pilot.review?.version === '2.3';
    const quickest = historyFirst ? [1259562, 100, 4.2] : [348788, 100, 4.6];
    const { vm } = view(ctx, bucket);
    await vue.nextTick();
    for (const mode of ['cost', 'stable', 'fast']) {
      vm.recommendationMode = mode;
      await vue.nextTick();
      assert.equal(vm.resolvedSquads.length, historyFirst ? 40 : pilot.review ? 38 : 34);
      const { costScore, winRate, avgTurns } = vm.featuredBuild;
      assert.deepEqual([costScore, winRate, avgTurns], mode === 'cost' ? [20800, 86, 13.3] : quickest);
      for (const row of vm.resolvedSquads) {
        const variants = bucket.squads.find(s => s.compKey === row.squad.compKey).variants;
        const best = variants.filter(v => v.winRate >= 80).sort((a, b) => recommendations.compareRecommendation(a, b, mode))[0];
        assert.equal(row.activeVariant.variantIdx, best.variantIdx);
      }
    }
    if (pilot.review) {
      vm.onlyZeroRank = true;
      vm.recommendationMode = 'cost';
      await vue.nextTick();
      assert.equal(vm.featuredBuild.costScore, 54754);
      const key = '248,461,491,675,717,72481';
      const team = () => vm.resolvedSquads.find(row => row.squad.compKey === key);
      const tier = team().eligibleVariants.find(v => v.costScore === 55074);
      assert.ok(tier);
      vm.selectVariant(key, tier.variantIdx);
      await vue.nextTick();
      const { squad, activeVariant: v } = team();
      assert.deepEqual(squad.ids, [717, 491, 72481, 248, 675, 461]);
      assert.ok(v.monBuilds.every(m => m.r === 0));
      assert.deepEqual([v.costScore, v.winRate, v.avgTurns], [55074, 85, 10.3]);
    }
  });
}
