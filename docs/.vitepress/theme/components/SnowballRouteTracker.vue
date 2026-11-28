<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import snowballData from '../../data/snowball.json';
import PokemonSlot from './PokemonSlot.vue';

const STORAGE_KEY = 'pc-snowball-caught-v1';

const REGION_ZH: Record<string, string> = {
  kanto: '关都',
  johto: '城都',
  hoenn: '丰缘',
  sinnoh: '神奥',
  unova: '合众'
};

const STARTER_NOTES: Record<number, string> = {
  589: '第 1 波破冰核心：钢抗超能，虫系高爆发速杀湖神与拉帝双神',
  625: '第 1 波破冰核心：恶系免疫超能，稳压超能游走与湖神',
  248: '前期破冰 + 凤王主力，后期复用精英 I 骑拉帝纳/莱希拉姆',
  464: '把凤王胜率提到 100%，后期复用精英 I 捷克罗姆/莱希拉姆'
};

const caughtSet = ref<Set<number>>(new Set());
const waveFilter = ref('all');
const regionFilter = ref('all');
const statusFilter = ref<'all' | 'ready' | 'uncaught'>('all');
const query = ref('');
const confirmReset = ref(false);

onMounted(() => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        caughtSet.value = new Set(parsed.filter((n) => typeof n === 'number'));
      }
    }
  } catch {
    // 忽略本地存储异常
  }
});

watch(
  caughtSet,
  (val) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...val]));
    } catch {
      // 忽略本地存储异常
    }
  },
  { deep: true }
);

function toggleCaught(id: number) {
  const next = new Set(caughtSet.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  caughtSet.value = next;
}

function isCaught(id: number) {
  return caughtSet.value.has(id);
}

function getMissingPrereqs(prereqs: { id: number; nameZh: string }[]) {
  return prereqs.filter((p) => !caughtSet.value.has(p.id));
}

const allWaveNumbers = computed(() => {
  const waves = new Set<number>();
  snowballData.mainSteps.forEach((s) => waves.add(s.wave));
  return [...waves].sort((a, b) => a - b);
});

const totalTargets = snowballData.mainSteps.length + snowballData.specialSteps.length;

const caughtCount = computed(() => {
  let count = 0;
  for (const s of snowballData.mainSteps) if (caughtSet.value.has(s.foeId)) count++;
  for (const s of snowballData.specialSteps) if (caughtSet.value.has(s.foeId)) count++;
  return count;
});

const progressPct = computed(() => Math.round((caughtCount.value / totalTargets) * 100));

const readyNowCount = computed(() => {
  return snowballData.mainSteps.filter(
    (s) => !caughtSet.value.has(s.foeId) && getMissingPrereqs(s.prereqs).length === 0
  ).length;
});

const normalizedQuery = computed(() => query.value.trim().toLowerCase());

const filteredMainSteps = computed(() => {
  return snowballData.mainSteps.filter((s) => {
    if (waveFilter.value !== 'all' && waveFilter.value !== `w-${s.wave}`) return false;
    if (regionFilter.value !== 'all' && s.region !== regionFilter.value) return false;
    if (statusFilter.value === 'uncaught' && caughtSet.value.has(s.foeId)) return false;
    if (
      statusFilter.value === 'ready' &&
      (caughtSet.value.has(s.foeId) || getMissingPrereqs(s.prereqs).length > 0)
    ) {
      return false;
    }
    if (normalizedQuery.value) {
      const q = normalizedQuery.value;
      const hitTarget = s.nameZh.toLowerCase().includes(q);
      const hitTeam = s.teamNamesZh.some((n) => n.toLowerCase().includes(q));
      if (!hitTarget && !hitTeam) return false;
    }
    return true;
  });
});

const filteredSpecialSteps = computed(() => {
  if (waveFilter.value !== 'all' && waveFilter.value !== 'stage-3') return [];
  if (statusFilter.value === 'ready') return [];
  return snowballData.specialSteps.filter((s) => {
    if (regionFilter.value !== 'all' && s.region !== regionFilter.value) return false;
    if (statusFilter.value === 'uncaught' && caughtSet.value.has(s.foeId)) return false;
    if (normalizedQuery.value) {
      const q = normalizedQuery.value;
      const hitTarget = s.nameZh.toLowerCase().includes(q);
      const hitTeam = s.teamNamesZh.some((n) => n.toLowerCase().includes(q));
      if (!hitTarget && !hitTeam) return false;
    }
    return true;
  });
});

const showStage3Block = computed(() => {
  if (waveFilter.value !== 'all' && waveFilter.value !== 'stage-3') return false;
  if (statusFilter.value === 'ready') return false;
  return waveFilter.value === 'stage-3' || filteredSpecialSteps.value.length > 0;
});

function clearFilters() {
  waveFilter.value = 'all';
  regionFilter.value = 'all';
  statusFilter.value = 'all';
  query.value = '';
}

function resetProgress() {
  caughtSet.value = new Set();
  confirmReset.value = false;
}

function getEliteThreshold(tiers: Record<string, number>) {
  const order: [string, string][] = [
    ['raw_R0', '裸面板 R0'],
    ['shiny_taste_R0', '闪光+满口味 R0'],
    ['shiny_taste_R1', '闪光+满口味 R1'],
    ['shiny_taste_R2', '闪光+满口味 R2'],
    ['shiny_taste_R3', '闪光+满口味 R3']
  ];
  for (const [k, label] of order) {
    if ((tiers[k] ?? 0) >= 80) return label;
  }
  return '需更高练度';
}
</script>

<template>
  <div class="snowball-wrap">
    <!-- 第一阶段：4 只核心起步非传说 -->
    <div class="pc-panel">
      <div class="pc-hero-banner" style="margin-bottom: 14px;">
        <div>
          <span class="pc-badge pc-badge-ok">第 1 阶段 · 零传说起步</span>
          <h3 class="banner-title">先练满这 4 只非传说，即可滚通 53 只无精英锁神兽</h3>
        </div>
        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">起步非传说</div>
            <div class="pc-kpi-val brand">4 只</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">53 步最低胜率</div>
            <div class="pc-kpi-val ok">{{ snowballData.starters.minStepWinRate }}%</div>
          </div>
        </div>
      </div>

      <div class="starter-grid-4">
        <PokemonSlot
          v-for="(id, idx) in snowballData.starters.ids"
          :key="id"
          :id="id"
          :name="snowballData.starters.namesZh[idx]"
          :slot-no="idx + 1"
          badge-text="起步必练"
          badge-tone="brand"
          :sub-text="STARTER_NOTES[id]"
          variant="card"
        />
      </div>

      <details class="pc-details">
        <summary>3 只极限省宠方案（省去超甲狂犀）</summary>
        <p style="margin: 0; font-size: 13.5px; color: var(--pc-muted);">
          如果接受凤王单关胜率为 78%，可先只练骑士蜗牛、劈斩司令、班基拉斯 3 只非传说，凤王改用
          <code>班基拉斯 → 雷吉洛克 → 代拉基翁 → 捷克罗姆 → 帕路奇亚 → 盖欧卡</code>，过关后时拉比仍为 100%。
        </p>
      </details>
    </div>

    <!-- 进度条与筛选面板 -->
    <div class="pc-panel">
      <div class="progress-head">
        <div class="progress-kpi">
          <span class="progress-main">捕获进度：{{ caughtCount }} / {{ totalTargets }}（{{ progressPct }}%）</span>
          <span class="pc-badge pc-badge-ok">当前可直接挑战：{{ readyNowCount }} 只</span>
        </div>

        <div class="reset-box">
          <template v-if="!confirmReset">
            <button
              type="button"
              class="pc-btn pc-btn-danger"
              :disabled="caughtCount === 0"
              @click="confirmReset = true"
            >
              重置进度
            </button>
          </template>
          <template v-else>
            <span class="reset-warn">清空本地捕获记录，无法恢复</span>
            <button type="button" class="pc-btn pc-btn-danger" @click="resetProgress">
              确认重置
            </button>
            <button type="button" class="pc-btn" @click="confirmReset = false">
              取消
            </button>
          </template>
        </div>
      </div>

      <div class="progress-track" role="progressbar" :aria-valuenow="progressPct" aria-valuemin="0" aria-valuemax="100">
        <div class="progress-fill" :style="{ width: `${progressPct}%` }" />
      </div>

      <!-- 快捷状态切换 + 下拉与搜索 -->
      <div class="pc-tabs" role="tablist" aria-label="按捕获状态筛选" style="margin-top: 14px; margin-bottom: 10px;">
        <button
          type="button"
          role="tab"
          :aria-selected="statusFilter === 'all'"
          class="pc-tab"
          :class="{ active: statusFilter === 'all' }"
          @click="statusFilter = 'all'"
        >
          全部 60 只
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="statusFilter === 'ready'"
          class="pc-tab"
          :class="{ active: statusFilter === 'ready' }"
          @click="statusFilter = 'ready'"
        >
          当前可打（{{ readyNowCount }}）
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="statusFilter === 'uncaught'"
          class="pc-tab"
          :class="{ active: statusFilter === 'uncaught' }"
          @click="statusFilter = 'uncaught'"
        >
          未捕获（{{ totalTargets - caughtCount }}）
        </button>
      </div>

      <div class="pc-controls">
        <select v-model="waveFilter" class="pc-select" aria-label="按波次筛选">
          <option value="all">全部波次（#1~#60）</option>
          <option v-for="w in allWaveNumbers" :key="w" :value="`w-${w}`">
            第 {{ w }} 波
          </option>
          <option value="stage-3">第 3 阶段（#54~#60 特殊形态）</option>
        </select>

        <select v-model="regionFilter" class="pc-select" aria-label="按地区筛选">
          <option value="all">全部地区</option>
          <option v-for="(zh, key) in REGION_ZH" :key="key" :value="key">
            {{ zh }}
          </option>
        </select>

        <input
          v-model="query"
          class="pc-input"
          type="search"
          placeholder="筛选路线中的神兽或队员名"
          aria-label="筛选路线中的神兽或队员名"
        />

        <button
          v-if="waveFilter !== 'all' || regionFilter !== 'all' || statusFilter !== 'all' || query"
          type="button"
          class="pc-btn"
          @click="clearFilters"
        >
          清空筛选
        </button>
      </div>

      <!-- 第二阶段：53 只无精英锁神兽 -->
      <div v-if="waveFilter !== 'stage-3'" class="stage-block">
        <div class="pc-section-title">
          <span>第二阶段：53 只无精英锁神兽分波路线（显示 {{ filteredMainSteps.length }} 项）</span>
        </div>

        <div v-if="!filteredMainSteps.length" class="pc-empty">
          没有符合条件的神兽步骤。清空筛选条件后可查看全部 53 步路线。
        </div>

        <div v-else class="step-list">
          <div
            v-for="s in filteredMainSteps"
            :key="s.step"
            class="step-card"
            :class="{
              caught: isCaught(s.foeId),
              ready: !isCaught(s.foeId) && getMissingPrereqs(s.prereqs).length === 0
            }"
          >
            <div class="step-left">
              <label class="step-check-wrap">
                <input
                  type="checkbox"
                  class="big-checkbox"
                  :checked="isCaught(s.foeId)"
                  @change="toggleCaught(s.foeId)"
                />
                <PokemonSlot
                  :id="s.foeId"
                  :name="s.nameZh"
                  :badge-text="`#${s.step}`"
                  badge-tone="brand"
                  :sub-text="`第 ${s.wave} 波 · ${REGION_ZH[s.region] || s.region}${s.kind === 'roam' ? ' · 游走' : ''}`"
                  variant="compact"
                />
              </label>
            </div>

            <div class="step-right">
              <div class="step-top-meta">
                <span v-if="isCaught(s.foeId)" class="pc-badge pc-badge-ok">已捕获</span>
                <span
                  class="pc-badge pc-badge-lg"
                  :class="s.winRate >= 90 ? 'pc-badge-ok' : 'pc-badge-warn'"
                >
                  胜率 {{ s.winRate }}%
                </span>
                <span class="pc-badge pc-badge-neutral">平均 {{ s.avgTurns }} 回合</span>
                <template v-if="s.prereqs.length">
                  <span v-if="getMissingPrereqs(s.prereqs).length === 0" class="pc-badge pc-badge-ok">
                    前置已齐
                  </span>
                  <span v-else class="prereq-inline">
                    需先抓：
                    <span
                      v-for="p in s.prereqs"
                      :key="p.id"
                      class="prereq-chip"
                      :class="{ done: isCaught(p.id) }"
                    >
                      {{ p.nameZh }}
                    </span>
                  </span>
                </template>
              </div>

              <div class="pc-poke-chain">
                <PokemonSlot
                  v-for="(tid, idx) in s.teamIds"
                  :key="`${s.step}-${tid}-${idx}`"
                  :id="tid"
                  :name="s.teamNamesZh[idx]"
                  :slot-no="idx + 1"
                  :highlight="Boolean(normalizedQuery && s.teamNamesZh[idx].toLowerCase().includes(normalizedQuery))"
                  variant="mini"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 第三阶段：精英前置 + 7 特殊形态 -->
      <div v-if="showStage3Block" class="stage-block">
        <div class="pc-section-title">
          <span>第三阶段：最后 7 个精英前置特殊形态（#54~#60）</span>
        </div>

        <div class="pc-table-wrap" style="margin-bottom: 14px;">
          <table class="pc-table elite-table">
            <thead>
              <tr>
                <th>精英前置战（限 1 传说）</th>
                <th>推荐阵容（按出战顺序）</th>
                <th>裸 R0</th>
                <th>闪+味 R0</th>
                <th>闪+味 R1</th>
                <th>闪+味 R2</th>
                <th>最低 ≥80% 门槛</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="e in snowballData.elitePrereqs" :key="e.key">
                <td><strong>{{ e.label }}</strong></td>
                <td class="elite-team-cell">
                  <div class="pc-poke-chain">
                    <PokemonSlot
                      v-for="(tid, idx) in e.team"
                      :key="`${e.key}-${tid}-${idx}`"
                      :id="tid"
                      :name="e.teamNamesZh[idx]"
                      :slot-no="idx + 1"
                      variant="mini"
                    />
                  </div>
                </td>
                <td class="pc-num">{{ e.tiers.raw_R0 }}%</td>
                <td class="pc-num">{{ e.tiers.shiny_taste_R0 }}%</td>
                <td class="pc-num">{{ e.tiers.shiny_taste_R1 }}%</td>
                <td class="pc-num">{{ e.tiers.shiny_taste_R2 }}%</td>
                <td>
                  <span class="pc-badge pc-badge-warn">{{ getEliteThreshold(e.tiers) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="!filteredSpecialSteps.length" class="pc-empty">
          没有符合条件的第 3 阶段神兽。清空筛选条件后可查看全部 7 个特殊形态。
        </div>

        <div v-else class="step-list">
          <div
            v-for="s in filteredSpecialSteps"
            :key="s.step"
            class="step-card"
            :class="{ caught: isCaught(s.foeId) }"
          >
            <div class="step-left">
              <label class="step-check-wrap">
                <input
                  type="checkbox"
                  class="big-checkbox"
                  :checked="isCaught(s.foeId)"
                  @change="toggleCaught(s.foeId)"
                />
                <PokemonSlot
                  :id="s.foeId"
                  :name="s.nameZh"
                  :badge-text="`#${s.step}`"
                  badge-tone="brand"
                  :sub-text="`第 3 阶段 · ${REGION_ZH[s.region] || s.region}`"
                  variant="compact"
                />
              </label>
            </div>
            <div class="step-right">
              <div class="step-top-meta">
                <span v-if="isCaught(s.foeId)" class="pc-badge pc-badge-ok">已捕获</span>
                <span class="pc-badge pc-badge-lg pc-badge-ok">裸面板 {{ s.winRate }}%</span>
                <span class="pc-badge pc-badge-neutral">平均 {{ s.avgTurns }} 回合</span>
              </div>
              <div class="pc-poke-chain">
                <PokemonSlot
                  v-for="(tid, idx) in s.teamIds"
                  :key="`${s.step}-${tid}-${idx}`"
                  :id="tid"
                  :name="s.teamNamesZh[idx]"
                  :slot-no="idx + 1"
                  variant="mini"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.banner-title {
  margin: 6px 0 0 !important;
  font-size: 18px !important;
  border: none !important;
  padding: 0 !important;
}

.starter-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 820px) {
  .starter-grid-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.progress-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.progress-kpi {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.progress-main {
  font-size: 16px;
  font-weight: 800;
}

.reset-box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.reset-warn {
  font-size: 12.5px;
  color: var(--pc-danger);
}

.elite-table {
  min-width: 760px;
}

.elite-team-cell {
  min-width: 280px;
}

.progress-track {
  height: 12px;
  border-radius: 999px;
  background: var(--vp-c-bg);
  border: 1px solid var(--pc-border);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--vp-c-brand-1), #f59e0b);
  transition: width 0.25s ease;
}

.stage-block {
  margin-top: 20px;
}

.step-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.step-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  transition: opacity 0.15s ease, border-color 0.15s ease;
}

.step-card.ready {
  border-left: 4px solid var(--pc-ok);
}

.step-card.caught {
  background: var(--vp-c-bg-soft);
  border-style: dashed;
}

.step-left {
  flex: 0 1 280px;
  min-width: 0;
}

.step-check-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  min-width: 0;
}

.step-check-wrap :deep(.ps-compact) {
  flex: 1 1 auto;
  min-width: 0;
}

.big-checkbox {
  width: 18px;
  height: 18px;
  accent-color: var(--vp-c-brand-1);
  flex-shrink: 0;
  cursor: pointer;
}

.step-right {
  flex: 1 1 320px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.step-top-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.prereq-inline {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  color: var(--pc-muted);
}

.prereq-chip {
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 12px;
}

.prereq-chip.done {
  border-color: var(--pc-ok);
  color: var(--pc-ok);
  background: var(--pc-ok-bg);
  text-decoration: line-through;
}
</style>
