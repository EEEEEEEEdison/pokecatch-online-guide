<script setup lang="ts">
import { computed } from 'vue';
import { withBase } from 'vitepress';
import farmingData from '../../data/farming.json';
import { farmingTab } from '../utils/pageContext';
import { useLocale } from '../utils/i18n';
import PokemonSlot from './PokemonSlot.vue';

const activeTab = farmingTab;
const { isEn, t, tf, localePath, pokeName } = useLocale();

const SHORT_TIPS = computed(() => [
  {
    title: t('3× 速度与精简动画', '3× Speed & Minimal Animations'),
    desc: t(
      '开启 3× 速度并关闭特效动画可提速；离线野怪强制转糖果（每只 +4.5 秒）',
      'Enable 3× speed and disable battle FX; offline wild encounters convert to Candy (+4.5s each)'
    )
  },
  {
    title: t('双树果叠加', 'Dual Berry Stack'),
    desc: t(
      '兰萨果仅直钱 ×1.25（卖道具不加成）+ 凰梨果经验 ×1.25，上限 8h',
      'Lansat Berry gives ×1.25 direct Gold (not item sells) + Pinap Berry ×1.25 Exp, 8h cap'
    )
  },
  {
    title: t('升级位设伙伴', 'Set Trainee as Buddy'),
    desc: t(
      '板凳位设伙伴仍享 ×1.3 经验，并按击杀数送伙伴经验糖',
      'Even benched Buddies get ×1.3 Exp and earn Buddy Candy per KO'
    )
  },
  {
    title: t('防离线溢出', 'Offline Cap Guard'),
    desc: t(
      '离线单次最多升 12 级，低级建议在线带',
      'Offline mode caps at +12 levels per session; level low-level Pokémon online'
    )
  },
  {
    title: t('每日额外收益', 'Daily Bonus Modes'),
    desc: t(
      '糖果工厂（每日上限 25 神奇糖果）+ 地下通道远征',
      'Candy Factory (25 Rare Candies/day) + Underground Expeditions'
    )
  }
]);

const MAP_NAME_EN: Record<string, string> = {
  '#84 合众·巨人洞窟（夜）': '#84 Unova · Giant Chasm (Night)',
  '#76 合众·传说徽章（双龙馆）': '#76 Unova · Legend Badge (Opelucid Gym)',
  '#78–83 合众联盟（6 连战）': '#78–83 Unova League (6-Stage Gauntlet)',
  '#84 合众·巨人洞窟（夜·黑色市）': '#84 Unova · Giant Chasm (Night · Black City)',
  '#84 合众·巨人洞窟（昼·白森林）': '#84 Unova · Giant Chasm (Day · White Forest)',
  '#76 合众·传说徽章（双龙道馆）': '#76 Unova · Legend Badge (Opelucid Gym)',
  '#77 合众·冠军之路': '#77 Unova · Victory Road',
  '#57 神奥·银河队基地（0 野怪）': '#57 Sinnoh · Team Galactic HQ (0 Wild)'
};

const TIER_EN: Record<string, string> = {
  'Rank 5 闪': 'Rank 5 Shiny',
  'Rank 0 非闪': 'Rank 0 Non-Shiny',
  'Rank 0 / 5': 'Rank 0 / 5'
};

interface ExpSpotCard {
  id: string;
  featured: boolean;
  tag: string;
  map: string;
  carryIds: number[];
  carryNames: string[];
  carryAltIds: number[];
  carryAltNames: string[];
  traineeCount: number;
  expMain: string;
  expSub: string;
  goldMain: string;
  goldSub: string;
  offlineText: string;
  stable: boolean;
}

function shortCarryName(name: string) {
  return name.replace(/^酋雷姆[（(](焰白酋雷姆|暗黑酋雷姆)[）)]$/, '$1');
}

const ROLE_TAG: Record<string, { zh: string; en: string }> = {
  'giant-chasm': { zh: '综合首推', en: 'Best Overall' },
  'opelucid-2x4': { zh: '兼顾刷金币', en: 'Gold + Exp' },
  'opelucid-1x5': { zh: '极限带 5 只', en: 'Max 5 Trainees' },
  'unova-league': { zh: '纯冲经验最快', en: 'Fastest Pure Exp' }
};

function fmtNumUnitEn(s: string) {
  return s
    .replace(/([\d,.]+)\s*亿/g, (_, num) => {
      const v = parseFloat(num.replace(/,/g, '')) * 100;
      return `${Number.isInteger(v) ? v : v.toFixed(1)}M`;
    })
    .replace(/([\d,.]+)\s*万/g, (_, num) => {
      const v = parseFloat(num.replace(/,/g, '')) * 10;
      if (v >= 1000) return `${(v / 1000).toFixed(2).replace(/\.?0+$/, '')}M`;
      return `${Math.round(v)}k`;
    })
    .replace(/\/关/g, '/stage')
    .replace(/糖果均分/g, 'Candy split')
    .replace(/(\d+)\s*只总计/g, '$1-mon total')
    .replace(/只总计/g, ' total')
    .replace(/每只/g, 'each')
    .replace(/只/g, '');
}

const expCards = computed<ExpSpotCard[]>(() =>
  farmingData.endgameXCarryY.map((row) => {
    const moneyParts = row.onlineMoney.split('/').map((s) => s.trim().replace(/\s+/g, ''));
    const directGold = moneyParts[0] || '';
    const sellGold = moneyParts[1] || directGold;

    const xpMatch = row.onlineXpPerY.match(/^([^（(]+)(?:[（(]([^）)]+)[）)])?/);
    const expMainRaw = (xpMatch?.[1] || row.onlineXpPerY).trim().replace(/\s+/g, '');
    const expSubRaw = (xpMatch?.[2] || '').trim().replace(/\s+/g, '');

    const offParts = row.offlineSummary.split('/').map((s) => s.trim().replace(/\s+/g, ''));
    const offlineText = isEn.value
      ? offParts.length >= 2
        ? `Offline: ${fmtNumUnitEn(offParts[0])} direct · ${fmtNumUnitEn(offParts[1])} Exp/h`
        : `Offline: ${fmtNumUnitEn(row.offlineSummary)}`
      : offParts.length >= 2
        ? `离线：直钱 ${offParts[0]} · ${offParts[1]} 经验/h`
        : `离线：${row.offlineSummary}`;

    const altIds = 'carryAltIds' in row && Array.isArray(row.carryAltIds) ? row.carryAltIds : [];
    const altNames = 'carryAltNamesZh' in row && Array.isArray(row.carryAltNamesZh) ? row.carryAltNamesZh : [];

    const roleObj = ROLE_TAG[row.id];
    const directOut = isEn.value ? fmtNumUnitEn(directGold) : directGold;
    const sellOut = isEn.value ? fmtNumUnitEn(sellGold) : sellGold;

    return {
      id: row.id,
      featured: Boolean(row.featured),
      tag: roleObj ? (isEn.value ? roleObj.en : roleObj.zh) : row.role,
      map: isEn.value ? MAP_NAME_EN[row.map] || row.map : row.map,
      carryIds: row.carryIds,
      carryNames: row.carryIds.map((id, i) => pokeName(id, shortCarryName(row.carryNamesZh[i]))),
      carryAltIds: altIds,
      carryAltNames: altIds.map((id, i) => pokeName(id, shortCarryName(altNames[i]))),
      traineeCount: row.traineeCount,
      expMain: isEn.value ? fmtNumUnitEn(expMainRaw) : expMainRaw,
      expSub: isEn.value ? fmtNumUnitEn(expSubRaw) : expSubRaw,
      goldMain: sellOut,
      goldSub: sellOut === directOut ? t('纯战斗直钱', 'Pure Battle Gold') : tf('直钱 {g}', 'Direct {g}', { g: directOut }),
      offlineText,
      stable: row.wipeRisk === '0 / 0'
    };
  })
);

const trMap = (m: string) => (isEn.value ? MAP_NAME_EN[m] || m : m);
const trTier = (tr: string) => (isEn.value ? TIER_EN[tr] || tr : tr);
const trVal = (v: string) => (isEn.value ? fmtNumUnitEn(v) : v);
</script>

<template>
  <div class="farm-wrap">
    <!-- 移动端双栏切换（桌面端由顶栏切换） -->
    <div class="pc-tabs pc-mobile-only" role="tablist" :aria-label="t('挂机目标切换', 'Farming Goal')" style="margin-bottom: 12px;">
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'exp'"
        class="pc-tab"
        :class="{ active: activeTab === 'exp' }"
        @click="activeTab = 'exp'"
      >
        {{ t('刷经验', 'Exp Farming') }}
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'gold'"
        class="pc-tab"
        :class="{ active: activeTab === 'gold' }"
        @click="activeTab = 'gold'"
      >
        {{ t('刷金币', 'Gold Farming') }}
      </button>
    </div>

    <!-- Tab 1：刷经验（带练升级地图 + 糖果工厂） -->
    <template v-if="activeTab === 'exp'">
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 14px;">
          <span>{{ t('带练升级推荐地图', 'Recommended Exp Carry Spots') }}</span>
          <span class="pc-meta">
            {{
              t(
                '出战每只得 110%、板凳每只得 100% 经验 · 合众 0 阶 Lv.5→100 约需 7,482 万 XP',
                'Active slots gain 110% Exp, bench 100% · Unova Lv.5→100 needs ~74.82M XP'
              )
            }}
          </span>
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
                <span class="pc-badge pc-badge-neutral">{{ tf('带 {n} 只', '{n} Trainees', { n: c.traineeCount }) }}</span>
                <span class="pc-badge" :class="c.stable ? 'pc-badge-ok' : 'pc-badge-warn'">
                  {{ c.stable ? t('0 翻车', '0% Wipe') : t('偶发翻车', 'Rare Wipe') }}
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
              <template v-for="(altId, aIdx) in c.carryAltIds" :key="`${c.id}-alt-${altId}`">
                <span class="ec-or-sep">{{ t('或', 'or') }}</span>
                <PokemonSlot
                  :id="altId"
                  :name="c.carryAltNames[aIdx]"
                  variant="avatar"
                  size="md"
                />
              </template>
              <div class="ec-bench-slot" :title="tf('其余 {n} 个空位放入待升级宝可梦', 'Put {n} trainees in remaining slots', { n: c.traineeCount })">
                <span class="ec-bench-plus">+{{ c.traineeCount }}</span>
                <span class="ec-bench-lbl">{{ t('升级位', 'Trainees') }}</span>
              </div>
            </div>

            <!-- 底段：干净双指标卡 -->
            <div class="ec-kpis">
              <div class="ec-kpi">
                <span class="ec-kpi-lbl">{{ t('单只经验 /h', 'Exp / Trainee /h') }}</span>
                <strong class="ec-kpi-val ok">{{ c.expMain }}</strong>
                <span v-if="c.expSub" class="ec-kpi-sub">{{ c.expSub }}</span>
              </div>
              <div class="ec-kpi">
                <span class="ec-kpi-lbl">{{ t('含卖金币 /h', 'Gold incl. Sells /h') }}</span>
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
          <span class="pc-tag">{{ t('纯冲级备选：关都联盟 #10–14（离线经验 +33% 且 0 翻车，金币约减半；在线建议 3 主力防翻车）', 'Pure Exp Alt: Kanto League #10–14 (+33% offline Exp, 0 wipes, ~half Gold; use 3 carries online)') }}</span>
          <span class="pc-tag">{{ t('单主力微调：#77 冠军之路 1 带 5（单只在线经验 +23%，直钱 -15%）', 'Solo Carry: #77 Victory Road 1+5 (+23% Exp per trainee, -15% direct Gold)') }}</span>
          <span class="pc-tag">{{ t('巨人洞窟主力升至 V 阶闪后可减至 2 主力带 4 只，在线与离线均 0 翻车', 'Giant Chasm drops to 2 Shiny R5 carries + 4 trainees with 0 wipes online & offline') }}</span>
          <a class="pc-tag quick-link-tag" :href="withBase(localePath('/guide/candy-factory'))">
            {{ t('每日糖果工厂 6 人爬塔配队 →', 'Daily Candy Factory 6-Mon Teams →') }}
          </a>
        </div>
      </div>
    </template>

    <!-- Tab 2：刷金币（6 人纯刷金币排行 + 5 项挂机设置） -->
    <template v-else>
      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>{{ t('6 人纯刷金币小时收益排行', '6-Mon Gold/Hour Rankings') }}</span>
          <span class="pc-meta">
            {{
              t(
                '在线列：3× 开动画 / 关动画 · 吃兰萨果仅直钱 ×1.25（卖道具不加成）',
                'Online: 3× Anim On / Anim Off · Lansat Berry boosts direct Gold ×1.25 only'
              )
            }}
          </span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table farm-table">
            <thead>
              <tr>
                <th>{{ t('挂机地图', 'Stage') }}</th>
                <th>{{ t('档位', 'Build') }}</th>
                <th>{{ t('步数', 'Steps') }}</th>
                <th>{{ t('在线直钱 /h', 'Online Direct /h') }}</th>
                <th>{{ t('在线含卖 /h', 'Online + Sell /h') }}</th>
                <th>{{ t('离线直钱 /h', 'Offline Direct /h') }}</th>
                <th>{{ t('离线含卖 /h', 'Offline + Sell /h') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in farmingData.pureMoneyBench" :key="`${row.map}-${row.tier}`">
                <td><strong>{{ trMap(row.map) }}</strong></td>
                <td>{{ trTier(row.tier) }}</td>
                <td class="pc-num">{{ trVal(row.steps) }}</td>
                <td class="pc-num">{{ trVal(row.onlineDirect) }}</td>
                <td class="pc-num"><strong>{{ trVal(row.onlineWithSell) }}</strong></td>
                <td class="pc-num">{{ trVal(row.offlineDirect) }}</td>
                <td class="pc-num"><strong>{{ trVal(row.offlineWithSell) }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="quick-notes">
          <span class="pc-tag">{{ t('测算基准：6 神兽队（超梦 / 阿尔宙斯 / 焰白酋雷姆 / 烈空坐 / 盖欧卡 / 固拉多），升阶上限为 Rank 5（V 阶）', 'Baseline: 6 Legendaries (Mewtwo / Arceus / White Kyurem / Rayquaza / Kyogre / Groudon), capped at Rank 5') }}</span>
          <span class="pc-tag">{{ t('城镇事件有 2 分钟全局冷却，单局不足 120 秒时隔局触发；#76 双龙馆仅 7 徽章，城镇糖果不含特大糖', 'Town events have a 2-min global cooldown; #76 Opelucid Gym has only 7 badges so town candy excludes XL') }}</span>
          <span class="pc-tag">{{ t('离线遇已拥有野怪强制转糖果（每只 +4.5 秒），0 野怪图 #57 银河队基地离线直钱追平 #76 双龙道馆', 'Offline owned wild spawns convert to Candy (+4.5s each); 0-wild #57 Galactic HQ matches #76 Opelucid offline direct Gold') }}</span>
        </div>
      </div>

      <div class="pc-panel">
        <div class="pc-section-title" style="margin-bottom: 12px;">
          <span>{{ t('挂机必开设置', 'Essential AFK Settings') }}</span>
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

.quick-link-tag {
  text-decoration: none;
  color: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  font-weight: 600;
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
</style>
