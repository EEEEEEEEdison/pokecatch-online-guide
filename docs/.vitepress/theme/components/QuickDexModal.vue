<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, withBase } from 'vitepress';
import pokedexFull from '../../data/pokedex-full.json';
import challengesData from '../../data/legend-challenges.json';
import metaData from '../../data/meta.json';
import { getTypeTextColor } from '../utils/typeColor';
import { backQuickDex, closeQuickDex, openQuickDex, quickDexHistory, quickDexId } from '../utils/quickDex';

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

const REGION_ZH: Record<string, string> = {
  kanto: '关都',
  johto: '城都',
  hoenn: '丰缘',
  sinnoh: '神奥',
  unova: '合众'
};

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
const challengeBossIdSet = new Set<number>(
  ((challengesData as unknown as { bosses?: { foeId: number }[] }).bosses || []).map((b) => b.foeId)
);

const formsByNum = new Map<number, DexEntry[]>();
for (const p of allList) {
  if (p.cat === 'unown') continue;
  const arr = formsByNum.get(p.num) || [];
  arr.push(p);
  formsByNum.set(p.num, arr);
}
for (const arr of formsByNum.values()) {
  arr.sort((a, b) => a.id - b.id);
}

const typeMap = metaData.types as Record<string, { key: string; zh: string; color: string }>;
const route = useRoute();
const isMounted = ref(false);

const selectedMon = computed<DexEntry | null>(() => {
  if (quickDexId.value === null) return null;
  return byIdMap.get(quickDexId.value) || null;
});

const isOnPokedexPage = computed(() => route.path.includes('/reference/pokedex'));

const relatedForms = computed<DexEntry[]>(() => {
  if (!selectedMon.value || selectedMon.value.cat === 'unown') return [];
  const list = formsByNum.get(selectedMon.value.num) || [];
  return list.length > 1 ? list : [];
});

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

function spriteUrl(p: DexEntry) {
  const targetId = FORM_SPRITE_ID[p.id] ?? p.num;
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${targetId}.png`;
}

function getTypeColor(key: string) {
  return typeMap[key]?.color || '#64748b';
}

function hasChallengeGuide(id: number): boolean {
  return challengeBossIdSet.has(id);
}

function challengeHref(id: number): string {
  return withBase(`/guide/legendary-challenges?boss=${id}`);
}

function fullDexHref(id: number): string {
  return withBase(`/reference/pokedex?id=${id}`);
}

function switchInModal(id: number) {
  if (byIdMap.has(id)) {
    openQuickDex(id, true);
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && selectedMon.value) {
    closeQuickDex();
  }
}

watch(
  () => route.path,
  () => {
    closeQuickDex();
  }
);

onMounted(() => {
  isMounted.value = true;
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeydown);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKeydown);
  }
});
</script>

<template>
  <Teleport v-if="isMounted" to="body">
    <div
      v-if="selectedMon"
      class="qd-modal-mask"
      role="dialog"
      aria-modal="true"
      :aria-label="`${selectedMon.nameZh} 临时图鉴`"
      @click.self="closeQuickDex"
    >
      <div class="qd-modal">
        <div class="qd-header">
          <div class="qd-title-row">
            <img :src="spriteUrl(selectedMon)" :alt="selectedMon.nameZh" width="68" height="68" class="qd-sprite" />
            <div class="qd-title-meta">
              <div class="pc-meta">
                #{{ String(selectedMon.num).padStart(3, '0') }} · {{ selectedMon.nameEn }} · {{ REGION_ZH[selectedMon.region] }}
              </div>
              <h3 class="qd-name">{{ selectedMon.nameZh }}</h3>
              <div class="qd-types">
                <span
                  v-for="(t, i) in selectedMon.types"
                  :key="t"
                  class="pc-type-pill"
                  :data-type="t"
                  :style="{ backgroundColor: getTypeColor(t), color: getTypeTextColor(t) }"
                >
                  {{ selectedMon.typesZh[i] || t }}
                </span>
                <span v-if="selectedMon.cat !== 'regular'" class="pc-tag">{{ catDisplayLabel(selectedMon) }}</span>
                <span v-if="selectedMon.genusZh" class="pc-meta">{{ selectedMon.genusZh }}</span>
              </div>
            </div>
          </div>

          <div class="qd-head-actions">
            <button
              v-if="quickDexHistory.length"
              type="button"
              class="pc-btn pc-btn-sm"
              @click="backQuickDex"
            >
              ← 返回
            </button>
            <a
              v-if="hasChallengeGuide(selectedMon.id)"
              :href="challengeHref(selectedMon.id)"
              class="pc-btn pc-btn-sm qd-challenge-btn"
              @click="closeQuickDex"
            >
              查看打法配队 →
            </a>
            <a
              v-if="!isOnPokedexPage"
              :href="fullDexHref(selectedMon.id)"
              class="pc-btn pc-btn-sm"
              title="前往完整图鉴大全页面"
              @click="closeQuickDex"
            >
              完整图鉴 ↗
            </a>
            <button type="button" class="pc-btn pc-btn-sm" @click="closeQuickDex">关闭</button>
          </div>
        </div>

        <div class="qd-body">
          <!-- 关联形态切换 -->
          <div v-if="relatedForms.length > 1" class="qd-section qd-forms-box">
            <div class="qd-sec-title">关联形态切换（共 {{ relatedForms.length }} 种形态，弹窗内即时切换）</div>
            <div class="qd-forms-list">
              <button
                v-for="f in relatedForms"
                :key="f.id"
                type="button"
                class="qd-form-chip"
                :class="{ active: f.id === selectedMon.id }"
                @click="switchInModal(f.id)"
              >
                <img :src="spriteUrl(f)" :alt="f.nameZh" width="26" height="26" class="qd-form-spr" loading="lazy" />
                <span>{{ f.nameZh }}</span>
              </button>
            </div>
          </div>

          <!-- 核心捕捉与基础信息 -->
          <div class="qd-kpis">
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
          <div class="qd-section">
            <div class="qd-sec-title">种族值分布</div>
            <div class="qd-stat-bars">
              <div v-for="st in STAT_META" :key="st.key" class="qd-stat-row">
                <span class="qd-sb-lbl">{{ st.label }}</span>
                <span class="qd-sb-num">{{ selectedMon.stats[st.key] }}</span>
                <div class="qd-sb-track">
                  <div
                    class="qd-sb-fill"
                    :style="{ width: `${Math.min(100, Math.round((selectedMon.stats[st.key] / 200) * 100))}%` }"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- 口味推荐 -->
          <div v-if="selectedMon.tasteRec" class="qd-section">
            <div class="qd-sec-title">口味推荐（正向合计封顶 +20%，最多双味分摊）</div>
            <div class="qd-taste-box">
              <span class="pc-badge pc-badge-ok">{{ selectedMon.tasteRec.role }}</span>
              <span>
                <strong>首选单满</strong> {{ selectedMon.tasteRec.main }} · <strong>备选/分摊</strong> {{ selectedMon.tasteRec.sub }} · <strong>建议嫌弃</strong> {{ selectedMon.tasteRec.hate }}
              </span>
            </div>
            <div class="qd-taste-note">
              规则：用彩虹能量方块开口味必带 1 项天然喜欢（+10.0%）与 1 项嫌弃（-20.0%）。同味起步再喂 1 颗为 +10.9%、6 颗 +14.9%、16 颗封顶 +20.0%（若从其他天然味改喂主攻需 10 颗起至 25 颗封顶）；最多双味且正向合计 ≤ +20%，将嫌弃洗到废攻即零副作用。
            </div>
          </div>

          <!-- 神兽获取方式 -->
          <div v-if="selectedMon.legendInfo" class="qd-section">
            <div class="qd-sec-title">神兽获取方式</div>
            <div class="qd-kv-list">
              <div><span class="pc-meta">地点：</span><strong>{{ selectedMon.legendInfo.place }}</strong></div>
              <div v-if="selectedMon.legendInfo.roamChapters && !selectedMon.legendInfo.place.includes(selectedMon.legendInfo.roamChapters)">
                <span class="pc-meta">游走刷新章节：</span><strong>{{ selectedMon.legendInfo.roamChapters }}</strong>
              </div>
              <div><span class="pc-meta">天气 / 时段：</span>{{ selectedMon.legendInfo.env }}</div>
              <div><span class="pc-meta">解锁条件：</span>{{ selectedMon.legendInfo.cond }}</div>
              <div v-if="selectedMon.legendInfo.elite !== '-'"><span class="pc-meta">精英强度系数：</span>{{ selectedMon.legendInfo.elite }}</div>
            </div>
            <div v-if="hasChallengeGuide(selectedMon.id)" class="qd-legend-cta">
              <a
                :href="challengeHref(selectedMon.id)"
                class="pc-btn pc-btn-sm qd-challenge-btn"
                @click="closeQuickDex"
              >
                前往神兽挑战查看 {{ selectedMon.nameZh }} 打法配队 →
              </a>
            </div>
          </div>

          <div v-if="selectedMon.formNote" class="qd-section">
            <div class="qd-sec-title">特殊形态说明</div>
            <div class="qd-text">{{ selectedMon.formNote }}</div>
          </div>

          <div v-if="selectedMon.habitats.length" class="qd-section">
            <div class="qd-sec-title">获取与出没地点</div>
            <div class="qd-chips">
              <span v-for="h in selectedMon.habitats" :key="h" class="pc-tag">{{ h }}</span>
            </div>
          </div>

          <!-- 进化链（弹窗内直接切换） -->
          <div v-if="selectedMon.evoFrom || selectedMon.evoTo.length" class="qd-section">
            <div class="qd-sec-title">进化关系（点击可在弹窗内切换查看）</div>
            <div class="qd-evo-links">
              <button
                v-if="selectedMon.evoFrom"
                type="button"
                class="pc-chip"
                @click="switchInModal(selectedMon.evoFrom.id)"
              >
                ← {{ selectedMon.evoFrom.nameZh }}（{{ selectedMon.evoFrom.cond }}）
              </button>
              <button
                v-for="e in selectedMon.evoTo"
                :key="e.id"
                type="button"
                class="pc-chip"
                @click="switchInModal(e.id)"
              >
                → {{ e.nameZh }}（{{ e.cond }}）
              </button>
            </div>
          </div>

          <!-- 代表高威力招式 -->
          <div v-if="selectedMon.topMoves.length" class="qd-section">
            <div class="qd-sec-title">代表高威力招式</div>
            <div class="qd-chips">
              <span v-for="m in selectedMon.topMoves" :key="m.nameZh" class="pc-tag">
                Lv.{{ m.lv }} {{ m.nameZh }} · {{ m.typeZh }} {{ m.power }}
              </span>
            </div>
          </div>

          <div v-if="selectedMon.flavorZh" class="qd-section">
            <div class="qd-sec-title">图鉴简介</div>
            <p class="qd-flavor">
              {{ selectedMon.flavorZh }}
              <span v-if="selectedMon.height" class="pc-meta">（身高 {{ selectedMon.height }}m · 体重 {{ selectedMon.weight }}kg）</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.qd-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 120;
  background: rgba(15, 23, 42, 0.56);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.qd-modal {
  width: min(680px, 100%);
  max-height: 88vh;
  overflow-y: auto;
  border-radius: var(--pc-r-lg);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.28);
}

.qd-header {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.qd-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.qd-title-meta {
  min-width: 0;
}

.qd-sprite {
  width: 68px;
  height: 68px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.qd-name {
  margin: 2px 0 0 !important;
  font-size: var(--pc-fs-xl) !important;
  font-weight: 700 !important;
  border: none !important;
  padding: 0 !important;
  color: var(--vp-c-text-1);
}

.qd-types {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
}

.qd-head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-shrink: 0;
}

.qd-head-actions a {
  display: inline-flex;
  align-items: center;
  text-decoration: none !important;
}

.qd-challenge-btn {
  display: inline-flex;
  align-items: center;
  text-decoration: none !important;
  border-color: var(--vp-c-brand-1) !important;
  background: var(--vp-c-brand-soft) !important;
  color: var(--vp-c-brand-1) !important;
  font-weight: 700 !important;
}

.qd-challenge-btn:hover {
  background: var(--vp-c-brand-1) !important;
  color: #ffffff !important;
}

.qd-body {
  padding: 16px 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.qd-kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 560px) {
  .qd-modal-mask {
    padding: 10px;
  }
  .qd-kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.qd-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.qd-sec-title {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--vp-c-text-2);
}

.qd-forms-box {
  padding: 10px 12px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
}

.qd-forms-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.qd-form-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px 3px 5px;
  border-radius: var(--pc-r-pill);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.qd-form-chip:hover {
  border-color: var(--vp-c-brand-1);
}

.qd-form-chip.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.qd-form-spr {
  width: 26px;
  height: 26px;
  object-fit: contain;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.qd-stat-bars {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.qd-stat-row {
  display: grid;
  grid-template-columns: 44px 36px 1fr;
  align-items: center;
  gap: 8px;
  font-size: var(--pc-fs-xs);
}

.qd-sb-lbl {
  color: var(--pc-muted);
}

.qd-sb-num {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.qd-sb-track {
  height: 8px;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-bg-soft);
  overflow: hidden;
}

.qd-sb-fill {
  height: 100%;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-brand-1);
}

.qd-taste-box {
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

.qd-taste-note {
  font-size: var(--pc-fs-xs);
  line-height: 1.5;
  color: var(--pc-muted);
}

.qd-kv-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: var(--pc-fs-sm);
  line-height: 1.5;
}

.qd-legend-cta {
  margin-top: 6px;
}

.qd-text {
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
}

.qd-chips,
.qd-evo-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.qd-flavor {
  margin: 0;
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-2);
  line-height: 1.6;
}
</style>
