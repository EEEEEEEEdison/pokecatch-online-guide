<script setup lang="ts">
import { computed, ref } from 'vue';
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
  forGate: number | null;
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
  const names: Record<string, string[]> = { ug: ['地下碎片','Underground shards'], candy: ['工厂经验','Factory XP'], bloc: ['首领方块','Boss blocks'] };
  return names[mode][Number(isEn.value)];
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

function trGapOrAction(text: string) {
  if (!isEn.value) return text;
  return text.replace(/无口味/g, 'Unopened').replace(/开味/g, 'Open');
}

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
  const ms = hits.flatMap((x) => x.milestones.map((m) => monDisplayName(m.bossId, m.nameZh)));
  return {
    id: mid,
    name: monDisplayName(mid, hits[0].nameZh),
    gemText: gemNodes.length ? gemNodes.map((g) => `${g.fromLabel}→${g.toLabel}`).join(' , ') : isEn.value ? 'Stay R0' : '保持 R0',
    openText: openNode ? (isEn.value ? `Open @ #${openNode.col}` : '已开初始口味') : isEn.value ? 'Unopened' : '暂未开口味',
    cubeText: cubeNodes.length ? `${cubeNodes[0].fromLabel}→${cubeNodes[cubeNodes.length - 1].toLabel}` : '—',
    milestones: ms
  };
});

function selectStep(node: TrackNode) {
  selectedStep.value = node;
  selectedMonId.value = node.id;
}

function jumpToCol(col: number, monId?: number) {
  if (monId) selectedMonId.value = monId;
  selectedStep.value = trackConfigs.value.flatMap(track => track.nodes).find(node => node.id === monId && node.col === col) || null;
  const el = scrollEl.value;
  if (!el) return;
  const colWidth = 114;
  const targetLeft = Math.max(0, (col - 2) * colWidth);
  el.scrollTo({ left: targetLeft, behavior: 'smooth' });
}

function scrollStep(dir: -1 | 1) {
  const el = scrollEl.value;
  if (!el) return;
  el.scrollBy({ left: dir * 560, behavior: 'smooth' });
}

const colMarkers = computed(() => {
  const arr: number[] = [];
  for (let c = 1; c <= data.grid.totalCols; c++) arr.push(c);
  return arr;
});
</script>

<template>
  <div class="gr-wrap">
    <aside class="gr-scope">
      <strong>{{ isEn ? 'All simulations use non-Shiny Pokémon.' : '本路线全程按非异色宝可梦模拟。' }}</strong>
      <a :href="withBase(localePath('/guide/shiny-priority'))">{{ isEn ? 'See the Shiny rankings →' : '查看异色排行榜 →' }}</a>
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
                ? 'Lv.100, non-Shiny, no Taste. The seven Elite forms enter the roster after their first clear.'
                : '满级、非闪、无口味。7 个精英形态在对应挑战首通后加入候选阵容。'
            }}
          </p>
        </div>
        <div class="gr-tabs">
          <button
            v-for="tab in [
              { k: 'none', zh: '收起详单', en: 'Hide Details' },
              { k: 'ug', zh: '地下通道 (12队)', en: 'Underground (12)' },
              { k: 'candy', zh: '糖果工厂 (18关)', en: 'Candy (18)' },
              { k: 'bloc', zh: '方块首领 (16只)', en: 'Bloc Boss (16)' }
            ]"
            :key="tab.k"
            type="button"
            class="gr-tab-btn"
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
          <div class="gr-kpi-note">{{ isEn ? '6 themes · 12 teams (101.4–113.6F)' : '6 大主题 12 队 · 均推 101.4~113.6 层' }}</div>
        </div>
        <div class="gr-kpi">
          <div class="gr-kpi-lbl">{{ isEn ? 'Bloc Weekday Steady Tier 5' : '方块工作日稳拿 5 阶首领' }}</div>
          <div class="gr-kpi-val">{{ data.baseline.blocSteadyR5Count }} / {{ data.baseline.blocTotalCount }}</div>
          <div class="gr-kpi-note">{{ isEn ? `Weekend ${weekendCount}/16 · steady means ≥80% reach R5` : `周末 ${weekendCount}/16 · 稳拿指至少 80% 样本到达 R5` }}</div>
        </div>
        <div class="gr-kpi">
          <div class="gr-kpi-lbl">{{ isEn ? 'Opening Cube / Candy Income' : '开局方碑日均掉落' }}</div>
          <div class="gr-kpi-val">{{ data.baseline.blocAvgDailyCubes }} / {{ data.baseline.blocAvgDailyRainbow }}</div>
          <div class="gr-kpi-note">{{ isEn ? 'Single cubes/d · Mystery candies/d' : '单色方块/天 · 彩虹方块(神秘糖果)/天' }}</div>
        </div>
        <div class="gr-kpi">
          <div class="gr-kpi-lbl">{{ isEn ? 'Candy Factory Avg Daily XP' : '糖果工厂 18 关日均经验' }}</div>
          <div class="gr-kpi-val">{{ formatXp(data.baseline.candyAvgDailyXp) }}</div>
          <div class="gr-kpi-note">{{ isEn ? 'Avg floors 54.1–71.3 across 18 types' : '18 属性关平均推至 54.1~71.3 层' }}</div>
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
                {{ isEn ? 'R5 · weekday / weekend' : '到 R5 · 工作日 / 周末' }} {{ b.weekdayR5Pct }}% / {{ b.weekendR5Pct }}%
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
            {{ isEn ? '4-Track Target Queue (Left-to-Right Order & Dependencies)' : '四线横向养成顺序流（左到右依序推进）' }}
          </h2>
          <p class="gr-sub">
            {{
              isEn
                ? 'Horizontal position encodes order: Spicy/Dry feeding always sits to the right of its Rainbow open step. Click any Pokémon to trace across all tracks.'
                : '不标估算天数与繁琐资源量：同一条线做完当前目标即推进下一个；每只宝可梦的单色喂方块卡片恒排在对应彩虹开口味右侧。点选任意卡片可跨四线追踪同一只宝可梦。'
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
        <div v-for="clear in data.clears.filter((entry: any) => entry.opening)" :key="clear.id" class="gr-trace-bar">
          <strong>{{ isEn ? 'First clear at bare R0' : '裸 R0 即可挑战首通' }}</strong>
          <a :href="`#elite-${clear.id}`">{{ monDisplayName(clear.id, '') }} · {{ clear.wins }}/{{ clear.trials }}</a>
        </div>
        <details>
          <summary>{{ isEn ? 'Training and drop assumptions' : '养成和掉落怎么算' }}</summary>
          <p>{{ isEn ? 'Rolling the specified Favorite and Disliked stats together costs 19.2 Rainbow blocks on average. Stop as soon as both match.' : '同时抽中指定的喜欢和嫌弃属性，平均消耗 19.2 颗彩虹方块。两项都对即可停手。' }}</p>
          <p>{{ isEn ? 'The route assumes each rank is trained back to Lv.100 before battle. Weekday flavors are equally weighted; weekend drops count twice per week.' : '模拟按每次进阶后练回 100 级出战。工作日五种口味等权，周末掉落按每周两天加权。' }}</p>
        </details>
        <div class="gr-ms-bar">
          <span class="gr-bar-lbl">{{ isEn ? 'Tier-5 Milestones:' : '⚡ 等阶 5 解锁节点：' }}</span>
          <button
            v-for="ms in data.grid.milestones"
            :key="ms.uid + ms.bossId"
            type="button"
            class="gr-ms-pill"
            @click="jumpToCol(ms.col, ms.triggerId)"
          >
            <strong>{{ monDisplayName(ms.bossId, ms.bossNameZh) }}</strong>
            <span>← {{ ms.triggerForm ? `${isEn ? 'First clear' : '首通'} · ${monDisplayName(ms.triggerForm, '')}` : `${monDisplayName(ms.triggerId, ms.triggerNameZh)} (${trGapOrAction(ms.triggerAction)})` }}</span>
          </button>
        </div>

        <div v-if="highlightedMonSummary" class="gr-trace-bar">
          <span class="gr-trace-title">
            {{ isEn ? 'Tracing:' : '当前追踪：' }} <strong>{{ highlightedMonSummary.name }}</strong>
          </span>
          <template v-if="selectedStep">
            <span>{{ formatActionShort(selectedStep) }}</span>
            <span v-if="selectedStep.benefits.length">{{ isEn ? 'Improves' : '提升' }} {{ selectedStep.benefits.map(benefitLabel).join(' / ') }}</span>
            <span v-if="selectedStep.forGate">{{ isEn ? 'First-clear build' : '首通前置' }} · {{ monDisplayName(selectedStep.forGate, '') }}</span>
          </template>
          <span class="gr-trace-chip">💎 {{ highlightedMonSummary.gemText }}</span>
          <span class="gr-trace-chip">🌈 {{ highlightedMonSummary.openText }}</span>
          <span class="gr-trace-chip">🧊 {{ highlightedMonSummary.cubeText }}</span>
          <span v-if="highlightedMonSummary.milestones.length" class="gr-trace-chip gold">
            ⚡ {{ highlightedMonSummary.milestones.join('、') }}
          </span>
          <button type="button" class="gr-clear-btn" @click="selectedMonId = null">✕ {{ isEn ? 'Clear' : '取消追踪' }}</button>
        </div>
      </div>

      <!-- 横向四轨滚动画布 -->
      <div ref="scrollEl" class="gr-scroll-shell">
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
              class="gr-node"
              :class="[
                'track-' + node.track,
                {
                  'is-match': activeHighlightId === node.id,
                  'is-dim': activeHighlightId !== null && activeHighlightId !== node.id,
                  'has-ms': node.milestones.length > 0
                }
              ]"
              :style="{ gridColumn: node.col + 1, gridRow: rIdx + 2 }"
              @mouseenter="hoveredMonId = node.id"
              @mouseleave="hoveredMonId = null"
              role="button" tabindex="0"
              @keydown.enter.self="selectStep(node)" @keydown.space.self.prevent="selectStep(node)"
              @click="selectStep(node)"
            >
              <div class="gr-node-top">
                <span class="gr-seq">{{ node.seq }}</span>
                <img
                  :src="spriteUrl(node.id)"
                  :alt="node.nameZh"
                  class="gr-sprite"
                  loading="lazy"
                  @click.stop="openQuickDex(node.id)"
                />
              </div>
              <div class="gr-node-name" :title="monDisplayName(node.id, node.nameZh)">
                {{ monDisplayName(node.id, node.nameZh) }}
              </div>
              <div class="gr-node-act">{{ formatActionShort(node) }}</div>
              <a v-for="form in node.clears" :key="form" :href="`#elite-${form}`" @click.stop>{{ isEn ? 'First clear' : '首通' }} · {{ monDisplayName(form, '') }}</a>
              <div v-for="ms in node.milestones" :key="ms.bossId" class="gr-ms-tag">
                ⚡ {{ isEn ? 'Tier 5:' : '稳5阶:' }} {{ monDisplayName(ms.bossId, ms.nameZh) }}
              </div>
            </div>
          </template>
        </div>
      </div>
    </section>

    <!-- 3. 7 大精英限定形态临门冲刺缺口 -->
    <section class="gr-card">
      <div class="gr-card-head">
        <div>
          <h2 class="gr-title">
            {{ isEn ? 'Elite-Gated Legendary Forms: Unlock Readiness After Track Completion' : '后续目标：7 个精英解锁限定形态前置进度总览' }}
          </h2>
          <p class="gr-sub">
            {{
              isEn
                ? 'Each squad exceeded 1% single-attempt wins in 200 verification battles. Retry while the zone is open. Higher Genesect tiers require the preceding tier.'
                : '以下非闪配置均在 200 场复验中取得超过 1% 的单次胜率。区域开放期间可重试。盖诺赛克特卡带需依次首通前一阶。'
            }}
          </p>
        </div>
      </div>

      <div class="gr-elite-grid">
        <div v-for="e in data.eliteSprints" :key="e.id" :id="`elite-${e.id}`" class="gr-elite-card">
          <div class="gr-elite-head">
            <button type="button" class="gr-boss-link" @click="openQuickDex(e.id)">
              <img :src="spriteUrl(e.id)" :alt="e.nameZh" loading="lazy" />
              <div>
                <strong>{{ monDisplayName(e.id, e.nameZh) }}</strong>
                <div class="gr-elite-boss">{{ isEn ? e.bossEn : e.bossZh }} · {{ e.wins }}/{{ e.trials }} ({{ e.winRate }}%)</div>
              </div>
            </button>
            <span class="gr-ready-cnt">{{ e.unlocked ? (isEn ? 'On route' : '路线已首通') : `${e.readyCount}/${e.totalMembers} ${isEn ? 'ready' : '达标'}` }}</span>
          </div>
          <details v-if="e.squads.length">
            <summary>{{ isEn ? 'Dungeon teams after this clear' : '首通后可换用的副本队伍' }}</summary>
            <p v-for="squad in e.squads" :key="squad.bucket + squad.ids.join(',')">
              <strong>{{ dungeonLabel(squad.bucket) }}</strong><br>
              {{ squad.ids.map((id: number) => monDisplayName(id, '')).join(' / ') }}
            </p>
          </details>
          <div class="gr-elite-members">
            <div v-for="m in e.members" :key="m.id" class="gr-el-mem" :class="{ ready: m.ready }">
              <button type="button" class="gr-mem-btn" @click="openQuickDex(m.id)">
                <img :src="spriteUrl(m.id)" :alt="m.nameZh" loading="lazy" />
                <span>{{ monDisplayName(m.id, m.nameZh) }}</span>
              </button>
              <span>R{{ m.reqRank }} · {{ trGapOrAction(m.reqTastePct) }}</span>
              <span v-if="m.ready" class="gr-mem-ok">✓ {{ isEn ? 'Ready' : '已达标' }}</span>
              <span v-else class="gr-mem-gap">{{ isEn ? 'Need:' : '差:' }} {{ trGapOrAction(m.missingText) }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.gr-scope {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
  padding: 12px 16px;
  background: var(--vp-c-brand-soft);
  border-inline-start: 4px solid var(--vp-c-brand-1);
  border-radius: 6px;
}

.gr-wrap {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin-top: 12px;
}

.gr-card {
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  padding: 18px;
}

.gr-card-head,
.gr-flow-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.gr-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.gr-sub {
  margin: 4px 0 0;
  font-size: 0.85rem;
  color: var(--vp-c-text-2);
  line-height: 1.5;
}

.gr-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.gr-tab-btn,
.gr-step-btn {
  padding: 5px 11px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.gr-tab-btn:hover,
.gr-step-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-text-1);
}

.gr-tab-btn.active {
  background: var(--vp-c-brand-soft);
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
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  padding: 12px 14px;
}

.gr-kpi-lbl {
  font-size: 0.78rem;
  color: var(--vp-c-text-2);
}

.gr-kpi-val {
  font-size: 1.3rem;
  font-weight: 800;
  color: var(--vp-c-text-1);
  margin: 4px 0 2px;
}

.gr-kpi-note {
  font-size: 0.75rem;
  color: var(--vp-c-text-3);
}

.gr-detail-panel {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px dashed var(--vp-c-divider);
}

.gr-detail-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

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

.gr-mini-card {
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  padding: 9px 10px;
}

.gr-mini-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  font-size: 0.82rem;
}

.gr-badge-num {
  font-size: 0.75rem;
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.gr-mon-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.gr-chip-mon {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 0.74rem;
  cursor: pointer;
}

.gr-chip-mon img {
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.gr-chip-mon.sm span {
  font-size: 0.72rem;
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
  padding: 6px 10px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  flex-wrap: wrap;
}

.gr-candy-type {
  font-weight: 700;
  font-size: 0.8rem;
  min-width: 44px;
}

.gr-candy-flr {
  font-weight: 700;
  color: var(--vp-c-brand-1);
  font-size: 0.8rem;
  min-width: 52px;
}

.gr-candy-xp {
  font-size: 0.76rem;
  color: var(--vp-c-text-2);
  min-width: 68px;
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
  width: 26px;
  height: 26px;
  object-fit: contain;
}

.gr-st-pill {
  font-size: 0.72rem;
  padding: 2px 6px;
  border-radius: 99px;
  font-weight: 600;
}

.gr-st-pill.steady {
  background: rgba(16, 185, 129, 0.16);
  color: #059669;
}

.gr-st-pill.partial {
  background: rgba(245, 158, 11, 0.18);
  color: #d97706;
}

.gr-st-pill.stuck7,
.gr-st-pill.stuck6 {
  background: rgba(148, 163, 184, 0.18);
  color: var(--vp-c-text-2);
}

.gr-mini-meta {
  font-size: 0.74rem;
  color: var(--vp-c-text-2);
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

.gr-ms-bar,
.gr-trace-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  font-size: 0.8rem;
}

.gr-bar-lbl {
  font-weight: 700;
  color: var(--vp-c-text-2);
}

.gr-ms-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 99px;
  border: 1px solid rgba(245, 158, 11, 0.45);
  background: rgba(245, 158, 11, 0.12);
  color: var(--vp-c-text-1);
  font-size: 0.76rem;
  cursor: pointer;
}

.gr-ms-pill:hover {
  background: rgba(245, 158, 11, 0.24);
}

.gr-trace-chip {
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  font-size: 0.76rem;
}

.gr-trace-chip.gold {
  border-color: rgba(245, 158, 11, 0.5);
  background: rgba(245, 158, 11, 0.14);
}

.gr-clear-btn {
  margin-left: auto;
  background: none;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 0.74rem;
  cursor: pointer;
  color: var(--vp-c-text-2);
}

/* 横向四轨滚动画布 */
.gr-scroll-shell {
  margin-top: 12px;
  overflow-x: auto;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg);
  padding-bottom: 6px;
}

.gr-grid {
  display: grid;
  grid-template-columns: 142px repeat(var(--cols), 108px);
  grid-template-rows: 26px repeat(4, minmax(112px, auto));
  column-gap: 6px;
  row-gap: 8px;
  padding: 8px 12px 10px 0;
  width: max-content;
  align-items: stretch;
}

.gr-sticky-cell {
  position: sticky;
  left: 0;
  z-index: 5;
  background: var(--vp-c-bg);
  border-right: 1px solid var(--vp-c-divider);
  padding: 6px 10px;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.gr-corner {
  grid-column: 1;
  grid-row: 1;
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--vp-c-text-3);
}

.gr-col-hd {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--vp-c-text-3);
}

.gr-rail-head {
  box-shadow: 4px 0 10px rgba(0, 0, 0, 0.04);
}

.gr-rail-title {
  font-size: 0.84rem;
  font-weight: 800;
  color: var(--vp-c-text-1);
}

.gr-rail-sub {
  font-size: 0.72rem;
  color: var(--vp-c-text-2);
  margin-top: 2px;
}

.gr-rail-bg {
  border-radius: 8px;
  z-index: 0;
  pointer-events: none;
}

.gr-rail-bg.track-gem {
  background: rgba(59, 130, 246, 0.05);
}
.gr-rail-bg.track-rainbow {
  background: rgba(245, 158, 11, 0.06);
}
.gr-rail-bg.track-spicy {
  background: rgba(239, 68, 68, 0.05);
}
.gr-rail-bg.track-dry {
  background: rgba(99, 102, 241, 0.05);
}

.gr-node {
  position: relative;
  z-index: 2;
  background: var(--vp-c-bg-soft);
  border: 1.5px solid var(--vp-c-divider);
  border-radius: 9px;
  padding: 6px 6px 7px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease, border-color 0.15s ease;
}

.gr-node.track-gem {
  border-color: rgba(59, 130, 246, 0.38);
}
.gr-node.track-rainbow {
  border-color: rgba(245, 158, 11, 0.45);
}
.gr-node.track-spicy {
  border-color: rgba(239, 68, 68, 0.38);
}
.gr-node.track-dry {
  border-color: rgba(99, 102, 241, 0.38);
}

.gr-node:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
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
  box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.45);
}

.gr-node-top {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  position: relative;
}

.gr-seq {
  position: absolute;
  left: 0;
  top: 0;
  font-size: 0.66rem;
  font-weight: 700;
  color: var(--vp-c-text-3);
}

.gr-sprite {
  width: 40px;
  height: 40px;
  object-fit: contain;
}

.gr-node-name {
  font-size: 0.74rem;
  font-weight: 700;
  color: var(--vp-c-text-1);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 2px;
}

.gr-node-act {
  margin-top: 3px;
  font-size: 0.69rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  border: 1px solid var(--vp-c-divider);
}

.gr-ms-tag {
  margin-top: 4px;
  font-size: 0.65rem;
  font-weight: 700;
  line-height: 1.22;
  color: #b45309;
  background: rgba(245, 158, 11, 0.2);
  border-radius: 4px;
  padding: 2px 5px;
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
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  padding: 12px;
}

.gr-elite-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.gr-elite-boss {
  font-size: 0.75rem;
  color: var(--vp-c-text-2);
}

.gr-ready-cnt {
  font-size: 0.78rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 99px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.gr-elite-members {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.gr-el-mem {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 0.74rem;
  min-width: 0;
}

.gr-el-mem.ready {
  border-color: rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.08);
}

.gr-mem-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  color: var(--vp-c-text-1);
  font-weight: 600;
  max-width: 100%;
}

.gr-mem-btn span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gr-mem-btn img {
  width: 20px;
  height: 20px;
  object-fit: contain;
  flex-shrink: 0;
}

.gr-mem-ok {
  color: #059669;
  font-weight: 700;
  font-size: 0.71rem;
  white-space: nowrap;
}

.gr-mem-gap {
  color: var(--vp-c-text-2);
  font-size: 0.7rem;
  line-height: 1.25;
  word-break: break-word;
}
</style>
