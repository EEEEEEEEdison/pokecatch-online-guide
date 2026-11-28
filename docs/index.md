---
layout: home

hero:
  name: PokeCatch Online
  text: 实测攻略站
  tagline: 基于 v0.5.182 原版战斗引擎蒙特卡洛验真的全 5 大核心实测栏目
  actions:
    - theme: brand
      text: 查看开荒队伍
      link: /guide/progression-teams
    - theme: alt
      text: 查看全神兽路线
      link: /guide/legendary-route
---

<script setup>
import { withBase } from 'vitepress';

const sections = [
  {
    title: '1. 全地区开荒队伍',
    status: '已上线',
    ready: true,
    link: '/guide/progression-teams',
    desc: '五地区 84 章卡关速查：逐章单宠破关大腿、推荐等级、6 人主队与抓捕地点；四天王至冠军全程不切队。'
  },
  {
    title: '2. 刷钱刷经验技巧与配队',
    status: '已上线',
    ready: true,
    link: '/guide/farming',
    desc: '终局 X 带 Y 小时收益与翻车率总表（巨人洞窟夜 / 双龙馆 / 合众联盟）、6 人纯刷钱天花板、挂机设置与糖果工厂实测。'
  },
  {
    title: '3. 最速抓全神兽',
    status: '已上线',
    ready: true,
    link: '/guide/legendary-route',
    desc: '零传说 4 宠起步 14 波滚雪球 60/60 捕获进度追踪器，附全神兽单 Boss Top 10 速查。'
  },
  {
    title: '4. 培育异色与进阶优先级',
    status: '已上线',
    ready: true,
    link: '/guide/shiny-rank-priority',
    desc: '非传说与传说 T0/T1/T2 培养优先级榜、培育屋 1/8 刷闪公式、Rank 1~5 收益表与地下洞窟 6 主题速刷队。'
  },
  {
    title: '5. 各属性宝可梦强度一览',
    status: '已上线',
    ready: true,
    link: '/guide/type-tier-list',
    desc: '覆盖 377 只终极形态，按 18 属性结合真实招式池与全模式实测战绩划定 S/A/B 梯度。'
  }
];
</script>

<div class="pc-roadmap-grid">
  <a
    v-for="item in sections"
    :key="item.link"
    class="pc-roadmap-card"
    :href="withBase(item.link)"
  >
    <div class="pc-roadmap-head">
      <span class="pc-roadmap-title">{{ item.title }}</span>
      <span class="pc-badge" :class="item.ready ? 'pc-badge-ok' : 'pc-badge-warn'">
        {{ item.status }}
      </span>
    </div>
    <p class="pc-roadmap-desc">{{ item.desc }}</p>
  </a>
</div>
