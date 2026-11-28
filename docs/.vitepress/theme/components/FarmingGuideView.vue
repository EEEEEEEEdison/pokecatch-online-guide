<script setup lang="ts">
import { computed, ref } from 'vue';
import farmingData from '../../data/farming.json';
import PokemonSlot from './PokemonSlot.vue';

const activeTab = ref<'xby' | 'pureMoney' | 'regions' | 'candy'>('xby');
const activeRegion = ref(farmingData.regionRecommendations[0].region);

const currentReg = computed(() => {
  return (
    farmingData.regionRecommendations.find((r) => r.region === activeRegion.value) ||
    farmingData.regionRecommendations[0]
  );
});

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
          <span class="pc-badge pc-badge-ok">v0.5.182 原版引擎实测</span>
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
      <div class="pc-tabs" role="tablist">
        <button
          type="button"
          class="pc-tab"
          :class="{ active: activeTab === 'xby' }"
          @click="activeTab = 'xby'"
        >
          X 带 Y 刷钱升级总表（首推）
        </button>
        <button
          type="button"
          class="pc-tab"
          :class="{ active: activeTab === 'pureMoney' }"
          @click="activeTab = 'pureMoney'"
        >
          6 人纯刷钱天花板 & 挂机设置
        </button>
        <button
          type="button"
          class="pc-tab"
          :class="{ active: activeTab === 'regions' }"
          @click="activeTab = 'regions'"
        >
          开荒期分地区刷图过渡
        </button>
        <button
          type="button"
          class="pc-tab"
          :class="{ active: activeTab === 'candy' }"
          @click="activeTab = 'candy'"
        >
          糖果工厂实测 & 糖果性价比
        </button>
      </div>

      <!-- Tab 1：终局 X 带 Y 刷钱兼升级（置顶首屏） -->
      <template v-if="activeTab === 'xby'">
        <div class="quick-pick-grid">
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
                <span class="ps-lbl">翻车（在线/离线）</span>
                <span class="pc-badge" :class="row.wipeRisk === '0 / 0' ? 'pc-badge-ok' : 'pc-badge-warn'">
                  {{ row.wipeRisk }}
                </span>
              </div>
            </div>

            <p class="pick-note">{{ row.note }}</p>
          </div>
        </div>

        <div class="pc-section-box">
          <div class="pc-section-title">
            <span>X 带 Y 核心实测对照表（Rank 0 满级主力、无树果 Buff 基准）</span>
            <span class="pc-badge pc-badge-neutral">Lv.5→100 需约 7,482 万 XP</span>
          </div>
          <div class="pc-table-wrap">
            <table class="pc-table">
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
          <div class="footnote">
            注：在线区间对应「参考步速（1.12s/步）～ 4× 实机动画」；吃兰萨果金钱 ×1.25、吃凰梨果经验 ×1.25；巨人洞窟 Rank 0 `3带3` 在线 0 翻车，离线跳过阿戴克不回血偶有翻车（主力升阶后可改 `2带4` 且离线 0 翻车）。完全不看重钱时，**关都联盟 #10–14** 经验比合众联盟再多约 +12%（金钱减半）；双龙馆想多拿经验可微调去 **#77 合众冠军之路**（`1带5` 超梦 0 翻车，单只经验 +13%、直钱 -17%）。
          </div>
        </div>
      </template>

      <!-- Tab 2：6 人纯刷钱天花板 & 关键挂机设置 -->
      <template v-else-if="activeTab === 'pureMoney'">
        <div class="pc-section-box" style="margin-top: 0;">
          <div class="pc-section-title">
            <span>主力 6 人纯刷钱实机对比（无兰萨果；吃兰萨果直接 ×1.25）</span>
          </div>
          <div class="pc-table-wrap">
            <table class="pc-table">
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

      <!-- Tab 3：开荒期分地区刷钱与刷级过渡 -->
      <template v-else-if="activeTab === 'regions'">
        <div class="sub-tabs">
          <button
            v-for="r in farmingData.regionRecommendations"
            :key="r.region"
            type="button"
            class="sub-tab"
            :class="{ active: activeRegion === r.region }"
            @click="activeRegion = r.region"
          >
            {{ r.regionZh }}（经验 ×{{ r.regionXpMult }}）
          </button>
        </div>

        <div v-if="currentReg.preLeagueMoneySpot" class="pc-section-box" style="margin-top: 0;">
          <div class="pc-section-title">
            <span>未通关{{ currentReg.regionZh }}联盟前 · 卡联盟刷钱/刷级黄金窗</span>
            <span class="pc-badge pc-badge-ok">Ch.{{ currentReg.preLeagueMoneySpot.chapterNo }} {{ currentReg.preLeagueMoneySpot.nameZh }}</span>
          </div>
          <div class="pc-kpi-row" style="margin-bottom: 12px;">
            <div class="pc-kpi">
              <div class="pc-kpi-label">单次预期金币</div>
              <div class="pc-kpi-val brand">{{ fmtNum(currentReg.preLeagueMoneySpot.money) }}</div>
            </div>
            <div class="pc-kpi">
              <div class="pc-kpi-label">单次预期经验</div>
              <div class="pc-kpi-val ok">{{ fmtXp(currentReg.preLeagueMoneySpot.xp) }}</div>
            </div>
            <div class="pc-kpi">
              <div class="pc-kpi-label">每回合金币</div>
              <div class="pc-kpi-val">{{ fmtNum(currentReg.preLeagueMoneySpot.moneyPerTurn) }}</div>
            </div>
            <div class="pc-kpi">
              <div class="pc-kpi-label">平均回合</div>
              <div class="pc-kpi-val">{{ currentReg.preLeagueMoneySpot.avgTurns }}</div>
            </div>
          </div>
          <div class="sub-label">
            未通关本区联盟前，联盟前置训练家享 1.8× 金钱、重打首领保留 50% 奖金（通关后降为 0.5× 与 10%）。推荐本土合法速刷队：
          </div>
          <div class="pc-team-grid-6">
            <PokemonSlot
              v-for="(id, idx) in currentReg.preLeagueMoneySpot.teamIds"
              :key="`pre-${currentReg.region}-${id}-${idx}`"
              :id="id"
              :name="currentReg.preLeagueMoneySpot.teamNamesZh[idx]"
              :slot-no="idx + 1"
              variant="card"
            />
          </div>
          <div v-if="currentReg.midTransitionSpot" class="tip-bar" style="margin-top: 12px;">
            道馆中期练级过渡推荐 <strong>Ch.{{ currentReg.midTransitionSpot.chapterNo }} {{ currentReg.midTransitionSpot.nameZh }}</strong>（Boss Lv.{{ currentReg.midTransitionSpot.gymMaxLv }}）：单次 {{ fmtNum(currentReg.midTransitionSpot.money) }} 金币 / {{ fmtXp(currentReg.midTransitionSpot.xp) }} 经验。
          </div>
        </div>
      </template>

      <!-- Tab 4：糖果工厂与商店糖果性价比 -->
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

.quick-pick-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  gap: 12px;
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

.sub-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
}

.sub-tab {
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.sub-tab.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.sub-label {
  font-size: 13px;
  color: var(--pc-muted);
  margin-bottom: 10px;
}

.tip-bar {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border-left: 3px solid var(--vp-c-brand-1);
  font-size: 13.5px;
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
