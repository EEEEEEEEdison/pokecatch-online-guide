<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { withBase } from 'vitepress';
import growthRouteData from '../../data/growth-route.json';
import pokemonIndex from '../../data/pokemon-index.json';
import { openQuickDex } from '../utils/quickDex';
import { useLocale } from '../utils/i18n';

const { isEn, pokeName, typeName, localePath } = useLocale();

const FORM_SPRITE_ID: Record<number, number> = {
  38601: 10001, 38602: 10002, 38603: 10003,
  49201: 10006, 48701: 10007,
  47901: 10008, 47902: 10009, 47903: 10010, 47904: 10011, 47905: 10012,
  64801: 10018, 64101: 10019, 64201: 10020, 64501: 10021, 64601: 10022, 64602: 10023
};

interface MilestoneBadge {
  number: number;
  type: string;
  bossId: number;
  nameZh: string;
}

interface TrackNode {
  uid: string;
  track: 'gem' | 'rainbow' | 'spicy' | 'dry';
  seq: number;
  col: number;
  id: number;
  nameZh: string;
  main: string | null;
  fromLabel: string;
  toLabel: string;
  milestones: MilestoneBadge[];
  pair: string[];
  benefits: string[];
  clears: number[];
  eliteUses: number[];
}

const data = growthRouteData as any;
const pIndex = pokemonIndex as Record<string, { num: number; nameZh: string; nameEn?: string }>;

const baselineTab = ref<'none' | 'ug' | 'candy' | 'bloc'>('none');
const selectedMonId = ref<number | null>(null);
const hoveredMonId = ref<number | null>(null);
const scrollEl = ref<HTMLElement | null>(null);

const activeHighlightId = computed(() => hoveredMonId.value ?? selectedMonId.value);

const trackConfigs = computed(() => [
  {
    key: 'gem' as const,
    icon: '💎',
    title: isEn.value ? 'Gem Rank Track' : '进阶宝石线',
    sub: isEn.value ? `${data.grid.counts.gem} steps` : `${data.grid.counts.gem} 节点`,
    nodes: data.grid.tracks.gem as TrackNode[]
  },
  {
    key: 'rainbow' as const,
    icon: '🌈',
    title: isEn.value ? 'Rainbow Open' : '彩虹方块线',
    sub: isEn.value ? 'Unlock +10% flavor' : `开口味 (${data.grid.counts.rainbow})`,
    nodes: data.grid.tracks.rainbow as TrackNode[]
  },
  {
    key: 'spicy' as const,
    icon: '🌶️',
    title: isEn.value ? 'Spicy Cubes (Atk)' : '单色·辣方块',
    sub: isEn.value ? `Atk feed (${data.grid.counts.spicy})` : `物攻升味 (${data.grid.counts.spicy})`,
    nodes: data.grid.tracks.spicy as TrackNode[]
  },
  {
    key: 'dry' as const,
    icon: '🍇',
    title: isEn.value ? 'Dry Cubes (SpA)' : '单色·涩方块',
    sub: isEn.value ? `SpA feed (${data.grid.counts.dry})` : `特攻升味 (${data.grid.counts.dry})`,
    nodes: data.grid.tracks.dry as TrackNode[]
  }
]);

const monDisplayName = (id: number, fallbackZh: string) => pokeName(id, fallbackZh);

function spriteUrl(id: number) {
  const num = pIndex[String(id)]?.num ?? id;
  const target = FORM_SPRITE_ID[id] ?? num;
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${target}.png`;
}

function formatActionShort(n: TrackNode) {
  if (n.track === 'rainbow') return pairLabel(n.pair);
  if (n.track === 'gem') return `${n.fromLabel}→${n.toLabel}`;
  const fromLbl = isEn.value ? n.fromLabel.replace('无口味', 'Base') : n.fromLabel;
  return `${fromLbl.replace('%', '')}→${n.toLabel}`;
}

function pairLabel(pair: string[]) {
  const stats: Record<string, string[]> = { atk: ['物攻','Atk'], spa: ['特攻','SpA'], def: ['物防','Def'], spd: ['特防','SpD'], spe: ['速度','Spe'] };
  const lang = Number(isEn.value);
  return `+${stats[pair[0]][lang]} / −${stats[pair[1]][lang]}`;
}

function benefitLabel(mode: string) {
  const names: Record<string, string[]> = { ug: ['地下通道','Underground'], candy: ['糖果工厂','Candy Factory'], bloc: ['方块首领','Block Boss'] };
  return names[mode][Number(isEn.value)];
}

const nodesByUid = new Map<string, TrackNode>(
  (Object.values(data.grid.tracks).flat() as TrackNode[]).map(node => [node.uid, node])
);
const formNumbers = new Map(growthRouteData.clears.map(clear => [clear.id, clear.number]));
const forms = new Map(growthRouteData.eliteSprints.map(form => [form.id, form]));

function challengeLabel(id: number) {
  const form = forms.get(id)!;
  return `${isEn.value ? form.bossEn : form.bossZh} → ${monDisplayName(id, form.nameZh)}`;
}
const openingForms = [...growthRouteData.startingForms, ...growthRouteData.clears.filter(clear => clear.opening).map(clear => clear.id)];
const collectionDrives = growthRouteData.eliteSprints.filter(form => form.foeId === 649 && !form.unlocked).sort((left, right) => left.tier - right.tier);
const checkpoints = [
  ...growthRouteData.clears.filter(clear => !clear.opening).map(clear => ({
    number: clear.number!, id: clear.id, isForm: true, node: nodesByUid.get(clear.after!)!
  })),
  ...growthRouteData.grid.milestones.map(boss => ({
    number: boss.number, id: boss.bossId, isForm: false, node: nodesByUid.get(boss.uid)!
  }))
].sort((left, right) => left.number - right.number);

function checkpointLabel(number: number) {
  return isEn.value ? `Milestone ${number}` : `节点 ${number}`;
}

function stepLabel(node: TrackNode) {
  const names = { gem: ['宝石', 'Gem'], rainbow: ['彩虹', 'Rainbow'], spicy: ['辣方块', 'Spicy'], dry: ['涩方块', 'Dry'] };
  return `${names[node.track][Number(isEn.value)]} #${node.seq}`;
}

function dungeonLabel(bucket: string) {
  const [mode, key] = bucket.split('/');
  if (mode === 'bloc') return `${benefitLabel(mode)} · ${monDisplayName(Number(key), '')}`;
  if (mode === 'candy') return `${benefitLabel(mode)} · ${typeName(key)}`;
  const theme = data.baseline.ugDetails.find((entry: any) => entry.theme === key);
  return isEn.value ? theme.themeEn : theme.themeZh;
}

const selectedStep = ref<TrackNode | null>(null);
const weekendCount = data.baseline.blocDetails.filter((boss: any) => boss.weekendR5Pct >= 80).length;
const formatXp = (xp: number) => isEn.value ? `${(xp / 1e6).toFixed(2)}M` : `${(xp / 1e4).toFixed(0)}万`;

const highlightedMonSummary = computed(() => {
  const mid = selectedMonId.value;
  if (!mid) return null;
  const all = [
    ...data.grid.tracks.gem,
    ...data.grid.tracks.rainbow,
    ...data.grid.tracks.spicy,
    ...data.grid.tracks.dry
  ] as TrackNode[];
  const hits = all.filter((x) => x.id === mid).sort((a, b) => a.col - b.col);
  if (!hits.length) return null;
  const gemNodes = hits.filter((x) => x.track === 'gem');
  const openNode = hits.find((x) => x.track === 'rainbow');
  const cubeNodes = hits.filter((x) => x.track === 'spicy' || x.track === 'dry');
  return {
    id: mid,
    name: monDisplayName(mid, hits[0].nameZh),
    gemText: gemNodes.length ? gemNodes.map((g) => `${g.fromLabel}→${g.toLabel}`).join(' , ') : isEn.value ? 'Stay R0' : '保持 R0',
    openText: openNode ? (isEn.value ? `Open @ #${openNode.col}` : '已开初始口味') : isEn.value ? 'Unopened' : '暂未开口味',
    cubeText: cubeNodes.length ? `${cubeNodes[0].fromLabel}→${cubeNodes[cubeNodes.length - 1].toLabel}` : '—'
  };
});

function selectStep(node: TrackNode) {
  selectedStep.value = node;
  selectedMonId.value = node.id;
}

function jumpToStep(node: TrackNode) {
  selectStep(node);
  const card = document.getElementById(`step-${node.uid}`);
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'smooth' });
}

function scrollStep(dir: -1 | 1) {
  const el = scrollEl.value;
  if (!el) return;
  el.scrollBy({ left: dir * 560, behavior: 'smooth' });
}

const canScrollLeft = ref(false);
const canScrollRight = ref(true);
const isDragging = ref(false);
let dragStartX = 0;
let dragStartScrollLeft = 0;
let dragMoved = false;

function updateScrollHints() {
  const el = scrollEl.value;
  if (!el) return;
  canScrollLeft.value = el.scrollLeft > 8;
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 8;
}

function onTrackPointerDown(e: MouseEvent) {
  const el = scrollEl.value;
  if (!el || e.button !== 0) return;
  isDragging.value = true;
  dragMoved = false;
  dragStartX = e.clientX;
  dragStartScrollLeft = el.scrollLeft;
}

function onTrackPointerMove(e: MouseEvent) {
  if (!isDragging.value || !scrollEl.value) return;
  const dx = e.clientX - dragStartX;
  if (Math.abs(dx) > 5) dragMoved = true;
  if (dragMoved) {
    scrollEl.value.scrollLeft = dragStartScrollLeft - dx;
  }
}

function onTrackPointerUp() {
  isDragging.value = false;
}

function onNodeClick(node: TrackNode) {
  if (dragMoved) {
    dragMoved = false;
    return;
  }
  selectStep(node);
}

onMounted(() => {
  updateScrollHints();
  window.addEventListener('resize', updateScrollHints);
  window.addEventListener('mouseup', onTrackPointerUp);
});

onUnmounted(() => {
  window.removeEventListener('resize', updateScrollHints);
  window.removeEventListener('mouseup', onTrackPointerUp);
});

const colMarkers = computed(() => {
  const arr: number[] = [];
  for (let c = 1; c <= data.grid.totalCols; c++) arr.push(c);
  return arr;
});
</script>

<template>
  <div class="gr-wrap">
    <aside class="gr-scope">
      <strong>{{ isEn ? 'Non-Shiny coordinated upgrade order.' : '本页按非异色统筹推进顺序；单项资源对比看：' }}</strong>
      <a :href="withBase(localePath('/guide/shiny-priority'))">{{ isEn ? 'Shiny' : '异色推荐' }}</a>
      <span class="pc-meta" aria-hidden="true">·</span>
      <a :href="withBase(localePath('/guide/taste-priority'))">{{ isEn ? 'Taste' : '口味优先' }}</a>
      <span class="pc-meta" aria-hidden="true">·</span>
      <a :href="withBase(localePath('/guide/rank-priority'))">{{ isEn ? 'Rank' : '进阶优先' }}</a>
    </aside>
    <!-- 1. 裸 R0 开局副本状况总览 -->
    <section class="gr-card gr-base-card">
      <div class="gr-card-head">
        <div>
          <h2 class="gr-title">
            {{ isEn ? 'Bare R0 · Starting dungeon teams' : '裸 R0 开局 · 三大副本' }}
          </h2>
          <p class="gr-sub">
            {{
              isEn
                ? 'Lv.100, non-Shiny, no Taste. Starting teams can use Genesect and its Burn Drive form.'
                : '满级、非异色、无口味。开局配队可使用盖诺赛克特本体和火焰卡带。'
            }}
          </p>
        </div>
        <div class="pc-seg" role="tablist">
          <button
            v-for="tab in [
              { k: 'none', zh: '收起详单', en: 'Hide Details' },
              { k: 'ug', zh: '地下通道 (12队)', en: 'Underground (12)' },
              { k: 'candy', zh: '糖果工厂 (18关)', en: 'Candy (18)' },
              { k: 'bloc', zh: '方块首领 (16只)', en: 'Bloc Boss (16)' }
            ]"
            :key="tab.k"
            type="button"
            class="pc-seg-btn"
            :class="{ active: baselineTab === tab.k }"
            @click="baselineTab = tab.k as any"
          >
            {{ isEn ? tab.en : tab.zh }}
          </button>
        </div>
      </div>

      <div class="gr-kpi-grid">
        <div class="gr-kpi">
          <div class="gr-kpi-lbl">{{ isEn ? 'Max Expected Daily Shards' : '地下期望最大日碎片' }}</div>
          <div class="gr-kpi-val">{{ data.baseline.ugTotalDailyShards.toLocaleString() }}</div>
          <div class="gr-kpi-note">{{ isEn ? '12 teams across 6 themes' : '6 个主题，共 12 队' }}</div>
        </div>
        <div class="gr-kpi">
          <div class="gr-kpi-lbl">{{ isEn ? 'Bloc Weekday Steady Stage 5' : '方块工作日稳拿第 5 段首领' }}</div>
          <div class="gr-kpi-val">{{ data.baseline.blocSteadyR5Count }} / {{ data.baseline.blocTotalCount }}</div>
          <div class="gr-kpi-note">{{ isEn ? `Weekend ${weekendCount}/16 · steady = ≥80% reach Stage 5` : `周末 ${weekendCount}/16 · 稳拿指至少 80% 样本到达第 5 段` }}</div>
        </div>
        <div class="gr-kpi">
          <div class="gr-kpi-lbl">{{ isEn ? 'Opening Pokéblock Daily Yield' : '开局方块日均掉落' }}</div>
          <div class="gr-kpi-val">{{ data.baseline.blocAvgDailyCubes }} / {{ data.baseline.blocAvgDailyRainbow }}</div>
          <div class="gr-kpi-note">{{ isEn ? 'Mono blocks/d · Rainbow blocks/d' : '单色方块/天 · 彩虹方块/天' }}</div>
        </div>
        <div class="gr-kpi">
          <div class="gr-kpi-lbl">{{ isEn ? 'Candy Factory Avg Daily XP' : '糖果工厂 18 关日均经验' }}</div>
          <div class="gr-kpi-val">{{ formatXp(data.baseline.candyAvgDailyXp) }}</div>
          <div class="gr-kpi-note">{{ isEn ? 'Average across 18 types' : '18 个属性关的平均值' }}</div>
        </div>
      </div>

      <!-- 可展开三副本开局详单 -->
      <div v-if="baselineTab === 'ug'" class="gr-detail-panel">
        <div class="gr-detail-grid gr-ug-grid">
          <div v-for="(u, i) in data.baseline.ugDetails" :key="i" class="gr-mini-card">
            <div class="gr-mini-top">
              <strong>{{ isEn ? u.themeEn : u.themeZh }}</strong>
              <span class="gr-badge-num">{{ u.avgClearedFloors }} {{ isEn ? 'F' : '层' }} · {{ u.dailyShards }} {{ isEn ? 'shards/d' : '碎片/天' }}</span>
            </div>
            <div class="gr-mon-row">
              <button v-for="m in u.team" :key="m.id" type="button" class="gr-chip-mon" @click="openQuickDex(m.id)">
                <img :src="spriteUrl(m.id)" :alt="m.nameZh" loading="lazy" />
                <span>{{ monDisplayName(m.id, m.nameZh) }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="baselineTab === 'candy'" class="gr-detail-panel">
        <div class="gr-candy-table">
          <div v-for="c in data.baseline.candyDetails" :key="c.type" class="gr-candy-row">
            <span class="gr-candy-type">{{ typeName(c.type) }}</span>
            <span class="gr-candy-flr">{{ c.avgFloors }} {{ isEn ? 'F' : '层' }}</span>
            <span class="gr-candy-xp">{{ formatXp(c.dailyXp) }} XP</span>
            <div class="gr-candy-team">
              <button v-for="m in c.team" :key="m.id" type="button" class="gr-chip-mon sm" @click="openQuickDex(m.id)">
                <img :src="spriteUrl(m.id)" :alt="m.nameZh" loading="lazy" />
                <span>{{ monDisplayName(m.id, m.nameZh) }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="baselineTab === 'bloc'" class="gr-detail-panel">
        <div class="gr-bloc-grid">
          <div v-for="b in data.baseline.blocDetails" :key="b.bossId" class="gr-mini-card">
            <div class="gr-mini-top">
              <button type="button" class="gr-boss-link" @click="openQuickDex(b.bossId)">
                <img :src="spriteUrl(b.bossId)" :alt="b.nameZh" loading="lazy" />
                <strong>{{ monDisplayName(b.bossId, b.nameZh) }}</strong>
              </button>
              <span class="gr-st-pill" :class="b.status">
                {{ isEn ? 'Stage 5 · weekday / weekend' : '第 5 段 · 工作日 / 周末' }} {{ b.weekdayR5Pct }}% / {{ b.weekendR5Pct }}%
              </span>
            </div>
            <div class="gr-mini-meta">
              {{ isEn ? `Cubes ${b.avgCubesPerDay}/d · Rainbow ${b.avgRainbowPerDay}/d` : `单色 ${b.avgCubesPerDay}/天 · 彩虹 ${b.avgRainbowPerDay}/天` }}
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 2. 四轨横向目标顺序流 -->
    <section class="gr-card">
      <div class="gr-flow-head">
        <div>
          <h2 class="gr-title">
            {{ isEn ? 'Training order' : '养成顺序' }}
          </h2>
          <p class="gr-sub">
            {{
              isEn
                ? 'Follow each row from left to right. Open a Taste before feeding matching cubes.'
                : '每条线从左往右看。先用彩虹方块开口味，再喂单色方块。'
            }}
          </p>
        </div>
        <div class="gr-nav-btns">
          <button type="button" class="gr-step-btn" @click="scrollStep(-1)">‹ {{ isEn ? 'Prev' : '前一段' }}</button>
          <button type="button" class="gr-step-btn" @click="scrollStep(1)">{{ isEn ? 'Next' : '下一段' }} ›</button>
        </div>
      </div>

      <!-- 重大质变里程碑快跳 + 跨线选中摘要 -->
      <div class="gr-toolbar">
        <details>
          <summary>{{ isEn ? 'Training and drop assumptions' : '养成和掉落怎么算' }}</summary>
          <p>{{ isEn ? 'Rolling the specified Favorite and Disliked stats together costs 19.2 Rainbow blocks on average. Stop as soon as both match.' : '同时抽中指定的喜欢和嫌弃属性，平均消耗 19.2 颗彩虹方块。两项都对即可停手。' }}</p>
          <p>{{ isEn ? 'The route assumes each rank is trained back to Lv.100 before battle. Weekday flavors are equally weighted; weekend drops count twice per week.' : '模拟按每次进阶后练回 100 级出战。工作日五种口味等权，周末掉落按每周两天加权。' }}</p>
        </details>
        <div v-for="form in openingForms" :key="form" class="gr-trace-bar">
          <strong>{{ isEn ? 'Starting form' : '开局形态' }}</strong>
          <span>{{ monDisplayName(form, '') }}</span>
        </div>
        <h3 id="progress" class="gr-index-title">{{ isEn ? 'Find your progress' : '定位进度' }}</h3>
        <div class="gr-ms-bar" role="group" aria-labelledby="progress">
          <button v-for="point in checkpoints" :key="point.number" type="button" class="gr-ms-pill" :class="{ 'gr-form-pill': point.isForm }" :title="point.isForm ? challengeLabel(point.id) : undefined" @click="jumpToStep(point.node)">
            <span>{{ checkpointLabel(point.number) }}</span>
            <strong>{{ point.isForm ? (isEn ? `Unlock ${monDisplayName(point.id, '')}` : `解锁 ${monDisplayName(point.id, '')}`) : `${monDisplayName(point.id, '')} R5` }}</strong>
          </button>
        </div>

        <div v-if="highlightedMonSummary" class="gr-trace-bar">
          <span class="gr-trace-title">
            {{ isEn ? 'Tracing:' : '当前追踪：' }} <strong>{{ highlightedMonSummary.name }}</strong>
          </span>
          <template v-if="selectedStep">
            <span>{{ stepLabel(selectedStep) }} · {{ formatActionShort(selectedStep) }}</span>
            <span v-for="form in selectedStep.eliteUses" :key="form">{{ challengeLabel(form) }}</span>
          </template>
          <span class="gr-trace-chip">💎 {{ highlightedMonSummary.gemText }}</span>
          <span class="gr-trace-chip">🌈 {{ highlightedMonSummary.openText }}</span>
          <span class="gr-trace-chip">🧊 {{ highlightedMonSummary.cubeText }}</span>
          <button type="button" class="gr-clear-btn" @click="selectedMonId = null">✕ {{ isEn ? 'Clear' : '取消追踪' }}</button>
        </div>
      </div>

      <!-- 横向四轨滚动画布（支持边缘渐隐提示 + 按住拖拽滚动） -->
      <div class="gr-scroll-frame" :class="{ 'fade-left': canScrollLeft, 'fade-right': canScrollRight }">
        <div
          ref="scrollEl"
          class="gr-scroll-shell"
          :class="{ 'is-dragging': isDragging }"
          @scroll="updateScrollHints"
          @mousedown="onTrackPointerDown"
          @mousemove="onTrackPointerMove"
        >
          <div class="gr-grid" :style="{ '--cols': data.grid.totalCols }">
            <!-- 顶部轻量步序刻度 -->
            <div class="gr-sticky-cell gr-corner">
              {{ isEn ? 'Tracks \\ Order →' : '资源线 \\ 先后次序 →' }}
            </div>
            <div
              v-for="c in colMarkers"
              :key="'h_' + c"
              class="gr-col-hd"
              :style="{ gridColumn: c + 1, gridRow: 1 }"
            >
              {{ c === 1 || c % 5 === 0 ? `#${c}` : '·' }}
            </div>

            <!-- 4 条并行轨道 -->
            <template v-for="(tr, rIdx) in trackConfigs" :key="tr.key">
              <div
                class="gr-sticky-cell gr-rail-head"
                :class="'track-' + tr.key"
                :style="{ gridColumn: 1, gridRow: rIdx + 2 }"
              >
                <div class="gr-rail-title">{{ tr.icon }} {{ tr.title }}</div>
                <div class="gr-rail-sub">{{ tr.sub }}</div>
              </div>

              <!-- 轨道底线背景条 -->
              <div
                class="gr-rail-bg"
                :class="'track-' + tr.key"
                :style="{ gridColumn: `2 / ${data.grid.totalCols + 2}`, gridRow: rIdx + 2 }"
              />

              <!-- 各目标卡片 -->
              <div
                v-for="node in tr.nodes"
                :key="node.uid"
                :id="`step-${node.uid}`"
                class="gr-node"
                :class="[
                  'track-' + node.track,
                  {
                    'is-match': activeHighlightId === node.id,
                    'is-dim': activeHighlightId !== null && activeHighlightId !== node.id,
                    'has-ms': node.milestones.length > 0 || node.clears.length > 0,
                    'is-selected': selectedMonId !== null && selectedStep?.uid === node.uid
                  }
                ]"
                :style="{ gridColumn: node.col + 1, gridRow: rIdx + 2 }"
                @mouseenter="hoveredMonId = node.id"
                @mouseleave="hoveredMonId = null"
                role="button" tabindex="0"
                @keydown.enter.self="selectStep(node)" @keydown.space.self.prevent="selectStep(node)"
                @click="onNodeClick(node)"
              >
                <div class="gr-node-top">
                  <span class="gr-seq">{{ node.seq }}</span>
                  <img
                    :src="spriteUrl(node.id)"
                    :alt="node.nameZh"
                    class="gr-sprite"
                    loading="lazy"
                    draggable="false"
                    @click.stop="openQuickDex(node.id)"
                  />
                </div>
                <div class="gr-node-name" :title="monDisplayName(node.id, node.nameZh)">
                  {{ monDisplayName(node.id, node.nameZh) }}
                </div>
                <div class="gr-node-act">{{ formatActionShort(node) }}</div>
                <div class="gr-purposes">
                  <span v-for="mode in node.benefits" :key="mode" class="gr-purpose" :class="`gr-purpose-${mode}`">{{ benefitLabel(mode) }}</span>
                  <span v-if="node.eliteUses.length" class="gr-purpose gr-purpose-elite" :title="node.eliteUses.map(challengeLabel).join(' / ')">{{ isEn ? 'Elite' : '精英挑战' }}</span>
                </div>
                <span v-for="form in node.clears" :key="form" class="gr-ms-tag">{{ checkpointLabel(formNumbers.get(form)!) }}</span>
                <div v-for="ms in node.milestones" :key="ms.bossId" class="gr-ms-tag">
                  {{ checkpointLabel(ms.number) }}
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>
    </section>

    <section class="gr-card">
      <div class="gr-card-head">
        <div>
          <h2 class="gr-title">
            {{ isEn ? 'Dungeon teams after unlocking a form' : '解锁形态后可换用的副本队伍' }}
          </h2>
          <a :href="withBase(localePath('/guide/legendary-route'))">{{ isEn ? 'Acquisition order for other Legendaries →' : '其他传说宝可梦的获取顺序 → 从零神兽' }}</a>
        </div>
      </div>

      <div class="gr-elite-grid">
          <details v-for="entry in growthRouteData.clears.filter(clear => clear.squads.length)" :key="entry.id" class="gr-elite-card">
            <summary>{{ entry.opening ? (isEn ? 'Start' : '开局') : checkpointLabel(entry.number!) }} · {{ monDisplayName(entry.id, '') }}</summary>
            <p v-for="squad in entry.squads" :key="squad.bucket + squad.ids.join(',')">
              <strong>{{ dungeonLabel(squad.bucket) }}</strong><br>
              {{ squad.ids.map((id: number) => monDisplayName(id, '')).join(' / ') }}
            </p>
          </details>
      </div>
      <p v-for="entry in growthRouteData.clears.filter(clear => !clear.squads.length)" :key="entry.id" class="gr-sub">
        {{ monDisplayName(entry.id, '') }} · {{ isEn ? 'No dungeon gain at unlock' : '首通时无副本增益' }}<template v-if="entry.prerequisiteFor"> · {{ isEn ? 'Required for' : '下一形态' }} {{ monDisplayName(entry.prerequisiteFor, '') }}</template>
      </p>
      <p v-if="collectionDrives.length" class="gr-sub">
        {{ isEn ? 'Optional drive collection' : '可选卡带收集' }} · {{ collectionDrives.map(form => monDisplayName(form.id, form.nameZh)).join(' → ') }}
      </p>
    </section>
  </div>
</template>

<style scoped>
.gr-scope {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 16px;
  padding: 12px 16px;
  background: var(--vp-c-brand-soft);
  border: 1px solid color-mix(in srgb, var(--vp-c-brand-1) 24%, transparent);
  border-inline-start: 4px solid var(--vp-c-brand-1);
  border-radius: var(--pc-r-md);
  font-size: var(--pc-fs-md);
}

.gr-wrap {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 12px;
}

.gr-card {
  background: var(--pc-card-bg);
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-lg);
  box-shadow: var(--pc-shadow-xs);
  padding: 18px 20px;
}

.gr-card-head,
.gr-flow-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px 16px;
  flex-wrap: wrap;
}

.gr-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: var(--pc-fs-xl) !important;
  font-weight: 800 !important;
  letter-spacing: -0.015em;
  color: var(--vp-c-text-1);
}

.gr-sub {
  margin: 4px 0 0;
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
  line-height: 1.55;
}

.gr-step-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--pc-surface);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-sm);
  font-weight: 600;
  cursor: pointer;
  box-shadow: var(--pc-shadow-xs);
  transition: border-color 0.16s var(--pc-ease), color 0.16s var(--pc-ease), background-color 0.16s var(--pc-ease);
}

.gr-step-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.gr-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}

@media (max-width: 900px) {
  .gr-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.gr-kpi {
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  box-shadow: var(--pc-shadow-xs);
  padding: 12px 14px;
}

.gr-kpi-lbl {
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  color: var(--pc-muted);
}

.gr-kpi-val {
  font-size: 22px;
  font-weight: 800;
  color: var(--vp-c-text-1);
  margin: 4px 0 3px;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.gr-kpi-note {
  font-size: var(--pc-fs-xs);
  color: var(--vp-c-text-3);
  line-height: 1.4;
}

.gr-detail-panel {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px dashed var(--pc-border);
}

.gr-detail-grid,
.gr-bloc-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 960px) {
  .gr-detail-grid,
  .gr-bloc-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .gr-detail-grid,
  .gr-bloc-grid {
    grid-template-columns: 1fr;
  }
}

.gr-mini-card {
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  padding: 10px 12px;
}

.gr-mini-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  font-size: var(--pc-fs-sm);
}

.gr-badge-num {
  font-size: var(--pc-fs-xs);
  color: var(--vp-c-brand-1);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.gr-mon-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.gr-chip-mon {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px 2px 5px;
  border-radius: var(--pc-r-sm);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.16s var(--pc-ease), color 0.16s var(--pc-ease);
}

.gr-chip-mon:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.gr-chip-mon img {
  width: 22px;
  height: 22px;
  object-fit: contain;
  image-rendering: pixelated;
}

.gr-candy-table {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 900px) {
  .gr-candy-table {
    grid-template-columns: 1fr;
  }
}

.gr-candy-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  flex-wrap: wrap;
}

.gr-candy-type {
  font-weight: 700;
  font-size: var(--pc-fs-sm);
  min-width: 44px;
}

.gr-candy-flr {
  font-weight: 700;
  color: var(--vp-c-brand-1);
  font-size: var(--pc-fs-sm);
  min-width: 52px;
  font-variant-numeric: tabular-nums;
}

.gr-candy-xp {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  min-width: 72px;
  font-variant-numeric: tabular-nums;
}

.gr-candy-team {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.gr-boss-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: none;
  padding: 0;
  color: var(--vp-c-text-1);
  cursor: pointer;
  text-align: left;
  min-width: 0;
}

.gr-boss-link strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gr-boss-link img {
  width: 28px;
  height: 28px;
  object-fit: contain;
  image-rendering: pixelated;
}

.gr-st-pill {
  font-size: var(--pc-fs-xs);
  padding: 2px 8px;
  border-radius: var(--pc-r-pill);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.gr-st-pill.steady {
  background: var(--pc-ok-bg);
  color: var(--pc-ok);
}

.gr-st-pill.partial {
  background: var(--pc-warn-bg);
  color: var(--pc-warn);
}

.gr-st-pill.stuck7,
.gr-st-pill.stuck6 {
  background: var(--vp-c-default-soft);
  color: var(--pc-muted);
}

.gr-mini-meta {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.gr-nav-btns {
  display: flex;
  gap: 6px;
}

.gr-toolbar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.gr-toolbar details {
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
}

.gr-toolbar details summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--vp-c-text-1);
  user-select: none;
}

.gr-ms-bar,
.gr-trace-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  padding: 9px 12px;
  border-radius: var(--pc-r-md);
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  font-size: var(--pc-fs-sm);
}

.gr-index-title {
  margin: 4px 0 0 !important;
  font-size: var(--pc-fs-md) !important;
  font-weight: 700 !important;
  color: var(--vp-c-text-1) !important;
  scroll-margin-top: calc(var(--vp-nav-height) + 48px);
}

.gr-ms-bar .gr-form-pill {
  color: var(--vp-c-brand-1);
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 45%, var(--pc-border));
  background: var(--vp-c-brand-soft);
  text-decoration: none;
}

.gr-ms-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--pc-r-pill);
  border: 1px solid color-mix(in srgb, var(--pc-warn) 42%, var(--pc-border));
  background: var(--pc-warn-bg);
  color: var(--vp-c-text-1);
  font-size: var(--pc-fs-xs);
  cursor: pointer;
  transition: background-color 0.16s var(--pc-ease), transform 0.16s var(--pc-ease);
}

.gr-ms-pill:hover {
  transform: translateY(-1px);
  border-color: var(--pc-warn);
}

.gr-ms-bar .gr-form-pill:hover {
  border-color: var(--vp-c-brand-1);
}

.gr-trace-chip {
  padding: 2px 9px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
  font-size: var(--pc-fs-xs);
}

.gr-clear-btn {
  margin-left: auto;
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-sm);
  padding: 3px 10px;
  font-size: var(--pc-fs-xs);
  font-weight: 600;
  cursor: pointer;
  color: var(--pc-muted);
  transition: border-color 0.16s var(--pc-ease), color 0.16s var(--pc-ease);
}

.gr-clear-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

/* 横向四轨滚动画布：边缘渐隐提示 + 按住拖拽滚动 */
.gr-scroll-frame {
  position: relative;
  margin-top: 12px;
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  background: var(--pc-surface);
  overflow: hidden;
  box-shadow: var(--pc-shadow-xs);
}

.gr-scroll-frame::before,
.gr-scroll-frame::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  width: 36px;
  z-index: 6;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s var(--pc-ease);
}

.gr-scroll-frame::before {
  left: 152px;
  background: linear-gradient(to right, var(--pc-surface), transparent);
}

.gr-scroll-frame::after {
  right: 0;
  background: linear-gradient(to left, var(--pc-surface), transparent);
}

.gr-scroll-frame.fade-left::before {
  opacity: 1;
}

.gr-scroll-frame.fade-right::after {
  opacity: 1;
}

.gr-scroll-shell {
  overflow-x: auto;
  padding-bottom: 6px;
  cursor: grab;
}

.gr-scroll-shell.is-dragging {
  cursor: grabbing;
  user-select: none;
}

.gr-grid {
  display: grid;
  grid-template-columns: 152px repeat(var(--cols), 162px);
  grid-template-rows: 28px repeat(4, minmax(156px, auto));
  column-gap: 10px;
  row-gap: 10px;
  padding: 10px 18px 12px 0;
  width: max-content;
  align-items: stretch;
}

.gr-sticky-cell {
  position: sticky;
  left: 0;
  z-index: 7;
  background: var(--pc-surface);
  border-right: 1px solid var(--pc-border);
  padding: 6px 12px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.gr-corner {
  grid-column: 1;
  grid-row: 1;
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--pc-muted);
}

.gr-col-hd {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.gr-rail-head {
  box-shadow: 4px 0 10px rgba(15, 23, 42, 0.04);
}

.gr-rail-title {
  font-size: var(--pc-fs-sm);
  font-weight: 800;
  color: var(--vp-c-text-1);
}

.gr-rail-sub {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  margin-top: 2px;
  line-height: 1.35;
}

.gr-rail-bg {
  border-radius: var(--pc-r-sm);
  z-index: 0;
  pointer-events: none;
}

.gr-rail-bg.track-gem {
  background: rgba(59, 130, 246, 0.055);
}
.gr-rail-bg.track-rainbow {
  background: rgba(245, 158, 11, 0.065);
}
.gr-rail-bg.track-spicy {
  background: rgba(239, 68, 68, 0.055);
}
.gr-rail-bg.track-dry {
  background: rgba(99, 102, 241, 0.055);
}

.gr-node {
  position: relative;
  scroll-margin-inline-start: 162px;
  scroll-margin-block-start: calc(var(--vp-nav-height) + 48px);
  z-index: 2;
  background: var(--pc-surface);
  border: 1.5px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  padding: 10px 9px 11px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  text-align: center;
  cursor: pointer;
  box-shadow: var(--pc-shadow-xs);
  transition: transform 0.16s var(--pc-ease), box-shadow 0.16s var(--pc-ease), opacity 0.16s var(--pc-ease), border-color 0.16s var(--pc-ease);
}

.gr-node.track-gem {
  border-color: rgba(59, 130, 246, 0.36);
}
.gr-node.track-rainbow {
  border-color: rgba(245, 158, 11, 0.44);
}
.gr-node.track-spicy {
  border-color: rgba(239, 68, 68, 0.36);
}
.gr-node.track-dry {
  border-color: rgba(99, 102, 241, 0.36);
}

.gr-node:hover {
  transform: translateY(-2px);
  box-shadow: var(--pc-shadow-sm);
}

.gr-node.is-match {
  border-width: 2px;
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
  z-index: 3;
}

.gr-node.is-dim {
  opacity: 0.28;
}

.gr-node.has-ms {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--pc-warn) 45%, transparent);
}

.gr-node.is-selected {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 1px;
}

.gr-purposes {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  width: 100%;
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px dashed color-mix(in srgb, var(--pc-border) 80%, transparent);
}

.gr-purpose {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 66px;
  padding: 2px 7px;
  border-radius: var(--pc-r-pill);
  font-size: var(--pc-fs-xs);
  line-height: 1.35;
  font-weight: 600;
  white-space: nowrap;
}

.gr-purpose-ug { color: var(--vp-c-indigo-1); background: var(--vp-c-indigo-soft); }
.gr-purpose-candy { color: var(--pc-purple); background: var(--pc-purple-bg); }
.gr-purpose-bloc { color: var(--pc-ok); background: var(--pc-ok-bg); }
.gr-purpose-elite { color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }

.gr-node-top {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  position: relative;
}

.gr-seq {
  position: absolute;
  left: 1px;
  top: 0;
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--vp-c-text-3);
  font-variant-numeric: tabular-nums;
}

.gr-sprite {
  width: 54px;
  height: 54px;
  padding: 3px;
  border-radius: 50%;
  background: var(--vp-c-bg-soft);
  object-fit: contain;
  image-rendering: pixelated;
}

.gr-node-name {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 5px;
  line-height: 1.3;
}

.gr-node-act {
  margin-top: 5px;
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  padding: 2px 9px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  border: 1px solid var(--pc-border);
  font-variant-numeric: tabular-nums;
}

.gr-ms-tag {
  margin-top: 4px;
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  line-height: 1.3;
  color: var(--pc-warn);
  background: var(--pc-warn-bg);
  border-radius: var(--pc-r-sm);
  padding: 2px 6px;
  max-width: 100%;
  word-break: break-word;
}

.gr-elite-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}

@media (max-width: 900px) {
  .gr-elite-grid {
    grid-template-columns: 1fr;
  }
}

.gr-elite-card {
  scroll-margin-top: calc(var(--vp-nav-height) + 48px);
  background: var(--pc-surface);
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  padding: 12px 14px;
  font-size: var(--pc-fs-sm);
}

.gr-elite-card summary {
  cursor: pointer;
  font-weight: 700;
  color: var(--vp-c-text-1);
  user-select: none;
}
</style>
