<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import chaptersData from '../../data/chapters.json';
import metaData from '../../data/meta.json';
import pokemonIndex from '../../data/pokemon-index.json';
import { getTypeTextColor } from '../utils/typeColor';
import {
  initTeamIconSize,
  progressionRegion,
  teamIconSize,
  type RegionKey,
  type TeamIconSizeKey
} from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';
import TeamAvatarStrip from './TeamAvatarStrip.vue';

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
  bIdx?: number;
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
  starters: { id: number; nameZh: string; types: string[]; noteZh?: string }[];
  fossil: {
    chapterNo: number;
    locationZh: string;
    reviveChapterNo?: number;
    reviveLocationZh?: string;
    giftKey: string;
    choices: FossilChoice[];
  } | null;
  branchSummary: Record<string, BranchSummary>;
};

const STORAGE_KEY = 'pc-progression-choices-v4';

const REGIONS: { key: RegionKey; zh: string }[] = [
  { key: 'kanto', zh: '关都' },
  { key: 'johto', zh: '城都' },
  { key: 'hoenn', zh: '丰缘' },
  { key: 'sinnoh', zh: '神奥' },
  { key: 'unova', zh: '合众' }
];

const ICON_SIZES: { key: TeamIconSizeKey; label: string }[] = [
  { key: 'sm', label: '小' },
  { key: 'md', label: '中' },
  { key: 'lg', label: '大' }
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

const activeRegion = progressionRegion;
const searchQuery = ref('');
const selectedChapterNo = ref(1);
const activeTeamRank = ref(1);
const copiedKey = ref('');

// 默认展开开荒配置与章节地图面板，均可按需收起
const configOpen = ref(true);
const chapterListOpen = ref(true);

const allowHardMons = ref(false);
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
  initTeamIconSize();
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

watch(activeRegion, () => {
  searchQuery.value = '';
});

watch(searchQuery, (val) => {
  if (val.trim()) chapterListOpen.value = true;
});

const currentRegionMeta = computed(() => regionMeta[activeRegion.value] || null);
const currentStarterId = computed(
  () => selectedStarters.value[activeRegion.value] ?? currentRegionMeta.value?.starters?.[0]?.id ?? 1
);
const currentStarterObj = computed(
  () => currentRegionMeta.value?.starters?.find((s) => s.id === currentStarterId.value) || null
);
const currentFossilItem = computed(() => {
  const f = currentRegionMeta.value?.fossil;
  if (!f) return null;
  return selectedFossils.value[activeRegion.value] ?? f.choices[0]?.item ?? null;
});
const currentFossilObj = computed(() => {
  const f = currentRegionMeta.value?.fossil;
  if (!f) return null;
  return f.choices.find((c) => c.item === currentFossilItem.value) || f.choices[0] || null;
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

const currentChapterIndex = computed(() => {
  if (!currentItem.value) return -1;
  return regionChapters.value.findIndex((x) => x.ch.chapterNo === currentItem.value!.ch.chapterNo);
});

const prevChapter = computed(() =>
  currentChapterIndex.value > 0 ? regionChapters.value[currentChapterIndex.value - 1] : null
);
const nextChapter = computed(() =>
  currentChapterIndex.value >= 0 && currentChapterIndex.value < regionChapters.value.length - 1
    ? regionChapters.value[currentChapterIndex.value + 1]
    : null
);

const showLeaderSuffix = computed(() => {
  const ch = currentItem.value?.ch;
  const br = currentItem.value?.br;
  if (!ch || !br?.leaderZh) return false;
  return !ch.nameZh.includes(br.leaderZh);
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

const fossilContext = computed(() => {
  const rm = currentRegionMeta.value;
  if (!rm?.fossil) return null;
  const f = rm.fossil;
  const curChoice = f.choices.find((c) => c.item === currentFossilItem.value) || f.choices[0];
  const altChoice = f.choices.find((c) => c.item !== curChoice.item) || null;
  const curKey = makeBranchKey(currentStarterId.value, curChoice.item);
  const curSum = rm.branchSummary?.[curKey] || null;

  const curTeamIds = activeTeam.value?.ids || [];
  const fossilIds = new Set([curChoice.monId, curChoice.finalId]);
  const inActiveTeam = curTeamIds.some((id) => fossilIds.has(id));
  const inAnyChapterTeam =
    Boolean(leagueDefaultTeam.value?.ids.some((id) => fossilIds.has(id))) ||
    allTeams.value.some((t) => t.ids.some((id) => fossilIds.has(id)));
  const chNo = currentItem.value?.ch.chapterNo ?? 0;
  const effectiveChapterNo = f.reviveChapterNo ?? f.chapterNo;
  const isBeforeFossilChapter = chNo < effectiveChapterNo;
  const usedInThisBranch = Boolean(
    curSum?.firstFossilMainChapter || curSum?.fossilUsedInLeagueTop1 || (curSum?.fossilChaptersCount || 0) > 0
  );

  return {
    fossil: f,
    curChoice,
    altChoice,
    inActiveTeam,
    isBeforeFossilChapter,
    shouldShowBanner: inActiveTeam || inAnyChapterTeam || chNo === effectiveChapterNo || (isBeforeFossilChapter && usedInThisBranch)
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

// 统计当前地区后续章节默认首选队伍中各宝可梦（按图鉴 ID）出现次数，用于辅助伙伴顺位排序
const futureReuseMap = computed(() => {
  const counts = new Map<number, number>();
  const curNo = currentItem.value?.ch.chapterNo ?? 0;
  for (const ch of chapters) {
    if (ch.region !== activeRegion.value || ch.chapterNo <= curNo) continue;
    const br = getChapterBranch(ch);
    const refTeam = (ch.isLeague && br?.leagueDefaultTeam) || br?.teams?.[0];
    if (!refTeam) continue;
    const uniq = new Set(refTeam.ids);
    for (const id of uniq) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return counts;
});

function buddyPlanForTeam(t: TeamEntry) {
  // 优先使用原版战斗引擎多核实测的「推得更远」伙伴效率顺位
  const pool = (chaptersData as unknown as { buddyPool?: { r: (number | null)[]; t: string[] }[] }).buddyPool;
  const entry = t.bIdx != null ? pool?.[t.bIdx] : null;
  if (entry?.r?.length === t.ids.length) {
    return { ranks: entry.r, tips: entry.t || t.ids.map(() => '') };
  }

  const chNo = currentItem.value?.ch.chapterNo ?? 1;
  const reuse = futureReuseMap.value;
  const ranks: (number | null)[] = t.ids.map(() => null);
  const tips: string[] = t.ids.map(() => '');

  const scored: { idx: number; score: number; reasonParts: string[] }[] = [];
  t.ids.forEach((pid, idx) => {
    const lv = memberLevel(t, idx);
    if (lv <= 5) {
      tips[idx] = 'Lv.5 挂件位，无需设为伙伴';
      return;
    }
    const status = t.diff?.s?.[idx];
    const future = reuse.get(pid) || 0;
    let score = lv * 2 + future * 14 + (6 - idx) * 0.5;
    const reasonParts: string[] = [];

    if (status === 'new' && chNo > 1) {
      score += 35;
      reasonParts.push(`新入队急需补级至 Lv.${lv}`);
    } else if (status === 'evolved' || status === 'starter-evolved') {
      score += 20;
      reasonParts.push(`需升至 Lv.${lv} 完成进化`);
    } else if (status === 'starter') {
      score += 15;
      reasonParts.push(`御三家核心需升至 Lv.${lv}`);
    } else {
      reasonParts.push(`目标 Lv.${lv}`);
    }
    if (future > 0) reasonParts.push(`后续同区沿用 ${future} 章`);

    scored.push({ idx, score, reasonParts });
  });

  scored.sort((a, b) => b.score - a.score);
  scored.forEach((item, orderIdx) => {
    const rank = orderIdx + 1;
    ranks[item.idx] = rank;
    tips[item.idx] = `第 ${rank} 顺位设伙伴（${item.reasonParts.join(' · ')}；伙伴享 +30% 经验与定期送糖）`;
  });

  return { ranks, tips };
}

const activeBuddyPlan = computed(() => (activeTeam.value ? buddyPlanForTeam(activeTeam.value) : { ranks: [], tips: [] }));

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

function selectRegion(key: RegionKey) {
  activeRegion.value = key;
}

function selectChapter(chapterNo: number) {
  selectedChapterNo.value = chapterNo;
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
      return `${lvTag} 御三家`;
    case 'evolved':
      return `${lvTag} 进化`;
    case 'kept':
      return `${lvTag} 沿用`;
    case 'new':
      return `${lvTag} 新入队`;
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
    return '联盟连打 0 换人';
  }
  const prefix = isLeague ? '相对冠军之路：' : '相对上一章：';
  if (diff.c === 0) {
    const evoCnt = diff.s.filter((s) => s === 'evolved' || s === 'starter-evolved').length;
    return evoCnt > 0 ? `${prefix}0 换人（${evoCnt} 只进化）` : `${prefix}0 换人`;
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
    <!-- 移动端地区切换兜底（桌面端由顶栏直接切换地区） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" aria-label="选择冒险地区" style="margin-bottom: 12px;">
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
        {{ r.zh }}（{{ regionCounts[r.key] || 0 }}）
      </button>
    </div>

    <!-- 1. 开荒配置（独立面板，默认展开，可随时收起） -->
    <div v-if="currentRegionMeta" class="pc-panel">
      <div class="config-block">
        <div class="config-head">
          <div class="config-summary-line">
            <span class="config-region-title">{{ currentRegionMeta.regionZh }}开荒配置</span>
            <span v-if="!configOpen && currentStarterObj" class="pc-meta">
              御三家：{{ currentStarterObj.nameZh }}
              <template v-if="currentFossilObj"> · 化石：{{ currentFossilObj.itemZh }}</template>
              · 高门槛：{{ allowHardMons ? '已启用' : '已停用' }}
            </span>
          </div>
          <button
            type="button"
            class="pc-btn pc-btn-sm"
            :aria-expanded="configOpen"
            @click="configOpen = !configOpen"
          >
            {{ configOpen ? '收起配置' : '展开配置' }}
          </button>
        </div>

        <div
          v-if="configOpen"
          class="route-picker"
          :class="{
            'no-fossil': !currentRegionMeta.fossil,
            'has-4-starters': currentRegionMeta.starters.length >= 4
          }"
        >
          <div class="picker-group">
            <div class="picker-label">
              初始御三家<template v-if="currentRegionMeta.starters.length >= 4">（含 Esc 隐藏皮卡丘）</template>
            </div>
            <div class="starter-cards-3" :class="{ 'is-4': currentRegionMeta.starters.length >= 4 }">
              <button
                v-for="st in currentRegionMeta.starters"
                :key="st.id"
                type="button"
                class="choice-card"
                :class="{ active: currentStarterId === st.id }"
                :title="st.noteZh ? '选御三家界面按 Esc 键触发隐藏领取' : st.nameZh"
                @click="selectStarter(st.id)"
              >
                <img :src="spriteUrl(st.id)" :alt="st.nameZh" width="40" height="40" class="choice-sprite" loading="lazy" />
                <div class="choice-info">
                  <div class="choice-name">{{ st.nameZh }}</div>
                  <div class="choice-sub">
                    <span
                      v-for="t in st.types"
                      :key="t"
                      class="pc-type-pill"
                      :data-type="t"
                      :style="{ backgroundColor: getTypeColor(t), color: getTypeTextColor(t) }"
                    >
                      {{ getTypeZh(t) }}
                    </span>
                  </div>
                  <span v-if="st.noteZh" class="choice-note">{{ st.noteZh }}</span>
                </div>
              </button>
            </div>
          </div>

          <div v-if="currentRegionMeta.fossil" class="picker-group">
            <div class="picker-label">
              本区化石（Ch.{{ currentRegionMeta.fossil.chapterNo }} {{ currentRegionMeta.fossil.locationZh }}<template v-if="currentRegionMeta.fossil.reviveChapterNo"> · Ch.{{ currentRegionMeta.fossil.reviveChapterNo }} {{ currentRegionMeta.fossil.reviveLocationZh }}复活</template>）
            </div>
            <div class="fossil-cards-2">
              <button
                v-for="fc in currentRegionMeta.fossil.choices"
                :key="fc.item"
                type="button"
                class="choice-card"
                :class="{ active: currentFossilItem === fc.item }"
                @click="selectFossil(fc.item)"
              >
                <img :src="spriteUrl(fc.finalId)" :alt="fc.finalNameZh" width="40" height="40" class="choice-sprite" loading="lazy" />
                <div class="choice-info">
                  <div class="choice-name">{{ fc.itemZh }} → {{ fc.finalNameZh }}</div>
                  <div class="pc-meta">
                    <template v-if="currentRegionMeta.branchSummary?.[makeBranchKey(currentStarterId, fc.item)]">
                      联盟 Lv.100 {{ currentRegionMeta.branchSummary[makeBranchKey(currentStarterId, fc.item)].leagueLv100WinRate }}%
                      · 压力 Lv.{{ currentRegionMeta.branchSummary[makeBranchKey(currentStarterId, fc.item)].leagueStressLevel }}
                      {{ currentRegionMeta.branchSummary[makeBranchKey(currentStarterId, fc.item)].leagueStressWinRate }}%
                    </template>
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div class="picker-group">
            <div class="picker-label">高门槛获取开关</div>
            <label class="hard-toggle" :class="{ on: allowHardMons }">
              <input v-model="allowHardMons" type="checkbox" class="hard-checkbox" />
              <span class="toggle-track"><span class="toggle-thumb" /></span>
              <span class="toggle-body">
                <span class="toggle-title">
                  {{ allowHardMons ? '已启用（含联系绳 / 地下道具 / 游戏城 / 交换）' : '已停用（仅野生 / 赠送 / 游戏币商店）' }}
                </span>
                <span class="pc-meta">
                  {{ allowHardMons ? '开放联系绳进化（胡地/怪力等）、地下通道道具、游戏城与 NPC 交换' : '保留游戏币可买进化石与主线拾取道具，排除联系绳与游戏城等' }}
                </span>
              </span>
            </label>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. 地图/章节选择面板（独立边框，位于开荒配置下方） -->
    <div class="pc-panel chapter-picker-panel">
      <div class="chapter-panel-head">
        <div class="chapter-panel-title-wrap">
          <span class="chapter-panel-title">{{ currentRegionMeta?.regionZh || '' }}章节地图</span>
          <span class="pc-meta">共 {{ regionCounts[activeRegion] || 0 }} 章</span>
          <span v-if="currentItem" class="chapter-current-chip">
            <span
              class="cp-dot"
              :style="{ backgroundColor: getTypeColor(currentItem.br?.leaderType || '') }"
            />
            <strong>Ch.{{ currentItem.ch.chapterNo }} {{ currentItem.ch.nameZh }}</strong>
            <span class="pc-meta">
              <template v-if="showLeaderSuffix">{{ currentItem.br?.leaderZh }} · </template>
              上限 Lv.{{ currentItem.br?.chapterCap ?? currentItem.ch.chapterCap ?? 100 }}
            </span>
          </span>
        </div>

        <div class="picker-actions">
          <input
            v-model="searchQuery"
            class="pc-input picker-search"
            type="search"
            placeholder="搜索章号 / 道馆 / 馆主"
            aria-label="搜索章号、道馆或馆主"
          />
          <button v-if="searchQuery" type="button" class="pc-btn pc-btn-sm" @click="clearSearch">
            清空
          </button>
          <div class="chapter-nav-btns">
            <button
              type="button"
              class="pc-btn"
              :disabled="!prevChapter"
              @click="prevChapter && (selectedChapterNo = prevChapter.ch.chapterNo)"
            >
              ← 上一章
            </button>
            <button
              type="button"
              class="pc-btn"
              :disabled="!nextChapter"
              @click="nextChapter && (selectedChapterNo = nextChapter.ch.chapterNo)"
            >
              下一章 →
            </button>
          </div>
          <button
            type="button"
            class="pc-btn"
            :aria-expanded="chapterListOpen"
            @click="chapterListOpen = !chapterListOpen"
          >
            {{ chapterListOpen ? '收起地图' : '展开地图' }}
          </button>
        </div>
      </div>

      <!-- 展开后的大卡片章节网格 -->
      <div v-if="chapterListOpen" class="chapter-grid-wrap">
        <div v-if="!regionChapters.length" class="pc-empty">
          没有匹配的章节。清空搜索词后可查看当前地区全部章节。
        </div>
        <div v-else class="chapter-grid" role="listbox" aria-label="章节地图列表">
          <button
            v-for="{ ch, br } in regionChapters"
            :key="ch.chapterNo"
            type="button"
            role="option"
            :aria-selected="currentItem?.ch.chapterNo === ch.chapterNo"
            :title="ch.routeSummaryZh || ch.nameZh"
            class="chapter-card"
            :class="{
              active: currentItem?.ch.chapterNo === ch.chapterNo,
              league: ch.isLeague,
              'post-league': ch.isPostLeague
            }"
            @click="selectChapter(ch.chapterNo)"
          >
            <div class="cc-top">
              <span class="cc-top-left">
                <span class="cp-dot" :style="{ backgroundColor: getTypeColor(br?.leaderType || '') }" />
                <span class="cc-no">Ch.{{ ch.chapterNo }}</span>
                <span v-if="ch.isLeague" class="pc-badge pc-badge-purple cc-tag">联盟</span>
                <span v-else-if="ch.isPostLeague" class="pc-badge pc-badge-warn cc-tag">终局</span>
              </span>
              <span class="cc-cap">Lv.{{ br?.chapterCap ?? ch.chapterCap ?? 100 }}</span>
            </div>
            <div class="cc-name">{{ ch.nameZh }}</div>
            <div class="cc-sub">
              {{ br?.leaderZh || '首领战' }}<template v-if="br?.leaderType"> · {{ getTypeZh(br.leaderType) }}</template>
            </div>
          </button>
        </div>
      </div>
    </div>

    <!-- 当前选定章节详情面板 -->
    <div v-if="currentItem && currentItem.br" class="pc-panel">
      <div class="pc-hero-banner">
        <div class="hero-left">
          <div class="pc-meta">
            {{ currentItem.ch.regionZh }} · 第 {{ currentItem.ch.chapterNo }} 章
            <template v-if="currentItem.ch.isLeague"> · 联盟不切队</template>
            <template v-else-if="currentItem.ch.isPostLeague"> · 联盟后终局章（跨区合池）</template>
            <template v-else> · 合法池 {{ currentItem.br.legalPoolSize }} 种</template>
            <template v-if="currentBranchSummary && !currentItem.ch.isPostLeague">
              · 跨章平均沿用 {{ currentBranchSummary.avgKept }}/6 只
            </template>
          </div>
          <h2 class="hero-title">
            {{ currentItem.ch.nameZh }}
            <span v-if="showLeaderSuffix" class="hero-leader">
              · {{ currentItem.br.leaderZh }}
            </span>
          </h2>
          <div class="hero-route">{{ currentItem.ch.routeSummaryZh }}</div>

          <div v-if="currentItem.br.weaknesses?.length" class="weakness-row">
            <span class="pc-meta">敌方弱点：</span>
            <span
              v-for="w in currentItem.br.weaknesses"
              :key="w.type"
              class="pc-type-pill"
              :data-type="w.type"
              :style="{ backgroundColor: getTypeColor(w.type), color: getTypeTextColor(w.type) }"
            >
              {{ getTypeZh(w.type) }} {{ w.weakCount }}/{{ currentItem.br.enemyTeam.length }}
            </span>
          </div>
        </div>

        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">等级上限</div>
            <div class="pc-kpi-val">Lv.{{ currentItem.br.chapterCap ?? currentItem.ch.chapterCap ?? 100 }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">方案总经验</div>
            <div class="pc-kpi-val" :title="activeTeam?.totalXp?.toLocaleString()">
              {{ formatXp(activeTeam?.totalXp) }}
            </div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">完整通关率</div>
            <div class="pc-kpi-val" :class="(activeTeam?.winRate ?? 0) >= 80 ? 'ok' : 'warn'">
              {{ activeTeam ? `${activeTeam.winRate}%` : '-' }}
            </div>
          </div>
        </div>
      </div>

      <!-- 轻量化石注释条 -->
      <div v-if="fossilContext?.shouldShowBanner && !currentItem.ch.isPostLeague" class="fossil-note">
        <span class="fossil-note-text">
          <template v-if="fossilContext.isBeforeFossilChapter">
            化石分支：当前按「{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}」（Ch.{{ fossilContext.fossil.chapterNo }} {{ fossilContext.fossil.locationZh }}二选一<template v-if="fossilContext.fossil.reviveChapterNo">，Ch.{{ fossilContext.fossil.reviveChapterNo }} {{ fossilContext.fossil.reviveLocationZh }}复活</template>）规划全段攻略。
          </template>
          <template v-else-if="fossilContext.inActiveTeam">
            化石分支：当前阵容包含「{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}」（Ch.{{ fossilContext.fossil.chapterNo }} 二选一）。
          </template>
          <template v-else>
            化石分支：当前基于「{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}」合法池生成。
          </template>
        </span>
        <button
          v-if="fossilContext.altChoice"
          type="button"
          class="pc-btn pc-btn-sm"
          @click="selectFossil(fossilContext.altChoice.item)"
        >
          切换为{{ fossilContext.altChoice.itemZh }}
        </button>
      </div>

      <!-- 当前选中方案 6 槽大卡 -->
      <div v-if="activeTeam" class="pc-section-box">
        <div class="pc-section-title">
          <div class="section-title-left">
            <span class="team-heading">
              {{ rankLabel(activeTeam) }}（{{ levelRangeText(activeTeam) }}）
            </span>
            <span v-if="activeTeam.diff && !currentItem.ch.isPostLeague" class="pc-meta">
              {{ diffSummaryText(activeTeam.diff, currentItem.ch.isLeague, activeTeam.isLeagueDefault) }}
            </span>
            <span
              class="buddy-legend-chip"
              title="按原版伙伴公式（+30% 经验 + 稀有度送糖）逐位实测推图深度排序：优先将 ♥伙伴① 设为伙伴，能让队伍以最高效率推进更远关卡"
            >
              ♥ 伙伴①→⑥ 推图伙伴顺位
            </span>
          </div>
          <button
            type="button"
            class="pc-btn pc-btn-sm"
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
            :buddy-rank="activeBuddyPlan.ranks[idx]"
            :buddy-tip="activeBuddyPlan.tips[idx]"
            :show-buddy-skip="true"
            variant="card"
          />
        </div>
      </div>

      <!-- 本阶段配队 Top 10（图标尺寸可配置：小 / 中 / 大） -->
      <div v-if="rawTeams.length || leagueDefaultTeam" class="pc-section-box">
        <div class="pc-section-title">
          <div class="section-title-left">
            <span>本阶段配队 Top {{ rawTeams.length }}</span>
            <span class="pc-meta">
              {{
                leagueDefaultTeam
                  ? `默认全 ${leagueDefaultTeam.leagueChapterCount || 5} 章同队，单章可任选`
                  : '通关率 ≥ 80% 最低总经验排序'
              }}<template v-if="onlyEasyObtain"> · 已筛出 {{ allTeams.length }} 套</template>
            </span>
          </div>

          <div class="schemes-controls">
            <div class="size-control">
              <span class="pc-meta">图标</span>
              <div class="pc-seg" role="group" aria-label="配队图标尺寸">
                <button
                  v-for="sz in ICON_SIZES"
                  :key="sz.key"
                  type="button"
                  class="pc-seg-btn size-seg-btn"
                  :class="{ active: teamIconSize === sz.key }"
                  @click="teamIconSize = sz.key"
                >
                  {{ sz.label }}
                </button>
              </div>
            </div>

            <label class="ease-filter">
              <input v-model="onlyEasyObtain" type="checkbox" />
              <span>仅无季节/天气限制</span>
            </label>
          </div>
        </div>

        <!-- 联盟连打默认置顶行 -->
        <div
          v-if="leagueDefaultTeam"
          class="scheme-row league-default-row"
          :class="{ active: activeTeamRank === 0 }"
          role="button"
          tabindex="0"
          @click="activeTeamRank = 0"
          @keydown.enter="activeTeamRank = 0"
          @keydown.space.prevent="activeTeamRank = 0"
        >
          <div class="scheme-head">
            <div class="scheme-meta">
              <span class="pc-badge pc-badge-purple">{{ rankLabel(leagueDefaultTeam) }}</span>
              <span class="pc-badge" :class="leagueDefaultTeam.winRate >= 80 ? 'pc-badge-ok' : 'pc-badge-warn'">
                通关率 {{ leagueDefaultTeam.winRate }}%
              </span>
              <span class="pc-meta" :title="`${leagueDefaultTeam.totalXp?.toLocaleString()} XP`">
                {{ formatXp(leagueDefaultTeam.totalXp) }} · {{ leagueDefaultTeam.avgTurns }} 回合
                <template v-if="leagueDefaultTeam.diff && !leagueDefaultTeam.diff.f">
                  · {{ leagueDefaultTeam.diff.c === 0 ? '0 换人' : `换 ${leagueDefaultTeam.diff.c} 只` }}
                </template>
              </span>
              <span v-if="leagueDefaultTeam.isEasyObtain" class="pc-tag">随时可抓</span>
              <span
                v-else-if="leagueDefaultTeam.restrictedTags?.length"
                class="pc-tag"
                :title="leagueDefaultTeam.restrictedTags.join('、')"
              >
                {{ leagueDefaultTeam.hasSeasonOrWeather ? `限时：${leagueDefaultTeam.restrictedTags.join('、')}` : leagueDefaultTeam.restrictedTags.join('、') }}
              </span>
            </div>
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              @click.stop="copyTeam(`league-default-${currentItem.ch.chapterNo}`, leagueDefaultTeam)"
            >
              {{ copiedKey === `league-default-${currentItem.ch.chapterNo}` ? '已复制' : '复制' }}
            </button>
          </div>

          <TeamAvatarStrip
            :ids="leagueDefaultTeam.ids"
            :names="leagueDefaultTeam.ids.map((id) => monName(id))"
            :captions="leagueDefaultTeam.ids.map((_, i) => `Lv.${memberLevel(leagueDefaultTeam!, i)}`)"
            :highlights="leagueDefaultTeam.ids.map((_, i) => leagueDefaultTeam!.diff?.s?.[i] === 'new')"
            :buddy-ranks="buddyPlanForTeam(leagueDefaultTeam).ranks"
            :buddy-tips="buddyPlanForTeam(leagueDefaultTeam).tips"
            show-order
          />
        </div>

        <div v-if="!allTeams.length" class="empty-schemes">
          <span>当前 {{ rawTeams.length }} 套单章方案均含季节或天气限定宝可梦。</span>
          <button type="button" class="pc-btn pc-btn-sm" @click="onlyEasyObtain = false">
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
            @keydown.space.prevent="activeTeamRank = t.rank"
          >
            <div class="scheme-head">
              <div class="scheme-meta">
                <span class="scheme-rank">{{ rankLabel(t) }}</span>
                <span class="pc-badge" :class="t.winRate >= 80 ? 'pc-badge-ok' : 'pc-badge-warn'">
                  通关率 {{ t.winRate }}%
                </span>
                <span class="pc-meta" :title="`${t.totalXp?.toLocaleString()} XP`">
                  {{ formatXp(t.totalXp) }} · {{ t.avgTurns }} 回合
                  <template v-if="t.diff && !t.diff.f && !currentItem.ch.isPostLeague">
                    · {{ t.diff.c === 0 ? '0 换人' : `换 ${t.diff.c} 只` }}
                  </template>
                </span>
                <span v-if="t.isEasyObtain" class="pc-tag">随时可抓</span>
                <span
                  v-else-if="t.restrictedTags?.length"
                  class="pc-tag"
                  :title="t.restrictedTags.join('、')"
                >
                  {{ t.hasSeasonOrWeather ? `限时：${t.restrictedTags.join('、')}` : t.restrictedTags.join('、') }}
                </span>
              </div>
              <button
                type="button"
                class="pc-btn pc-btn-sm"
                @click.stop="copyTeam(`row-${currentItem.ch.chapterNo}-${t.rank}`, t)"
              >
                {{ copiedKey === `row-${currentItem.ch.chapterNo}-${t.rank}` ? '已复制' : '复制' }}
              </button>
            </div>

            <TeamAvatarStrip
              :ids="t.ids"
              :names="t.ids.map((id) => monName(id))"
              :captions="t.ids.map((_, i) => `Lv.${memberLevel(t, i)}`)"
              :highlights="t.ids.map((_, i) => t.diff?.s?.[i] === 'new')"
              :buddy-ranks="buddyPlanForTeam(t).ranks"
              :buddy-tips="buddyPlanForTeam(t).tips"
              show-order
            />
          </div>
        </div>
      </div>

      <!-- 敌方首领阵容 -->
      <div v-if="currentItem.br.enemyTeam?.length" class="pc-section-box">
        <div class="pc-section-title">
          <span>敌方首领阵容</span>
          <span class="pc-meta">{{ currentItem.br.leaderZh || currentItem.ch.nameZh }} · 共 {{ currentItem.br.enemyTeam.length }} 只</span>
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
/* 1. 开荒配置区（默认展开，宽屏三栏并排利用空间） */
.config-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.config-summary-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
}

.config-region-title {
  font-size: var(--pc-fs-md);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.route-picker {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 12px;
  margin-top: 10px;
}

.route-picker.has-4-starters {
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1.05fr) minmax(0, 1fr);
}

.route-picker.no-fossil {
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
}

@media (max-width: 1100px) {
  .route-picker,
  .route-picker.has-4-starters,
  .route-picker.no-fossil {
    grid-template-columns: 1fr;
  }
}

.picker-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  min-width: 0;
}

.picker-label {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--pc-muted);
}

.starter-cards-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.starter-cards-3.is-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.starter-cards-3 .choice-card {
  flex-direction: column;
  justify-content: center;
  text-align: center;
  gap: 4px;
  padding: 8px 6px;
}

.starter-cards-3 .choice-info {
  align-items: center;
}

.starter-cards-3 .choice-sub {
  justify-content: center;
}

.choice-note {
  margin-top: 2px;
  padding: 1px 6px;
  border-radius: var(--pc-r-pill);
  background: var(--pc-warn-bg);
  color: var(--pc-warn);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}

.fossil-cards-2 {
  display: grid;
  grid-template-columns: 1fr;
  gap: 6px;
}

@media (max-width: 560px) {
  .starter-cards-3 {
    grid-template-columns: 1fr;
  }
  .starter-cards-3.is-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.choice-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  text-align: left;
  min-width: 0;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.choice-card:hover {
  border-color: var(--vp-c-brand-1);
}

.choice-card.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.choice-sprite {
  width: 40px;
  height: 40px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.choice-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.choice-name {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.25;
}

.choice-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.hard-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  flex: 1;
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
  width: 38px;
  height: 22px;
  border-radius: var(--pc-r-pill);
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
  transition: transform 0.16s ease;
}

.hard-toggle.on .toggle-thumb {
  transform: translateX(16px);
}

.toggle-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.toggle-title {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.3;
}

/* 2. 独立章节地图选择面板 */
.chapter-picker-panel {
  padding: 18px 20px;
}

.chapter-panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
}

.chapter-panel-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  min-width: 0;
}

.chapter-panel-title {
  font-size: var(--pc-fs-lg);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.chapter-current-chip {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 4px 11px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
}

.picker-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.picker-search {
  min-width: 200px;
  max-width: 260px;
  flex: 1 1 200px;
}

.chapter-nav-btns {
  display: inline-flex;
  gap: 6px;
}

.chapter-grid-wrap {
  margin-top: 14px;
}

.buddy-legend-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: var(--pc-r-pill);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: #be185d;
  background: rgba(219, 39, 119, 0.1);
  cursor: help;
}

:global(.dark) .buddy-legend-chip {
  color: #f9a8d4;
  background: rgba(244, 114, 182, 0.16);
}

.chapter-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 1180px) {
  .chapter-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .chapter-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .chapter-picker-panel {
    padding: 14px;
  }
  .chapter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
}

@media (max-width: 420px) {
  .chapter-grid {
    grid-template-columns: 1fr;
  }
}

.chapter-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  min-height: 88px;
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition: border-color 0.14s ease, background-color 0.14s ease, transform 0.14s ease, box-shadow 0.14s ease;
}

.chapter-card:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-1px);
}

.chapter-card.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  box-shadow: inset 3px 0 0 var(--vp-c-brand-1);
}

.cc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}

.cc-top-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.cp-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
}

.cc-no {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.chapter-card.active .cc-no {
  color: var(--vp-c-brand-1);
}

.cc-tag {
  padding: 0 7px;
  line-height: 1.45;
}

.cc-cap {
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex-shrink: 0;
}

.cc-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chapter-card.active .cc-name {
  color: var(--vp-c-brand-1);
}

.cc-sub {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 3. 详情面板 */
.hero-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1 1 320px;
}

.hero-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: var(--pc-fs-xl) !important;
  font-weight: 700 !important;
  line-height: 1.35 !important;
}

.hero-leader {
  font-size: var(--pc-fs-lg);
  font-weight: 600;
  color: var(--pc-muted);
}

.hero-route {
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
}

.weakness-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
}

.fossil-note {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
  padding: 10px 14px;
  margin-bottom: 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  border-left: 3px solid var(--pc-warn);
  background: var(--vp-c-bg);
}

.fossil-note-text {
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-2);
  line-height: 1.5;
  flex: 1 1 280px;
}

.section-title-left {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
  min-width: 0;
}

.team-heading {
  word-break: break-word;
}

.schemes-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
}

.size-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.size-seg-btn {
  height: 26px;
  padding: 0 9px;
  font-size: var(--pc-fs-xs);
}

.ease-filter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--pc-fs-sm);
  font-weight: 600;
  color: var(--pc-muted);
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
  gap: 10px;
}

.league-default-row {
  margin-bottom: 10px;
  border-style: dashed;
  border-color: var(--pc-purple);
}

.empty-schemes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px;
  border-radius: var(--pc-r-md);
  border: 1px dashed var(--pc-border);
  background: var(--vp-c-bg-soft);
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
}

.scheme-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.scheme-row:hover {
  border-color: var(--vp-c-brand-1);
}

.scheme-row.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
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
  gap: 6px 8px;
}

.scheme-rank {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
  font-variant-numeric: tabular-nums;
}

.enemy-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
