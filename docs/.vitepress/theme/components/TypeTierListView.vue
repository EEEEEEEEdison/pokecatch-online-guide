<script setup lang="ts">
import { computed, ref } from 'vue';
import typeTiersData from '../../data/type-tiers.json';
import PokemonSlot from './PokemonSlot.vue';
import { getTypeTextColor } from '../utils/typeColor';
import { typeCategory } from '../utils/pageContext';

const activeTypeKey = ref(typeTiersData.types[0].key);
const categoryFilter = typeCategory;
const query = ref('');

const currentType = computed(() => {
  return typeTiersData.types.find((t) => t.key === activeTypeKey.value) || typeTiersData.types[0];
});

const normalizedQuery = computed(() => query.value.trim().toLowerCase());

// 搜索时跨全 18 属性匹配，未搜索时按当前选中属性展示
const filteredEntries = computed(() => {
  const q = normalizedQuery.value;
  if (q) {
    const seen = new Set<number>();
    const results: (typeof currentType.value.regulars)[number][] = [];
    for (const tg of typeTiersData.types) {
      for (const m of [...tg.legends, ...tg.regulars]) {
        if (seen.has(m.id)) continue;
        if (categoryFilter.value === 'regular' && m.isLegend) continue;
        if (categoryFilter.value === 'legend' && !m.isLegend) continue;
        if (
          m.nameZh.toLowerCase().includes(q) ||
          m.topMoves.some((mv) => mv.nameZh.toLowerCase().includes(q))
        ) {
          seen.add(m.id);
          results.push(m);
        }
      }
    }
    return results.sort((a, b) => b.totalScore - a.totalScore);
  }

  return categoryFilter.value === 'legend'
    ? currentType.value.legends
    : categoryFilter.value === 'regular'
      ? currentType.value.regulars
      : [...currentType.value.legends, ...currentType.value.regulars].sort(
          (a, b) => b.totalScore - a.totalScore
        );
});

const groupedByTier = computed(() => {
  const groups = [
    { tier: 'S', label: 'S 级 · 版本核心顶点', items: [] as typeof filteredEntries.value },
    { tier: 'A', label: 'A 级 · 高强度主力', items: [] as typeof filteredEntries.value },
    { tier: 'B', label: 'B 级 · 过渡与特化备选', items: [] as typeof filteredEntries.value }
  ];
  for (const item of filteredEntries.value) {
    const g = groups.find((x) => x.tier === item.tier) || groups[2];
    g.items.push(item);
  }
  return groups.filter((g) => g.items.length > 0);
});

function clearFilters() {
  categoryFilter.value = 'all';
  query.value = '';
}

function fmtPower(power: number) {
  return Number.isInteger(power) ? String(power) : String(Number(power.toFixed(1)));
}
</script>

<template>
  <div class="types-wrap">
    <!-- 18 属性选择墙：默认中性圆点按钮，仅激活态上属性色 -->
    <div class="pc-panel">
      <div class="type-btn-grid" role="tablist" aria-label="选择宝可梦属性">
        <button
          v-for="t in typeTiersData.types"
          :key="t.key"
          type="button"
          role="tab"
          :aria-selected="!normalizedQuery && activeTypeKey === t.key"
          class="type-btn"
          :class="{ active: !normalizedQuery && activeTypeKey === t.key }"
          :style="{ '--tb-color': t.color, '--tb-text': getTypeTextColor(t.key) }"
          @click="activeTypeKey = t.key; query = ''"
        >
          <span class="type-dot" :style="{ backgroundColor: t.color }" />
          <span class="type-zh">{{ t.zh }}</span>
          <span class="type-cnt">{{ t.totalFinalCount }}</span>
        </button>
      </div>

      <div class="pc-controls" style="margin-top: 14px; margin-bottom: 0;">
        <div class="pc-seg pc-mobile-only" role="group" aria-label="筛选常规或传说">
          <button
            type="button"
            class="pc-seg-btn"
            :class="{ active: categoryFilter === 'all' }"
            @click="categoryFilter = 'all'"
          >
            全部
          </button>
          <button
            type="button"
            class="pc-seg-btn"
            :class="{ active: categoryFilter === 'regular' }"
            @click="categoryFilter = 'regular'"
          >
            仅非传说常规
          </button>
          <button
            type="button"
            class="pc-seg-btn"
            :class="{ active: categoryFilter === 'legend' }"
            @click="categoryFilter = 'legend'"
          >
            仅传说 / 幻兽
          </button>
        </div>

        <input
          v-model="query"
          class="pc-input"
          type="search"
          placeholder="全属性搜索宝可梦或招式，例如：地震"
          aria-label="全属性搜索宝可梦或招式"
        />

        <button v-if="categoryFilter !== 'all' || query" type="button" class="pc-btn" @click="clearFilters">
          清空筛选
        </button>
      </div>
    </div>

    <!-- 当前属性强度梯度列表 -->
    <div class="pc-panel">
      <div class="summary-bar">
        <span
          v-if="!normalizedQuery"
          class="pc-type-pill pc-type-pill-lg"
          :data-type="currentType.key"
          :style="{ backgroundColor: currentType.color, color: getTypeTextColor(currentType.key) }"
        >
          {{ currentType.zh }}系
        </span>
        <span v-else class="pc-tag">全图鉴搜索</span>
        <h3 class="summary-title">
          <template v-if="!normalizedQuery">
            终极形态共 {{ currentType.totalFinalCount }} 只
            <span class="pc-meta">（传说 {{ currentType.legendCount }} · 常规 {{ currentType.regularCount }}）</span>
          </template>
          <template v-else>
            匹配“{{ query }}”共 {{ filteredEntries.length }} 只终极形态
          </template>
        </h3>
      </div>

      <div v-if="!groupedByTier.length" class="pc-empty">
        没有匹配的宝可梦。清空筛选条件后可查看当前属性全部强度分档。
      </div>

      <div v-else class="tier-sections">
        <div v-for="grp in groupedByTier" :key="grp.tier" class="tier-section">
          <div class="tier-header">
            <span class="tier-mark" :class="`tm-${grp.tier.toLowerCase()}`">{{ grp.tier }}</span>
            <span class="tier-title">{{ grp.label }}</span>
            <span class="pc-meta">{{ grp.items.length }} 只</span>
          </div>

          <div class="mon-grid">
            <div
              v-for="m in grp.items"
              :key="m.id"
              class="mon-card"
              :class="`mc-${grp.tier.toLowerCase()}`"
            >
              <div class="mon-head">
                <PokemonSlot
                  :id="m.id"
                  :name="m.nameZh"
                  :sub-text="`${m.typesZh.join(' / ')} · ${m.isLegend ? '传说' : '常规'}`"
                  variant="inline"
                />
                <div class="score-box">
                  <div class="score-val">{{ m.totalScore }}</div>
                  <div class="score-lbl">实战分</div>
                </div>
              </div>

              <div v-if="m.topMoves.length" class="moves-line">
                <template v-for="(mv, i) in m.topMoves" :key="mv.nameZh">
                  <span v-if="i > 0" class="move-sep">·</span>
                  <span class="move-item">
                    <strong>{{ mv.nameZh }}</strong>
                    <span class="move-meta">{{ mv.typeZh }} {{ fmtPower(mv.power) }}</span>
                  </span>
                </template>
              </div>

              <div class="stats-row">
                <span>HP {{ m.stats100.hp }}</span>
                <span>物攻 {{ m.stats100.atk }}</span>
                <span>特攻 {{ m.stats100.spa }}</span>
                <span>速度 {{ m.stats100.spe }}</span>
              </div>

              <div v-if="m.tags.length" class="tags-row">
                <span v-for="tg in m.tags" :key="tg" class="pc-tag">
                  {{ tg }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.type-btn-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(108px, 1fr));
  gap: 8px;
}

.type-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 10px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-sm);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.type-btn:hover:not(.active) {
  border-color: var(--vp-c-brand-1);
}

.type-btn.active {
  background: var(--tb-color);
  border-color: var(--tb-color);
  color: var(--tb-text, #ffffff);
}

.dark .type-btn.active {
  background: color-mix(in srgb, var(--tb-color) 82%, var(--vp-c-bg));
  border-color: color-mix(in srgb, var(--tb-color) 82%, var(--vp-c-bg));
}

.type-btn.active .type-cnt {
  color: var(--tb-text, #ffffff);
  opacity: 0.85;
}

.type-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
}

.dark .type-dot {
  filter: saturate(0.84) brightness(0.95);
}

.type-btn.active .type-dot {
  background: var(--tb-text, #ffffff) !important;
  filter: none;
}

.type-cnt {
  margin-left: auto;
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.summary-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding-bottom: 14px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--pc-border);
}

.summary-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: var(--pc-fs-lg) !important;
  font-weight: 700 !important;
  line-height: 1.35 !important;
}

.tier-sections {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.tier-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.tier-mark {
  width: 28px;
  height: 28px;
  border-radius: var(--pc-r-sm);
  color: #ffffff;
  font-size: var(--pc-fs-md);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.tm-s {
  background: var(--pc-tier-s);
}

.tm-a {
  background: var(--pc-tier-a);
}

.tm-b {
  background: var(--pc-tier-b);
}

.tier-title {
  font-size: var(--pc-fs-lg);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.mon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
  gap: 12px;
}

.mon-card {
  padding: 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  overflow: hidden;
}

.mon-card.mc-s {
  border-left: 3px solid var(--pc-tier-s);
}

.mon-card.mc-a {
  border-left: 3px solid var(--pc-tier-a);
}

.mon-card.mc-b {
  border-left: 3px solid var(--pc-tier-b);
}

.mon-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}

.mon-head :deep(.ps-inline) {
  flex: 1 1 auto;
  min-width: 0;
}

.score-box {
  text-align: right;
  flex-shrink: 0;
  min-width: 56px;
}

.score-val {
  font-size: var(--pc-fs-xl);
  font-weight: 700;
  color: var(--vp-c-text-1);
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.score-lbl {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.moves-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
  line-height: 1.45;
}

.move-item {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
}

.move-meta {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.move-sep {
  color: var(--pc-border);
}

.stats-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: auto;
  padding-top: 2px;
}
</style>
