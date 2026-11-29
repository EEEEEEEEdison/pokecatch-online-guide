<script setup lang="ts">
import farmingData from '../../data/farming.json';
import { farmingTab } from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';

const activeTab = farmingTab;

const SHORT_TIPS = [
  { title: '关闭自动捕捉', desc: '全图鉴后关闭可省去重复捕获耗时' },
  { title: '双树果叠加', desc: '兰萨果金钱 ×1.25 + 凰梨果经验 ×1.25（上限 8h）' },
  { title: '老板设伙伴', desc: '板凳老板仍享 ×1.3 经验并周期送糖' },
  { title: '防离线溢出', desc: '离线单次最多升 12 级，低级老板宜在线带' },
  { title: '每日白嫖', desc: '糖果工厂（25 神奇糖上限）+ 地下通道远征' }
];

function fmtNum(n: number) {
  return Math.round(n).toLocaleString();
}

function fmtXp(n: number) {
  if (n >= 10000) return `${(n / 10000).toFixed(1)} 万`;
  return fmtNum(n);
}

function shortCarryName(name: string) {
  return name
    .replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1')
    .replace(/^超梦[（(]或阿尔宙斯[）)]$/, '超梦/创世神');
}
</script>

<template>
  <div class="farm-wrap">
    <!-- 移动端板块切换（桌面端由顶栏切换） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" aria-label="挂机资源板块切换" style="margin-bottom: 12px;">
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'xby'"
        class="pc-tab"
        :class="{ active: activeTab === 'xby' }"
        @click="activeTab = 'xby'"
      >
        X 带 Y 总表
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'pureMoney'"
        class="pc-tab"
        :class="{ active: activeTab === 'pureMoney' }"
        @click="activeTab = 'pureMoney'"
      >
        6 人纯刷钱
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'candy'"
        class="pc-tab"
        :class="{ active: activeTab === 'candy' }"
        @click="activeTab = 'candy'"
      >
        糖果工厂
      </button>
    </div>

    <!-- Tab 1：X 带 Y 直接罗列 -->
    <div v-if="activeTab === 'xby'" class="pc-panel">
      <div class="pc-section-title" style="margin-bottom: 12px;">
        <span>X 带 Y 刷钱升级推荐</span>
        <span class="pc-meta">全队 6 人均拿 100% 经验 · Lv.5→100 约 7,482 万 XP</span>
      </div>

      <div class="xby-list">
        <div
          v-for="row in farmingData.endgameXCarryY"
          :key="row.id"
          class="xby-row"
          :class="{ featured: row.featured }"
        >
          <div class="xby-map">
            <span class="pc-meta">{{ row.role }}</span>
            <strong class="xby-title">{{ row.map }}</strong>
            <span class="pc-tag">{{ row.modeTag }} · 带 {{ row.traineeCount }} 老板</span>
          </div>

          <div class="xby-team">
            <PokemonSlot
              v-for="(id, idx) in row.carryIds"
              :key="`${row.id}-${id}`"
              :id="id"
              :name="shortCarryName(row.carryNamesZh[idx])"
              variant="avatar"
              size="md"
            />
          </div>

          <div class="xby-metrics">
            <div class="xm">
              <span class="xm-lbl">在线直钱 / 含卖</span>
              <strong class="xm-val">{{ row.onlineMoney }}</strong>
            </div>
            <div class="xm">
              <span class="xm-lbl">单老板经验 /h</span>
              <strong class="xm-val ok">{{ row.onlineXpPerY }}</strong>
            </div>
            <div class="xm">
              <span class="xm-lbl">离线直钱 / 经验</span>
              <strong class="xm-val">{{ row.offlineSummary }}</strong>
            </div>
            <div class="xm xm-risk">
              <span class="xm-lbl">翻车(在/离)</span>
              <span class="pc-badge" :class="row.wipeRisk === '0 / 0' ? 'pc-badge-ok' : 'pc-badge-warn'">
                {{ row.wipeRisk === '0 / 0' ? '0 / 0' : '0 / 偶发' }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="quick-notes">
        <span class="pc-tag">纯冲级替代：关都联盟 #10–14（经验 +12%，钱减半）</span>
        <span class="pc-tag">双龙馆微调：#77 冠军之路 1带5（经验 +13%，钱 -17%）</span>
        <span class="pc-tag">巨人洞窟主力升阶后可改 2带4 且离线 0 翻车</span>
      </div>
    </div>

    <!-- Tab 2：6 人纯刷钱 + 5 项挂机设置 -->
    <template v-else-if="activeTab === 'pureMoney'">
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>6 人纯刷钱小时收益排行</span>
          <span class="pc-meta">吃兰萨果全部 ×1.25</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table farm-table">
            <thead>
              <tr>
                <th>副本</th>
                <th>练度</th>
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

    <!-- Tab 3：糖果工厂 + 商店糖果 -->
    <template v-else>
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>糖果工厂每日参考</span>
          <span class="pc-meta">丰缘联盟后解锁 · 另附每日上限 25 颗神奇糖果</span>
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
                :name="cb.namesZh[idx]"
                :slot-no="idx + 1"
                variant="avatar"
                size="sm"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>商店经验糖果性价比</span>
        </div>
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
      </div>
    </template>
  </div>
</template>

<style scoped>
.xby-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.xby-row {
  display: grid;
  grid-template-columns: 230px auto minmax(0, 1fr);
  align-items: center;
  gap: 14px 18px;
  padding: 14px 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.xby-row.featured {
  border-left: 3px solid var(--pc-ok);
}

.xby-map {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}

.xby-title {
  font-size: var(--pc-fs-md);
  line-height: 1.35;
  color: var(--vp-c-text-1);
}

.xby-team {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  overflow-x: auto;
}

.xby-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
  gap: 8px 14px;
  align-items: center;
}

.xm {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.xm-lbl {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
}

.xm-val {
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
  font-variant-numeric: tabular-nums;
  line-height: 1.35;
}

.xm-val.ok {
  color: var(--pc-ok);
}

.xm-risk {
  align-items: flex-end;
}

.quick-notes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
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

@media (max-width: 1120px) {
  .xby-row {
    grid-template-columns: 1fr;
    gap: 10px;
  }
  .xby-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .xm-risk {
    align-items: flex-start;
  }
}

@media (max-width: 600px) {
  .xby-team {
    flex-wrap: wrap;
    overflow-x: visible;
  }
}
</style>
