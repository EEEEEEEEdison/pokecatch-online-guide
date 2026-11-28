<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import lookupData from '../../data/legends-lookup.json';
import PokemonSlot from './PokemonSlot.vue';

const WEATHER_ZH: Record<string, string> = {
  clear: '晴朗',
  'clear(动态)': '晴朗（动态）',
  sun: '大晴天',
  rain: '下雨',
  storm: '雷暴',
  sand: '沙暴',
  snow: '下雪',
  ash: '火山灰',
  fog: '浓雾',
  breeze: '微风',
  gale: '强风'
};

const mode = ref<'progression' | 'global' | 'universal'>('progression');
const regionFilter = ref('all');
const query = ref('');
const selectedKey = ref('');
const copiedKey = ref('');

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

const bossTop1 = computed(() => activeBoss.value?.top10?.[0] || null);
const bossRest = computed(() => activeBoss.value?.top10?.slice(1) || []);

function clearFilter() {
  regionFilter.value = 'all';
  query.value = '';
}

async function copyTeam(key: string, names: string[]) {
  try {
    await navigator.clipboard.writeText(names.join(' → '));
    copiedKey.value = key;
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = '';
    }, 1800);
  } catch {
    // 忽略无剪贴板权限的环境
  }
}
</script>

<template>
  <div class="pc-panel">
    <div class="pc-tabs" role="tablist" aria-label="选择神兽阵容模式">
      <button
        type="button"
        role="tab"
        :aria-selected="mode === 'progression'"
        class="pc-tab"
        :class="{ active: mode === 'progression' }"
        @click="mode = 'progression'"
      >
        地区递进开荒版（{{ lookupData.progressionBosses.length }} 只）
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="mode === 'global'"
        class="pc-tab"
        :class="{ active: mode === 'global' }"
        @click="mode = 'global'"
      >
        全五区通池终局版（{{ lookupData.globalBosses.length }} 只）
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="mode === 'universal'"
        class="pc-tab"
        :class="{ active: mode === 'universal' }"
        @click="mode = 'universal'"
      >
        单队通刷参考
      </button>
    </div>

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
          placeholder="搜索单 Boss 名或队员名，例如：超梦"
          aria-label="搜索单 Boss 名或队员名"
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

        <div v-if="activeBoss && bossTop1" class="boss-panel">
          <!-- 醒目 Boss 摘要条 -->
          <div class="pc-hero-banner">
            <PokemonSlot
              :key="activeBoss.key"
              :id="activeBoss.foeId"
              :name="activeBoss.nameZh"
              :badge-text="activeBoss.regionZh"
              badge-tone="brand"
              :sub-text="`${activeBoss.kind === 'roam' ? '游走神兽' : '传说区域'} · 天气：${WEATHER_ZH[activeBoss.weather] || activeBoss.weather}`"
              variant="compact"
            />
            <div class="pc-kpi-row">
              <div class="pc-kpi">
                <div class="pc-kpi-label">Boss 血量</div>
                <div class="pc-kpi-val">{{ activeBoss.bossHp.toLocaleString() }}</div>
              </div>
              <div class="pc-kpi">
                <div class="pc-kpi-label">#1 实测胜率</div>
                <div class="pc-kpi-val ok">{{ bossTop1.winRate }}%</div>
              </div>
              <div class="pc-kpi">
                <div class="pc-kpi-label">平均回合</div>
                <div class="pc-kpi-val">{{ bossTop1.avgTurns }}</div>
              </div>
            </div>
          </div>

          <!-- 主推 #1 阵容 6 槽大卡 -->
          <div class="pc-section-box">
            <div class="pc-section-title">
              <span>主推阵容 #1（Lv.100 裸面板，合法候选池 {{ activeBoss.legalPoolSize }} 只）</span>
              <button
                type="button"
                class="pc-btn"
                @click="copyTeam(activeBoss.key, bossTop1.namesZh)"
              >
                {{ copiedKey === activeBoss.key ? '已复制' : '复制阵容' }}
              </button>
            </div>
            <div class="pc-team-grid-6">
              <PokemonSlot
                v-for="(id, idx) in bossTop1.ids"
                :key="`${activeBoss.key}-top1-${id}-${idx}`"
                :id="id"
                :name="bossTop1.namesZh[idx]"
                :slot-no="idx + 1"
                variant="card"
              />
            </div>

            <!-- #2~#10 折叠展示 -->
            <details v-if="bossRest.length" class="pc-details">
              <summary>查看其余 {{ bossRest.length }} 套替补阵容（#2~#10）</summary>
              <div class="alt-list">
                <div v-for="t in bossRest" :key="t.rank" class="alt-row">
                  <div class="alt-head">
                    <span class="pc-badge pc-badge-neutral">#{{ t.rank }}</span>
                    <span
                      class="pc-badge"
                      :class="t.winRate >= 90 ? 'pc-badge-ok' : 'pc-badge-warn'"
                    >
                      胜率 {{ t.winRate }}%
                    </span>
                    <span class="alt-turns">平均 {{ t.avgTurns }} 回合</span>
                  </div>
                  <div class="pc-poke-chain">
                    <PokemonSlot
                      v-for="(id, idx) in t.ids"
                      :key="`${activeBoss.key}-${t.rank}-${id}-${idx}`"
                      :id="id"
                      :name="t.namesZh[idx]"
                      :slot-no="idx + 1"
                      variant="mini"
                    />
                  </div>
                </div>
              </div>
            </details>
          </div>
        </div>
      </template>
    </template>

    <!-- 模式 C：单队通刷参考 -->
    <template v-else>
      <div class="universal-section">
        <div class="pc-section-box" style="margin-top: 0;">
          <div class="pc-section-title">
            <span>全 8 只游走神兽单队通刷（满级裸面板，最低胜率 100%）</span>
          </div>
          <div class="pc-team-grid-6">
            <PokemonSlot
              v-for="(id, idx) in lookupData.universal.allRoamTop5[0].ids"
              :key="`roam-top1-${id}-${idx}`"
              :id="id"
              :name="lookupData.universal.allRoamTop5[0].namesZh[idx]"
              :slot-no="idx + 1"
              variant="card"
            />
          </div>
          <details class="pc-details">
            <summary>查看其余游走通刷阵容与 0 传说平民方案</summary>
            <div class="pc-table-wrap">
              <table class="pc-table">
                <thead>
                  <tr>
                    <th>类型</th>
                    <th>阵容</th>
                    <th>最低单只胜率</th>
                    <th>平均胜率</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in lookupData.universal.allRoamTop5.slice(1)" :key="`r-${row.rank}`">
                    <td>游走 #{{ row.rank }}</td>
                    <td>{{ row.namesZh.join(' → ') }}</td>
                    <td class="pc-num"><span class="pc-badge pc-badge-ok">{{ row.minWinRate }}%</span></td>
                    <td class="pc-num">{{ row.avgWinRate }}%</td>
                  </tr>
                  <tr v-for="row in lookupData.universal.allRoamNonLegendTop3" :key="`nl-${row.rank}`">
                    <td>0 传说 #{{ row.rank }}</td>
                    <td>{{ row.namesZh.join(' → ') }}</td>
                    <td class="pc-num"><span class="pc-badge pc-badge-warn">{{ row.minWinRate }}%</span></td>
                    <td class="pc-num">{{ row.avgWinRate }}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        </div>

        <div class="pc-section-box">
          <div class="pc-section-title">
            <span>单队硬刷全 60 神兽上限参考（仅作对比，推荐按滚雪球路线分批替换）</span>
          </div>
          <div class="pc-table-wrap">
            <table class="pc-table">
              <thead>
                <tr>
                  <th>排名</th>
                  <th>阵容</th>
                  <th>60 只平均胜率</th>
                  <th>100% 稳过数</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in lookupData.universal.universal60Top5" :key="`u60-${row.rank}`">
                  <td class="pc-num"><strong>#{{ row.rank }}</strong></td>
                  <td>
                    <div class="pc-poke-chain">
                      <PokemonSlot
                        v-for="(id, idx) in row.ids"
                        :key="`u60-${row.rank}-${id}-${idx}`"
                        :id="id"
                        :name="row.namesZh[idx]"
                        :slot-no="idx + 1"
                        variant="mini"
                      />
                    </div>
                  </td>
                  <td class="pc-num">{{ row.avgWinRate }}%</td>
                  <td class="pc-num">{{ row.perfectCount }} / {{ row.bossCount }}</td>
                </tr>
              </tbody>
            </table>
          </div>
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
  max-height: 148px;
  overflow-y: auto;
  padding: 10px;
  border: 1px solid var(--pc-border);
  border-radius: 10px;
  background: var(--vp-c-bg);
  margin-bottom: 14px;
}

.boss-pill {
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.boss-pill.active {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.alt-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.alt-row {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-bottom: 12px;
  border-bottom: 1px dashed var(--pc-border);
}

.alt-row:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.alt-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.alt-turns {
  font-size: 12.5px;
  color: var(--pc-muted);
}
</style>
