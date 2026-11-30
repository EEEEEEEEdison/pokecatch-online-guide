<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import pokedexFull from '../../data/pokedex-full.json';
import metaData from '../../data/meta.json';
import { getTypeTextColor } from '../utils/typeColor';
import { pokedexRegion, type PokedexRegionKey } from '../utils/pageContext';
import { openQuickDex } from '../utils/quickDex';

type EvoLink = { id: number; nameZh: string; cond: string };
type MoveBrief = { lv: number; nameZh: string; type: string; typeZh: string; power: number };
type LegendInfo = { place: string; roamChapters?: string; env: string; cond: string; elite: string };
type TasteRec = { role: string; main: string; sub: string; hate: string };

type DexEntry = {
  id: number;
  num: number;
  nameZh: string;
  nameEn: string;
  region: string;
  cat: 'regular' | 'legendary' | 'mythical' | 'form' | 'unown' | 'special';
  types: string[];
  typesZh: string[];
  stats: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  bst: number;
  baseExp: number;
  captureRate: number;
  catchPct: number;
  catchKind: 'wild' | 'legend' | 'roaming' | 'evo';
  evoFrom: EvoLink | null;
  evoTo: EvoLink[];
  habitats: string[];
  legendInfo: LegendInfo | null;
  formNote: string | null;
  topMoves: MoveBrief[];
  tasteRec?: TasteRec;
  genusZh: string;
  flavorZh: string;
  height: number;
  weight: number;
};

const FORM_SPRITE_ID: Record<number, number> = {
  38601: 10001,
  38602: 10002,
  38603: 10003,
  49201: 10006,
  48701: 10007,
  47901: 10008,
  47902: 10009,
  47903: 10010,
  47904: 10011,
  47905: 10012,
  64801: 10018,
  64101: 10019,
  64201: 10020,
  64501: 10021,
  64601: 10022,
  64602: 10023
};

const REGION_LIST: { key: PokedexRegionKey; zh: string }[] = [
  { key: 'all', zh: '全部' },
  { key: 'kanto', zh: '关都' },
  { key: 'johto', zh: '城都' },
  { key: 'hoenn', zh: '丰缘' },
  { key: 'sinnoh', zh: '神奥' },
  { key: 'unova', zh: '合众' }
];

const REGION_ZH: Record<string, string> = {
  kanto: '关都',
  johto: '城都',
  hoenn: '丰缘',
  sinnoh: '神奥',
  unova: '合众'
};

const CAT_OPTIONS = [
  { key: 'all', label: '全部' },
  { key: 'regular', label: '常规' },
  { key: 'legendary', label: '传说' },
  { key: 'mythical', label: '幻兽' },
  { key: 'form', label: '特殊形态' },
  { key: 'unown', label: '未知图腾' }
] as const;

const CAT_LABEL: Record<string, string> = {
  regular: '常规',
  legendary: '传说',
  mythical: '幻兽',
  form: '形态',
  unown: '图腾',
  special: '特殊'
};

const STAT_META = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: '物攻' },
  { key: 'def', label: '防御' },
  { key: 'spa', label: '特攻' },
  { key: 'spd', label: '特防' },
  { key: 'spe', label: '速度' }
] as const;

const allList = (pokedexFull as { list: DexEntry[] }).list || [];
const byIdMap = new Map<number, DexEntry>(allList.map((p) => [p.id, p]));
const typeMap = metaData.types as Record<string, { key: string; zh: string; color: string }>;
const typeList = Object.values(typeMap);

const regionFilter = pokedexRegion;
const catFilter = ref<'all' | 'regular' | 'legendary' | 'mythical' | 'form' | 'unown'>('all');
const typeFilter = ref('all');
const sortBy = ref<'num' | 'catch-asc' | 'catch-desc' | 'bst-desc'>('num');
const query = ref('');
const pageSize = 48;
const visibleLimit = ref(pageSize);

function baseCatOf(p: DexEntry): DexEntry['cat'] {
  if (p.cat !== 'form') return p.cat;
  return byIdMap.get(p.num)?.cat ?? 'form';
}

function catDisplayLabel(p: DexEntry): string {
  if (p.cat === 'form') {
    const bc = baseCatOf(p);
    if (bc === 'legendary') return '传说·形态';
    if (bc === 'mythical') return '幻兽·形态';
  }
  return CAT_LABEL[p.cat] || p.cat;
}

function matchesCat(p: DexEntry, cat: typeof catFilter.value): boolean {
  if (cat === 'all') return true;
  if (cat === 'legendary') return p.cat === 'legendary' || (p.cat === 'form' && baseCatOf(p) === 'legendary');
  if (cat === 'mythical') return p.cat === 'mythical' || (p.cat === 'form' && baseCatOf(p) === 'mythical');
  return p.cat === cat;
}

function openMonFromUrl() {
  if (typeof window === 'undefined') return;
  const raw = new URLSearchParams(window.location.search).get('id');
  if (!raw) return;
  const id = Number(raw);
  if (!Number.isFinite(id)) return;
  if (byIdMap.has(id)) {
    openQuickDex(id);
  }
}

onMounted(() => {
  openMonFromUrl();
  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', openMonFromUrl);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('popstate', openMonFromUrl);
  }
});

watch([regionFilter, catFilter, typeFilter, sortBy, query], () => {
  visibleLimit.value = pageSize;
});

const regionScoped = computed(() => {
  if (regionFilter.value === 'all') return allList;
  return allList.filter((p) => p.region === regionFilter.value);
});

const catCounts = computed(() => {
  const counts: Record<string, number> = { all: regionScoped.value.length };
  for (const p of regionScoped.value) {
    counts[p.cat] = (counts[p.cat] || 0) + 1;
    if (p.cat === 'form') {
      const bc = baseCatOf(p);
      if (bc === 'legendary' || bc === 'mythical') {
        counts[bc] = (counts[bc] || 0) + 1;
      }
    }
  }
  return counts;
});

const filteredList = computed(() => {
  const q = query.value.trim().toLowerCase();
  const list = regionScoped.value.filter((p) => {
    if (!matchesCat(p, catFilter.value)) return false;
    if (typeFilter.value !== 'all' && !p.types.includes(typeFilter.value)) return false;
    if (!q) return true;
    const numTag = `#${p.num}`;
    return (
      p.nameZh.toLowerCase().includes(q) ||
      p.nameEn.toLowerCase().includes(q) ||
      numTag.includes(q) ||
      String(p.num) === q ||
      Boolean(p.legendInfo && (p.legendInfo.place.toLowerCase().includes(q) || p.legendInfo.cond.toLowerCase().includes(q))) ||
      Boolean(p.formNote && p.formNote.toLowerCase().includes(q)) ||
      p.habitats.some((h) => h.toLowerCase().includes(q)) ||
      p.topMoves.some((m) => m.nameZh.toLowerCase().includes(q)) ||
      Boolean(p.evoFrom && p.evoFrom.cond.toLowerCase().includes(q)) ||
      p.evoTo.some((e) => e.cond.toLowerCase().includes(q))
    );
  });

  const sorted = [...list];
  if (sortBy.value === 'catch-asc') {
    sorted.sort((a, b) => a.catchPct - b.catchPct || a.num - b.num);
  } else if (sortBy.value === 'catch-desc') {
    sorted.sort((a, b) => b.catchPct - a.catchPct || a.num - b.num);
  } else if (sortBy.value === 'bst-desc') {
    sorted.sort((a, b) => b.bst - a.bst || a.num - b.num);
  } else {
    sorted.sort((a, b) => a.num - b.num || a.id - b.id);
  }
  return sorted;
});

const visibleList = computed(() => filteredList.value.slice(0, visibleLimit.value));
const hasMore = computed(() => visibleList.value.length < filteredList.value.length);

function spriteUrl(p: DexEntry) {
  const targetId = FORM_SPRITE_ID[p.id] ?? p.num;
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${targetId}.png`;
}

function getTypeColor(key: string) {
  return typeMap[key]?.color || '#64748b';
}

function catchLabel(p: DexEntry) {
  if (p.catchKind === 'roaming') return `游走 ${p.catchPct}%`;
  if (p.catchKind === 'legend') return `传说 ${p.catchPct}%`;
  if (p.catchKind === 'evo') return `进化（基准 ${p.catchPct}%）`;
  return `捕获 ${p.catchPct}%`;
}

function catchBadgeClass(p: DexEntry) {
  if (p.catchPct <= 2) return 'pc-badge-warn';
  if (p.catchPct >= 30) return 'pc-badge-ok';
  return 'pc-badge-neutral';
}

function briefSummary(p: DexEntry) {
  if (p.legendInfo) return `${p.legendInfo.place} · ${p.legendInfo.cond}`;
  if (p.formNote) return p.formNote;
  if (p.evoFrom) return `由 ${p.evoFrom.nameZh}（${p.evoFrom.cond}）进化`;
  if (p.evoTo.length) return `可进化为 ${p.evoTo.map((e) => `${e.nameZh}(${e.cond})`).join(' / ')}`;
  if (p.habitats.length) return `出没：${p.habitats.join('、')}`;
  return p.genusZh || `${REGION_ZH[p.region] || p.region}地区`;
}

function clearFilters() {
  catFilter.value = 'all';
  typeFilter.value = 'all';
  query.value = '';
}
</script>

<template>
  <div class="dex-wrap">
    <!-- 移动端地区切换（桌面端由顶栏直接切换） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" aria-label="按地区筛选图鉴" style="margin-bottom: 12px;">
      <button
        v-for="r in REGION_LIST"
        :key="r.key"
        type="button"
        role="tab"
        :aria-selected="regionFilter === r.key"
        class="pc-tab"
        :class="{ active: regionFilter === r.key }"
        @click="regionFilter = r.key"
      >
        {{ r.zh }}
      </button>
    </div>

    <!-- 分类、属性、排序与搜索控制面板 -->
    <div class="pc-panel">
      <div class="dex-controls">
        <div class="pc-seg" role="group" aria-label="按宝可梦类别筛选">
          <button
            v-for="c in CAT_OPTIONS"
            :key="c.key"
            type="button"
            class="pc-seg-btn"
            :class="{ active: catFilter === c.key }"
            @click="catFilter = c.key"
          >
            {{ c.label }} {{ catCounts[c.key] || 0 }}
          </button>
        </div>

        <select v-model="typeFilter" class="pc-select" aria-label="按属性筛选">
          <option value="all">全部属性</option>
          <option v-for="t in typeList" :key="t.key" :value="t.key">
            {{ t.zh }}系
          </option>
        </select>

        <select v-model="sortBy" class="pc-select" aria-label="排序方式">
          <option value="num">按图鉴编号</option>
          <option value="catch-asc">捕获率 低 → 高</option>
          <option value="catch-desc">捕获率 高 → 低</option>
          <option value="bst-desc">种族值 高 → 低</option>
        </select>

        <input
          v-model="query"
          class="pc-input"
          type="search"
          placeholder="搜索宝可梦、#编号、招式、道具或地点"
          aria-label="搜索宝可梦、编号、招式、道具或地点"
        />

        <button
          v-if="catFilter !== 'all' || typeFilter !== 'all' || query"
          type="button"
          class="pc-btn pc-btn-sm"
          @click="clearFilters"
        >
          清空
        </button>
      </div>

      <div class="dex-status-bar">
        <span class="pc-meta">
          共匹配 <strong>{{ filteredList.length }}</strong> 只（点击卡片查看六维、进化链与招式）
        </span>
        <span class="pc-meta">
          捕获率按单球基础公式换算（野生上限 60% · 传说 1.18% · 游走 4.0%）
        </span>
      </div>
    </div>

    <!-- 图鉴卡片网格 -->
    <div v-if="!visibleList.length" class="pc-empty">
      没有匹配的宝可梦。清空筛选条件后可查看全部图鉴。
    </div>

    <div v-else class="dex-grid">
      <button
        v-for="p in visibleList"
        :key="p.id"
        type="button"
        class="dex-card"
        @click="openQuickDex(p.id)"
      >
        <div class="dc-top">
          <img
            :src="spriteUrl(p)"
            :alt="p.nameZh"
            width="54"
            height="54"
            class="dc-sprite"
            loading="lazy"
            decoding="async"
          />
          <div class="dc-info">
            <div class="dc-head">
              <span class="dc-num">#{{ String(p.num).padStart(3, '0') }}</span>
              <span class="dc-name">{{ p.nameZh }}</span>
              <span v-if="p.cat !== 'regular'" class="pc-tag dc-cat">{{ catDisplayLabel(p) }}</span>
            </div>
            <div class="dc-types">
              <span
                v-for="(t, i) in p.types"
                :key="t"
                class="pc-type-pill"
                :data-type="t"
                :style="{ backgroundColor: getTypeColor(t), color: getTypeTextColor(t) }"
              >
                {{ p.typesZh[i] || t }}
              </span>
              <span class="pc-meta">{{ REGION_ZH[p.region] }}</span>
            </div>
          </div>
        </div>

        <div class="dc-metrics">
          <span class="pc-badge" :class="catchBadgeClass(p)">
            {{ catchLabel(p) }}
          </span>
          <span class="pc-meta">BST <strong>{{ p.bst }}</strong></span>
          <span class="pc-meta">攻 {{ Math.max(p.stats.atk, p.stats.spa) }} · 速 {{ p.stats.spe }}</span>
        </div>

        <div class="dc-summary">{{ briefSummary(p) }}</div>
      </button>
    </div>

    <div v-if="hasMore" class="dex-more">
      <button type="button" class="pc-btn" @click="visibleLimit += pageSize">
        加载更多（已显示 {{ visibleList.length }} / {{ filteredList.length }}）
      </button>
    </div>
  </div>
</template>

<style scoped>
.dex-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.dex-status-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--pc-border);
}

.dex-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr));
  gap: 10px;
  margin-top: 12px;
}

.dex-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition: border-color 0.14s ease, transform 0.14s ease;
}

.dex-card:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-1px);
}

.dc-top {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.dc-sprite {
  width: 54px;
  height: 54px;
  object-fit: contain;
  image-rendering: pixelated;
  background: var(--vp-c-bg-soft);
  border-radius: var(--pc-r-md);
  flex-shrink: 0;
}

.dc-info {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.dc-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.dc-num {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.dc-name {
  font-size: var(--pc-fs-md);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.dc-cat {
  font-size: 12px;
  padding: 0 6px;
}

.dc-types {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.dc-metrics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.dc-summary {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.dex-more {
  display: flex;
  justify-content: center;
  margin-top: 18px;
}
</style>
