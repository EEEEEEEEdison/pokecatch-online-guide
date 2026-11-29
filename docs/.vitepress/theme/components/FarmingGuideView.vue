<script setup lang="ts">
import { computed } from 'vue';
import farmingData from '../../data/farming.json';
import { farmingTab } from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';

const activeTab = farmingTab;

const SHORT_TIPS = [
  { title: '关闭自动捕捉', desc: '全图鉴后关闭可省去重复捕获耗时' },
  { title: '双树果叠加', desc: '兰萨果金币 ×1.25 + 凰梨果经验 ×1.25（上限 8h）' },
  { title: '升级位设伙伴', desc: '板凳位设伙伴仍享 ×1.3 经验并定期送糖' },
  { title: '防离线溢出', desc: '离线单次最多升 12 级，低级建议在线带' },
  { title: '每日额外收益', desc: '糖果工厂（25 神奇糖上限）+ 地下通道远征' }
];

interface ExpSpotCard {
  id: string;
  featured: boolean;
  tag: string;
  map: string;
  carryIds: number[];
  carryNames: string[];
  traineeCount: number;
  expMain: string;
  expSub: string;
  goldMain: string;
  goldSub: string;
  offlineText: string;
  stable: boolean;
}

function shortCarryName(name: string) {
  return name
    .replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1')
    .replace(/^超梦[（(]或阿尔宙斯[）)]$/, '超梦/创世神');
}

const ROLE_TAG: Record<string, string> = {
  'giant-chasm': '综合首推',
  'opelucid-2x4': '兼顾刷金币',
  'opelucid-1x5': '极限带 5 只',
  'unova-league': '纯冲经验最快'
};

const expCards = computed<ExpSpotCard[]>(() =>
  farmingData.endgameXCarryY.map((row) => {
    // 拆分「在线直钱 / 含卖」为干净单值
    const moneyParts = row.onlineMoney.split('/').map((s) => s.trim().replace(/\s+/g, ''));
    const directGold = moneyParts[0] || '';
    const sellGold = moneyParts[1] || directGold;

    // 拆分「单只经验（附加括号）」为主值 + 副说明
    const xpMatch = row.onlineXpPerY.match(/^([^（(]+)(?:[（(]([^）)]+)[）)])?/);
    const expMain = (xpMatch?.[1] || row.onlineXpPerY).trim().replace(/\s+/g, '');
    const expSub = (xpMatch?.[2] || '').trim().replace(/\s+/g, '');

    // 拆分「离线直钱 / 经验」
    const offParts = row.offlineSummary.split('/').map((s) => s.trim().replace(/\s+/g, ''));
    const offlineText =
      offParts.length >= 2 ? `离线：${offParts[0]} 金币 · ${offParts[1]} 经验/h` : `离线：${row.offlineSummary}`;

    return {
      id: row.id,
      featured: Boolean(row.featured),
      tag: ROLE_TAG[row.id] || row.role,
      map: row.map,
      carryIds: row.carryIds,
      carryNames: row.carryNamesZh.map(shortCarryName),
      traineeCount: row.traineeCount,
      expMain,
      expSub,
      goldMain: sellGold,
      goldSub: sellGold === directGold ? '纯战斗直钱' : `直钱 ${directGold}`,
      offlineText,
      stable: row.wipeRisk === '0 / 0'
    };
  })
);

function fmtNum(n: number) {
  return Math.round(n).toLocaleString();
}

function fmtXp(n: number) {
  if (n >= 10000) return `${(n / 10000).toFixed(1)} 万`;
  return fmtNum(n);
}
</script>

<template>
  <div class="farm-wrap">
    <!-- 移动端双栏切换（桌面端由顶栏切换） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" aria-label="挂机目标切换" style="margin-bottom: 12px;">
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'exp'"
        class="pc-tab"
        :class="{ active: activeTab === 'exp' }"
        @click="activeTab = 'exp'"
      >
        刷经验
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'gold'"
        class="pc-tab"
        :class="{ active: activeTab === 'gold' }"
        @click="activeTab = 'gold'"
      >
        刷金币
      </button>
    </div>

    <!-- Tab 1：刷经验（带练升级地图 + 糖果工厂） -->
    <template v-if="activeTab === 'exp'">
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 14px;">
          <span>带练升级推荐地图</span>
          <span class="pc-meta">全队 6 只均得 100% 经验 · Lv.5→100 约需 7,482 万 XP</span>
        </div>

        <div class="exp-grid">
          <article
            v-for="c in expCards"
            :key="c.id"
            class="exp-card"
            :class="{ featured: c.featured }"
          >
            <!-- 顶行：定位 + 地图 + 容量/稳定性 -->
            <div class="ec-head">
              <div class="ec-head-left">
                <span class="ec-role" :class="{ hot: c.id === 'giant-chasm' || c.id === 'unova-league' }">
                  {{ c.tag }}
                </span>
                <strong class="ec-map">{{ c.map }}</strong>
              </div>
              <div class="ec-head-pills">
                <span class="pc-badge pc-badge-neutral">带 {{ c.traineeCount }} 只</span>
                <span class="pc-badge" :class="c.stable ? 'pc-badge-ok' : 'pc-badge-warn'">
                  {{ c.stable ? '0 翻车' : '离线偶发' }}
                </span>
              </div>
            </div>

            <!-- 中段：出战主力 + 升级位占位格 -->
            <div class="ec-lineup">
              <PokemonSlot
                v-for="(id, idx) in c.carryIds"
                :key="`${c.id}-${id}`"
                :id="id"
                :name="c.carryNames[idx]"
                variant="avatar"
                size="md"
              />
              <div class="ec-bench-slot" :title="`其余 ${c.traineeCount} 个空位放入待升级宝可梦`">
                <span class="ec-bench-plus">+{{ c.traineeCount }}</span>
                <span class="ec-bench-lbl">升级位</span>
              </div>
            </div>

            <!-- 底段：干净双指标卡 -->
            <div class="ec-kpis">
              <div class="ec-kpi">
                <span class="ec-kpi-lbl">单只经验 /h</span>
                <strong class="ec-kpi-val ok">{{ c.expMain }}</strong>
                <span v-if="c.expSub" class="ec-kpi-sub">{{ c.expSub }}</span>
              </div>
              <div class="ec-kpi">
                <span class="ec-kpi-lbl">含卖金币 /h</span>
                <strong class="ec-kpi-val">{{ c.goldMain }}</strong>
                <span class="ec-kpi-sub">{{ c.goldSub }}</span>
              </div>
            </div>

            <div class="ec-foot">
              <span class="pc-meta">{{ c.offlineText }}</span>
            </div>
          </article>
        </div>

        <div class="quick-notes">
          <span class="pc-tag">纯冲级备选：关都联盟 #10–14（经验 +12%，金币减半）</span>
          <span class="pc-tag">单主力微调：#77 冠军之路带 5 只（经验 +13%，金币 -17%）</span>
          <span class="pc-tag">巨人洞窟主力升阶后可减至 2 主力带 4 只且离线 0 翻车</span>
        </div>
      </div>

      <!-- 糖果工厂与经验糖果 -->
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>糖果工厂与经验糖果</span>
          <span class="pc-meta">丰缘联盟后解锁 · 每日上限 25 颗神奇糖果</span>
        </div>

        <div class="candy-list">
          <div v-for="cb in farmingData.candyBenches" :key="cb.label" class="candy-row">
            <div class="candy-info">
              <strong>{{ cb.label }}</strong>
              <div class="candy-stats">
                <span class="pc-badge pc-badge-ok">均 {{ cb.avgFloor }} 层（{{ cb.minFloor }}~{{ cb.maxFloor }}）</span>
                <span class="pc-meta">XL×{{ cb.xlCount }} ≈ {{ fmtXp(cb.estCandyXp) }} XP</span>
              </div>
            </div>
            <div class="candy-team">
              <PokemonSlot
                v-for="(id, idx) in cb.ids"
                :key="`${cb.label}-${id}-${idx}`"
                :id="id"
                :name="shortCarryName(cb.namesZh[idx])"
                :slot-no="idx + 1"
                variant="avatar"
                size="sm"
              />
            </div>
          </div>
        </div>

        <details class="pc-details" style="margin-top: 12px;">
          <summary>商店经验糖果性价比对照</summary>
          <div class="pc-table-wrap">
            <table class="pc-table">
              <thead>
                <tr>
                  <th>道具</th>
                  <th>单颗经验</th>
                  <th>单价</th>
                  <th>解锁徽章</th>
                  <th>每金币经验</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="c in farmingData.candyShop" :key="c.id">
                  <td><strong>{{ c.nameZh }}</strong></td>
                  <td class="pc-num">{{ fmtNum(c.xp) }}</td>
                  <td class="pc-num">{{ fmtNum(c.price) }}</td>
                  <td class="pc-num">{{ c.badges }} 枚</td>
                  <td class="pc-num">
                    <span class="pc-badge" :class="c.xpPerGold >= 5 ? 'pc-badge-ok' : 'pc-badge-neutral'">
                      {{ c.xpPerGold }} XP/元
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </template>

    <!-- Tab 2：刷金币（6 人纯刷金币排行 + 5 项挂机设置） -->
    <template v-else>
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>6 人纯刷金币小时收益排行</span>
          <span class="pc-meta">吃兰萨果全部 ×1.25</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table farm-table">
            <thead>
              <tr>
                <th>挂机地图</th>
                <th>档位</th>
                <th>步数</th>
                <th>在线直钱 /h</th>
                <th>在线含卖 /h</th>
                <th>离线直钱 /h</th>
                <th>离线含卖 /h</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in farmingData.pureMoneyBench" :key="`${row.map}-${row.tier}`">
                <td><strong>{{ row.map }}</strong></td>
                <td>{{ row.tier }}</td>
                <td class="pc-num">{{ row.steps }}</td>
                <td class="pc-num">{{ row.onlineDirect }}</td>
                <td class="pc-num"><strong>{{ row.onlineWithSell }}</strong></td>
                <td class="pc-num">{{ row.offlineDirect }}</td>
                <td class="pc-num"><strong>{{ row.offlineWithSell }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>挂机必开设置</span>
        </div>
        <div class="tips-grid">
          <div v-for="tip in SHORT_TIPS" :key="tip.title" class="tip-card">
            <strong class="tip-title">{{ tip.title }}</strong>
            <span class="tip-desc">{{ tip.desc }}</span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 刷经验：疏朗 2 列网格卡片 */
.exp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 960px) {
  .exp-grid {
    grid-template-columns: 1fr;
  }
}

.exp-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 18px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.exp-card.featured {
  border-top: 3px solid var(--vp-c-brand-1);
}

.ec-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.ec-head-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.ec-role {
  display: inline-flex;
  align-self: flex-start;
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--pc-muted);
}

.ec-role.hot {
  color: var(--vp-c-brand-1);
}

.ec-map {
  font-size: var(--pc-fs-lg);
  font-weight: 700;
  line-height: 1.3;
  color: var(--vp-c-text-1);
}

.ec-head-pills {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  flex-shrink: 0;
}

.ec-lineup {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 8px;
}

.ec-bench-slot {
  min-width: 78px;
  padding: 6px 12px;
  border-radius: var(--pc-r-md);
  border: 1.5px dashed var(--pc-border);
  background: var(--vp-c-bg-soft);
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

.ec-bench-plus {
  font-size: 18px;
  font-weight: 800;
  color: var(--vp-c-brand-1);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.ec-bench-lbl {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-weight: 600;
}

.ec-kpis {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 480px) {
  .ec-kpis {
    grid-template-columns: 1fr;
  }
}

.ec-kpi {
  padding: 10px 12px;
  border-radius: var(--pc-r-sm);
  background: var(--vp-c-bg-soft);
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.ec-kpi-lbl {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.ec-kpi-val {
  font-size: var(--pc-fs-lg);
  font-weight: 800;
  color: var(--vp-c-text-1);
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}

.ec-kpi-val.ok {
  color: var(--pc-ok);
}

.ec-kpi-sub {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}

.ec-foot {
  padding-top: 8px;
  border-top: 1px solid var(--pc-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.quick-notes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.farm-table {
  min-width: 700px;
}

.tips-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 1080px) {
  .tips-grid {
    grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  }
}

.tip-card {
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tip-title {
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
}

.tip-desc {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.5;
}

.candy-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.candy-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.candy-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.candy-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.candy-team {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  overflow-x: auto;
  max-width: 100%;
}
</style>
