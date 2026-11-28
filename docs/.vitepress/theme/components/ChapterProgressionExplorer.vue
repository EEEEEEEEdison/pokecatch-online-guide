<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import chaptersData from '../../data/chapters.json';
import metaData from '../../data/meta.json';
import PokemonSlot from './PokemonSlot.vue';

type TeamDiff = {
  keptCount: number;
  changedCount: number;
  isFirstChapter: boolean;
  slotStatus: string[];
  addedNames: string[];
  removedNames: string[];
};

type TeamEntry = {
  rank: number;
  level: number;
  ids: number[];
  namesZh: string[];
  sources: string[];
  winRate: number;
  lv100WinRate?: number;
  avgTurns: number;
  avgAlive?: number | null;
  diff?: TeamDiff;
};

type BranchData = {
  leaderZh: string;
  leaderType: string;
  enemyMaxLv: number;
  enemyTeam: { id: number; nameZh: string; level: number; types: string[] }[];
  weaknesses: { type: string; weakCount: number; quadCount: number; avgMult: number }[];
  legalPoolSize: number;
  recommendedLevel: number;
  teams: TeamEntry[];
};

type ChapterEntry = {
  chapterNo: number;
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

const STORAGE_KEY = 'pc-progression-choices-v2';

const REGIONS = [
  { key: 'kanto', zh: '关都' },
  { key: 'johto', zh: '城都' },
  { key: 'hoenn', zh: '丰缘' },
  { key: 'sinnoh', zh: '神奥' },
  { key: 'unova', zh: '合众' }
];

const chapters = (chaptersData as { chapters: ChapterEntry[] }).chapters || [];
const regionMeta = ((chaptersData as { regionMeta?: Record<string, RegionMetaEntry> }).regionMeta || {}) as Record<
  string,
  RegionMetaEntry
>;
const typeMap = metaData.types as Record<string, { zh: string; color: string }>;

const activeRegion = ref('kanto');
const searchQuery = ref('');
const selectedChapterNo = ref(1);
const activeTeamRank = ref(1);
const copiedKey = ref('');

// 每个地区记住你选择的初始御三家与化石二选一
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
    }
  } catch {
    // 忽略无存储权限环境
  }
});

watch(
  [selectedStarters, selectedFossils],
  () => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          starters: selectedStarters.value,
          fossils: selectedFossils.value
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

function makeBranchKey(starterId: number, fossilItem: string | null) {
  return fossilItem ? `${starterId}:${fossilItem}` : String(starterId);
}

const currentBranchKey = computed(() => makeBranchKey(currentStarterId.value, currentFossilItem.value));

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

watch([selectedChapterNo, currentBranchKey], () => {
  activeTeamRank.value = 1;
});

const currentItem = computed(() => {
  const found = chapters.find((c) => c.chapterNo === selectedChapterNo.value && c.region === activeRegion.value);
  const ch = found || regionChapters.value[0]?.ch || null;
  if (!ch) return null;
  return { ch, br: getChapterBranch(ch) };
});

const allTeams = computed<TeamEntry[]>(() => currentItem.value?.br?.teams || []);

const activeTeam = computed<TeamEntry | null>(() => {
  if (!allTeams.value.length) return null;
  return allTeams.value.find((t) => t.rank === activeTeamRank.value) || allTeams.value[0];
});

const currentBranchSummary = computed<BranchSummary | null>(() => {
  return currentRegionMeta.value?.branchSummary?.[currentBranchKey.value] || null;
});

// 化石选择对比与预警信息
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

  // 对比两块化石的联盟综合战绩，标记推荐化石
  let recommendedItem: string | null = null;
  if (curSum && altSum) {
    if (curSum.leagueLv100WinRate !== altSum.leagueLv100WinRate) {
      recommendedItem = curSum.leagueLv100WinRate > altSum.leagueLv100WinRate ? curChoice.item : altChoice!.item;
    } else if (curSum.leagueStressWinRate !== altSum.leagueStressWinRate) {
      recommendedItem = curSum.leagueStressWinRate > altSum.leagueStressWinRate ? curChoice.item : altChoice!.item;
    }
  }

  // 检查当前选中队伍及本章全部 10 套方案是否包含化石家族
  const curTeamIds = activeTeam.value?.ids || [];
  const fossilIds = new Set([curChoice.monId, curChoice.finalId]);
  const inActiveTeam = curTeamIds.some((id) => fossilIds.has(id));
  const inAnyChapterTeam = allTeams.value.some((t) => t.ids.some((id) => fossilIds.has(id)));
  const chNo = currentItem.value?.ch.chapterNo ?? 0;
  const isBeforeFossilChapter = chNo < f.chapterNo;
  const usedLaterInRoute = Boolean(curSum?.firstFossilMainChapter || curSum?.fossilUsedInLeagueTop1);

  return {
    fossil: f,
    curChoice,
    altChoice,
    curSum,
    altSum,
    recommendedItem,
    inActiveTeam,
    inAnyChapterTeam,
    isBeforeFossilChapter,
    usedLaterInRoute,
    shouldWarn: inActiveTeam || inAnyChapterTeam || (isBeforeFossilChapter && usedLaterInRoute) || chNo === f.chapterNo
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

function slotBadgeText(status?: string) {
  switch (status) {
    case 'starter':
      return '御三家';
    case 'starter-evolved':
      return '御三家进化';
    case 'evolved':
      return '沿用进化';
    case 'kept':
      return '沿用';
    case 'new':
      return '新入队';
    default:
      return '';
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

function diffSummaryText(diff?: TeamDiff, isLeague?: boolean) {
  if (!diff || diff.isFirstChapter) return '本地区起步阵容';
  const prefix = isLeague ? '相对冠军之路：' : '相对上一章：';
  if (diff.changedCount === 0) {
    const evoCnt = diff.slotStatus.filter((s) => s === 'evolved' || s === 'starter-evolved').length;
    return evoCnt > 0 ? `${prefix}0 换人（原班沿用，${evoCnt} 只进化）` : `${prefix}0 换人（原班沿用）`;
  }
  const added = diff.addedNames.length ? `+${diff.addedNames.join('、')}` : '';
  const removed = diff.removedNames.length ? `-${diff.removedNames.join('、')}` : '';
  return `${prefix}沿用 ${diff.keptCount} 只，换 ${diff.changedCount} 只（${[added, removed].filter(Boolean).join(' / ')}）`;
}

async function copyTeam(label: string, names: string[]) {
  try {
    await navigator.clipboard.writeText(names.join(' → '));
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
    <!-- 顶部控制区：地区 + 御三家 + 化石二选一 + 章节导航 -->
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

      <!-- 路线配置栏：御三家交互选择 + 化石二选一 -->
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
                    :style="{ backgroundColor: getTypeColor(t) }"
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
            本区化石二选一（Ch.{{ currentRegionMeta.fossil.chapterNo }} {{ currentRegionMeta.fossil.locationZh }}）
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
                <div class="choice-name">
                  {{ fc.itemZh }} → {{ fc.finalNameZh }}
                  <span
                    v-if="fossilContext?.recommendedItem === fc.item"
                    class="pc-badge pc-badge-ok choice-rec"
                  >
                    推荐
                  </span>
                </div>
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
            <span v-if="ch.isLeague" class="tile-tag league">联盟不切队</span>
            <span v-else-if="ch.isPostLeague" class="tile-tag post">终局</span>
            <span v-else-if="br && br.enemyMaxLv > 0" class="tile-lv">Lv.{{ br.enemyMaxLv }}</span>
            <span v-else class="tile-lv">剧情章</span>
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
      <!-- 化石提前提醒与另一选择一键切换条 -->
      <div v-if="fossilContext?.shouldWarn && !currentItem.ch.isPostLeague" class="fossil-banner">
        <div class="fossil-banner-body">
          <span class="pc-badge pc-badge-warn">化石二选一提示</span>
          <span class="fossil-banner-text">
            <template v-if="fossilContext.isBeforeFossilChapter">
              {{ currentItem.ch.regionZh }} Ch.{{ fossilContext.fossil.chapterNo }}（{{ fossilContext.fossil.locationZh }}）需二选一化石。当前按「{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}」规划{{ fossilContext.curSum?.firstFossilMainChapter ? `（将于 Ch.${fossilContext.curSum.firstFossilMainChapter} 加入主推队）` : '' }}{{ fossilContext.curSum?.fossilUsedInLeagueTop1 ? '，且进入联盟 #1 主力' : '' }}。
            </template>
            <template v-else-if="fossilContext.inActiveTeam">
              当前方案包含「{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}」（Ch.{{ fossilContext.fossil.chapterNo }} {{ fossilContext.fossil.locationZh }}二选一）。若你在该节点选择了「{{ fossilContext.altChoice?.itemZh }}」，请切换分支查看对应阵容。
            </template>
            <template v-else>
              本阶段备选方案涉及「{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}」（Ch.{{ fossilContext.fossil.chapterNo }} {{ fossilContext.fossil.locationZh }}二选一）。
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
              四天王与冠军全程不切队
            </span>
            <span v-else-if="currentItem.ch.isPostLeague" class="pc-badge pc-badge-warn">
              联盟后终局章（已跨区合池）
            </span>
            <span v-else class="pc-badge pc-badge-ok">
              当前阶段合法池（{{ currentItem.br.legalPoolSize }} 种可选）
            </span>
            <span v-if="currentBranchSummary && !currentItem.ch.isPostLeague" class="pc-badge pc-badge-neutral">
              本路线跨章平均沿用 {{ currentBranchSummary.avgKept }}/6 只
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
              :style="{ backgroundColor: getTypeColor(w.type) }"
            >
              {{ getTypeZh(w.type) }}
              <span class="weak-cnt">{{ w.weakCount }}/{{ currentItem.br.enemyTeam.length }}</span>
            </span>
          </div>
        </div>

        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">推荐最低等级</div>
            <div class="pc-kpi-val brand">Lv.{{ currentItem.br.recommendedLevel }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">
              {{ currentItem.ch.isLeague ? '满级 / 压力连胜率' : '完整章节通关率' }}
            </div>
            <div class="pc-kpi-val ok">
              <template v-if="currentItem.ch.isLeague && activeTeam">
                {{ activeTeam.lv100WinRate }}% / {{ activeTeam.winRate }}%
              </template>
              <template v-else-if="activeTeam">
                {{ activeTeam.winRate }}%
              </template>
            </div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">敌方最高等级</div>
            <div class="pc-kpi-val">
              {{ currentItem.br.enemyMaxLv > 0 ? `Lv.${currentItem.br.enemyMaxLv}` : '定点事件' }}
            </div>
          </div>
        </div>
      </div>

      <!-- 当前选中方案大 6 槽视图 -->
      <div v-if="activeTeam" class="pc-section-box">
        <div class="pc-section-title">
          <div class="section-title-left">
            <span>
              {{
                currentItem.ch.isLeague
                  ? `${currentItem.ch.regionZh}联盟不切队方案 #${activeTeam.rank}`
                  : `本阶段配队方案 #${activeTeam.rank}（Lv.${activeTeam.level} 完整章节实测）`
              }}
            </span>
            <span
              v-if="activeTeam.diff && !currentItem.ch.isPostLeague"
              class="pc-badge"
              :class="activeTeam.diff.changedCount <= 1 ? 'pc-badge-ok' : 'pc-badge-neutral'"
            >
              {{ diffSummaryText(activeTeam.diff, currentItem.ch.isLeague) }}
            </span>
          </div>
          <button
            type="button"
            class="pc-btn"
            @click="copyTeam(`ch-${currentItem.ch.chapterNo}-${activeTeam.rank}`, activeTeam.namesZh)"
          >
            {{ copiedKey === `ch-${currentItem.ch.chapterNo}-${activeTeam.rank}` ? '已复制' : '复制阵容' }}
          </button>
        </div>

        <div class="pc-team-grid-6">
          <PokemonSlot
            v-for="(pid, idx) in activeTeam.ids"
            :key="`${currentItem.ch.chapterNo}-${currentBranchKey}-${activeTeam.rank}-${pid}-${idx}`"
            :id="pid"
            :name="activeTeam.namesZh[idx]"
            :slot-no="idx + 1"
            :badge-text="currentItem.ch.isPostLeague ? '' : slotBadgeText(activeTeam.diff?.slotStatus?.[idx])"
            :badge-tone="slotBadgeTone(activeTeam.diff?.slotStatus?.[idx])"
            :sub-text="activeTeam.sources[idx] || '当前阶段合法获得'"
            :highlight="activeTeam.diff?.slotStatus?.[idx] === 'starter' || activeTeam.diff?.slotStatus?.[idx] === 'starter-evolved'"
            variant="card"
          />
        </div>
      </div>

      <!-- 本阶段全部配队方案（最多 10 套） -->
      <div v-if="allTeams.length" class="pc-section-box">
        <div class="pc-section-title">
          <span>
            当前阶段全部配队方案（共 {{ allTeams.length }} 套{{ allTeams.length < 10 ? '，当前合法池组合上限' : '' }}）
          </span>
        </div>

        <div class="schemes-list">
          <div
            v-for="t in allTeams"
            :key="t.rank"
            class="scheme-row"
            :class="{ active: activeTeam?.rank === t.rank }"
            role="button"
            tabindex="0"
            @click="activeTeamRank = t.rank"
            @keydown.enter="activeTeamRank = t.rank"
          >
            <div class="scheme-head">
              <div class="scheme-meta">
                <span class="pc-badge" :class="t.rank === 1 ? 'pc-badge-purple' : 'pc-badge-neutral'">
                  #{{ t.rank }}{{ t.rank === 1 ? ' 主推' : '' }}
                </span>
                <span class="pc-badge pc-badge-ok">
                  <template v-if="t.lv100WinRate != null">
                    Lv.100 {{ t.lv100WinRate }}% · Lv.{{ t.level }} {{ t.winRate }}%
                  </template>
                  <template v-else>
                    Lv.{{ t.level }} 通关率 {{ t.winRate }}%
                  </template>
                </span>
                <span
                  v-if="t.diff && !t.diff.isFirstChapter && !currentItem.ch.isPostLeague"
                  class="pc-badge"
                  :class="t.diff.changedCount === 0 ? 'pc-badge-ok' : 'pc-badge-neutral'"
                >
                  {{ t.diff.changedCount === 0 ? '0 换人' : `换 ${t.diff.changedCount} 只` }}
                </span>
                <span class="scheme-turns">平均 {{ t.avgTurns }} 回合</span>
              </div>
              <button
                type="button"
                class="pc-btn scheme-copy-btn"
                @click.stop="copyTeam(`row-${currentItem.ch.chapterNo}-${t.rank}`, t.namesZh)"
              >
                {{ copiedKey === `row-${currentItem.ch.chapterNo}-${t.rank}` ? '已复制' : '复制阵容' }}
              </button>
            </div>

            <div class="pc-poke-chain">
              <PokemonSlot
                v-for="(pid, idx) in t.ids"
                :key="`s-${t.rank}-${pid}-${idx}`"
                :id="pid"
                :name="t.namesZh[idx]"
                :slot-no="idx + 1"
                :highlight="t.diff?.slotStatus?.[idx] === 'new'"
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

.choice-rec {
  padding: 1px 6px;
  font-size: 11px;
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
  font-size: 11.5px;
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

.schemes-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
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
