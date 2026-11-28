import { defineConfig } from 'vitepress';

const base = process.env.SITE_BASE || '/';

export default defineConfig({
  lang: 'zh-CN',
  title: 'PokeCatch Online 实测攻略站',
  description: '基于原版战斗引擎实测验证的开荒队伍、最速全神兽路线与养成参考',
  base,
  lastUpdated: true,
  cleanUrls: true,

  head: [
    ['meta', { name: 'theme-color', content: '#e14d3a' }]
  ],

  themeConfig: {
    siteTitle: 'PokeCatch Online 攻略站',

    nav: [
      { text: '首页', link: '/' },
      { text: '全地区开荒队伍', link: '/guide/progression-teams' },
      { text: '刷钱刷经验', link: '/guide/farming' },
      { text: '最速抓全神兽', link: '/guide/legendary-route' },
      { text: '异色与进阶优先级', link: '/guide/shiny-rank-priority' },
      { text: '各属性强度一览', link: '/guide/type-tier-list' }
    ],

    sidebar: [
      {
        text: '核心攻略',
        items: [
          { text: '1. 全地区开荒队伍', link: '/guide/progression-teams' },
          { text: '2. 刷钱刷经验技巧与配队', link: '/guide/farming' },
          { text: '3. 最速抓全神兽', link: '/guide/legendary-route' },
          { text: '4. 培育异色与进阶优先级', link: '/guide/shiny-rank-priority' },
          { text: '5. 各属性宝可梦强度一览', link: '/guide/type-tier-list' }
        ]
      },
      {
        text: '基础资料',
        collapsed: true,
        items: [
          { text: '传说与幻之宝可梦获取指南', link: '/reference/legendary-obtaining' },
          { text: '进化条件与特殊形态大全', link: '/reference/evolutions' }
        ]
      }
    ],

    search: {
      provider: 'local',
      options: {
        miniSearch: {
          options: {
            tokenize: (text: string) => {
              const tokens: string[] = [];
              const rawParts = text
                .toLowerCase()
                .split(/[\s\-_.,:;!?()[\]{}"'`/\\|<>~@#$%^&*+=，。、！？：；（）【】《》“”‘’·—…]+/)
                .filter(Boolean);
              for (const part of rawParts) {
                tokens.push(part);
                const cjkRuns = part.match(/[\u4e00-\u9fff]+/g);
                if (cjkRuns) {
                  for (const run of cjkRuns) {
                    const maxLen = Math.min(run.length, 24);
                    for (let i = 0; i < maxLen; i++) {
                      const suffix = run.slice(i);
                      if (suffix.length >= 1) tokens.push(suffix);
                    }
                  }
                }
              }
              return tokens;
            }
          }
        },
        translations: {
          button: {
            buttonText: '搜索攻略',
            buttonAriaLabel: '搜索攻略'
          },
          modal: {
            noResultsText: '没有找到相关内容',
            resetButtonTitle: '清空搜索',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭'
            }
          }
        }
      }
    },

    outline: {
      level: [2, 3],
      label: '本页目录'
    },

    docFooter: {
      prev: '上一篇',
      next: '下一篇'
    },

    lastUpdated: {
      text: '最近更新'
    },

    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '目录',
    darkModeSwitchLabel: '主题切换',

    footer: {
      message: '基于 PokeCatch Online v0.5.182 原版战斗引擎模拟验证',
      copyright: 'PokeCatch Online 玩家攻略整理'
    }
  }
});
