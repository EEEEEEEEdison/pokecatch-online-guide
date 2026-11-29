<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import snowballData from '../../data/snowball.json';
import { initTeamIconSize, teamIconSize, type TeamIconSizeKey } from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';
import TeamAvatarStrip from './TeamAvatarStrip.vue';

const ICON_SIZES: { key: TeamIconSizeKey; label: string }[] = [
  { key: 'sm', label: '小' },
  { key: 'md', label: '中' },
  { key: 'lg', label: '大' }
];

const STORAGE_KEY = 'pc-snowball-caught-v1';

const REGION_ZH: Record<string, string> = {
  kanto: '关都',
  johto: '城都',
  hoenn: '丰缘',
  sinnoh: '神奥',
  unova: '合众'
};

const STARTER_NOTES: Record<number, string> = {
  589: '季节限定虫/钢高爆发；若当前季节抓不到请直接选全季节方案',
  625: '第 1 波破冰核心：恶系免疫超能，稳压超能游走与湖神',
  248: '前期破冰 + 凤王主力，后期复用精英 I 骑拉帝纳 / 莱希拉姆',
  442: 'Ch.52 灵魂之塔夜晚定点（需先捕获 108 只幽灵系激活）；全季节可用，鬼/恶平替骑士蜗牛',
  464: '把凤王与雷电系胜率拉满，后期复用精英 I 捷克罗姆 / 莱希拉姆'
};

type PlanEntry = {
  id: string;
  label: string;
  note: string;
  starters: { ids: number[]; namesZh: string[]; minStepWinRate: number };
  mainSteps: typeof snowballData.mainSteps;
  specialSteps: typeof snowballData.specialSteps;
};

const plans = computed<PlanEntry[]>(() => {
  const rawPlans = (snowballData as unknown as { plans?: PlanEntry[] }).plans;
  if (rawPlans?.length) return rawPlans;
  return [
    {
      id: 'with-escavalier',
      label: '含骑士蜗牛（原版 14 波）',
      note: '',
      starters: snowballData.starters,
      mainSteps: snowballData.mainSteps,
      specialSteps: snowballData.specialSteps
    }
  ];
});

const selectedPlanId = ref(plans.value[0]?.id || 'no-escavalier');
const currentPlan = computed<PlanEntry>(
  () => plans.value.find((p) => p.id === selectedPlanId.value) || plans.value[0]
);

watch(selectedPlanId, () => {
  waveFilter.value = 'all';
  expandedWaves.value = new Set();
});

const caughtSet = ref<Set<number>>(new Set());
const waveFilter = ref('all');
const regionFilter = ref('all');
const statusFilter = ref<'all' | 'ready' | 'uncaught'>('all');
const query = ref('');
const confirmReset = ref(false);
const expandedWaves = ref<Set<string>>(new Set());
const expandAllOverride = ref(false);

onMounted(() => {
  initTeamIconSize();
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
  currentPlan.value.mainSteps.forEach((s) => waves.add(s.wave));
  return [...waves].sort((a, b) => a - b);
});

const totalTargets = computed(
  () => currentPlan.value.mainSteps.length + currentPlan.value.specialSteps.length
);

const caughtCount = computed(() => {
  let count = 0;
  for (const s of currentPlan.value.mainSteps) if (caughtSet.value.has(s.foeId)) count++;
  for (const s of currentPlan.value.specialSteps) if (caughtSet.value.has(s.foeId)) count++;
  return count;
});

const progressPct = computed(() =>
  totalTargets.value ? Math.round((caughtCount.value / totalTargets.value) * 100) : 0
);

const readyNowCount = computed(() => {
  return currentPlan.value.mainSteps.filter(
    (s) => !caughtSet.value.has(s.foeId) && getMissingPrereqs(s.prereqs).length === 0
  ).length;
});

const normalizedQuery = computed(() => query.value.trim().toLowerCase());

const isFiltering = computed(() => {
  return (
    waveFilter.value !== 'all' ||
    regionFilter.value !== 'all' ||
    statusFilter.value !== 'all' ||
    Boolean(normalizedQuery.value)
  );
});

const filteredMainSteps = computed(() => {
  return currentPlan.value.mainSteps.filter((s) => {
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

// 按波次分组，计算每波已捕获数与可打数
const waveGroups = computed(() => {
  const map = new Map<number, typeof filteredMainSteps.value>();
  for (const s of filteredMainSteps.value) {
    if (!map.has(s.wave)) map.set(s.wave, []);
    map.get(s.wave)!.push(s);
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([wave, steps]) => {
      const caught = steps.filter((s) => caughtSet.value.has(s.foeId)).length;
      const ready = steps.filter(
        (s) => !caughtSet.value.has(s.foeId) && getMissingPrereqs(s.prereqs).length === 0
      ).length;
      return {
        key: `w-${wave}`,
        wave,
        steps,
        caught,
        ready,
        allDone: caught === steps.length
      };
    });
});

// 初始化与进度变化时，默认展开“当前可打”的波次
watch(
  [waveGroups, isFiltering],
  ([groups, filtering]) => {
    if (filtering || expandAllOverride.value) return;
    if (expandedWaves.value.size === 0) {
      const next = new Set<string>();
      for (const g of groups) {
        if (g.ready > 0) next.add(g.key);
      }
      if (next.size === 0 && groups.length) next.add(groups[0].key);
      expandedWaves.value = next;
    }
  },
  { immediate: true }
);

function isWaveOpen(key: string) {
  if (isFiltering.value || expandAllOverride.value) return true;
  return expandedWaves.value.has(key);
}

function toggleWave(key: string) {
  if (expandAllOverride.value) {
    expandAllOverride.value = false;
    const all = new Set(waveGroups.value.map((g) => g.key));
    all.delete(key);
    expandedWaves.value = all;
    return;
  }
  const next = new Set(expandedWaves.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expandedWaves.value = next;
}

function toggleExpandAll() {
  if (expandAllOverride.value) {
    expandAllOverride.value = false;
    const next = new Set<string>();
    for (const g of waveGroups.value) {
      if (g.ready > 0) next.add(g.key);
    }
    if (next.size === 0 && waveGroups.value.length) next.add(waveGroups.value[0].key);
    expandedWaves.value = next;
  } else {
    expandAllOverride.value = true;
  }
}

const filteredSpecialSteps = computed(() => {
  if (waveFilter.value !== 'all' && waveFilter.value !== 'stage-3') return [];
  if (statusFilter.value === 'ready') return [];
  return currentPlan.value.specialSteps.filter((s) => {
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

const stage3Open = ref(false);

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
    <!-- 第一阶段：方案切换 + 4 只核心起步非传说 -->
    <div class="pc-panel">
      <div v-if="plans.length > 1" class="plan-switcher">
        <div class="pc-seg" role="tablist" aria-label="选择起步方案">
          <button
            v-for="p in plans"
            :key="p.id"
            type="button"
            role="tab"
            :aria-selected="selectedPlanId === p.id"
            class="pc-seg-btn"
            :class="{ active: selectedPlanId === p.id }"
            @click="selectedPlanId = p.id"
          >
            {{ p.label }}
          </button>
        </div>
        <span v-if="currentPlan.note" class="pc-meta">{{ currentPlan.note }}</span>
      </div>

      <div class="pc-hero-banner" style="margin-bottom: 14px;">
        <div>
          <div class="pc-meta">第 1 阶段 · 零传说起步（共 {{ allWaveNumbers.length }} 波推平 53 只）</div>
          <h3 class="banner-title">先练满这 {{ currentPlan.starters.ids.length }} 只非传说，即可滚通 53 只无精英锁神兽</h3>
        </div>
        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">起步非传说</div>
            <div class="pc-kpi-val">{{ currentPlan.starters.ids.length }} 只</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">总波次</div>
            <div class="pc-kpi-val">{{ allWaveNumbers.length }} 波</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">53 步最低胜率</div>
            <div class="pc-kpi-val ok">{{ currentPlan.starters.minStepWinRate }}%</div>
          </div>
        </div>
      </div>

      <div class="starter-grid-4">
        <PokemonSlot
          v-for="(id, idx) in currentPlan.starters.ids"
          :key="`${currentPlan.id}-${id}`"
          :id="id"
          :name="currentPlan.starters.namesZh[idx]"
          :slot-no="idx + 1"
          badge-text="起步必练"
          badge-tone="ok"
          :sub-text="STARTER_NOTES[id]"
          variant="card"
        />
      </div>

      <details v-if="currentPlan.id === 'with-escavalier'" class="pc-details">
        <summary>3 只极限省宠方案（省去超甲狂犀）</summary>
        <p style="margin: 0; font-size: 13px; color: var(--pc-muted); line-height: 1.6;">
          如果接受凤王单关胜率为 78%，可先只练骑士蜗牛、劈斩司令、班基拉斯 3 只非传说，凤王改用
          <code>班基拉斯 → 雷吉洛克 → 代拉基翁 → 捷克罗姆 → 帕路奇亚 → 盖欧卡</code>，过关后时拉比仍为 100%。
        </p>
      </details>
    </div>

    <!-- 进度条、筛选与波次折叠列表 -->
    <div class="pc-panel">
      <div class="progress-head">
        <div class="progress-kpi">
          <span class="progress-main">捕获进度 {{ caughtCount }} / {{ totalTargets }}（{{ progressPct }}%）</span>
          <span class="pc-badge pc-badge-ok">当前可打 {{ readyNowCount }} 只</span>
        </div>

        <div class="reset-box">
          <template v-if="!confirmReset">
            <button
              type="button"
              class="pc-btn pc-btn-sm pc-btn-danger"
              :disabled="caughtCount === 0"
              @click="confirmReset = true"
            >
              重置进度
            </button>
          </template>
          <template v-else>
            <span class="reset-warn">清空本地捕获记录，无法恢复</span>
            <button type="button" class="pc-btn pc-btn-sm pc-btn-danger" @click="resetProgress">
              确认重置
            </button>
            <button type="button" class="pc-btn pc-btn-sm" @click="confirmReset = false">
              取消
            </button>
          </template>
        </div>
      </div>

      <div class="progress-track" role="progressbar" :aria-valuenow="progressPct" aria-valuemin="0" aria-valuemax="100">
        <div class="progress-fill" :style="{ width: `${progressPct}%` }" />
      </div>

      <div class="filter-bar">
        <div class="pc-seg" role="tablist" aria-label="按捕获状态筛选">
          <button
            type="button"
            role="tab"
            :aria-selected="statusFilter === 'all'"
            class="pc-seg-btn"
            :class="{ active: statusFilter === 'all' }"
            @click="statusFilter = 'all'"
          >
            全部 60
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="statusFilter === 'ready'"
            class="pc-seg-btn"
            :class="{ active: statusFilter === 'ready' }"
            @click="statusFilter = 'ready'"
          >
            当前可打（{{ readyNowCount }}）
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="statusFilter === 'uncaught'"
            class="pc-seg-btn"
            :class="{ active: statusFilter === 'uncaught' }"
            @click="statusFilter = 'uncaught'"
          >
            未捕获（{{ totalTargets - caughtCount }}）
          </button>
        </div>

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

        <button v-if="isFiltering" type="button" class="pc-btn" @click="clearFilters">
          清空筛选
        </button>

        <button
          v-else-if="waveGroups.length > 1"
          type="button"
          class="pc-btn"
          @click="toggleExpandAll"
        >
          {{ expandAllOverride ? '仅展开可打波次' : '展开全部波次' }}
        </button>
      </div>

      <!-- 第二阶段：按波次折叠的 53 步表格式清单 -->
      <div v-if="waveFilter !== 'stage-3'" class="stage-block">
        <div class="stage-head">
          <div class="stage-head-left">
            <span class="stage-title">第二阶段：53 只无精英锁神兽分波路线</span>
            <span class="pc-meta">显示 {{ filteredMainSteps.length }} 步</span>
          </div>
          <div class="size-control">
            <span class="pc-meta">图标</span>
            <div class="pc-seg" role="group" aria-label="配队图标尺寸">
              <button
                v-for="sz in ICON_SIZES"
                :key="sz.key"
                type="button"
                class="pc-seg-btn size-seg-btn"
                :class="{ active: teamIconSize === sz.key }"
                @click="teamIconSize = sz.key"
              >
                {{ sz.label }}
              </button>
            </div>
          </div>
        </div>

        <div v-if="!waveGroups.length" class="pc-empty">
          没有符合条件的神兽步骤。清空筛选条件后可查看全部 53 步路线。
        </div>

        <div v-else class="wave-list">
          <div v-for="grp in waveGroups" :key="grp.key" class="wave-group">
            <button
              type="button"
              class="wave-header"
              :aria-expanded="isWaveOpen(grp.key)"
              @click="toggleWave(grp.key)"
            >
              <span class="wave-caret" :class="{ open: isWaveOpen(grp.key) }">▸</span>
              <span class="wave-name">第 {{ grp.wave }} 波</span>
              <span class="pc-meta">{{ grp.caught }} / {{ grp.steps.length }} 已捕获</span>
              <span v-if="grp.allDone" class="pc-badge pc-badge-ok">本波完成</span>
              <span v-else-if="grp.ready > 0" class="pc-badge pc-badge-ok">可打 {{ grp.ready }} 只</span>
            </button>

            <div v-if="isWaveOpen(grp.key)" class="wave-rows">
              <div
                v-for="s in grp.steps"
                :key="s.step"
                class="step-row"
                :class="{
                  caught: isCaught(s.foeId),
                  ready: !isCaught(s.foeId) && getMissingPrereqs(s.prereqs).length === 0,
                  'size-lg': teamIconSize === 'lg'
                }"
              >
                <!-- 已捕获行：自动收起为精简一行 -->
                <template v-if="isCaught(s.foeId)">
                  <label class="caught-line">
                    <input
                      type="checkbox"
                      class="step-checkbox"
                      :checked="true"
                      @change="toggleCaught(s.foeId)"
                    />
                    <span class="caught-name">#{{ s.step }} {{ s.nameZh }}</span>
                    <span class="pc-badge pc-badge-ok">已捕获</span>
                    <span class="pc-meta">
                      {{ REGION_ZH[s.region] || s.region }}{{ s.kind === 'roam' ? ' · 游走' : '' }} · 胜率 {{ s.winRate }}%
                    </span>
                  </label>
                </template>

                <!-- 未捕获行：表格式单行 -->
                <template v-else>
                  <label class="col-target">
                    <input
                      type="checkbox"
                      class="step-checkbox"
                      :checked="false"
                      @change="toggleCaught(s.foeId)"
                    />
                    <PokemonSlot
                      :id="s.foeId"
                      :name="s.nameZh"
                      :sub-text="`#${s.step} · ${REGION_ZH[s.region] || s.region}${s.kind === 'roam' ? ' · 游走' : ''}`"
                      variant="inline"
                    />
                  </label>

                  <div class="col-stat">
                    <span
                      class="pc-badge"
                      :class="s.winRate >= 90 ? 'pc-badge-ok' : 'pc-badge-warn'"
                    >
                      胜率 {{ s.winRate }}%
                    </span>
                    <span class="pc-meta">{{ s.avgTurns }} 回合</span>
                  </div>

                  <div class="col-prereq">
                    <template v-if="s.prereqs.length">
                      <span v-if="getMissingPrereqs(s.prereqs).length === 0" class="pc-meta prereq-ok">
                        前置已齐
                      </span>
                      <div v-else class="prereq-wrap">
                        <span class="pc-meta">需先抓：</span>
                        <span
                          v-for="p in getMissingPrereqs(s.prereqs)"
                          :key="p.id"
                          class="pc-tag"
                        >
                          {{ p.nameZh }}
                        </span>
                      </div>
                    </template>
                    <span v-else class="pc-meta">可直接挑战</span>
                  </div>

                  <div class="col-team">
                    <TeamAvatarStrip
                      :ids="s.teamIds"
                      :names="s.teamNamesZh"
                      :highlights="s.teamNamesZh.map((n) => Boolean(normalizedQuery && n.toLowerCase().includes(normalizedQuery)))"
                      show-order
                    />
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 第三阶段：精英前置 + 7 特殊形态 -->
      <div v-if="showStage3Block" class="stage-block">
        <div class="wave-group">
          <button
            type="button"
            class="wave-header"
            :aria-expanded="stage3Open || isFiltering || expandAllOverride"
            @click="stage3Open = !stage3Open"
          >
            <span class="wave-caret" :class="{ open: stage3Open || isFiltering || expandAllOverride }">▸</span>
            <span class="wave-name">第三阶段：精英前置与 7 个特殊形态（#54~#60）</span>
            <span class="pc-meta">显示 {{ filteredSpecialSteps.length }} 项</span>
          </button>

          <div v-if="stage3Open || isFiltering || expandAllOverride" class="stage3-body">
            <div class="pc-table-wrap" style="margin-bottom: 12px;">
              <table class="pc-table elite-table">
                <thead>
                  <tr>
                    <th>精英前置战（限 1 传说）</th>
                    <th>推荐阵容（悬停看全名）</th>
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
                    <td>
                      <TeamAvatarStrip :ids="e.team" :names="e.teamNamesZh" show-order />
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

            <div v-else class="wave-rows">
              <div
                v-for="s in filteredSpecialSteps"
                :key="s.step"
                class="step-row"
                :class="{ caught: isCaught(s.foeId) }"
              >
                <template v-if="isCaught(s.foeId)">
                  <label class="caught-line">
                    <input
                      type="checkbox"
                      class="step-checkbox"
                      :checked="true"
                      @change="toggleCaught(s.foeId)"
                    />
                    <span class="caught-name">#{{ s.step }} {{ s.nameZh }}</span>
                    <span class="pc-badge pc-badge-ok">已捕获</span>
                    <span class="pc-meta">{{ REGION_ZH[s.region] || s.region }} · 裸面板 {{ s.winRate }}%</span>
                  </label>
                </template>
                <template v-else>
                  <label class="col-target">
                    <input
                      type="checkbox"
                      class="step-checkbox"
                      :checked="false"
                      @change="toggleCaught(s.foeId)"
                    />
                    <PokemonSlot
                      :id="s.foeId"
                      :name="s.nameZh"
                      :sub-text="`#${s.step} · ${REGION_ZH[s.region] || s.region}`"
                      variant="inline"
                    />
                  </label>
                  <div class="col-stat">
                    <span class="pc-badge pc-badge-ok">裸面板 {{ s.winRate }}%</span>
                    <span class="pc-meta">{{ s.avgTurns }} 回合</span>
                  </div>
                  <div class="col-prereq">
                    <span class="pc-meta">需先过上方精英前置</span>
                  </div>
                  <div class="col-team">
                    <TeamAvatarStrip :ids="s.teamIds" :names="s.teamNamesZh" show-order />
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.plan-switcher {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  margin-bottom: 14px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--pc-border);
}

.banner-title {
  margin: 4px 0 0 !important;
  font-size: var(--pc-fs-lg) !important;
  font-weight: 700 !important;
  border: none !important;
  padding: 0 !important;
}

.starter-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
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
  font-size: var(--pc-fs-lg);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.reset-box {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.reset-warn {
  font-size: var(--pc-fs-xs);
  color: var(--pc-danger);
}

.progress-track {
  height: 8px;
  border-radius: var(--pc-r-pill);
  background: var(--vp-c-bg);
  border: 1px solid var(--pc-border);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--pc-ok);
  transition: width 0.25s ease;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
}

.stage-block {
  margin-top: 16px;
}

.stage-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.stage-head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
}

.size-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.size-seg-btn {
  height: 26px;
  padding: 0 9px;
  font-size: var(--pc-fs-xs);
}

.stage-title {
  font-size: var(--pc-fs-md);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.wave-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wave-group {
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  background: var(--vp-c-bg);
  overflow: hidden;
}

.wave-header {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: var(--vp-c-bg);
  border: none;
  cursor: pointer;
  text-align: left;
  color: var(--vp-c-text-1);
  transition: background-color 0.14s ease;
}

.wave-header:hover {
  background: var(--vp-c-bg-soft);
}

.wave-caret {
  display: inline-block;
  font-size: var(--pc-fs-md);
  color: var(--pc-muted);
  transition: transform 0.15s ease;
}

.wave-caret.open {
  transform: rotate(90deg);
}

.wave-name {
  font-size: var(--pc-fs-md);
  font-weight: 700;
}

.wave-rows {
  border-top: 1px solid var(--pc-border);
}

.step-row {
  display: grid;
  grid-template-columns: 230px 126px minmax(110px, 1fr) auto;
  align-items: center;
  gap: 10px 14px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.step-row:last-child {
  border-bottom: none;
}

.step-row.ready {
  border-left: 3px solid var(--pc-ok);
  padding-left: 11px;
}

.step-row.caught {
  display: block;
  background: var(--vp-c-bg-soft);
  padding: 8px 14px;
}

.caught-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}

.caught-name {
  font-size: var(--pc-fs-sm);
  font-weight: 600;
  color: var(--pc-muted);
  text-decoration: line-through;
}

.col-target {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  min-width: 0;
}

.step-checkbox {
  width: 17px;
  height: 17px;
  accent-color: var(--vp-c-brand-1);
  flex-shrink: 0;
  cursor: pointer;
}

.col-stat {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.col-prereq {
  min-width: 0;
}

.prereq-ok {
  color: var(--pc-ok);
  font-weight: 600;
}

.prereq-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.col-team {
  min-width: 0;
  justify-self: end;
}

.step-row.size-lg .col-team {
  grid-column: 1 / -1;
  justify-self: stretch;
  width: 100%;
}

.stage3-body {
  padding: 12px;
  border-top: 1px solid var(--pc-border);
}

.elite-table {
  min-width: 720px;
}

@media (max-width: 960px) {
  .step-row {
    grid-template-columns: 1fr auto;
    gap: 8px 12px;
  }
  .col-target {
    grid-column: 1 / 2;
  }
  .col-stat {
    grid-column: 2 / 3;
    align-items: flex-end;
  }
  .col-prereq {
    grid-column: 1 / -1;
  }
  .col-team {
    grid-column: 1 / -1;
    justify-self: start;
  }
}
</style>
