<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import lookupData from '../../data/legends-lookup.json';
import pokemonIndex from '../../data/pokemon-index.json';
import metaData from '../../data/meta.json';

type PokeInfo = {
  id: number;
  num: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
};

const pokedex = pokemonIndex as Record<string, PokeInfo>;
const typeMap = metaData.types as Record<string, { zh: string; color: string }>;

const WEATHER_ZH: Record<string, string> = {
  clear: '晴朗',
  sun: '大晴天',
  rain: '下雨',
  storm: '雷暴',
  sand: '沙暴',
  snow: '下雪',
  ash: '火山灰',
  fog: '浓雾'
};

const mode = ref<'progression' | 'global' | 'universal'>('progression');
const regionFilter = ref('all');
const query = ref('');
const selectedKey = ref('');

const currentList = computed(() => {
  return mode.value === 'progression'
    ? lookupData.progressionBosses
    : lookupData.globalBosses;
});

const regions = computed(() => {
  const seen = new Map<string, string>();
  for (const b of currentList.value) {
    if (!seen.has(b.region)) seen.set(b.region, b.regionZh);
  }
  return [...seen.entries()].map(([key, zh]) => ({ key, zh }));
});

const filteredBosses = computed(() => {
  const q = query.value.trim().toLowerCase();
  return currentList.value.filter((b) => {
    if (regionFilter.value !== 'all' && b.region !== regionFilter.value) return false;
    if (!q) return true;
    if (b.nameZh.toLowerCase().includes(q)) return true;
    return b.top10.some((t) => t.namesZh.some((n) => n.toLowerCase().includes(q)));
  });
});

watch(
  filteredBosses,
  (list) => {
    if (!list.length) {
      selectedKey.value = '';
      return;
    }
    if (!list.some((b) => b.key === selectedKey.value)) {
      selectedKey.value = list[0].key;
    }
  },
  { immediate: true }
);

const activeBoss = computed(() => {
  return filteredBosses.value.find((b) => b.key === selectedKey.value) || null;
});

function getTypes(id: number) {
  const p = pokedex[String(id)];
  if (!p) return [];
  return p.types.map((t, i) => ({
    key: t,
    zh: p.typesZh[i] || typeMap[t]?.zh || t,
    color: typeMap[t]?.color || '#888888'
  }));
}

function clearFilter() {
  regionFilter.value = 'all';
  query.value = '';
}
</script>

<template>
  <div class="pc-panel">
    <div class="pc-tabs" role="tablist" aria-label="选择神兽阵容模式">
      <button
        type="button"
        class="pc-tab"
        :class="{ active: mode === 'progression' }"
        @click="mode = 'progression'"
      >
        地区递进开荒版（{{ lookupData.progressionBosses.length }} 只）
      </button>
      <button
        type="button"
        class="pc-tab"
        :class="{ active: mode === 'global' }"
        @click="mode = 'global'"
      >
        全五区通池终局版（{{ lookupData.globalBosses.length }} 只）
      </button>
      <button
        type="button"
        class="pc-tab"
        :class="{ active: mode === 'universal' }"
        @click="mode = 'universal'"
      >
        单队通刷参考
      </button>
    </div>

    <!-- 模式 A / B：按神兽速查 Top 10 -->
    <template v-if="mode !== 'universal'">
      <div class="pc-controls">
        <select v-model="regionFilter" class="pc-select" aria-label="按地区筛选神兽">
          <option value="all">全部地区</option>
          <option v-for="r in regions" :key="r.key" :value="r.key">
            {{ r.zh }}
          </option>
        </select>

        <input
          v-model="query"
          class="pc-input"
          type="search"
          placeholder="搜索神兽名或队员名，例如：超梦"
          aria-label="搜索神兽名或队员名"
        />

        <button
          v-if="regionFilter !== 'all' || query"
          type="button"
          class="pc-btn"
          @click="clearFilter"
        >
          清空筛选
        </button>
      </div>

      <div v-if="!filteredBosses.length" class="pc-empty">
        没有匹配的神兽。清空筛选条件后可查看全部神兽。
      </div>

      <template v-else>
        <div class="boss-pills">
          <button
            v-for="b in filteredBosses"
            :key="b.key"
            type="button"
            class="boss-pill"
            :class="{ active: b.key === selectedKey }"
            @click="selectedKey = b.key"
          >
            {{ b.nameZh }}
          </button>
        </div>

        <div v-if="activeBoss" class="boss-detail">
          <div class="boss-header">
            <div>
              <strong>{{ activeBoss.nameZh }}</strong>
              <span class="boss-sub">
                {{ activeBoss.regionZh }} · {{ activeBoss.kind === 'roam' ? '游走神兽' : '传说区域' }}
                · HP {{ activeBoss.bossHp.toLocaleString() }}
                · 天气：{{ WEATHER_ZH[activeBoss.weather] || activeBoss.weather }}
              </span>
            </div>
            <span class="pc-badge pc-badge-neutral">合法候选池 {{ activeBoss.legalPoolSize }} 只</span>
          </div>

          <div class="pc-table-wrap">
            <table class="pc-table">
              <thead>
                <tr>
                  <th>排名</th>
                  <th>6 人阵容（按出战顺序）</th>
                  <th>实测胜率</th>
                  <th>平均回合</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in activeBoss.top10" :key="t.rank">
                  <td class="pc-num"><strong>#{{ t.rank }}</strong></td>
                  <td>
                    <div class="pc-poke-chain">
                      <template v-for="(id, idx) in t.ids" :key="`${t.rank}-${id}-${idx}`">
                        <span class="pc-poke-chip">
                          <span class="pc-type-dots">
                            <span
                              v-for="tp in getTypes(id)"
                              :key="tp.key"
                              class="pc-type-dot"
                              :style="{ backgroundColor: tp.color }"
                              :title="tp.zh"
                            />
                          </span>
                          <span>{{ t.namesZh[idx] }}</span>
                        </span>
                        <span v-if="idx < t.ids.length - 1" class="pc-arrow">→</span>
                      </template>
                    </div>
                  </td>
                  <td class="pc-num">
                    <span
                      class="pc-badge"
                      :class="t.winRate >= 90 ? 'pc-badge-ok' : 'pc-badge-warn'"
                    >
                      {{ t.winRate }}%
                    </span>
                  </td>
                  <td class="pc-num">{{ t.avgTurns }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>
    </template>

    <!-- 模式 C：单队通刷参考 -->
    <template v-else>
      <div class="universal-section">
        <h4 class="uni-title">全 8 只游走神兽单队通刷（满级裸面板）</h4>
        <div class="pc-table-wrap">
          <table class="pc-table">
            <thead>
              <tr>
                <th>排名</th>
                <th>阵容</th>
                <th>最低单只胜率</th>
                <th>平均胜率</th>
                <th>平均回合</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in lookupData.universal.allRoamTop5" :key="`all-${row.rank}`">
                <td class="pc-num"><strong>#{{ row.rank }}</strong></td>
                <td>{{ row.namesZh.join(' → ') }}</td>
                <td class="pc-num"><span class="pc-badge pc-badge-ok">{{ row.minWinRate }}%</span></td>
                <td class="pc-num">{{ row.avgWinRate }}%</td>
                <td class="pc-num">{{ row.avgTurns }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <h4 class="uni-title">全 8 只游走神兽纯非传说单队（0 传说）</h4>
        <div class="pc-table-wrap">
          <table class="pc-table">
            <thead>
              <tr>
                <th>排名</th>
                <th>阵容</th>
                <th>最低单只胜率</th>
                <th>平均胜率</th>
                <th>平均回合</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in lookupData.universal.allRoamNonLegendTop3" :key="`nl-${row.rank}`">
                <td class="pc-num"><strong>#{{ row.rank }}</strong></td>
                <td>{{ row.namesZh.join(' → ') }}</td>
                <td class="pc-num"><span class="pc-badge pc-badge-warn">{{ row.minWinRate }}%</span></td>
                <td class="pc-num">{{ row.avgWinRate }}%</td>
                <td class="pc-num">{{ row.avgTurns }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <h4 class="uni-title">单队硬刷全 60 神兽上限参考（仅作对比，不建议单队打全图）</h4>
        <div class="pc-table-wrap">
          <table class="pc-table">
            <thead>
              <tr>
                <th>排名</th>
                <th>阵容</th>
                <th>60 只平均胜率</th>
                <th>100% 稳过数</th>
                <th>平均回合</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in lookupData.universal.universal60Top5" :key="`u60-${row.rank}`">
                <td class="pc-num"><strong>#{{ row.rank }}</strong></td>
                <td>{{ row.namesZh.join(' → ') }}</td>
                <td class="pc-num">{{ row.avgWinRate }}%</td>
                <td class="pc-num">{{ row.perfectCount }} / {{ row.bossCount }}</td>
                <td class="pc-num">{{ row.avgTurns }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.boss-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 156px;
  overflow-y: auto;
  padding: 8px;
  border: 1px solid var(--pc-border);
  border-radius: 10px;
  background: var(--vp-c-bg);
  margin-bottom: 14px;
}

.boss-pill {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  cursor: pointer;
}

.boss-pill.active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.boss-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.boss-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.boss-sub {
  margin-left: 8px;
  font-size: 13px;
  color: var(--pc-muted);
}

.universal-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.uni-title {
  margin: 4px 0 0 !important;
  font-size: 14.5px;
}
</style>
