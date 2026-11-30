<script setup lang="ts">
import { computed, ref } from 'vue';
import shinyData from '../../data/shiny-priority.json';
import { shinyTier, type ShinyTierFilterKey } from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';

interface ShinyItem {
  rank: number;
  tier: 'S' | 'A' | 'B';
  score: number;
  id: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
  breedKind: 'breed' | 'fossil' | 'no-egg';
  breedLabel: string;
  obtainTip: string;
  targetBuild: string;
  scenes: string[];
  metrics: {
    eliteShinyTop1: number;
    eliteShinyTop3: number;
    blocHits: number;
    ugThemes: number;
    candyFactory: boolean;
  };
}

interface PensionMechanics {
  unlock: string;
  wildShinyRate: string;
  eggBaseShinyRate: string;
  eggShinyParentRate: string;
  eggShinyParentWithBerry: string;
  eggTimeHours: number;
  hatchTimeHours: number;
  candyIntervalMin: number;
  candyMult: number;
  belueBerrySource: string;
  noEggNames: string[];
}

const data = shinyData as unknown as {
  gameVersion: string;
  build: string;
  pensionMechanics: PensionMechanics;
  items: ShinyItem[];
};

const tierFilter = shinyTier;
const breedFilter = ref<'all' | 'breed' | 'fossil' | 'no-egg'>('all');
const query = ref('');

const displayedList = computed<ShinyItem[]>(() => {
  const q = query.value.trim().toLowerCase();
  return data.items.filter((item) => {
    if (tierFilter.value !== 'all' && item.tier !== tierFilter.value) return false;
    if (breedFilter.value !== 'all' && item.breedKind !== breedFilter.value) return false;
    if (!q) return true;
    return (
      item.nameZh.toLowerCase().includes(q) ||
      item.typesZh.some((t) => t.toLowerCase().includes(q)) ||
      item.obtainTip.toLowerCase().includes(q) ||
      item.scenes.some((s) => s.toLowerCase().includes(q))
    );
  });
});

const hasActiveFilters = computed(
  () => tierFilter.value !== 'all' || breedFilter.value !== 'all' || query.value.trim() !== ''
);

function clearFilters() {
  tierFilter.value = 'all';
  breedFilter.value = 'all';
  query.value = '';
}

function tierBadgeClass(tier: 'S' | 'A' | 'B') {
  if (tier === 'S') return 'tb-s';
  if (tier === 'A') return 'tb-a';
  return 'tb-b';
}

function breedBadgeClass(kind: ShinyItem['breedKind']) {
  if (kind === 'no-egg') return 'pc-badge-warn';
  if (kind === 'fossil') return 'pc-badge-purple';
  return 'pc-badge-ok';
}
</script>

<template>
  <div class="sp-wrap">
    <!-- 1. 培育屋刷闪收益与机制速览 -->
    <div class="pc-panel">
      <div class="pc-hero-banner" style="margin-bottom: 12px;">
        <div class="sp-banner-copy">
          <div class="pc-meta">异色推荐 · 四大终局非传说刷闪顺位</div>
          <h3 class="sp-banner-title">
            精英神兽传说锁非闪，265 场 Top 1 共 900 席由非传说异色扛起
          </h3>
          <div class="sp-banner-sub">
            非传说异色提供全属性 +10% 与培育屋产糖 ×{{ data.pensionMechanics.candyMult }}；先养高复用可孵蛋主力，再攻化石与禁产蛋定点。
          </div>
        </div>

        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">异色全属性</div>
            <div class="pc-kpi-val ok">+10%</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">异色亲代出闪</div>
            <div class="pc-kpi-val">1 / 16</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">配靛莓果出闪</div>
            <div class="pc-kpi-val ok">1 / 8</div>
          </div>
        </div>
      </div>

      <div class="sp-mech-strip">
        <div class="sp-mech-item">
          <strong>出闪概率跃升</strong>：野生 {{ data.pensionMechanics.wildShinyRate }} → 孵蛋基础 {{ data.pensionMechanics.eggBaseShinyRate }} → 异色亲代 {{ data.pensionMechanics.eggShinyParentRate }} → 配靛莓果 {{ data.pensionMechanics.eggShinyParentWithBerry }}。
        </div>
        <div class="sp-mech-item">
          <strong>孵蛋与等待队列</strong>：产蛋 {{ data.pensionMechanics.eggTimeHours }} 小时 + 孵化 {{ data.pensionMechanics.hatchTimeHours }} 小时，糖果周期 {{ data.pensionMechanics.candyIntervalMin }} 分钟；{{ data.pensionMechanics.belueBerrySource }}。
        </div>
        <div class="sp-mech-item is-warn">
          <strong>禁产蛋名单</strong>：{{ data.pensionMechanics.noEggNames.join('、') }}以及传说/幻兽（玛纳霏可产霏欧纳蛋），需通过野生或定点遇敌刷闪。
        </div>
      </div>
    </div>

    <!-- 2. 筛选与异色推荐榜单 -->
    <div class="pc-panel">
      <div class="sp-toolbar">
        <div class="pc-seg pc-mobile-only" role="group" aria-label="按梯度筛选">
          <button
            v-for="t in (['all', 'S', 'A', 'B'] as ShinyTierFilterKey[])"
            :key="t"
            type="button"
            class="pc-seg-btn"
            :class="{ active: tierFilter === t }"
            @click="tierFilter = t"
          >
            {{ t === 'all' ? '全部梯度' : `${t} 级` }}
          </button>
        </div>

        <div class="pc-seg" role="group" aria-label="按刷闪途径筛选">
          <button
            v-for="b in ([
              { key: 'all', label: '全部途径' },
              { key: 'breed', label: '培育屋孵蛋' },
              { key: 'fossil', label: '化石复活孵蛋' },
              { key: 'no-egg', label: '禁产蛋定点' }
            ] as const)"
            :key="b.key"
            type="button"
            class="pc-seg-btn"
            :class="{ active: breedFilter === b.key }"
            @click="breedFilter = b.key"
          >
            {{ b.label }}
          </button>
        </div>

        <input
          v-model="query"
          class="pc-input sp-search"
          type="search"
          placeholder="搜索宝可梦、初阶或玩法（如：精英、战槌龙）"
          aria-label="搜索宝可梦、初阶或玩法"
        />

        <span class="pc-meta sp-count">
          显示 {{ displayedList.length }} / {{ data.items.length }} 只
        </span>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="pc-btn pc-btn-sm"
          @click="clearFilters"
        >
          清空筛选
        </button>
      </div>

      <div v-if="!displayedList.length" class="pc-empty">
        没有匹配的宝可梦。清空筛选条件后可查看全部 {{ data.items.length }} 只推荐对象。
      </div>

      <div v-else class="sp-list">
        <div
          v-for="item in displayedList"
          :key="item.id"
          class="sp-row"
          :class="`tier-${item.tier.toLowerCase()}`"
        >
          <div class="sp-left">
            <span class="sp-rank">#{{ item.rank }}</span>
            <span class="sp-tier-badge" :class="tierBadgeClass(item.tier)">{{ item.tier }}</span>
            <PokemonSlot
              :id="item.id"
              :name="item.nameZh"
              :sub-text="item.typesZh.join(' / ')"
              variant="inline"
            />
          </div>

          <div class="sp-mid">
            <div class="sp-build-line">
              <span class="pc-badge" :class="breedBadgeClass(item.breedKind)">
                {{ item.breedLabel }}
              </span>
              <strong class="sp-target">{{ item.targetBuild }}</strong>
            </div>

            <div class="sp-scenes">
              <span v-for="sc in item.scenes" :key="sc" class="pc-tag">{{ sc }}</span>
            </div>

            <div class="sp-obtain-tip">{{ item.obtainTip }}</div>
          </div>

          <div class="sp-score-col">
            <div class="sp-score-val">{{ item.score }}</div>
            <div class="sp-score-bar">
              <span class="sp-score-fill" :style="{ width: `${item.score}%` }" />
            </div>
            <div class="pc-meta">综合分</div>
          </div>
        </div>
      </div>

      <div class="sp-footnote pc-meta">
        统计口径：基于 PokeCatch Online v{{ data.gameVersion }}（Build {{ data.build }}），聚合全 265 场精英神兽挑战异色刚需、16 只宝可方块首领、地下通道 500 层 6 主题梯队与糖果工厂非传说主力频次。
      </div>
    </div>
  </div>
</template>

<style scoped>
.sp-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sp-banner-copy {
  flex: 1 1 360px;
  min-width: 0;
}

.sp-banner-title {
  margin: 4px 0 !important;
  font-size: var(--pc-fs-lg) !important;
  font-weight: 700 !important;
  border: none !important;
  padding: 0 !important;
  line-height: 1.4 !important;
}

.sp-banner-sub {
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
  line-height: 1.55;
}

.sp-mech-strip {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 14px;
  border-radius: var(--pc-r-md);
  background: var(--vp-c-bg);
  border: 1px dashed var(--pc-border);
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.55;
}

.sp-mech-item strong {
  color: var(--vp-c-text-1);
}

.sp-mech-item.is-warn {
  color: var(--pc-warn);
}

.sp-mech-item.is-warn strong {
  color: var(--pc-warn);
}

.sp-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.sp-search {
  min-width: 220px;
  flex: 1 1 240px;
  max-width: 340px;
}

.sp-count {
  margin-left: auto;
}

.sp-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sp-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  border-left: 4px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.sp-row.tier-s {
  border-left-color: var(--pc-tier-s);
}

.sp-row.tier-a {
  border-left-color: var(--pc-tier-a);
}

.sp-row.tier-b {
  border-left-color: var(--pc-tier-b);
}

.sp-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 246px;
  min-width: 220px;
}

.sp-rank {
  font-weight: 800;
  font-size: var(--pc-fs-md);
  min-width: 30px;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-1);
}

.sp-tier-badge {
  width: 26px;
  height: 26px;
  border-radius: var(--pc-r-sm);
  font-size: var(--pc-fs-xs);
  font-weight: 800;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tb-s {
  background: var(--pc-tier-s);
}

.tb-a {
  background: var(--pc-tier-a);
}

.tb-b {
  background: var(--pc-tier-b);
}

.sp-mid {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 360px;
  min-width: 0;
}

.sp-build-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.sp-target {
  font-size: var(--pc-fs-xs);
  color: var(--vp-c-text-1);
}

.sp-scenes {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.sp-obtain-tip {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.45;
}

.sp-score-col {
  margin-left: auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  min-width: 64px;
}

.sp-score-val {
  font-size: var(--pc-fs-lg);
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-brand-1);
}

.sp-score-bar {
  width: 56px;
  height: 5px;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-default-soft);
  overflow: hidden;
}

.sp-score-fill {
  display: block;
  height: 100%;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-brand-1);
}

.sp-footnote {
  margin-top: 12px;
}

@media (max-width: 640px) {
  .sp-left {
    flex: 1 1 100%;
  }
  .sp-score-col {
    margin-left: 0;
    flex-direction: row;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding-top: 6px;
    border-top: 1px dashed var(--pc-border);
  }
  .sp-score-bar {
    flex: 1 1 auto;
    max-width: 140px;
  }
}
</style>
