import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEngine } from '../../sim/core/engine.mjs';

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
  if (data && typeof data === 'object' && !Array.isArray(data) && typeof meta === 'object') {
    if ('gameVersion' in data && meta.gameVersion) data.gameVersion = meta.gameVersion;
    if ('build' in data && meta.build) data.build = meta.build;
  }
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
const buddyOrdersPath = path.join(OUT_DATA_DIR, 'buddy-orders.json');
const buddyOrdersMap = fs.existsSync(buddyOrdersPath)
  ? JSON.parse(fs.readFileSync(buddyOrdersPath, 'utf8'))
  : {};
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

  const buddyPool = [];
  const buddyIdxMap = new Map();
  const internBuddy = (bKey) => {
    const val = buddyOrdersMap[bKey];
    if (!val) return undefined;
    if (buddyIdxMap.has(bKey)) return buddyIdxMap.get(bKey);
    const idx = buddyPool.length;
    buddyPool.push(val);
    buddyIdxMap.set(bKey, idx);
    return idx;
  };

  const serializeTeam = (t, chapterNo) => {
    const lvArr = t.levels?.length ? t.levels : t.ids.map(() => t.level);
    const bKey = `${chapterNo}|${t.ids.join(',')}|${lvArr.join(',')}`;
    const bIdx = internBuddy(bKey);
    return {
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
    ...(bIdx != null ? { bIdx } : {}),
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
    };
  };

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
        ...(bData.leagueDefaultTeam ? { leagueDefaultTeam: serializeTeam(bData.leagueDefaultTeam, ch.chapterNo) } : {}),
        teams: (bData.teams || []).map((t) => serializeTeam(t, ch.chapterNo))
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
    buddyPool,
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
  prereqs: (s.prereqIds || s.prereqs || []).map((pid) => ({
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

const altSnowballPath = path.join(OUT_DATA_DIR, 'snowball-alt.json');
const altSnowball = fs.existsSync(altSnowballPath)
  ? JSON.parse(fs.readFileSync(altSnowballPath, 'utf8'))
  : null;

const defaultMaxWave = Math.max(0, ...mainSteps.map((s) => s.wave));
const defaultPlan = {
  id: 'with-escavalier',
  label: `含骑士蜗牛（原版 ${defaultMaxWave} 波）`,
  note: '原版起步方案，骑士蜗牛为季节限定；若当前季节抓不到请切到全季节方案。',
  starters: {
    ids: snowballRaw.mainSnowball53.starterNonLegendIds,
    namesZh: snowballRaw.mainSnowball53.starterNonLegendNamesZh,
    minStepWinRate: snowballRaw.mainSnowball53.minStepWinRate
  },
  mainSteps,
  specialSteps
};

const plans = altSnowball ? [altSnowball, defaultPlan] : [defaultPlan];

writeJson('snowball.json', {
  gameVersion: snowballRaw.gameVersion,
  build: snowballRaw.build,
  rules: snowballRaw.rules,
  starters: defaultPlan.starters,
  mainSteps,
  elitePrereqs,
  specialSteps,
  plans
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

// 基础参考手册：内置原始 JSON/法文转译为结构化中文表格（支持地区分组与快捷筛选）
const REGION_ORDER = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova'];
const REGION_ZH_MAP = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众' };
const WEATHER_ZH_MAP = {
  clear: '晴朗',
  sun: '大晴天',
  rain: '下雨',
  storm: '雷暴',
  sand: '沙暴',
  snow: '下雪',
  ash: '火山灰',
  fog: '浓雾',
  breeze: '微风',
  gale: '强风'
};
const ITEM_COND_ZH_MAP = {
  auroraticket: '在对战塔商店兑换诞生之岛船票（需 40 层解锁，1,000 BP）',
  'adamant-orb': '在 Ch.51 / Ch.58 天冠山刷图掉落金刚宝珠（掉落率 5%，需集齐三湖神）',
  'lustrous-orb': '在 Ch.51 / Ch.58 天冠山刷图掉落白玉宝珠（掉落率 5%，需集齐三湖神）',
  'griseous-orb': '击败精英 I 阶骑拉帝纳获取白金宝珠（通关必得）',
  'light-stone': '在 Ch.70 古代城刷图掉落光明石（掉落率 5%）',
  'dark-stone': '在 Ch.70 古代城刷图掉落黑暗石（掉落率 5%）',
  'douse-drive': '击败精英 II 阶盖诺赛克特获取水流卡带（通关必得）',
  'shock-drive': '击败精英 III 阶盖诺赛克特获取闪电卡带（通关必得）',
  'burn-drive': '击败精英 I 阶盖诺赛克特获取火焰卡带（通关必得）',
  'chill-drive': '击败精英 IV 阶盖诺赛克特获取冰冻卡带（通关必得）',
  'reveal-glass': '在 Ch.84 14 号道路刷图掉落现形镜（掉落率 10%，需拥有土地云）',
  gracidea: '白天携带谢米前往 Ch.50 花苑花田获取葛拉西蒂亚花（掉落率 100%）'
};
const MOVES_ZH_MAP = {
  overheat: '过热',
  'hydro-pump': '水炮',
  blizzard: '暴风雪',
  'air-slash': '空气斩',
  'leaf-storm': '飞叶风暴',
  'freeze-shock': '冰冻伏特',
  'fusion-bolt': '交错闪电',
  'ice-burn': '极寒冷焰',
  'fusion-flare': '交错火焰'
};
const SEASON_ZH_MAP = { summer: '夏季', autumn: '秋季', winter: '冬季' };
const DRIVE_ZH_MAP = {
  'douse-drive': '水流卡带',
  'shock-drive': '闪电卡带',
  'burn-drive': '火焰卡带',
  'chill-drive': '冰冻卡带'
};
const ROMAN_MAP = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };
const pokeNameById = (id) => pokemonIndex[id]?.nameZh || `#${id}`;

function formatZoneCond(c, regionZh) {
  if (!c) return '-';
  switch (c.kind) {
    case 'type':
      return `收集${regionZh}图鉴全部${typeMap[c.type]?.zh || c.type}系宝可梦`;
    case 'types': {
      const ts = (c.types || []).map((t) => typeMap[t]?.zh || t).join(' / ');
      const range = c.dex ? `#${c.dex[0]}~#${c.dex[1]} ` : '';
      return `收集 ${range}全部${ts}系宝可梦`;
    }
    case 'league':
      return `通关${REGION_ZH_MAP[c.region] || regionZh}联盟`;
    case 'dex':
      return `完成${regionZh}地区图鉴（全图鉴）`;
    case 'owns':
      return `已拥有 ${(c.ids || []).map(pokeNameById).join('、')}`;
    case 'door':
      return '解开对应传说谜题（见第 4 节）';
    case 'item':
      return ITEM_COND_ZH_MAP[c.item] || c.item;
    case 'count':
      return `${regionZh}图鉴收集达到 ${c.need} 种`;
    case 'tally':
      return `在${regionZh}击败 ${c.need.toLocaleString()} 名训练家`;
    case 'elite':
      return `击败精英 ${ROMAN_MAP[c.tier] || c.tier} 阶${pokeNameById(c.zone)}`;
    case 'all':
      return (c.list || []).map((x) => formatZoneCond(x, regionZh)).join('；');
    default:
      return JSON.stringify(c);
  }
}

function buildLegendaryObtainingMd(rawText) {
  const lines = rawText.split(/\r?\n/);
  const byRegion = new Map(REGION_ORDER.map((r) => [r, []]));
  let totalZones = 0;

  for (const line of lines) {
    const m = line.match(
      /^\|\s*(\d+)\s*\|\s*(\w+)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*`(\{.*\})`\s*\|$/
    );
    if (!m) continue;
    const [, num, reg, place, poke, eliteMult, jsonStr] = m;
    const obj = JSON.parse(jsonStr.replace(/\\\|/g, '|'));
    const regZh = REGION_ZH_MAP[reg] || reg;
    const envParts = [];
    if (obj.weather) envParts.push(WEATHER_ZH_MAP[obj.weather] || obj.weather);
    if (obj.when === 'day') envParts.push('白天');
    if (obj.when === 'night') envParts.push('夜晚');
    if (obj.moon === 'full') envParts.push('满月');
    if (obj.moon === 'new') envParts.push('新月');
    const envStr = envParts.length ? envParts.join(' · ') : '无限制';
    const condStr = formatZoneCond(obj.cond, regZh);
    const eliteStr = obj.noElite ? '无精英战' : eliteMult;
    if (!byRegion.has(reg)) byRegion.set(reg, []);
    byRegion.get(reg).push(`| ${num} | ${regZh} | ${place} | ${poke} | ${envStr} | ${condStr} | ${eliteStr} |`);
    totalZones++;
  }

  const eventRows = [];
  let inEvent = false;
  for (const line of lines) {
    if (line.startsWith('## 3. 活动传说 Boss')) {
      inEvent = true;
      continue;
    }
    if (line.startsWith('## 4.')) {
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;
    const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([\d.]+)\s*\|\s*([^|]*?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|$/);
    if (!m) continue;
    const [, poke, coeff, area, types, aura] = m;
    let weatherStr = '无固定天气';
    if (aura && aura.startsWith('{')) {
      const aObj = JSON.parse(aura);
      if (aObj.weather) weatherStr = WEATHER_ZH_MAP[aObj.weather] || aObj.weather;
    }
    eventRows.push(`| ${poke} | ${coeff} | ${area.trim() || '随机野生 / 遥远的孤岛'} | ${types} | ${weatherStr} |`);
  }

  const regionBlocks = [];
  for (const [regKey, rows] of byRegion.entries()) {
    if (!rows.length) continue;
    regionBlocks.push(
      `### ${REGION_ZH_MAP[regKey] || regKey}（${rows.length} 处）`,
      '',
      '| # | 地区 | 地点 | 宝可梦 | 天气 / 时段 | 解锁条件 | 精英强度 |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...rows,
      ''
    );
  }

  return [
    '---',
    'aside: false',
    '---',
    '',
    '# 传说与幻之宝可梦获取指南',
    '',
    '- **梦幻野生出现概率**：`0.0003`（约 1 / 3,333）',
    '- **稀有野生占比**：`3%`',
    '- **传说基础捕获率参数**：`3`',
    '',
    '<TableQuickFilter placeholder="搜索神兽名、地区、地点、天气或解锁条件" :presets="[\'关都\', \'城都\', \'丰缘\', \'神奥\', \'合众\', \'全图鉴\', \'精英\']" />',
    '',
    `## 1. 传说区域（共 ${totalZones} 处）`,
    '',
    ...regionBlocks,
    '## 2. 游走传说宝可梦（共 8 只）',
    '',
    '- **刷新机制**：每次停留 `15 分钟`，基础捕获率 `4%`，出现等级固定 `Lv.100`。',
    '',
    '| 地区 | 解锁前提 | 游走宝可梦 | 伴随天气 |',
    '| --- | --- | --- | --- |',
    '| 城都 | 通关城都联盟 | 雷公 (#243) | 雷暴 |',
    '| 城都 | 通关城都联盟 | 炎帝 (#244) | 大晴天 |',
    '| 城都 | 通关城都联盟 | 水君 (#245) | 下雨 |',
    '| 丰缘 | 通关丰缘联盟 | 拉帝亚斯 (#380) / 拉帝欧斯 (#381) | 微风 |',
    '| 神奥 | 通关神奥联盟 | 艾姆利多 (#481) | 无固定天气 |',
    '| 合众 | 通关合众联盟 | 龙卷云 (#641) | 强风 |',
    '| 合众 | 通关合众联盟 | 雷电云 (#642) | 雷暴 |',
    '',
    `## 3. 活动传说 Boss（共 ${eventRows.length} 只）`,
    '',
    '| 宝可梦 | 战力系数 | 出现区域 | 弱点 / 关联属性 | 场地天气 |',
    '| --- | --- | --- | --- | --- |',
    ...eventRows,
    '',
    '## 4. 传说谜题解法（共 6 处）',
    '',
    '| 目标神兽 | 地区 | 谜题地点 | 解法要求 |',
    '| --- | --- | --- | --- |',
    '| 雷吉洛克 (#377) | 丰缘 | 沙漠遗迹 | 队伍中携带任意格斗系宝可梦 |',
    '| 雷吉斯奇鲁 (#379) | 丰缘 | 古代墓穴 | 队伍中携带任意飞行系宝可梦 |',
    '| 雷吉艾斯 (#378) | 丰缘 | 小岛横穴 | 进入房间后原地等待即可开启 |',
    '| 雷吉奇卡斯 (#486) | 神奥 | 雪峰神殿 | 队伍同时携带雷吉洛克、雷吉艾斯、雷吉斯奇鲁 |',
    '| 凯路迪欧 (#647) | 合众 | 雪花湿地 | 队伍同时携带勾帕路翁、代拉基翁、毕力吉翁 |',
    '| 土地云 (#645) | 合众 | 丰饶之祠 | 队伍同时携带龙卷云、雷电云 |',
    ''
  ].join('\n');
}

function buildEvolutionsMd(rawText) {
  const lines = rawText.split(/\r?\n/);
  const out = ['---', 'aside: false', '---', ''];
  let inForms = false;
  for (let line of lines) {
    if (line === '# 进化条件与特殊形态大全') {
      out.push(
        line,
        '',
        '<TableQuickFilter placeholder="搜索宝可梦、进化道具、条件或特殊形态" :presets="[\'连接线\', \'安抚之铃\', \'之石\', \'携带\', \'形态\', \'卡带\']" />'
      );
      continue;
    }
    if (line.startsWith('## 2. 多形态宝可梦')) {
      inForms = true;
      out.push('## 2. 多形态宝可梦（共 51 种）');
      continue;
    }
    if (line.startsWith('## 3.')) inForms = false;

    line = line
      .replace('等级 1；{"party":223}', '队伍携带铁炮鱼时升级')
      .replace('等级 1；{"party":616}', '队伍携带小嘴蜗时升级')
      .replace('等级 1；{"party":588}', '队伍携带盖盖虫时升级');

    if (inForms && line.startsWith('| ') && !line.startsWith('| 形态ID') && !line.startsWith('| ---')) {
      const parts = line
        .split('|')
        .slice(1, -1)
        .map((s) => s.trim());
      if (parts.length === 5) {
        let [fid, base, formZh, types, condRaw] = parts;
        if (fid === '49307' && formZh === '中毒') formZh = '毒';
        if (fid === '49312' && formZh === '灰色') formZh = '岩石';
        let condZh = '无特殊附加条件';
        const jm = condRaw.match(/^`(\{.*\})`$/);
        if (jm) {
          const o = JSON.parse(jm[1]);
          const segs = [];
          if (o.weather) segs.push(`天气为${o.weather.map((w) => WEATHER_ZH_MAP[w] || w).join('或')}时切换`);
          if (o.season) segs.push(`${SEASON_ZH_MAP[o.season] || o.season}限定形态`);
          if (o.plate) segs.push(`装备${typeMap[o.plate]?.zh || o.plate}属性石板（制裁光砾同步转属性）`);
          if (o.drive)
            segs.push(`装备${DRIVE_ZH_MAP[o.drive] || o.drive}（高科技光炮转为${typeMap[o.techno]?.zh || o.techno}系）`);
          if (o.move) segs.push(`专属招式：${MOVES_ZH_MAP[o.move] || o.move}`);
          if (o.moves) segs.push(`专属招式：${o.moves.map((mv) => MOVES_ZH_MAP[mv] || mv).join('、')}`);
          if (o.evo) segs.push(`升级进化：${o.evo.map((e) => `${pokeNameById(e.to)} (Lv.${e.level})`).join(' / ')}`);
          if (o.egg && !o.evo) segs.push('孵蛋继承形态');
          if (o.stats) {
            const st = o.stats;
            segs.push(
              `种族值 HP ${st.hp} / 攻 ${st.atk} / 防 ${st.def} / 特攻 ${st.spa} / 特防 ${st.spd} / 速 ${st.spe}`
            );
          }
          condZh = segs.length ? segs.join('；') : '独立特殊形态';
        } else if (condRaw === '-') {
          condZh = '东海区域形态（由东海无壳海兔 Lv.30 进化）';
        }
        out.push(`| ${fid} | ${base} | ${formZh} | ${types} | ${condZh} |`);
        continue;
      }
    }
    out.push(line);
  }
  return out.join('\n');
}

const refTransforms = [
  ['guide/03-传说与幻之宝可梦获取指南.md', 'legendary-obtaining.md', buildLegendaryObtainingMd],
  ['guide/04-进化条件与特殊形态大全.md', 'evolutions.md', buildEvolutionsMd]
];

for (const [srcRel, dstName, transform] of refTransforms) {
  const srcPath = path.join(DATA_ROOT, srcRel);
  const dstPath = path.join(OUT_REF_DIR, dstName);
  if (fs.existsSync(srcPath)) {
    const rawContent = fs.readFileSync(srcPath, 'utf8');
    fs.writeFileSync(dstPath, transform(rawContent), 'utf8');
    console.log(`  ✓ reference/${dstName} (已转译中文结构化表格)`);
  }
}

// 完整图鉴大全数据（728 只全收录：分类、地区、精确捕获率、进化链、形态、神兽获取、原版引擎真实出没、高威力招式）
{
  const evosRaw = readJson('raw/evolutions.json');
  const lzRaw = readJson('raw/legend_zones.json');
  const storyRaw = readJson('raw/story.json');
  const movesRaw = readJson('raw/moves.json');
  const i18nRaw = readJson('raw/i18n_zh_hans.json');
  const cfgRaw = readJson('raw/config.json');

  const dict = i18nRaw.dict || {};
  const tZh = (s) => (s && dict[s]) || s || '';

  // 招式字典
  const moveMap = {};
  for (const m of Array.isArray(movesRaw) ? movesRaw : Object.values(movesRaw)) {
    if (m?.key) moveMap[m.key] = m;
  }

  // 直接调用原版游戏引擎 g.Adventure.zonePool + 主线定点/赠送/城镇交换，确保与游戏内「此处出没」100% 一致
  const WHEN_ZH = {
    spring: '仅春',
    summer: '仅夏',
    autumn: '仅秋',
    winter: '仅冬',
    rain: '雨天',
    storm: '暴风雨',
    sun: '大晴天',
    snow: '雪天',
    sand: '沙暴',
    fog: '浓雾',
    ash: '火山灰',
    morning: '清晨',
    day: '白天',
    night: '夜晚',
    lowTide: '低潮',
    highTide: '高潮',
    low: '低潮',
    high: '高潮'
  };
  const FOSSIL_MON = {
    'helix-fossil': 138,
    'dome-fossil': 140,
    'old-amber': 142,
    'root-fossil': 345,
    'claw-fossil': 347,
    'skull-fossil': 408,
    'armor-fossil': 410,
    'cover-fossil': 564,
    'plume-fossil': 566
  };
  const eng = await createEngine({ autoUpdate: false });
  const g = eng.g;
  g.Game.load();
  const ST = g.STORY;

  // monId -> [{ label, priority }]（priority 越小越靠前：定点/赠送/无条件野生优先于限时野生）
  const habitatsByMon = new Map();
  const addHabitat = (monId, label, priority = 2) => {
    if (!monId || !label) return;
    if (!habitatsByMon.has(monId)) habitatsByMon.set(monId, new Map());
    const m = habitatsByMon.get(monId);
    if (!m.has(label) || priority < m.get(label)) m.set(label, priority);
  };

  for (let ci = 0; ci < (ST.CHAPTERS || []).length; ci++) {
    const ch = ST.CHAPTERS[ci];
    const chNo = ci + 1;
    const routeSteps = (ch.steps || []).filter((s) => s.kind === 'route');
    let routeIdx = 0;
    for (const st of ch.steps || []) {
      const placeZh = tZh(st.name);
      if (st.kind === 'route') {
        if (st.wild) {
          const Aa = {
            name: st.name,
            bg: st.bg,
            areas: st.areas,
            species: st.species,
            habitat: st.habitat,
            indoor: st.indoor,
            climate: st.climate,
            ch: ci,
            lv: st.lv || ST.routeBand(ci, routeIdx, routeSteps.length)
          };
          const zp = g.Adventure.zonePool(Aa, ci, true) || [];
          for (const row of zp) {
            if (!row?.id) continue;
            const when = Array.isArray(row.when) ? row.when : [];
            const condText = when.length ? `（${when.map((w) => WHEN_ZH[w] || w).join('/')}）` : '';
            addHabitat(row.id, `Ch.${chNo} ${placeZh}${condText}`, when.length ? 3 : 2);
          }
        }
        routeIdx++;
      } else if (st.kind === 'static' && st.id) {
        const conds = [];
        if (st.night) conds.push('夜晚');
        if (st.needs === 'soul' && st.needN) conds.push(`需刷神奥幽灵系收集 ${st.needN} 个灵魂，单次掉落率 20%`);
        else if (st.needs === 'axew-fang' && st.needN) conds.push(`需在 Ch.73 吹寄洞穴收集 ${st.needN} 个牙牙之牙，单次掉落率 10%`);
        const suffix = conds.length ? `·${conds.join('，')}` : '';
        addHabitat(st.id, `Ch.${chNo} ${placeZh}（定点${suffix}）`, 0);
        if (st.id === 442) {
          addHabitat(442, 'Ch.52 209号道路（完成花岩怪任务后夜晚 1%）', 1);
        }
      } else if (st.kind === 'egg' && st.id) {
        addHabitat(st.id, `Ch.${chNo} ${placeZh}（剧情赠蛋）`, 1);
      }

      // 刷图掉落特殊蛋（玛纳霏 / 燃烧虫）
      if (st.loot) {
        for (const [lk, lv] of Object.entries(st.loot)) {
          if (lk.startsWith('egg:')) {
            const eggMonId = Number(lk.slice(4));
            const isSure = typeof lv === 'object' && Boolean(lv?.sure);
            const pct = Math.round(((typeof lv === 'object' ? lv.p : lv) ?? 1) * 100);
            const rateText = isSure ? '首访必掉' : `掉落率 ${pct}%`;
            const extra = [];
            if (lv?.skies?.includes('sun')) extra.push('大晴天');
            if (lv?.eggs) extra.push(`累计孵蛋 ≥ ${lv.eggs} 颗`);
            if (lv?.badge) extra.push(`需通关${tZh(lv.badge).replace(/冠军|大师/g, '')}联盟`);
            addHabitat(
              eggMonId,
              `Ch.${chNo} ${placeZh}（刷图掉蛋·${rateText}${extra.length ? '，' + extra.join('、') : ''}）`,
              0
            );
          }
        }
      }

      if (st.kind === 'find' && st.item && FOSSIL_MON[st.item]) {
        const revSuffix = chNo === 1 ? '，Ch.7 红莲岛实验室复活' : '';
        addHabitat(FOSSIL_MON[st.item], `Ch.${chNo} ${placeZh}（拾取化石${revSuffix}）`, 1);
      }

      if (st.gift) {
        const ids = [
          ...(st.gift.choices || []),
          ...(st.gift.id ? [st.gift.id] : []),
          ...(st.gift.items || []).map((it) => FOSSIL_MON[it]).filter(Boolean)
        ];
        const baseTag = st.gift.items?.length
          ? (chNo === 2 ? '获取化石，Ch.7 红莲岛实验室复活' : '化石复活')
          : '剧情赠送';
        const badgeNote = st.badge
          ? `，需通关${tZh(st.badge).replace(/冠军|大师/g, '')}联盟`
          : '';
        for (const id of ids) addHabitat(id, `Ch.${chNo} ${placeZh}（${baseTag}${badgeNote}）`, 1);
        if (st.gift.key === 'starter') {
          addHabitat(25, `Ch.${chNo} ${placeZh}（隐藏初始，选御三家时按 Esc 领取）`, 1);
        }
      }

      if (st.byStarter) {
        for (const [sk, sv] of Object.entries(st.byStarter)) {
          if (sk === 'starter' || !sv?.gift) continue;
          const ids = [
            ...(sv.gift.choices || []),
            ...(sv.gift.id ? [sv.gift.id] : [])
          ];
          for (const id of ids) {
            addHabitat(id, `Ch.${chNo} ${placeZh}（按初始宝可梦分支剧情赠送）`, 1);
          }
        }
      }

      if (st.phenom) {
        for (const [wk, pool] of Object.entries(st.phenom)) {
          const wZh = WEATHER_ZH_MAP[wk] || wk;
          for (const idStr of Object.keys(pool || {})) {
            const pid = Number(idStr);
            if (Number.isInteger(pid)) addHabitat(pid, `Ch.${chNo} ${placeZh}（${wZh}现象遭遇）`, 3);
          }
        }
      }
    }
  }

  // 合众道路现象遭遇（摇晃草丛 / 尘土 / 桥上阴影 / 水面波纹）
  const PHENOM_KIND_ZH = {
    grass: '摇晃草丛',
    dust: '洞穴/山路尘土',
    shadow: '桥上阴影',
    ripple: '水面波纹'
  };
  for (const [pk, pInfo] of Object.entries(g.CONFIG?.PHENOMENA?.KINDS || {})) {
    const kindZh = PHENOM_KIND_ZH[pk] || pk;
    for (const idStr of Object.keys(pInfo?.pool || {})) {
      const pid = Number(idStr);
      if (Number.isInteger(pid)) {
        addHabitat(pid, `合众地区道路（现象遭遇·${kindZh}）`, 3);
      }
    }
  }

  // 游戏城代币兑换（多边兽２型、多边兽乙型、沙铃仙人掌、铁哑铃等）
  for (const cas of g.CONFIG?.CASINOS || []) {
    const casZh = tZh(cas.name);
    for (const pr of cas.prizes || []) {
      if (pr?.id) {
        addHabitat(pr.id, `${casZh}（${pr.price} 代币兑换）`, 2);
      }
    }
  }

  // 培育屋生蛋限定（无野生/剧情来源的幼年宝可梦与霏欧纳）
  for (const dm of g.POKEDEX || []) {
    if (dm?.baby && !habitatsByMon.has(dm.id)) {
      addHabitat(dm.id, '培育屋生蛋孵出（携带对应进化型）', 2);
    }
  }
  for (const [parentStr, childId] of Object.entries(g.CONFIG?.PENSION?.LAYS || {})) {
    const parentId = Number(parentStr);
    if (childId && parentId !== childId) {
      addHabitat(childId, `培育屋生蛋孵出（携带 ${pokeNameById(parentId)}）`, 2);
    }
  }

  for (const trades of Object.values(storyRaw.TOWN_TRADES || {})) {
    for (const trItem of Array.isArray(trades) ? trades : []) {
      if (trItem?.get) {
        addHabitat(trItem.get, `城镇 NPC 交换（用 ${pokeNameById(trItem.give)}）`, 1);
      }
    }
  }

  const wildPlacesByMon = new Map();
  for (const [mid, entries] of habitatsByMon.entries()) {
    const sorted = [...entries.entries()]
      .sort((a, b) => a[1] - b[1])
      .map(([lbl]) => lbl);
    wildPlacesByMon.set(mid, sorted);
  }

  // 进化链正反向映射（为刷图掉落进化道具补全掉落概率）
  const DROP_ITEM_NOTE = {
    'deep-sea-tooth': '（Ch.34 弃船刷图掉落，掉落率 10%）',
    'deep-sea-scale': '（Ch.41 海底刷图掉落，掉落率 10%）',
    'prism-scale': '（Ch.40 冰之间刷图掉落，掉落率 10%）'
  };
  const evoFromMap = new Map();
  const evoToMap = new Map();
  const formatEvoCond = (e) => {
    const dropNote = e.item && DROP_ITEM_NOTE[e.item] ? DROP_ITEM_NOTE[e.item] : '';
    if (e.itemNameZh) return `道具：${e.itemNameZh}${dropNote}`;
    if (e.item) return `道具：${tZh(e.item)}${dropNote}`;
    if (e.party) return `队伍携带${pokeNameById(e.party)}时升级`;
    if (e.level) return `Lv.${e.level}`;
    return '特殊条件';
  };
  for (const e of evosRaw.list || []) {
    const cond = formatEvoCond(e);
    if (!evoToMap.has(e.fromId)) evoToMap.set(e.fromId, []);
    evoToMap.get(e.fromId).push({ id: e.toId, nameZh: pokeNameById(e.toId), cond });
    if (!evoFromMap.has(e.toId)) {
      evoFromMap.set(e.toId, { id: e.fromId, nameZh: pokeNameById(e.fromId), cond });
    }
  }

  // 传说区域与游走映射
  const legendInfoMap = new Map();
  const eliteP = lzRaw.ELITE_P || {};
  for (const z of lzRaw.ZONES || []) {
    const regZh = REGION_ZH_MAP[z.region] || z.region;
    const envParts = [];
    if (z.weather) envParts.push(WEATHER_ZH_MAP[z.weather] || z.weather);
    if (z.when === 'day') envParts.push('白天');
    if (z.when === 'night') envParts.push('夜晚');
    if (z.moon === 'full') envParts.push('满月');
    if (z.moon === 'new') envParts.push('新月');
    legendInfoMap.set(z.id, {
      place: `${regZh} · ${tZh(z.zone)}`,
      env: envParts.length ? envParts.join(' · ') : '无特殊限制',
      cond: formatZoneCond(z.cond, regZh),
      elite: z.noElite ? '无精英战' : eliteP[String(z.id)] != null ? String(eliteP[String(z.id)]) : '-'
    });
  }
  if (!legendInfoMap.has(493)) {
    legendInfoMap.set(493, {
      place: '神奥 · 创始之殿（世界 Boss）',
      env: '全服协同挑战（随世界 Boss 轮换开放）',
      cond: '世界 Boss 活动阶段达成捕获条件',
      elite: '无精英战'
    });
  }

  // 计算每组游走传说真实可刷新的章节号（严格按原版 Roaming：联盟前且含室外野生路线）
  const isOutdoorStep = (s, chIdx) =>
    s.indoor != null ? !s.indoor : !(g.DAYTIME?.indoorNode?.({ ...s, ch: chIdx }) ?? /cave|gym/.test(s.bg || ''));
  const formatChRanges = (nums) => {
    if (!nums.length) return '';
    const segs = [];
    let start = nums[0];
    let prev = nums[0];
    for (let i = 1; i < nums.length; i++) {
      if (nums[i] === prev + 1) {
        prev = nums[i];
      } else {
        segs.push(start === prev ? `Ch.${start}` : `Ch.${start}~Ch.${prev}`);
        start = prev = nums[i];
      }
    }
    segs.push(start === prev ? `Ch.${start}` : `Ch.${start}~Ch.${prev}`);
    return segs.join('、');
  };

  const roamingSet = new Set();
  const roamWeather = cfgRaw.ROAMING?.WEATHER || {};
  for (const grp of cfgRaw.ROAMING?.GROUPS || []) {
    const regKey = grp.regions?.[0] || 'johto';
    const regZh = REGION_ZH_MAP[regKey] || regKey;
    const regChs = ST.chaptersOf(regKey) || [];
    const firstLeague = Math.min(...regChs.filter((i) => ST.CHAPTERS[i]?.league));
    const roamChNums = regChs
      .filter(
        (ci) =>
          ci < firstLeague &&
          (ST.CHAPTERS[ci]?.steps || []).some((s) => s.kind === 'route' && s.wild > 0 && isOutdoorStep(s, ci))
      )
      .map((ci) => ci + 1);
    const chRangeText = formatChRanges(roamChNums);
    for (const id of grp.ids || []) {
      roamingSet.add(id);
      if (!legendInfoMap.has(id)) {
        const w = roamWeather[String(id)];
        legendInfoMap.set(id, {
          place: `${regZh}游走 · ${chRangeText}（每 15 分钟换章）`,
          roamChapters: chRangeText,
          env: w ? WEATHER_ZH_MAP[w] || w : '无固定天气',
          cond: `通关${regZh}联盟（仅在联盟前室外路线章刷新）`,
          elite: eliteP[String(id)] != null ? String(eliteP[String(id)]) : '-'
        });
      }
    }
  }

  const getRegionByNum = (num) => {
    if (num <= 151) return 'kanto';
    if (num <= 251) return 'johto';
    if (num <= 386) return 'hoenn';
    if (num <= 493) return 'sinnoh';
    return 'unova';
  };

  const formatFormNote = (p) => {
    if (!p.isForm || !p.formCondition) return null;
    const o = p.formCondition;
    const segs = [];
    if (o.weather) segs.push(`天气为${o.weather.map((w) => WEATHER_ZH_MAP[w] || w).join('或')}时切换`);
    if (o.season) segs.push(`${SEASON_ZH_MAP[o.season] || o.season}限定形态`);
    if (o.plate) segs.push(`装备${typeMap[o.plate]?.zh || o.plate}属性石板`);
    if (o.drive) segs.push(`装备${DRIVE_ZH_MAP[o.drive] || o.drive}（高科技光炮转${typeMap[o.techno]?.zh || o.techno}系）`);
    if (o.move) segs.push(`专属招式：${MOVES_ZH_MAP[o.move] || moveMap[o.move]?.nameZh || o.move}`);
    if (o.moves) segs.push(`专属招式：${o.moves.map((mv) => MOVES_ZH_MAP[mv] || moveMap[mv]?.nameZh || mv).join('、')}`);
    return segs.length ? segs.join('；') : null;
  };

  const CAP_BONUS = cfgRaw.CAPTURE_BONUS ?? 0.6;
  const CAP_MAX = cfgRaw.CAPTURE_MAX ?? 0.6;
  const LEG_RATE = cfgRaw.LEGENDARY_CAPTURE_RATE ?? 3;
  const ROAM_CATCH = cfgRaw.ROAMING?.CATCH ?? 0.04;
  const BLACKLIST_MOVES = new Set(g.CONFIG?.MOVE_BLACKLIST || cfgRaw.MOVE_BLACKLIST || []);

  const fullList = pokedexRaw.map((p) => {
    let formZh = p.formZh || null;
    if (p.id === 49307 && formZh === '中毒') formZh = '毒';
    if (p.id === 49312 && formZh === '灰色') formZh = '岩石';
    let nameZh = formZh && !p.nameZh.includes(formZh) ? `${p.nameZh}（${formZh}）` : p.nameZh;
    if (p.id === 49307) nameZh = '阿尔宙斯（毒）';
    if (p.id === 49312) nameZh = '阿尔宙斯（岩石）';
    if (p.id === 90025) nameZh = '皮卡丘（特别个体）';
    nameZh = cleanFormName(nameZh)
      .replace(/^酋雷姆[（(](暗黑酋雷姆|焰白酋雷姆)[）)]$/, '$1');

    const isRoam = roamingSet.has(p.id);
    const isLegOrMyth = Boolean(p.legendary || p.mythical);
    const cat = p.isUnown
      ? 'unown'
      : p.isForm || p.unique
        ? 'form'
        : p.mythical
          ? 'mythical'
          : p.legendary
            ? 'legendary'
            : 'regular';

    const rawRate = p.captureRate ?? 45;
    let catchPct = Math.round(Math.min(CAP_MAX, (rawRate * CAP_BONUS) / 255) * 10000) / 100;
    let catchKind = 'wild';
    if (isRoam) {
      catchPct = Math.round(ROAM_CATCH * 10000) / 100;
      catchKind = 'roaming';
    } else if (isLegOrMyth) {
      catchPct = Math.round((LEG_RATE / 255) * 10000) / 100;
      catchKind = 'legend';
    }

    const habitats = [...(wildPlacesByMon.get(p.id) || wildPlacesByMon.get(p.num) || [])].slice(0, 3);
    if (catchKind === 'wild' && habitats.length === 0 && evoFromMap.has(p.id)) {
      catchKind = 'evo';
    }

    // 使用原版引擎重算后的真实学习表（learnAll）与真实战斗威力（movePower，含覆写/专属/多段期望，剔除黑名单与 Lv.101 彩蛋技）
    const rawLearnList = g.Game?.DEX?.[p.id]?.learnAll || p.learn || [];
    const seenMoveKeys = new Set();
    const learnedMoves = [];
    for (const entry of rawLearnList) {
      const lv = entry[0];
      const key = entry[1];
      if (lv > 100 || BLACKLIST_MOVES.has(key) || seenMoveKeys.has(key)) continue;
      const m = moveMap[key];
      if (!m) continue;
      const rawPow = g.Game?.movePower
        ? g.Game.movePower(key, { id: p.id })
        : (m.effectivePowerOverride ?? m.signaturePower ?? m.power ?? 0);
      const power = Math.round(rawPow * 10) / 10;
      if (power <= 0) continue;
      seenMoveKeys.add(key);
      learnedMoves.push({ lv, nameZh: m.nameZh, type: m.type, typeZh: m.typeZh, cat: m.cat, power });
    }

    const topMoves = [...learnedMoves]
      .sort((a, b) => b.power - a.power || a.lv - b.lv)
      .filter((m, i, arr) => arr.findIndex((x) => x.nameZh === m.nameZh) === i)
      .slice(0, 4);

    // 按实际最高威力招式与面板计算合法口味推荐（原版单只总上限 +20%，最多双味分摊；辣=物攻 酸=物防 涩=特攻 苦=特防 甜=速度）
    const st = p.stats || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const pTypes = p.types || [];
    let bestPhys = 0;
    let bestSpec = 0;
    for (const m of learnedMoves) {
      const stab = pTypes.includes(m.type) ? 1.5 : 1;
      const effP = m.power * stab;
      if (m.cat === 'phys' && effP > bestPhys) bestPhys = effP;
      if (m.cat === 'spec' && effP > bestSpec) bestSpec = effP;
    }
    const physScore = (st.atk || 1) * (bestPhys || 40);
    const specScore = (st.spa || 1) * (bestSpec || 40);
    const altStat = st.spe >= 90 ? '甜（速度）' : st.def >= st.spd ? '酸（物防）' : '苦（特防）';
    let tasteRec;
    if (physScore >= specScore * 1.12) {
      tasteRec = {
        role: '物攻手',
        main: '辣（物攻 +20%）',
        sub: altStat,
        hate: '涩（特攻 -20%）'
      };
    } else if (specScore >= physScore * 1.12) {
      tasteRec = {
        role: '特攻手',
        main: '涩（特攻 +20%）',
        sub: altStat,
        hate: '辣（物攻 -20%）'
      };
    } else if (st.atk >= st.spa) {
      tasteRec = {
        role: '双刀偏物攻',
        main: '辣（物攻 +20%）',
        sub: altStat,
        hate: '涩（特攻 -20%）'
      };
    } else {
      tasteRec = {
        role: '双刀偏特攻',
        main: '涩（特攻 +20%）',
        sub: altStat,
        hate: '辣（物攻 -20%）'
      };
    }

    return {
      id: p.id,
      num: p.num,
      nameZh,
      nameEn: p.nameEn || '',
      region: getRegionByNum(p.num),
      cat,
      types: p.types || [],
      typesZh: p.typesZh || [],
      stats: st,
      bst: p.bst || 0,
      baseExp: p.baseExp || 0,
      captureRate: rawRate,
      catchPct,
      catchKind,
      evoFrom: evoFromMap.get(p.id) || null,
      evoTo: evoToMap.get(p.id) || [],
      habitats,
      legendInfo: legendInfoMap.get(p.id) || (isLegOrMyth ? legendInfoMap.get(p.num) : null) || null,
      formNote: p.id === 90025 ? '特别个体（无法进化）' : formatFormNote(p),
      topMoves: topMoves.map(({ lv, nameZh: mn, type, typeZh, power }) => ({ lv, nameZh: mn, type, typeZh, power })),
      tasteRec,
      genusZh: p.genusZh || '',
      flavorZh: p.flavorZh || '',
      height: p.height || 0,
      weight: p.weight || 0
    };
  });

  writeJson('pokedex-full.json', {
    total: fullList.length,
    list: fullList
  });

  // 游戏城攻略精确数据（全 8,000 组合老虎机数学期望 + 5 区奖品避坑表 + 弹珠机保底与掉落）
  const SLOT_REELS = [
    'seven berry psy koki pika bar magneti berry psy koki seven pika magneti berry koki psy bar pika magneti berry',
    'bar psy seven koki berry magneti pika koki psy bar berry magneti seven pika koki psy berry magneti pika koki',
    'koki seven psy berry magneti pika bar koki psy berry magneti psy pika koki bar berry magneti psy pika koki'
  ].map((s) => s.split(' '));
  const SLOT_PAY = { seven: 220, bar: 66, pika: 15, magneti: 12, psy: 10, koki: 8, berry: 6 };
  const SLOT_LINES = [
    [1, 1, 1],
    [0, 0, 0],
    [2, 2, 2],
    [0, 1, 2],
    [2, 1, 0]
  ];
  const SLOT_LABELS = {
    '3x_seven': { label: '7-7-7（头奖）', pay: 220 },
    '3x_bar': { label: 'BAR-BAR-BAR（大奖）', pay: 66 },
    '3x_pika': { label: '皮卡丘 ×3', pay: 15 },
    '3x_magneti': { label: '小磁怪 ×3', pay: 12 },
    '3x_psy': { label: '可达鸭 ×3', pay: 10 },
    '3x_koki': { label: '大舌贝 ×3', pay: 8 },
    '3x_berry': { label: '蔓莓果 ×3', pay: 6 },
    '2x_berry': { label: '前两列 蔓莓果 ×2', pay: 2 },
    '2x_koki': { label: '前两列 大舌贝 ×2', pay: 1 }
  };
  const mod = (a, b) => ((a % b) + b) % b;
  const spinTable = new Uint16Array(8000);
  let sumPay = 0;
  let sumSq = 0;
  let hitSpins = 0;
  const lineHits = {};
  let ti = 0;
  for (let a = 0; a < 20; a++) {
    for (let b = 0; b < 20; b++) {
      for (let c = 0; c < 20; c++) {
        const grid = [0, 1, 2].map((col) => [0, 1, 2].map((r) => SLOT_REELS[col][mod([a, b, c][col] + r, 20)]));
        let tot = 0;
        for (const rows of SLOT_LINES) {
          const s0 = grid[0][rows[0]];
          const s1 = grid[1][rows[1]];
          const s2 = grid[2][rows[2]];
          if (s0 === s1 && s1 === s2) {
            tot += SLOT_PAY[s0];
            const k = `3x_${s0}`;
            lineHits[k] = (lineHits[k] || 0) + 1;
          } else if (s0 === 'berry' && s1 === 'berry') {
            tot += 2;
            lineHits['2x_berry'] = (lineHits['2x_berry'] || 0) + 1;
          } else if (s0 === 'koki' && s1 === 'koki') {
            tot += 1;
            lineHits['2x_koki'] = (lineHits['2x_koki'] || 0) + 1;
          }
        }
        if (tot > 0) hitSpins++;
        sumPay += tot;
        sumSq += tot * tot;
        spinTable[ti++] = tot;
      }
    }
  }
  const evPerSpin = sumPay / 8000;
  const sdPerSpin = Math.sqrt(sumSq / 8000 - evPerSpin * evPerSpin);
  const goldPerCoin = 2500 / evPerSpin;

  const symbolBreakdown = Object.entries(SLOT_LABELS)
    .map(([key, meta]) => {
      const cnt = lineHits[key] || 0;
      const evContrib = (cnt * meta.pay) / 8000;
      return {
        key,
        label: meta.label,
        pay: meta.pay,
        probPct: +(cnt / 80).toFixed(2),
        evContrib: +evContrib.toFixed(4),
        sharePct: +((evContrib / evPerSpin) * 100).toFixed(1)
      };
    })
    .sort((a, b) => b.evContrib - a.evContrib);

  // 确定性伪随机蒙特卡洛（20,000 次）对比 100 万金币预算在 6 个倍率下的真实分布
  let seed = 20261129;
  const rng = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 7), 61 | seed) ^ seed;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const SPEED_MAP = { 1: 1, 5: 1.5, 10: 2, 50: 3, 100: 4, 250: 5 };
  const budgetComparison = [1, 5, 10, 50, 100, 250].map((mult) => {
    const spins = Math.floor(1_000_000 / (2500 * mult));
    const trials = 20000;
    const out = new Uint32Array(trials);
    let zeros = 0;
    let total = 0;
    for (let tr = 0; tr < trials; tr++) {
      let coins = 0;
      for (let s = 0; s < spins; s++) coins += spinTable[(rng() * 8000) | 0] * mult;
      out[tr] = coins;
      total += coins;
      if (coins === 0) zeros++;
    }
    out.sort();
    return {
      mult,
      betGold: 2500 * mult,
      speedMult: SPEED_MAP[mult],
      skipIntro: mult >= 10,
      spinsPer1M: spins,
      avgCoins: Math.round(total / trials),
      p10Coins: out[Math.floor(trials * 0.1)],
      p50Coins: out[Math.floor(trials * 0.5)],
      p90Coins: out[Math.floor(trials * 0.9)],
      zeroPct: +((zeros / trials) * 100).toFixed(1),
      safeBudgetWan: Math.round((2500 * mult * 200) / 10000)
    };
  });

  const CASINO_BADGE_ZH = {
    Foudre: '雷电徽章',
    Plaine: '标准徽章',
    Dynamo: '电力徽章',
    'Pavé': '铺石徽章',
    Volt: '伏特徽章'
  };
  const ACHIEVE_REGIONS = new Set(['kanto', 'unova']);
  const casinos = (g.CONFIG.CASINOS || []).map((c) => {
    const regKey = c.regions?.[0] || 'kanto';
    const hasAchieve = ACHIEVE_REGIONS.has(regKey);
    let sumCoins = 0;
    let exclusiveCoins = 0;
    const prizes = (c.prizes || []).map((pr) => {
      const habs = wildPlacesByMon.get(pr.id) || [];
      const hasSeasonOnly = habs.length > 0 && habs.every((h) => /仅[春夏秋冬]/.test(h));
      let tag = 'wild';
      let tagLabel = '野外可抓（可省）';
      if (habs.length === 0) {
        tag = 'exclusive';
        tagLabel = '游戏城独占（必换）';
        exclusiveCoins += pr.price;
      } else if (hasSeasonOnly) {
        tag = 'seasonal';
        tagLabel = '野外仅限定季（建议换）';
      } else if (hasAchieve) {
        tag = 'achieve';
        tagLabel = '仅冲全兑成就换';
      }
      sumCoins += pr.price;
      return {
        id: pr.id,
        nameZh: pokeNameById(pr.id),
        level: pr.level,
        price: pr.price,
        estGold: Math.round(pr.price * goldPerCoin),
        tag,
        tagLabel,
        altSources: habs.slice(0, 2)
      };
    });
    return {
      region: regKey,
      regionZh: REGION_ZH_MAP[regKey] || regKey,
      nameZh: tZh(c.name),
      badgeZh: CASINO_BADGE_ZH[c.after] || tZh(c.after),
      hasAchievement: hasAchieve,
      totalCoins: sumCoins,
      totalEstGold: Math.round(sumCoins * goldPerCoin),
      exclusiveCoins,
      prizes
    };
  });

  const allPrizes = casinos.flatMap((c) => c.prizes);
  const totalAllCoins = allPrizes.reduce((a, b) => a + b.price, 0);
  const totalExclusiveCoins = allPrizes.filter((p) => p.tag === 'exclusive').reduce((a, b) => a + b.price, 0);

  writeJson('casino.json', {
    slots: {
      baseBet: 2500,
      lines: 5,
      totalCombos: 8000,
      evCoinsPerSpin1x: +evPerSpin.toFixed(4),
      sdPerSpin1x: +sdPerSpin.toFixed(2),
      hitRatePct: +((hitSpins / 8000) * 100).toFixed(2),
      goldPerCoin: Math.round(goldPerCoin),
      coinsPer1MGold: Math.round((1_000_000 / 2500) * evPerSpin),
      symbolBreakdown,
      budgetComparison
    },
    prizesSummary: {
      totalCount: allPrizes.length,
      exclusiveCount: allPrizes.filter((p) => p.tag === 'exclusive').length,
      totalAllCoins,
      totalAllEstGold: Math.round(totalAllCoins * goldPerCoin),
      totalExclusiveCoins,
      totalExclusiveEstGold: Math.round(totalExclusiveCoins * goldPerCoin),
      kantoAchieveCoins: casinos.find((c) => c.region === 'kanto')?.totalCoins || 0,
      unovaAchieveCoins: casinos.find((c) => c.region === 'unova')?.totalCoins || 0
    },
    casinos,
    pachinko: {
      unlockNote: '通关关都联盟后解锁',
      coinsPerBall: 5,
      multipliers: [
        { qty: 1, cost: 5, intervalMs: 260 },
        { qty: 5, cost: 25, intervalMs: 220 },
        { qty: 10, cost: 50, intervalMs: 150 },
        { qty: 50, cost: 250, intervalMs: 55 },
        { qty: 100, cost: 500, intervalMs: 20 }
      ],
      sidePocketGold: 750,
      centerPocketReward: '神奇糖果 ×1',
      shinyPity: [
        { at: 25000, id: 137, nameZh: '多边兽', unlock: '关都联盟后即解锁', estGold: Math.round(25000 * goldPerCoin) },
        { at: 50000, id: 233, nameZh: '多边兽２型', unlock: '关都联盟后即解锁', estGold: Math.round(50000 * goldPerCoin) },
        { at: 100000, id: 474, nameZh: '多边兽乙型', unlock: '解锁神奥地区后开启', estGold: Math.round(100000 * goldPerCoin) },
        { at: 150000, id: 556, nameZh: '沙铃仙人掌', unlock: '解锁合众地区后开启', estGold: Math.round(150000 * goldPerCoin) }
      ],
      holeDrops: [
        { tier: '常见 (53.5%)', items: '经验糖果 S (19%)、橙橙果 (17%)、桃桃果 (9%)、蔓莓果 (8.5%)' },
        { tier: '进阶 (25.0%)', items: '经验糖果 M (10%)、凰梨果 (5%)、兰萨果 (5%)、文柚果 (5%)' },
        { tier: '稀有 (16.0%)', items: '随机进化石 (4%)、金色蔓莓果 (3%)、蕉香果 (3%)、谜芝果 (3%)、嘉珍果 (3%)' },
        { tier: '极稀有 (5.5%)', items: '靛莓果 (2.5%)、星桃果 (1.5%)、神奇糖果 (1%)、经验糖果 XL (0.5%)' }
      ]
    }
  });
}

console.log('同步完成。');
