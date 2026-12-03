<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import snowballData from '../../data/snowball.json';
import pokedexFull from '../../data/pokedex-full.json';
import challengesData from '../../data/legend-challenges.json';
import { initTeamIconSize, teamIconSize, type TeamIconSizeKey } from '../utils/pageContext';
import { openQuickDex } from '../utils/quickDex';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import PokemonSlot from './PokemonSlot.vue';
import TeamAvatarStrip from './TeamAvatarStrip.vue';

const { isEn, t, tf, localePath, pokeName, regionName } = useLocale();
const { trCostText } = useDomainI18n();

type LegendSpawnInfo = {
  place: string;
  placeEn?: string;
  roamChapters?: string;
  roamChaptersEn?: string;
  env: string;
  envEn?: string;
  cond: string;
  condEn?: string;
  elite: string;
};

const legendInfoMap = new Map<number, LegendSpawnInfo>();
for (const entry of (pokedexFull as { list?: { id: number; legendInfo?: LegendSpawnInfo | null }[] }).list || []) {
  if (entry.legendInfo) {
    legendInfoMap.set(entry.id, entry.legendInfo);
  }
}

function getSpawnInfo(foeId: number): LegendSpawnInfo | null {
  return legendInfoMap.get(foeId) || null;
}

function spawnPlace(info: LegendSpawnInfo) {
  return isEn.value ? info.placeEn || info.place : info.place;
}
function spawnRoam(info: LegendSpawnInfo) {
  return isEn.value ? info.roamChaptersEn || info.roamChapters : info.roamChapters;
}
function spawnEnv(info: LegendSpawnInfo) {
  return isEn.value ? info.envEn || info.env : info.env;
}
function spawnCond(info: LegendSpawnInfo) {
  return isEn.value ? info.condEn || info.cond : info.cond;
}

function hasEnvLimit(info: LegendSpawnInfo | null): boolean {
  return Boolean(info?.env && info.env !== '无特殊限制');
}

function hasCondLimit(info: LegendSpawnInfo | null): boolean {
  return Boolean(info?.cond && info.cond !== '无前置限制');
}

function hasExtraSpawnRule(info: LegendSpawnInfo | null): boolean {
  return hasEnvLimit(info) || hasCondLimit(info);
}

function showRoamChapters(info: LegendSpawnInfo | null): boolean {
  const roam = info ? spawnRoam(info) : undefined;
  const place = info ? spawnPlace(info) : '';
  return Boolean(roam && !place.includes(roam));
}

function challengeHref(id: number, diff?: string): string {
  const qs = diff ? `boss=${id}&diff=${diff}` : `boss=${id}`;
  return withBase(localePath(`/guide/legendary-challenges?${qs}`));
}

type ChallengeMonBuild = { lbl: string };
type ChallengeTopTeam = {
  ids: number[];
  namesZh: string[];
  winRate: number;
  avgTurns: number;
  isZeroLegend?: boolean;
  monBuilds?: ChallengeMonBuild[];
};
type ChallengeDiffBucket = {
  minCostSummary?: string;
  minTierLabel?: string;
  top10: ChallengeTopTeam[];
};
type ChallengeBossEntry = {
  foeId: number;
  elites?: Record<string, ChallengeDiffBucket> | null;
};

const ELITE_PREREQ_SPECS = [
  { key: 'elite_487_1', foeId: 487, diff: '1', diffLabelZh: '精英 I', diffLabelEn: 'Elite I', bossNameZh: '骑拉帝纳', unlockNameZh: '起源骑拉帝纳', unlockId: 48701, unlockItemEn: '' },
  { key: 'elite_644_1', foeId: 644, diff: '1', diffLabelZh: '精英 I', diffLabelEn: 'Elite I', bossNameZh: '捷克罗姆', unlockNameZh: '暗黑酋雷姆', unlockId: 64601, unlockItemEn: '' },
  { key: 'elite_643_1', foeId: 643, diff: '1', diffLabelZh: '精英 I', diffLabelEn: 'Elite I', bossNameZh: '莱希拉姆', unlockNameZh: '焰白酋雷姆', unlockId: 64602, unlockItemEn: '' },
  { key: 'elite_649_1', foeId: 649, diff: '1', diffLabelZh: '精英 I', diffLabelEn: 'Elite I', bossNameZh: '盖诺赛克特', unlockNameZh: '火焰卡带', unlockId: 64903, unlockItemEn: 'Burn Drive' },
  { key: 'elite_649_2', foeId: 649, diff: '2', diffLabelZh: '精英 II', diffLabelEn: 'Elite II', bossNameZh: '盖诺赛克特', unlockNameZh: '水流卡带', unlockId: 64901, unlockItemEn: 'Douse Drive' },
  { key: 'elite_649_3', foeId: 649, diff: '3', diffLabelZh: '精英 III', diffLabelEn: 'Elite III', bossNameZh: '盖诺赛克特', unlockNameZh: '闪电卡带', unlockId: 64902, unlockItemEn: 'Shock Drive' },
  { key: 'elite_649_4', foeId: 649, diff: '4', diffLabelZh: '精英 IV', diffLabelEn: 'Elite IV', bossNameZh: '盖诺赛克特', unlockNameZh: '冰冻卡带', unlockId: 64904, unlockItemEn: 'Chill Drive' }
] as const;

const challengeBossMap = new Map<number, ChallengeBossEntry>(
  ((challengesData as unknown as { bosses?: ChallengeBossEntry[] }).bosses || []).map((b) => [b.foeId, b])
);

const liveElitePrereqs = computed(() =>
  ELITE_PREREQ_SPECS.map((spec) => {
    const bucket = challengeBossMap.get(spec.foeId)?.elites?.[spec.diff];
    const top = bucket?.top10?.[0];
    const rawCost = bucket?.minCostSummary || bucket?.minTierLabel || '-';
    return {
      ...spec,
      diffLabel: isEn.value ? spec.diffLabelEn : spec.diffLabelZh,
      bossName: pokeName(spec.foeId, spec.bossNameZh),
      unlockName: isEn.value ? spec.unlockItemEn || pokeName(spec.unlockId) : spec.unlockNameZh,
      minCost: trCostText(rawCost),
      winRate: top?.winRate ?? 0,
      avgTurns: top?.avgTurns ?? 0,
      isZeroLegend: Boolean(top?.isZeroLegend),
      ids: top?.ids ?? [],
      namesZh: top?.namesZh ?? [],
      captions: (top?.monBuilds?.map((b) => trCostText(b.lbl)) ?? [])
    };
  })
);

const ICON_SIZES: { key: TeamIconSizeKey; zh: string; en: string }[] = [
  { key: 'sm', zh: '小', en: 'S' },
  { key: 'md', zh: '中', en: 'M' },
  { key: 'lg', zh: '大', en: 'L' }
];

const STORAGE_KEY = 'pc-snowball-caught-v1';
const REGION_KEYS = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova'] as const;

const STARTER_NOTES: Record<number, { zh: string; en: string }> = {
  212: {
    zh: '飞天螳螂（关都狩猎地带全季节常驻）金属膜进化；同为虫/钢，完美无季节平替骑士蜗牛',
    en: 'Scyther (Kanto Safari Zone year-round) + Metal Coat; year-round Bug/Steel swap for Escavalier'
  },
  589: {
    zh: '季节限定虫/钢高爆发（仅秋季盖盖虫）；普通季节请直接用全季节常驻方案',
    en: 'Seasonal Bug/Steel burst (Autumn-only Karrablast); use All-Season plan otherwise'
  },
  625: {
    zh: '第 1 波破冰核心：恶系免疫超能，稳压超能游走与湖神',
    en: 'Wave 1 icebreaker: Dark immunity shuts down Psychic roamers and Lake Trio'
  },
  248: {
    zh: '前期破冰 + 凤王主力，后期复用精英 I 骑拉帝纳 / 莱希拉姆',
    en: 'Early icebreaker + Ho-Oh carry; reused for Elite I Giratina / Reshiram'
  },
  464: {
    zh: '把凤王与雷电系胜率拉满，后期复用精英 I 捷克罗姆 / 莱希拉姆',
    en: 'Locks Ho-Oh & Electric bosses at high win rate; reused for Elite I Zekrom / Reshiram'
  }
};

type PlanEntry = {
  id: string;
  label: string;
  labelEn?: string;
  note: string;
  noteEn?: string;
  starters: { ids: number[]; namesZh: string[]; minStepWinRate: number };
  mainSteps: typeof snowballData.mainSteps;
  specialSteps: typeof snowballData.specialSteps;
};

const plans = computed<PlanEntry[]>(() => {
  const rawPlans = (snowballData as unknown as { plans?: PlanEntry[] }).plans;
  if (rawPlans?.length) return rawPlans;
  return [
    {
      id: 'with-escavalier',
      label: '含骑士蜗牛（原版 11 波）',
      note: '',
      starters: snowballData.starters,
      mainSteps: snowballData.mainSteps,
      specialSteps: snowballData.specialSteps
    }
  ];
});

const selectedPlanId = ref(plans.value[0]?.id || 'no-escavalier');
const currentPlan = computed<PlanEntry>(
  () => plans.value.find((p) => p.id === selectedPlanId.value) || plans.value[0]
);

watch(selectedPlanId, () => {
  waveFilter.value = 'all';
  expandedWaves.value = new Set();
});

const caughtSet = ref<Set<number>>(new Set());
const waveFilter = ref('all');
const regionFilter = ref('all');
const statusFilter = ref<'all' | 'ready' | 'uncaught'>('all');
const query = ref('');
const confirmReset = ref(false);
const expandedWaves = ref<Set<string>>(new Set());
const expandAllOverride = ref(false);

onMounted(() => {
  initTeamIconSize();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        caughtSet.value = new Set(parsed.filter((n) => typeof n === 'number'));
      }
    }
  } catch {
    // 忽略本地存储异常
  }
});

watch(
  caughtSet,
  (val) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...val]));
    } catch {
      // 忽略本地存储异常
    }
  },
  { deep: true }
);

function toggleCaught(id: number) {
  const next = new Set(caughtSet.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  caughtSet.value = next;
}

function isCaught(id: number) {
  return caughtSet.value.has(id);
}

function getMissingPrereqs(prereqs: { id: number; nameZh: string }[]) {
  return prereqs.filter((p) => !caughtSet.value.has(p.id));
}

const allWaveNumbers = computed(() => {
  const waves = new Set<number>();
  currentPlan.value.mainSteps.forEach((s) => waves.add(s.wave));
  return [...waves].sort((a, b) => a - b);
});

const totalTargets = computed(
  () => currentPlan.value.mainSteps.length + currentPlan.value.specialSteps.length
);

const caughtCount = computed(() => {
  let count = 0;
  for (const s of currentPlan.value.mainSteps) if (caughtSet.value.has(s.foeId)) count++;
  for (const s of currentPlan.value.specialSteps) if (caughtSet.value.has(s.foeId)) count++;
  return count;
});

const progressPct = computed(() =>
  totalTargets.value ? Math.round((caughtCount.value / totalTargets.value) * 100) : 0
);

const readyNowCount = computed(() => {
  return currentPlan.value.mainSteps.filter(
    (s) => !caughtSet.value.has(s.foeId) && getMissingPrereqs(s.prereqs).length === 0
  ).length;
});

const normalizedQuery = computed(() => query.value.trim().toLowerCase());

const isFiltering = computed(() => {
  return (
    waveFilter.value !== 'all' ||
    regionFilter.value !== 'all' ||
    statusFilter.value !== 'all' ||
    Boolean(normalizedQuery.value)
  );
});

const filteredMainSteps = computed(() => {
  return currentPlan.value.mainSteps.filter((s) => {
    if (waveFilter.value !== 'all' && waveFilter.value !== `w-${s.wave}`) return false;
    if (regionFilter.value !== 'all' && s.region !== regionFilter.value) return false;
    if (statusFilter.value === 'uncaught' && caughtSet.value.has(s.foeId)) return false;
    if (
      statusFilter.value === 'ready' &&
      (caughtSet.value.has(s.foeId) || getMissingPrereqs(s.prereqs).length > 0)
    ) {
      return false;
    }
    if (normalizedQuery.value) {
      const q = normalizedQuery.value;
      const hitTarget = s.nameZh.toLowerCase().includes(q) || pokeName(s.foeId).toLowerCase().includes(q);
      const hitTeam = s.teamIds.some((id, idx) => (s.teamNamesZh[idx] || '').toLowerCase().includes(q) || pokeName(id).toLowerCase().includes(q));
      if (!hitTarget && !hitTeam) return false;
    }
    return true;
  });
});

// 按波次分组，计算每波已捕获数与可打数
const waveGroups = computed(() => {
  const map = new Map<number, typeof filteredMainSteps.value>();
  for (const s of filteredMainSteps.value) {
    if (!map.has(s.wave)) map.set(s.wave, []);
    map.get(s.wave)!.push(s);
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([wave, steps]) => {
      const caught = steps.filter((s) => caughtSet.value.has(s.foeId)).length;
      const ready = steps.filter(
        (s) => !caughtSet.value.has(s.foeId) && getMissingPrereqs(s.prereqs).length === 0
      ).length;
      return {
        key: `w-${wave}`,
        wave,
        steps,
        caught,
        ready,
        allDone: caught === steps.length
      };
    });
});

// 初始化与进度变化时，默认展开“当前可打”的波次
watch(
  [waveGroups, isFiltering],
  ([groups, filtering]) => {
    if (filtering || expandAllOverride.value) return;
    if (expandedWaves.value.size === 0) {
      const next = new Set<string>();
      for (const g of groups) {
        if (g.ready > 0) next.add(g.key);
      }
      if (next.size === 0 && groups.length) next.add(groups[0].key);
      expandedWaves.value = next;
    }
  },
  { immediate: true }
);

function isWaveOpen(key: string) {
  if (isFiltering.value || expandAllOverride.value) return true;
  return expandedWaves.value.has(key);
}

function toggleWave(key: string) {
  if (expandAllOverride.value) {
    expandAllOverride.value = false;
    const all = new Set(waveGroups.value.map((g) => g.key));
    all.delete(key);
    expandedWaves.value = all;
    return;
  }
  const next = new Set(expandedWaves.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expandedWaves.value = next;
}

function toggleExpandAll() {
  if (expandAllOverride.value) {
    expandAllOverride.value = false;
    const next = new Set<string>();
    for (const g of waveGroups.value) {
      if (g.ready > 0) next.add(g.key);
    }
    if (next.size === 0 && waveGroups.value.length) next.add(waveGroups.value[0].key);
    expandedWaves.value = next;
  } else {
    expandAllOverride.value = true;
  }
}

const filteredSpecialSteps = computed(() => {
  if (waveFilter.value !== 'all' && waveFilter.value !== 'stage-3') return [];
  if (statusFilter.value === 'ready') return [];
  return currentPlan.value.specialSteps.filter((s) => {
    if (regionFilter.value !== 'all' && s.region !== regionFilter.value) return false;
    if (statusFilter.value === 'uncaught' && caughtSet.value.has(s.foeId)) return false;
    if (normalizedQuery.value) {
      const q = normalizedQuery.value;
      const hitTarget = s.nameZh.toLowerCase().includes(q) || pokeName(s.foeId).toLowerCase().includes(q);
      const hitTeam = s.teamIds.some((id, idx) => (s.teamNamesZh[idx] || '').toLowerCase().includes(q) || pokeName(id).toLowerCase().includes(q));
      if (!hitTarget && !hitTeam) return false;
    }
    return true;
  });
});

const showStage3Block = computed(() => {
  if (waveFilter.value !== 'all' && waveFilter.value !== 'stage-3') return false;
  if (statusFilter.value === 'ready') return false;
  return waveFilter.value === 'stage-3' || filteredSpecialSteps.value.length > 0;
});

const stage3Open = ref(false);

function clearFilters() {
  waveFilter.value = 'all';
  regionFilter.value = 'all';
  statusFilter.value = 'all';
  query.value = '';
}

function resetProgress() {
  caughtSet.value = new Set();
  confirmReset.value = false;
}
</script>

<template>
  <div class="snowball-wrap">
    <div class="pc-scope-bar">
      <span>{{ t('按裸面板顺序从零抓齐 60 只神兽。', 'Zero-to-all capture order for all 60 Legendaries on bare stats.') }}</span>
      <a :href="withBase(localePath('/guide/legendary-challenges'))">{{ t('查单只神兽精英 I~V 配队 → 神兽挑战', 'Single-boss Elite I–V teams → Legendary Bosses') }}</a>
    </div>
    <!-- 第一阶段：方案切换 + 4 只核心起步非传说 -->
    <div class="pc-panel">
      <div v-if="plans.length > 1" class="plan-switcher">
        <div class="pc-seg" role="tablist" :aria-label="t('选择起步方案', 'Select Starter Plan')">
          <button
            v-for="p in plans"
            :key="p.id"
            type="button"
            role="tab"
            :aria-selected="selectedPlanId === p.id"
            class="pc-seg-btn"
            :class="{ active: selectedPlanId === p.id }"
            @click="selectedPlanId = p.id"
          >
            {{ isEn ? p.labelEn || p.label : p.label }}
          </button>
        </div>
        <span v-if="currentPlan.note" class="pc-meta">{{ isEn ? currentPlan.noteEn || currentPlan.note : currentPlan.note }}</span>
      </div>

      <div class="pc-hero-banner" style="margin-bottom: 14px;">
        <div>
          <div class="pc-meta">
            {{ tf('第 1 阶段 · 零传说起步（共 {w} 波推平 53 只）', 'Stage 1 · 0-Legendary Start ({w} waves for 53 bosses)', { w: allWaveNumbers.length }) }}
          </div>
          <h3 class="banner-title">
            {{ tf('先练满这 {n} 只非传说，即可滚通 53 只无精英锁神兽', 'Train these {n} regular Pokémon to snowball all 53 un-gated Legendaries', { n: currentPlan.starters.ids.length }) }}
          </h3>
        </div>
        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('起步非传说', 'Starters') }}</div>
            <div class="pc-kpi-val">{{ tf('{n} 只', '{n}', { n: currentPlan.starters.ids.length }) }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('总波次', 'Total Waves') }}</div>
            <div class="pc-kpi-val">{{ tf('{w} 波', '{w}', { w: allWaveNumbers.length }) }}</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('53 步最低胜率', 'Min Win Rate (53)') }}</div>
            <div class="pc-kpi-val ok">{{ currentPlan.starters.minStepWinRate }}%</div>
          </div>
        </div>
      </div>

      <div class="starter-grid-4">
        <PokemonSlot
          v-for="(id, idx) in currentPlan.starters.ids"
          :key="`${currentPlan.id}-${id}`"
          :id="id"
          :name="pokeName(id, currentPlan.starters.namesZh[idx])"
          :slot-no="idx + 1"
          :badge-text="t('起步必练', 'Core')"
          badge-tone="ok"
          :sub-text="STARTER_NOTES[id] ? (isEn ? STARTER_NOTES[id].en : STARTER_NOTES[id].zh) : ''"
          variant="card"
        />
      </div>
    </div>

    <!-- 进度条、筛选与波次折叠列表 -->
    <div class="pc-panel">
      <div class="progress-head">
        <div class="progress-kpi">
          <span class="progress-main">
            {{ tf('捕获进度 {c} / {tot}（{pct}%）', 'Caught {c} / {tot} ({pct}%)', { c: caughtCount, tot: totalTargets, pct: progressPct }) }}
          </span>
          <span class="pc-badge pc-badge-ok">{{ tf('当前可打 {n} 只', '{n} Ready Now', { n: readyNowCount }) }}</span>
        </div>

        <div class="reset-box">
          <template v-if="!confirmReset">
            <button
              type="button"
              class="pc-btn pc-btn-sm pc-btn-danger"
              :disabled="caughtCount === 0"
              @click="confirmReset = true"
            >
              {{ t('重置进度', 'Reset Progress') }}
            </button>
          </template>
          <template v-else>
            <span class="reset-warn">{{ t('清空本地捕获记录，无法恢复', 'Clears local progress — cannot undo') }}</span>
            <button type="button" class="pc-btn pc-btn-sm pc-btn-danger" @click="resetProgress">
              {{ t('确认重置', 'Confirm Reset') }}
            </button>
            <button type="button" class="pc-btn pc-btn-sm" @click="confirmReset = false">
              {{ t('取消', 'Cancel') }}
            </button>
          </template>
        </div>
      </div>

      <div class="progress-track" role="progressbar" :aria-valuenow="progressPct" aria-valuemin="0" aria-valuemax="100">
        <div class="progress-fill" :style="{ width: `${progressPct}%` }" />
      </div>

      <div class="filter-bar">
        <div class="pc-seg" role="tablist" :aria-label="t('按捕获状态筛选', 'Filter by Catch Status')">
          <button
            type="button"
            role="tab"
            :aria-selected="statusFilter === 'all'"
            class="pc-seg-btn"
            :class="{ active: statusFilter === 'all' }"
            @click="statusFilter = 'all'"
          >
            {{ t('全部 60', 'All 60') }}
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="statusFilter === 'ready'"
            class="pc-seg-btn"
            :class="{ active: statusFilter === 'ready' }"
            @click="statusFilter = 'ready'"
          >
            {{ tf('阵容已齐（{n}）', 'Ready ({n})', { n: readyNowCount }) }}
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="statusFilter === 'uncaught'"
            class="pc-seg-btn"
            :class="{ active: statusFilter === 'uncaught' }"
            @click="statusFilter = 'uncaught'"
          >
            {{ tf('未捕获（{n}）', 'Uncaught ({n})', { n: totalTargets - caughtCount }) }}
          </button>
        </div>

        <select v-model="waveFilter" class="pc-select" :aria-label="t('按波次筛选', 'Filter by Wave')">
          <option value="all">{{ t('全部波次（#1~#60）', 'All Waves (#1–#60)') }}</option>
          <option v-for="w in allWaveNumbers" :key="w" :value="`w-${w}`">
            {{ tf('第 {w} 波', 'Wave {w}', { w }) }}
          </option>
          <option value="stage-3">{{ t('第 3 阶段（#54~#60 特殊形态）', 'Stage 3 (#54–#60 Special Forms)') }}</option>
        </select>

        <select v-model="regionFilter" class="pc-select" :aria-label="t('按地区筛选', 'Filter by Region')">
          <option value="all">{{ t('全部地区', 'All Regions') }}</option>
          <option v-for="key in REGION_KEYS" :key="key" :value="key">
            {{ regionName(key) }}
          </option>
        </select>

        <input
          v-model="query"
          class="pc-input"
          type="search"
          :placeholder="t('筛选路线中的神兽或队员名', 'Search boss or team member')"
          :aria-label="t('筛选路线中的神兽或队员名', 'Search boss or team member')"
        />

        <button v-if="isFiltering" type="button" class="pc-btn" @click="clearFilters">
          {{ t('清空筛选', 'Clear') }}
        </button>

        <button
          v-else-if="waveGroups.length > 1"
          type="button"
          class="pc-btn"
          @click="toggleExpandAll"
        >
          {{ expandAllOverride ? t('仅展开阵容已齐波次', 'Expand Ready Waves Only') : t('展开全部波次', 'Expand All Waves') }}
        </button>
      </div>

      <!-- 第二阶段：按波次折叠的 53 步表格式清单 -->
      <div v-if="waveFilter !== 'stage-3'" class="stage-block">
        <div class="stage-head">
          <div class="stage-head-left">
            <span class="stage-title">{{ t('第二阶段：53 只无精英锁神兽分波路线', 'Stage 2: 53 Un-gated Legendaries by Wave') }}</span>
            <span class="pc-meta">{{ tf('显示 {n} 步', 'Showing {n}', { n: filteredMainSteps.length }) }}</span>
          </div>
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
        </div>

        <div v-if="!waveGroups.length" class="pc-empty">
          {{ t('没有符合条件的神兽步骤。清空筛选条件后可查看全部 53 步路线。', 'No matching steps. Clear filters to view all 53 steps.') }}
        </div>

        <div v-else class="wave-list">
          <div v-for="grp in waveGroups" :key="grp.key" class="wave-group">
            <button
              type="button"
              class="wave-header"
              :aria-expanded="isWaveOpen(grp.key)"
              @click="toggleWave(grp.key)"
            >
              <span class="wave-caret" :class="{ open: isWaveOpen(grp.key) }">▸</span>
              <span class="wave-name">{{ tf('第 {w} 波', 'Wave {w}', { w: grp.wave }) }}</span>
              <span class="pc-meta">{{ tf('{c} / {tot} 已捕获', '{c} / {tot} caught', { c: grp.caught, tot: grp.steps.length }) }}</span>
              <span v-if="grp.allDone" class="pc-badge pc-badge-ok">{{ t('本波完成', 'Complete') }}</span>
              <span v-else-if="grp.ready > 0" class="pc-badge pc-badge-ok">{{ tf('阵容已齐 {n} 只', '{n} Ready', { n: grp.ready }) }}</span>
            </button>

            <div v-if="isWaveOpen(grp.key)" class="wave-rows">
              <div
                v-for="s in grp.steps"
                :key="s.step"
                class="step-row"
                :class="{
                  caught: isCaught(s.foeId),
                  ready: !isCaught(s.foeId) && getMissingPrereqs(s.prereqs).length === 0,
                  'size-lg': teamIconSize === 'lg'
                }"
              >
                <!-- 已捕获行：自动收起为精简一行 -->
                <template v-if="isCaught(s.foeId)">
                  <label class="caught-line">
                    <input
                      type="checkbox"
                      class="step-checkbox"
                      :checked="true"
                      @change="toggleCaught(s.foeId)"
                    />
                    <span class="caught-name">#{{ s.step }} {{ pokeName(s.foeId, s.nameZh) }}</span>
                    <span class="pc-badge pc-badge-ok">{{ t('已捕获', 'Caught') }}</span>
                    <span class="pc-meta">
                      {{ regionName(s.region) }}{{ s.kind === 'roam' ? t(' · 游走', ' · Roaming') : '' }} · {{ tf('胜率 {r}%', 'Win {r}%', { r: s.winRate }) }}
                    </span>
                  </label>
                </template>

                <!-- 未捕获行：两行布局（第一行 Boss 与出现条件，第二行出战阵容） -->
                <template v-else>
                  <div class="step-boss-row">
                    <div class="col-target">
                      <input
                        type="checkbox"
                        class="step-checkbox"
                        :aria-label="tf('标记 {name} 为已捕获', 'Mark {name} as caught', { name: pokeName(s.foeId, s.nameZh) })"
                        :checked="false"
                        @change="toggleCaught(s.foeId)"
                      />
                      <PokemonSlot
                        :id="s.foeId"
                        :name="pokeName(s.foeId, s.nameZh)"
                        :sub-text="`#${s.step} · ${regionName(s.region)}${s.kind === 'roam' ? t(' · 游走', ' · Roaming') : ''}`"
                        variant="inline"
                      />
                    </div>

                    <div class="col-stat">
                      <span
                        class="pc-badge"
                        :class="s.winRate >= 90 ? 'pc-badge-ok' : 'pc-badge-warn'"
                      >
                        {{ tf('胜率 {r}%', 'Win {r}%', { r: s.winRate }) }}
                      </span>
                      <span class="pc-meta">{{ tf('{n} 回合', '{n} turns', { n: s.avgTurns }) }}</span>
                    </div>

                    <div
                      v-if="getSpawnInfo(s.foeId)"
                      class="boss-spawn-inline"
                      :class="{ 'has-rule': hasExtraSpawnRule(getSpawnInfo(s.foeId)) }"
                    >
                      <span class="spawn-chip loc">
                        <span class="spawn-chip-k">{{ t('地点', 'Location') }}</span>
                        <strong>{{ spawnPlace(getSpawnInfo(s.foeId)!) }}</strong>
                      </span>
                      <span v-if="showRoamChapters(getSpawnInfo(s.foeId))" class="spawn-chip loc">
                        <span class="spawn-chip-k">{{ t('游走刷新', 'Roam Ch.') }}</span>
                        <strong>{{ spawnRoam(getSpawnInfo(s.foeId)!) }}</strong>
                      </span>
                      <span v-if="hasEnvLimit(getSpawnInfo(s.foeId))" class="spawn-chip env">
                        <span class="spawn-chip-k">{{ t('天气/时段', 'Weather/Time') }}</span>
                        <strong>{{ spawnEnv(getSpawnInfo(s.foeId)!) }}</strong>
                      </span>
                      <span v-if="hasCondLimit(getSpawnInfo(s.foeId))" class="spawn-chip cond">
                        <span class="spawn-chip-k">{{ t('出现条件', 'Unlock') }}</span>
                        <strong>{{ spawnCond(getSpawnInfo(s.foeId)!) }}</strong>
                      </span>
                      <span v-else-if="!hasEnvLimit(getSpawnInfo(s.foeId))" class="spawn-chip open">
                        {{ t('到达地点即可遇敌', 'Available on arrival') }}
                      </span>
                    </div>

                    <div class="spawn-links">
                      <button type="button" class="spawn-link" @click="openQuickDex(s.foeId)">{{ t('图鉴 ↗', 'Dex ↗') }}</button>
                      <a :href="challengeHref(s.foeId)" class="spawn-link primary">{{ t('挑战配队 →', 'Teams →') }}</a>
                    </div>
                  </div>

                  <div class="step-team-row">
                    <div class="col-team">
                      <TeamAvatarStrip
                        :ids="s.teamIds"
                        :names="s.teamIds.map((id, i) => pokeName(id, s.teamNamesZh[i]))"
                        :highlights="s.teamIds.map((id, i) => Boolean(normalizedQuery && ((s.teamNamesZh[i] || '').toLowerCase().includes(normalizedQuery) || pokeName(id).toLowerCase().includes(normalizedQuery))))"
                        show-order
                      />
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 第三阶段：精英前置 + 7 特殊形态 -->
      <div v-if="showStage3Block" class="stage-block">
        <div class="wave-group">
          <button
            type="button"
            class="wave-header"
            :aria-expanded="stage3Open || isFiltering || expandAllOverride"
            @click="stage3Open = !stage3Open"
          >
            <span class="wave-caret" :class="{ open: stage3Open || isFiltering || expandAllOverride }">▸</span>
            <span class="wave-name">{{ t('第三阶段：精英前置与 7 个特殊形态（#54~#60）', 'Stage 3: Elite Prereqs & 7 Special Forms (#54–#60)') }}</span>
            <span class="pc-meta">{{ tf('显示 {n} 项', 'Showing {n}', { n: filteredSpecialSteps.length }) }}</span>
          </button>

          <div v-if="stage3Open || isFiltering || expandAllOverride" class="stage3-body">
            <div class="elite-prereq-block">
              <div class="elite-prereq-head">
                <strong>{{ t('精英前置战最低首通配置（7 战）', 'Lowest-cost first clears for the 7 Elite prerequisites') }}</strong>
                <span class="pc-meta">
                  {{
                    t(
                      '来自神兽挑战。每队最多 1 只传说或幻兽，仅限非闪光形态。',
                      'From Legendary Challenges. Each team can include one non-Shiny Legendary or Mythical.'
                    )
                  }}
                </span>
              </div>

              <div class="elite-prereq-list">
                <div v-for="e in liveElitePrereqs" :key="e.key" class="elite-prereq-card">
                  <div class="ep-top">
                    <div class="ep-title">
                      <span class="pc-badge pc-badge-purple">{{ e.diffLabel }}</span>
                      <strong>{{ e.bossName }}</strong>
                      <span class="pc-meta">→ {{ tf('解锁 {u}', 'Unlocks {u}', { u: e.unlockName }) }}</span>
                      <span v-if="e.isZeroLegend" class="pc-badge pc-badge-ok">{{ t('0 传说', '0 Legend') }}</span>
                    </div>
                    <div class="ep-meta">
                      <span class="pc-badge" :class="e.winRate >= 80 ? 'pc-badge-ok' : e.winRate >= 25 ? 'pc-badge-warn' : 'pc-badge-neutral'">{{ tf('胜率 {r}%', 'Win {r}%', { r: e.winRate }) }}</span>
                      <span class="pc-meta">{{ tf('{n} 回合', '{n} turns', { n: e.avgTurns }) }}</span>
                      <span class="pc-badge pc-badge-warn ep-cost">{{ e.minCost }}</span>
                      <a :href="challengeHref(e.foeId, e.diff)" class="spawn-link primary">
                        {{ t('查看首通配队 →', 'View first-clear teams →') }}
                      </a>
                    </div>
                  </div>
                  <TeamAvatarStrip
                    :ids="e.ids"
                    :names="e.ids.map((id, i) => pokeName(id, e.namesZh[i]))"
                    :captions="e.captions"
                    show-order
                  />
                </div>
              </div>
            </div>

            <div v-if="!filteredSpecialSteps.length" class="pc-empty">
              {{ t('没有符合条件的第 3 阶段神兽。清空筛选条件后可查看全部 7 个特殊形态。', 'No matching Stage 3 entries. Clear filters to view all 7 special forms.') }}
            </div>

            <div v-else class="wave-rows">
              <div
                v-for="s in filteredSpecialSteps"
                :key="s.step"
                class="step-row"
                :class="{ caught: isCaught(s.foeId) }"
              >
                <template v-if="isCaught(s.foeId)">
                  <label class="caught-line">
                    <input
                      type="checkbox"
                      class="step-checkbox"
                      :checked="true"
                      @change="toggleCaught(s.foeId)"
                    />
                    <span class="caught-name">#{{ s.step }} {{ pokeName(s.foeId, s.nameZh) }}</span>
                    <span class="pc-badge pc-badge-ok">{{ t('已捕获', 'Caught') }}</span>
                    <span class="pc-meta">{{ regionName(s.region) }} · {{ tf('裸面板 {r}%', 'Bare {r}%', { r: s.winRate }) }}</span>
                  </label>
                </template>
                <template v-else>
                  <div class="step-boss-row">
                    <div class="col-target">
                      <input
                        type="checkbox"
                        class="step-checkbox"
                        :aria-label="tf('标记 {name} 为已捕获', 'Mark {name} as caught', { name: pokeName(s.foeId, s.nameZh) })"
                        :checked="false"
                        @change="toggleCaught(s.foeId)"
                      />
                      <PokemonSlot
                        :id="s.foeId"
                        :name="pokeName(s.foeId, s.nameZh)"
                        :sub-text="`#${s.step} · ${regionName(s.region)}`"
                        variant="inline"
                      />
                    </div>
                    <div class="col-stat">
                      <span class="pc-badge pc-badge-ok">{{ tf('裸面板 {r}%', 'Bare {r}%', { r: s.winRate }) }}</span>
                      <span class="pc-meta">{{ tf('{n} 回合', '{n} turns', { n: s.avgTurns }) }}</span>
                    </div>
                    <div
                      v-if="getSpawnInfo(s.foeId)"
                      class="boss-spawn-inline"
                      :class="{ 'has-rule': hasExtraSpawnRule(getSpawnInfo(s.foeId)) }"
                    >
                      <span class="spawn-chip loc">
                        <span class="spawn-chip-k">{{ t('地点', 'Location') }}</span>
                        <strong>{{ spawnPlace(getSpawnInfo(s.foeId)!) }}</strong>
                      </span>
                      <span v-if="hasEnvLimit(getSpawnInfo(s.foeId))" class="spawn-chip env">
                        <span class="spawn-chip-k">{{ t('天气/时段', 'Weather/Time') }}</span>
                        <strong>{{ spawnEnv(getSpawnInfo(s.foeId)!) }}</strong>
                      </span>
                      <span v-if="hasCondLimit(getSpawnInfo(s.foeId))" class="spawn-chip cond">
                        <span class="spawn-chip-k">{{ t('出现条件', 'Unlock') }}</span>
                        <strong>{{ spawnCond(getSpawnInfo(s.foeId)!) }}</strong>
                      </span>
                    </div>
                    <div class="spawn-links">
                      <button type="button" class="spawn-link" @click="openQuickDex(s.foeId)">{{ t('图鉴 ↗', 'Dex ↗') }}</button>
                      <a :href="challengeHref(s.foeId)" class="spawn-link primary">{{ t('挑战配队 →', 'Teams →') }}</a>
                    </div>
                  </div>

                  <div class="step-team-row">
                    <div class="col-prereq">
                      <span class="pc-badge pc-badge-warn">{{ t('需先过上方精英前置', 'Clear Elite Prereq First') }}</span>
                    </div>
                    <div class="col-team">
                      <TeamAvatarStrip :ids="s.teamIds" :names="s.teamIds.map((id, i) => pokeName(id, s.teamNamesZh[i]))" show-order />
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.plan-switcher {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  margin-bottom: 14px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--pc-border);
}

.banner-title {
  margin: 4px 0 0 !important;
  font-size: var(--pc-fs-lg) !important;
  font-weight: 700 !important;
  border: none !important;
  padding: 0 !important;
}

.starter-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 820px) {
  .starter-grid-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.progress-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.progress-kpi {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.progress-main {
  font-size: var(--pc-fs-lg);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.reset-box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.reset-warn {
  font-size: var(--pc-fs-xs);
  color: var(--pc-danger);
}

.progress-track {
  height: 8px;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-bg);
  border: 1px solid var(--pc-border);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--pc-ok);
  transition: width 0.25s ease;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
}

.stage-block {
  margin-top: 16px;
}

.stage-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.stage-head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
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

.stage-title {
  font-size: var(--pc-fs-md);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.wave-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wave-group {
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  background: var(--vp-c-bg);
  overflow: hidden;
}

.wave-header {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: var(--vp-c-bg);
  border: none;
  cursor: pointer;
  text-align: left;
  color: var(--vp-c-text-1);
  transition: background-color 0.14s ease;
}

.wave-header:hover {
  background: var(--vp-c-bg-soft);
}

.wave-caret {
  display: inline-block;
  font-size: var(--pc-fs-md);
  color: var(--pc-muted);
  transition: transform 0.15s ease;
}

.wave-caret.open {
  transform: rotate(90deg);
}

.wave-name {
  font-size: var(--pc-fs-md);
  font-weight: 700;
}

.wave-rows {
  border-top: 1px solid var(--pc-border);
}

.step-row {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.step-row:last-child {
  border-bottom: none;
}

.step-row.ready {
  border-left: 3px solid var(--pc-ok);
  padding-left: 11px;
}

.step-row.caught {
  display: block;
  background: var(--vp-c-bg-soft);
  padding: 8px 14px;
}

.step-boss-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}

.step-team-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  padding-top: 8px;
  border-top: 1px dashed var(--pc-border);
}

.caught-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}

.caught-name {
  font-size: var(--pc-fs-sm);
  font-weight: 600;
  color: var(--pc-muted);
  text-decoration: line-through;
}

.col-target {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 196px;
  flex: 0 0 auto;
}

.step-checkbox {
  width: 17px;
  height: 17px;
  accent-color: var(--vp-c-brand-1);
  flex-shrink: 0;
  cursor: pointer;
}

.col-stat {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  flex: 0 0 auto;
  min-width: 94px;
}

.boss-spawn-inline {
  flex: 1 1 260px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  min-width: 0;
}

.col-prereq {
  flex: 0 0 auto;
  min-width: 0;
}

.col-team {
  flex: 1 1 auto;
  min-width: 0;
}

.step-row.size-lg .col-team {
  flex: 1 0 100%;
  width: 100%;
}

.spawn-chip {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px;
  padding: 3px 9px;
  border-radius: var(--pc-r-sm);
  font-size: var(--pc-fs-xs);
  line-height: 1.45;
  word-break: break-word;
}

.spawn-chip-k {
  font-weight: 600;
  opacity: 0.78;
  flex-shrink: 0;
}

.spawn-chip.loc {
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
  color: var(--vp-c-text-1);
}

.spawn-chip.env {
  background: var(--pc-purple-bg);
  color: var(--pc-purple);
}

.spawn-chip.cond {
  background: var(--pc-warn-bg);
  border: 1px solid color-mix(in srgb, var(--pc-warn) 45%, transparent);
  color: var(--pc-warn);
}

.spawn-chip.open {
  background: var(--pc-ok-bg);
  color: var(--pc-ok);
  font-weight: 600;
}

.spawn-links {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  flex-shrink: 0;
}

.spawn-link {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  cursor: pointer;
  text-decoration: none !important;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}

.spawn-link:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.spawn-link.primary {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.spawn-link.primary:hover {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.stage3-body {
  padding: 12px;
  border-top: 1px solid var(--pc-border);
}

.elite-prereq-block {
  margin-bottom: 14px;
}

.elite-prereq-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
  margin-bottom: 10px;
  font-size: var(--pc-fs-sm);
}

.elite-prereq-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.elite-prereq-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
}

.ep-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
}

.ep-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: var(--pc-fs-sm);
}

.ep-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.ep-cost {
  white-space: normal;
  height: auto;
  line-height: 1.4;
}

@media (max-width: 720px) {
  .col-target {
    min-width: 0;
    flex: 1 1 auto;
  }
  .col-stat {
    min-width: 0;
    align-items: flex-end;
  }
  .boss-spawn-inline {
    flex: 1 0 100%;
  }
  .spawn-links {
    margin-left: 0;
  }
}
</style>
