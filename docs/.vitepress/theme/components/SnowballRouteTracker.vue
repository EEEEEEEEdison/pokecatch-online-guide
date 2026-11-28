<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import snowballData from '../../data/snowball.json';
import pokemonIndex from '../../data/pokemon-index.json';
import metaData from '../../data/meta.json';

type PokeInfo = {
  id: number;
  num: number;
  nameZh: string;
  types: string[];
  typesZh: string[];
};

const STORAGE_KEY = 'pc-snowball-caught-v1';
const pokedex = pokemonIndex as Record<string, PokeInfo>;
const typeMap = metaData.types as Record<string, { zh: string; color: string }>;

const REGION_ZH: Record<string, string> = {
  kanto: '关都',
  johto: '城都',
  hoenn: '丰缘',
  sinnoh: '神奥',
  unova: '合众'
};

const STARTER_NOTES: Record<number, string> = {
  589: '第 1 波破冰核心：钢抗超能，高威力虫系招式速杀湖神与拉帝双神。',
  625: '第 1 波破冰核心：恶系免疫超能，锁死超能系游走与湖神。',
  248: '破冰兼后期复用：兼顾代欧奇希斯、凤王以及精英 I 骑拉帝纳/莱希拉姆。',
  464: '把凤王胜率从 78% 提到 100%，后期复用于精英 I 捷克罗姆/莱希拉姆。'
};

const caughtSet = ref<Set<number>>(new Set());
const waveFilter = ref('all');
const regionFilter = ref('all');
const query = ref('');
const onlyUncaught = ref(false);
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
    // 忽略本地存储读取异常
  }
});

watch(
  caughtSet,
  (val) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...val]));
    } catch {
      // 忽略本地存储写入异常
    }
  },
  { deep: true }
);

function toggleCaught(id: number) {
  const next = new Set(caughtSet.value);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  caughtSet.value = next;
}

function isCaught(id: number) {
  return caughtSet.value.has(id);
}

const allWaveNumbers = computed(() => {
  const waves = new Set<number>();
  snowballData.mainSteps.forEach((s) => waves.add(s.wave));
  return [...waves].sort((a, b) => a - b);
});

const totalTargets = snowballData.mainSteps.length + snowballData.specialSteps.length;

const caughtCount = computed(() => {
  let count = 0;
  for (const s of snowballData.mainSteps) {
    if (caughtSet.value.has(s.foeId)) count++;
  }
  for (const s of snowballData.specialSteps) {
    if (caughtSet.value.has(s.foeId)) count++;
  }
  return count;
});

const progressPct = computed(() => Math.round((caughtCount.value / totalTargets) * 100));

const normalizedQuery = computed(() => query.value.trim().toLowerCase());

const filteredMainSteps = computed(() => {
  return snowballData.mainSteps.filter((s) => {
    if (waveFilter.value !== 'all' && waveFilter.value !== `w-${s.wave}`) return false;
    if (regionFilter.value !== 'all' && s.region !== regionFilter.value) return false;
    if (onlyUncaught.value && caughtSet.value.has(s.foeId)) return false;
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
  return snowballData.specialSteps.filter((s) => {
    if (regionFilter.value !== 'all' && s.region !== regionFilter.value) return false;
    if (onlyUncaught.value && caughtSet.value.has(s.foeId)) return false;
    if (normalizedQuery.value) {
      const q = normalizedQuery.value;
      const hitTarget = s.nameZh.toLowerCase().includes(q);
      const hitTeam = s.teamNamesZh.some((n) => n.toLowerCase().includes(q));
      if (!hitTarget && !hitTeam) return false;
    }
    return true;
  });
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

function getMissingPrereqs(prereqs: { id: number; nameZh: string }[]) {
  return prereqs.filter((p) => !caughtSet.value.has(p.id));
}

function clearFilters() {
  waveFilter.value = 'all';
  regionFilter.value = 'all';
  query.value = '';
  onlyUncaught.value = false;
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
    <!-- 起步 4 宠卡片 -->
    <div class="pc-panel">
      <div class="section-head">
        <strong>第一阶段：4 只核心起步非传说（Lv.100 裸面板）</strong>
        <span class="pc-badge pc-badge-ok">53 步最低胜率 {{ snowballData.starters.minStepWinRate }}%</span>
      </div>
      <div class="starter-grid">
        <div
          v-for="(id, idx) in snowballData.starters.ids"
          :key="id"
          class="starter-card"
        >
          <div class="starter-head">
            <span class="starter-name">{{ snowballData.starters.namesZh[idx] }}</span>
            <span class="pc-poke-num">#{{ id }}</span>
          </div>
          <div class="starter-types">
            <span
              v-for="t in getTypes(id)"
              :key="t.key"
              class="pc-type-pill"
              :style="{ backgroundColor: t.color }"
            >
              {{ t.zh }}
            </span>
          </div>
          <p class="starter-note">{{ STARTER_NOTES[id] }}</p>
        </div>
      </div>
      <details class="mini-details">
        <summary>3 只极限省宠方案（省去超甲狂犀）</summary>
        <p>
          如果接受凤王单关胜率为 78%，可先只练骑士蜗牛、劈斩司令、班基拉斯 3 只非传说，凤王改用
          <code>班基拉斯 → 雷吉洛克 → 代拉基翁 → 捷克罗姆 → 帕路奇亚 → 盖欧卡</code>，过关后时拉比仍为 100%。
        </p>
      </details>
    </div>

    <!-- 进度条与筛选控制 -->
    <div class="pc-panel">
      <div class="progress-head">
        <div>
          <strong>捕获进度：{{ caughtCount }} / {{ totalTargets }}（{{ progressPct }}%）</strong>
          <div class="progress-sub">勾选状态自动保存在当前浏览器本地。</div>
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

      <div class="pc-controls" style="margin-top: 14px;">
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
          placeholder="搜索目标神兽或上场队员"
          aria-label="搜索目标神兽或上场队员"
        />

        <label class="checkbox-inline">
          <input v-model="onlyUncaught" type="checkbox" />
          <span>仅看未捕获</span>
        </label>

        <button
          v-if="waveFilter !== 'all' || regionFilter !== 'all' || query || onlyUncaught"
          type="button"
          class="pc-btn"
          @click="clearFilters"
        >
          清空筛选
        </button>
      </div>

      <!-- 第二阶段：53 只无精英锁神兽 -->
      <div v-if="waveFilter !== 'stage-3'" class="stage-block">
        <h3 class="stage-title">
          第二阶段：53 只无精英锁神兽分波路线（显示 {{ filteredMainSteps.length }} 项）
        </h3>

        <div v-if="!filteredMainSteps.length" class="pc-empty">
          没有符合条件的神兽步骤。清空筛选条件后可查看全部 53 步路线。
        </div>

        <div v-else class="step-list">
          <div
            v-for="s in filteredMainSteps"
            :key="s.step"
            class="step-card"
            :class="{ caught: isCaught(s.foeId) }"
          >
            <div class="step-head">
              <label class="step-check">
                <input
                  type="checkbox"
                  :checked="isCaught(s.foeId)"
                  @change="toggleCaught(s.foeId)"
                />
                <span class="step-no">#{{ s.step }}</span>
                <span class="wave-tag">第 {{ s.wave }} 波</span>
                <span class="step-name">{{ s.nameZh }}</span>
              </label>

              <div class="step-meta">
                <span class="pc-badge pc-badge-neutral">
                  {{ REGION_ZH[s.region] || s.region }}{{ s.kind === 'roam' ? ' · 游走' : '' }}
                </span>
                <span
                  class="pc-badge"
                  :class="s.winRate >= 90 ? 'pc-badge-ok' : 'pc-badge-warn'"
                >
                  {{ s.winRate }}%
                </span>
                <span class="pc-badge pc-badge-neutral">
                  {{ s.avgTurns }} 回合
                </span>
              </div>
            </div>

            <div v-if="s.prereqs.length" class="step-prereq">
              <span class="prereq-label">解锁前置：</span>
              <template v-if="getMissingPrereqs(s.prereqs).length === 0">
                <span class="pc-badge pc-badge-ok">前置已齐</span>
              </template>
              <template v-else>
                <span
                  v-for="p in s.prereqs"
                  :key="p.id"
                  class="prereq-chip"
                  :class="{ done: isCaught(p.id) }"
                >
                  {{ p.nameZh }}
                </span>
              </template>
            </div>

            <div class="pc-poke-chain">
              <template v-for="(tid, idx) in s.teamIds" :key="`${s.step}-${tid}-${idx}`">
                <span
                  class="pc-poke-chip"
                  :class="{
                    highlight:
                      normalizedQuery &&
                      s.teamNamesZh[idx].toLowerCase().includes(normalizedQuery)
                  }"
                >
                  <span class="pc-type-dots">
                    <span
                      v-for="t in getTypes(tid)"
                      :key="t.key"
                      class="pc-type-dot"
                      :style="{ backgroundColor: t.color }"
                      :title="t.zh"
                    />
                  </span>
                  <span>{{ s.teamNamesZh[idx] }}</span>
                </span>
                <span v-if="idx < s.teamIds.length - 1" class="pc-arrow">→</span>
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- 第三阶段：精英前置门槛 + 7 特殊形态本体 -->
      <div v-if="waveFilter === 'all' || waveFilter === 'stage-3'" class="stage-block">
        <h3 class="stage-title">第三阶段：最后 7 个精英前置特殊形态（#54~#60）</h3>

        <div class="pc-table-wrap" style="margin-bottom: 14px;">
          <table class="pc-table">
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
                <td>{{ e.teamNamesZh.join(' → ') }}</td>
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
          没有符合条件的第 3 阶段形态。清空筛选条件后可查看全部 7 项。
        </div>

        <div v-else class="step-list">
          <div
            v-for="s in filteredSpecialSteps"
            :key="s.step"
            class="step-card"
            :class="{ caught: isCaught(s.foeId) }"
          >
            <div class="step-head">
              <label class="step-check">
                <input
                  type="checkbox"
                  :checked="isCaught(s.foeId)"
                  @change="toggleCaught(s.foeId)"
                />
                <span class="step-no">#{{ s.step }}</span>
                <span class="wave-tag">第 3 阶段</span>
                <span class="step-name">{{ s.nameZh }}</span>
              </label>

              <div class="step-meta">
                <span class="pc-badge pc-badge-neutral">{{ REGION_ZH[s.region] || s.region }}</span>
                <span class="pc-badge pc-badge-ok">{{ s.winRate }}%（裸面板）</span>
                <span class="pc-badge pc-badge-neutral">{{ s.avgTurns }} 回合</span>
              </div>
            </div>

            <div class="pc-poke-chain">
              <template v-for="(tid, idx) in s.teamIds" :key="`${s.step}-${tid}-${idx}`">
                <span class="pc-poke-chip">
                  <span class="pc-type-dots">
                    <span
                      v-for="t in getTypes(tid)"
                      :key="t.key"
                      class="pc-type-dot"
                      :style="{ backgroundColor: t.color }"
                      :title="t.zh"
                    />
                  </span>
                  <span>{{ s.teamNamesZh[idx] }}</span>
                </span>
                <span v-if="idx < s.teamIds.length - 1" class="pc-arrow">→</span>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.section-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.starter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 10px;
}

.starter-card {
  border: 1px solid var(--pc-border);
  border-radius: 10px;
  background: var(--vp-c-bg);
  padding: 12px;
}

.starter-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 6px;
}

.starter-name {
  font-size: 15px;
  font-weight: 700;
}

.starter-types {
  display: flex;
  gap: 5px;
  margin-bottom: 8px;
}

.starter-note {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--pc-muted);
  margin: 0;
}

.mini-details {
  margin-top: 12px;
  font-size: 13px;
  color: var(--pc-muted);
}

.mini-details summary {
  cursor: pointer;
  font-weight: 500;
  color: var(--vp-c-text-1);
}

.mini-details p {
  margin: 8px 0 0;
}

.progress-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.progress-sub {
  font-size: 12.5px;
  color: var(--pc-muted);
  margin-top: 2px;
}

.reset-box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.reset-warn {
  font-size: 12px;
  color: #dc2626;
}

.progress-track {
  height: 10px;
  border-radius: 999px;
  background: var(--vp-c-bg);
  border: 1px solid var(--pc-border);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--vp-c-brand-1);
  transition: width 0.2s ease;
}

.checkbox-inline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  cursor: pointer;
  user-select: none;
}

.stage-block {
  margin-top: 18px;
}

.stage-title {
  margin: 0 0 10px !important;
  font-size: 16px;
}

.step-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.step-card {
  border: 1px solid var(--pc-border);
  border-radius: 10px;
  background: var(--vp-c-bg);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: opacity 0.15s ease;
}

.step-card.caught {
  opacity: 0.62;
  border-style: dashed;
}

.step-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.step-check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.step-no {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-brand-1);
}

.wave-tag {
  font-size: 12px;
  padding: 1px 7px;
  border-radius: 6px;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-2);
}

.step-name {
  font-size: 15px;
  font-weight: 700;
}

.step-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.step-prereq {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
}

.prereq-label {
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
