<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import pokedexFull from '../../data/pokedex-full.json';
import metaData from '../../data/meta.json';
import { getTypeTextColor } from '../utils/typeColor';
import { pokedexRegion, type PokedexRegionKey } from '../utils/pageContext';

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
const selectedMon = ref<DexEntry | null>(null);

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
  }
  return counts;
});

const filteredList = computed(() => {
  const q = query.value.trim().toLowerCase();
  const list = regionScoped.value.filter((p) => {
    if (catFilter.value !== 'all' && p.cat !== catFilter.value) return false;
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

function openMonById(id: number) {
  const found = byIdMap.get(id);
  if (found) selectedMon.value = found;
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
        @click="selectedMon = p"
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
              <span v-if="p.cat !== 'regular'" class="pc-tag dc-cat">{{ CAT_LABEL[p.cat] }}</span>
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

    <!-- 详情弹窗 -->
    <Teleport to="body">
      <div v-if="selectedMon" class="dex-modal-mask" role="dialog" aria-modal="true" @click.self="selectedMon = null">
      <div class="dex-modal">
        <div class="dm-header">
          <div class="dm-title-row">
            <img :src="spriteUrl(selectedMon)" :alt="selectedMon.nameZh" width="68" height="68" class="dm-sprite" />
            <div>
              <div class="pc-meta">
                #{{ String(selectedMon.num).padStart(3, '0') }} · {{ selectedMon.nameEn }} · {{ REGION_ZH[selectedMon.region] }}
              </div>
              <h3 class="dm-name">{{ selectedMon.nameZh }}</h3>
              <div class="dc-types" style="margin-top: 4px;">
                <span
                  v-for="(t, i) in selectedMon.types"
                  :key="t"
                  class="pc-type-pill"
                  :data-type="t"
                  :style="{ backgroundColor: getTypeColor(t), color: getTypeTextColor(t) }"
                >
                  {{ selectedMon.typesZh[i] || t }}
                </span>
                <span v-if="selectedMon.genusZh" class="pc-meta">{{ selectedMon.genusZh }}</span>
              </div>
            </div>
          </div>
          <button type="button" class="pc-btn pc-btn-sm" @click="selectedMon = null">关闭</button>
        </div>

        <div class="dm-body">
          <!-- 核心捕捉与基础信息 -->
          <div class="dm-kpis">
            <div class="pc-kpi">
              <div class="pc-kpi-label">单球基础捕获率</div>
              <div class="pc-kpi-val">{{ selectedMon.catchPct }}%</div>
            </div>
            <div class="pc-kpi">
              <div class="pc-kpi-label">原版捕获度</div>
              <div class="pc-kpi-val">{{ selectedMon.captureRate }}</div>
            </div>
            <div class="pc-kpi">
              <div class="pc-kpi-label">种族值总和</div>
              <div class="pc-kpi-val">{{ selectedMon.bst }}</div>
            </div>
            <div class="pc-kpi">
              <div class="pc-kpi-label">基础经验</div>
              <div class="pc-kpi-val">{{ selectedMon.baseExp }}</div>
            </div>
          </div>

          <!-- 六维种族值 -->
          <div class="dm-section">
            <div class="dm-sec-title">种族值分布</div>
            <div class="stat-bars">
              <div v-for="st in STAT_META" :key="st.key" class="stat-bar-row">
                <span class="sb-lbl">{{ st.label }}</span>
                <span class="sb-num">{{ selectedMon.stats[st.key] }}</span>
                <div class="sb-track">
                  <div
                    class="sb-fill"
                    :style="{ width: `${Math.min(100, Math.round((selectedMon.stats[st.key] / 200) * 100))}%` }"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- 口味推荐 -->
          <div v-if="selectedMon.tasteRec" class="dm-section">
            <div class="dm-sec-title">口味推荐（正向合计封顶 +20%，最多双味分摊）</div>
            <div class="dm-taste-box">
              <span class="pc-badge pc-badge-ok">{{ selectedMon.tasteRec.role }}</span>
              <span class="dm-taste-line">
                <strong>首选单满</strong> {{ selectedMon.tasteRec.main }} · <strong>备选/分摊</strong> {{ selectedMon.tasteRec.sub }} · <strong>建议嫌弃</strong> {{ selectedMon.tasteRec.hate }}
              </span>
            </div>
            <div class="dm-taste-note">
              规则：用彩虹能量方块开口味必带 1 项天然喜欢（+10.0%）与 1 项嫌弃（-20.0%）。同味起步再喂 1 颗为 +10.9%、6 颗 +14.9%、16 颗封顶 +20.0%（若从其他天然味改喂主攻需 10 颗起至 25 颗封顶）；最多双味且正向合计 ≤ +20%，将嫌弃洗到废攻即零副作用。
            </div>
          </div>

          <!-- 神兽获取 / 形态条件 / 野生分布 -->
          <div v-if="selectedMon.legendInfo" class="dm-section">
            <div class="dm-sec-title">神兽获取方式</div>
            <div class="dm-kv-list">
              <div><span class="pc-meta">地点：</span><strong>{{ selectedMon.legendInfo.place }}</strong></div>
              <div v-if="selectedMon.legendInfo.roamChapters">
                <span class="pc-meta">游走刷新章节：</span><strong>{{ selectedMon.legendInfo.roamChapters }}</strong>
              </div>
              <div><span class="pc-meta">天气 / 时段：</span>{{ selectedMon.legendInfo.env }}</div>
              <div><span class="pc-meta">解锁条件：</span>{{ selectedMon.legendInfo.cond }}</div>
              <div v-if="selectedMon.legendInfo.elite !== '-'"><span class="pc-meta">精英强度系数：</span>{{ selectedMon.legendInfo.elite }}</div>
            </div>
          </div>

          <div v-if="selectedMon.formNote" class="dm-section">
            <div class="dm-sec-title">特殊形态说明</div>
            <div class="dm-text">{{ selectedMon.formNote }}</div>
          </div>

          <div v-if="selectedMon.habitats.length" class="dm-section">
            <div class="dm-sec-title">获取与出没地点</div>
            <div class="dm-chips">
              <span v-for="h in selectedMon.habitats" :key="h" class="pc-tag">{{ h }}</span>
            </div>
          </div>

          <!-- 进化链（可点击跳转） -->
          <div v-if="selectedMon.evoFrom || selectedMon.evoTo.length" class="dm-section">
            <div class="dm-sec-title">进化关系</div>
            <div class="evo-links">
              <button
                v-if="selectedMon.evoFrom"
                type="button"
                class="pc-chip"
                @click="openMonById(selectedMon.evoFrom.id)"
              >
                ← {{ selectedMon.evoFrom.nameZh }}（{{ selectedMon.evoFrom.cond }}）
              </button>
              <button
                v-for="e in selectedMon.evoTo"
                :key="e.id"
                type="button"
                class="pc-chip"
                @click="openMonById(e.id)"
              >
                → {{ e.nameZh }}（{{ e.cond }}）
              </button>
            </div>
          </div>

          <!-- 代表高威力招式 -->
          <div v-if="selectedMon.topMoves.length" class="dm-section">
            <div class="dm-sec-title">代表高威力招式</div>
            <div class="dm-chips">
              <span v-for="m in selectedMon.topMoves" :key="m.nameZh" class="pc-tag">
                Lv.{{ m.lv }} {{ m.nameZh }} · {{ m.typeZh }} {{ m.power }}
              </span>
            </div>
          </div>

          <div v-if="selectedMon.flavorZh" class="dm-section">
            <div class="dm-sec-title">图鉴简介</div>
            <p class="dm-flavor">
              {{ selectedMon.flavorZh }}
              <span v-if="selectedMon.height" class="pc-meta">（身高 {{ selectedMon.height }}m · 体重 {{ selectedMon.weight }}kg）</span>
            </p>
          </div>
        </div>
      </div>
      </div>
    </Teleport>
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

/* 详情弹窗 */
.dex-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(0, 0, 0, 0.56);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.dex-modal {
  width: 100%;
  max-width: 640px;
  max-height: 88vh;
  overflow-y: auto;
  border-radius: var(--pc-r-lg);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  padding: 20px;
}

.dm-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--pc-border);
}

.dm-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.dm-sprite {
  width: 68px;
  height: 68px;
  object-fit: contain;
  image-rendering: pixelated;
  background: var(--vp-c-bg-soft);
  border-radius: var(--pc-r-md);
}

.dm-name {
  margin: 2px 0 0 !important;
  font-size: var(--pc-fs-xl) !important;
  font-weight: 700 !important;
}

.dm-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 14px;
}

.dm-kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.dm-kpis .pc-kpi {
  min-width: 0;
  padding: 8px 10px;
}

@media (max-width: 540px) {
  .dm-kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.dm-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dm-sec-title {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.stat-bars {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.stat-bar-row {
  display: grid;
  grid-template-columns: 42px 36px 1fr;
  align-items: center;
  gap: 8px;
  font-size: var(--pc-fs-xs);
}

.sb-lbl {
  color: var(--pc-muted);
  font-weight: 600;
}

.sb-num {
  font-weight: 700;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.sb-track {
  height: 8px;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-bg-soft);
  overflow: hidden;
}

.sb-fill {
  height: 100%;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-brand-1);
}

.dm-kv-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: var(--pc-fs-sm);
  line-height: 1.5;
}

.dm-taste-box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
  font-size: var(--pc-fs-xs);
  line-height: 1.55;
  color: var(--vp-c-text-1);
}

.dm-taste-note {
  margin-top: 6px;
  font-size: var(--pc-fs-xs);
  line-height: 1.5;
  color: var(--pc-muted);
}

.dm-text {
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
}

.dm-chips,
.evo-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dm-flavor {
  margin: 0;
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-2);
  line-height: 1.6;
}
</style>
