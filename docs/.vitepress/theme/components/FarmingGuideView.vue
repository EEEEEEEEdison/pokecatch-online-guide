<script setup lang="ts">
import { ref } from 'vue';
import farmingData from '../../data/farming.json';
import PokemonSlot from './PokemonSlot.vue';

const activeTab = ref<'xby' | 'pureMoney' | 'candy'>('xby');
const xbyView = ref<'cards' | 'table'>('cards');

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
    <!-- 顶部核心结论 KPI -->
    <div class="pc-panel">
      <div class="pc-hero-banner" style="margin-bottom: 0;">
        <div>
          <span class="pc-badge pc-badge-ok">v0.5.19 引擎基线（收益公式未变）</span>
          <h3 class="banner-title">终局刷钱看 #84 巨人洞窟（夜）与 #76 双龙馆；冲级兼刷钱看 #78–83 合众联盟</h3>
          <div class="banner-sub">
            全队 6 人均拿 100% 基础经验不平分（上场 1.1×，伙伴 1.3×，板凳 Y 哪怕 Lv.5 或倒下依然 1.0×）；合众通关后跨地区老图金钱触发 75% / 60% / 50% 折扣。
          </div>
        </div>
        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">含卖道具天花板</div>
            <div class="pc-kpi-val brand">375 万 ₽/h</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">零阶纯现金第一</div>
            <div class="pc-kpi-val ok">168 万 ₽/h</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">单只老板极限经验</div>
            <div class="pc-kpi-val ok">2,232 万/h</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 主功能页签 -->
    <div class="pc-panel">
      <div class="pc-tabs" role="tablist" aria-label="刷钱刷经验视图切换">
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'xby'"
          class="pc-tab"
          :class="{ active: activeTab === 'xby' }"
          @click="activeTab = 'xby'"
        >
          X 带 Y 刷钱升级总表（首推）
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'pureMoney'"
          class="pc-tab"
          :class="{ active: activeTab === 'pureMoney' }"
          @click="activeTab = 'pureMoney'"
        >
          6 人纯刷钱天花板 & 挂机设置
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'candy'"
          class="pc-tab"
          :class="{ active: activeTab === 'candy' }"
          @click="activeTab = 'candy'"
        >
          糖果工厂实测 & 糖果性价比
        </button>
      </div>

      <!-- Tab 1：终局 X 带 Y 刷钱兼升级（置顶首屏） -->
      <template v-if="activeTab === 'xby'">
        <div class="view-bar">
          <div class="view-switch" role="group" aria-label="切换展示形式">
            <button
              type="button"
              class="view-btn"
              :class="{ active: xbyView === 'cards' }"
              @click="xbyView = 'cards'"
            >
              卡片速览
            </button>
            <button
              type="button"
              class="view-btn"
              :class="{ active: xbyView === 'table' }"
              @click="xbyView = 'table'"
            >
              对照表
            </button>
          </div>
          <span class="pc-badge pc-badge-neutral">Rank 0 满级主力基准 · Lv.5→100 需约 7,482 万 XP</span>
        </div>

        <div v-if="xbyView === 'cards'" class="quick-pick-grid">
          <div
            v-for="row in farmingData.endgameXCarryY"
            :key="row.id"
            class="pick-card"
            :class="{ featured: row.featured }"
          >
            <div class="pick-head">
              <div>
                <span class="pc-badge" :class="row.featured ? 'pc-badge-ok' : 'pc-badge-neutral'">
                  {{ row.role }}
                </span>
                <h4 class="pick-title">{{ row.map }}</h4>
              </div>
              <span class="pc-badge pc-badge-purple">{{ row.modeTag }}</span>
            </div>

            <div class="pc-poke-chain" style="margin: 6px 0 8px;">
              <PokemonSlot
                v-for="(id, idx) in row.carryIds"
                :key="`${row.id}-${id}`"
                :id="id"
                :name="row.carryNamesZh[idx]"
                variant="mini"
              />
              <span class="carry-plus">+ {{ row.traineeCount }} 只老板 Y</span>
            </div>

            <div class="pick-stats">
              <div class="pick-stat">
                <span class="ps-lbl">在线直接 / 含卖</span>
                <strong>{{ row.onlineMoney }}</strong>
              </div>
              <div class="pick-stat">
                <span class="ps-lbl">单只 Y 经验/h</span>
                <strong class="ok-txt">{{ row.onlineXpPerY }}</strong>
              </div>
              <div class="pick-stat">
                <span class="ps-lbl">离线直接 / 单 Y 经验</span>
                <strong>{{ row.offlineSummary }}</strong>
              </div>
              <div class="pick-stat">
                <span class="ps-lbl">翻车（在线 / 离线）</span>
                <span class="pc-badge" :class="row.wipeRisk === '0 / 0' ? 'pc-badge-ok' : 'pc-badge-warn'">
                  {{ row.wipeRisk }}
                </span>
              </div>
            </div>

            <p class="pick-note">{{ row.note }}</p>
          </div>
        </div>

        <div v-else class="pc-section-box" style="margin-top: 0;">
          <div class="pc-table-wrap">
            <table class="pc-table farm-table">
              <thead>
                <tr>
                  <th>定位</th>
                  <th>推荐副本</th>
                  <th>配置（Rank 0 稳过）</th>
                  <th>在线直接 / 含卖 (₽/h)</th>
                  <th>单只 Y 战斗经验/h</th>
                  <th>离线直接 / 单 Y 经验/h</th>
                  <th>翻车(在/离)</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in farmingData.endgameXCarryY" :key="`tb-${row.id}`">
                  <td><strong>{{ row.role }}</strong></td>
                  <td><strong>{{ row.map }}</strong></td>
                  <td>{{ row.modeTag }}（{{ row.carryNamesZh.join('+') }}）</td>
                  <td class="pc-num">{{ row.onlineMoney }}</td>
                  <td class="pc-num"><strong>{{ row.onlineXpPerY }}</strong></td>
                  <td class="pc-num">{{ row.offlineSummary }}</td>
                  <td class="pc-num">
                    <span class="pc-badge" :class="row.wipeRisk === '0 / 0' ? 'pc-badge-ok' : 'pc-badge-warn'">
                      {{ row.wipeRisk }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="footnote">
          说明：在线区间对应「参考步速（1.12s/步）～ 4× 实机动画」；吃兰萨果金钱 ×1.25、吃凰梨果经验 ×1.25；巨人洞窟 Rank 0 <code>3带3</code> 翻车标注 <code>0 / 3*</code>（在线 0 翻车，离线跳过阿戴克不回血偶发翻车，主力升阶后可改 <code>2带4</code> 且离线 0 翻车）。完全不看重钱时，<strong>关都联盟 #10–14</strong> 经验比合众联盟再多约 +12%（金钱减半）；双龙馆想多拿经验可微调去 <strong>#77 合众冠军之路</strong>（<code>1带5</code> 超梦 0 翻车，单只经验 +13%、直钱 -17%）。
        </div>
      </template>

      <!-- Tab 2：6 人纯刷钱天花板 & 关键挂机设置 -->
      <template v-else-if="activeTab === 'pureMoney'">
        <div class="pc-section-box" style="margin-top: 0;">
          <div class="pc-section-title">
            <span>主力 6 人纯刷钱实机对比（无兰萨果；吃兰萨果直接 ×1.25）</span>
          </div>
          <div class="pc-table-wrap">
            <table class="pc-table farm-table">
              <thead>
                <tr>
                  <th>副本</th>
                  <th>主力练度</th>
                  <th>单轮步数</th>
                  <th>在线直接掉钱/h</th>
                  <th>在线含卖掉落/h</th>
                  <th>离线直接掉钱/h</th>
                  <th>离线含卖/h</th>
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
          <div class="footnote">
            为什么是这两张图：① <strong>#84 巨人洞窟（夜）</strong>是全游唯一带 3 个城镇（双龙/涟漪/笼目）+ 8 徽章高级糖果池的章节，2 分钟冷却到点 3 城镇同时触发，高概率产特大糖果（卖 24,000 ₽）、XL 糖果（卖 12,000 ₽）与高价树果（10,000 ₽），且夜晚将白森林 2 野怪换成黑色市 2 名 Lv.90–99 高级训练家；② <strong>#76 双龙道馆</strong>仅 7 场野怪却有 13 名 1.0× 满额倍率训练家，敌方仅 Lv.61–63，零阶神兽全程一击秒杀（~73 步/轮），纯现金与离线稳居第一。
          </div>
        </div>

        <div class="pc-section-box">
          <div class="pc-section-title">
            <span>拉满效率的 5 个关键设置</span>
          </div>
          <ul class="tips-list">
            <li v-for="tip in farmingData.efficiencyTips" :key="tip.title">
              <strong>{{ tip.title }}</strong>：{{ tip.desc }}
            </li>
          </ul>
        </div>
      </template>

      <!-- Tab 3：糖果工厂与商店糖果性价比 -->
      <template v-else>
        <div class="pc-section-box" style="margin-top: 0;">
          <div class="pc-section-title">
            <span>糖果工厂（CANDY_RUN）每日白嫖实测（通关丰缘联盟解锁）</span>
          </div>
          <div class="candy-cards">
            <div v-for="cb in farmingData.candyBenches" :key="cb.label" class="candy-card">
              <div class="candy-head">
                <strong>{{ cb.label }}</strong>
                <span class="pc-badge pc-badge-ok">平均 {{ cb.avgFloor }} 层（{{ cb.minFloor }}~{{ cb.maxFloor }}）</span>
              </div>
              <div class="candy-yield">
                预估单轮掉落：XL 糖果 ×{{ cb.xlCount }} + 特大糖果 ×{{ cb.bigCount }} ≈ <strong>{{ fmtXp(cb.estCandyXp) }} 经验</strong>（另含每日上限 25 颗神奇糖果，可自用或商店变现）
              </div>
              <div class="pc-poke-chain">
                <PokemonSlot
                  v-for="(id, idx) in cb.ids"
                  :key="`${cb.label}-${id}-${idx}`"
                  :id="id"
                  :name="cb.namesZh[idx]"
                  :slot-no="idx + 1"
                  variant="mini"
                />
              </div>
            </div>
          </div>
        </div>

        <div class="pc-section-box">
          <div class="pc-section-title">
            <span>商店经验糖果性价比对照</span>
          </div>
          <div class="pc-table-wrap">
            <table class="pc-table">
              <thead>
                <tr>
                  <th>道具</th>
                  <th>单颗经验</th>
                  <th>商店单价</th>
                  <th>解锁徽章数</th>
                  <th>每 1 金币折算经验</th>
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
                      {{ c.xpPerGold }} XP / 元
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.banner-title {
  margin: 6px 0 4px !important;
  font-size: 18px !important;
  border: none !important;
  padding: 0 !important;
}

.banner-sub {
  font-size: 13.5px;
  color: var(--pc-muted);
  line-height: 1.5;
}

.view-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.view-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  gap: 3px;
}

.view-btn {
  padding: 5px 12px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: var(--pc-muted);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.14s ease;
}

.view-btn.active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.quick-pick-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
  gap: 12px;
}

.farm-table {
  min-width: 760px;
}

@media (max-width: 520px) {
  .pick-stats {
    grid-template-columns: 1fr;
  }
}

.pick-card {
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pick-card.featured {
  border-color: var(--vp-c-brand-1);
  border-left: 4px solid var(--vp-c-brand-1);
}

.pick-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.pick-title {
  margin: 6px 0 0 !important;
  font-size: 16px !important;
}

.carry-plus {
  font-size: 13px;
  font-weight: 700;
  color: var(--pc-muted);
  padding-left: 4px;
}

.pick-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 10px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
}

.pick-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
}

.ps-lbl {
  font-size: 11.5px;
  color: var(--pc-muted);
}

.ok-txt {
  color: var(--pc-ok);
}

.pick-note {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--pc-muted);
}

.footnote {
  margin-top: 10px;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--pc-muted);
}

.candy-cards {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.candy-card {
  padding: 14px;
  border-radius: 10px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg-soft);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.candy-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.candy-yield {
  font-size: 13.5px;
  color: var(--pc-muted);
}

.tips-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 14px;
  line-height: 1.6;
}
</style>
