<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import chaptersData from '../../data/chapters.json';
import { getTypeTextColor } from '../utils/typeColor';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import {
  initTeamIconSize,
  progressionRegion,
  teamIconSize,
  type RegionKey,
  type TeamIconSizeKey
} from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';
import TeamAvatarStrip from './TeamAvatarStrip.vue';

const { isEn, t, tf, pokeName, typeName, regionName } = useLocale();
const { trTerm } = useDomainI18n();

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
  restrictedTagsEn?: string[];
  bIdx?: number;
  diff?: CompactDiff;
};

type BranchData = {
  leaderZh: string;
  leaderEn?: string;
  leaderType: string;
  chapterCap?: number;
  enemyMaxLv: number;
  enemyTeam: { id: number; nameZh: string; nameEn?: string; level: number }[];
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
  regionEn?: string;
  nameZh: string;
  nameEn?: string;
  routeSummaryZh: string;
  routeSummaryEn?: string;
  isLeague: boolean;
  isPostLeague: boolean;
  badgeZh: string;
  badgeEn?: string | null;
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

const REGIONS: RegionKey[] = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova'];

const ICON_SIZES: { key: TeamIconSizeKey; zh: string; en: string }[] = [
  { key: 'sm', zh: '小', en: 'S' },
  { key: 'md', zh: '中', en: 'M' },
  { key: 'lg', zh: '大', en: 'L' }
];

const chapters = (chaptersData as { chapters: ChapterEntry[] }).chapters || [];
const sourceDict = (chaptersData as { sourceDict?: string[] }).sourceDict || [];
const sourceDictEn = (chaptersData as { sourceDictEn?: string[] }).sourceDictEn || [];
const regionMeta = ((chaptersData as { regionMeta?: Record<string, RegionMetaEntry> }).regionMeta || {}) as Record<
  string,
  RegionMetaEntry
>;

function monName(id: number) {
  return pokeName(id);
}

function monSource(t: TeamEntry, idx: number) {
  const sIdx = t.srcIdx?.[idx];
  const dict = isEn.value && sourceDictEn.length ? sourceDictEn : sourceDict;
  return (sIdx != null ? dict[sIdx] : '') || t('当前阶段合法获得', 'Legal in current stage');
}

const chName = (ch: ChapterEntry) => (isEn.value ? ch.nameEn || ch.nameZh : ch.nameZh);
const chRoute = (ch: ChapterEntry) => (isEn.value ? ch.routeSummaryEn || ch.routeSummaryZh : ch.routeSummaryZh);
const chLeader = (br?: BranchData | null) =>
  br ? (isEn.value ? br.leaderEn || trTerm(br.leaderZh) : br.leaderZh) : '';
const teamRestrictedTags = (tm: TeamEntry) =>
  isEn.value && tm.restrictedTagsEn?.length ? tm.restrictedTagsEn : tm.restrictedTags || [];

const activeRegion = progressionRegion;
const searchQuery = ref('');
const selectedChapterNo = ref(1);
const activeTeamRank = ref(1);
const copiedKey = ref('');

// 开荒配置与章节地图默认收起为精简摘要栏/横向章节条，让 6 槽推荐配队直接进入首屏
const configOpen = ref(false);
const chapterListOpen = ref(false);

const allowHardMons = ref(false);
const onlyEasyObtain = ref(false);
const poolMode = computed<'easy' | 'full'>(() => (allowHardMons.value ? 'full' : 'easy'));

const selectedStarters = ref<Record<string, number>>({});
const selectedFossils = ref<Record<string, string>>({});

function initDefaultChoices() {
  for (const r of REGIONS) {
    const rm = regionMeta[r];
    if (!rm) continue;
    if (!selectedStarters.value[r] && rm.starters.length) {
      selectedStarters.value[r] = rm.starters[0].id;
    }
    if (rm.fossil && !selectedFossils.value[r] && rm.fossil.choices.length) {
      selectedFossils.value[r] = rm.fossil.choices[0].item;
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
      const tag = `ch.${ch.chapterNo} 第${ch.chapterNo}章 ${ch.nameZh} ${ch.nameEn || ''} ${br?.leaderZh || ''} ${br?.leaderEn || ''} ${ch.routeSummaryZh} ${ch.routeSummaryEn || ''}`.toLowerCase();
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
  const name = chName(ch);
  const leader = chLeader(br);
  return !name.includes(leader) && !ch.nameZh.includes(br.leaderZh);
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
  return typeColorMap[typeKey] || '#64748b';
}

const typeColorMap: Record<string, string> = {
  normal: '#A8A77A',
  fire: '#EE8130',
  water: '#6390F0',
  grass: '#7AC74C',
  electric: '#F7D02C',
  ice: '#96D9D6',
  fighting: '#C22E28',
  poison: '#A33EA1',
  ground: '#E2BF65',
  flying: '#A98FF3',
  psychic: '#F95587',
  bug: '#A6B91A',
  rock: '#B6A136',
  ghost: '#735797',
  dragon: '#6F35FC',
  dark: '#705746',
  steel: '#B7B7CE',
  fairy: '#D685AD'
};

function getTypeLabel(typeKey: string) {
  return typeName(typeKey);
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

function buddyPlanForTeam(tm: TeamEntry) {
  // 优先使用原版战斗引擎多核实测的「推得更远」伙伴效率顺位
  const pool = (chaptersData as unknown as { buddyPool?: { r: (number | null)[]; t: string[] }[] }).buddyPool;
  const entry = tm.bIdx != null ? pool?.[tm.bIdx] : null;
  if (entry?.r?.length === tm.ids.length) {
    if (!isEn.value) return { ranks: entry.r, tips: entry.t || tm.ids.map(() => '') };
    const tipsEn = entry.r.map((rk, i) =>
      rk
        ? tf('Buddy #{rank} (Lv.{lv}, +30% Exp & candy drops)', 'Buddy #{rank} (Lv.{lv}, +30% Exp & candy drops)', {
            rank: rk,
            lv: memberLevel(tm, i)
          })
        : t('Lv.5 挂件位，无需设为伙伴', 'Lv.5 filler slot — no Buddy needed')
    );
    return { ranks: entry.r, tips: tipsEn };
  }

  const chNo = currentItem.value?.ch.chapterNo ?? 1;
  const reuse = futureReuseMap.value;
  const ranks: (number | null)[] = tm.ids.map(() => null);
  const tips: string[] = tm.ids.map(() => '');

  const scored: { idx: number; score: number; reasonParts: string[] }[] = [];
  tm.ids.forEach((pid, idx) => {
    const lv = memberLevel(tm, idx);
    if (lv <= 5) {
      tips[idx] = t('Lv.5 挂件位，无需设为伙伴', 'Lv.5 filler slot — no Buddy needed');
      return;
    }
    const status = tm.diff?.s?.[idx];
    const future = reuse.get(pid) || 0;
    let score = lv * 2 + future * 14 + (6 - idx) * 0.5;
    const reasonParts: string[] = [];

    if (status === 'new' && chNo > 1) {
      score += 35;
      reasonParts.push(tf('新入队急需补级至 Lv.{lv}', 'New slot needs Lv.{lv}', { lv }));
    } else if (status === 'evolved' || status === 'starter-evolved') {
      score += 20;
      reasonParts.push(tf('需升至 Lv.{lv} 完成进化', 'Evolves by Lv.{lv}', { lv }));
    } else if (status === 'starter') {
      score += 15;
      reasonParts.push(tf('御三家核心需升至 Lv.{lv}', 'Starter core Lv.{lv}', { lv }));
    } else {
      reasonParts.push(tf('目标 Lv.{lv}', 'Target Lv.{lv}', { lv }));
    }
    if (future > 0) reasonParts.push(tf('后续同区沿用 {n} 章', 'Reused {n} more ch.', { n: future }));

    scored.push({ idx, score, reasonParts });
  });

  scored.sort((a, b) => b.score - a.score);
  scored.forEach((item, orderIdx) => {
    const rank = orderIdx + 1;
    ranks[item.idx] = rank;
    tips[item.idx] = tf(
      '第 {rank} 顺位设伙伴（{reasons}；伙伴享 +30% 经验与定期送糖）',
      'Buddy #{rank} ({reasons}; +30% Exp & candy drops)',
      { rank, reasons: item.reasonParts.join(' · ') }
    );
  });

  return { ranks, tips };
}

const activeBuddyPlan = computed(() => (activeTeam.value ? buddyPlanForTeam(activeTeam.value) : { ranks: [], tips: [] }));

function levelRangeText(tm: TeamEntry) {
  if (!tm.levels?.length) return `Lv.${tm.level}`;
  const lo = Math.min(...tm.levels);
  const hi = Math.max(...tm.levels);
  return lo === hi ? tf('全员 Lv.{lv}', 'All Lv.{lv}', { lv: hi }) : `Lv.${lo}~${hi}`;
}

function rankLabel(tm: TeamEntry) {
  if (tm.isLeagueDefault) {
    return tf('联盟连打默认（全 {n} 章同队）', 'League Default ({n}-ch. no-swap)', {
      n: tm.leagueChapterCount || 5
    });
  }
  const r = tm.displayRank ?? tm.rank;
  return tm.isTied ? tf('并列 #{r}', 'Tied #{r}', { r }) : `#${r}`;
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

function slotBadgeText(tm: TeamEntry, idx: number, isPostLeague: boolean) {
  const lvTag = `Lv.${memberLevel(tm, idx)}`;
  if (isPostLeague) return lvTag;
  const status = tm.diff?.s?.[idx];
  switch (status) {
    case 'starter':
    case 'starter-evolved':
      return `${lvTag} ${t('御三家', 'Starter')}`;
    case 'evolved':
      return `${lvTag} ${t('进化', 'Evo')}`;
    case 'kept':
      return `${lvTag} ${t('沿用', 'Kept')}`;
    case 'new':
      return `${lvTag} ${t('新入队', 'New')}`;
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
  if (!diff || diff.f) return t('本地区起步阵容', 'Region Starter Team');
  if (isLeagueDefault && diff.c === 0) {
    return t('联盟连打 0 换人', '0 Swaps Across League');
  }
  const prefix = isLeague ? t('相对冠军之路：', 'vs. Victory Road: ') : t('相对上一章：', 'vs. Prev Ch.: ');
  if (diff.c === 0) {
    const evoCnt = diff.s.filter((s) => s === 'evolved' || s === 'starter-evolved').length;
    return evoCnt > 0
      ? `${prefix}${tf('0 换人（{n} 只进化）', '0 swaps ({n} evolved)', { n: evoCnt })}`
      : `${prefix}${t('0 换人', '0 swaps')}`;
  }
  const mapName = (n: string) => (isEn.value ? trTerm(n) : n);
  const sep = isEn.value ? ', ' : '、';
  const added = diff.a.length ? `+${diff.a.map(mapName).join(sep)}` : '';
  const removed = diff.r.length ? `-${diff.r.map(mapName).join(sep)}` : '';
  return `${prefix}${tf('沿用 {k} 只，换 {c} 只（{chg}）', 'kept {k}, swapped {c} ({chg})', {
    k: diff.k,
    c: diff.c,
    chg: [added, removed].filter(Boolean).join(' / ')
  })}`;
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
    <div class="pc-tabs pc-mobile-only" role="tablist" :aria-label="t('选择冒险地区', 'Select Region')" style="margin-bottom: 12px;">
      <button
        v-for="r in REGIONS"
        :key="r"
        type="button"
        role="tab"
        class="pc-tab"
        :class="{ active: activeRegion === r }"
        :aria-selected="activeRegion === r"
        @click="selectRegion(r)"
      >
        {{ regionName(r) }} ({{ regionCounts[r] || 0 }})
      </button>
    </div>

    <!-- 1. 开荒配置（独立面板，默认展开，可随时收起） -->
    <div v-if="currentRegionMeta" class="pc-panel">
      <div class="config-block">
        <div class="config-head">
          <div class="config-summary-line">
            <span class="config-region-title">
              {{ tf('{reg}开荒配置', '{reg} Progression Setup', { reg: regionName(activeRegion) }) }}
            </span>
            <span v-if="!configOpen && currentStarterObj" class="config-compact-pills">
              <span class="config-mini-pill">
                <img :src="spriteUrl(currentStarterObj.id)" :alt="monName(currentStarterObj.id)" width="22" height="22" class="config-mini-spr" />
                <span>{{ monName(currentStarterObj.id) }}</span>
              </span>
              <span v-if="currentFossilObj" class="config-mini-pill">
                <img :src="spriteUrl(currentFossilObj.finalId)" :alt="monName(currentFossilObj.finalId)" width="22" height="22" class="config-mini-spr" />
                <span>{{ trTerm(currentFossilObj.itemZh) }}</span>
              </span>
              <span class="config-mini-pill" :class="{ 'is-on': allowHardMons }">
                {{ t('高门槛', 'High-Barrier') }}: {{ allowHardMons ? t('开', 'On') : t('关', 'Off') }}
              </span>
            </span>
          </div>
          <button
            type="button"
            class="pc-btn pc-btn-sm"
            :aria-expanded="configOpen"
            @click="configOpen = !configOpen"
          >
            {{ configOpen ? t('收起配置', 'Done') : t('修改配置', 'Edit Setup') }}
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
              {{ t('初始御三家', 'Starter Choice') }}<template v-if="currentRegionMeta.starters.length >= 4">{{ t('（含 Esc 隐藏皮卡丘）', ' (incl. Esc Pikachu)') }}</template>
            </div>
            <div class="starter-cards-3" :class="{ 'is-4': currentRegionMeta.starters.length >= 4 }">
              <button
                v-for="st in currentRegionMeta.starters"
                :key="st.id"
                type="button"
                class="choice-card"
                :class="{ active: currentStarterId === st.id }"
                :title="st.noteZh ? t('选御三家界面按 Esc 键触发隐藏领取', 'Press Esc on starter selection to unlock') : monName(st.id)"
                @click="selectStarter(st.id)"
              >
                <img :src="spriteUrl(st.id)" :alt="monName(st.id)" width="40" height="40" class="choice-sprite" loading="lazy" />
                <div class="choice-info">
                  <div class="choice-name">{{ monName(st.id) }}</div>
                  <div class="choice-sub">
                    <span
                      v-for="tp in st.types"
                      :key="tp"
                      class="pc-type-pill"
                      :data-type="tp"
                      :style="{ backgroundColor: getTypeColor(tp), color: getTypeTextColor(tp) }"
                    >
                      {{ getTypeLabel(tp) }}
                    </span>
                  </div>
                  <span v-if="st.noteZh" class="choice-note">{{ t(st.noteZh, 'Press Esc') }}</span>
                </div>
              </button>
            </div>
          </div>

          <div v-if="currentRegionMeta.fossil" class="picker-group">
            <div class="picker-label">
              {{
                tf('本区化石（Ch.{c} {loc}', 'Region Fossil (Ch.{c} {loc}', {
                  c: currentRegionMeta.fossil.chapterNo,
                  loc: trTerm(currentRegionMeta.fossil.locationZh)
                })
              }}<template v-if="currentRegionMeta.fossil.reviveChapterNo">{{
                tf(' · Ch.{c} {loc}复活', ' · Revive Ch.{c} {loc}', {
                  c: currentRegionMeta.fossil.reviveChapterNo,
                  loc: trTerm(currentRegionMeta.fossil.reviveLocationZh || '')
                })
              }}</template>{{ t('）', ')') }}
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
                <img :src="spriteUrl(fc.finalId)" :alt="monName(fc.finalId)" width="40" height="40" class="choice-sprite" loading="lazy" />
                <div class="choice-info">
                  <div class="choice-name">{{ trTerm(fc.itemZh) }} → {{ monName(fc.finalId) }}</div>
                  <div class="pc-meta fossil-stats-line">
                    <template v-if="currentRegionMeta.branchSummary?.[makeBranchKey(currentStarterId, fc.item)]">
                      <span class="fossil-stat-pair">
                        {{ t('联盟 Lv.100', 'League Lv.100') }}
                        <strong>{{ currentRegionMeta.branchSummary[makeBranchKey(currentStarterId, fc.item)].leagueLv100WinRate }}%</strong>
                      </span>
                      <span class="fossil-stat-sep" aria-hidden="true">·</span>
                      <span class="fossil-stat-pair">
                        {{ t('压力', 'Stress') }} Lv.{{ currentRegionMeta.branchSummary[makeBranchKey(currentStarterId, fc.item)].leagueStressLevel }}
                        <strong>{{ currentRegionMeta.branchSummary[makeBranchKey(currentStarterId, fc.item)].leagueStressWinRate }}%</strong>
                      </span>
                    </template>
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div class="picker-group">
            <div class="picker-label">{{ t('高门槛获取开关', 'High-Barrier Pool') }}</div>
            <label class="hard-toggle" :class="{ on: allowHardMons }">
              <input v-model="allowHardMons" type="checkbox" class="hard-checkbox" />
              <span class="toggle-track"><span class="toggle-thumb" /></span>
              <span class="toggle-body">
                <span class="toggle-title">
                  {{
                    allowHardMons
                      ? t('已启用（含联系绳 / 地下道具 / 游戏城 / 交换）', 'Enabled (Link Cord / Underground / Casino / Trade)')
                      : t('已停用（仅野生 / 赠送 / 游戏币商店）', 'Disabled (Wild / Gift / Gold Shop only)')
                  }}
                </span>
                <span class="pc-meta">
                  {{
                    allowHardMons
                      ? t('开放联系绳进化（胡地/怪力等）、地下通道道具、游戏城与 NPC 交换', 'Includes Linking Cord evolutions, Underground items, Game Corner, and NPC trades')
                      : t('保留游戏币可买进化石与主线拾取道具，排除联系绳与游戏城等', 'Keeps shop evolution stones and story items; excludes Linking Cord and Game Corner')
                  }}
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
          <span class="chapter-panel-title">{{ tf('{reg}章节地图', '{reg} Chapters', { reg: regionName(activeRegion) }) }}</span>
          <span class="pc-meta">{{ tf('共 {n} 章', '{n} chapters', { n: regionCounts[activeRegion] || 0 }) }}</span>
          <span v-if="currentItem && !chapterListOpen" class="chapter-current-chip">
            <span
              class="cp-dot"
              :style="{ backgroundColor: getTypeColor(currentItem.br?.leaderType || '') }"
            />
            <strong>Ch.{{ currentItem.ch.chapterNo }} {{ chName(currentItem.ch) }}</strong>
            <span class="pc-meta">
              <template v-if="showLeaderSuffix">{{ chLeader(currentItem.br) }} · </template>
              {{ t('上限', 'Cap') }} Lv.{{ currentItem.br?.chapterCap ?? currentItem.ch.chapterCap ?? 100 }}
            </span>
          </span>
        </div>

        <div class="picker-actions">
          <input
            v-model="searchQuery"
            class="pc-input picker-search"
            type="search"
            :placeholder="t('搜索章号 / 道馆 / 馆主', 'Search chapter / gym / leader')"
            :aria-label="t('搜索章号、道馆或馆主', 'Search chapter, gym, or leader')"
          />
          <button v-if="searchQuery" type="button" class="pc-btn pc-btn-sm" @click="clearSearch">
            {{ t('清空', 'Clear') }}
          </button>
          <div class="chapter-nav-btns">
            <button
              type="button"
              class="pc-btn"
              :disabled="!prevChapter"
              @click="prevChapter && (selectedChapterNo = prevChapter.ch.chapterNo)"
            >
              {{ t('← 上一章', '← Prev') }}
            </button>
            <button
              type="button"
              class="pc-btn"
              :disabled="!nextChapter"
              @click="nextChapter && (selectedChapterNo = nextChapter.ch.chapterNo)"
            >
              {{ t('下一章 →', 'Next →') }}
            </button>
          </div>
          <button
            type="button"
            class="pc-btn"
            :aria-expanded="chapterListOpen"
            @click="chapterListOpen = !chapterListOpen"
          >
            {{ chapterListOpen ? t('收起地图', 'Hide Map') : t('展开地图', 'Show Map') }}
          </button>
        </div>
      </div>

      <!-- 展开后的大卡片章节网格 -->
      <div v-if="chapterListOpen" class="chapter-grid-wrap">
        <div v-if="!regionChapters.length" class="pc-empty">
          {{ t('没有匹配的章节。清空搜索词后可查看当前地区全部章节。', 'No matching chapters. Clear search to view all chapters in this region.') }}
        </div>
        <div v-else class="chapter-grid" role="listbox" :aria-label="t('章节地图列表', 'Chapter list')">
          <button
            v-for="{ ch, br } in regionChapters"
            :key="ch.chapterNo"
            type="button"
            role="option"
            :aria-selected="currentItem?.ch.chapterNo === ch.chapterNo"
            :title="chRoute(ch) || chName(ch)"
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
                <span v-if="ch.isLeague" class="pc-badge pc-badge-purple cc-tag">{{ t('联盟', 'League') }}</span>
                <span v-else-if="ch.isPostLeague" class="pc-badge pc-badge-warn cc-tag">{{ t('终局', 'Post') }}</span>
              </span>
              <span class="cc-cap">Lv.{{ br?.chapterCap ?? ch.chapterCap ?? 100 }}</span>
            </div>
            <div class="cc-name">{{ chName(ch) }}</div>
            <div class="cc-sub">
              {{ chLeader(br) || t('首领战', 'Boss') }}<template v-if="br?.leaderType"> · {{ getTypeLabel(br.leaderType) }}</template>
            </div>
          </button>
        </div>
      </div>
      <!-- 收起地图时的单行横向快捷章节条 -->
      <div v-else-if="regionChapters.length" class="chapter-quick-strip" role="listbox" :aria-label="t('章节快捷切换条', 'Quick chapter strip')">
        <button
          v-for="{ ch, br } in regionChapters"
          :key="`qs-${ch.chapterNo}`"
          type="button"
          role="option"
          :aria-selected="currentItem?.ch.chapterNo === ch.chapterNo"
          class="chapter-strip-pill"
          :class="{ active: currentItem?.ch.chapterNo === ch.chapterNo }"
          @click="selectChapter(ch.chapterNo)"
        >
          <span class="cp-dot" :style="{ backgroundColor: getTypeColor(br?.leaderType || '') }" />
          <span class="csp-no">Ch.{{ ch.chapterNo }}</span>
          <span class="csp-name">{{ chName(ch) }}</span>
        </button>
      </div>
    </div>
    <div v-if="currentItem && currentItem.br" class="pc-panel">
      <div class="pc-hero-banner">
        <div class="hero-left">
          <div class="pc-meta">
            {{ regionName(currentItem.ch.region) }} · {{ tf('第 {n} 章', 'Chapter {n}', { n: currentItem.ch.chapterNo }) }}
            <template v-if="currentItem.ch.isLeague"> · {{ t('联盟不切队', 'No-Swap League') }}</template>
            <template v-else-if="currentItem.ch.isPostLeague"> · {{ t('联盟后终局章（跨区合池）', 'Post-League (Cross-Region Pool)') }}</template>
            <template v-else> · {{ tf('合法池 {n} 种', 'Legal pool: {n}', { n: currentItem.br.legalPoolSize }) }}</template>
            <template v-if="currentBranchSummary && !currentItem.ch.isPostLeague">
              · {{ tf('跨章平均沿用 {n}/6 只', 'Avg kept: {n}/6 per ch.', { n: currentBranchSummary.avgKept }) }}
            </template>
          </div>
          <h2 class="hero-title">
            {{ chName(currentItem.ch) }}
            <span v-if="showLeaderSuffix" class="hero-leader">
              · {{ chLeader(currentItem.br) }}
            </span>
          </h2>
          <div class="hero-route">{{ chRoute(currentItem.ch) }}</div>

          <div v-if="currentItem.br.weaknesses?.length" class="weakness-row">
            <span class="pc-meta">{{ t('敌方弱点：', 'Weaknesses: ') }}</span>
            <span
              v-for="w in currentItem.br.weaknesses"
              :key="w.type"
              class="pc-type-pill"
              :data-type="w.type"
              :style="{ backgroundColor: getTypeColor(w.type), color: getTypeTextColor(w.type) }"
            >
              {{ getTypeLabel(w.type) }} {{ w.weakCount }}/{{ currentItem.br.enemyTeam.length }}
            </span>
          </div>
        </div>

        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('等级上限', 'Level Cap') }}</div>
            <div class="pc-kpi-val">Lv.{{ currentItem.br.chapterCap ?? currentItem.ch.chapterCap ?? 100 }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('方案总经验', 'Total Exp') }}</div>
            <div class="pc-kpi-val" :title="activeTeam?.totalXp?.toLocaleString()">
              {{ formatXp(activeTeam?.totalXp) }}
            </div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('完整通关率', 'Win Rate') }}</div>
            <div class="pc-kpi-val" :class="(activeTeam?.winRate ?? 0) >= 80 ? 'ok' : 'warn'">
              {{ activeTeam ? `${activeTeam.winRate}%` : '-' }}
            </div>
          </div>
        </div>
      </div>

      <!-- 精简化石分支条 -->
      <div v-if="fossilContext?.shouldShowBanner && !currentItem.ch.isPostLeague" class="fossil-note">
        <span class="fossil-note-text">
          {{
            tf('化石分支：{item} → {mon}', 'Fossil: {item} → {mon}', {
              item: trTerm(fossilContext.curChoice.itemZh),
              mon: monName(fossilContext.curChoice.finalId)
            })
          }}<template v-if="fossilContext.isBeforeFossilChapter">
            {{
              tf('（Ch.{ch} 二选一', ' (Ch.{ch} pick', { ch: fossilContext.fossil.chapterNo })
            }}<template v-if="fossilContext.fossil.reviveChapterNo">{{
              tf(' / Ch.{ch} 复活', ' / Ch.{ch} revive', { ch: fossilContext.fossil.reviveChapterNo })
            }}</template>{{ t('）', ')') }}
          </template>
          <template v-else-if="fossilContext.inActiveTeam">
            {{ t('（当前阵容含此化石）', ' (in current team)') }}
          </template>
        </span>
        <button
          v-if="fossilContext.altChoice"
          type="button"
          class="pc-btn pc-btn-sm"
          @click="selectFossil(fossilContext.altChoice.item)"
        >
          {{ tf('改用{item}', 'Switch to {item}', { item: trTerm(fossilContext.altChoice.itemZh) }) }}
        </button>
      </div>

      <!-- 当前选中方案 6 槽大卡 -->
      <div v-if="activeTeam" class="pc-section-box">
        <div class="pc-section-title">
          <div class="section-title-left">
            <span class="team-heading">
              {{ rankLabel(activeTeam) }} ({{ levelRangeText(activeTeam) }})
            </span>
            <span v-if="activeTeam.diff && !currentItem.ch.isPostLeague" class="pc-meta">
              {{ diffSummaryText(activeTeam.diff, currentItem.ch.isLeague, activeTeam.isLeagueDefault) }}
            </span>
            <span
              class="buddy-legend-chip"
              :title="t('按原版伙伴公式（+30% 经验 + 稀有度送糖）逐位实测推图深度排序：优先将 ♥伙伴① 设为伙伴，能让队伍以最高效率推进更远关卡', 'Tested per slot with Buddy (+30% Exp & rarity candy drops): set ♥ Buddy ① first for maximum stage push efficiency')"
            >
              {{ t('♥ 伙伴①→⑥ 推图伙伴顺位', '♥ Buddy ①→⑥ Priority') }}
            </span>
          </div>
          <button
            type="button"
            class="pc-btn pc-btn-sm"
            @click="copyTeam(`ch-${currentItem.ch.chapterNo}-${activeTeam.rank}`, activeTeam)"
          >
            {{ copiedKey === `ch-${currentItem.ch.chapterNo}-${activeTeam.rank}` ? t('已复制', 'Copied') : t('复制阵容', 'Copy Team') }}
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
            <span>{{ tf('本阶段配队 Top {n}', 'Top {n} Teams', { n: rawTeams.length }) }}</span>
            <span class="pc-meta">
              {{
                leagueDefaultTeam
                  ? tf('默认全 {n} 章同队，单章可任选', 'Default {n}-ch. no-swap team; single-chapter options below', {
                      n: leagueDefaultTeam.leagueChapterCount || 5
                    })
                  : t('通关率 ≥ 80% 最低总经验排序', 'Sorted by lowest total Exp with ≥ 80% win rate')
              }}<template v-if="onlyEasyObtain"> · {{ tf('已筛出 {n} 套', '{n} shown', { n: allTeams.length }) }}</template>
            </span>
          </div>

          <div class="schemes-controls">
            <div class="size-control">
              <span class="pc-meta">{{ t('图标', 'Size') }}</span>
              <div class="pc-seg" role="group" :aria-label="t('配队图标尺寸', 'Team icon size')">
                <button
                  v-for="sz in ICON_SIZES"
                  :key="sz.key"
                  type="button"
                  class="pc-seg-btn size-seg-btn"
                  :class="{ active: teamIconSize === sz.key }"
                  @click="teamIconSize = sz.key"
                >
                  {{ isEn ? sz.en : sz.zh }}
                </button>
              </div>
            </div>

            <label class="ease-filter">
              <input v-model="onlyEasyObtain" type="checkbox" />
              <span>{{ t('仅无季节/天气限制', 'No season/weather lock') }}</span>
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
                {{ tf('通关率 {r}%', 'Win {r}%', { r: leagueDefaultTeam.winRate }) }}
              </span>
              <span class="pc-meta" :title="`${leagueDefaultTeam.totalXp?.toLocaleString()} XP`">
                {{ formatXp(leagueDefaultTeam.totalXp) }} · {{ tf('{n} 回合', '{n} turns', { n: leagueDefaultTeam.avgTurns }) }}
                <template v-if="leagueDefaultTeam.diff && !leagueDefaultTeam.diff.f">
                  · {{ leagueDefaultTeam.diff.c === 0 ? t('0 换人', '0 swaps') : tf('换 {c} 只', '{c} swaps', { c: leagueDefaultTeam.diff.c }) }}
                </template>
              </span>
              <span v-if="leagueDefaultTeam.isEasyObtain" class="pc-tag">{{ t('随时可抓', 'Anytime') }}</span>
              <span
                v-else-if="teamRestrictedTags(leagueDefaultTeam).length"
                class="pc-tag"
                :title="teamRestrictedTags(leagueDefaultTeam).join(isEn ? ', ' : '、')"
              >
                {{
                  leagueDefaultTeam.hasSeasonOrWeather
                    ? `${t('限时：', 'Timed: ')}${teamRestrictedTags(leagueDefaultTeam).join(isEn ? ', ' : '、')}`
                    : teamRestrictedTags(leagueDefaultTeam).join(isEn ? ', ' : '、')
                }}
              </span>
            </div>
            <button
              type="button"
              class="pc-btn pc-btn-sm"
              @click.stop="copyTeam(`league-default-${currentItem.ch.chapterNo}`, leagueDefaultTeam)"
            >
              {{ copiedKey === `league-default-${currentItem.ch.chapterNo}` ? t('已复制', 'Copied') : t('复制', 'Copy') }}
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
          <span>{{ tf('当前 {n} 套单章方案均含季节或天气限定宝可梦。', 'All {n} chapter teams use seasonal or weather-locked Pokémon.', { n: rawTeams.length }) }}</span>
          <button type="button" class="pc-btn pc-btn-sm" @click="onlyEasyObtain = false">
            {{ t('显示全部方案', 'Show All Teams') }}
          </button>
        </div>

        <div v-else class="schemes-list">
          <div
            v-for="tm in allTeams"
            :key="tm.rank"
            class="scheme-row"
            :class="{ active: activeTeamRank === tm.rank }"
            role="button"
            tabindex="0"
            @click="activeTeamRank = tm.rank"
            @keydown.enter="activeTeamRank = tm.rank"
            @keydown.space.prevent="activeTeamRank = tm.rank"
          >
            <div class="scheme-head">
              <div class="scheme-meta">
                <span class="scheme-rank">{{ rankLabel(tm) }}</span>
                <span class="pc-badge" :class="tm.winRate >= 80 ? 'pc-badge-ok' : 'pc-badge-warn'">
                  {{ tf('通关率 {r}%', 'Win {r}%', { r: tm.winRate }) }}
                </span>
                <span class="pc-meta" :title="`${tm.totalXp?.toLocaleString()} XP`">
                  {{ formatXp(tm.totalXp) }} · {{ tf('{n} 回合', '{n} turns', { n: tm.avgTurns }) }}
                  <template v-if="tm.diff && !tm.diff.f && !currentItem.ch.isPostLeague">
                    · {{ tm.diff.c === 0 ? t('0 换人', '0 swaps') : tf('换 {c} 只', '{c} swaps', { c: tm.diff.c }) }}
                  </template>
                </span>
                <span v-if="tm.isEasyObtain" class="pc-tag">{{ t('随时可抓', 'Anytime') }}</span>
                <span
                  v-else-if="teamRestrictedTags(tm).length"
                  class="pc-tag"
                  :title="teamRestrictedTags(tm).join(isEn ? ', ' : '、')"
                >
                  {{
                    tm.hasSeasonOrWeather
                      ? `${t('限时：', 'Timed: ')}${teamRestrictedTags(tm).join(isEn ? ', ' : '、')}`
                      : teamRestrictedTags(tm).join(isEn ? ', ' : '、')
                  }}
                </span>
              </div>
              <button
                type="button"
                class="pc-btn pc-btn-sm"
                @click.stop="copyTeam(`row-${currentItem.ch.chapterNo}-${tm.rank}`, tm)"
              >
                {{ copiedKey === `row-${currentItem.ch.chapterNo}-${tm.rank}` ? t('已复制', 'Copied') : t('复制', 'Copy') }}
              </button>
            </div>

            <TeamAvatarStrip
              :ids="tm.ids"
              :names="tm.ids.map((id) => monName(id))"
              :captions="tm.ids.map((_, i) => `Lv.${memberLevel(tm, i)}`)"
              :highlights="tm.ids.map((_, i) => tm.diff?.s?.[i] === 'new')"
              :buddy-ranks="buddyPlanForTeam(tm).ranks"
              :buddy-tips="buddyPlanForTeam(tm).tips"
              show-order
            />
          </div>
        </div>
      </div>

      <!-- 敌方首领阵容 -->
      <div v-if="currentItem.br.enemyTeam?.length" class="pc-section-box">
        <div class="pc-section-title">
          <span>{{ t('敌方首领阵容', 'Enemy Lineup') }}</span>
          <span class="pc-meta">{{ chLeader(currentItem.br) || chName(currentItem.ch) }} · {{ tf('共 {n} 只', '{n} Pokémon', { n: currentItem.br.enemyTeam.length }) }}</span>
        </div>
        <div class="enemy-grid">
          <PokemonSlot
            v-for="(foe, idx) in currentItem.br.enemyTeam"
            :key="`${currentItem.ch.chapterNo}-foe-${foe.id}-${idx}`"
            :id="foe.id"
            :name="monName(foe.id)"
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

/* 单行精简开荒配置摘要栏 */
.config-compact-pills {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.config-mini-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px 2px 5px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--pc-surface);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--vp-c-text-1);
  box-shadow: var(--pc-shadow-xs);
}

.config-mini-pill:not(:has(img)) {
  padding-left: 9px;
  color: var(--pc-muted);
}

.config-mini-pill.is-on {
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 45%, var(--pc-border));
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.config-mini-spr {
  width: 22px;
  height: 22px;
  object-fit: contain;
  image-rendering: pixelated;
}

/* 修复化石卡片副标题末尾 100% 孤立折行 */
.fossil-stats-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 6px;
  line-height: 1.45;
}

.fossil-stat-pair {
  white-space: nowrap;
}

.fossil-stat-pair strong {
  color: var(--vp-c-text-1);
  font-weight: 700;
}

.fossil-stat-sep {
  opacity: 0.5;
}

/* 收起地图时的单行横向快捷章节条 */
.chapter-quick-strip {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  padding-bottom: 4px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.chapter-strip-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--pc-surface);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: border-color 0.16s var(--pc-ease), background-color 0.16s var(--pc-ease), color 0.16s var(--pc-ease);
}

.chapter-strip-pill:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.chapter-strip-pill.active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.chapter-strip-pill.active .csp-no {
  color: rgba(255, 255, 255, 0.85);
}

.csp-no {
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}
</style>
