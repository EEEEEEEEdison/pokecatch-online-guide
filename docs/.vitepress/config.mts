import { defineConfig } from 'vitepress';

const base = process.env.SITE_BASE || '/';

export default defineConfig({
  lang: 'zh-CN',
  title: 'PokeCatch Online 攻略站',
  description: 'PokeCatch Online 开荒配队、挂机刷图、全神兽路线与完整图鉴检索',
  base,
  lastUpdated: true,
  cleanUrls: true,

  head: [
    ['meta', { name: 'theme-color', content: '#e14d3a' }]
  ],

  themeConfig: {
    siteTitle: 'PokeCatch 攻略站',

    nav: [
      { text: '首页', link: '/' }
    ],

    sidebar: [
      {
        text: '阵容配队',
        items: [
          { text: '地区开荒', link: '/guide/progression-teams' },
          { text: '挂机资源', link: '/guide/farming' },
          { text: '从零神兽', link: '/guide/legendary-route' },
          { text: '神兽挑战', link: '/guide/legendary-challenges' },
          { text: '宝可方块首领', link: '/guide/bloc-boss' },
          { text: '地下通道', link: '/guide/underground' },
          { text: '糖果工厂', link: '/guide/candy-factory' }
        ]
      },
      {
        text: '优先养成',
        items: [
          { text: '异色推荐', link: '/guide/shiny-priority' },
          { text: '口味优先', link: '/guide/taste-priority' },
          { text: '进阶优先', link: '/guide/rank-priority' }
        ]
      },
      {
        text: '数据资料',
        items: [
          { text: '属性强度', link: '/guide/type-tier-list' },
          { text: '图鉴大全', link: '/reference/pokedex' },
          { text: '游戏城', link: '/reference/casino' },
          { text: '解密方法', link: '/reference/secrets' }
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
    darkModeSwitchLabel: '主题切换'
  }
});
