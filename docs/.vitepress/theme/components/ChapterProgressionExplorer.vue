<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import chaptersData from '../../data/chapters.json';
import metaData from '../../data/meta.json';
import pokemonIndex from '../../data/pokemon-index.json';
import { getTypeTextColor } from '../utils/typeColor';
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
const configOpen = ref(false);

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

// 详情页左右翻章支持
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

// 修复联盟章标题重复（如“四天王：科拿”已含“科拿”时不再拼接“· 科拿”）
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
  const isBeforeFossilChapter = chNo < f.chapterNo;
  const usedInThisBranch = Boolean(
    curSum?.firstFossilMainChapter || curSum?.fossilUsedInLeagueTop1 || (curSum?.fossilChaptersCount || 0) > 0
  );

  return {
    fossil: f,
    curChoice,
    altChoice,
    inActiveTeam,
    isBeforeFossilChapter,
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
    <!-- 顶部精简导航区：地区 + 搜索 + 折叠路线配置条 + 紧凑章节条 -->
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
            {{ r.zh }}（{{ regionCounts[r.key] || 0 }}）
          </button>
        </div>

        <div class="search-box">
          <input
            v-model="searchQuery"
            class="pc-input"
            type="search"
            placeholder="搜索章号 / 道馆 / 馆主"
            aria-label="搜索章号、道馆或馆主"
          />
          <button v-if="searchQuery" type="button" class="pc-btn pc-btn-sm" @click="clearSearch">
            清空
          </button>
        </div>
      </div>

      <!-- 折叠式路线配置条（默认一行摘要，点“修改配置”展开） -->
      <div v-if="currentRegionMeta" class="config-strip">
        <div class="config-summary">
          <div class="config-items">
            <span v-if="currentStarterObj" class="config-item">
              <img :src="spriteUrl(currentStarterObj.id)" :alt="currentStarterObj.nameZh" width="24" height="24" class="cfg-sprite" />
              <span class="pc-meta">御三家：</span><strong>{{ currentStarterObj.nameZh }}</strong>
            </span>
            <span v-if="currentFossilObj" class="config-item">
              <span class="cfg-sep">·</span>
              <img :src="spriteUrl(currentFossilObj.finalId)" :alt="currentFossilObj.finalNameZh" width="24" height="24" class="cfg-sprite" />
              <span class="pc-meta">化石：</span><strong>{{ currentFossilObj.itemZh }}（{{ currentFossilObj.finalNameZh }}）</strong>
            </span>
            <span class="config-item">
              <span class="cfg-sep">·</span>
              <span class="pc-meta">高门槛：</span>
              <strong>{{ allowHardMons ? '已启用' : '已停用' }}</strong>
            </span>
          </div>
          <button
            type="button"
            class="pc-btn pc-btn-sm"
            :aria-expanded="configOpen"
            @click="configOpen = !configOpen"
          >
            {{ configOpen ? '收起配置' : '修改配置' }}
          </button>
        </div>

        <div v-if="configOpen" class="route-picker">
          <div class="picker-group">
            <div class="picker-label">初始御三家</div>
            <div class="starter-cards-3">
              <button
                v-for="st in currentRegionMeta.starters"
                :key="st.id"
                type="button"
                class="choice-card"
                :class="{ active: currentStarterId === st.id }"
                @click="selectStarter(st.id)"
              >
                <img :src="spriteUrl(st.id)" :alt="st.nameZh" width="38" height="38" class="choice-sprite" loading="lazy" />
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
                </div>
              </button>
            </div>
          </div>

          <div v-if="currentRegionMeta.fossil" class="picker-group">
            <div class="picker-label">
              本区化石（Ch.{{ currentRegionMeta.fossil.chapterNo }} {{ currentRegionMeta.fossil.locationZh }}二选一）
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
                <img :src="spriteUrl(fc.finalId)" :alt="fc.finalNameZh" width="38" height="38" class="choice-sprite" loading="lazy" />
                <div class="choice-info">
                  <div class="choice-name">{{ fc.itemZh }} → {{ fc.finalNameZh }}</div>
                  <div class="pc-meta">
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

          <div class="picker-group">
            <div class="picker-label">高门槛获取开关</div>
            <label class="hard-toggle" :class="{ on: allowHardMons }">
              <input v-model="allowHardMons" type="checkbox" class="hard-checkbox" />
              <span class="toggle-track"><span class="toggle-thumb" /></span>
              <span class="toggle-body">
                <span class="toggle-title">
                  {{ allowHardMons ? '已启用：含联系绳 / 地下通道道具 / 游戏城 / 交换' : '已停用：仅野生、赠送与游戏币商店道具' }}
                </span>
                <span class="pc-meta">
                  {{ allowHardMons ? '开放联系绳（胡地/怪力等）、地下通道掉落道具、游戏城与 NPC 交换' : '保留游戏币可买进化石与主线拾取道具；排除联系绳、地下通道道具、游戏城与交换' }}
                </span>
              </span>
            </label>
          </div>
        </div>
      </div>

      <!-- 紧凑章节条：单行高信息密度，首屏即可直达下方详情 -->
      <div v-if="!regionChapters.length" class="pc-empty" style="margin-top: 12px;">
        没有匹配的章节。清空筛选条件后，当前地区的全部章节会出现在这里。
      </div>

      <div v-else class="chapter-strip">
        <button
          v-for="{ ch, br } in regionChapters"
          :key="ch.chapterNo"
          type="button"
          class="chapter-pill"
          :class="{
            active: currentItem?.ch.chapterNo === ch.chapterNo,
            league: ch.isLeague,
            post: ch.isPostLeague
          }"
          @click="selectedChapterNo = ch.chapterNo"
        >
          <span class="cp-dot" :style="{ backgroundColor: getTypeColor(br?.leaderType || '') }" />
          <span class="cp-no">Ch.{{ ch.chapterNo }}</span>
          <span class="cp-name">{{ ch.nameZh }}</span>
          <span v-if="ch.isLeague" class="cp-mark league">联</span>
          <span v-else-if="ch.isPostLeague" class="cp-mark post">终</span>
        </button>
      </div>
    </div>

    <!-- 当前选定章节详情面板 -->
    <div v-if="currentItem && currentItem.br" class="pc-panel">
      <!-- 顶部章节横幅 + 上一章 / 下一章快捷翻章 -->
      <div class="detail-top-nav">
        <div class="pc-meta">
          {{ currentItem.ch.regionZh }} · 第 {{ currentItem.ch.chapterNo }} 章
          <template v-if="currentItem.ch.isLeague"> · 联盟不切队</template>
          <template v-else-if="currentItem.ch.isPostLeague"> · 联盟后终局章（跨区合池）</template>
          <template v-else> · 合法池 {{ currentItem.br.legalPoolSize }} 种</template>
          <template v-if="currentBranchSummary && !currentItem.ch.isPostLeague">
            · 跨章平均沿用 {{ currentBranchSummary.avgKept }}/6 只
          </template>
        </div>
        <div class="chapter-nav-btns">
          <button
            type="button"
            class="pc-btn pc-btn-sm"
            :disabled="!prevChapter"
            @click="prevChapter && (selectedChapterNo = prevChapter.ch.chapterNo)"
          >
            ← 上一章
          </button>
          <button
            type="button"
            class="pc-btn pc-btn-sm"
            :disabled="!nextChapter"
            @click="nextChapter && (selectedChapterNo = nextChapter.ch.chapterNo)"
          >
            下一章 →
          </button>
        </div>
      </div>

      <div class="pc-hero-banner">
        <div class="hero-left">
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

      <!-- 轻量化石注释条（替代原整块高饱和琥珀警告框） -->
      <div v-if="fossilContext?.shouldShowBanner && !currentItem.ch.isPostLeague" class="fossil-note">
        <span class="fossil-note-text">
          <template v-if="fossilContext.isBeforeFossilChapter">
            化石分支：当前按「{{ fossilContext.curChoice.itemZh }} → {{ fossilContext.curChoice.finalNameZh }}」（Ch.{{ fossilContext.fossil.chapterNo }} {{ fossilContext.fossil.locationZh }}二选一）规划全段攻略。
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
            variant="card"
          />
        </div>
      </div>

      <!-- 本阶段 Top 10 配队方案（精简徽章 + 单行 6 头像串） -->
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
          <label class="ease-filter">
            <input v-model="onlyEasyObtain" type="checkbox" />
            <span>仅无季节/天气限制</span>
          </label>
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

/* 折叠式路线配置条 */
.config-strip {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--pc-border);
}

.config-summary {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
}

.config-items {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  font-size: var(--pc-fs-sm);
}

.config-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.cfg-sprite {
  width: 24px;
  height: 24px;
  object-fit: contain;
  image-rendering: pixelated;
}

.cfg-sep {
  color: var(--pc-border);
  margin-right: 2px;
}

.route-picker {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 12px;
  padding: 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.picker-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.picker-label {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.starter-cards-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.fossil-cards-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 720px) {
  .starter-cards-3,
  .fossil-cards-2 {
    grid-template-columns: 1fr;
  }
}

.choice-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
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
  width: 38px;
  height: 38px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.choice-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.choice-name {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.choice-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.hard-toggle {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  cursor: pointer;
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
}

.toggle-title {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

/* 紧凑章节条 */
.chapter-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--pc-border);
}

.chapter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-sm);
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.chapter-pill:hover {
  border-color: var(--vp-c-brand-1);
}

.chapter-pill.active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.cp-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.chapter-pill.active .cp-dot {
  background: #ffffff !important;
}

.cp-no {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.chapter-pill.active .cp-no {
  color: rgba(255, 255, 255, 0.85);
}

.cp-name {
  font-weight: 600;
  white-space: nowrap;
}

.cp-mark {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  padding: 0 5px;
  border-radius: var(--pc-r-sm);
}

.cp-mark.league {
  color: var(--pc-purple);
  background: var(--pc-purple-bg);
}

.cp-mark.post {
  color: var(--pc-warn);
  background: var(--pc-warn-bg);
}

.chapter-pill.active .cp-mark {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.22);
}

/* 详情面板顶部翻章条 */
.detail-top-nav {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.chapter-nav-btns {
  display: inline-flex;
  gap: 6px;
}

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

/* 轻量化石注释条 */
.fossil-note {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
  padding: 10px 14px;
  margin-bottom: 16px;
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
  gap: 8px;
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
  padding: 10px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  cursor: pointer;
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
