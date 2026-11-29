import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, '..');
const DATA_ROOT = path.resolve(SITE_ROOT, '..', 'data');
const OUT_DATA_DIR = path.join(SITE_ROOT, 'docs', '.vitepress', 'data');
const OUT_REF_DIR = path.join(SITE_ROOT, 'docs', 'reference');

fs.mkdirSync(OUT_DATA_DIR, { recursive: true });
fs.mkdirSync(OUT_REF_DIR, { recursive: true });

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(DATA_ROOT, relPath), 'utf8'));
}

function writeJson(filename, data) {
  const dest = path.join(OUT_DATA_DIR, filename);
  fs.writeFileSync(dest, JSON.stringify(data), 'utf8');
  const kb = (fs.statSync(dest).size / 1024).toFixed(1);
  console.log(`  ✓ ${filename} (${kb} KB)`);
}

console.log('同步攻略数据到 VitePress...');

const meta = readJson('meta.json');
const typesRaw = readJson('raw/types.json');
const typeMap = {};
for (const [k, v] of Object.entries(typesRaw.types || {})) {
  typeMap[k] = { key: k, zh: v.zh, color: v.color };
}

function cleanFormName(name) {
  if (!name) return '';
  return name.replace(/（([^（）]+)）（\1）/g, '（$1）');
}

const pokedexRaw = readJson('raw/pokedex.json');
const pokemonIndex = {};
for (const p of pokedexRaw) {
  const fullName =
    p.formZh && !p.nameZh.includes(p.formZh)
      ? `${p.nameZh}（${p.formZh}）`
      : p.nameZh;
  pokemonIndex[p.id] = {
    id: p.id,
    num: p.num,
    nameZh: cleanFormName(fullName),
    baseNameZh: p.nameZh,
    formZh: p.formZh || null,
    types: p.types || [],
    typesZh: p.typesZh || [],
    bst: p.bst || 0,
    legendary: Boolean(p.legendary),
    mythical: Boolean(p.mythical)
  };
}

writeJson('meta.json', {
  gameVersion: meta.gameVersion,
  build: meta.build,
  extractedAt: meta.extractedAt,
  syncedAt: new Date().toISOString(),
  types: typeMap
});

writeJson('pokemon-index.json', pokemonIndex);

// 栏目 1A：五地区联盟不切队 Top 10
const leaguesRaw = readJson('rankings/leagues_top10.json');
writeJson('leagues.json', {
  gameVersion: leaguesRaw.gameVersion,
  build: leaguesRaw.build,
  baseline: leaguesRaw.baseline,
  leagues: leaguesRaw.leagues
});

// 栏目 1B：全五地区 84 章 × 御三家 × 化石 × 高门槛开关开荒数据（字典表 + 分支哈希去重压缩）
const chaptersPath = path.join(DATA_ROOT, 'rankings', 'chapters_guide.json');
if (fs.existsSync(chaptersPath)) {
  const chRaw = JSON.parse(fs.readFileSync(chaptersPath, 'utf8'));
  const sourceDict = [];
  const sourceIdxMap = new Map();
  const internSource = (s) => {
    const clean = cleanFormName(s || '');
    if (sourceIdxMap.has(clean)) return sourceIdxMap.get(clean);
    const idx = sourceDict.length;
    sourceDict.push(clean);
    sourceIdxMap.set(clean, idx);
    return idx;
  };

  const serializeTeam = (t) => ({
    rank: t.rank,
    displayRank: t.displayRank,
    isTied: Boolean(t.isTied),
    ...(t.isLeagueDefault ? { isLeagueDefault: true, leagueChapterCount: t.leagueChapterCount } : {}),
    level: t.level,
    levels: t.levels,
    totalXp: t.totalXp,
    ids: t.ids,
    srcIdx: (t.sources || []).map(internSource),
    winRate: t.winRate,
    ...(t.lv100WinRate != null ? { lv100WinRate: t.lv100WinRate } : {}),
    avgTurns: t.avgTurns,
    easePenalty: t.easePenalty ?? 0,
    hasSeasonOrWeather: Boolean(t.hasSeasonOrWeather),
    isEasyObtain: Boolean(t.isEasyObtain),
    ...(t.restrictedTags?.length ? { restrictedTags: t.restrictedTags } : {}),
    ...(t.diff
      ? {
          diff: {
            k: t.diff.keptCount,
            c: t.diff.changedCount,
            f: Boolean(t.diff.isFirstChapter),
            s: t.diff.slotStatus,
            a: t.diff.addedNames,
            r: t.diff.removedNames
          }
        }
      : {})
  });

  const slimChapters = (chRaw.chapters || []).map((ch) => {
    const branchPool = [];
    const branchRef = {};
    const hashMap = new Map();

    for (const [bKey, bData] of Object.entries(ch.branches || {})) {
      const cleaned = {
        leaderZh: bData.leaderZh,
        leaderType: bData.leaderType,
        chapterCap: bData.chapterCap ?? ch.chapterCap,
        enemyMaxLv: bData.enemyMaxLv,
        enemyTeam: (bData.enemyTeam || []).map((f) => ({
          id: f.id,
          nameZh: cleanFormName(f.nameZh),
          level: f.level
        })),
        weaknesses: bData.weaknesses || [],
        legalPoolSize: bData.legalPoolSize,
        recommendedLevel: bData.recommendedLevel,
        minTotalXp: bData.minTotalXp,
        ...(bData.leagueDefaultTeam ? { leagueDefaultTeam: serializeTeam(bData.leagueDefaultTeam) } : {}),
        teams: (bData.teams || []).map(serializeTeam)
      };
      const sig = JSON.stringify(cleaned);
      if (hashMap.has(sig)) {
        branchRef[bKey] = hashMap.get(sig);
      } else {
        const idx = branchPool.length;
        branchPool.push(cleaned);
        hashMap.set(sig, idx);
        branchRef[bKey] = idx;
      }
    }

    return {
      chapterNo: ch.chapterNo,
      chapterCap: ch.chapterCap,
      region: ch.region,
      regionZh: ch.regionZh,
      nameZh: ch.nameZh,
      routeSummaryZh: ch.routeSummaryZh,
      isLeague: ch.isLeague,
      isPostLeague: ch.isPostLeague,
      badgeZh: ch.badgeZh,
      branchPool,
      branchRef
    };
  });

  writeJson('chapters.json', {
    generatedAt: chRaw.generatedAt,
    refinedAt: chRaw.refinedAt,
    gameVersion: chRaw.gameVersion,
    build: chRaw.build,
    rankingRule: chRaw.rankingRule,
    totalChapters: chRaw.totalChapters,
    regionMeta: chRaw.regionMeta || {},
    sourceDict,
    chapters: slimChapters
  });
}

// 栏目 2：刷钱与刷经验
const farmingPath = path.join(DATA_ROOT, 'rankings', 'farming_guide.json');
if (fs.existsSync(farmingPath)) {
  writeJson('farming.json', JSON.parse(fs.readFileSync(farmingPath, 'utf8')));
}

// 栏目 4：培育异色与进阶优先级
const priorityPath = path.join(DATA_ROOT, 'rankings', 'priority_guide.json');
if (fs.existsSync(priorityPath)) {
  writeJson('priority.json', JSON.parse(fs.readFileSync(priorityPath, 'utf8')));
}

// 栏目 5：各属性宝可梦强度一览
const typeTiersPath = path.join(DATA_ROOT, 'rankings', 'type_tiers.json');
if (fs.existsSync(typeTiersPath)) {
  writeJson('type-tiers.json', JSON.parse(fs.readFileSync(typeTiersPath, 'utf8')));
}

// 栏目 3A：零传说起步全 60 神兽滚雪球路线
const snowballRaw = readJson('rankings/snowball_plan.json');
const mainSteps = snowballRaw.mainSnowball53.steps.map((s) => ({
  step: s.step,
  wave: s.wave,
  foeId: s.foeId,
  kind: s.kind,
  region: s.region,
  nameZh: s.nameZh,
  prereqs: (s.prereqs || []).map((pid) => ({
    id: pid,
    nameZh: pokemonIndex[pid]?.nameZh || `#${pid}`
  })),
  teamIds: s.teamIds,
  teamNamesZh: s.teamNamesZh,
  winRate: s.winRate,
  avgKo: s.avgKo,
  avgTurns: s.avgTurns,
  bossHp: s.bossHp
}));

const elitePrereqs = snowballRaw.eliteGatedStage.elitePrereqResults.map((e) => ({
  key: e.key,
  label: e.label,
  zid: e.zid,
  elite: e.elite,
  team: e.team,
  teamNamesZh: e.teamNamesZh,
  tiers: e.tiers
}));

const specialSteps = snowballRaw.eliteGatedStage.specialNormalSteps.map((s, idx) => ({
  step: 54 + idx,
  foeId: s.foeId,
  region: s.region,
  nameZh: s.nameZh,
  teamIds: s.teamIds,
  teamNamesZh: s.teamNamesZh,
  winRate: s.winRate,
  avgKo: s.avgKo,
  avgTurns: s.avgTurns
}));

writeJson('snowball.json', {
  gameVersion: snowballRaw.gameVersion,
  build: snowballRaw.build,
  rules: snowballRaw.rules,
  starters: {
    ids: snowballRaw.mainSnowball53.starterNonLegendIds,
    namesZh: snowballRaw.mainSnowball53.starterNonLegendNamesZh,
    minStepWinRate: snowballRaw.mainSnowball53.minStepWinRate
  },
  mainSteps,
  elitePrereqs,
  specialSteps
});

// 栏目 3B：全神兽单 Boss Top 10 速查与单队通刷参考
const legendsProg = readJson('rankings/legends_top10.json');
const legendsGlobal = readJson('rankings/legends_top10_global.json');
const universalRaw = readJson('rankings/universal_team.json');

function slimBoss(b) {
  return {
    key: b.key,
    kind: b.kind || 'zone',
    foeId: b.foeId,
    nameZh: b.nameZh,
    region: b.region,
    regionZh: b.regionZh,
    weather: b.weather || 'clear',
    when: b.when || null,
    progressNote: b.progressNote || '',
    legalPoolSize: b.legalPoolSize || 0,
    bossHp: b.bossHp || 0,
    top10: (b.top10 || []).map((t) => ({
      rank: t.rank,
      ids: t.ids,
      namesZh: t.namesZh,
      winRate: t.winRate,
      avgAlive: t.avgAlive ?? null,
      avgKo: t.avgKo ?? null,
      avgTurns: t.avgTurns
    }))
  };
}

function slimUniversalList(arr) {
  return (arr || []).map((x) => ({
    rank: x.rank,
    ids: x.ids,
    namesZh: x.namesZh,
    bossCount: x.bossCount,
    perfectCount: x.perfectCount,
    minWinRate: x.minWinRate,
    avgWinRate: x.avgWinRate,
    avgKo: x.avgKo,
    avgTurns: x.avgTurns
  }));
}

writeJson('legends-lookup.json', {
  gameVersion: legendsGlobal.gameVersion,
  build: legendsGlobal.build,
  progressionBaseline: legendsProg.baseline,
  globalBaseline: legendsGlobal.baseline,
  progressionBosses: legendsProg.bosses.map(slimBoss),
  globalBosses: legendsGlobal.bosses.map(slimBoss),
  universal: {
    johtoRoamTop5: slimUniversalList(universalRaw.johtoRoamTop5),
    allRoamTop5: slimUniversalList(universalRaw.allRoamTop5),
    allRoamNonLegendTop3: slimUniversalList(universalRaw.allRoamNonLegendTop3),
    universal60Top5: slimUniversalList(universalRaw.universal60Top5)
  }
});

// 基础参考手册（如站点已人工润色排版则不覆盖）
const refCopies = [
  ['guide/03-传说与幻之宝可梦获取指南.md', 'legendary-obtaining.md'],
  ['guide/04-进化条件与特殊形态大全.md', 'evolutions.md']
];

for (const [srcRel, dstName] of refCopies) {
  const srcPath = path.join(DATA_ROOT, srcRel);
  const dstPath = path.join(OUT_REF_DIR, dstName);
  if (fs.existsSync(srcPath) && !fs.existsSync(dstPath)) {
    const content = fs.readFileSync(srcPath, 'utf8');
    fs.writeFileSync(dstPath, content, 'utf8');
    console.log(`  ✓ reference/${dstName}`);
  }
}

console.log('同步完成。');
