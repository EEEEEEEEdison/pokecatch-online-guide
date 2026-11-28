<script setup lang="ts">
import { computed, ref } from 'vue';
import farmingData from '../../data/farming.json';
import PokemonSlot from './PokemonSlot.vue';

const activeTab = ref<'regions' | 'endgame' | 'mechanics'>('regions');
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
          <span class="pc-badge pc-badge-ok">核心源码结论</span>
          <h3 class="banner-title">野生怪不掉钱；未通关联盟前刷四天王奖金高达通关后 3.8 倍</h3>
          <div class="banner-sub">
            跨地区打老图会触发金钱折扣（落后 1/2/3+ 个地区分别按 75% / 60% / 50% 结算）；刷级务必设好搭档（×1.3）与出战位（×1.1）。
          </div>
        </div>
        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">未通联盟重打首领</div>
            <div class="pc-kpi-val brand">50% 奖金</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">通关后重打首领</div>
            <div class="pc-kpi-val">10% 奖金</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">离线挂机上限</div>
            <div class="pc-kpi-val ok">{{ farmingData.mechanics.offlineMaxHours }}h · 0.5x</div>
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
          :class="{ active: activeTab === 'regions' }"
          @click="activeTab = 'regions'"
        >
          分地区刷钱与刷级图
        </button>
        <button
          type="button"
          class="pc-tab"
          :class="{ active: activeTab === 'endgame' }"
          @click="activeTab = 'endgame'"
        >
          终局合众速刷 & 糖果工厂实测
        </button>
        <button
          type="button"
          class="pc-tab"
          :class="{ active: activeTab === 'mechanics' }"
          @click="activeTab = 'mechanics'"
        >
          经验糖果性价比与机制公式
        </button>
      </div>

      <!-- Tab 1：分地区推荐 -->
      <template v-if="activeTab === 'regions'">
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

        <div class="spot-grid">
          <!-- 未通关联盟黄金点 -->
          <div v-if="currentReg.preLeagueMoneySpot" class="pc-section-box" style="margin-top: 0;">
            <div class="pc-section-title">
              <span>未通关{{ currentReg.regionZh }}联盟前 · 最强刷钱/刷级图</span>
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

            <div class="sub-label">本土合法速刷配队（{{ currentReg.regionZh }}联盟主力）：</div>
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
          </div>

          <!-- 通关后重刷点 -->
          <div v-if="currentReg.postLeagueSpot" class="pc-section-box">
            <div class="pc-section-title">
              <span>通关{{ currentReg.regionZh }}联盟后 · 最高效重刷图</span>
              <span class="pc-badge pc-badge-warn">Ch.{{ currentReg.postLeagueSpot.chapterNo }} {{ currentReg.postLeagueSpot.nameZh }}</span>
            </div>

            <div class="pc-kpi-row" style="margin-bottom: 12px;">
              <div class="pc-kpi">
                <div class="pc-kpi-label">单次预期金币</div>
                <div class="pc-kpi-val brand">{{ fmtNum(currentReg.postLeagueSpot.money) }}</div>
              </div>
              <div class="pc-kpi">
                <div class="pc-kpi-label">单次预期经验</div>
                <div class="pc-kpi-val ok">{{ fmtXp(currentReg.postLeagueSpot.xp) }}</div>
              </div>
              <div class="pc-kpi">
                <div class="pc-kpi-label">每回合金币</div>
                <div class="pc-kpi-val">{{ fmtNum(currentReg.postLeagueSpot.moneyPerTurn) }}</div>
              </div>
              <div class="pc-kpi">
                <div class="pc-kpi-label">传说队平均回合</div>
                <div class="pc-kpi-val">{{ currentReg.postLeagueSpot.avgTurns }}</div>
              </div>
            </div>

            <div v-if="currentReg.bestPostXpSpot && currentReg.bestPostXpSpot.chapterNo !== currentReg.postLeagueSpot.chapterNo" class="tip-bar">
              纯刷经验改刷 <strong>Ch.{{ currentReg.bestPostXpSpot.chapterNo }} {{ currentReg.bestPostXpSpot.nameZh }}</strong>：单次 {{ fmtXp(currentReg.bestPostXpSpot.xp) }} 经验（每场 {{ fmtXp(currentReg.bestPostXpSpot.xpPerBattle) }}）。
            </div>

            <div v-if="currentReg.midTransitionSpot" class="tip-bar" style="margin-top: 8px;">
              道馆中期练级过渡推荐 <strong>Ch.{{ currentReg.midTransitionSpot.chapterNo }} {{ currentReg.midTransitionSpot.nameZh }}</strong>（Boss Lv.{{ currentReg.midTransitionSpot.gymMaxLv }}）：单次 {{ fmtNum(currentReg.midTransitionSpot.money) }} 金币 / {{ fmtXp(currentReg.midTransitionSpot.xp) }} 经验。
            </div>
          </div>
        </div>
      </template>

      <!-- Tab 2：终局合众与糖果工厂 -->
      <template v-else-if="activeTab === 'endgame'">
        <div class="pc-section-box" style="margin-top: 0;">
          <div class="pc-section-title">
            <span>终局合众高收益章节实测对比（已通关合众、无跨区折扣）</span>
          </div>
          <div class="pc-table-wrap">
            <table class="pc-table">
              <thead>
                <tr>
                  <th>章节</th>
                  <th>战斗场数</th>
                  <th>单次金币</th>
                  <th>单次经验</th>
                  <th>传说队回合</th>
                  <th>每回合金币</th>
                  <th>每回合经验</th>
                  <th>平民队胜率 / 回合</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in farmingData.unovaTopBench" :key="row.chapterNo">
                  <td><strong>Ch.{{ row.chapterNo }} {{ row.nameZh }}</strong></td>
                  <td class="pc-num">{{ row.totalBattles }}</td>
                  <td class="pc-num"><strong>{{ fmtNum(row.money) }}</strong></td>
                  <td class="pc-num">{{ fmtXp(row.xp) }}</td>
                  <td class="pc-num">{{ row.legendAvgTurns }}</td>
                  <td class="pc-num"><span class="pc-badge pc-badge-ok">{{ fmtNum(row.moneyPerTurnLegend) }}</span></td>
                  <td class="pc-num">{{ fmtXp(row.xpPerTurnLegend) }}</td>
                  <td class="pc-num">{{ row.nonLegendWinRate }}% / {{ row.nonLegendAvgTurns }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="pc-section-box">
          <div class="pc-section-title">
            <span>糖果工厂（CANDY_RUN）速刷实测（通关丰缘联盟解锁，每日轮换属性）</span>
          </div>
          <div class="candy-cards">
            <div v-for="cb in farmingData.candyBenches" :key="cb.label" class="candy-card">
              <div class="candy-head">
                <strong>{{ cb.label }}</strong>
                <span class="pc-badge pc-badge-ok">平均 {{ cb.avgFloor }} 层（{{ cb.minFloor }}~{{ cb.maxFloor }}）</span>
              </div>
              <div class="candy-yield">
                预估单轮掉落：XL 糖果 ×{{ cb.xlCount }} + 特大糖果 ×{{ cb.bigCount }} ≈ <strong>{{ fmtXp(cb.estCandyXp) }} 经验</strong>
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
      </template>

      <!-- Tab 3：糖果性价比与机制公式 -->
      <template v-else>
        <div class="pc-section-box" style="margin-top: 0;">
          <div class="pc-section-title">
            <span>商店经验糖果性价比对照（刷钱买糖果越后期越划算）</span>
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

        <div class="pc-section-box">
          <div class="pc-section-title">
            <span>实测验证的 5 条关键挂机技巧</span>
          </div>
          <ul class="tips-list">
            <li><strong>练级必设搭档 + 放首发</strong>：搭档享受 <code>×1.3</code> 经验加成，实际出战宝可梦享受 <code>×1.1</code>，叠乘可达 <code>×1.43</code>；带老板练级时优先放 1 号位吃一回合或设成搭档。</li>
            <li><strong>未通本区联盟前是刷钱黄金窗</strong>：联盟前置训练家金钱倍率 <code>×1.8</code>、重打四天王首领保留 <code>50%</code> 奖金；一旦通关该地区联盟，训练家降为 <code>×0.5</code>、首领降为 <code>10%</code>。</li>
            <li><strong>切勿跨地区刷低阶老图</strong>：比当前最高地区落后 1 / 2 / 3+ 个地区时，金钱强制按 <code>75% / 60% / 50%</code> 打折。</li>
            <li><strong>刷级优先选高倍率地区 + 联盟章</strong>：神奥与合众基础经验倍率 <code>×1.35</code>，四天王章叠加联盟经验倍率 <code>×2.0~2.4</code>，单位回合经验远高于普通道馆章。</li>
            <li><strong>离线挂机适合收菜而非冲刺</strong>：离线经验按 <code>0.5x</code> 折算、上限 <code>8 小时</code> 且单次最多连升 <code>12 级</code>；高练度冲级优先跑糖果工厂（90 层以上掉 100 万经验特大糖果）。</li>
          </ul>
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
  font-weight: 600;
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
