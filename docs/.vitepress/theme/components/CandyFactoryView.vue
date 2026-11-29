<script setup lang="ts">
import { onMounted } from 'vue';
import farmingData from '../../data/farming.json';
import { initTeamIconSize, teamIconSize, type TeamIconSizeKey } from '../utils/pageContext';
import TeamAvatarStrip from './TeamAvatarStrip.vue';

const ICON_SIZES: { key: TeamIconSizeKey; label: string }[] = [
  { key: 'sm', label: '小' },
  { key: 'md', label: '中' },
  { key: 'lg', label: '大' }
];

onMounted(() => {
  initTeamIconSize();
});

const MILESTONES = [
  { title: '丰缘联盟解锁', desc: '通关丰缘四天王与冠军后开放，6 人出战，每 5 层营地回血并结糖。' },
  { title: '50 层拿满神奇糖', desc: '每 10 层送 5 颗神奇糖果，打到 50 层即可拿满每日 25 颗上限。' },
  { title: '60 层起敌方升阶', desc: '1~56 层敌方 Lv.80→100，60 层起每 5 层敌方 +1 阶，难度明显抬升。' },
  { title: '90 层掉特大经验糖', desc: '90 层前营地掉 XL 糖（25 万 XP），90 层起升级为特大经验糖（100 万 XP）。' }
];

function fmtNum(n: number) {
  return Math.round(n).toLocaleString();
}

function fmtXp(n: number) {
  if (n >= 10000) return `${(n / 10000).toFixed(0)} 万 XP`;
  return `${fmtNum(n)} XP`;
}
</script>

<template>
  <div class="cf-wrap">
    <!-- 3 档 6 人配队推荐 -->
    <div class="pc-panel">
      <div class="pc-section-title" style="margin-bottom: 14px;">
        <div>
          <span>6 人爬塔推荐配队（3 档练度）</span>
          <span class="pc-meta" style="margin-left: 8px;">第 1 档裸面板即可稳拿每日 25 颗神奇糖果上限</span>
        </div>
        <div class="size-control">
          <span class="pc-meta">图标</span>
          <div class="pc-seg" role="group" aria-label="配队图标尺寸">
            <button
              v-for="sz in ICON_SIZES"
              :key="sz.key"
              type="button"
              class="pc-seg-btn size-seg-btn"
              :class="{ active: teamIconSize === sz.key }"
              @click="teamIconSize = sz.key"
            >
              {{ sz.label }}
            </button>
          </div>
        </div>
      </div>

      <div class="cf-list">
        <article v-for="(cb, idx) in farmingData.candyBenches" :key="cb.label" class="cf-card" :class="{ featured: idx === 1 }">
          <div class="cf-head">
            <div class="cf-head-left">
              <span class="cf-tier-tag">{{ idx === 0 ? '过渡零传说' : idx === 1 ? '推荐裸神兽' : '高配养成' }}</span>
              <strong class="cf-title">{{ cb.label }}</strong>
            </div>
            <div class="cf-badges">
              <span class="pc-badge pc-badge-ok">均 {{ cb.avgFloor }} 层（{{ cb.minFloor }}~{{ cb.maxFloor }}）</span>
              <span class="pc-badge pc-badge-purple">神奇糖 25 满额</span>
              <span class="pc-tag">XL×{{ cb.xlCount }}（≈ {{ fmtXp(cb.estCandyXp) }}）</span>
            </div>
          </div>

          <TeamAvatarStrip
            :ids="cb.ids"
            :names="cb.namesZh"
            show-order
          />
        </article>
      </div>

      <div class="cf-milestones">
        <div v-for="m in MILESTONES" :key="m.title" class="ms-card">
          <strong class="ms-title">{{ m.title }}</strong>
          <span class="ms-desc">{{ m.desc }}</span>
        </div>
      </div>
    </div>

    <!-- 商店经验糖果性价比对照 -->
    <div class="pc-panel">
      <div class="pc-section-title" style="margin-bottom: 12px;">
        <span>商店经验糖果性价比对照</span>
        <span class="pc-meta">8 徽章后买特大经验糖性价比是 S 糖的 12.5 倍</span>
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
              <td class="pc-num">{{ fmtNum(c.price) }} ₽</td>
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
  </div>
</template>

<style scoped>
.size-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.size-seg-btn {
  padding: 2px 9px;
  font-size: var(--pc-fs-xs);
}

.cf-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cf-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 18px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
}

.cf-card.featured {
  border-left: 3px solid var(--vp-c-brand-1);
}

.cf-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 14px;
}

.cf-head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cf-tier-tag {
  font-size: var(--pc-fs-xs);
  font-weight: 700;
  color: var(--vp-c-brand-1);
}

.cf-title {
  font-size: var(--pc-fs-md);
  color: var(--vp-c-text-1);
}

.cf-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.cf-milestones {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}

@media (max-width: 1080px) {
  .cf-milestones {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .cf-milestones {
    grid-template-columns: 1fr;
  }
}

.ms-card {
  padding: 12px 14px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ms-title {
  font-size: var(--pc-fs-sm);
  color: var(--vp-c-text-1);
}

.ms-desc {
  font-size: var(--pc-fs-xs);
  color: var(--pc-muted);
  line-height: 1.5;
}
</style>
