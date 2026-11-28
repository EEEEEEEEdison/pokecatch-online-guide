# 传说与幻之宝可梦获取指南

- **梦幻野生出现概率（`STORY.MEW_CHANCE`）**：`0.0003`（约 1/3333）
- **稀有野生占比（`STORY.RARE_SHARE`）**：`0.03`
- **传说基础捕获率配置（`CONFIG.LEGENDARY_CAPTURE_RATE`）**：`3`

## 1. 传说区域（`LegendZones.ZONES`，共 49 处）
| # | 地区 | 地点 | 宝可梦 | 精英强度系数 | 原始条件/详情 |
| --- | --- | --- | --- | --- | --- |
| 1 | kanto | 无人发电厂 | 闪电鸟 (#145) | 1.05 | `{"id":145,"weather":"storm","hp":6.32,"power":0.35,"dex":[1,151],"areas":["kanto-power-plant-area"],"bg":"cave","level":100,"cond":{"kind":"type","type":"electric"}}` |
| 2 | kanto | 双子岛 | 急冻鸟 (#144) | 1.32 | `{"id":144,"weather":"snow","arena":"artikodin-mer-gelee","hp":9.11,"power":0.343,"dex":[1,151],"areas":["seafoam-islands-1f","seafoam-islands-b1f","seafoam-islands-b2f","seafoam-islands-b3f","seafoam-islands-b4f"],"bg":"cave","level":100,"cond":{"kind":"type","type":"ice"}}` |
| 3 | kanto | 炽热洞窟 | 火焰鸟 (#146) | 1.13 | `{"id":146,"weather":"ash","arena":"sulfura-grotte-ardente","hp":11.84,"power":0.268,"dex":[1,151],"areas":["kanto-victory-road-2-1f","kanto-victory-road-2-2f","kanto-victory-road-2-3f"],"near":"Route Victoire","bg":"cave","fallback":"mountain","level":100,"cond":{"kind":"type","type":"fire"}}` |
| 4 | kanto | 华蓝洞窟 | 超梦 (#150) | 2.18 | `{"id":150,"sky":"motes","hp":4.87,"power":0.415,"dex":[1,151],"areas":["cerulean-cave-1f","cerulean-cave-2f","cerulean-cave-b1f"],"badge":"Cascade","bg":"cave","level":100,"counter":"confusion","burst":"psystrike","cond":{"kind":"league","region":"kanto"}}` |
| 5 | kanto | 遥远的孤岛 | 梦幻 (#151) | 1 | `{"id":151,"sky":"bubbles","hp":4.59,"power":0.509,"dex":[1,151],"end":true,"bg":"forest","level":100,"cond":{"kind":"dex"}}` |
| 6 | johto | 铃铛塔 | 凤王 (#250) | 1.1 | `{"id":250,"sky":"leaves","hp":11.2,"power":0.51,"dex":[152,251],"areas":["gsc:bell-tower-2f","gsc:bell-tower-3f","gsc:bell-tower-4f","gsc:bell-tower-5f","gsc:bell-tower-6f","gsc:bell-tower-7f","gsc:bell-tower-8f","gsc:bell-tower-9f"],"badge":"Brume","bg":"mountain","level":100,"burst":"sacred-fire","cond":{"kind":"owns","ids":[243,244,245],"text":"Possède les 3 bêtes légendaires"}}` |
| 7 | johto | 漩涡列岛 | 洛奇亚 (#249) | 0.78 | `{"id":249,"hp":4.25,"power":0.65,"dex":[152,251],"areas":["gsc:whirl-islands-1f","gsc:whirl-islands-b1f","gsc:whirl-islands-b2f","gsc:whirl-islands-b3f"],"bg":"cave","level":100,"burst":"aeroblast","cond":{"kind":"owns","ids":[144,145,146],"text":"Possède les 3 oiseaux légendaires"}}` |
| 8 | johto | 桐树林 | 时拉比 (#251) | 1.25 | `{"id":251,"sky":"fireflies","hp":6.76,"power":0.52,"dex":[152,251],"areas":["gsc:ilex-forest-area"],"end":true,"bg":"forest","level":100,"cond":{"kind":"dex"}}` |
| 9 | hoenn | 沙漠遗迹 | 雷吉洛克 (#377) | 0.86 | `{"id":377,"hp":5.07,"power":0.784,"dex":[252,386],"areas":["rse:hoenn-route-111-area"],"habitat":"Désert de la Route 111\|rse:hoenn-route-111-area","badge":"Balance","bg":"cave","level":100,"burst":"rock-slide","cond":{"kind":"door","key":"regirock"}}` |
| 10 | hoenn | 小岛横穴 | 雷吉艾斯 (#378) | 0.95 | `{"id":378,"hp":7.79,"power":0.53,"dex":[252,386],"areas":["rse:hoenn-route-105-area","rse:hoenn-route-106-area"],"habitat":"Routes 105-106\|rse:hoenn-route-105-area+rse:hoenn-route-106-area","badge":"Poing","bg":"cave","level":100,"burst":"blizzard","cond":{"kind":"door","key":"regice"}}` |
| 11 | hoenn | 古代墓穴 | 雷吉斯奇鲁 (#379) | 1.16 | `{"id":379,"hp":5.59,"power":0.7,"dex":[252,386],"areas":["rse:hoenn-route-120-area"],"habitat":"Route 120\|rse:hoenn-route-120-area","badge":"Plume","bg":"cave","level":100,"burst":"iron-head","cond":{"kind":"door","key":"registeel"}}` |
| 12 | hoenn | 大地洞穴 | 固拉多 (#383) | 1.02 | `{"id":383,"weather":"sun","arena":"groudon-chambre-magmatique","hp":6.41,"power":0.47,"dex":[252,386],"badge":"Pluie","bg":"cave","level":100,"burst":"precipice-blades","cond":{"kind":"types","types":["ground","fire"],"dex":[1,386]}}` |
| 13 | hoenn | 海洋洞穴 | 盖欧卡 (#382) | 1.28 | `{"id":382,"weather":"storm","arena":"kyogre-arene-tempete","hp":5.7,"power":0.38,"dex":[252,386],"badge":"Pluie","bg":"cave","level":100,"burst":"origin-pulse","cond":{"kind":"types","types":["water","ice"],"dex":[1,386]}}` |
| 14 | hoenn | 许愿山顶 | 基拉祈 (#385) | 1.05 | `{"id":385,"hp":6.86,"power":0.49,"dex":[252,386],"areas":["rse:meteor-falls-area","rse:meteor-falls-b1f"],"end":true,"bg":"cave","sky":"stars","weather":null,"level":100,"burst":"doom-desire","cond":{"kind":"dex"}}` |
| 15 | hoenn | 诞生之岛 | 代欧奇希斯 (#386) | 1.02 | `{"id":386,"hp":14.43,"power":1.45,"dex":[252,386],"bg":"forest","level":100,"burst":"psycho-boost","forms":[386,38601,38602,38603],"formKnobs":{"38601":{"hp":17.61,"power":1.67},"38602":{"hp":4.96,"power":2.23},"38603":{"hp":6.16,"power":2.19}},"cond":{"kind":"item","item":"auroraticket","text":"Obtiens un ticket pour l'Île Aurore"}}` |
| 16 | sinnoh | 睿智洞窟 | 由克希 (#480) | 1.35 | `{"id":480,"at":"Badge Glaçon","arena":"sinnoh-caverne-savoir","weather":"snow","hp":4.46,"power":2.31,"dex":[387,493],"areas":["dppt:lake-acuity-area"],"habitat":"Lac Savoir\|dppt:lake-acuity-area","badge":"Maître Sinnoh","bg":"cave","level":100,"burst":"mystical-power","cond":{"kind":"count","need":75}}` |
| 17 | sinnoh | 立志洞窟 | 亚克诺姆 (#482) | 1.32 | `{"id":482,"at":"Badge Palustre","arena":"sinnoh-caverne-courage","hp":7.87,"power":1,"dex":[387,493],"areas":["dppt:lake-valor-area"],"habitat":"Lac Courage asséché\|dppt:lake-valor-area","badge":"Maître Sinnoh","bg":"cave","level":100,"burst":"mystical-power","cond":{"kind":"tally","field":"trainers","need":1000,"text":"Bats {n} dresseurs dans la région"}}` |
| 18 | sinnoh | 枪之柱 | 帝牙卢卡 (#483) | 0.93 | `{"id":483,"title":"Faille Temporelle","at":"Monde Distorsion","arena":"sinnoh-colonnes-lances-portail","hp":4.89,"power":0.275,"dex":[387,493],"areas":["dppt:mt-coronet-exterior-snowfall"],"habitat":"Mont Couronné enneigé\|dppt:mt-coronet-exterior-snowfall+dppt:mt-coronet-exterior-blizzard","badge":"Maître Sinnoh","bg":"mountain","level":100,"burst":"roar-of-time","when":"day","cond":{"kind":"all","list":[{"kind":"owns","ids":[480,481,482],"text":"Possède Créhelf, Créfollet et Créfadet"},{"kind":"item","item":"adamant-orb","text":"Trouve l'Orbe Adamant au Mont Couronné"}]}}` |
| 19 | sinnoh | 枪之柱 | 帕路奇亚 (#484) | 1.46 | `{"id":484,"title":"Faille Spatiale","at":"Monde Distorsion","arena":"sinnoh-colonnes-lances-portail","hp":5,"power":0.256,"dex":[387,493],"areas":["dppt:mt-coronet-exterior-snowfall"],"habitat":"Mont Couronné enneigé\|dppt:mt-coronet-exterior-snowfall+dppt:mt-coronet-exterior-blizzard","badge":"Maître Sinnoh","bg":"mountain","level":100,"burst":"spacial-rend","when":"night","cond":{"kind":"all","list":[{"kind":"owns","ids":[480,481,482],"text":"Possède Créhelf, Créfollet et Créfadet"},{"kind":"item","item":"lustrous-orb","text":"Trouve l'Orbe Perlé au Mont Couronné"}]}}` |
| 20 | sinnoh | 归途洞窟 | 骑拉帝纳 (#487) | 1 | `{"id":487,"at":"Badge Palustre","arena":"sinnoh-grotte-retour","hp":3.03,"power":0.52,"dex":[387,493],"badge":"Maître Sinnoh","bg":"cave","level":100,"burst":"shadow-force","cond":{"kind":"owns","ids":[483,484],"text":"Possède Dialga et Palkia"}}` |
| 21 | sinnoh | 毁坏的世界 | 骑拉帝纳（起源形态） (#48701) | 1.02 | `{"id":48701,"title":"Cœur de la Distorsion","at":"Monde Distorsion","arena":"sinnoh-monde-distorsion","sky":"distortion","hp":4.06,"power":0.38,"dex":[387,493],"badge":"Maître Sinnoh","bg":"cave","level":100,"burst":"shadow-force","cond":{"kind":"all","list":[{"kind":"owns","ids":[487],"text":"Possède Giratina (Forme Alternative)"},{"kind":"item","item":"griseous-orb","text":"Obtiens l'Orbe Platiné : bats Giratina en Élite I"}]}}` |
| 22 | sinnoh | 严酷山深处 | 席多蓝恩 (#485) | 0.9 | `{"id":485,"arena":"sinnoh-mont-abrupt","weather":"ash","hp":7.22,"power":0.56,"dex":[387,493],"areas":["dppt:stark-mountain-inside"],"habitat":"Mont Abrupt\|dppt:stark-mountain-entrance+dppt:stark-mountain-area+dppt:stark-mountain-inside","badge":"Maître Sinnoh","bg":"cave","level":100,"burst":"magma-storm","cond":{"kind":"types","types":["fire","steel"],"dex":[1,493]}}` |
| 23 | sinnoh | 雪峰神殿 | 雷吉奇卡斯 (#486) | 1.35 | `{"id":486,"at":"Badge Glaçon","arena":"sinnoh-temple-frimapic","hp":6.81,"power":0.262,"dex":[387,493],"badge":"Maître Sinnoh","bg":"cave","level":100,"burst":"giga-impact","weather":null,"cond":{"kind":"door","key":"regigigas"}}` |
| 24 | unova | 龙螺旋之塔 | 莱希拉姆 (#643) | 0.84 | `{"id":643,"at":"Tour Dragospire","arena":"unys-zone-reshiram","hp":5.89,"power":0.245,"dex":[494,649],"badge":"Maître Unys","bg":"mountain","level":100,"when":"day","cond":{"kind":"all","list":[{"kind":"league","region":"unova"},{"kind":"item","item":"light-stone","text":"Trouve le Galet Blanc au Château Enfoui"}]}}` |
| 25 | unova | 龙螺旋之塔 | 捷克罗姆 (#644) | 1.32 | `{"id":644,"at":"Tour Dragospire","arena":"unys-zone-zekrom","hp":5.18,"power":0.282,"dex":[494,649],"badge":"Maître Unys","bg":"mountain","level":100,"when":"night","cond":{"kind":"all","list":[{"kind":"league","region":"unova"},{"kind":"item","item":"dark-stone","text":"Trouve le Galet Noir au Château Enfoui"}]}}` |
| 26 | unova | 巨人洞窟 | 酋雷姆 (#646) | 0.8 | `{"id":646,"at":"Grotte Cyclopéenne","arena":"unys-zone-kyurem","hp":4.95,"power":0.44,"dex":[494,649],"badge":"Maître Unys","bg":"cave","weather":"snow","level":100,"cond":{"kind":"owns","ids":[643,644],"text":"Possède Reshiram et Zekrom"}}` |
| 27 | unova | 巨人洞窟 | 酋雷姆（暗黑酋雷姆） (#64601) | 0.8 | `{"id":64601,"title":"Kyurem Noir","arena":"unys-zone-kyurem-noir","at":"Grotte Cyclopéenne","hp":4.39,"power":0.4,"dex":[494,649],"badge":"Maître Unys","bg":"cave","weather":"snow","level":100,"cond":{"kind":"all","list":[{"kind":"owns","ids":[646],"text":"Possède Kyurem"},{"kind":"elite","zone":644,"tier":1}]}}` |
| 28 | unova | 巨人洞窟 | 酋雷姆（焰白酋雷姆） (#64602) | 0.5 | `{"id":64602,"title":"Kyurem Blanc","arena":"unys-zone-kyurem-blanc","at":"Grotte Cyclopéenne","hp":6.12,"power":0.218,"dex":[494,649],"badge":"Maître Unys","bg":"cave","weather":"snow","level":100,"cond":{"kind":"all","list":[{"kind":"owns","ids":[646],"text":"Possède Kyurem"},{"kind":"elite","zone":643,"tier":1}]}}` |
| 29 | unova | 吹寄洞穴 | 勾帕路翁 (#638) | 1.78 | `{"id":638,"at":"Badge Jet","arena":"unys-chambre-cobaltium","hp":6.72,"power":0.51,"dex":[494,649],"bg":"cave","level":100,"cond":{"kind":"types","types":["steel"],"dex":[1,649]}}` |
| 30 | unova | 试练之室 | 代拉基翁 (#639) | 0.84 | `{"id":639,"at":"Route Victoire","hp":8.19,"power":0.43,"dex":[494,649],"bg":"cave","level":100,"cond":{"kind":"types","types":["rock"],"dex":[1,649]}}` |
| 31 | unova | 矢车森林 | 毕力吉翁 (#640) | 0.95 | `{"id":640,"at":"Badge Élytre","arena":"unys-zone-viridium","hp":12.81,"power":0.81,"dex":[494,649],"bg":"forest","level":100,"cond":{"kind":"types","types":["grass"],"dex":[1,649]}}` |
| 32 | unova | P2实验室 | 盖诺赛克特 (#649) | 1 | `{"id":649,"at":"Grotte Cyclopéenne","hp":16.59,"power":0.45,"dex":[494,649],"bg":"cave","level":100,"cond":{"kind":"types","types":["bug"],"dex":[1,649]}}` |
| 33 | unova | P2实验室 | 盖诺赛克特（水流卡带） (#64901) | - | `{"id":64901,"title":"Module Aqua","noElite":true,"at":"Grotte Cyclopéenne","hp":17.58,"power":0.213,"dex":[494,649],"bg":"cave","level":100,"cond":{"kind":"all","list":[{"kind":"owns","ids":[649],"text":"Possède Genesect"},{"kind":"item","item":"douse-drive","text":"Obtiens le Module Aqua : bats Genesect en Élite II"}]}}` |
| 34 | unova | P2实验室 | 盖诺赛克特（闪电卡带） (#64902) | - | `{"id":64902,"title":"Module Choc","noElite":true,"at":"Grotte Cyclopéenne","hp":16.41,"power":0.46,"dex":[494,649],"bg":"cave","level":100,"cond":{"kind":"all","list":[{"kind":"owns","ids":[649],"text":"Possède Genesect"},{"kind":"item","item":"shock-drive","text":"Obtiens le Module Choc : bats Genesect en Élite III"}]}}` |
| 35 | unova | P2实验室 | 盖诺赛克特（火焰卡带） (#64903) | - | `{"id":64903,"title":"Module Pyro","noElite":true,"at":"Grotte Cyclopéenne","hp":16.15,"power":0.46,"dex":[494,649],"bg":"cave","level":100,"cond":{"kind":"all","list":[{"kind":"owns","ids":[649],"text":"Possède Genesect"},{"kind":"item","item":"burn-drive","text":"Obtiens le Module Pyro : bats Genesect en Élite I"}]}}` |
| 36 | unova | P2实验室 | 盖诺赛克特（冰冻卡带） (#64904) | - | `{"id":64904,"title":"Module Cryo","noElite":true,"at":"Grotte Cyclopéenne","hp":16.72,"power":0.43,"dex":[494,649],"bg":"cave","level":100,"cond":{"kind":"all","list":[{"kind":"owns","ids":[649],"text":"Possède Genesect"},{"kind":"item","item":"chill-drive","text":"Obtiens le Module Cryo : bats Genesect en Élite IV"}]}}` |
| 37 | unova | 自由庭园岛 | 比克提尼 (#494) | 0.78 | `{"id":494,"hp":4.5,"power":0.71,"dex":[494,649],"end":true,"bg":"beach","level":100,"cond":{"kind":"dex"}}` |
| 38 | unova | 雷文市音乐剧剧场 | 美洛耶塔 (#648) | 1.05 | `{"id":648,"at":"Badge Volt","hp":5.15,"power":0.47,"dex":[494,649],"badge":"Maître Unys","bg":"town","level":100,"when":"day","weather":null,"cond":{"kind":"owns","ids":[494,647],"text":"Possède Victini et Keldeo"}}` |
| 39 | unova | 雷文市音乐剧剧场 | 美洛耶塔（舞步形态） (#64801) | 1.1 | `{"id":64801,"title":"Ballet de Méanville","at":"Badge Volt","hp":6.69,"power":0.69,"dex":[494,649],"badge":"Maître Unys","bg":"town","level":100,"when":"night","weather":null,"cond":{"kind":"owns","ids":[648],"text":"Possède Meloetta (Forme Chant)"}}` |
| 40 | unova | 雪花湿地 | 凯路迪欧 (#647) | 0.82 | `{"id":647,"at":"Tour Dragospire","arena":"unys-zone-keldeo","hp":6.78,"power":0.69,"dex":[494,649],"badge":"Maître Unys","bg":"lake","level":100,"weather":null,"cond":{"kind":"door","key":"keldeo"}}` |
| 41 | unova | 丰饶之祠 | 土地云 (#645) | 0.78 | `{"id":645,"at":"Grotte Cyclopéenne","hp":9.87,"power":0.35,"dex":[494,649],"badge":"Maître Unys","bg":"prairie","level":100,"cond":{"kind":"door","key":"landorus"}}` |
| 42 | unova | 丰饶之祠 | 龙卷云（灵兽形态） (#64101) | 0.84 | `{"id":64101,"title":"Reflet du Miroir Sacré","at":"Grotte Cyclopéenne","hp":7.7,"power":0.59,"dex":[494,649],"badge":"Maître Unys","bg":"prairie","level":100,"cond":{"kind":"all","list":[{"kind":"owns","ids":[641],"text":"Possède Boréas"},{"kind":"item","item":"reveal-glass","text":"Trouve le Miroir Sacré sur la Route 14"}]}}` |
| 43 | unova | 丰饶之祠 | 雷电云（灵兽形态） (#64201) | 0.95 | `{"id":64201,"title":"Reflet du Miroir Sacré","at":"Grotte Cyclopéenne","hp":9.22,"power":0.36,"dex":[494,649],"badge":"Maître Unys","bg":"prairie","level":100,"cond":{"kind":"all","list":[{"kind":"owns","ids":[642],"text":"Possède Fulguris"},{"kind":"item","item":"reveal-glass","text":"Trouve le Miroir Sacré sur la Route 14"}]}}` |
| 44 | unova | 丰饶之祠 | 土地云（灵兽形态） (#64501) | 0.84 | `{"id":64501,"title":"Reflet du Miroir Sacré","at":"Grotte Cyclopéenne","hp":10.73,"power":0.269,"dex":[494,649],"badge":"Maître Unys","bg":"prairie","level":100,"cond":{"kind":"all","list":[{"kind":"owns","ids":[645],"text":"Possède Démétéros"},{"kind":"item","item":"reveal-glass","text":"Trouve le Miroir Sacré sur la Route 14"}]}}` |
| 45 | sinnoh | 满月岛 | 克雷色利亚 (#488) | 1.16 | `{"id":488,"at":"Badge Mine","arena":"sinnoh-ile-pleine-lune","hp":4.41,"power":0.69,"dex":[387,493],"badge":"Maître Sinnoh","bg":"forest","sky":"stars","weather":null,"level":100,"burst":"moonblast","moon":"full","cond":{"kind":"league","region":"sinnoh"}}` |
| 46 | sinnoh | 新月岛 | 达克莱伊 (#491) | 0.72 | `{"id":491,"at":"Badge Mine","arena":"sinnoh-ile-nouvellelune","hp":8.68,"power":0.77,"dex":[387,493],"badge":"Maître Sinnoh","bg":"forest","weather":null,"level":100,"burst":"dark-pulse","moon":"new","cond":{"kind":"owns","ids":[488],"text":"Possède Cresselia"}}` |
| 47 | sinnoh | 花之乐园 | 谢米 (#492) | 1.35 | `{"id":492,"arena":"sinnoh-paradis-fleuri","hp":6.13,"power":1.29,"dex":[387,493],"areas":["dppt:floaroma-meadow-area"],"habitat":"Pré de Floraville\|dppt:floaroma-meadow-area","end":true,"bg":"forest","sky":"leaves","level":100,"burst":"seed-flare","when":"night","cond":{"kind":"dex"}}` |
| 48 | sinnoh | 花之乐园 | 谢米（天空形态） (#49201) | 0.82 | `{"id":49201,"title":"Ciel du Paradis Fleuri","arena":"sinnoh-paradis-fleuri","hp":8.77,"power":0.77,"dex":[387,493],"areas":["dppt:floaroma-meadow-area"],"habitat":"Pré de Floraville\|dppt:floaroma-meadow-area","end":true,"bg":"forest","sky":"wind","level":100,"burst":"seed-flare","when":"day","cond":{"kind":"all","list":[{"kind":"owns","ids":[492],"text":"Possède Shaymin (Forme Terrestre)"},{"kind":"item","item":"gracidea","text":"Reçois la Gracidée au Pré de Floraville, le jour, avec Shaymin dans ton équipe"}]}}` |
| 49 | hoenn | 天空柱 | 烈空坐 (#384) | 0.67 | `{"id":384,"sky":"wind","arena":"rayquaza-pilier-celeste","hp":10.13,"power":0.262,"dex":[252,386],"areas":["rse:sky-pillar-1f","rse:sky-pillar-3f","rse:sky-pillar-5f"],"badge":"Pluie","bg":"mountain","fallback":"cave","level":100,"burst":"dragon-ascent","cond":{"kind":"owns","ids":[383,382],"text":"Possède Groudon et Kyogre"}}` |

## 2. 游走传说宝可梦（`CONFIG.ROAMING`）
```json
{
  "GROUPS": [
    {
      "ids": [
        243,
        244,
        245
      ],
      "unlock": "Maître Johto",
      "regions": [
        "johto"
      ]
    },
    {
      "ids": [
        380,
        381
      ],
      "unlock": "Maître Hoenn",
      "regions": [
        "hoenn"
      ]
    },
    {
      "ids": [
        481
      ],
      "unlock": "Maître Sinnoh",
      "regions": [
        "sinnoh"
      ]
    },
    {
      "ids": [
        641,
        642
      ],
      "unlock": "Maître Unys",
      "regions": [
        "unova"
      ]
    }
  ],
  "STAY_MIN": 15,
  "CATCH": 0.04,
  "MIN_LEVEL": 100,
  "WEATHER": {
    "243": "storm",
    "244": "sun",
    "245": "rain",
    "380": "breeze",
    "381": "breeze",
    "641": "gale",
    "642": "storm"
  }
}
```

## 3. 活动传说 Boss（`Events.LEGENDS`）
| 宝可梦 | 战力系数 | 区域 | 弱点/属性 | 光环/天气 |
| --- | --- | --- | --- | --- |
| 火焰鸟 (#146) | 2.36 | 冠军之路 | 火、岩石、地面 | {"weather":"sun","light":"#ffc89a"} |
| 闪电鸟 (#145) | 3.84 | 无人发电厂 | 电、飞行、钢 | {"weather":"storm","light":"#7c84b8"} |
| 急冻鸟 (#144) | 2.88 | 双子岛 | 冰、水、超能力 | {"weather":"snow","light":"#5866a8"} |
| 超梦 (#150) | 1.98 | 华蓝洞窟 | 超能力、幽灵、格斗 | {"light":"#8a6fb8"} |
| 梦幻 (#151) | 1.87 |  | 超能力、一般、草 | - |
| 雷公 (#243) | 2.49 | 38号道路 | 电、一般、钢 | {"weather":"storm","light":"#7c84b8"} |
| 炎帝 (#244) | 3.05 | 烧焦塔 | 火、地面、岩石 | {"weather":"sun","light":"#ffc89a"} |
| 水君 (#245) | 2.1 | 愤怒之湖 | 水、冰、一般 | {"weather":"rain","light":"#8fa6d8"} |
| 洛奇亚 (#249) | 2.16 | 漩涡列岛 | 超能力、飞行、水 | {"weather":"storm","light":"#6f86b8"} |
| 凤王 (#250) | 2.72 | 锡之塔 | 火、飞行、地面 | - |
| 时拉比 (#251) | 2.36 | 桐树林 | 草、超能力、虫 | - |

## 4. 传说谜题（`LegendZones.RIDDLES`）
```json
{
  "regirock": {
    "place": "Ruines du Désert",
    "scene": "hoenn-ruines-desert",
    "text": "Un Pokémon Combat",
    "en": "A Fighting Pokémon",
    "type": "fighting",
    "legend": 377
  },
  "registeel": {
    "place": "Tombeau Antique",
    "scene": "hoenn-tombeau-antique",
    "text": "Un Pokémon Vol",
    "en": "A Flying Pokémon",
    "type": "flying",
    "legend": 379
  },
  "regice": {
    "place": "Grotte de l'Île",
    "scene": "hoenn-grotte-island",
    "text": "Attends",
    "en": "Wait",
    "wait": true,
    "legend": 378
  },
  "regigigas": {
    "place": "Temple de Frimapic",
    "scene": "sinnoh-temple-frimapic",
    "text": "Les trois géants",
    "en": "The three giants",
    "team": [
      377,
      378,
      379
    ],
    "legend": 486
  },
  "keldeo": {
    "place": "Tourbière Flocombe",
    "text": "Les trois épées",
    "en": "The three swords",
    "team": [
      638,
      639,
      640
    ],
    "legend": 647,
    "script": "unova"
  },
  "landorus": {
    "place": "Autel Abondance",
    "text": "Le vent et la foudre",
    "en": "The wind and the lightning",
    "team": [
      641,
      642
    ],
    "legend": 645,
    "script": "unova"
  }
}
```
