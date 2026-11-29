<script setup lang="ts">
import { computed, ref } from 'vue';
import casinoData from '../../data/casino.json';
import { casinoTab } from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';

const activeTab = casinoTab;

// 预算速算器（单位：万金币）
const budgetWan = ref<number>(500);
const prizeFilter = ref<'all' | 'exclusive' | 'achieve' | 'wild'>('all');

const BUDGET_PRESETS = [
  { label: '50 万', wan: 50 },
  { label: '100 万', wan: 100 },
  { label: '500 万', wan: 500 },
  { label: '2,000 万', wan: 2000 },
  { label: '5,000 万', wan: 5000 },
  { label: '1.5 亿', wan: 15000 }
];

const TARGET_COIN_PRESETS = [
  { label: '多边兽 (600 币)', coins: 600 },
  { label: '玉虹全兑成就 (1,372 币)', coins: 1372 },
  { label: '3 只独占全换 (6,400 币)', coins: 6400 },
  { label: '弹珠机 1 阶闪光 (25,000 币)', coins: 25000 }
];

const MULTS = [1, 5, 10, 50, 100, 250] as const;
const SPEED_MAP: Record<number, number> = { 1: 1, 5: 1.5, 10: 2, 50: 3, 100: 4, 250: 5 };

const calcResult = computed(() => {
  const wan = Math.max(1, Number(budgetWan.value) || 0);
  const gold = wan * 10000;
  // 按「至少能转 200 次吃满 7-7-7 / BAR 大奖期望」选最高可用倍率
  let recMult = 1;
  for (const m of MULTS) {
    if (Math.floor(gold / (2500 * m)) >= 200) recMult = m;
  }
  const spins = Math.floor(gold / (2500 * recMult));
  const estCoins = Math.round((gold / 2500) * casinoData.slots.evCoinsPerSpin1x);
  const speed = SPEED_MAP[recMult] || 1;
  const skipNote = recMult >= 10 ? '自动跳过皮卡丘演出' : '保留基础演出（可连点跳过）';
  return { gold, recMult, spins, estCoins, speed, skipNote };
});

function setBudgetByTargetCoins(coins: number) {
  budgetWan.value = Math.max(1, Math.ceil((coins * casinoData.slots.goldPerCoin) / 10000));
}

function fmtGold(n: number) {
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(2)} 亿`;
  if (n >= 10_000) return `${Math.round(n / 10_000).toLocaleString()} 万`;
  return n.toLocaleString();
}

function shinySpriteUrl(id: number) {
  return `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/shiny/${id}.png`;
}

const filteredCasinos = computed(() => {
  return casinoData.casinos
    .map((c) => {
      const prizes = c.prizes.filter((p) => {
        if (prizeFilter.value === 'all') return true;
        if (prizeFilter.value === 'exclusive') return p.tag === 'exclusive' || p.tag === 'seasonal';
        if (prizeFilter.value === 'achieve') return c.hasAchievement;
        return p.tag === 'wild' || p.tag === 'achieve';
      });
      return { ...c, prizes };
    })
    .filter((c) => c.prizes.length > 0);
});

const GOLDEN_RULES = [
  {
    title: '全倍率期望完全相等',
    desc: `单注 2,500 ₽、默认全开 5 线。×1 到 ×250 长期单价均为 ${casinoData.slots.goldPerCoin.toLocaleString()} ₽/币（每 100 万 ≈ ${casinoData.slots.coinsPer1MGold} 币），无隐藏爆率差异。`
  },
  {
    title: '预算至少切够 200 转',
    desc: '7-7-7（1/400）与 BAR（1/200）贡献 38.1% 总代币。小预算强开高倍会因转数太少吃不到大奖，中位数血亏。'
  },
  {
    title: '够钱优先选 ≥×10 档',
    desc: '×10 起动画提速 2×~5× 并自动跳过皮卡丘演出；预算 ≥1.5 亿开 ×250，单位时间产币速度是 ×1 的 1,250 倍。'
  },
  {
    title: '弹珠机绝不产代币',
    desc: '弹珠机只消耗代币（5 币/球）永不返币。缺代币只能转老虎机（开自动，或旋转中再点按钮秒跳停轮）。'
  }
];
</script>

<template>
  <div class="casino-wrap">
    <!-- 移动端板块切换（桌面端由顶栏切换） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" aria-label="游戏城板块切换" style="margin-bottom: 12px;">
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'slots'"
        class="pc-tab"
        :class="{ active: activeTab === 'slots' }"
        @click="activeTab = 'slots'"
      >
        老虎机省钱
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'prizes'"
        class="pc-tab"
        :class="{ active: activeTab === 'prizes' }"
        @click="activeTab = 'prizes'"
      >
        5 区奖品避坑
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'pachi'"
        class="pc-tab"
        :class="{ active: activeTab === 'pachi' }"
        @click="activeTab = 'pachi'"
      >
        弹珠机保底
      </button>
    </div>

    <!-- Tab 1：老虎机省钱攻略 -->
    <template v-if="activeTab === 'slots'">
      <!-- 交互式预算→最优倍率速算器 -->
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>预算 → 最优倍率速算器</span>
          <span class="pc-meta">精确期望：{{ casinoData.slots.goldPerCoin.toLocaleString() }} ₽ / 代币 · 100 万 ≈ {{ casinoData.slots.coinsPer1MGold }} 币</span>
        </div>

        <div class="calc-box">
          <div class="calc-input-col">
            <div class="calc-field">
              <label class="calc-label" for="casino-budget-input">当前准备投入的金币（万 ₽）</label>
              <div class="calc-input-row">
                <input
                  id="casino-budget-input"
                  v-model.number="budgetWan"
                  type="number"
                  min="1"
                  max="500000"
                  step="50"
                  class="pc-input calc-num-input"
                />
                <span class="pc-meta">万 ₽（= {{ fmtGold(calcResult.gold) }} ₽）</span>
              </div>
            </div>

            <div class="calc-presets">
              <span class="pc-meta">快捷预算：</span>
              <button
                v-for="p in BUDGET_PRESETS"
                :key="p.wan"
                type="button"
                class="pc-chip"
                :class="{ active: budgetWan === p.wan }"
                @click="budgetWan = p.wan"
              >
                {{ p.label }}
              </button>
            </div>

            <div class="calc-presets">
              <span class="pc-meta">按目标反推：</span>
              <button
                v-for="t in TARGET_COIN_PRESETS"
                :key="t.coins"
                type="button"
                class="pc-chip"
                @click="setBudgetByTargetCoins(t.coins)"
              >
                {{ t.label }}
              </button>
            </div>
          </div>

          <div class="calc-result-grid">
            <div class="calc-kpi primary">
              <span class="ck-lbl">推荐最稳倍率</span>
              <strong class="ck-val">×{{ calcResult.recMult }}</strong>
              <span class="ck-sub">单转 {{ fmtGold(2500 * calcResult.recMult) }} ₽</span>
            </div>
            <div class="calc-kpi">
              <span class="ck-lbl">可转次数 / 速度</span>
              <strong class="ck-val">{{ calcResult.spins.toLocaleString() }} 转</strong>
              <span class="ck-sub">{{ calcResult.speed }}× 动画 · {{ calcResult.skipNote }}</span>
            </div>
            <div class="calc-kpi">
              <span class="ck-lbl">预计到手代币</span>
              <strong class="ck-val ok">≈ {{ calcResult.estCoins.toLocaleString() }} 币</strong>
              <span class="ck-sub">{{ calcResult.spins >= 200 ? '转数充足，方差低不易亏' : '转数不足 200，建议多攒钱再转' }}</span>
            </div>
          </div>
        </div>

        <div class="rules-grid">
          <div v-for="r in GOLDEN_RULES" :key="r.title" class="rule-card">
            <strong class="rule-title">{{ r.title }}</strong>
            <span class="rule-desc">{{ r.desc }}</span>
          </div>
        </div>
      </div>

      <!-- 100 万金币预算各倍率实测对比表 -->
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>为什么小预算不能开高倍？（100 万金币预算 20,000 次模拟实测）</span>
          <span class="pc-meta">同样花 100 万，中位数到手从 892 币跌至 0 币</span>
        </div>

        <div class="pc-table-wrap">
          <table class="pc-table casino-table">
            <thead>
              <tr>
                <th>倍率</th>
                <th>单转花费</th>
                <th>100 万可转</th>
                <th>动画速度</th>
                <th>期望均值</th>
                <th>实际中位数 (P50)</th>
                <th>保底 (P10)</th>
                <th>颗粒无收率</th>
                <th>建议起手金币</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in casinoData.slots.budgetComparison" :key="row.mult">
                <td><strong>×{{ row.mult }}</strong></td>
                <td class="pc-num">{{ fmtGold(row.betGold) }} ₽</td>
                <td class="pc-num">{{ row.spinsPer1M }} 转</td>
                <td class="pc-num">{{ row.speedMult }}×{{ row.skipIntro ? '（跳演出）' : '' }}</td>
                <td class="pc-num">{{ row.avgCoins }} 币</td>
                <td class="pc-num">
                  <strong :class="row.p50Coins >= 700 ? 'text-ok' : row.p50Coins < 400 ? 'text-danger' : ''">
                    {{ row.p50Coins }} 币
                  </strong>
                </td>
                <td class="pc-num">{{ row.p10Coins }} 币</td>
                <td class="pc-num">
                  <span
                    class="pc-badge"
                    :class="row.zeroPct === 0 ? 'pc-badge-ok' : row.zeroPct < 5 ? 'pc-badge-warn' : 'pc-badge-danger'"
                  >
                    {{ row.zeroPct }}%
                  </span>
                </td>
                <td class="pc-num">≥ {{ fmtGold(row.safeBudgetWan * 10000) }} ₽</td>
              </tr>
            </tbody>
          </table>
        </div>

        <details class="pc-details" style="margin-top: 12px;">
          <summary>老虎机全 8,000 种组合中奖期望明细（单转中奖率 {{ casinoData.slots.hitRatePct }}%）</summary>
          <div class="pc-table-wrap">
            <table class="pc-table">
              <thead>
                <tr>
                  <th>中奖图案</th>
                  <th>1 倍赔付</th>
                  <th>单转触发期望概率</th>
                  <th>单转贡献代币</th>
                  <th>占总产出比例</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in casinoData.slots.symbolBreakdown" :key="s.key">
                  <td><strong>{{ s.label }}</strong></td>
                  <td class="pc-num">{{ s.pay }} 币</td>
                  <td class="pc-num">{{ s.probPct }}%</td>
                  <td class="pc-num">{{ s.evContrib }}</td>
                  <td class="pc-num">
                    <span class="pc-badge" :class="s.sharePct >= 14 ? 'pc-badge-warn' : 'pc-badge-neutral'">
                      {{ s.sharePct }}%
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </template>

    <!-- Tab 2：5 区奖品避坑省钱表 -->
    <template v-else-if="activeTab === 'prizes'">
      <div class="pc-panel">
        <div class="prize-summary-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">仅换 3 只真独占（最省钱）</div>
            <div class="pc-kpi-val ok">{{ casinoData.prizesSummary.totalExclusiveCoins.toLocaleString() }} 币</div>
            <div class="pc-meta">约 {{ fmtGold(casinoData.prizesSummary.totalExclusiveEstGold) }} ₽（立省超 1,800 万）</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">两项全兑成就预算</div>
            <div class="pc-kpi-val">
              玉虹 {{ casinoData.prizesSummary.kantoAchieveCoins.toLocaleString() }} · 雷文 {{ casinoData.prizesSummary.unovaAchieveCoins.toLocaleString() }}
            </div>
            <div class="pc-meta">仅关都玉虹与合众雷文含全兑换成就</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">5 区 28 只全换总计</div>
            <div class="pc-kpi-val">{{ casinoData.prizesSummary.totalAllCoins.toLocaleString() }} 币</div>
            <div class="pc-meta">约 {{ fmtGold(casinoData.prizesSummary.totalAllEstGold) }} ₽（大部分野外可白抓）</div>
          </div>
        </div>

        <div class="prize-filter-bar">
          <div class="pc-seg" role="group" aria-label="按兑换建议筛选">
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: prizeFilter === 'all' }"
              @click="prizeFilter = 'all'"
            >
              全部 {{ casinoData.prizesSummary.totalCount }} 只
            </button>
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: prizeFilter === 'exclusive' }"
              @click="prizeFilter = 'exclusive'"
            >
              独占 / 仅限定季
            </button>
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: prizeFilter === 'achieve' }"
              @click="prizeFilter = 'achieve'"
            >
              含全兑成就游戏城
            </button>
            <button
              type="button"
              class="pc-seg-btn"
              :class="{ active: prizeFilter === 'wild' }"
              @click="prizeFilter = 'wild'"
            >
              可野外/剧情白嫖
            </button>
          </div>
        </div>

        <div class="casinos-stack">
          <div v-for="c in filteredCasinos" :key="c.region" class="casino-region-box">
            <div class="cr-head">
              <div class="cr-title-row">
                <strong>{{ c.regionZh }} · {{ c.nameZh }}</strong>
                <span class="pc-tag">需 {{ c.badgeZh }}</span>
                <span v-if="c.hasAchievement" class="pc-badge pc-badge-purple">含全兑成就</span>
              </div>
              <span class="pc-meta">
                全换 {{ c.totalCoins.toLocaleString() }} 币（约 {{ fmtGold(c.totalEstGold) }} ₽）
              </span>
            </div>

            <div class="pc-table-wrap">
              <table class="pc-table">
                <thead>
                  <tr>
                    <th>宝可梦</th>
                    <th>所需代币</th>
                    <th>期望金币</th>
                    <th>兑换建议</th>
                    <th>替代白嫖途径（野生 / 剧情）</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="p in c.prizes" :key="`${c.region}-${p.id}`">
                    <td>
                      <PokemonSlot
                        :id="p.id"
                        :name="p.nameZh"
                        :sub-text="`Lv.${p.level}`"
                        variant="inline"
                      />
                    </td>
                    <td class="pc-num"><strong>{{ p.price.toLocaleString() }}</strong></td>
                    <td class="pc-num">{{ fmtGold(p.estGold) }} ₽</td>
                    <td>
                      <span
                        class="pc-badge"
                        :class="
                          p.tag === 'exclusive'
                            ? 'pc-badge-danger'
                            : p.tag === 'seasonal'
                              ? 'pc-badge-warn'
                              : p.tag === 'achieve'
                                ? 'pc-badge-purple'
                                : 'pc-badge-ok'
                        "
                      >
                        {{ p.tagLabel }}
                      </span>
                    </td>
                    <td class="alt-src-cell">
                      <template v-if="p.altSources.length">
                        {{ p.altSources.join('；') }}
                      </template>
                      <span v-else class="pc-meta">无野生或剧情获取，仅游戏城可得</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Tab 3：弹珠机与闪光保底 -->
    <template v-else>
      <div class="pc-panel">
        <div class="pachi-alert">
          <strong>重要避坑：弹珠机只消耗代币（固定 5 代币/球），永远不返还代币。</strong>
          <span>{{ casinoData.pachinko.unlockNote }}；各倍率单价完全相同，直接选 <code>×100</code>（发射间隔仅 20ms）最省时间。</span>
        </div>

        <div class="pc-section-title" style="margin: 14px 0 12px;">
          <span>累积投币 100% 必出闪光保底（4 阶）</span>
          <span class="pc-meta">满额自动发放到队伍/PC，进度跨地区保留</span>
        </div>

        <div class="pity-grid">
          <div v-for="(s, idx) in casinoData.pachinko.shinyPity" :key="s.id" class="pity-card">
            <div class="pity-top">
              <span class="pc-badge pc-badge-purple">第 {{ idx + 1 }} 阶保底</span>
              <span class="pc-meta">{{ s.unlock }}</span>
            </div>
            <div class="pity-main">
              <img :src="shinySpriteUrl(s.id)" :alt="`${s.nameZh} 闪光`" width="64" height="64" class="pity-sprite" loading="lazy" />
              <div class="pity-info">
                <strong class="pity-name">{{ s.nameZh }} ✨</strong>
                <div class="pity-cost">{{ s.at.toLocaleString() }} 代币</div>
                <div class="pc-meta">约 {{ fmtGold(s.estGold) }} ₽（{{ (s.at / 5).toLocaleString() }} 颗弹珠）</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>弹珠机底袋与三入洞掉落表</span>
          <span class="pc-meta">左右碰撞靶攒满另赠经验糖果（S / M / XL / 特大轮换）</span>
        </div>

        <div class="pachi-pockets-row">
          <div class="pocket-chip">
            <strong>左右金钱袋</strong>
            <span>每球返还 {{ casinoData.pachinko.sidePocketGold }} ₽</span>
          </div>
          <div class="pocket-chip rare">
            <strong>正中稀有袋</strong>
            <span>必得 {{ casinoData.pachinko.centerPocketReward }}</span>
          </div>
          <div class="pocket-chip">
            <strong>失误袋</strong>
            <span>无奖励</span>
          </div>
        </div>

        <div class="pc-table-wrap" style="margin-top: 12px;">
          <table class="pc-table">
            <thead>
              <tr>
                <th>入洞奖励档位</th>
                <th>掉落道具与精确权重</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="d in casinoData.pachinko.holeDrops" :key="d.tier">
                <td style="white-space: nowrap;"><strong>{{ d.tier }}</strong></td>
                <td>{{ d.items }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.calc-box {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.2fr);
  gap: 16px;
  padding: 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

@media (max-width: 960px) {
  .calc-box {
    grid-template-columns: 1fr;
  }
}

.calc-input-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.calc-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.calc-label {
  font-size: var(--pc-fs-sm);
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.calc-input-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.calc-num-input {
  width: 150px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.calc-presets {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.calc-result-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 600px) {
  .calc-result-grid {
    grid-template-columns: 1fr;
  }
}

.calc-kpi {
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--pc-border);
  display: flex;
  flex-direction: column;
  gap: 4px;
  justify-content: center;
}

.calc-kpi.primary {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.ck-lbl {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-weight: 600;
}

.ck-val {
  font-size: var(--pc-fs-xl);
  font-weight: 800;
  color: var(--vp-c-text-1);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.calc-kpi.primary .ck-val {
  color: var(--vp-c-brand-1);
}

.ck-val.ok {
  color: var(--pc-ok);
}

.ck-sub {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.4;
}

.rules-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

@media (max-width: 1080px) {
  .rules-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .rules-grid {
    grid-template-columns: 1fr;
  }
}

.rule-card {
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rule-title {
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
}

.rule-desc {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.55;
}

.casino-table {
  min-width: 780px;
}

.text-ok {
  color: var(--pc-ok);
}

.text-danger {
  color: var(--pc-danger);
}

.prize-summary-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

@media (max-width: 820px) {
  .prize-summary-row {
    grid-template-columns: 1fr;
  }
}

.prize-filter-bar {
  margin-bottom: 14px;
}

.casinos-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.casino-region-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cr-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.cr-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: var(--pc-fs-md);
}

.alt-src-cell {
  font-size: var(--pc-fs-xs);
  color: var(--vp-c-text-2);
  line-height: 1.5;
}

.pachi-alert {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-warn);
  background: var(--pc-warn-bg);
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
  line-height: 1.5;
}

.pity-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 1080px) {
  .pity-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .pity-grid {
    grid-template-columns: 1fr;
  }
}

.pity-card {
  padding: 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pity-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}

.pity-main {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pity-sprite {
  width: 60px;
  height: 60px;
  object-fit: contain;
  image-rendering: pixelated;
  background: var(--vp-c-bg-soft);
  border-radius: var(--pc-r-md);
  flex-shrink: 0;
}

.pity-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.pity-name {
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
}

.pity-cost {
  font-size: var(--pc-fs-lg);
  font-weight: 800;
  color: var(--vp-c-brand-1);
  font-variant-numeric: tabular-nums;
}

.pachi-pockets-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 640px) {
  .pachi-pockets-row {
    grid-template-columns: 1fr;
  }
}

.pocket-chip {
  padding: 10px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: var(--pc-fs-sm);
}

.pocket-chip.rare {
  border-color: var(--pc-ok);
  background: var(--pc-ok-bg);
}
</style>
