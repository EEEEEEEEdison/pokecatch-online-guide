<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import rankData from '../../data/rank-priority.json';
import metaData from '../../data/meta.json';
import { rankPool, type RankPoolKey } from '../utils/pageContext';
import { getTypeTextColor } from '../utils/typeColor';
import PokemonSlot from './PokemonSlot.vue';

interface RankItem {
  rank: number;
  tier: 'S' | 'A' | 'B';
  score: number;
  id: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
  gemTier: number;
  shardPrice: number;
  bestGemType: string;
  gemSaveTip: string;
  plan: {
    startRank: number;
    endRank: number;
    startGems: number;
    endGems: number;
    label: string;
  };
  scenes: string[];
  metrics: {
    eliteTop1R: number;
    eliteTop3R: number;
    eliteMaxR: number;
    blocHits: number;
    inBlocUniversal: boolean;
    ugThemes: number;
    ugTopTeams: number;
    candyFactory: boolean;
  };
}

interface PoolData {
  key: RankPoolKey;
  gemTier: number;
  name: string;
  shortName: string;
  rarityZh: string;
  color: string;
  shardPrice: number;
  sourceSummary: string;
  isolationNote: string;
  items: RankItem[];
  crowdedTypes: { key: string; zh: string; count: number }[];
  availableTypes: { key: string; zh: string; count: number }[];
}

interface RankRow {
  rank: number;
  label: string;
  stepGems: number;
  totalGems: number;
  statMult: string;
  statPct: string;
  xpMult: string;
  shardsLegend: number;
  shardsRare: number;
  shardsUncommon: number;
}

const data = rankData as unknown as {
  gameVersion: string;
  build: string;
  rankTable: RankRow[];
  pools: Record<RankPoolKey, PoolData>;
};

const typeMap = metaData.types as Record<string, { zh: string; color: string }>;

const POOL_ORDER: RankPoolKey[] = ['legend', 'rare', 'uncommon'];

const POOL_META: Record<
  RankPoolKey,
  { badge: string; flow: string; accent: string; accentSoft: string }
> = {
  legend: {
    badge: '不可合成',
    flow: '独立传说晶洞 + 精英神兽/联盟奖励',
    accent: '#d99b00',
    accentSoft: 'rgba(245, 197, 24, 0.14)'
  },
  rare: {
    badge: '3 罕见合成',
    flow: '精英限 1 传说下的 5 席非传说主力',
    accent: '#9333ea',
    accentSoft: 'rgba(168, 85, 247, 0.13)'
  },
  uncommon: {
    badge: '3 普通合成',
    flow: '先养满本池核心，多余再 3 合 1 进稀有',
    accent: '#2563eb',
    accentSoft: 'rgba(59, 130, 246, 0.13)'
  }
};

const tierFilter = ref<'all' | 'S' | 'A' | 'B'>('all');
const typeFilter = ref<string>('all');
const query = ref('');

// 切换宝石池时重置属性筛选，避免跨池空选
watch(rankPool, () => {
  typeFilter.value = 'all';
});

const currentPool = computed<PoolData>(() => data.pools[rankPool.value]);

const displayedList = computed<RankItem[]>(() => {
  const q = query.value.trim().toLowerCase();
  return currentPool.value.items.filter((item) => {
    if (tierFilter.value !== 'all' && item.tier !== tierFilter.value) return false;
    if (typeFilter.value !== 'all' && !item.types.includes(typeFilter.value)) return false;
    if (!q) return true;
    return (
      item.nameZh.toLowerCase().includes(q) ||
      item.typesZh.some((t) => t.toLowerCase().includes(q)) ||
      item.scenes.some((s) => s.toLowerCase().includes(q)) ||
      item.gemSaveTip.toLowerCase().includes(q)
    );
  });
});

const hasActiveFilters = computed(
  () => tierFilter.value !== 'all' || typeFilter.value !== 'all' || query.value.trim() !== ''
);

function clearFilters() {
  tierFilter.value = 'all';
  typeFilter.value = 'all';
  query.value = '';
}

function getTypeStyle(typeKey: string) {
  return {
    backgroundColor: typeMap[typeKey]?.color || '#7c8696',
    color: getTypeTextColor(typeKey)
  };
}

function getTypeZh(typeKey: string) {
  return typeMap[typeKey]?.zh || typeKey;
}

function tierBadgeClass(tier: 'S' | 'A' | 'B') {
  if (tier === 'S') return 'tb-s';
  if (tier === 'A') return 'tb-a';
  return 'tb-b';
}

function isPreferredGem(item: RankItem, typeKey: string) {
  return item.types.length >= 2 && item.bestGemType === typeKey && item.gemSaveTip.startsWith('优先');
}

function formatNum(n: number) {
  return n.toLocaleString('zh-CN');
}
</script>

<template>
  <div class="rp-wrap">
    <!-- 1. 三大独立宝石池分流总览（卡片即切换入口） -->
    <div class="pc-panel">
      <div class="rp-pool-grid" role="tablist" aria-label="按宝石稀有度切换材料池">
        <button
          v-for="pk in POOL_ORDER"
          :key="pk"
          type="button"
          role="tab"
          :aria-selected="rankPool === pk"
          class="rp-pool-card"
          :class="{ active: rankPool === pk }"
          :style="{
            '--pool-accent': POOL_META[pk].accent,
            '--pool-soft': POOL_META[pk].accentSoft
          }"
          @click="rankPool = pk"
        >
          <div class="rp-pool-head">
            <span class="rp-pool-title">
              <i class="rp-pool-dot" />
              {{ data.pools[pk].name }}
            </span>
            <span class="rp-pool-price">{{ formatNum(data.pools[pk].shardPrice) }} 碎片</span>
          </div>

          <div class="rp-pool-flow">
            <span class="rp-pool-chip">{{ POOL_META[pk].badge }}</span>
            <span>{{ POOL_META[pk].flow }}</span>
          </div>

          <div class="rp-pool-bottom">
            <div class="rp-pool-avatars">
              <PokemonSlot
                v-for="top in data.pools[pk].items.slice(0, 3)"
                :key="top.id"
                :id="top.id"
                variant="avatar"
                size="sm"
                disable-dex-link
              />
            </div>
            <div class="rp-pool-meta">
              <span class="pc-meta">上榜 {{ data.pools[pk].items.length }} 只</span>
              <span class="rp-crowded">
                紧缺：{{ data.pools[pk].crowdedTypes.map((c) => c.zh).join(' / ') }}
              </span>
            </div>
          </div>
        </button>
      </div>

      <!-- 核心硬规则条 -->
      <div class="rp-rule-strip">
        <div class="rp-rule-item">
          <strong>合成隔离</strong>：普通、罕见按 3 合 1 依次升至稀有，无法合出传说。普通池终极形态仅 9 只，普通宝石全部合罕见即可。
        </div>
        <div class="rp-rule-item">
          <strong>阶数消耗</strong>：R1~R5 依次需 1~5 颗同稀有度宝石（共 15 颗），每阶全属性 ×1.15。双属性宝可梦可任选一系宝石。
        </div>
        <div class="rp-rule-item is-warn">
          <strong>注意</strong>：升阶后等级重置回 Lv.5，升级经验需求 ×1.5^阶数，且已升阶的宝可梦无法再进化。
        </div>
      </div>
    </div>

    <!-- 2. 当前材料池榜单与手中宝石属性反查 -->
    <div class="pc-panel">
      <div class="rp-board-head">
        <div class="rp-board-title-group">
          <h2 class="rp-board-title">
            <i class="rp-pool-dot" :style="{ backgroundColor: POOL_META[rankPool].accent }" />
            {{ currentPool.name }} · Top {{ currentPool.items.length }}
          </h2>
          <span class="pc-badge pc-badge-neutral">
            单颗 {{ formatNum(currentPool.shardPrice) }} 碎片
          </span>
        </div>
        <div class="rp-board-sub">
          <span><strong>来源</strong>：{{ currentPool.sourceSummary }}</span>
          <span class="rp-sep">·</span>
          <span>{{ currentPool.isolationNote }}</span>
        </div>
      </div>

      <!-- 工具栏：梯度筛选 + 搜索 -->
      <div class="rp-toolbar">
        <div class="pc-seg" role="group" aria-label="按梯度筛选">
          <button
            v-for="t in (['all', 'S', 'A', 'B'] as const)"
            :key="t"
            type="button"
            class="pc-seg-btn"
            :class="{ active: tierFilter === t }"
            @click="tierFilter = t"
          >
            {{ t === 'all' ? '全部梯度' : `${t} 级` }}
          </button>
        </div>

        <input
          v-model="query"
          class="pc-input rp-search"
          type="search"
          placeholder="搜索宝可梦、属性或玩法（如：精英、地下）"
          aria-label="搜索宝可梦、属性或玩法"
        />

        <span class="pc-meta rp-count">
          显示 {{ displayedList.length }} / {{ currentPool.items.length }} 只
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

      <!-- 按手中宝石属性反查 -->
      <div class="rp-type-bar" role="group" aria-label="按宝石属性筛选">
        <span class="rp-type-bar-label">按宝石属性查归属：</span>
        <button
          type="button"
          class="rp-type-btn"
          :class="{ active: typeFilter === 'all' }"
          @click="typeFilter = 'all'"
        >
          全部属性
        </button>
        <button
          v-for="t in currentPool.availableTypes"
          :key="t.key"
          type="button"
          class="rp-type-btn"
          :class="{ active: typeFilter === t.key }"
          @click="typeFilter = typeFilter === t.key ? 'all' : t.key"
        >
          <span class="rp-type-swatch" :style="{ backgroundColor: typeMap[t.key]?.color || '#7c8696' }" />
          <span>{{ t.zh }}</span>
          <span class="rp-type-cnt">{{ t.count }}</span>
        </button>
      </div>

      <!-- 空状态 -->
      <div v-if="!displayedList.length" class="pc-empty">
        当前宝石池没有匹配的宝可梦。清空筛选条件后可查看本池全部 {{ currentPool.items.length }} 只推荐对象。
      </div>

      <!-- 榜单列表 -->
      <div v-else class="rp-list">
        <div
          v-for="item in displayedList"
          :key="`${rankPool}-${item.id}`"
          class="rp-row"
          :class="`tier-${item.tier.toLowerCase()}`"
        >
          <!-- 左栏：顺位 + 梯度 + 宝可梦 -->
          <div class="rp-left">
            <span class="rp-rank">#{{ item.rank }}</span>
            <span class="rp-tier-badge" :class="tierBadgeClass(item.tier)">{{ item.tier }}</span>
            <PokemonSlot
              :id="item.id"
              :name="item.nameZh"
              :sub-text="item.typesZh.join(' / ')"
              variant="inline"
            />
          </div>

          <!-- 中栏：目标阶数 + 可用宝石属性 + 实测依据 -->
          <div class="rp-mid">
            <div class="rp-plan-line">
              <span class="rp-plan-pill" :class="{ high: item.plan.endRank >= 5 }">
                {{ item.plan.label }}
              </span>

              <div class="rp-gem-pills">
                <span
                  v-for="tk in item.types"
                  :key="tk"
                  class="rp-gem-pill"
                  :class="{ preferred: isPreferredGem(item, tk) }"
                  :style="getTypeStyle(tk)"
                  :title="isPreferredGem(item, tk) ? item.gemSaveTip : `可用${currentPool.rarityZh}${getTypeZh(tk)}宝石`"
                >
                  {{ getTypeZh(tk) }}宝石<template v-if="isPreferredGem(item, tk)"> · 省材</template>
                </span>
              </div>
            </div>

            <div class="rp-scenes">
              <span v-for="sc in item.scenes" :key="sc" class="pc-tag">{{ sc }}</span>
            </div>

            <div v-if="item.gemSaveTip && item.types.length >= 2" class="rp-save-tip">
              {{ item.gemSaveTip }}
            </div>
          </div>

          <!-- 右栏：综合评分与相对进度条 -->
          <div class="rp-score-col">
            <div class="rp-score-val">{{ item.score }}</div>
            <div class="rp-score-bar">
              <span class="rp-score-fill" :style="{ width: `${item.score}%` }" />
            </div>
            <div class="pc-meta">综合分</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 3. R1~R5 升阶收益与成本精确对照表 -->
    <div class="pc-panel">
      <div class="pc-section-title" style="margin-bottom: 10px;">
        <span>Rank 1 ~ Rank 5 收益与成本对照</span>
        <span class="pc-meta">每阶全属性 ×1.15 · 升级经验 ×1.5^阶数</span>
      </div>

      <div class="pc-table-wrap">
        <table class="pc-table rp-cost-table">
          <thead>
            <tr>
              <th>目标阶数</th>
              <th>本阶消耗</th>
              <th>累计宝石</th>
              <th>全属性倍率</th>
              <th>升级经验倍率</th>
              <th>传说直购折算</th>
              <th>稀有直购折算</th>
              <th>罕见直购折算</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in data.rankTable" :key="row.rank">
              <td><strong>{{ row.label }}</strong></td>
              <td class="pc-num">{{ row.stepGems }} 颗</td>
              <td class="pc-num"><strong>{{ row.totalGems }} 颗</strong></td>
              <td>
                <span class="pc-badge pc-badge-ok">{{ row.statMult }}（{{ row.statPct }}）</span>
              </td>
              <td class="pc-num">{{ row.xpMult }}</td>
              <td class="pc-num">{{ formatNum(row.shardsLegend) }} 碎片</td>
              <td class="pc-num">{{ formatNum(row.shardsRare) }} 碎片</td>
              <td class="pc-num">{{ formatNum(row.shardsUncommon) }} 碎片</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="rp-footnote pc-meta">
        统计口径：基于 PokeCatch Online v{{ data.gameVersion }}（Build {{ data.build }}），聚合全 265 场精英神兽挑战真实阶数需求、16 只宝可方块首领、地下通道 500 层 6 主题梯队与糖果工厂主力出场频次。
      </div>
    </div>
  </div>
</template>

<style scoped>
.rp-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

/* 顶部三池分流卡片 */
.rp-pool-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.rp-pool-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  border-top: 3px solid var(--pool-accent);
  background: var(--vp-c-bg);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.15s ease;
}

.rp-pool-card:hover {
  border-color: var(--pool-accent);
  transform: translateY(-1px);
}

.rp-pool-card.active {
  border-color: var(--pool-accent);
  background: var(--pool-soft);
  box-shadow: inset 0 0 0 1px var(--pool-accent);
}

.rp-pool-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rp-pool-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: var(--pc-fs-lg);
  font-weight: 800;
  color: var(--vp-c-text-1);
}

.rp-pool-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--pool-accent);
  flex-shrink: 0;
}

.rp-pool-price {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-pill);
  padding: 1px 9px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.rp-pool-flow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.45;
}

.rp-pool-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: var(--pc-r-sm);
  font-size: 11px;
  font-weight: 700;
  color: #ffffff;
  background: var(--pool-accent);
  white-space: nowrap;
}

.rp-pool-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 6px;
  border-top: 1px dashed var(--pc-border);
}

.rp-pool-avatars {
  display: flex;
  align-items: center;
  gap: 4px;
}

.rp-pool-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  text-align: right;
  min-width: 0;
}

.rp-crowded {
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--vp-c-text-1);
  white-space: nowrap;
}

/* 核心硬规则条 */
.rp-rule-strip {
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

.rp-rule-item strong {
  color: var(--vp-c-text-1);
}

.rp-rule-item.is-warn {
  color: var(--pc-warn);
}

.rp-rule-item.is-warn strong {
  color: var(--pc-warn);
}

/* 榜单头 */
.rp-board-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
}

.rp-board-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.rp-board-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: var(--pc-fs-lg) !important;
  font-weight: 800 !important;
  color: var(--vp-c-text-1);
}

.rp-board-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.5;
}

.rp-board-sub strong {
  color: var(--vp-c-text-1);
}

.rp-sep {
  opacity: 0.5;
}

/* 工具栏与属性反查条 */
.rp-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.rp-search {
  min-width: 220px;
  flex: 1 1 240px;
  max-width: 340px;
}

.rp-count {
  margin-left: auto;
}

.rp-type-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  margin-bottom: 14px;
  border-radius: var(--pc-r-md);
  background: var(--vp-c-bg);
  border: 1px solid var(--pc-border);
}

.rp-type-bar-label {
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--pc-muted);
  margin-right: 2px;
}

.rp-type-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.rp-type-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.rp-type-btn.active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.rp-type-swatch {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.rp-type-cnt {
  font-size: 11px;
  opacity: 0.72;
  font-variant-numeric: tabular-nums;
}

/* 榜单行卡片 */
.rp-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rp-row {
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

.rp-row.tier-s {
  border-left-color: var(--pc-tier-s);
}

.rp-row.tier-a {
  border-left-color: var(--pc-tier-a);
}

.rp-row.tier-b {
  border-left-color: var(--pc-tier-b);
}

.rp-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 246px;
  min-width: 220px;
}

.rp-rank {
  font-weight: 800;
  font-size: var(--pc-fs-md);
  min-width: 30px;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-1);
}

.rp-tier-badge {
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

.rp-mid {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 360px;
  min-width: 0;
}

.rp-plan-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.rp-plan-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: var(--pc-r-pill);
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
  font-variant-numeric: tabular-nums;
}

.rp-plan-pill.high {
  color: var(--pc-ok);
  background: var(--pc-ok-bg);
  border-color: transparent;
}

.rp-gem-pills {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 5px;
}

.rp-gem-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--pc-r-sm);
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  line-height: 1.4;
  white-space: nowrap;
}

.rp-gem-pill.preferred {
  box-shadow: 0 0 0 2px var(--vp-c-bg), 0 0 0 3.5px var(--vp-c-brand-1);
}

.rp-scenes {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.rp-save-tip {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.45;
}

.rp-score-col {
  margin-left: auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  min-width: 64px;
}

.rp-score-val {
  font-size: var(--pc-fs-lg);
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-brand-1);
}

.rp-score-bar {
  width: 56px;
  height: 5px;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-default-soft);
  overflow: hidden;
}

.rp-score-fill {
  display: block;
  height: 100%;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-brand-1);
}

/* 收益对照表 */
.rp-cost-table {
  min-width: 680px;
}

.rp-footnote {
  margin-top: 10px;
}

@media (max-width: 1020px) {
  .rp-pool-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .rp-left {
    flex: 1 1 100%;
  }
  .rp-score-col {
    margin-left: 0;
    flex-direction: row;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding-top: 6px;
    border-top: 1px dashed var(--pc-border);
  }
  .rp-score-bar {
    flex: 1 1 auto;
    max-width: 140px;
  }
}
</style>
