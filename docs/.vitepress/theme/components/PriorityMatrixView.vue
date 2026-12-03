<script setup lang="ts">
import { computed, ref } from 'vue';
import priority2d from '../../data/priority-2d.json';
import marginalAxis from '../../data/marginal-axis.json';
import metaData from '../../data/meta.json';
import {
  priorityDim,
  priorityEndSub,
  priorityRankCost,
  priorityRankStage,
  priorityResSub,
  priorityTopN,
  type PriorityDimKey,
  type PriorityEndSubKey,
  type PriorityRankCostKey,
  type PriorityRankStageKey,
  type PriorityResSubKey,
  type PriorityTopN
} from '../utils/pageContext';
import { openQuickDex } from '../utils/quickDex';
import { getTypeTextColor } from '../utils/typeColor';
import { relaxScatterPoints } from '../utils/scatterRelax';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import PokemonSlot from './PokemonSlot.vue';

const { t, tf, isEn, pokeName, typeName } = useLocale();
const { trTasteExpr, trGemTier } = useDomainI18n();

export type PrioritySystemKey = 'shiny' | 'taste' | 'rank';

interface PriorityItem {
  id: number;
  num: number;
  spriteId: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
  isLegend: boolean;
  tasteMain: string;
  combo: number;
  end: number;
  res: number;
  resNoCost?: number;
  comboNoCost?: number;
  breedKind?: 'breed' | 'fossil' | 'no-egg';
  breedLabel?: string;
  gemTier?: number;
  gemTierZh?: string;
  shardPrice?: number;
  days15?: number;
  daysStep?: number;
  weekly?: { ug: number; bloc: number; candy: number };
  hits: {
    elite: number;
    bloc: number;
    candy: number;
    ug: number;
  };
  endDetail: {
    elite: number;
    bloc: number;
    candy: number;
    ug: number;
  };
  resDetail: {
    gen: number;
    costFactor?: number;
    stockScore?: number;
    margScore?: number;
    ug: number;
    bloc: number;
    candy: number;
  };
}

interface SystemPayload {
  key: PrioritySystemKey;
  title: string;
  poolSize: number;
  items: PriorityItem[];
}

const props = defineProps<{
  system: PrioritySystemKey;
}>();

const TOP_N_OPTIONS: PriorityTopN[] = [10, 20, 30, 50, 100];
const dimOptions = computed<{ key: PriorityDimKey; label: string }[]>(() => [
  { key: 'combo', label: t('二维综合', '2D Combo') },
  { key: 'end', label: t('只看终局', 'Endgame Only') },
  { key: 'res', label: t('只看资源', 'Resource Only') }
]);

const rawData = priority2d as unknown as {
  systems: Record<PrioritySystemKey, SystemPayload>;
};
const typeMap = metaData.types as Record<string, { key: string; zh: string; en?: string; color: string }>;

const sysData = computed(() => rawData.systems[props.system]);
const dim = priorityDim;
const endSub = priorityEndSub;
const resSub = priorityResSub;
const rankCost = priorityRankCost;
const rankStage = priorityRankStage;
const topN = priorityTopN;
const marginalGroups = marginalAxis.groups as unknown as Record<string, PriorityItem[]>;

const rankStageOptions = computed<{ key: PriorityRankStageKey; label: string; gems: number; step: string }[]>(() => [
  { key: 'r0', label: t('R0→R1 (全图)', 'R0→R1 (All)'), gems: 1, step: 'R0→R1' },
  { key: 'r1', label: 'R1→R2', gems: 2, step: 'R1→R2' },
  { key: 'r2', label: 'R2→R3', gems: 3, step: 'R2→R3' },
  { key: 'r3', label: 'R3→R4', gems: 4, step: 'R3→R4' },
  { key: 'r4', label: 'R4→R5', gems: 5, step: 'R4→R5' }
]);

const activeRankStageMeta = computed(
  () => rankStageOptions.value.find((o) => o.key === rankStage.value) || rankStageOptions.value[0]
);

const rankedItems = computed(() => {
  if (props.system !== 'rank') {
    return dim.value === 'end' ? sysData.value.items : marginalGroups[`start/${props.system}`];
  }
  const gKey = rankStage.value === 'r0' ? 'start/rank' : `rank/${rankStage.value}`;
  const resList = marginalGroups[gKey] || marginalGroups['start/rank'];
  if (dim.value !== 'end') return resList;
  if (rankStage.value === 'r0') return sysData.value.items;
  const activeIds = new Set(resList.map((i) => i.id));
  return sysData.value.items.filter((i) => activeIds.has(i.id));
});
const zoomMode = ref<'full' | 'focus'>('full');

const rankCostOptions = computed<{ key: PriorityRankCostKey; label: string }[]>(() => [
  { key: 'with-cost', label: t('计入造价', 'With Cost') },
  { key: 'no-cost', label: t('不计造价', 'Ignore Cost') }
]);

const endSubOptions = computed<{ key: PriorityEndSubKey; label: string }[]>(() => [
  { key: 'all', label: t('全部终局', 'All Endgame') },
  { key: 'elite', label: t('精英挑战', 'Elite') },
  { key: 'bloc', label: t('方块 Boss', 'Cube Boss') },
  { key: 'candy', label: t('糖果工厂', 'Candy') },
  { key: 'ug', label: t('地下通道', 'Underground') }
]);

const resSubOptions = computed<{ key: PriorityResSubKey; label: string }[]>(() => [
  { key: 'all', label: t('综合资源', 'All Resources') },
  { key: 'ug', label: t('地下通道', 'Underground') },
  { key: 'bloc', label: t('方块 Boss', 'Cube Boss') },
  { key: 'candy', label: t('糖果工厂', 'Candy') }
]);

const useNoCost = computed(() => props.system === 'rank' && rankCost.value === 'no-cost');
const effRes = (item: PriorityItem): number => (useNoCost.value ? (item.resNoCost ?? item.res) : item.res);
const effCombo = (item: PriorityItem): number => (useNoCost.value ? (item.comboNoCost ?? item.combo) : item.combo);

function rowMetricValue(item: PriorityItem): number {
  if (dim.value === 'end') return endSub.value === 'all' ? item.end : item.endDetail[endSub.value];
  if (dim.value === 'res') return resSub.value === 'all' ? effRes(item) : item.resDetail[resSub.value];
  return effCombo(item);
}

const useTieRanks = computed(() => dim.value === 'res' || (dim.value === 'end' && endSub.value !== 'all'));

const tieRankKey = (item: PriorityItem): number => Math.round(rowMetricValue(item) * 10) / 10;

const sortedItems = computed<PriorityItem[]>(() => {
  const arr = [...rankedItems.value];
  if (dim.value === 'res') {
    if (resSub.value !== 'all') {
      const sKey = resSub.value;
      arr.sort(
        (a, b) =>
          (b.weekly?.[sKey] ?? b.resDetail[sKey]) - (a.weekly?.[sKey] ?? a.resDetail[sKey]) ||
          b.resDetail[sKey] - a.resDetail[sKey] ||
          effRes(b) - effRes(a) ||
          a.id - b.id
      );
      return arr;
    }
    arr.sort((a, b) => effRes(b) - effRes(a) || b.end - a.end || a.id - b.id);
    return arr;
  }
  if (dim.value === 'end') {
    if (endSub.value !== 'all') {
      const eKey = endSub.value;
      arr.sort(
        (a, b) =>
          b.endDetail[eKey] - a.endDetail[eKey] ||
          b.hits[eKey] - a.hits[eKey] ||
          b.end - a.end ||
          a.id - b.id
      );
      return arr;
    }
    arr.sort((a, b) => b.end - a.end || effRes(b) - effRes(a) || a.id - b.id);
    return arr;
  }
  arr.sort((a, b) => effCombo(b) - effCombo(a) || b.end - a.end || effRes(b) - effRes(a) || a.id - b.id);
  return arr;
});

const tieRanks = computed(() => {
  const ranks = new Map<number, { place: number; count: number }>();
  if (!useTieRanks.value) return ranks;
  sortedItems.value.forEach((item, index) => {
    const key = tieRankKey(item);
    const existing = ranks.get(key);
    if (existing) existing.count++;
    else ranks.set(key, { place: index + 1, count: 1 });
  });
  return ranks;
});

const topSlice = computed<PriorityItem[]>(() => sortedItems.value.slice(0, topN.value));

// =========================================================================
// 二维象限坐标（860 × 440 画布，直接按真实得分放置大图标，允许自然重叠）
// =========================================================================
const PLOT_W = 860;
const PLOT_H = 440;
const PAD_L = 52;
const PAD_R = 28;
const PAD_T = 26;
const PAD_B = 42;

const avatarPx = computed(() => {
  if (topN.value <= 10) return 60;
  if (topN.value <= 20) return 52;
  if (topN.value <= 30) return 44;
  if (topN.value <= 50) return 38;
  return 32;
});

const bounds = computed(() => {
  if (zoomMode.value === 'full' || !topSlice.value.length) {
    return { minX: 0, maxX: 100, minY: 0, maxY: 100 };
  }
  const xs = topSlice.value.map(effRes);
  const ys = topSlice.value.map((i) => i.end);
  const minX = Math.max(0, Math.floor((Math.min(...xs) - 5) / 5) * 5);
  const maxX = Math.min(100, Math.ceil((Math.max(...xs) + 4) / 5) * 5);
  const minY = Math.max(0, Math.floor((Math.min(...ys) - 5) / 5) * 5);
  const maxY = Math.min(100, Math.ceil((Math.max(...ys) + 4) / 5) * 5);
  return {
    minX: maxX - minX < 20 ? Math.max(0, maxX - 20) : minX,
    maxX,
    minY: maxY - minY < 20 ? Math.max(0, maxY - 20) : minY,
    maxY
  };
});

function toPlotX(v: number, b = bounds.value): number {
  const innerW = PLOT_W - PAD_L - PAD_R;
  const ratio = (v - b.minX) / Math.max(1, b.maxX - b.minX);
  return PAD_L + Math.max(0, Math.min(1, ratio)) * innerW;
}

function toPlotY(v: number, b = bounds.value): number {
  const innerH = PLOT_H - PAD_T - PAD_B;
  const ratio = (v - b.minY) / Math.max(1, b.maxY - b.minY);
  return PAD_T + (1 - Math.max(0, Math.min(1, ratio))) * innerH;
}

const xTicks = computed(() => {
  const { minX, maxX } = bounds.value;
  if (zoomMode.value === 'full') return [0, 25, 50, 75, 100];
  const step = maxX - minX <= 40 ? 10 : 20;
  const out: number[] = [];
  for (let v = Math.ceil(minX / step) * step; v <= maxX; v += step) out.push(v);
  return out;
});

const yTicks = computed(() => {
  const { minY, maxY } = bounds.value;
  if (zoomMode.value === 'full') return [0, 25, 50, 75, 100];
  const step = maxY - minY <= 40 ? 10 : 20;
  const out: number[] = [];
  for (let v = Math.ceil(minY / step) * step; v <= maxY; v += step) out.push(v);
  return out;
});

const diagonalLine = computed(() => {
  const b = bounds.value;
  const lo = Math.max(b.minX, b.minY);
  const hi = Math.min(b.maxX, b.maxY);
  if (lo >= hi) return null;
  return { x1: toPlotX(lo, b), y1: toPlotY(lo, b), x2: toPlotX(hi, b), y2: toPlotY(hi, b) };
});

const hoveredId = ref<number | null>(null);

const plotNodes = computed(() => {
  const raw = topSlice.value.map((item, idx) => ({
    item,
    rank: idx + 1,
    rawX: toPlotX(effRes(item)),
    rawY: toPlotY(item.end)
  }));
  const r = avatarPx.value * 0.48;
  return relaxScatterPoints(raw, {
    minDist: Math.round(avatarPx.value * 0.78),
    minX: PAD_L + r,
    maxX: PLOT_W - PAD_R - r,
    minY: PAD_T + r,
    maxY: PLOT_H - PAD_B - r
  });
});

const hoveredNode = computed(() =>
  hoveredId.value === null ? null : plotNodes.value.find((n) => n.item.id === hoveredId.value) || null
);

function spriteSrc(item: PriorityItem): string {
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${item.spriteId}.png`;
}

function onSpriteError(e: Event, item: PriorityItem) {
  const img = e.target as HTMLImageElement | null;
  if (!img || img.dataset.fallbackDone) return;
  img.dataset.fallbackDone = '1';
  img.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${item.spriteId}.png`;
}

function ringClass(item: PriorityItem): string {
  if (props.system === 'shiny') {
    return item.breedKind === 'no-egg' ? 'ring-warn' : 'ring-nonleg';
  }
  return item.isLegend ? 'ring-leg' : 'ring-nonleg';
}

function primaryLabel(): string {
  if (dim.value === 'end') {
    if (endSub.value === 'elite') return t('精英', 'Elite');
    if (endSub.value === 'bloc') return t('方块', 'Cubes');
    if (endSub.value === 'candy') return t('糖果', 'Candy');
    if (endSub.value === 'ug') return t('地下', 'UG');
    return t('终局', 'Endgame');
  }
  if (dim.value === 'res') {
    if (resSub.value === 'ug') return t('地下', 'UG');
    if (resSub.value === 'bloc') return t('方块', 'Cubes');
    if (resSub.value === 'candy') return t('糖果', 'Candy');
    return t('资源', 'Resource');
  }
  return t('综合', 'Combo');
}

function primaryScoreText(item: PriorityItem): string {
  const val = rowMetricValue(item);
  if (useTieRanks.value) return val.toFixed(1);
  return String(Math.round(val));
}

function scoreBarColor(score: number): string {
  if (score >= 85) return 'var(--pc-ok)';
  if (score >= 60) return '#2563eb';
  if (score >= 40) return '#d97706';
  return '#64748b';
}
</script>

<template>
  <div class="pm-wrap">
    <!-- 进阶优先阶数切换（R0->R1 全图 / R1->R2..R4->R5 仅最优阵容登场宝可梦） -->
    <div v-if="props.system === 'rank'" class="pc-panel pm-bar-panel">
      <div class="pm-toolbar">
        <div class="pm-ctrl-group">
          <div class="pc-tabs" role="tablist" :aria-label="t('切换升阶阶段', 'Select Rank Step')">
            <button
              v-for="opt in rankStageOptions"
              :key="opt.key"
              type="button"
              class="pc-tab"
              role="tab"
              :aria-selected="rankStage === opt.key"
              :class="{ active: rankStage === opt.key }"
              @click="rankStage = opt.key"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
        <span class="pm-score-lbl">
          {{
            rankStage === 'r0'
              ? t('全图候选 · 1 颗宝石', 'Full Pool · 1 Gem')
              : tf('仅统计三副本最优解上场主力 · {n} 颗宝石', 'Optimal-Roster Active Only · {n} Gems', { n: activeRankStageMeta.gems })
          }}
        </span>
      </div>
    </div>

    <!-- 移动端切换条 + 二维图坐标范围与图例条 -->
    <div v-if="dim === 'combo'" class="pc-panel pm-bar-panel">
      <div class="pm-toolbar">
        <div class="pm-ctrl-group pc-mobile-only">
          <div class="pc-tabs" role="tablist" :aria-label="t('切换视角', 'Switch view')">
            <button
              v-for="opt in dimOptions"
              :key="opt.key"
              type="button"
              class="pc-tab"
              role="tab"
              :aria-selected="dim === opt.key"
              :class="{ active: dim === opt.key }"
              @click="dim = opt.key"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="pm-ctrl-group pc-mobile-only">
          <div class="pc-tabs" role="tablist" :aria-label="t('切换数量', 'Switch count')">
            <button
              v-for="n in TOP_N_OPTIONS"
              :key="n"
              type="button"
              class="pc-tab"
              role="tab"
              :aria-selected="topN === n"
              :class="{ active: topN === n }"
              @click="topN = n"
            >
              {{ n }}
            </button>
          </div>
        </div>

        <div class="pm-ctrl-group">
          <div class="pc-tabs" role="tablist" :aria-label="t('切换坐标范围', 'Switch plot range')">
            <button type="button" class="pc-tab" :class="{ active: zoomMode === 'full' }" @click="zoomMode = 'full'">
              {{ t('0~100 全图', '0–100 Full') }}
            </button>
            <button type="button" class="pc-tab" :class="{ active: zoomMode === 'focus' }" @click="zoomMode = 'focus'">
              {{ t('聚焦分布区', 'Zoom Cluster') }}
            </button>
          </div>
        </div>

        <div v-if="props.system === 'rank'" class="pm-ctrl-group">
          <div class="pc-tabs" role="tablist" :aria-label="t('是否计入宝石造价', 'Toggle Rank-Up cost factor')">
            <button
              v-for="opt in rankCostOptions"
              :key="opt.key"
              type="button"
              class="pc-tab"
              role="tab"
              :aria-selected="rankCost === opt.key"
              :class="{ active: rankCost === opt.key }"
              @click="rankCost = opt.key"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="pm-legend">
          <template v-if="props.system === 'shiny'">
            <span class="pm-leg-item"><i class="pm-dot ring-nonleg" />{{ t('可孵蛋', 'Breedable') }}</span>
            <span class="pm-leg-item"><i class="pm-dot ring-warn" />{{ t('不可生蛋', 'Unbreedable') }}</span>
          </template>
          <template v-else>
            <span class="pm-leg-item"><i class="pm-dot ring-leg" />{{ t('传说 / 幻兽', 'Legendary / Mythical') }}</span>
            <span class="pm-leg-item"><i class="pm-dot ring-nonleg" />{{ t('非传说', 'Non-Legendary') }}</span>
          </template>
        </div>
      </div>
    </div>

    <!-- 单维度细分切换 + 移动端控制条 -->
    <div v-else class="pc-panel pm-bar-panel">
      <div class="pm-toolbar">
        <div class="pm-ctrl-group">
          <div
            v-if="dim === 'end'"
            class="pc-tabs"
            role="tablist"
            :aria-label="t('切换终局细分子榜', 'Select Endgame Breakdown')"
          >
            <button
              v-for="opt in endSubOptions"
              :key="opt.key"
              type="button"
              class="pc-tab"
              role="tab"
              :aria-selected="endSub === opt.key"
              :class="{ active: endSub === opt.key }"
              @click="endSub = opt.key"
            >
              {{ opt.label }}
            </button>
          </div>
          <div
            v-else
            class="pc-tabs"
            role="tablist"
            :aria-label="t('切换资源细分子榜', 'Select Resource Breakdown')"
          >
            <button
              v-for="opt in resSubOptions"
              :key="opt.key"
              type="button"
              class="pc-tab"
              role="tab"
              :aria-selected="resSub === opt.key"
              :class="{ active: resSub === opt.key }"
              @click="resSub = opt.key"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
        <div v-if="props.system === 'rank' && dim === 'res' && resSub === 'all'" class="pm-ctrl-group">
          <div class="pc-tabs" role="tablist" :aria-label="t('是否计入宝石造价', 'Toggle Rank-Up cost factor')">
            <button
              v-for="opt in rankCostOptions"
              :key="opt.key"
              type="button"
              class="pc-tab"
              role="tab"
              :aria-selected="rankCost === opt.key"
              :class="{ active: rankCost === opt.key }"
              @click="rankCost = opt.key"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
        <div class="pm-ctrl-group pc-mobile-only">
          <div class="pc-tabs" role="tablist" :aria-label="t('切换视角', 'Switch view')">
            <button
              v-for="opt in dimOptions"
              :key="opt.key"
              type="button"
              class="pc-tab"
              role="tab"
              :aria-selected="dim === opt.key"
              :class="{ active: dim === opt.key }"
              @click="dim = opt.key"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
        <div class="pm-ctrl-group pc-mobile-only">
          <div class="pc-tabs" role="tablist" :aria-label="t('切换数量', 'Switch count')">
            <button
              v-for="n in TOP_N_OPTIONS"
              :key="n"
              type="button"
              class="pc-tab"
              role="tab"
              :aria-selected="topN === n"
              :class="{ active: topN === n }"
              @click="topN = n"
            >
              {{ n }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 1. 二维象限纯图标散点图（点击图标直接跳转图鉴） -->
    <section v-if="dim === 'combo'" class="pc-panel pm-chart-panel" :aria-label="t('终局与资源二维分布图', 'Endgame vs Resource 2D scatter plot')">
      <div class="pm-plot-shell">
        <div class="pm-plot-canvas" :style="{ aspectRatio: `${PLOT_W} / ${PLOT_H}` }">
          <svg
            class="pm-plot-svg"
            :viewBox="`0 0 ${PLOT_W} ${PLOT_H}`"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <rect
              v-if="bounds.maxX >= 50 && bounds.maxY >= 50"
              :x="toPlotX(Math.max(50, bounds.minX))"
              :y="toPlotY(bounds.maxY)"
              :width="Math.max(0, toPlotX(bounds.maxX) - toPlotX(Math.max(50, bounds.minX)))"
              :height="Math.max(0, toPlotY(Math.max(50, bounds.minY)) - toPlotY(bounds.maxY))"
              class="pm-quad-core"
            />

            <g v-for="xt in xTicks" :key="`gx-${xt}`">
              <line
                :x1="toPlotX(xt)"
                :y1="PAD_T"
                :x2="toPlotX(xt)"
                :y2="PLOT_H - PAD_B"
                :class="xt === 50 ? 'pm-axis-mid' : 'pm-grid-line'"
              />
              <text :x="toPlotX(xt)" :y="PLOT_H - PAD_B + 16" text-anchor="middle" class="pm-tick-txt">
                {{ xt }}
              </text>
            </g>

            <g v-for="yt in yTicks" :key="`gy-${yt}`">
              <line
                :x1="PAD_L"
                :y1="toPlotY(yt)"
                :x2="PLOT_W - PAD_R"
                :y2="toPlotY(yt)"
                :class="yt === 50 ? 'pm-axis-mid' : 'pm-grid-line'"
              />
              <text :x="PAD_L - 8" :y="toPlotY(yt) + 4" text-anchor="end" class="pm-tick-txt">
                {{ yt }}
              </text>
            </g>

            <rect
              :x="PAD_L"
              :y="PAD_T"
              :width="PLOT_W - PAD_L - PAD_R"
              :height="PLOT_H - PAD_T - PAD_B"
              class="pm-plot-frame"
            />

            <line
              v-if="diagonalLine"
              :x1="diagonalLine.x1"
              :y1="diagonalLine.y1"
              :x2="diagonalLine.x2"
              :y2="diagonalLine.y2"
              class="pm-diag-line"
            />

            <text
              v-if="bounds.maxX >= 50 && bounds.maxY >= 50"
              :x="PLOT_W - PAD_R - 10"
              :y="Math.max(PAD_T + 18, toPlotY(Math.max(50, bounds.minY)) - 10)"
              text-anchor="end"
              class="pm-quad-label pm-quad-core-txt"
            >
              {{ t('双修核心', 'Dual Core') }}
            </text>
            <text :x="PAD_L + 10" :y="PAD_T + 16" text-anchor="start" class="pm-quad-label">{{ t('终局特化', 'Endgame Specialist') }}</text>
            <text :x="PLOT_W - PAD_R - 10" :y="PLOT_H - PAD_B - 10" text-anchor="end" class="pm-quad-label">
              {{ t('资源性价比', 'Resource Value') }}
            </text>
            <text :x="PAD_L + 10" :y="PLOT_H - PAD_B - 10" text-anchor="start" class="pm-quad-label">{{ t('过渡补位', 'Early Flex') }}</text>

            <text :x="(PAD_L + PLOT_W - PAD_R) / 2" :y="PLOT_H - 6" text-anchor="middle" class="pm-axis-title">
              {{ t('资源分 →', 'Resource Score →') }}
            </text>
            <text
              x="16"
              :y="(PAD_T + PLOT_H - PAD_B) / 2"
              text-anchor="middle"
              :transform="`rotate(-90 16 ${(PAD_T + PLOT_H - PAD_B) / 2})`"
              class="pm-axis-title"
            >
              {{ t('↑ 终局分', '↑ Endgame Score') }}
            </text>

            <g v-for="n in plotNodes" :key="`tether-${n.item.id}`">
              <template v-if="n.drifted">
                <line
                  :x1="n.rawX"
                  :y1="n.rawY"
                  :x2="n.x"
                  :y2="n.y"
                  class="pm-tether"
                  :class="{ active: hoveredId === n.item.id }"
                />
                <circle :cx="n.rawX" :cy="n.rawY" r="2.2" class="pm-tether-dot" :class="{ active: hoveredId === n.item.id }" />
              </template>
            </g>
          </svg>

          <!-- 纯图标点位层：双向联动高亮 + 精致悬浮卡 -->
          <div class="pm-nodes-layer">
            <button
              v-for="n in plotNodes"
              :key="`node-${n.item.id}`"
              type="button"
              class="pm-avatar-node"
              :class="[
                ringClass(n.item),
                {
                  'is-hovered': hoveredId === n.item.id,
                  'is-dim': hoveredId !== null && hoveredId !== n.item.id
                }
              ]"
              :style="{
                left: `${(n.x / PLOT_W) * 100}%`,
                top: `${(n.y / PLOT_H) * 100}%`,
                width: `${avatarPx}px`,
                height: `${avatarPx}px`,
                zIndex: hoveredId === n.item.id ? 260 : Math.max(1, topN + 10 - n.rank)
              }"
              :aria-label="`${pokeName(n.item.id, n.item.nameZh)} ${t('图鉴', 'Dex')}`"
              @mouseenter="hoveredId = n.item.id"
              @mouseleave="hoveredId = null"
              @focus="hoveredId = n.item.id"
              @blur="hoveredId = null"
              @click="openQuickDex(n.item.id)"
            >
              <img
                :src="spriteSrc(n.item)"
                :alt="pokeName(n.item.id, n.item.nameZh)"
                loading="lazy"
                @error="onSpriteError($event, n.item)"
              />
            </button>

            <div
              v-if="hoveredNode"
              class="pm-tooltip"
              :class="{ 'below': hoveredNode.y < 110, 'align-left': hoveredNode.x < 160, 'align-right': hoveredNode.x > PLOT_W - 180 }"
              :style="{
                left: `${(hoveredNode.x / PLOT_W) * 100}%`,
                top: `${(hoveredNode.y / PLOT_H) * 100}%`
              }"
            >
              <div class="pm-tip-head">
                <span class="pm-tip-rank">#{{ hoveredNode.rank }}</span>
                <strong>{{ pokeName(hoveredNode.item.id, hoveredNode.item.nameZh) }}</strong>
              </div>
              <div class="pm-tip-metrics">
                <span>{{ t('综合', 'Combo') }} <b>{{ Math.round(effCombo(hoveredNode.item)) }}</b></span>
                <span>{{ t('终局', 'End') }} <b>{{ Math.round(hoveredNode.item.end) }}</b></span>
                <span>{{ t('资源', 'Res') }} <b>{{ Math.round(effRes(hoveredNode.item)) }}</b></span>
              </div>
              <div class="pm-tip-hint">{{ t('点击查看临时图鉴', 'Click for Quick Pokédex') }}</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 2. 榜单列表（选什么维度就按什么维度排序并展示对应分数） -->
    <section class="pc-panel pm-list-panel" :aria-label="t('优先养成排行榜', 'Priority Leaderboard')">
      <div class="pm-rows">
        <div
          v-for="(item, idx) in topSlice"
          :key="`${props.system}-${rankStage}-${dim}-${item.id}`"
          class="pm-row"
          :class="{ 'is-linked': hoveredId === item.id }"
          @mouseenter="hoveredId = item.id"
          @mouseleave="hoveredId = null"
          @click="openQuickDex(item.id)"
        >
          <div class="pm-row-left">
            <span class="pm-row-rank" :class="{ top3: idx < 3 }">
              #{{ useTieRanks ? tieRanks.get(tieRankKey(item))?.place : idx + 1 }}
            </span>
            <PokemonSlot :id="item.id" :name="item.nameZh" size="sm" variant="avatar" />
            <div class="pm-row-ident">
              <div class="pm-row-name-line">
                <strong class="pm-name-txt">{{ pokeName(item.id, item.nameZh) }}</strong>
                <span
                  v-for="(tz, ti) in item.typesZh"
                  :key="tz"
                  class="pc-type-pill"
                  :data-type="item.types[ti]"
                  :style="{
                    backgroundColor: typeMap[item.types[ti]]?.color || '#64748b',
                    color: getTypeTextColor(item.types[ti])
                  }"
                >
                  {{ typeName(item.types[ti], tz) }}
                </span>
              </div>
              <div v-if="props.system !== 'shiny'" class="pm-row-sub">
                <template v-if="props.system === 'taste'">
                  <span>{{ trTasteExpr(item.tasteMain) }}</span>
                </template>
                <template v-else>
                  <span v-if="activeRankStageMeta.gems === 1">
                    {{ tf('{tier}档({price}碎片)', 'Tier {tier} ({price} Shards)', { tier: trGemTier(item.gemTierZh || ''), price: item.shardPrice ?? 0 }) }}
                  </span>
                  <span v-else>
                    {{ tf('{tier}档({price}碎片×{g})', 'Tier {tier} ({price}×{g} Shards)', { tier: trGemTier(item.gemTierZh || ''), price: item.shardPrice ?? 0, g: activeRankStageMeta.gems }) }}
                  </span> ·
                  <span v-if="dim !== 'end'">{{ tf('{step} 约 {d} 天', '{step} ~{d}d', { step: activeRankStageMeta.step, d: item.daysStep?.toFixed(1) ?? '0.0' }) }}</span>
                  <span v-else>{{ tf('R5约{d}天', 'R5 ~{d}d', { d: item.days15 ?? 0 }) }}</span>
                </template>
              </div>
            </div>
          </div>

          <div class="pm-row-scores">
            <div class="pm-main-score">
              <span class="pm-score-lbl">{{ primaryLabel() }}</span>
              <strong class="pm-score-num">{{ primaryScoreText(item) }}</strong>
              <div class="pm-bar-track">
                <div
                  class="pm-bar-fill"
                  :style="{ width: `${Math.min(100, rowMetricValue(item))}%`, backgroundColor: scoreBarColor(rowMetricValue(item)) }"
                />
              </div>
            </div>

            <div v-if="dim === 'combo'" class="pm-sub-metrics">
              <div class="pm-mini-metric">
                <span>{{ t('终局', 'End') }} <b>{{ Math.round(item.end) }}</b></span>
                <div class="pm-mini-track"><div class="pm-mini-fill" :style="{ width: `${item.end}%` }" /></div>
              </div>
              <div class="pm-mini-metric">
                <span>{{ t('资源', 'Res') }} <b>{{ Math.round(effRes(item)) }}</b></span>
                <div class="pm-mini-track"><div class="pm-mini-fill res" :style="{ width: `${effRes(item)}%` }" /></div>
              </div>
            </div>

            <div v-else-if="dim === 'end'" class="pm-sub-chips">
              <template v-if="endSub === 'all'">
                <span class="pm-bd-chip">{{ t('精英', 'Elite') }} <b>{{ Math.round(item.endDetail.elite) }}</b> <i>({{ tf('{n}场', '{n}', { n: item.hits.elite }) }})</i></span>
                <span class="pm-bd-chip">{{ t('方块', 'Cubes') }} <b>{{ Math.round(item.endDetail.bloc) }}</b> <i>({{ item.hits.bloc }}/16)</i></span>
                <span class="pm-bd-chip">{{ t('糖果', 'Candy') }} <b>{{ Math.round(item.endDetail.candy) }}</b> <i>({{ item.hits.candy }}/18)</i></span>
                <span class="pm-bd-chip">{{ t('地下', 'UG') }} <b>{{ Math.round(item.endDetail.ug) }}</b> <i>({{ item.hits.ug }}/20)</i></span>
              </template>
              <span v-else-if="endSub === 'elite'" class="pm-bd-chip highlight">{{ tf('上场 {n} 场', '{n} fights', { n: item.hits.elite }) }}</span>
              <span v-else-if="endSub === 'bloc'" class="pm-bd-chip highlight">{{ tf('上场 {hits}/16', 'Hit {hits}/16', { hits: item.hits.bloc }) }}</span>
              <span v-else-if="endSub === 'candy'" class="pm-bd-chip highlight">{{ tf('上场 {hits}/18', 'Hit {hits}/18', { hits: item.hits.candy }) }}</span>
              <span v-else class="pm-bd-chip highlight">{{ tf('上场 {hits}/20', 'Hit {hits}/20', { hits: item.hits.ug }) }}</span>
            </div>

            <div v-else class="pm-sub-chips">
              <template v-if="resSub === 'all'">
                <span v-if="item.resDetail.stockScore != null" class="pm-bd-chip highlight">{{ t('底盘', 'Stock') }} <b>{{ Math.round(item.resDetail.stockScore) }}</b></span>
                <span v-if="item.resDetail.margScore != null" class="pm-bd-chip highlight">{{ t('增产', 'Gain') }} <b>{{ Math.round(item.resDetail.margScore) }}</b></span>
                <span class="pm-bd-chip">{{ t('地下', 'UG') }} <b>{{ Math.round(item.resDetail.ug) }}</b> <i v-if="item.weekly">{{ isEn ? `${Math.max(0, item.weekly.ug).toFixed(1)} shard-eq/wk` : `${Math.max(0, item.weekly.ug).toFixed(1)} 碎片等值/周` }}</i></span>
                <span class="pm-bd-chip">{{ t('方块', 'Cubes') }} <b>{{ Math.round(item.resDetail.bloc) }}</b> <i v-if="item.weekly">{{ isEn ? `${Math.max(0, item.weekly.bloc).toFixed(2)}/wk` : `${Math.max(0, item.weekly.bloc).toFixed(2)} 块/周` }}</i></span>
                <span class="pm-bd-chip">{{ t('糖果', 'Candy') }} <b>{{ Math.round(item.resDetail.candy) }}</b> <i v-if="item.weekly">{{ isEn ? `${(Math.max(0, item.weekly.candy) / 1000).toFixed(1)}k XP/wk` : `${(Math.max(0, item.weekly.candy) / 10000).toFixed(1)} 万 XP/周` }}</i></span>
              </template>
              <span v-else-if="resSub === 'ug' && item.weekly" class="pm-bd-chip highlight">
                {{ isEn ? `+${Math.max(0, item.weekly.ug).toFixed(1)} shard-eq/wk` : `+${Math.max(0, item.weekly.ug).toFixed(1)} 碎片等值/周` }}
              </span>
              <span v-else-if="resSub === 'bloc' && item.weekly" class="pm-bd-chip highlight">
                {{ isEn ? `+${Math.max(0, item.weekly.bloc).toFixed(2)} cubes/wk` : `+${Math.max(0, item.weekly.bloc).toFixed(2)} 块/周` }}
              </span>
              <span v-else-if="item.weekly" class="pm-bd-chip highlight">
                {{ isEn ? `+${(Math.max(0, item.weekly.candy) / 1000).toFixed(1)}k XP/wk` : `+${(Math.max(0, item.weekly.candy) / 10000).toFixed(1)} 万 XP/周` }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <div v-if="dim !== 'end'" class="pc-panel pm-bar-panel">
      <div class="pm-toolbar">
        <span>{{ tf('{total} 只参评 · 当前展示 {shown} 只', '{total} evaluated · showing {shown}', { total: rankedItems.length, shown: topSlice.length }) }}</span>
        <details><summary>{{ t('横轴怎么算', 'How Resource Score Works') }}</summary>
          <p>{{ t('横轴融合「资源主力底盘（50%）」与「单项养成边际增幅（50%）」。边际部分固定在 R0 普通无口味起步基线上，只对当前宝可梦做单项养成，按奇偶交叉折计算地下（16 局同步层随机数+精确期望掉落）、方块（40 局）与糖果（16 局同步层随机数）的每周真实增产；精英挑战计入纵轴终局分。', 'The Resource axis blends stock farming strength (50%) with single-upgrade marginal gain (50%). Marginal gain starts from an R0 normal, unflavored baseline, upgrading one Pokémon at a time across cross-validated Underground (16 per-floor-synced runs with exact expected loot), Cube Boss (40 runs), and Candy Factory (16 synced runs) weekly outputs; Elite challenges count toward the Endgame axis.') }}</p>
          <p>{{ t('同副本内所有队伍均按相对最弱入选槽位的连续竞争力（r^6）平滑折算，不做一刀切截断；地下、方块与糖果各自按实测第 1 名为满分并经开方压缩等权汇总，再融合底盘拉满到 0~100。', 'All teams receive smooth continuous competitiveness weighting (r^6 vs the weakest selected slot) without a hard cutoff. Underground, Cubes, and Candy are each scaled to 100 at their #1 observed gain with square-root damping for equal weighting, then blended with Stock and normalized to 0–100.') }}</p>
          <p v-if="props.system === 'rank'">{{ t('进阶优先在 R0→R1 测评全图鉴（1 颗宝石），R1→R2 至 R4→R5 仅统计各副本当下最优阵容实际登场的宝可梦单阶增量与 2~5 颗宝石耗时；「增产」与「底盘」完全解耦展示，计入造价模式会在「50% 底盘 + 50% 增产」底座上乘以对数等待系数 1 / (1 + 0.2 × ln(天数 / 最快天数))，也可一键切换「不计造价」。', 'Rank-Up Priority evaluates the full pool for R0→R1 (1 gem), and restricts R1→R2 through R4→R5 to Pokémon active in each stage’s optimal dungeon lineups (2–5 gems). Stock and Gain show pure resource strength; With Cost multiplies the 50/50 base by 1 / (1 + 0.2 × ln(days / minDays)), or toggle Ignore Cost for pure ceiling gain.') }}</p>
        </details>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pm-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pm-bar-panel {
  padding: 10px 14px;
}

.pm-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
}

.pm-toolbar :deep(.pc-tabs) {
  margin-bottom: 0;
}

.pm-ctrl-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.pm-legend {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-left: auto;
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.pm-leg-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.pm-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 2px solid currentColor;
  display: inline-block;
}
.pm-dot.ring-leg { border-color: #d97706; background: rgba(217, 119, 6, 0.22); }
.pm-dot.ring-nonleg { border-color: #2563eb; background: rgba(37, 99, 235, 0.2); }
.pm-dot.ring-warn { border-color: #dc2626; background: rgba(220, 38, 38, 0.2); }

/* 二维象限图 */
.pm-chart-panel {
  padding: 12px 14px;
}

.pm-plot-shell {
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  overflow: visible;
}

.pm-plot-canvas {
  position: relative;
  width: 100%;
  min-height: 340px;
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  overflow: visible;
}

.pm-plot-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

.pm-quad-core {
  fill: rgba(21, 128, 61, 0.055);
}

.pm-grid-line {
  stroke: var(--pc-border);
  stroke-width: 1;
  stroke-dasharray: 2 3;
}

.pm-axis-mid {
  stroke: var(--vp-c-text-3);
  stroke-width: 1.25;
  stroke-dasharray: 5 4;
  opacity: 0.7;
}

.pm-plot-frame {
  fill: none;
  stroke: var(--pc-border);
  stroke-width: 1.2;
}

.pm-diag-line {
  stroke: var(--vp-c-brand-1);
  stroke-width: 1;
  stroke-dasharray: 4 5;
  opacity: 0.3;
}

.pm-tick-txt {
  font-size: 11px;
  fill: var(--pc-muted);
}

.pm-axis-title {
  font-size: 12px;
  font-weight: 600;
  fill: var(--vp-c-text-2);
}

.pm-quad-label {
  font-size: 11px;
  font-weight: 600;
  fill: var(--vp-c-text-3);
  opacity: 0.78;
}

.pm-quad-core-txt {
  fill: var(--pc-ok);
}

.pm-nodes-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  isolation: isolate;
  z-index: 1;
}

.pm-avatar-node {
  position: absolute;
  transform: translate(-50%, -50%);
  pointer-events: auto;
  border-radius: 50%;
  padding: 1px;
  background: rgba(255, 255, 255, 0.85);
  border: 2px solid #2563eb;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.dark .pm-avatar-node {
  background: rgba(30, 32, 40, 0.86);
}

.pm-avatar-node.ring-leg { border-color: #d97706; }
.pm-avatar-node.ring-nonleg { border-color: #2563eb; }
.pm-avatar-node.ring-warn { border-color: #dc2626; }

.pm-avatar-node img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  image-rendering: pixelated;
}

.pm-avatar-node:hover,
.pm-avatar-node.is-hovered {
  z-index: 260 !important;
  transform: translate(-50%, -50%) scale(1.24);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft), 0 8px 18px rgba(15, 23, 42, 0.24);
}

.pm-avatar-node.is-dim {
  opacity: 0.34;
}

.pm-tether {
  stroke: var(--vp-c-text-3);
  stroke-width: 1;
  stroke-dasharray: 2 2;
  opacity: 0.35;
}

.pm-tether.active {
  stroke: var(--vp-c-brand-1);
  stroke-width: 1.6;
  opacity: 0.9;
}

.pm-tether-dot {
  fill: var(--vp-c-text-3);
  opacity: 0.45;
}

.pm-tether-dot.active {
  fill: var(--vp-c-brand-1);
  opacity: 1;
}

.pm-tooltip {
  position: absolute;
  transform: translate(-50%, calc(-100% - 28px));
  z-index: 320;
  pointer-events: none;
  min-width: 184px;
  padding: 8px 11px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: color-mix(in srgb, var(--pc-surface) 95%, transparent);
  backdrop-filter: blur(8px);
  box-shadow: var(--pc-shadow-md);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.pm-tooltip.below {
  transform: translate(-50%, 28px);
}

.pm-tooltip.align-left {
  transform: translate(-12%, calc(-100% - 28px));
}

.pm-tooltip.below.align-left {
  transform: translate(-12%, 28px);
}

.pm-tooltip.align-right {
  transform: translate(-88%, calc(-100% - 28px));
}

.pm-tooltip.below.align-right {
  transform: translate(-88%, 28px);
}

.pm-tip-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
}

.pm-tip-rank {
  font-size: var(--pc-fs-xs);
  font-weight: 800;
  color: var(--vp-c-brand-1);
  font-variant-numeric: tabular-nums;
}

.pm-tip-metrics {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.pm-tip-metrics b {
  color: var(--vp-c-text-1);
}

.pm-tip-hint {
  font-size: var(--pc-fs-xs);
  color: var(--vp-c-text-3);
}

/* 榜单 */
.pm-list-panel {
  padding: 12px 14px;
}

.pm-rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pm-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding: 9px 12px;
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  background: var(--pc-surface);
  cursor: pointer;
  transition: border-color 0.16s var(--pc-ease), background-color 0.16s var(--pc-ease), box-shadow 0.16s var(--pc-ease);
}

.pm-row:hover,
.pm-row.is-linked {
  border-color: var(--vp-c-brand-1);
  background: color-mix(in srgb, var(--vp-c-brand-soft) 50%, var(--pc-surface));
  box-shadow: var(--pc-shadow-xs);
}

.pm-row-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 220px;
}

.pm-row-rank {
  min-width: 34px;
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--pc-muted);
  text-align: center;
}

.pm-row-rank.top3 {
  color: var(--vp-c-brand-1);
  font-size: var(--pc-fs-md);
}

.pm-row-ident {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.pm-row-name-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.pm-name-txt {
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
}

.pm-type-tag {
  font-size: 11px;
  font-weight: 600;
  padding: 0 6px;
  border-radius: var(--pc-r-pill);
  border: 1px solid;
}

.pm-row-sub {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.pm-row-scores {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: 1;
  justify-content: flex-end;
  flex-wrap: wrap;
}

.pm-main-score {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 165px;
}

.pm-score-lbl {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.pm-score-num {
  min-width: 28px;
  text-align: right;
  font-size: var(--pc-fs-lg);
}

.pm-bar-track {
  width: 84px;
  height: 8px;
  border-radius: 999px;
  background: var(--pc-card-bg);
  overflow: hidden;
  border: 1px solid var(--pc-border);
}

.pm-bar-fill {
  height: 100%;
  border-radius: 999px;
}

.pm-sub-metrics {
  display: flex;
  gap: 12px;
}

.pm-mini-metric {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 76px;
  font-size: var(--pc-fs-xs);
}

.pm-mini-track {
  width: 76px;
  height: 5px;
  border-radius: 999px;
  background: var(--pc-card-bg);
  overflow: hidden;
}

.pm-mini-fill {
  height: 100%;
  background: #2563eb;
}

.pm-mini-fill.res {
  background: var(--pc-ok);
}

.pm-sub-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: flex-end;
}

.pm-bd-chip {
  font-size: var(--pc-fs-xs);
  padding: 2px 7px;
  border-radius: var(--pc-r-sm);
  background: var(--pc-card-bg);
  border: 1px solid var(--pc-border);
}

.pm-bd-chip.highlight {
  border-color: rgba(37, 99, 235, 0.35);
  background: rgba(37, 99, 235, 0.08);
}

.pm-bd-chip i {
  font-style: normal;
  color: var(--pc-muted);
}

@media (max-width: 760px) {
  .pm-legend {
    margin-left: 0;
  }
  .pm-row {
    flex-direction: column;
    align-items: stretch;
  }
  .pm-row-scores {
    justify-content: space-between;
  }
  .pm-sub-chips {
    justify-content: flex-start;
  }
}
</style>
