<script setup lang="ts">
import { computed, ref } from 'vue';
import typeTiersData from '../../data/type-tiers.json';
import PokemonSlot from './PokemonSlot.vue';
import { getTypeTextColor } from '../utils/typeColor';

const activeTypeKey = ref(typeTiersData.types[0].key);
const categoryFilter = ref<'all' | 'regular' | 'legend'>('all');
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

  const list =
    categoryFilter.value === 'legend'
      ? currentType.value.legends
      : categoryFilter.value === 'regular'
        ? currentType.value.regulars
        : [...currentType.value.legends, ...currentType.value.regulars].sort(
            (a, b) => b.totalScore - a.totalScore
          );
  return list;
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
    <!-- 18 属性选择墙 -->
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
        <div class="cat-pills">
          <button
            type="button"
            class="cat-pill"
            :class="{ active: categoryFilter === 'all' }"
            @click="categoryFilter = 'all'"
          >
            全部
          </button>
          <button
            type="button"
            class="cat-pill"
            :class="{ active: categoryFilter === 'regular' }"
            @click="categoryFilter = 'regular'"
          >
            仅非传说常规
          </button>
          <button
            type="button"
            class="cat-pill"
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
      <div class="pc-hero-banner" :style="{ borderLeftColor: currentType.color }">
        <div>
          <span
            v-if="!normalizedQuery"
            class="pc-type-pill pc-type-pill-lg"
            :data-type="currentType.key"
            :style="{ backgroundColor: currentType.color, color: getTypeTextColor(currentType.key) }"
          >
            {{ currentType.zh }}属性强度榜
          </span>
          <span v-else class="pc-badge pc-badge-ok">全图鉴搜索结果</span>
          <h3 class="banner-title">
            <template v-if="!normalizedQuery">
              {{ currentType.zh }}系终极形态共 {{ currentType.totalFinalCount }} 只（传说 {{ currentType.legendCount }} · 常规 {{ currentType.regularCount }}）
            </template>
            <template v-else>
              匹配“{{ query }}”共 {{ filteredEntries.length }} 只终极形态
            </template>
          </h3>
        </div>
      </div>

      <div v-if="!groupedByTier.length" class="pc-empty">
        没有匹配的宝可梦。清空筛选条件后可查看当前属性全部强度分档。
      </div>

      <div v-else class="tier-sections">
        <div v-for="grp in groupedByTier" :key="grp.tier" class="tier-section">
          <div class="tier-header">
            <span class="tier-mark" :class="`tm-${grp.tier.toLowerCase()}`">{{ grp.tier }}</span>
            <span class="tier-title">{{ grp.label }}（{{ grp.items.length }} 只）</span>
          </div>

          <div class="mon-grid">
            <div v-for="m in grp.items" :key="m.id" class="mon-card">
              <div class="mon-head">
                <PokemonSlot
                  :id="m.id"
                  :name="m.nameZh"
                  :badge-text="m.isLegend ? '传说' : '常规'"
                  :badge-tone="m.isLegend ? 'brand' : 'neutral'"
                  :sub-text="m.typesZh.join(' / ')"
                  variant="compact"
                />
                <div class="score-box">
                  <div class="score-val">{{ m.totalScore }}</div>
                  <div class="score-lbl">实战分</div>
                </div>
              </div>

              <div class="moves-row">
                <span v-for="mv in m.topMoves" :key="mv.nameZh" class="move-chip">
                  {{ mv.nameZh }} <small>{{ mv.typeZh }}·{{ fmtPower(mv.power) }}</small>
                </span>
              </div>

              <div class="stats-row">
                <span>HP {{ m.stats100.hp }}</span>
                <span>物攻 {{ m.stats100.atk }}</span>
                <span>特攻 {{ m.stats100.spa }}</span>
                <span>速度 {{ m.stats100.spe }}</span>
              </div>

              <div v-if="m.tags.length" class="tags-row">
                <span v-for="tg in m.tags" :key="tg" class="pc-badge pc-badge-ok">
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
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px solid var(--pc-border);
  border-bottom: 3px solid var(--tb-color);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.14s ease;
}

.type-btn:hover {
  transform: translateY(-1px);
  border-color: var(--tb-color);
}

.type-btn.active {
  background: var(--tb-color);
  border-color: var(--tb-color);
  color: var(--tb-text, #ffffff);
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

.type-btn.active .type-dot {
  background: var(--tb-text, #ffffff) !important;
}

.type-cnt {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.cat-pills {
  display: flex;
  gap: 6px;
}

.cat-pill {
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.cat-pill.active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.banner-title {
  margin: 6px 0 0 !important;
  font-size: 18px !important;
  border: none !important;
  padding: 0 !important;
}

.tier-sections {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.tier-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.tier-mark {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  color: #ffffff;
  font-size: 16px;
  font-weight: 900;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.tm-s {
  background: #dc2626;
}

.tm-a {
  background: #d97706;
}

.tm-b {
  background: #2563eb;
}

.tier-title {
  font-size: 16px;
  font-weight: 700;
}

.mon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
  gap: 10px;
}

.mon-card {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  overflow: hidden;
}

.mon-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.mon-head :deep(.ps-compact) {
  flex: 1 1 auto;
  min-width: 0;
}

.score-box {
  text-align: right;
  flex-shrink: 0;
  min-width: 52px;
  padding-top: 2px;
}

.score-val {
  font-size: 18px;
  font-weight: 800;
  color: var(--vp-c-brand-1);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.score-lbl {
  font-size: 11px;
  color: var(--pc-muted);
}

.moves-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.move-chip {
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
}

.move-chip small {
  color: var(--pc-muted);
  font-weight: 500;
}

.stats-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
</style>
