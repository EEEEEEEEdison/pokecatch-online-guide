<script setup lang="ts">
import { computed, ref } from 'vue';
import leaguesData from '../../data/leagues.json';
import pokemonIndex from '../../data/pokemon-index.json';
import metaData from '../../data/meta.json';

type LeagueItem = (typeof leaguesData.leagues)[number];
type PokeInfo = {
  id: number;
  num: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
};

const pokedex = pokemonIndex as Record<string, PokeInfo>;
const typeMap = metaData.types as Record<string, { zh: string; color: string }>;

const activeRegion = ref(leaguesData.leagues[0].region);
const query = ref('');
const copiedKey = ref('');

const currentLeague = computed<LeagueItem>(() => {
  return (
    leaguesData.leagues.find((l) => l.region === activeRegion.value) ||
    leaguesData.leagues[0]
  );
});

const normalizedQuery = computed(() => query.value.trim().toLowerCase());

const filteredTop10 = computed(() => {
  const q = normalizedQuery.value;
  if (!q) return currentLeague.value.top10;
  return currentLeague.value.top10.filter((row) =>
    row.namesZh.some((n) => n.toLowerCase().includes(q))
  );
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

function getNum(id: number) {
  return pokedex[String(id)]?.num ?? id;
}

function formatChapterRange(chapters: number[]) {
  if (!chapters.length) return '-';
  return `Ch.${chapters[0]}~${chapters[chapters.length - 1]}`;
}

function formatFails(fails: number[], chapters: number[]) {
  const parts: string[] = [];
  fails.forEach((count, idx) => {
    if (count > 0) {
      const label = idx === chapters.length - 1 ? '冠军战' : `四天王第 ${idx + 1} 战`;
      parts.push(`${label} ${count} 次`);
    }
  });
  return parts.length ? parts.join('、') : '零翻车';
}

function clearFilter() {
  query.value = '';
}

async function copyTeam(rank: number, names: string[]) {
  const text = names.join(' → ');
  try {
    await navigator.clipboard.writeText(text);
    const key = `${activeRegion.value}-${rank}`;
    copiedKey.value = key;
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = '';
    }, 1800);
  } catch {
    // 忽略不支持剪贴板权限的环境
  }
}
</script>

<template>
  <div class="pc-panel">
    <div class="pc-tabs" role="tablist" aria-label="选择冒险地区">
      <button
        v-for="lg in leaguesData.leagues"
        :key="lg.region"
        type="button"
        role="tab"
        class="pc-tab"
        :class="{ active: lg.region === activeRegion }"
        :aria-selected="lg.region === activeRegion"
        @click="activeRegion = lg.region"
      >
        {{ lg.regionZh }}联盟
      </button>
    </div>

    <div class="pc-stat-grid">
      <div class="pc-stat-box">
        <div class="pc-stat-label">联盟连战章节</div>
        <div class="pc-stat-value">{{ formatChapterRange(currentLeague.leagueChapters) }}</div>
      </div>
      <div class="pc-stat-box">
        <div class="pc-stat-label">联盟前合法池（0 传说）</div>
        <div class="pc-stat-value">{{ currentLeague.legalPoolSize }} 只</div>
      </div>
      <div class="pc-stat-box">
        <div class="pc-stat-label">压力基准等级</div>
        <div class="pc-stat-value">Lv.{{ currentLeague.stressLevel }}</div>
      </div>
      <div class="pc-stat-box">
        <div class="pc-stat-label">#1 压力 / 满级连胜率</div>
        <div class="pc-stat-value">
          {{ currentLeague.top10[0].stressWinRate }}% / {{ currentLeague.top10[0].lv100WinRate }}%
        </div>
      </div>
    </div>

    <div class="pc-controls">
      <input
        v-model="query"
        class="pc-input"
        type="search"
        placeholder="按宝可梦名称筛选，例如：暴鲤龙"
        aria-label="按宝可梦名称筛选"
      />
      <button v-if="query" type="button" class="pc-btn" @click="clearFilter">
        清空筛选
      </button>
      <span class="pc-count-hint">
        共显示 {{ filteredTop10.length }} / {{ currentLeague.top10.length }} 套阵容
      </span>
    </div>

    <div v-if="!filteredTop10.length" class="pc-empty">
      没有包含“{{ query }}”的 Top 10 阵容。清空筛选条件后可查看{{ currentLeague.regionZh }}联盟全部阵容。
    </div>

    <div v-else class="league-cards">
      <div
        v-for="row in filteredTop10"
        :key="row.rank"
        class="league-card"
      >
        <div class="league-card-head">
          <div class="league-card-left">
            <span class="rank-pill" :class="{ top1: row.rank === 1 }">#{{ row.rank }}</span>
            <span
              class="pc-badge"
              :class="row.stressWinRate >= 90 ? 'pc-badge-ok' : 'pc-badge-warn'"
            >
              Lv.{{ row.stressLevel }}：{{ row.stressWinRate }}%（{{ row.stressWins }}/{{ row.stressRuns }}）
            </span>
            <span class="pc-badge pc-badge-ok">
              Lv.100：{{ row.lv100WinRate }}%
            </span>
            <span class="pc-badge pc-badge-neutral">
              平均 {{ row.stressAvgTurns }} 回合
            </span>
          </div>
          <button
            type="button"
            class="pc-btn pc-btn-sm"
            @click="copyTeam(row.rank, row.namesZh)"
          >
            {{ copiedKey === `${activeRegion}-${row.rank}` ? '已复制' : '复制阵容' }}
          </button>
        </div>

        <div class="pc-poke-chain">
          <template v-for="(id, idx) in row.ids" :key="`${row.rank}-${id}-${idx}`">
            <span
              class="pc-poke-chip"
              :class="{
                highlight:
                  normalizedQuery &&
                  row.namesZh[idx].toLowerCase().includes(normalizedQuery)
              }"
            >
              <span class="pc-type-dots">
                <span
                  v-for="t in getTypes(id)"
                  :key="t.key"
                  class="pc-type-dot"
                  :style="{ backgroundColor: t.color }"
                  :title="t.zh"
                />
              </span>
              <span>{{ row.namesZh[idx] }}</span>
              <span class="pc-poke-num">#{{ getNum(id) }}</span>
            </span>
            <span v-if="idx < row.ids.length - 1" class="pc-arrow">→</span>
          </template>
        </div>

        <div class="league-card-foot">
          <span>压力战翻车分布：{{ formatFails(row.stressChFails, currentLeague.leagueChapters) }}</span>
          <span>Lv.100 平均回合：{{ row.lv100AvgTurns }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pc-count-hint {
  font-size: 13px;
  color: var(--pc-muted);
}

.league-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.league-card {
  border: 1px solid var(--pc-border);
  border-radius: 10px;
  background: var(--vp-c-bg);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.league-card-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.league-card-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.rank-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 700;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-1);
}

.rank-pill.top1 {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.pc-btn-sm {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}

.league-card-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--pc-muted);
}
</style>
