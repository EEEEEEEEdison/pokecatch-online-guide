<script setup lang="ts">
import { computed, ref } from 'vue';
import priorityData from '../../data/priority.json';
import { priorityTier } from '../utils/pageContext';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import PokemonSlot from './PokemonSlot.vue';

const { t, tf, isEn, pokeName } = useLocale();
const { trTerm, trSceneTag, trTargetBuild } = useDomainI18n();

const GROWTH_ITEM_EN: Record<string, string> = {
  '异色（闪光）': 'Shiny',
  '满口味性格（Taste）': 'Max Flavor (Taste)',
  '地下宝石 Rank 1': 'Underground Gem Rank 1',
  '地下宝石 Rank 2': 'Underground Gem Rank 2',
  '地下宝石 Rank 3': 'Underground Gem Rank 3',
  '地下宝石 Rank 4': 'Underground Gem Rank 4',
  '地下宝石 Rank 5（满阶）': 'Underground Gem Rank 5 (Max)'
};

const GROWTH_EXTRA_EN: Record<string, string> = {
  '培育屋产糖果效率 ×10；普通宠孵蛋易获取': '×10 Daycare Candy generation; easy to breed Shiny on non-Legendaries.',
  '对战塔商店 20 BP 换口味糖，性价比极高': '20 BP Pokéblocks in Battle Tower Shop; highest early cost-efficiency.',
  '突破精英 I 骑拉帝纳/捷克罗姆硬门槛关键档': 'Key threshold for Elite I Giratina / Zekrom prerequisites.',
  '突破精英 III/IV 盖诺赛克特硬门槛，解锁全卡带': 'Required for Elite III/IV Genesect drives & late-stage unlocks.',
  '终局高层对战塔 / 地下大洞窟深层冲榜': 'High-floor Battle Tower & deep Underground pushing.',
  '高难精英 IV/V 速刷与世界 Boss 冲分': 'Elite IV/V farming & World Boss leaderboard pushing.',
  '全属性直接翻倍；每阶升级经验需求 ×1.5': 'Doubles all base stats (EXP requirement scales ×1.5 per rank).'
};

function trGrowthItem(s: string): string {
  return isEn.value ? GROWTH_ITEM_EN[s] || trTerm(s) : s;
}

function trGrowthExtra(s: string): string {
  return isEn.value ? GROWTH_EXTRA_EN[s] || trTerm(s) : s;
}

function trStatMult(s: string): string {
  if (!isEn.value) return s;
  return s
    .replace('全属性直接翻倍；每阶升级经验需求 ×1.5', 'All stats ×2.01 (EXP ×1.5/rank)')
    .replace('主攻或速度单项最高', 'Atk/SpA/Spe up to')
    .replace('全属性', 'All stats');
}

function trBreedNoteText(note: string): string {
  if (!isEn.value || !note) return note;
  const fixed: Record<string, string> = {
    '培育屋可孵蛋（异色亲代 1/16，配靛莓果 1/8）': 'Breedable in Daycare (1/16 Shiny parent, 1/8 with Belue Berry)',
    '完成任务后培育屋可孵蛋（异色亲代 1/16，配靛莓果 1/8）': 'Breedable after quest completion (1/16 Shiny parent, 1/8 with Belue Berry)',
    '传说不可孵蛋（优先宝石升阶）': 'Legendaries cannot breed (prioritize Gem Rank upgrades)',
    '培育屋禁产蛋名单（仅野生/定点刷闪）': 'Unbreedable list (wild / static Shiny only)',
    '仅产霏欧纳蛋，无法通过孵蛋产出玛纳霏本体': 'Produces Phione Eggs only; cannot breed Manaphy itself',
    '无法生蛋（只能野生或活动/系统直接刷闪）': 'Cannot breed (wild/event/system Shiny only)'
  };
  return fixed[note] || trTerm(note);
}

const props = withDefaults(
  defineProps<{
    mode?: 'all' | 'shiny' | 'rank';
  }>(),
  {
    mode: 'all'
  }
);

const activeTab = ref<'regular' | 'legend' | 'growth'>(
  props.mode === 'rank' ? 'legend' : 'regular'
);
const tierFilter = priorityTier;
const query = ref('');

const effectiveListType = computed<'regular' | 'legend' | 'growth'>(() => {
  if (props.mode === 'shiny') return 'regular';
  if (props.mode === 'rank') return 'legend';
  return activeTab.value;
});

// 识别当前榜单中出现频率最高的通用孵蛋说明，提至列表顶部展示一次
const sharedBreedNote = computed(() => {
  const src = effectiveListType.value === 'regular' ? priorityData.regularPriority : priorityData.legendPriority;
  const counts = new Map<string, number>();
  for (const item of src) {
    if (!item.breedNote) continue;
    counts.set(item.breedNote, (counts.get(item.breedNote) || 0) + 1);
  }
  let topNote = '';
  let topCnt = 0;
  for (const [note, cnt] of counts.entries()) {
    if (cnt > topCnt) {
      topNote = note;
      topCnt = cnt;
    }
  }
  return topCnt >= Math.ceil(src.length * 0.5) ? topNote : '';
});

const currentList = computed(() => {
  const src = effectiveListType.value === 'regular' ? priorityData.regularPriority : priorityData.legendPriority;
  const q = query.value.trim().toLowerCase();
  return src.filter((item) => {
    if (tierFilter.value !== 'all' && item.tier !== tierFilter.value) return false;
    if (!q) return true;
    return (
      item.nameZh.toLowerCase().includes(q) ||
      pokeName(item.id, item.nameZh).toLowerCase().includes(q) ||
      item.reasons.some((r) => r.toLowerCase().includes(q) || trSceneTag(r).toLowerCase().includes(q)) ||
      item.targetBuild.toLowerCase().includes(q) ||
      trTargetBuild(item.targetBuild).toLowerCase().includes(q)
    );
  });
});

function clearFilters() {
  tierFilter.value = 'all';
  query.value = '';
}
</script>

<template>
  <div class="prio-wrap">
    <!-- 顶部核心结论 KPI -->
    <div class="pc-panel">
      <div class="pc-hero-banner" style="margin-bottom: 0;">
        <div class="banner-copy">
          <template v-if="mode === 'shiny'">
            <div class="pc-meta">{{ t('异色推荐 · 非传说孵蛋与培育排序', 'Shiny Priority · Non-Legendary Breeding & Hatching') }}</div>
            <h3 class="banner-title">{{ t('核心非传说同步孵蛋刷闪（+10% 全属性），搭配满口味（+20%）见效最快', 'Breed core non-Legendaries for Shiny (+10% all stats) alongside Max Flavor (+20%) for fastest gains') }}</h3>
            <div class="banner-sub">
              {{ t('培育屋异色亲代出闪率 1/16（6.25%），给百变怪喂靛莓果翻倍至 1/8（12.5%）；优先投入精英前置与通池高复用非传说。', 'Daycare shiny-parent rate is 1/16 (6.25%), doubled to 1/8 (12.5%) by feeding Belue Berry to Ditto. Prioritize Elite-prereq and versatile non-Legendaries.') }}
            </div>
          </template>
          <template v-else-if="mode === 'rank'">
            <div class="pc-meta">{{ t('进阶优先 · 传说 / 幻兽宝石升阶排序', 'Rank-Up Priority · Legendary & Mythical Gem Upgrades') }}</div>
            <h3 class="banner-title">{{ t('传说无法孵蛋，优先投入地下宝石 Rank 1~2（×1.15~1.32），核心输出拉至 R3~R5', 'Legendaries cannot breed — invest Underground Gems to R1–R2 (×1.15–×1.32) first, then push core carries to R3–R5') }}</h3>
            <div class="banner-sub">
              {{ t('宝石每阶乘算 ×1.15，R5 满阶达 ×2.01（面板翻倍）；单价按稀有度分层，优先投资神兽通池与刷图双栖主力。', 'Each Rank multiplies stats by ×1.15 up to ×2.01 at R5. Shard cost scales by gem tier — prioritize versatile dual-mode carries.') }}
            </div>
          </template>
          <template v-else>
            <div class="pc-meta">{{ t('养成收益排序', 'Progression Upgrade Priority') }}</div>
            <h3 class="banner-title">{{ t('满口味（+20% 单项）与宝石 Rank 1~2（×1.15~1.32）见效最快，核心非传说同步孵蛋刷闪', 'Max Flavor (+20%) and Gem R1–R2 (×1.15–×1.32) deliver the quickest power spikes while breeding non-Legendaries for Shiny') }}</h3>
            <div class="banner-sub">
              {{ t('培育屋异色亲代出闪率 1/16（6.25%），给百变怪喂靛莓果翻倍至 1/8（12.5%）；传说无法孵蛋，优先投入地下宝石升阶。', 'Daycare shiny-parent rate is 1/16 (6.25%), or 1/8 (12.5%) with Ditto + Belue Berry. Legendaries cannot breed — invest Underground Gems instead.') }}
            </div>
          </template>
        </div>
        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('异色全属性', 'Shiny Stats') }}</div>
            <div class="pc-kpi-val">+10%</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('满口味单项', 'Max Flavor') }}</div>
            <div class="pc-kpi-val">+20%</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">{{ t('宝石满阶 R5', 'Gem Max R5') }}</div>
            <div class="pc-kpi-val">×2.01</div>
          </div>
        </div>
      </div>
    </div>

    <div class="pc-panel">
      <!-- 仅旧汇总页显示 3 个 Tab -->
      <div v-if="mode === 'all'" class="pc-tabs" role="tablist" :aria-label="t('养成优先级榜单切换', 'Switch priority tab')">
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'regular'"
          class="pc-tab"
          :class="{ active: activeTab === 'regular' }"
          @click="activeTab = 'regular'"
        >
          {{ tf('非传说培育与升阶榜（{n}）', 'Non-Legendary List ({n})', { n: priorityData.regularPriority.length }) }}
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'legend'"
          class="pc-tab"
          :class="{ active: activeTab === 'legend' }"
          @click="activeTab = 'legend'"
        >
          {{ tf('传说 / 幻兽升阶榜（{n}）', 'Legendary / Mythical List ({n})', { n: priorityData.legendPriority.length }) }}
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'growth'"
          class="pc-tab"
          :class="{ active: activeTab === 'growth' }"
          @click="activeTab = 'growth'"
        >
          {{ t('数值收益表 & 地下洞窟刷宝石队', 'Stat Multiplier Table & Daycare Mechanics') }}
        </button>
      </div>

      <!-- 优先级榜单 -->
      <template v-if="effectiveListType !== 'growth'">
        <div class="pc-controls">
          <input
            v-model="query"
            class="pc-input"
            type="search"
            :placeholder="t('搜索宝可梦或用途，例如：精英', 'Search Pokémon or role, e.g. Elite')"
            :aria-label="t('搜索宝可梦或用途', 'Search Pokémon or role')"
          />

          <span class="pc-meta">
            {{ tf('当前显示 {n} 只', 'Showing {n}', { n: currentList.length }) }}{{ tierFilter !== 'all' ? ` (${tierFilter})` : '' }}
          </span>

          <button v-if="tierFilter !== 'all' || query" type="button" class="pc-btn pc-btn-sm" @click="clearFilters">
            {{ t('清空筛选', 'Clear Filters') }}
          </button>
        </div>

        <div v-if="sharedBreedNote" class="shared-note">
          {{ tf('通用说明：本榜条目默认{note}；特殊例外将在对应条目下方单独注明。', 'Note: Entries default to: {note}. Exceptions are noted below individual cards.', { note: trBreedNoteText(sharedBreedNote) }) }}
        </div>

        <div v-if="!currentList.length" class="pc-empty">
          {{ t('没有匹配的推荐对象。清空筛选条件后可查看全部优先级榜单。', 'No matching entries. Clear filters to show all.') }}
        </div>

        <div v-else class="prio-list">
          <div
            v-for="item in currentList"
            :key="item.id"
            class="prio-card"
            :class="`tier-${item.tier.toLowerCase()}`"
          >
            <div class="prio-left">
              <span class="tier-badge" :class="`tb-${item.tier.toLowerCase()}`">{{ item.tier }}</span>
              <PokemonSlot
                :id="item.id"
                :name="item.nameZh"
                :sub-text="item.typesZh.map((tz) => trTerm(tz)).join(' / ')"
                variant="inline"
              />
            </div>

            <div class="prio-mid">
              <div class="build-line">
                <span class="build-label">{{ t('目标练度：', 'Target Build: ') }}</span>
                <strong>{{ trTargetBuild(item.targetBuild) }}</strong>
              </div>
              <div class="reason-tags">
                <span v-for="r in item.reasons" :key="r" class="pc-tag">
                  {{ trSceneTag(r) }}
                </span>
              </div>
              <div v-if="item.breedNote && item.breedNote !== sharedBreedNote" class="breed-note">
                {{ trBreedNoteText(item.breedNote) }}
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 异色推荐专属补充：培育屋机制 -->
      <div v-if="mode === 'shiny' || effectiveListType === 'growth'" class="pc-section-box">
        <div class="pc-section-title">
          <span>{{ t('培育屋刷异色核心机制', 'Daycare Shiny Breeding Mechanics') }}</span>
        </div>
        <ul class="mech-list">
          <li><strong>{{ t('解锁条件', 'Unlock') }}</strong>{{ t('：', ': ') }}{{ t(priorityData.pensionMechanics.unlock, 'Unlocks in Chapter 2') }}.</li>
          <li><strong>{{ t('闪光概率跃升', 'Shiny Rate Progression') }}</strong>{{ t('：', ': ') }}{{ tf('野生 {w} → 培育屋基础孵蛋 {b} → 异色亲代 {s} → 异色亲代 + 靛莓果 {sb}', 'Wild {w} → Daycare Base {b} → Shiny Parent {s} → Shiny Parent + Belue Berry {sb}', {
            w: isEn ? '1 / 2048 (0.049%)' : priorityData.pensionMechanics.wildShinyRate,
            b: isEn ? '1 / 512 (0.195%, 4× Wild)' : priorityData.pensionMechanics.eggBaseShinyRate,
            s: isEn ? '1 / 16 (6.25%, Shiny Parent)' : priorityData.pensionMechanics.eggShinyParentRate,
            sb: isEn ? '1 / 8 (12.5%, Shiny Parent + Belue Berry on Ditto ×2)' : priorityData.pensionMechanics.eggShinyParentWithBerry
          }) }}</li>
          <li><strong>{{ t('靛莓果来源', 'Belue Berry Source') }}</strong>{{ t('：', ': ') }}{{ t(priorityData.pensionMechanics.belueBerrySource, 'Bought in Shard Shop or farmed from Underground chests / drops') }}</li>
          <li><strong>{{ t('孵蛋周期与等待队列（v0.5.191）', 'Egg Cycle & Waiting Queue (v0.5.191)') }}</strong>{{ t('：', ': ') }}{{ tf('产蛋 {e} 小时 + 孵化 {h} 小时（配合异色亲代产糖果效率 ×10）。孵化器已满时，剧情/刷图掉蛋（含第 70 章大晴天首访必掉的燃烧虫蛋）会自动进入等待队列，空出蛋位后自动开始孵化。', 'Egg laying {e}h + Hatching {h}h (Shiny parents yield ×10 Candy rate). When incubators are full, story/zone Egg drops (including Ch.70 Sunny first-visit Larvesta Egg) enter a waiting queue automatically.', {
            e: priorityData.pensionMechanics.eggTimeHours,
            h: priorityData.pensionMechanics.hatchTimeHours
          }) }}</li>
          <li><strong>{{ t('糖果与经验产出', 'Candy & EXP Output') }}</strong>{{ t('：', ': ') }}{{ tf('产出周期 CANDY_MIN 已由 10 分钟缩短至 {m} 分钟，家族经验与糖果产出速度翻倍。', 'CANDY_MIN interval shortened from 10 min to {m} min, doubling family EXP and Candy yield.', { m: priorityData.pensionMechanics.candyIntervalMin }) }}</li>
          <li><strong>{{ t('双百变怪与任务宠孵蛋（v0.5.20~v0.5.21）', '2nd Ditto & Quest Breeding (v0.5.20–v0.5.21)') }}</strong>{{ t('：', ': ') }}{{ t('百变怪永久拥有 2 个槽位（第 2 只作为普通亲代产百变怪蛋并赚取家族经验）；花岩怪、洛托姆及其 5 种形态完成各自任务后均已开放孵蛋，洛托姆形态孵出同形态。', 'Ditto permanently has 2 slots (the 2nd acts as a regular parent laying Ditto Eggs & earning family EXP). Spiritomb, Rotom, and all 5 Rotom forms can breed once their quests are completed, and Rotom forms hatch the same form.') }}</li>
          <li><strong>{{ t('禁止产蛋名单', 'Unbreedable List') }}</strong>{{ t('：', ': ') }}{{ isEn ? priorityData.pensionMechanics.noEggNames.map((n) => trTerm(n)).join(', ') + ' (plus standard Legendaries & Mythicals; Manaphy produces Phione Eggs).' : priorityData.pensionMechanics.noEggNames.join('、') + '（以及常规传说/幻兽；玛纳霏可产霏欧纳蛋）。' }}</li>
        </ul>
      </div>

      <!-- 进阶优先专属补充：全养成数值收益表 -->
      <div v-if="mode === 'rank' || effectiveListType === 'growth'" class="pc-section-box">
        <div class="pc-section-title">
          <span>{{ t('全养成系统数值收益对照', 'Progression Multiplier Reference') }}</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table growth-table">
            <thead>
              <tr>
                <th>{{ t('养成项目', 'System') }}</th>
                <th>{{ t('面板增益', 'Stat Gain') }}</th>
                <th>{{ t('实战定位与说明', 'Role & Notes') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="g in priorityData.growthTable" :key="g.item">
                <td><strong>{{ trGrowthItem(g.item) }}</strong></td>
                <td><span class="pc-badge pc-badge-ok">{{ trStatMult(g.statMult) }}</span></td>
                <td>{{ trGrowthExtra(g.extra) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.banner-copy {
  flex: 1 1 360px;
  min-width: 0;
}

.banner-title {
  margin: 4px 0 !important;
  font-size: var(--pc-fs-lg) !important;
  font-weight: 700 !important;
  border: none !important;
  padding: 0 !important;
  line-height: 1.4 !important;
}

.banner-sub {
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
  line-height: 1.55;
}

.shared-note {
  margin-bottom: 12px;
  padding: 8px 12px;
  border-radius: var(--pc-r-md);
  background: var(--vp-c-bg);
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.5;
}

.prio-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.prio-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.prio-card.tier-t0 {
  border-left: 4px solid var(--pc-tier-s);
}

.prio-card.tier-t1 {
  border-left: 4px solid var(--pc-tier-a);
}

.prio-card.tier-t2 {
  border-left: 4px solid var(--pc-tier-b);
}

.prio-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 0 0 248px;
  min-width: 0;
}

.tier-badge {
  width: 34px;
  height: 34px;
  border-radius: var(--pc-r-sm);
  font-size: var(--pc-fs-md);
  font-weight: 700;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tb-t0 {
  background: var(--pc-tier-s);
}

.tb-t1 {
  background: var(--pc-tier-a);
}

.tb-t2 {
  background: var(--pc-tier-b);
}

.prio-mid {
  flex: 1 1 300px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.build-line {
  font-size: var(--pc-fs-md);
}

.build-label {
  color: var(--pc-muted);
}

.reason-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.breed-note {
  font-size: var(--pc-fs-xs);
  color: var(--pc-warn);
}

.growth-table {
  min-width: 560px;
}

.mech-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: var(--pc-fs-md);
  line-height: 1.6;
}

@media (max-width: 640px) {
  .prio-left {
    flex: 1 1 100%;
  }
}
</style>
