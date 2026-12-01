<script setup lang="ts">
import { withBase } from 'vitepress';
import metaData from '../../data/meta.json';

interface HomeCard {
  spriteId: number;
  title: string;
  link: string;
  desc: string;
}

const spriteUrl = (id: number) =>
  `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${id}.png`;

const syncedDate = (metaData.syncedAt || '').slice(0, 10);

const teamCards: HomeCard[] = [
  {
    spriteId: 6,
    title: '地区开荒',
    link: '/guide/progression-teams',
    desc: '五地区 84 章分章配队，支持御三家、化石与高门槛开关，联盟默认全 5 章不换人。'
  },
  {
    spriteId: 150,
    title: '挂机资源',
    link: '/guide/farming',
    desc: '高效率带练升级地图、纯刷金币排行与挂机必开设置。'
  },
  {
    spriteId: 384,
    title: '从零神兽',
    link: '/guide/legendary-route',
    desc: '4 只纯常规起步滚雪球 60/60 捕获追踪，含无骑士蜗牛全季节 9 波方案。'
  },
  {
    spriteId: 487,
    title: '神兽挑战',
    link: '/guide/legendary-challenges',
    desc: '全 60 神兽普通 + 精英 I~V 阶 Top 10 配队，逐只标明最低口味、异色与宝石阶数。'
  },
  {
    spriteId: 143,
    title: '宝可方块首领',
    link: '/guide/bloc-boss',
    desc: '每日 150 秒 10 人输出战，全 16 只轮换首领顶配、纯非传说与通用懒人队。'
  },
  {
    spriteId: 445,
    title: '地下通道',
    link: '/guide/underground',
    desc: '6 大主题 28 只高效单卡自由 3 选试算层数，附 8 队 24 只零重复轮换梯队。'
  },
  {
    spriteId: 382,
    title: '糖果工厂',
    link: '/guide/candy-factory',
    desc: '50 层低保免换队稳拿 25 神奇糖，与每日 18 属性特化冲高层爆特大经验糖。'
  }
];

const growthCards: HomeCard[] = [
  {
    spriteId: 132,
    title: '异色推荐',
    link: '/guide/shiny-priority',
    desc: '四大终局非传说刷闪顺位，区分 1/8 孵蛋、化石复活与禁产蛋定点。'
  },
  {
    spriteId: 384,
    title: '口味优先',
    link: '/guide/taste-priority',
    desc: '跨四大终局实测，分红蓝单色方块池排出最高性价比投喂顺位。'
  },
  {
    spriteId: 646,
    title: '进阶优先',
    link: '/guide/rank-priority',
    desc: '按传说、稀有、罕见三类宝石池独立排序，附双属性省材与 R1~R5 收益对照。'
  },
  {
    spriteId: 493,
    title: '属性强度',
    link: '/guide/type-tier-list',
    desc: '377 只终极形态按 18 属性统计 100 回合实战 DPR 与生存回合二维分布。'
  }
];

const dataCards: HomeCard[] = [
  {
    spriteId: 25,
    title: '图鉴大全',
    link: '/reference/pokedex',
    desc: '全 728 只分类检索，含口味推荐、游走刷新章节、关键道具掉落率与捕获进化信息。'
  },
  {
    spriteId: 137,
    title: '游戏城',
    link: '/reference/casino',
    desc: '老虎机倍率省钱速算、5 区奖品独占避坑表与弹珠机闪光保底。'
  },
  {
    spriteId: 201,
    title: '解密方法',
    link: '/reference/secrets',
    desc: '6 处传说石碑盲文/图腾破译、隐藏机关、特殊收集与 Lv.101 彩蛋汇总。'
  }
];
</script>

<template>
  <div class="home-shell">
    <!-- 紧凑首页头区 -->
    <header class="home-hero">
      <div class="home-hero-main">
        <h1 class="home-title">PokeCatch Online 攻略站</h1>
        <p class="home-sub">开荒配队、挂机刷图、从零全神兽路线与完整图鉴检索。</p>
        <div class="home-actions">
          <a class="home-cta primary" :href="withBase('/guide/progression-teams')">开始地区开荒</a>
          <a class="home-cta secondary" :href="withBase('/reference/pokedex')">查阅图鉴大全</a>
        </div>
      </div>
    </header>

    <!-- 分级导航卡片区 -->
    <section class="home-group">
      <div class="home-group-head">
        <span class="home-group-bar" />
        <h2 class="home-group-title">阵容配队</h2>
      </div>
      <div class="home-grid-4">
        <a v-for="c in teamCards" :key="c.link" class="home-card" :href="withBase(c.link)">
          <div class="hc-top">
            <div class="hc-sprite">
              <img :src="spriteUrl(c.spriteId)" :alt="c.title" width="44" height="44" loading="lazy" decoding="async" />
            </div>
            <span class="hc-title">{{ c.title }}</span>
          </div>
          <p class="hc-desc">{{ c.desc }}</p>
        </a>
      </div>
    </section>

    <section class="home-group">
      <div class="home-group-head">
        <span class="home-group-bar" />
        <h2 class="home-group-title">优先养成</h2>
      </div>
      <div class="home-grid-3">
        <a v-for="c in growthCards" :key="c.link" class="home-card" :href="withBase(c.link)">
          <div class="hc-top">
            <div class="hc-sprite">
              <img :src="spriteUrl(c.spriteId)" :alt="c.title" width="44" height="44" loading="lazy" decoding="async" />
            </div>
            <span class="hc-title">{{ c.title }}</span>
          </div>
          <p class="hc-desc">{{ c.desc }}</p>
        </a>
      </div>
    </section>

    <section class="home-group">
      <div class="home-group-head">
        <span class="home-group-bar" />
        <h2 class="home-group-title">数据资料</h2>
      </div>
      <div class="home-grid-4">
        <a v-for="c in dataCards" :key="c.link" class="home-card" :href="withBase(c.link)">
          <div class="hc-top">
            <div class="hc-sprite">
              <img :src="spriteUrl(c.spriteId)" :alt="c.title" width="44" height="44" loading="lazy" decoding="async" />
            </div>
            <span class="hc-title">{{ c.title }}</span>
          </div>
          <p class="hc-desc">{{ c.desc }}</p>
        </a>
      </div>
    </section>

    <!-- 低调置于底部的评测规则卡片与版本来源信息 -->
    <footer class="home-footnote">
      <details class="home-rules-card">
        <summary>评测基准与规则说明</summary>
        <ul class="home-rules-list">
          <li><strong>练度基准</strong>：开荒与无精英锁神兽均按 Lv.100 / 当章上限裸面板（非闪光、Rank 0、无口味、无树果 Buff）完整战斗验证。</li>
          <li><strong>合法与互斥</strong>：开荒路线严格遵循跨区隔离、直系进化链唯一、等级同步进化及所选御三家/化石互斥，单章按通关率 ≥ 80% 最低总经验排序。</li>
          <li><strong>联盟与精英</strong>：五地区四天王至冠军默认提供全联盟不换人统一队；全神兽第 3 阶段 7 只特殊形态需先通过限 1 传说精英前置战。</li>
          <li><strong>捕获率口径</strong>：普通野生按 <code>min(60%, captureRate × 0.6 / 255)</code>，传说区域基础 <code>1.18%</code>（3/255），游走传说固定 <code>4.0%</code>。</li>
        </ul>
      </details>

      <div class="home-source-line">
        <span>游戏来源：<a href="https://pokecatch-online.app/" target="_blank" rel="noopener noreferrer">pokecatch-online.app</a></span>
        <span>·</span>
        <span>攻略版本 v{{ metaData.gameVersion }}（Build {{ metaData.build }}）</span>
        <template v-if="syncedDate">
          <span>·</span>
          <span>同步于 {{ syncedDate }}</span>
        </template>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.home-shell {
  max-width: 1320px;
  margin: 0;
  padding: 24px var(--pc-page-gutter, 32px) 48px;
}

.home-hero {
  padding: 28px 32px;
  border-radius: var(--pc-r-lg);
  border: 1px solid var(--pc-border);
  background: var(--pc-card-bg);
  margin-bottom: 28px;
}

.home-title {
  margin: 0;
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--vp-c-text-1);
}

.home-sub {
  margin: 10px 0 0;
  font-size: 15px;
  color: var(--pc-muted);
  line-height: 1.55;
}

.home-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}

.home-cta {
  display: inline-flex;
  align-items: center;
  height: 38px;
  padding: 0 18px;
  border-radius: var(--pc-r-md);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transition: opacity 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.home-cta.primary {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.home-cta.primary:hover {
  opacity: 0.9;
}

.home-cta.secondary {
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
}

.home-cta.secondary:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.home-group {
  margin-bottom: 24px;
}

.home-group-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.home-group-bar {
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: var(--vp-c-brand-1);
}

.home-group-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--vp-c-text-1);
}

.home-grid-5 {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px;
}

.home-split-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}

.home-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.home-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.home-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 1120px) {
  .home-grid-5,
  .home-grid-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .home-split-row {
    grid-template-columns: 1fr;
    gap: 0;
  }
}

@media (max-width: 600px) {
  .home-shell {
    padding: 20px 16px 36px;
  }
  .home-hero {
    padding: 20px;
  }
  .home-title {
    font-size: 24px;
  }
  .home-grid-5,
  .home-grid-4,
  .home-grid-3,
  .home-grid-2 {
    grid-template-columns: 1fr;
  }
}

.home-card {
  display: flex;
  flex-direction: column;
  padding: 16px;
  border-radius: var(--pc-r-md);
  border: 1px solid var(--pc-border);
  background: var(--vp-c-bg);
  text-decoration: none;
  color: inherit;
  transition: border-color 0.14s ease, transform 0.14s ease;
}

.home-card:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-2px);
}

.hc-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.hc-sprite {
  width: 46px;
  height: 46px;
  border-radius: var(--pc-r-md);
  background: var(--vp-c-bg-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.hc-sprite img {
  width: 44px;
  height: 44px;
  object-fit: contain;
  image-rendering: pixelated;
}

.hc-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.hc-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--pc-muted);
}

.home-footnote {
  margin-top: 28px;
  padding-top: 20px;
  border-top: 1px solid var(--pc-border);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.home-rules-card {
  border: 1px solid var(--pc-border);
  border-radius: var(--pc-r-md);
  background: var(--vp-c-bg-soft);
  padding: 10px 14px;
}

.home-rules-card summary {
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--pc-muted);
  user-select: none;
}

.home-rules-list {
  margin: 10px 0 2px;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--pc-muted);
}

.home-source-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  font-size: 12px;
  color: var(--pc-muted);
  opacity: 0.85;
}

.home-source-line a {
  color: var(--pc-muted);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.home-source-line a:hover {
  color: var(--vp-c-brand-1);
}
</style>
