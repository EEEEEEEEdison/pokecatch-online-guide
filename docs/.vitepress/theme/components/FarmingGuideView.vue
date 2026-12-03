<script setup lang="ts">
import { computed } from 'vue';
import farmingData from '../../data/farming.json';
import { farmingTab } from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';

const activeTab = farmingTab;

const SHORT_TIPS = [
  { title: '3× 速度与精简动画', desc: '开启 3× 速度并关闭特效动画可提速。离线每次捕捉结算多用 4.5 秒。' },
  { title: '双树果叠加', desc: '兰萨果使直钱 ×1.25，凰梨果使战斗经验 ×1.25。两种增益可同时生效，各最多 8 小时。' },
  { title: '升级位设伙伴', desc: '板凳位设为伙伴仍有 ×1.3 战斗经验。伙伴还会按击杀数获得伙伴经验糖。' },
  { title: '离线等级上限', desc: '每次离线结算中，每只宝可梦最多升 12 级。' },
  { title: '每日额外收益', desc: '糖果工厂每天最多掉落 25 颗神奇糖果。主线挂机时也可派队伍去地下通道远征。' }
];

const { onlineAnimStepMs, onlineFastStepMs, offlineMaxHours } = farmingData.mechanics;
const timing = `${onlineAnimStepMs.toLocaleString('en-US')} / ${onlineFastStepMs} ms`;
const rates = farmingData.farmingBench;

function shortCarryName(name: string) {
  return name.replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1');
}

const expCards = computed(() =>
  farmingData.endgameXCarryY.map((row) => {
    const hasDefeats = row.wipeRisk.some(({ defeats }) => defeats > 0) || row.offlineDefeats > 0;
    const hasSkips = row.wipeRisk.some(({ skips }) => skips > 0);
    return {
      ...row,
      carryNames: row.carryNamesZh.map(shortCarryName),
      stable: !hasDefeats && !hasSkips,
      stabilityLabel: hasDefeats ? (hasSkips ? '有败退和跳过' : '有败退') : hasSkips ? '有首领跳过' : '样本未见败退或跳过',
      riskText: row.wipeRisk.map(({ defeats, skips, attempts }) => `${defeats} 败退、${skips} 跳过 / ${attempts} 局`).join(' · '),
    };
  })
);
</script>

<template>
  <div class="farm-wrap">
    <!-- 移动端三栏切换（桌面端由顶栏切换） -->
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
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'belue'"
        class="pc-tab"
        :class="{ active: activeTab === 'belue' }"
        @click="activeTab = 'belue'"
      >
        刷靛莓果
      </button>
    </div>

    <!-- Tab 1：刷经验（带练升级地图） -->
    <template v-if="activeTab === 'exp'">
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 14px;">
          <span>带练升级推荐地图</span>
          <span class="pc-meta">出战位战斗经验 ×1.1 · 板凳位 ×1</span>
        </div>
        <ul class="farm-notes">
          <li>在线数值按 {{ timing }} 固定步长测算。浏览器前台还会等待战斗提示和动画。</li>
          <li>“+糖果均分”含战斗经验与喂糖经验。“含卖金币”包含卖掉同一批城镇经验糖果的收入。喂糖和出售只能选一种。</li>
          <li>在线败退和跳过按步长顺序展示。每档 {{ rates.onlineSeeds.length }} 组连续测试，每组 {{ rates.attemptsPerSeed }} 局。</li>
          <li>在线固定升级位为 Lv.5。离线按 {{ rates.offlineSeeds.length }} 组 {{ offlineMaxHours }} 小时结算测算，显示等级上限扣减前的经验。每只单次最多升 {{ farmingData.mechanics.offlineMaxLevels }} 级。</li>
          <li>主力均为 Lv.100。V 阶满口味的主力加满特攻、减物攻。</li>
        </ul>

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
                <span class="ec-role" :class="{ hot: c.id === 'giant-chasm' || c.id === 'giant-chasm-r5' || c.id === 'unova-league' }">
                  {{ c.role }}
                </span>
                <strong class="ec-map">{{ c.map }}</strong>
              </div>
              <div class="ec-head-pills">
                <span class="pc-badge pc-badge-neutral">带 {{ c.traineeCount }} 只</span>
                <span class="pc-badge" :class="c.stable ? 'pc-badge-ok' : 'pc-badge-warn'">
                  {{ c.stabilityLabel }}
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
                :caption="c.carryCaption"
                variant="avatar"
                size="md"
              />
              <div class="ec-bench-slot" :title="`其余 ${c.traineeCount} 个空位放入待升级宝可梦`">
                <span class="ec-bench-plus">+{{ c.traineeCount }}</span>
                <span class="ec-bench-lbl">升级位</span>
              </div>
            </div>

            <!-- 底段：三项并列指标卡（经验 / 金币 / 靛莓果） -->
            <div class="ec-kpis">
              <div class="ec-kpi">
                <span class="ec-kpi-lbl">单只经验 /h</span>
                <strong class="ec-kpi-val ok">{{ c.onlineXpPerY }}</strong>
                <span v-if="c.onlineXpWithCandy" class="ec-kpi-sub">+糖果均分 {{ c.onlineXpWithCandy }}</span>
              </div>
              <div class="ec-kpi">
                <span class="ec-kpi-lbl">含卖金币 /h</span>
                <strong class="ec-kpi-val">{{ c.onlineMoney }}</strong>
                <span class="ec-kpi-sub">{{ c.onlineMoney === c.onlineDirect ? '纯战斗直钱' : `直钱 ${c.onlineDirect}` }}</span>
              </div>
              <div class="ec-kpi">
                <span class="ec-kpi-lbl">靛莓果 /h</span>
                <strong class="ec-kpi-val" :class="c.belueOnline === '0 颗' ? 'muted' : 'belue'">{{ c.belueOnline }}</strong>
                <span v-if="c.belueOffline" class="ec-kpi-sub">{{ c.belueOffline }}</span>
              </div>
            </div>

            <div class="ec-foot">
              <span class="pc-meta">在线 {{ c.riskText }}</span>
              <span class="pc-meta">离线 {{ c.offlineSummary }} · {{ c.offlineDefeats }} 次败退</span>
              <span class="pc-meta">{{ c.note }}</span>
            </div>
          </article>
        </div>
      </div>
    </template>

    <!-- Tab 2：刷金币（6 人纯刷金币排行 + 5 项挂机设置） -->
    <template v-else-if="activeTab === 'gold'">
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>6 人纯刷金币小时收益排行</span>
          <span class="pc-meta">按 {{ onlineFastStepMs }} ms 档含卖金币排序 · 在线列按 {{ timing }} 固定步长测算</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table farm-table">
            <thead>
              <tr>
                <th>挂机地图</th>
                <th>档位</th>
                <th>平均步数 / 局</th>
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
        <ul class="farm-notes">
          <li>队伍顺序为超梦、阿尔宙斯、焰白酋雷姆、烈空坐、盖欧卡、固拉多。主力均为 Lv.100。</li>
          <li>满口味为 {{ farmingData.mechanics.tasteMax }} 点。烈空坐和固拉多加物攻、减特攻，其余主力加特攻、减物攻。</li>
          <li>城镇事件相隔至少 120 秒。#76 双龙道馆按 7 枚徽章结算掉落，没有特大经验糖果。</li>
          <li>兰萨果只增加直钱。离线捕捉每次多用 4.5 秒，速率按实际离线结算测算。</li>
        </ul>
      </div>
    </template>

    <!-- Tab 3：刷靛莓果（主线唯八可掉落地图排行 + 用途与补充来源） -->
    <template v-else>
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>主线挂机刷靛莓果小时产出排行</span>
          <span class="pc-meta">前置为本区 8 枚徽章 · 在线列按 {{ timing }} 固定步长测算</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table farm-table">
            <thead>
              <tr>
                <th>挂机地图</th>
                <th>档位</th>
                <th>城镇数</th>
                <th>在线城镇事件触发率</th>
                <th>在线靛莓果 /h</th>
                <th>离线靛莓果 /h</th>
                <th>8h 离线期望</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in farmingData.belueBerryBench" :key="`${row.map}-${row.tier}`">
                <td><strong>{{ row.map }}</strong></td>
                <td>{{ row.tier }}</td>
                <td>{{ row.towns }} 城镇</td>
                <td class="pc-num">{{ row.triggerRate }}</td>
                <td class="pc-num"><strong>{{ row.onlineBelue }}</strong></td>
                <td class="pc-num">{{ row.offlineBelue }}</td>
                <td class="pc-num"><strong>{{ row.offline8h }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul class="farm-notes">
          <li>表内 8 张地图的城镇事件可掉落靛莓果。普通宝箱无靛莓果。</li>
          <li>持有本区 8 枚徽章并解锁雾莲果后，每个城镇事件的靛莓果掉落率约为 {{ (rates.belueChance * 100).toFixed(2) }}%。#84 的 3 个城镇都触发时，至少掉 1 颗的概率约为 {{ (rates.belueAnyChasm * 100).toFixed(2) }}%。</li>
          <li>在线触发率按有城镇事件的生成局数计算。产量按实测到达的城镇道具节点估算，离线道具掉落率为在线的 {{ farmingData.mechanics.offlineItemRate * 100 }}%。</li>
          <li>队伍与满口味配置同刷金币表。离线一列按 {{ offlineMaxHours }} 小时结算测算。</li>
        </ul>
      </div>

      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>靛莓果用途与补充获取途径</span>
        </div>
        <div class="belue-tips-grid">
          <div v-for="tip in farmingData.belueBerryTips" :key="tip.title" class="tip-card">
            <strong class="tip-title">{{ tip.title }}</strong>
            <span class="tip-desc">{{ tip.desc }}</span>
          </div>
        </div>
      </div>
    </template>

    <!-- 三个页签共用的挂机必开设置（默认收起） -->
    <details class="pc-details farm-tips-fold">
      <summary>挂机必开设置（5 项通用设置，适用于刷经验 / 刷金币 / 刷靛莓果）</summary>
      <div class="tips-grid" style="margin-top: 12px;">
        <div v-for="tip in SHORT_TIPS" :key="tip.title" class="tip-card">
          <strong class="tip-title">{{ tip.title }}</strong>
          <span class="tip-desc">{{ tip.desc }}</span>
        </div>
      </div>
    </details>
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
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 640px) {
  .ec-kpis {
    grid-template-columns: 1fr;
  }
}

.ec-kpi {
  padding: 10px;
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
  font-size: 15px;
  font-weight: 800;
  color: var(--vp-c-text-1);
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}

.ec-kpi-val.ok {
  color: var(--pc-ok);
}

.ec-kpi-val.belue {
  color: var(--vp-c-indigo-1, #5b6ee1);
}

.ec-kpi-val.muted {
  color: var(--pc-muted);
}

.ec-kpi-sub {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
  line-height: 1.35;
}

.ec-foot {
  padding-top: 8px;
  border-top: 1px solid var(--pc-border);
  display: grid;
  gap: 4px;
}

.farm-notes {
  margin: 12px 0 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: var(--pc-fs-xs);
  line-height: 1.6;
  color: var(--pc-muted);
}

.farm-notes + .exp-grid {
  margin-top: 14px;
}

.farm-tips-fold {
  margin-top: 14px;
}

.farm-table {
  min-width: 740px;
}

.tips-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

.belue-tips-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 1080px) {
  .tips-grid,
  .belue-tips-grid {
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
</style>
