<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import chaptersData from '../../data/chapters.json';
import metaData from '../../data/meta.json';
import pokemonIndex from '../../data/pokemon-index.json';
import { getTypeTextColor } from '../utils/typeColor';
import PokemonSlot from './PokemonSlot.vue';

type CompactDiff = {
  k: number;
  c: number;
  f: boolean;
  s: string[];
  a: string[];
  r: string[];
};

type TeamEntry = {
  rank: number;
  displayRank?: number;
  isTied?: boolean;
  isLeagueDefault?: boolean;
  leagueChapterCount?: number;
  level: number;
  levels?: number[];
  totalXp?: number;
  ids: number[];
  srcIdx?: number[];
  winRate: number;
  lv100WinRate?: number;
  avgTurns: number;
  easePenalty?: number;
  hasSeasonOrWeather?: boolean;
  isEasyObtain?: boolean;
  restrictedTags?: string[];
  diff?: CompactDiff;
};

type BranchData = {
  leaderZh: string;
  leaderType: string;
  chapterCap?: number;
  enemyMaxLv: number;
  enemyTeam: { id: number; nameZh: string; level: number }[];
  weaknesses: { type: string; weakCount: number; quadCount: number; avgMult: number }[];
  legalPoolSize: number;
  recommendedLevel: number;
  minTotalXp?: number;
  leagueDefaultTeam?: TeamEntry | null;
  teams: TeamEntry[];
};

type ChapterEntry = {
  chapterNo: number;
  chapterCap?: number;
  region: string;
  regionZh: string;
  nameZh: string;
  routeSummaryZh: string;
  isLeague: boolean;
  isPostLeague: boolean;
  badgeZh: string;
  branchPool: BranchData[];
  branchRef: Record<string, number>;
};

type FossilChoice = {
  item: string;
  itemZh: string;
  monId: number;
  finalId: number;
  monNameZh: string;
  finalNameZh: string;
};

type BranchSummary = {
  poolMode: 'easy' | 'full';
  starterId: number;
  fossilItem: string | null;
  avgKept: number;
  leagueStressLevel: number;
  leagueStressWinRate: number;
  leagueLv100WinRate: number;
  leagueTop1Names: string[];
  firstFossilMainChapter: number | null;
  fossilUsedInLeagueTop1: boolean;
  fossilChaptersCount: number;
};

type RegionMetaEntry = {
  regionZh: string;
  starters: { id: number; nameZh: string; types: string[] }[];
  fossil: {
    chapterNo: number;
    locationZh: string;
    giftKey: string;
    choices: FossilChoice[];
  } | null;
  branchSummary: Record<string, BranchSummary>;
};

const STORAGE_KEY = 'pc-progression-choices-v4';

const REGIONS = [
  { key: 'kanto', zh: '关都' },
  { key: 'johto', zh: '城都' },
  { key: 'hoenn', zh: '丰缘' },
  { key: 'sinnoh', zh: '神奥' },
  { key: 'unova', zh: '合众' }
];

const chapters = (chaptersData as { chapters: ChapterEntry[] }).chapters || [];
const sourceDict = (chaptersData as { sourceDict?: string[] }).sourceDict || [];
const regionMeta = ((chaptersData as { regionMeta?: Record<string, RegionMetaEntry> }).regionMeta || {}) as Record<
  string,
  RegionMetaEntry
>;
const pokedex = pokemonIndex as Record<string, { nameZh: string }>;
const typeMap = metaData.types as Record<string, { zh: string; color: string }>;

function monName(id: number) {
  return pokedex[String(id)]?.nameZh || `#${id}`;
}

function monSource(t: TeamEntry, idx: number) {
  const sIdx = t.srcIdx?.[idx];
  return (sIdx != null ? sourceDict[sIdx] : '') || '当前阶段合法获得';
}

const activeRegion = ref('kanto');
const searchQuery = ref('');
const selectedChapterNo = ref(1);
const activeTeamRank = ref(1);
const copiedKey = ref('');

// 高门槛宝可梦开关（默认关闭：保留常规游戏币进化石与主线拾取道具；排除联系绳/地下通道/游戏城/NPC交换）
const allowHardMons = ref(false);
// 勾选后仅展示无季节/天气限制的易获取方案（默认关闭，保留完整 Top 10 并在同经验并列时优先排无限制方案）
const onlyEasyObtain = ref(false);
const poolMode = computed<'easy' | 'full'>(() => (allowHardMons.value ? 'full' : 'easy'));

const selectedStarters = ref<Record<string, number>>({});
const selectedFossils = ref<Record<string, string>>({});

function initDefaultChoices() {
  for (const r of REGIONS) {
    const rm = regionMeta[r.key];
    if (!rm) continue;
    if (!selectedStarters.value[r.key] && rm.starters.length) {
      selectedStarters.value[r.key] = rm.starters[0].id;
    }
    if (rm.fossil && !selectedFossils.value[r.key] && rm.fossil.choices.length) {
      selectedFossils.value[r.key] = rm.fossil.choices[0].item;
    }
  }
}

initDefaultChoices();

onMounted(() => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.starters) selectedStarters.value = { ...selectedStarters.value, ...parsed.starters };
      if (parsed?.fossils) selectedFossils.value = { ...selectedFossils.value, ...parsed.fossils };
      if (typeof parsed?.allowHardMons === 'boolean') allowHardMons.value = parsed.allowHardMons;
      if (typeof parsed?.onlyEasyObtain === 'boolean') onlyEasyObtain.value = parsed.onlyEasyObtain;
    }
  } catch {
    // 忽略无存储权限环境
  }
});

watch(
  [selectedStarters, selectedFossils, allowHardMons, onlyEasyObtain],
  () => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          starters: selectedStarters.value,
          fossils: selectedFossils.value,
          allowHardMons: allowHardMons.value,
          onlyEasyObtain: onlyEasyObtain.value
        })
      );
    } catch {
      // 忽略无存储权限环境
    }
  },
  { deep: true }
);

const currentRegionMeta = computed(() => regionMeta[activeRegion.value] || null);
const currentStarterId = computed(
  () => selectedStarters.value[activeRegion.value] ?? currentRegionMeta.value?.starters?.[0]?.id ?? 1
);
const currentFossilItem = computed(() => {
  const f = currentRegionMeta.value?.fossil;
  if (!f) return null;
  return selectedFossils.value[activeRegion.value] ?? f.choices[0]?.item ?? null;
});

function makeBranchKey(starterId: number, fossilItem: string | null, mode: 'easy' | 'full' = poolMode.value) {
  return `${mode}:${starterId}:${fossilItem || 'none'}`;
}

const currentBranchKey = computed(() => makeBranchKey(currentStarterId.value, currentFossilItem.value, poolMode.value));

function getChapterBranch(ch: ChapterEntry, bKey = currentBranchKey.value): BranchData | null {
  const idx = ch.branchRef?.[bKey];
  if (idx != null && ch.branchPool?.[idx]) return ch.branchPool[idx];
  return ch.branchPool?.[0] || null;
}

const regionCounts = computed(() => {
  const counts: Record<string, number> = {};
  for (const ch of chapters) counts[ch.region] = (counts[ch.region] || 0) + 1;
  return counts;
});

const regionChapters = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return chapters
    .filter((ch) => ch.region === activeRegion.value)
    .map((ch) => ({ ch, br: getChapterBranch(ch) }))
    .filter(({ ch, br }) => {
      if (!q) return true;
      const tag = `ch.${ch.chapterNo} 第${ch.chapterNo}章 ${ch.nameZh} ${br?.leaderZh || ''} ${ch.routeSummaryZh}`.toLowerCase();
      return tag.includes(q);
    });
});

watch(
  regionChapters,
  (list) => {
    if (!list.length) return;
    if (!list.some((x) => x.ch.chapterNo === selectedChapterNo.value)) {
      selectedChapterNo.value = list[0].ch.chapterNo;
    }
  },
  { immediate: true }
);

const currentItem = computed(() => {
  const found = chapters.find((c) => c.chapterNo === selectedChapterNo.value && c.region === activeRegion.value);
  const ch = found || regionChapters.value[0]?.ch || null;
  if (!ch) return null;
  return { ch, br: getChapterBranch(ch) };
});

const rawTeams = computed<TeamEntry[]>(() => currentItem.value?.br?.teams || []);
const leagueDefaultTeam = computed<TeamEntry | null>(() =>
  currentItem.value?.ch.isLeague ? currentItem.value?.br?.leagueDefaultTeam || null : null
);

const allTeams = computed<TeamEntry[]>(() => {
  const raw = rawTeams.value;
  if (!onlyEasyObtain.value) return raw;
  const filtered = raw.filter((t) => !t.hasSeasonOrWeather).map((t) => ({ ...t }));
  let curRank = 1;
  for (let i = 0; i < filtered.length; i++) {
    if (i > 0) {
      const prev = filtered[i - 1];
      const cur = filtered[i];
      const sameTier = (prev.winRate >= 80) === (cur.winRate >= 80);
      const isTied =
        sameTier &&
        (prev.winRate >= 80
          ? prev.totalXp === cur.totalXp
          : prev.winRate === cur.winRate && prev.totalXp === cur.totalXp);
      if (!isTied) curRank = i + 1;
    }
    filtered[i].displayRank = curRank;
    filtered[i].isTied = false;
  }
  const rankCounts = new Map<number, number>();
  for (const t of filtered) {
    const r = t.displayRank ?? t.rank;
    rankCounts.set(r, (rankCounts.get(r) || 0) + 1);
  }
  for (const t of filtered) {
    t.isTied = (rankCounts.get(t.displayRank ?? t.rank) || 0) > 1;
  }
  return filtered;
});

watch(
  [selectedChapterNo, currentBranchKey, onlyEasyObtain],
  () => {
    if (leagueDefaultTeam.value) {
      activeTeamRank.value = 0;
    } else {
      activeTeamRank.value = allTeams.value[0]?.rank ?? 1;
    }
  },
  { immediate: true }
);

const activeTeam = computed<TeamEntry | null>(() => {
  if (activeTeamRank.value === 0 && leagueDefaultTeam.value) return leagueDefaultTeam.value;
  if (!allTeams.value.length) return leagueDefaultTeam.value || null;
  return allTeams.value.find((t) => t.rank === activeTeamRank.value) || allTeams.value[0];
});

const currentBranchSummary = computed<BranchSummary | null>(() => {
  return currentRegionMeta.value?.branchSummary?.[currentBranchKey.value] || null;
});

// 化石选择提示与另一化石分支一键切换
const fossilContext = computed(() => {
  const rm = currentRegionMeta.value;
  if (!rm?.fossil) return null;
  const f = rm.fossil;
  const curChoice = f.choices.find((c) => c.item === currentFossilItem.value) || f.choices[0];
  const altChoice = f.choices.find((c) => c.item !== curChoice.item) || null;
  const curKey = makeBranchKey(currentStarterId.value, curChoice.item);
  const altKey = altChoice ? makeBranchKey(currentStarterId.value, altChoice.item) : null;
  const curSum = rm.branchSummary?.[curKey] || null;
  const altSum = altKey ? rm.branchSummary?.[altKey] || null : null;

  const curTeamIds = activeTeam.value?.ids || [];
  const fossilIds = new Set([curChoice.monId, curChoice.finalId]);
  const inActiveTeam = curTeamIds.some((id) => fossilIds.has(id));
  const inAnyChapterTeam =
    Boolean(leagueDefaultTeam.value?.ids.some((id) => fossilIds.has(id))) ||
    allTeams.value.some((t) => t.ids.some((id) => fossilIds.has(id)));
  const chNo = currentItem.value?.ch.chapterNo ?? 0;
  const isBeforeFossilChapter = chNo < f.chapterNo;
  const usedInThisBranch = Boolean(
    curSum?.firstFossilMainChapter || curSum?.fossilUsedInLeagueTop1 || (curSum?.fossilChaptersCount || 0) > 0
  );

  return {
    fossil: f,
    curChoice,
    altChoice,
    curSum,
    altSum,
    inActiveTeam,
    inAnyChapterTeam,
    isBeforeFossilChapter,
    usedInThisBranch,
    shouldShowBanner: inActiveTeam || inAnyChapterTeam || chNo === f.chapterNo || (isBeforeFossilChapter && usedInThisBranch)
  };
});

function getTypeColor(typeKey: string) {
  return typeMap[typeKey]?.color || '#64748b';
}

function getTypeZh(typeKey: string) {
  return typeMap[typeKey]?.zh || typeKey;
}

function spriteUrl(dexId: number) {
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${dexId}.png`;
}

function formatXp(xp?: number) {
  if (xp == null) return '-';
  if (xp >= 1_000_000) return `${(xp / 1_000_000).toFixed(2)}M XP`;
  if (xp >= 10_000) return `${(xp / 1_000).toFixed(1)}k XP`;
  return `${xp.toLocaleString()} XP`;
}

function memberLevel(t: TeamEntry, idx: number) {
  return t.levels?.[idx] ?? t.level;
}

function levelRangeText(t: TeamEntry) {
  if (!t.levels?.length) return `Lv.${t.level}`;
  const lo = Math.min(...t.levels);
  const hi = Math.max(...t.levels);
  return lo === hi ? `全员 Lv.${hi}` : `Lv.${lo}~${hi}`;
}

function rankLabel(t: TeamEntry) {
  if (t.isLeagueDefault) return `联盟连打默认（全 ${t.leagueChapterCount || 5} 章同队）`;
  const r = t.displayRank ?? t.rank;
  return t.isTied ? `并列 #${r}` : `#${r}`;
}

function selectRegion(key: string) {
  activeRegion.value = key;
  searchQuery.value = '';
}

function selectStarter(starterId: number) {
  selectedStarters.value = { ...selectedStarters.value, [activeRegion.value]: starterId };
}

function selectFossil(item: string) {
  selectedFossils.value = { ...selectedFossils.value, [activeRegion.value]: item };
}

function clearSearch() {
  searchQuery.value = '';
}

function slotBadgeText(t: TeamEntry, idx: number, isPostLeague: boolean) {
  const lvTag = `Lv.${memberLevel(t, idx)}`;
  if (isPostLeague) return lvTag;
  const status = t.diff?.s?.[idx];
  switch (status) {
    case 'starter':
    case 'starter-evolved':
      return `${lvTag} · 御三家`;
    case 'evolved':
      return `${lvTag} · 进化`;
    case 'kept':
      return `${lvTag} · 沿用`;
    case 'new':
      return `${lvTag} · 新入队`;
    default:
      return lvTag;
  }
}

function slotBadgeTone(status?: string): 'ok' | 'warn' | 'neutral' | 'brand' {
  switch (status) {
    case 'starter':
    case 'starter-evolved':
      return 'brand';
    case 'evolved':
    case 'kept':
      return 'ok';
    case 'new':
      return 'warn';
    default:
      return 'neutral';
  }
}

function diffSummaryText(diff?: CompactDiff, isLeague?: boolean, isLeagueDefault?: boolean) {
  if (!diff || diff.f) return '本地区起步阵容';
  if (isLeagueDefault && diff.c === 0) {
    return '联盟连打 0 换人（全队沿用）';
  }
  const prefix = isLeague ? '相对冠军之路：' : '相对上一章：';
  if (diff.c === 0) {
    const evoCnt = diff.s.filter((s) => s === 'evolved' || s === 'starter-evolved').length;
    return evoCnt > 0 ? `${prefix}0 换人（原班沿用，${evoCnt} 只进化）` : `${prefix}0 换人（原班沿用）`;
  }
  const added = diff.a.length ? `+${diff.a.join('、')}` : '';
  const removed = diff.r.length ? `-${diff.r.join('、')}` : '';
  return `${prefix}沿用 ${diff.k} 只，换 ${diff.c} 只（${[added, removed].filter(Boolean).join(' / ')}）`;
}

async function copyTeam(label: string, t: TeamEntry) {
  const text = t.ids.map((id, i) => `${monName(id)} Lv.${memberLevel(t, i)}`).join(' → ');
  try {
    await navigator.clipboard.writeText(text);
    copiedKey.value = label;
    setTimeout(() => {
      if (copiedKey.value === label) copiedKey.value = '';
    }, 1800);
  } catch {
    // 忽略无剪贴板权限环境
  }
}
</script>

<template>
  <div class="chap-wrap">
    <!-- 顶部控制区：地区 + 御三家 + 化石二选一 + 高门槛开关 + 章节导航 -->
    <div class="pc-panel">
      <div class="top-bar">
        <div class="pc-tabs" role="tablist" aria-label="选择冒险地区" style="margin-bottom: 0;">
          <button
            v-for="r in REGIONS"
            :key="r.key"
            type="button"
            role="tab"
            class="pc-tab"
            :class="{ active: activeRegion === r.key }"
            :aria-selected="activeRegion === r.key"
            @click="selectRegion(r.key)"
          >
            {{ r.zh }}（{{ regionCounts[r.key] || 0 }} 章）
          </button>
        </div>

        <div class="search-box">
          <input
            v-model="searchQuery"
            class="pc-input"
            type="search"
            placeholder="搜索章号、道馆或馆主，例如：小茜"
            aria-label="搜索章号、道馆或馆主"
          />
          <button v-if="searchQuery" type="button" class="pc-btn" @click="clearSearch">
            清空筛选
          </button>
        </div>
      </div>

      <!-- 路线配置栏 -->
      <div v-if="currentRegionMeta" class="route-picker">
        <div class="picker-group">
          <div class="picker-label">初始御三家</div>
          <div class="picker-cards">
            <button
              v-for="st in currentRegionMeta.starters"
              :key="st.id"
              type="button"
              class="choice-card"
              :class="{ active: currentStarterId === st.id }"
              :style="{ '--choice-accent': getTypeColor(st.types[0] || '') }"
              @click="selectStarter(st.id)"
            >
              <img :src="spriteUrl(st.id)" :alt="st.nameZh" class="choice-sprite" loading="lazy" />
              <div class="choice-info">
                <div class="choice-name">{{ st.nameZh }}</div>
                <div class="choice-sub">
                  <span
                    v-for="t in st.types"
                    :key="t"
                    class="pc-type-pill"
                    :style="{ backgroundColor: getTypeColor(t), color: getTypeTextColor(t) }"
                  >
                    {{ getTypeZh(t) }}
                  </span>
                </div>
              </div>
            </button>
          </div>
        </div>

        <div v-if="currentRegionMeta.fossil" class="picker-group">
          <div class="picker-label">
            选择本区化石（Ch.{{ currentRegionMeta.fossil.chapterNo }} {{ currentRegionMeta.fossil.locationZh }}二选一）
          </div>
          <div class="picker-cards">
            <button
              v-for="fc in currentRegionMeta.fossil.choices"
              :key="fc.item"
              type="button"
              class="choice-card"
              :class="{ active: currentFossilItem === fc.item }"
              @click="selectFossil(fc.item)"
            >
              <img :src="spriteUrl(fc.finalId)" :alt="fc.finalNameZh" class="choice-sprite" loading="lazy" />
              <div class="choice-info">
                <div class="choice-name">{{ fc.itemZh }} → {{ fc.finalNameZh }}</div>
                <div class="choice-sub-text">
                  <template v-if="currentRegionMeta.branchSummary?.[makeBranchKey(currentStarterId, fc.item)]">
                    联盟 Lv.100
                    {{ currentRegionMeta.branchSummary[makeBranchKey(currentStarterId, fc.item)].leagueLv100WinRate }}%
                    · 压力 Lv.{{ currentRegionMeta.branchSummary[makeBranchKey(currentStarterId, fc.item)].leagueStressLevel }}
                    {{ currentRegionMeta.branchSummary[makeBranchKey(currentStarterId, fc.item)].leagueStressWinRate }}%
                  </template>
                </div>
              </div>
            </button>
          </div>
        </div>

        <div class="picker-group picker-toggle-group">
          <div class="picker-label">高门槛获取开关</div>
          <label class="hard-toggle" :class="{ on: allowHardMons }">
            <input v-model="allowHardMons" type="checkbox" class="hard-checkbox" />
            <span class="toggle-track">
              <span class="toggle-thumb" />
            </span>
            <span class="toggle-body">
              <span class="toggle-title">
                {{ allowHardMons ? '已启用：含联系绳 / 地下通道道具 / 游戏城 / 交换' : '已停用：仅野生、赠送与游戏币商店道具' }}
              </span>
              <span class="toggle-desc">
                {{ allowHardMons ? '开放联系绳（胡地/怪力等）、地下通道掉落道具（神奥 Ch.51+）、游戏城与 NPC 交换' : '保留游戏币可买进化石与主线拾取道具；排除联系绳、地下通道道具、游戏城与交换' }}
              </span>
            </span>
          </label>
        </div>
      </div>

      <!-- 章节导航网格 -->
      <div v-if="!regionChapters.length" class="pc-empty" style="margin-top: 14px;">
        没有匹配的章节。清空筛选条件后，当前地区的全部章节会出现在这里。
      </div>

      <div v-else class="chapter-grid">
        <button
          v-for="{ ch, br } in regionChapters"
          :key="ch.chapterNo"
          type="button"
          class="chapter-tile"
          :class="{
            active: currentItem?.ch.chapterNo === ch.chapterNo,
            league: ch.isLeague,
            post: ch.isPostLeague
          }"
          :style="{ '--tile-accent': getTypeColor(br?.leaderType || '') }"
          @click="selectedChapterNo = ch.chapterNo"
        >
          <div class="tile-top">
            <span class="tile-no">Ch.{{ ch.chapterNo }}</span>
            <span v-if="ch.isLeague" class="tile-tag league">上限 Lv.{{ br?.chapterCap ?? ch.chapterCap ?? 100 }}</span>
            <span v-else-if="ch.isPostLeague" class="tile-tag post">终局</span>
            <span v-else class="tile-lv">上限 Lv.{{ br?.chapterCap ?? ch.chapterCap ?? br?.enemyMaxLv }}</span>
          </div>
          <div class="tile-name">{{ ch.nameZh }}</div>
          <div class="tile-sub">
            <span>{{ br?.leaderZh || '首领战' }}</span>
            <span v-if="br?.leaderType" class="tile-type">
              {{ getTypeZh(br.leaderType) }}
            </span>
          </div>
        </button>
      </div>
    </div>

    <!-- 当前选定章节面板 -->
    <div v-if="currentItem && currentItem.br" class="pc-panel">
      <!-- 化石二选一提示与切换条 -->
      <div v-if="fossilContext?.shouldShowBanner && !currentItem.ch.isPostLeague" class="fossil-banner">
        <div class="fossil-banner-body">
          <span class="pc-badge pc-badge-warn">化石分支提示</span>
          <span class="fossil-banner-text">
            <template v-if="fossilContext.isBeforeFossilChapter">
              {{ currentItem.ch.regionZh }} Ch.{{ fossilContext.fossil.chapterNo }}（{{ fossilContext.fossil.locationZh }}）需二选一化石。当前按你选择的“{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}”生成全段攻略；若计划改选“{{ fossilContext.altChoice?.itemZh }}”，可先切换预览对应配队。
            </template>
            <template v-else-if="fossilContext.inActiveTeam">
              当前方案包含你选择的“{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}”（Ch.{{ fossilContext.fossil.chapterNo }} {{ fossilContext.fossil.locationZh }}二选一）。若你选了“{{ fossilContext.altChoice?.itemZh }}”，请切换查看另一套攻略。
            </template>
            <template v-else>
              当前攻略基于“{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}”合法池生成（不含“{{ fossilContext.altChoice?.finalNameZh }}”）。
            </template>
          </span>
        </div>
        <button
          v-if="fossilContext.altChoice"
          type="button"
          class="pc-btn"
          @click="selectFossil(fossilContext.altChoice.item)"
        >
          切换为{{ fossilContext.altChoice.itemZh }}
        </button>
      </div>

      <!-- 顶部大横幅 -->
      <div class="pc-hero-banner">
        <div class="hero-left">
          <div class="hero-badges">
            <span class="pc-badge pc-badge-neutral">
              {{ currentItem.ch.regionZh }} · 第 {{ currentItem.ch.chapterNo }} 章
            </span>
            <span v-if="currentItem.ch.isLeague" class="pc-badge pc-badge-purple">
              联盟不切队 · 严守本关等级上限
            </span>
            <span v-else-if="currentItem.ch.isPostLeague" class="pc-badge pc-badge-warn">
              联盟后终局章（已跨区合池）
            </span>
            <span v-else class="pc-badge pc-badge-ok">
              当前阶段合法池（{{ currentItem.br.legalPoolSize }} 种可选）
            </span>
            <span v-if="currentBranchSummary && !currentItem.ch.isPostLeague" class="pc-badge pc-badge-neutral">
              路线跨章平均沿用 {{ currentBranchSummary.avgKept }}/6 只
            </span>
          </div>

          <h2 class="hero-title">
            {{ currentItem.ch.nameZh }}
            <span v-if="currentItem.br.leaderZh" class="hero-leader">
              · {{ currentItem.br.leaderZh }}
            </span>
          </h2>
          <div class="hero-route">{{ currentItem.ch.routeSummaryZh }}</div>

          <div v-if="currentItem.br.weaknesses?.length" class="weakness-row">
            <span class="weak-label">敌方弱点属性：</span>
            <span
              v-for="w in currentItem.br.weaknesses"
              :key="w.type"
              class="pc-type-pill pc-type-pill-lg"
              :style="{ backgroundColor: getTypeColor(w.type), color: getTypeTextColor(w.type) }"
            >
              {{ getTypeZh(w.type) }}
              <span class="weak-cnt">{{ w.weakCount }}/{{ currentItem.br.enemyTeam.length }}</span>
            </span>
          </div>
        </div>

        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">本章等级上限</div>
            <div class="pc-kpi-val">Lv.{{ currentItem.br.chapterCap ?? currentItem.ch.chapterCap ?? 100 }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">当前方案总经验</div>
            <div class="pc-kpi-val brand" :title="activeTeam?.totalXp?.toLocaleString()">
              {{ formatXp(activeTeam?.totalXp) }}
            </div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">完整章节通关率</div>
            <div class="pc-kpi-val" :class="(activeTeam?.winRate ?? 0) >= 80 ? 'ok' : ''">
              {{ activeTeam ? `${activeTeam.winRate}%` : '-' }}
            </div>
          </div>
        </div>
      </div>

      <!-- 当前选中方案大 6 槽视图 -->
      <div v-if="activeTeam" class="pc-section-box">
        <div class="pc-section-title">
          <div class="section-title-left">
            <span>
              {{ rankLabel(activeTeam) }} 配队方案（{{ levelRangeText(activeTeam) }} · 总经验 {{ activeTeam.totalXp?.toLocaleString() ?? '-' }}）
            </span>
            <span
              v-if="activeTeam.diff && !currentItem.ch.isPostLeague"
              class="pc-badge"
              :class="activeTeam.diff.c <= 1 ? 'pc-badge-ok' : 'pc-badge-neutral'"
            >
              {{ diffSummaryText(activeTeam.diff, currentItem.ch.isLeague, activeTeam.isLeagueDefault) }}
            </span>
          </div>
          <button
            type="button"
            class="pc-btn"
            @click="copyTeam(`ch-${currentItem.ch.chapterNo}-${activeTeam.rank}`, activeTeam)"
          >
            {{ copiedKey === `ch-${currentItem.ch.chapterNo}-${activeTeam.rank}` ? '已复制' : '复制阵容' }}
          </button>
        </div>

        <div class="pc-team-grid-6">
          <PokemonSlot
            v-for="(pid, idx) in activeTeam.ids"
            :key="`${currentItem.ch.chapterNo}-${currentBranchKey}-${activeTeam.rank}-${pid}-${idx}`"
            :id="pid"
            :name="monName(pid)"
            :slot-no="idx + 1"
            :badge-text="slotBadgeText(activeTeam, idx, currentItem.ch.isPostLeague)"
            :badge-tone="slotBadgeTone(activeTeam.diff?.s?.[idx])"
            :sub-text="monSource(activeTeam, idx)"
            :highlight="activeTeam.diff?.s?.[idx] === 'starter' || activeTeam.diff?.s?.[idx] === 'starter-evolved'"
            variant="card"
          />
        </div>
      </div>

      <!-- 本阶段 Top 10 配队方案（按最低经验总量通关率 ≥ 80% 排序，允许并列） -->
      <div v-if="rawTeams.length || leagueDefaultTeam" class="pc-section-box">
        <div class="pc-section-title">
          <span v-if="leagueDefaultTeam">
            本阶段配队 Top {{ rawTeams.length }}（默认联盟连打全 {{ leagueDefaultTeam.leagueChapterCount || 5 }} 章同队，单章方案可任选<template v-if="onlyEasyObtain">，已筛出 {{ allTeams.length }} 套</template>）
          </span>
          <span v-else>
            本阶段配队 Top {{ rawTeams.length }}（通关率 ≥ 80% 最低总经验排序，允许并列<template v-if="onlyEasyObtain">，已筛出 {{ allTeams.length }} 套</template>）
          </span>
          <label class="ease-filter">
            <input v-model="onlyEasyObtain" type="checkbox" />
            <span>仅展示无季节/天气限制方案</span>
          </label>
        </div>

        <!-- 联盟连打默认方案置顶入口（四天王到冠军全章不换人） -->
        <div
          v-if="leagueDefaultTeam"
          class="scheme-row league-default-row"
          :class="{ active: activeTeamRank === 0 }"
          role="button"
          tabindex="0"
          @click="activeTeamRank = 0"
          @keydown.enter="activeTeamRank = 0"
        >
          <div class="scheme-head">
            <div class="scheme-meta">
              <span class="pc-badge pc-badge-purple">
                {{ rankLabel(leagueDefaultTeam) }}
              </span>
              <span class="pc-badge pc-badge-neutral" :title="`${leagueDefaultTeam.totalXp?.toLocaleString()} XP`">
                总经验 {{ formatXp(leagueDefaultTeam.totalXp) }}
              </span>
              <span class="pc-badge" :class="leagueDefaultTeam.winRate >= 80 ? 'pc-badge-ok' : 'pc-badge-warn'">
                通关率 {{ leagueDefaultTeam.winRate }}%
              </span>
              <span v-if="leagueDefaultTeam.isEasyObtain" class="pc-badge pc-badge-ok">
                随时可抓
              </span>
              <span
                v-else-if="leagueDefaultTeam.restrictedTags?.length"
                class="pc-badge"
                :class="leagueDefaultTeam.hasSeasonOrWeather ? 'pc-badge-warn' : 'pc-badge-neutral'"
                :title="leagueDefaultTeam.restrictedTags.join('、')"
              >
                {{ leagueDefaultTeam.hasSeasonOrWeather ? `限时捕捉：${leagueDefaultTeam.restrictedTags.join('、')}` : `昼夜/特殊：${leagueDefaultTeam.restrictedTags.join('、')}` }}
              </span>
              <span
                v-if="leagueDefaultTeam.diff && !leagueDefaultTeam.diff.f"
                class="pc-badge"
                :class="leagueDefaultTeam.diff.c === 0 ? 'pc-badge-ok' : 'pc-badge-neutral'"
              >
                {{ leagueDefaultTeam.diff.c === 0 ? '联盟连打 0 换人' : `相对冠军之路换 ${leagueDefaultTeam.diff.c} 只` }}
              </span>
              <span class="scheme-turns">平均 {{ leagueDefaultTeam.avgTurns }} 回合</span>
            </div>
            <button
              type="button"
              class="pc-btn scheme-copy-btn"
              @click.stop="copyTeam(`league-default-${currentItem.ch.chapterNo}`, leagueDefaultTeam)"
            >
              {{ copiedKey === `league-default-${currentItem.ch.chapterNo}` ? '已复制' : '复制阵容' }}
            </button>
          </div>

          <div class="pc-poke-chain">
            <PokemonSlot
              v-for="(pid, idx) in leagueDefaultTeam.ids"
              :key="`ld-${pid}-${idx}`"
              :id="pid"
              :name="`${monName(pid)} Lv.${memberLevel(leagueDefaultTeam, idx)}`"
              :slot-no="idx + 1"
              :highlight="leagueDefaultTeam.diff?.s?.[idx] === 'new'"
              variant="mini"
            />
          </div>
        </div>

        <div v-if="!allTeams.length" class="empty-schemes">
          <span>当前 {{ rawTeams.length }} 套单章方案均含季节或天气限定宝可梦。</span>
          <button type="button" class="pc-btn" @click="onlyEasyObtain = false">
            显示全部方案
          </button>
        </div>

        <div v-else class="schemes-list">
          <div
            v-for="t in allTeams"
            :key="t.rank"
            class="scheme-row"
            :class="{ active: activeTeamRank === t.rank }"
            role="button"
            tabindex="0"
            @click="activeTeamRank = t.rank"
            @keydown.enter="activeTeamRank = t.rank"
          >
            <div class="scheme-head">
              <div class="scheme-meta">
                <span
                  class="pc-badge"
                  :class="(t.displayRank ?? t.rank) === 1 ? 'pc-badge-purple' : 'pc-badge-neutral'"
                >
                  {{ rankLabel(t) }}
                </span>
                <span class="pc-badge pc-badge-neutral" :title="`${t.totalXp?.toLocaleString()} XP`">
                  总经验 {{ formatXp(t.totalXp) }}
                </span>
                <span class="pc-badge" :class="t.winRate >= 80 ? 'pc-badge-ok' : 'pc-badge-warn'">
                  通关率 {{ t.winRate }}%
                </span>
                <span v-if="t.isEasyObtain" class="pc-badge pc-badge-ok">
                  随时可抓
                </span>
                <span
                  v-else-if="t.restrictedTags?.length"
                  class="pc-badge"
                  :class="t.hasSeasonOrWeather ? 'pc-badge-warn' : 'pc-badge-neutral'"
                  :title="t.restrictedTags.join('、')"
                >
                  {{ t.hasSeasonOrWeather ? `限时捕捉：${t.restrictedTags.join('、')}` : `昼夜/特殊：${t.restrictedTags.join('、')}` }}
                </span>
                <span
                  v-if="t.diff && !t.diff.f && !currentItem.ch.isPostLeague"
                  class="pc-badge"
                  :class="t.diff.c === 0 ? 'pc-badge-ok' : 'pc-badge-neutral'"
                >
                  {{ t.diff.c === 0 ? '0 换人' : `换 ${t.diff.c} 只` }}
                </span>
                <span class="scheme-turns">平均 {{ t.avgTurns }} 回合</span>
              </div>
              <button
                type="button"
                class="pc-btn scheme-copy-btn"
                @click.stop="copyTeam(`row-${currentItem.ch.chapterNo}-${t.rank}`, t)"
              >
                {{ copiedKey === `row-${currentItem.ch.chapterNo}-${t.rank}` ? '已复制' : '复制阵容' }}
              </button>
            </div>

            <div class="pc-poke-chain">
              <PokemonSlot
                v-for="(pid, idx) in t.ids"
                :key="`s-${t.rank}-${pid}-${idx}`"
                :id="pid"
                :name="`${monName(pid)} Lv.${memberLevel(t, idx)}`"
                :slot-no="idx + 1"
                :highlight="t.diff?.s?.[idx] === 'new'"
                variant="mini"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- 敌方首领阵容 -->
      <div v-if="currentItem.br.enemyTeam?.length" class="pc-section-box">
        <div class="pc-section-title">
          <span>
            敌方首领阵容（{{ currentItem.br.leaderZh || currentItem.ch.nameZh }}，共 {{ currentItem.br.enemyTeam.length }} 只）
          </span>
        </div>
        <div class="enemy-grid">
          <PokemonSlot
            v-for="(foe, idx) in currentItem.br.enemyTeam"
            :key="`${currentItem.ch.chapterNo}-foe-${foe.id}-${idx}`"
            :id="foe.id"
            :name="foe.nameZh"
            :badge-text="`Lv.${foe.level}`"
            badge-tone="neutral"
            variant="compact"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.top-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
}

.route-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--pc-border);
}

.picker-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1 1 320px;
}

.picker-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.picker-cards {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.choice-card {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px 7px 8px;
  border-radius: 11px;
  border: 1.5px solid var(--pc-border);
  background: var(--vp-c-bg);
  cursor: pointer;
  text-align: left;
  transition: all 0.14s ease;
}

.choice-card:hover {
  border-color: var(--choice-accent, var(--vp-c-brand-1));
  transform: translateY(-1px);
}

.choice-card.active {
  border-color: var(--choice-accent, var(--vp-c-brand-1));
  background: var(--vp-c-brand-soft);
  box-shadow: 0 0 0 2px var(--vp-c-brand-soft);
}

.choice-sprite {
  width: 42px;
  height: 42px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.choice-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.choice-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.choice-sub {
  display: flex;
  gap: 4px;
}

.choice-sub-text {
  font-size: 11.5px;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.picker-toggle-group {
  flex: 1 1 300px;
}

.hard-toggle {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 9px 12px;
  border-radius: 11px;
  border: 1.5px solid var(--pc-border);
  background: var(--vp-c-bg);
  cursor: pointer;
  transition: all 0.14s ease;
}

.hard-toggle:hover {
  border-color: var(--vp-c-brand-1);
}

.hard-toggle.on {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.hard-checkbox {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-track {
  width: 40px;
  height: 22px;
  border-radius: 999px;
  background: var(--pc-border);
  position: relative;
  flex-shrink: 0;
  transition: background 0.16s ease;
}

.hard-toggle.on .toggle-track {
  background: var(--vp-c-brand-1);
}

.toggle-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  transition: transform 0.16s ease;
}

.hard-toggle.on .toggle-thumb {
  transform: translateX(18px);
}

.toggle-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.toggle-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.3;
}

.toggle-desc {
  font-size: 11.5px;
  color: var(--pc-muted);
  line-height: 1.35;
}

.chapter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 9px;
  margin-top: 16px;
}

.chapter-tile {
  text-align: left;
  padding: 10px 11px;
  border-radius: 10px;
  border: 1px solid var(--pc-border);
  border-bottom: 3px solid var(--tile-accent);
  background: var(--vp-c-bg);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: all 0.14s ease;
}

.chapter-tile:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-1px);
}

.chapter-tile.active {
  background: var(--vp-c-brand-soft);
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 2px var(--vp-c-brand-soft);
}

.tile-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
}

.tile-no {
  font-size: 12px;
  font-weight: 800;
  color: var(--vp-c-brand-1);
  font-variant-numeric: tabular-nums;
}

.tile-lv {
  font-size: 11px;
  font-weight: 700;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.tile-tag {
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
}

.tile-tag.league {
  color: var(--pc-purple);
  background: var(--pc-purple-bg);
}

.tile-tag.post {
  color: var(--pc-warn);
  background: var(--pc-warn-bg);
}

.tile-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.3;
}

.tile-sub {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--pc-muted);
}

.tile-type {
  font-size: 11px;
  font-weight: 600;
}

.fossil-banner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  margin-bottom: 14px;
  border-radius: 11px;
  border: 1px solid var(--pc-warn);
  background: var(--pc-warn-bg);
}

.fossil-banner-body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  flex: 1 1 320px;
}

.fossil-banner-text {
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--vp-c-text-1);
}

.hero-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 260px;
  flex: 1 1 360px;
}

.hero-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.hero-title {
  margin: 2px 0 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: 22px !important;
  line-height: 1.3 !important;
}

.hero-leader {
  font-size: 17px;
  font-weight: 600;
  color: var(--pc-muted);
}

.hero-route {
  font-size: 13.5px;
  color: var(--pc-muted);
}

.weakness-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 4px;
}

.weak-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.weak-cnt {
  opacity: 0.9;
  font-size: 11px;
  margin-left: 2px;
}

.section-title-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.ease-filter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-2);
  cursor: pointer;
  user-select: none;
}

.ease-filter input {
  accent-color: var(--vp-c-brand-1);
  width: 15px;
  height: 15px;
  cursor: pointer;
}

.schemes-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.league-default-row {
  margin-bottom: 10px;
  border-style: dashed;
  border-color: var(--vp-c-brand-2);
}

.empty-schemes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px dashed var(--pc-border);
  background: var(--vp-c-bg-soft);
  font-size: 13.5px;
  color: var(--vp-c-text-2);
}

.scheme-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px 13px;
  border-radius: 10px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  transition: all 0.14s ease;
}

.scheme-row:hover {
  border-color: var(--vp-c-brand-1);
}

.scheme-row.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  box-shadow: 0 0 0 1px var(--vp-c-brand-1);
}

.scheme-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.scheme-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.scheme-turns {
  font-size: 12.5px;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.scheme-copy-btn {
  height: 30px;
  padding: 0 10px;
  font-size: 12.5px;
}

.enemy-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
