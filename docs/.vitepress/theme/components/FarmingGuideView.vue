<script setup lang="ts">
import { computed } from 'vue';
import farmingData from '../../data/farming.json';
import { farmingTab } from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';

const activeTab = farmingTab;

const SHORT_TIPS = [
  { title: '3× 速度与精简动画', desc: '开启 3× 速度并关闭特效动画可提速；离线野怪强制转糖果（每只 +4.5 秒）' },
  { title: '双树果叠加', desc: '兰萨果仅直钱 ×1.25（卖道具不加成）+ 凰梨果经验 ×1.25，上限 8h' },
  { title: '升级位设伙伴', desc: '板凳位设伙伴仍享 ×1.3 经验，并按击杀数送伙伴经验糖' },
  { title: '防离线溢出', desc: '离线单次最多升 12 级，低级建议在线带' },
  { title: '每日额外收益', desc: '糖果工厂（每日上限 25 神奇糖果）+ 地下通道远征' }
];

interface ExpSpotCard {
  id: string;
  featured: boolean;
  tag: string;
  map: string;
  carryIds: number[];
  carryNames: string[];
  carryAltIds: number[];
  carryAltNames: string[];
  carryCaption: string;
  traineeCount: number;
  expMain: string;
  expSub: string;
  goldMain: string;
  goldSub: string;
  belueMain: string;
  belueSub: string;
  belueZero: boolean;
  offlineText: string;
  stable: boolean;
}

function shortCarryName(name: string) {
  return name.replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1');
}

const ROLE_TAG: Record<string, string> = {
  'giant-chasm': '综合首推',
  'giant-chasm-r5': 'V 阶闪高配',
  'opelucid-2x4': '兼顾刷金币',
  'opelucid-1x5': '极限带 5 只',
  'victory-road-1x5': '单带高经验',
  'unova-league': '纯冲经验最快',
  'kanto-league': '离线冲级备选'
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
      offParts.length >= 2 ? `离线：直钱 ${offParts[0]} · ${offParts[1]} 经验/h` : `离线：${row.offlineSummary}`;

    const altIds = 'carryAltIds' in row && Array.isArray(row.carryAltIds) ? row.carryAltIds : [];
    const altNames = 'carryAltNamesZh' in row && Array.isArray(row.carryAltNamesZh) ? row.carryAltNamesZh : [];
    const carryCaption = 'carryCaption' in row && typeof row.carryCaption === 'string' ? row.carryCaption : '';
    const belueMain = 'belueOnline' in row && typeof row.belueOnline === 'string' ? row.belueOnline.trim() : '0 颗';
    const belueSub = 'belueOffline' in row && typeof row.belueOffline === 'string' ? row.belueOffline.trim() : '';

    return {
      id: row.id,
      featured: Boolean(row.featured),
      tag: ROLE_TAG[row.id] || row.role,
      map: row.map,
      carryIds: row.carryIds,
      carryNames: row.carryNamesZh.map(shortCarryName),
      carryAltIds: altIds,
      carryAltNames: altNames.map(shortCarryName),
      carryCaption,
      traineeCount: row.traineeCount,
      expMain,
      expSub,
      goldMain: sellGold,
      goldSub: sellGold === directGold ? '纯战斗直钱' : `直钱 ${directGold}`,
      belueMain,
      belueSub,
      belueZero: belueMain.replace(/\s+/g, '') === '0颗',
      offlineText,
      stable: row.wipeRisk === '0 / 0'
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
          <span class="pc-meta">出战每只得 110%、板凳每只得 100% 经验 · 合众 0 阶 Lv.5→100 约需 7,482 万 XP</span>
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
                <span class="ec-role" :class="{ hot: c.id === 'giant-chasm' || c.id === 'giant-chasm-r5' || c.id === 'unova-league' }">
                  {{ c.tag }}
                </span>
                <strong class="ec-map">{{ c.map }}</strong>
              </div>
              <div class="ec-head-pills">
                <span class="pc-badge pc-badge-neutral">带 {{ c.traineeCount }} 只</span>
                <span class="pc-badge" :class="c.stable ? 'pc-badge-ok' : 'pc-badge-warn'">
                  {{ c.stable ? '0 翻车' : '偶发翻车' }}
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
              <template v-for="(altId, aIdx) in c.carryAltIds" :key="`${c.id}-alt-${altId}`">
                <span class="ec-or-sep">或</span>
                <PokemonSlot
                  :id="altId"
                  :name="c.carryAltNames[aIdx]"
                  :caption="c.carryCaption"
                  variant="avatar"
                  size="md"
                />
              </template>
              <div class="ec-bench-slot" :title="`其余 ${c.traineeCount} 个空位放入待升级宝可梦`">
                <span class="ec-bench-plus">+{{ c.traineeCount }}</span>
                <span class="ec-bench-lbl">升级位</span>
              </div>
            </div>

            <!-- 底段：三项并列指标卡（经验 / 金币 / 靛莓果） -->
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
              <div class="ec-kpi">
                <span class="ec-kpi-lbl">靛莓果 /h</span>
                <strong class="ec-kpi-val" :class="c.belueZero ? 'muted' : 'belue'">{{ c.belueMain }}</strong>
                <span v-if="c.belueSub" class="ec-kpi-sub">{{ c.belueSub }}</span>
              </div>
            </div>

            <div class="ec-foot">
              <span class="pc-meta">{{ c.offlineText }}</span>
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
          <span class="pc-meta">在线列：3× 开动画 / 关动画 · 吃兰萨果仅直钱 ×1.25（卖道具不加成）</span>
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
        <ul class="farm-notes">
          <li>测算基准：6 神兽队（超梦 / 阿尔宙斯 / 焰白酋雷姆 / 烈空坐 / 盖欧卡 / 固拉多），升阶上限为 R5。</li>
          <li>城镇事件有 2 分钟全局冷却，单局不足 120 秒时隔局触发；#76 双龙馆仅 7 徽章，城镇糖果不含特大糖。</li>
          <li>离线遇已拥有野怪强制转糖果（每只 +4.5 秒），0 野怪图 #57 银河队基地离线直钱追平 #76 双龙道馆。</li>
        </ul>
      </div>
    </template>

    <!-- Tab 3：刷靛莓果（主线唯八可掉落地图排行 + 用途与补充来源） -->
    <template v-else>
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>主线挂机刷靛莓果小时产出排行</span>
          <span class="pc-meta">前置：本区 8 徽章 · 城镇事件 2.82% 掉率（2 分钟冷却）· 离线道具率 0.5×</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table farm-table">
            <thead>
              <tr>
                <th>挂机地图</th>
                <th>档位</th>
                <th>城镇数</th>
                <th>在线触发率</th>
                <th>在线靛莓果 /h</th>
                <th>离线靛莓果 /h</th>
                <th>8h 离线期望</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in farmingData.belueBerryBench" :key="`${row.map}-${row.tier}`">
                <td><strong>{{ row.map }}</strong></td>
                <td>{{ row.tier }}</td>
                <td>{{ row.towns }}</td>
                <td class="pc-num">{{ row.triggerRate }}</td>
                <td class="pc-num"><strong>{{ row.onlineBelue }}</strong></td>
                <td class="pc-num">{{ row.offlineBelue }}</td>
                <td class="pc-num"><strong>{{ row.offline8h }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul class="farm-notes">
          <li>全游戏 84 章中仅这 8 张“8 徽章 + 含城镇事件”地图掉落靛莓果，普通宝箱不掉落。</li>
          <li>#84 巨人洞窟是唯一 3 城镇地图，单次触发掉率 8.45%，效率约为其余 1 城镇地图（2.82%）的 3 倍。</li>
          <li>#76 双龙馆、#57 银河队基地（仅 7 徽章）与 #78–83 合众联盟、#10–14 关都联盟（0 城镇）均不掉落。</li>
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

.ec-or-sep {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 2px;
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--pc-muted);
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
  display: flex;
  align-items: center;
  justify-content: space-between;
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
