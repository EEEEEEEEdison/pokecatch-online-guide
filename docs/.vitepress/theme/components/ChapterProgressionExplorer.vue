<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import chaptersData from '../../data/chapters.json';
import { getTypeTextColor } from '../utils/typeColor';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import {
  progressionRegion,
  type RegionKey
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
const selectedChapterNo = ref(1);
const activeTeamRank = ref(1);
const copiedKey = ref('');

// 开荒配置默认收起为左栏单行摘要；展开后桌面端在右栏顶部、移动端在摘要下方
const configOpen = ref(false);
const isNarrow = ref(false);
const chapterListEl = ref<HTMLElement | null>(null);
let narrowMql: MediaQueryList | null = null;

function syncNarrow() {
  isNarrow.value = Boolean(narrowMql?.matches);
}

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
  narrowMql = window.matchMedia('(max-width: 959px)');
  syncNarrow();
  narrowMql.addEventListener('change', syncNarrow);
  nextTick(revealActiveChapter);
});

onBeforeUnmount(() => {
  narrowMql?.removeEventListener('change', syncNarrow);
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

const regionChapters = computed(() =>
  chapters
    .filter((ch) => ch.region === activeRegion.value)
    .map((ch) => ({ ch, br: getChapterBranch(ch) }))
);

// 左栏章节列表按 道馆 / 联盟 / 终局 分组
const chapterGroups = computed(() => {
  const groups = [
    { key: 'gym', label: t('道馆', 'Gyms'), items: [] as typeof regionChapters.value },
    { key: 'league', label: t('联盟', 'League'), items: [] as typeof regionChapters.value },
    { key: 'post', label: t('终局', 'Post-League'), items: [] as typeof regionChapters.value }
  ];
  for (const item of regionChapters.value) {
    const g = item.ch.isPostLeague ? groups[2] : item.ch.isLeague ? groups[1] : groups[0];
    g.items.push(item);
  }
  return groups.filter((g) => g.items.length);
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

// 只滚动章节列表容器，让当前章节可见（不滚动页面）
function revealActiveChapter() {
  const list = chapterListEl.value;
  const item = list?.querySelector<HTMLElement>('.pc-ch-row.active');
  if (!list || !item) return;
  const box = list.getBoundingClientRect();
  const rect = item.getBoundingClientRect();
  const stickyHead = item.closest('.pc-ch-group')?.querySelector<HTMLElement>('.pc-ch-group-head');
  const headH = !isNarrow.value && stickyHead ? stickyHead.offsetHeight : 0;
  if (rect.top < box.top + headH) list.scrollTop += rect.top - box.top - headH - 6;
  else if (rect.bottom > box.bottom) list.scrollTop += rect.bottom - box.bottom + 6;
  if (rect.left < box.left) list.scrollLeft += rect.left - box.left - 8;
  else if (rect.right > box.right) list.scrollLeft += rect.right - box.right + 8;
}

watch([selectedChapterNo, activeRegion, isNarrow], () => nextTick(revealActiveChapter));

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
  return raw.filter((t) => !t.hasSeasonOrWeather);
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

// 合并后的配队列表：联盟默认（选中键 0）置顶，其余按显示顺序编号 #1 #2 …
const displayTeams = computed(() => {
  const list: { tm: TeamEntry; selKey: number; isDefault: boolean; label: string }[] = [];
  if (leagueDefaultTeam.value) {
    list.push({ tm: leagueDefaultTeam.value, selKey: 0, isDefault: true, label: rankLabel(leagueDefaultTeam.value) });
  }
  allTeams.value.forEach((tm, i) => list.push({ tm, selKey: tm.rank, isDefault: false, label: `#${i + 1}` }));
  return list;
});

function selectTeam(selKey: number) {
  activeTeamRank.value = selKey;
}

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
  return `${import.meta.env.BASE_URL}sprites/pokemon/${dexId}.png`;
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

function rankLabel(tm: TeamEntry) {
  return tf('联盟连打默认（全 {n} 章同队）', 'League Default ({n}-ch. no-swap)', {
    n: tm.leagueChapterCount || 5
  });
}

// 队伍头部的短标签：随时可抓 / 限时 N 只 / 限制 N 只，完整清单放 title
function restrictShortText(tm: TeamEntry) {
  if (tm.isEasyObtain) return t('随时可抓', 'Anytime');
  const n = teamRestrictedTags(tm).length;
  if (!n) return '';
  return tm.hasSeasonOrWeather ? tf('限时 {n} 只', '{n} timed', { n }) : tf('限制 {n} 只', '{n} restricted', { n });
}

function restrictFullText(tm: TeamEntry) {
  return teamRestrictedTags(tm).join(isEn.value ? ', ' : '、');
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
    <div class="pc-layout">
      <!-- 左栏：开荒配置摘要 + 当前地区章节列表（移动端为摘要 + 横向章节条） -->
      <aside class="pc-panel pc-side" :aria-label="tf('{reg}章节', '{reg} Chapters', { reg: regionName(activeRegion) })">
        <div v-if="currentRegionMeta" class="pc-config-summary">
          <img
            v-if="currentStarterObj"
            :src="spriteUrl(currentStarterObj.id)"
            alt=""
            width="22"
            height="22"
            class="pc-config-spr"
          />
          <span
            class="pc-config-text"
            :title="[
              currentStarterObj ? monName(currentStarterObj.id) : '',
              currentFossilObj ? trTerm(currentFossilObj.itemZh) : '',
              `${t('高门槛', 'High-Barrier')} ${allowHardMons ? t('开', 'On') : t('关', 'Off')}`
            ].filter(Boolean).join(' · ')"
          >
            <template v-if="currentStarterObj">{{ monName(currentStarterObj.id) }}</template>
            <template v-if="currentFossilObj"> · {{ trTerm(currentFossilObj.itemZh) }}</template>
            · <span :class="{ 'pc-config-on': allowHardMons }">{{ t('高门槛', 'High-Barrier') }}{{ allowHardMons ? t('开', ' On') : t('关', ' Off') }}</span>
          </span>
          <button
            type="button"
            class="pc-btn pc-btn-sm pc-config-edit"
            :aria-expanded="configOpen"
            aria-controls="pc-config-editor"
            @click="configOpen = !configOpen"
          >
            {{ configOpen ? t('收起', 'Close') : t('修改', 'Edit') }}
          </button>
        </div>

        <!-- 移动端：配置编辑器传送到此处（摘要正下方） -->
        <div v-show="isNarrow && configOpen" id="pc-config-slot-narrow" />

        <div ref="chapterListEl" class="pc-ch-list">
          <div
            v-for="g in chapterGroups"
            :key="g.key"
            class="pc-ch-group"
            role="group"
            :aria-label="g.label"
          >
            <div class="pc-ch-group-head" aria-hidden="true">{{ g.label }}</div>
            <button
              v-for="{ ch, br } in g.items"
              :key="ch.chapterNo"
              type="button"
              class="pc-ch-row"
              :class="{ active: currentItem?.ch.chapterNo === ch.chapterNo }"
              :aria-current="currentItem?.ch.chapterNo === ch.chapterNo ? 'true' : undefined"
              :title="chRoute(ch) || chName(ch)"
              @click="selectChapter(ch.chapterNo)"
            >
              <span class="cp-dot" :style="{ backgroundColor: getTypeColor(br?.leaderType || '') }" />
              <span class="pc-ch-no">Ch.{{ ch.chapterNo }}</span>
              <span class="pc-ch-name">{{ chName(ch) }}</span>
              <span class="pc-ch-cap">Lv.{{ br?.chapterCap ?? ch.chapterCap ?? 100 }}</span>
            </button>
          </div>
        </div>
      </aside>

      <!-- 右栏：配置编辑器（展开时）、章节头、配队列表 -->
      <section class="pc-main">
        <Teleport v-if="configOpen && currentRegionMeta" defer to="#pc-config-slot-narrow" :disabled="!isNarrow">
          <div id="pc-config-editor" class="pc-config-editor" :class="{ 'pc-panel': !isNarrow }">
            <div class="config-editor-head">
              <span class="config-region-title">
                {{ tf('{reg}开荒配置', '{reg} Progression Setup', { reg: regionName(activeRegion) }) }}
              </span>
              <button type="button" class="pc-btn pc-btn-sm" @click="configOpen = false">
                {{ t('完成', 'Done') }}
              </button>
            </div>

            <div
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
                    :aria-pressed="currentStarterId === st.id"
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
                    :aria-pressed="currentFossilItem === fc.item"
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
                  </span>
                </label>
              </div>
            </div>
          </div>
        </Teleport>

        <template v-if="currentItem && currentItem.br">
          <!-- 章节头：标题、上限、路线、弱点、对手、化石提示 -->
          <div class="pc-panel pc-chapter-head">
            <div class="hero-title-row">
              <h2 class="hero-title">
                {{ chName(currentItem.ch) }}
                <span v-if="showLeaderSuffix" class="hero-leader">· {{ chLeader(currentItem.br) }}</span>
              </h2>
              <span v-if="currentItem.ch.isLeague" class="pc-tag">{{ t('联盟不切队', 'No-Swap League') }}</span>
              <span v-else-if="currentItem.ch.isPostLeague" class="pc-tag">
                {{ t('联盟后终局章（跨区合池）', 'Post-League (Cross-Region Pool)') }}
              </span>
              <span class="pc-meta hero-cap">
                {{ t('上限', 'Cap') }} Lv.{{ currentItem.br.chapterCap ?? currentItem.ch.chapterCap ?? 100 }}
              </span>
            </div>
            <div class="hero-route">{{ chRoute(currentItem.ch) }}</div>

            <div v-if="currentItem.br.weaknesses?.length" class="hero-row">
              <span class="pc-meta hero-row-label">{{ t('弱点', 'Weak') }}</span>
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

            <div v-if="currentItem.br.enemyTeam?.length" class="hero-row">
              <span class="pc-meta hero-row-label">{{ t('对手', 'Foes') }}</span>
              <TeamAvatarStrip
                :ids="currentItem.br.enemyTeam.map((foe) => foe.id)"
                :names="currentItem.br.enemyTeam.map((foe) => monName(foe.id))"
                :captions="currentItem.br.enemyTeam.map((foe) => `Lv.${foe.level}`)"
                :aria-label="t('敌方首领阵容', 'Enemy Lineup')"
                class="hero-foes"
                size="sm"
              />
            </div>

            <div v-if="fossilContext?.shouldShowBanner && !currentItem.ch.isPostLeague" class="hero-fossil">
              <span class="pc-meta">
                {{
                  tf('化石：{item} → {mon}', 'Fossil: {item} → {mon}', {
                    item: trTerm(fossilContext.curChoice.itemZh),
                    mon: monName(fossilContext.curChoice.finalId)
                  })
                }}<template v-if="fossilContext.isBeforeFossilChapter">{{
                  tf('（Ch.{ch} 二选一', ' (Ch.{ch} pick', { ch: fossilContext.fossil.chapterNo })
                }}<template v-if="fossilContext.fossil.reviveChapterNo">{{
                  tf(' / Ch.{ch} 复活', ' / Ch.{ch} revive', { ch: fossilContext.fossil.reviveChapterNo })
                }}</template>{{ t('）', ')') }}</template><template v-else-if="fossilContext.inActiveTeam">{{
                  t('（当前阵容含此化石）', ' (in current team)')
                }}</template>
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
          </div>

          <!-- 配队列表：选中队伍展开 6 槽，其余折叠为一行头像 -->
          <div v-if="rawTeams.length || leagueDefaultTeam" class="pc-panel">
            <div class="schemes-toolbar">
              <div class="schemes-toolbar-left">
                <span class="schemes-title">{{ tf('本阶段配队 Top {n}', 'Top {n} Teams', { n: rawTeams.length }) }}</span>
                <span v-if="leagueDefaultTeam" class="pc-meta">
                  {{
                    tf('默认全 {n} 章同队，单章可任选', 'Default {n}-ch. no-swap team; single-chapter options below', {
                      n: leagueDefaultTeam.leagueChapterCount || 5
                    })
                  }}
                </span>
                <span v-if="onlyEasyObtain" class="pc-meta">{{ tf('已筛出 {n} 套', '{n} shown', { n: allTeams.length }) }}</span>
              </div>
              <label class="ease-filter">
                <input v-model="onlyEasyObtain" type="checkbox" />
                <span>{{ t('仅无季节/天气限制', 'No season/weather lock') }}</span>
              </label>
            </div>

            <div class="schemes-list">
              <template v-for="row in displayTeams" :key="row.isDefault ? 'league-default' : `team-${row.tm.rank}`">
                <!-- 展开：当前选中队伍 -->
                <div
                  v-if="activeTeam === row.tm"
                  class="scheme-row is-expanded active"
                  :class="{ 'league-default-row': row.isDefault }"
                >
                  <div class="scheme-head">
                    <div class="scheme-meta">
                      <span v-if="row.isDefault" class="pc-badge pc-badge-purple">{{ row.label }}</span>
                      <span v-else class="scheme-rank">{{ row.label }}</span>
                      <span class="pc-badge" :class="row.tm.winRate >= 80 ? 'pc-badge-ok' : 'pc-badge-warn'">
                        {{ tf('通关率 {r}%', 'Win {r}%', { r: row.tm.winRate }) }}
                      </span>
                      <span v-if="restrictShortText(row.tm)" class="pc-tag" :title="restrictFullText(row.tm) || undefined">
                        {{ restrictShortText(row.tm) }}
                      </span>
                      <span class="buddy-legend-chip" :title="t('优先把 ♥伙伴① 设为伙伴', 'Set ♥ Buddy ① first')">
                        {{ t('♥ 伙伴顺位 ①→⑥', '♥ Buddy Priority ①→⑥') }}
                      </span>
                      <span v-if="row.tm.diff && !currentItem.ch.isPostLeague" class="pc-meta">
                        {{ diffSummaryText(row.tm.diff, currentItem.ch.isLeague, row.isDefault || row.tm.isLeagueDefault) }}
                      </span>
                    </div>
                    <button
                      type="button"
                      class="pc-btn pc-btn-sm"
                      @click="copyTeam(`team-${currentItem.ch.chapterNo}-${row.selKey}`, row.tm)"
                    >
                      {{ copiedKey === `team-${currentItem.ch.chapterNo}-${row.selKey}` ? t('已复制', 'Copied') : t('复制阵容', 'Copy Team') }}
                    </button>
                  </div>

                  <div v-if="!row.tm.isEasyObtain && restrictFullText(row.tm)" class="pc-meta scheme-restrict">
                    {{ row.tm.hasSeasonOrWeather ? t('限时：', 'Timed: ') : t('获取限制：', 'Restricted: ') }}{{ restrictFullText(row.tm) }}
                  </div>

                  <div class="pc-team-grid-6">
                    <PokemonSlot
                      v-for="(pid, idx) in row.tm.ids"
                      :key="`${currentItem.ch.chapterNo}-${currentBranchKey}-${row.selKey}-${pid}-${idx}`"
                      :id="pid"
                      :name="monName(pid)"
                      :slot-no="idx + 1"
                      :badge-text="slotBadgeText(row.tm, idx, currentItem.ch.isPostLeague)"
                      :badge-tone="slotBadgeTone(row.tm.diff?.s?.[idx])"
                      :sub-text="monSource(row.tm, idx)"
                      :highlight="row.tm.diff?.s?.[idx] === 'starter' || row.tm.diff?.s?.[idx] === 'starter-evolved'"
                      :buddy-rank="activeBuddyPlan.ranks[idx]"
                      :buddy-tip="activeBuddyPlan.tips[idx]"
                      :show-buddy-skip="true"
                      variant="card"
                    />
                  </div>
                </div>

                <!-- 折叠：点击或 Enter/Space 选中并展开 -->
                <div
                  v-else
                  class="scheme-row"
                  :class="{ 'league-default-row': row.isDefault }"
                  role="button"
                  tabindex="0"
                  aria-expanded="false"
                  @click="selectTeam(row.selKey)"
                  @keydown.enter.self="selectTeam(row.selKey)"
                  @keydown.space.self.prevent="selectTeam(row.selKey)"
                >
                  <div class="scheme-head">
                    <div class="scheme-meta">
                      <span v-if="row.isDefault" class="pc-badge pc-badge-purple">{{ row.label }}</span>
                      <span v-else class="scheme-rank">{{ row.label }}</span>
                      <span class="pc-badge" :class="row.tm.winRate >= 80 ? 'pc-badge-ok' : 'pc-badge-warn'">
                        {{ tf('通关率 {r}%', 'Win {r}%', { r: row.tm.winRate }) }}
                      </span>
                      <span v-if="restrictShortText(row.tm)" class="pc-tag" :title="restrictFullText(row.tm) || undefined">
                        {{ restrictShortText(row.tm) }}
                      </span>
                    </div>
                    <button
                      type="button"
                      class="pc-btn pc-btn-sm"
                      @click.stop="copyTeam(`team-${currentItem.ch.chapterNo}-${row.selKey}`, row.tm)"
                    >
                      {{ copiedKey === `team-${currentItem.ch.chapterNo}-${row.selKey}` ? t('已复制', 'Copied') : t('复制', 'Copy') }}
                    </button>
                  </div>

                  <TeamAvatarStrip
                    :ids="row.tm.ids"
                    :names="row.tm.ids.map((id) => monName(id))"
                    :captions="row.tm.ids.map((_, i) => `Lv.${memberLevel(row.tm, i)}`)"
                    :highlights="row.tm.ids.map((_, i) => row.tm.diff?.s?.[i] === 'new')"
                    :buddy-ranks="buddyPlanForTeam(row.tm).ranks"
                    :buddy-tips="buddyPlanForTeam(row.tm).tips"
                    show-order
                    size="md"
                  />
                </div>
              </template>

              <div v-if="!allTeams.length" class="empty-schemes">
                <span>{{ tf('当前 {n} 套单章方案均含季节或天气限定宝可梦。', 'All {n} chapter teams use seasonal or weather-locked Pokémon.', { n: rawTeams.length }) }}</span>
                <button type="button" class="pc-btn pc-btn-sm" @click="onlyEasyObtain = false">
                  {{ t('显示全部方案', 'Show All Teams') }}
                </button>
              </div>
            </div>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* 布局：移动端上下堆叠，桌面端左右分栏（参照 LegendaryChallengesView） */
.pc-layout {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.pc-main {
  min-width: 0;
  /* 切换章节时右栏高度变化，不让浏览器滚动锚定带动页面 */
  overflow-anchor: none;
}

.pc-side {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  margin-bottom: 0;
  min-width: 0;
}

/* 左栏顶部：单行开荒配置摘要 */
.pc-config-summary {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 2px 2px 8px;
  border-bottom: 1px solid var(--pc-border);
}

.pc-config-spr {
  width: 22px;
  height: 22px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.pc-config-text {
  flex: 1 1 auto;
  min-width: 0;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  line-height: 1.4;
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.pc-config-on {
  color: var(--vp-c-brand-1);
}

.pc-config-edit {
  flex-shrink: 0;
}


/* 章节列表：桌面端吸顶侧栏内独立滚动，移动端为横向滑动条 */
.pc-ch-list {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  padding-bottom: 4px;
  overflow-x: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}

.pc-ch-group {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.pc-ch-group-head {
  padding: 0 2px;
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--pc-muted);
  white-space: nowrap;
}

.pc-ch-row {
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
  text-align: left;
  white-space: nowrap;
  flex-shrink: 0;
  min-width: 0;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.pc-ch-row:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.pc-ch-row.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.pc-ch-no {
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.pc-ch-row.active .pc-ch-no {
  color: var(--vp-c-brand-1);
}

.pc-ch-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pc-ch-cap {
  margin-left: auto;
  padding-left: 4px;
  color: var(--pc-muted);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.cp-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
}

@media (min-width: 960px) {
  .pc-layout {
    display: grid;
    grid-template-columns: 232px minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }

  /* 组件上方有约 54px 高的吸顶地区切换条 */
  .pc-side {
    position: sticky;
    top: calc(var(--vp-nav-height, 64px) + 64px);
    max-height: calc(100vh - var(--vp-nav-height, 64px) - 80px);
    margin-bottom: 12px;
  }

  .pc-ch-list {
    flex: 1 1 auto;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    min-height: 0;
    padding-bottom: 0;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .pc-ch-group {
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
  }

  .pc-ch-group-head {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 6px 4px 4px;
    background: var(--pc-card-bg);
  }

  .pc-ch-row {
    display: flex;
    width: 100%;
    height: auto;
    padding: 6px 8px;
    border-radius: var(--pc-r-sm);
    border-color: transparent;
    background: transparent;
  }

  .pc-ch-row:hover {
    border-color: transparent;
    background: var(--vp-c-bg);
  }

  .pc-ch-row.active {
    border-color: transparent;
    background: var(--vp-c-brand-soft);
    font-weight: 700;
  }

  .pc-ch-name {
    flex: 1 1 auto;
  }
}

/* 开荒配置编辑器（桌面端右栏顶部，移动端摘要下方） */
.pc-config-editor:not(.pc-panel) {
  padding-top: 2px;
}

.config-editor-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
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
  transition: background-color 0.16s ease;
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

/* 章节头 */
.pc-chapter-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hero-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  min-width: 0;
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

.hero-cap {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.hero-route {
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
}

.hero-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.hero-row-label {
  flex-shrink: 0;
  min-width: 2.5em;
}

.hero-row .hero-foes {
  flex: 0 1 auto;
  width: auto;
}

.hero-fossil {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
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

/* 配队列表 */
.schemes-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 14px;
  margin-bottom: 10px;
}

.schemes-toolbar-left {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
  min-width: 0;
}

.schemes-title {
  font-size: var(--pc-fs-md);
  font-weight: 700;
  color: var(--vp-c-text-1);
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

.scheme-row.is-expanded {
  cursor: default;
  gap: 10px;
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
  min-width: 0;
}

.scheme-rank {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
  font-variant-numeric: tabular-nums;
}

.scheme-restrict {
  line-height: 1.5;
}
</style>
