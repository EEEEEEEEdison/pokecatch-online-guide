<script setup lang="ts">
import { computed, ref } from 'vue';
import priorityData from '../../data/priority.json';
import { priorityTier } from '../utils/pageContext';
import PokemonSlot from './PokemonSlot.vue';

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
      item.reasons.some((r) => r.toLowerCase().includes(q)) ||
      item.targetBuild.toLowerCase().includes(q)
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
            <div class="pc-meta">异色推荐 · 非传说孵蛋与培育排序</div>
            <h3 class="banner-title">核心非传说同步孵蛋刷闪（+10% 全属性），搭配满口味（+20%）见效最快</h3>
            <div class="banner-sub">
              培育屋异色亲代出闪率 1/16（6.25%），给百变怪喂靛莓果翻倍至 1/8（12.5%）；优先投入精英前置与通池高复用非传说。
            </div>
          </template>
          <template v-else-if="mode === 'rank'">
            <div class="pc-meta">进阶优先 · 传说 / 幻兽宝石升阶排序</div>
            <h3 class="banner-title">传说无法孵蛋，优先投入地下宝石 Rank 1~2（×1.15~1.32），核心输出拉至 R3~R5</h3>
            <div class="banner-sub">
              宝石每阶乘算 ×1.15，R5 满阶达 ×2.01（面板翻倍）；单价按稀有度分层，优先投资神兽通池与刷图双栖主力。
            </div>
          </template>
          <template v-else>
            <div class="pc-meta">养成收益排序</div>
            <h3 class="banner-title">满口味（+20% 单项）与宝石 Rank 1~2（×1.15~1.32）见效最快，核心非传说同步孵蛋刷闪</h3>
            <div class="banner-sub">
              培育屋异色亲代出闪率 1/16（6.25%），给百变怪喂靛莓果翻倍至 1/8（12.5%）；传说无法孵蛋，优先投入地下宝石升阶。
            </div>
          </template>
        </div>
        <div class="pc-kpi-row">
          <div class="pc-kpi">
            <div class="pc-kpi-label">异色全属性</div>
            <div class="pc-kpi-val">+10%</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">满口味单项</div>
            <div class="pc-kpi-val">+20%</div>
          </div>
          <div class="pc-kpi">
            <div class="pc-kpi-label">宝石满阶 R5</div>
            <div class="pc-kpi-val">×2.01</div>
          </div>
        </div>
      </div>
    </div>

    <div class="pc-panel">
      <!-- 仅旧汇总页显示 3 个 Tab -->
      <div v-if="mode === 'all'" class="pc-tabs" role="tablist" aria-label="养成优先级榜单切换">
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'regular'"
          class="pc-tab"
          :class="{ active: activeTab === 'regular' }"
          @click="activeTab = 'regular'"
        >
          非传说培育与升阶榜（{{ priorityData.regularPriority.length }}）
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'legend'"
          class="pc-tab"
          :class="{ active: activeTab === 'legend' }"
          @click="activeTab = 'legend'"
        >
          传说 / 幻兽升阶榜（{{ priorityData.legendPriority.length }}）
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'growth'"
          class="pc-tab"
          :class="{ active: activeTab === 'growth' }"
          @click="activeTab = 'growth'"
        >
          数值收益表 & 地下洞窟刷宝石队
        </button>
      </div>

      <!-- 优先级榜单 -->
      <template v-if="effectiveListType !== 'growth'">
        <div class="pc-controls">
          <div class="pc-seg pc-mobile-only" role="group" aria-label="按梯度筛选">
            <button
              v-for="t in (['all', 'T0', 'T1', 'T2'] as const)"
              :key="t"
              type="button"
              class="pc-seg-btn"
              :class="{ active: tierFilter === t }"
              @click="tierFilter = t"
            >
              {{ t === 'all' ? '全部梯度' : t }}
            </button>
          </div>

          <input
            v-model="query"
            class="pc-input"
            type="search"
            placeholder="搜索宝可梦或用途，例如：精英"
            aria-label="搜索宝可梦或用途"
          />

          <span class="pc-meta">
            当前显示 {{ currentList.length }} 只{{ tierFilter !== 'all' ? `（${tierFilter}）` : '' }}
          </span>

          <button v-if="tierFilter !== 'all' || query" type="button" class="pc-btn pc-btn-sm" @click="clearFilters">
            清空筛选
          </button>
        </div>

        <div v-if="sharedBreedNote" class="shared-note">
          通用说明：本榜条目默认{{ sharedBreedNote }}；特殊例外将在对应条目下方单独注明。
        </div>

        <div v-if="!currentList.length" class="pc-empty">
          没有匹配的推荐对象。清空筛选条件后可查看全部优先级榜单。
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
                :sub-text="item.typesZh.join(' / ')"
                variant="inline"
              />
            </div>

            <div class="prio-mid">
              <div class="build-line">
                <span class="build-label">目标练度：</span>
                <strong>{{ item.targetBuild }}</strong>
              </div>
              <div class="reason-tags">
                <span v-for="r in item.reasons" :key="r" class="pc-tag">
                  {{ r }}
                </span>
              </div>
              <div v-if="item.breedNote && item.breedNote !== sharedBreedNote" class="breed-note">
                {{ item.breedNote }}
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 异色推荐专属补充：培育屋机制 -->
      <div v-if="mode === 'shiny' || effectiveListType === 'growth'" class="pc-section-box">
        <div class="pc-section-title">
          <span>培育屋刷异色核心机制</span>
        </div>
        <ul class="mech-list">
          <li><strong>解锁条件</strong>：{{ priorityData.pensionMechanics.unlock }}。</li>
          <li><strong>闪光概率跃升</strong>：野生 {{ priorityData.pensionMechanics.wildShinyRate }} → 培育屋基础孵蛋 {{ priorityData.pensionMechanics.eggBaseShinyRate }} → <strong>异色亲代 {{ priorityData.pensionMechanics.eggShinyParentRate }}</strong> → <strong>异色亲代 + 靛莓果 {{ priorityData.pensionMechanics.eggShinyParentWithBerry }}</strong>。</li>
          <li><strong>靛莓果来源</strong>：{{ priorityData.pensionMechanics.belueBerrySource }}。</li>
          <li><strong>孵蛋周期与等待队列（v0.5.191）</strong>：产蛋 {{ priorityData.pensionMechanics.eggTimeHours }} 小时 + 孵化 {{ priorityData.pensionMechanics.hatchTimeHours }} 小时（配合异色亲代产糖果效率 ×10）。孵化器已满时，剧情/刷图掉蛋（含第 70 章大晴天首访必掉的燃烧虫蛋）会自动进入等待队列，空出蛋位后自动开始孵化。</li>
          <li><strong>糖果与经验产出</strong>：产出周期 <code>CANDY_MIN</code> 已由 10 分钟缩短至 {{ priorityData.pensionMechanics.candyIntervalMin }} 分钟，家族经验与糖果产出速度翻倍。</li>
          <li><strong>禁止产蛋名单</strong>：{{ priorityData.pensionMechanics.noEggNames.join('、') }}（以及常规传说/幻兽；玛纳霏可产霏欧纳蛋）。</li>
        </ul>
      </div>

      <!-- 进阶优先专属补充：全养成数值收益表 -->
      <div v-if="mode === 'rank' || effectiveListType === 'growth'" class="pc-section-box">
        <div class="pc-section-title">
          <span>全养成系统数值收益对照</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table growth-table">
            <thead>
              <tr>
                <th>养成项目</th>
                <th>面板增益</th>
                <th>实战定位与说明</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="g in priorityData.growthTable" :key="g.item">
                <td><strong>{{ g.item }}</strong></td>
                <td><span class="pc-badge pc-badge-ok">{{ g.statMult }}</span></td>
                <td>{{ g.extra }}</td>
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
