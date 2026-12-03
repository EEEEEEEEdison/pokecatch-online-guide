# PokeCatch Online 实测攻略站

基于 VitePress 构建的静态攻略站，数据由上层目录的模拟结果同步生成，不包含原版游戏脚本。

## 本地开发

```bash
npm install
npm run sync   # 从 ../data 同步精简 JSON 与基础参考文档
npm run dev    # 启动本地预览
```

## 构建静态产物

```bash
npm run build:full
```

构建输出位于 `docs/.vitepress/dist/`。

## 重算养成路线

在本目录运行以下命令。模拟使用上层目录的本地游戏引擎、边际收益样本和 Python SciPy。

```bash
node ../sim/analyzers/growth-first-clear.mjs
node ../sim/analyzers/growth-first-clear.mjs --all
node ../sim/analyzers/marginal-v4-baseline-detail.mjs
node ../sim/analyzers/marginal-v4-parallel.mjs 16 12
node scripts/build-growth-route.mjs
npm run build
```

路线从满级非闪 R0 开始。开局阵容包含盖诺赛克特本体和火焰卡带。其余六个精英形态按首通顺序加入候选阵容。每个工作日口味与周末模式各使用 28 个战斗种子，按一周内的出现比例加权。首领里程碑以到达 R5 的样本比例至少 80% 为准。精英首通配置需在 200 场验证中获胜至少 3 场。路线推进时按当时的整队配置复测，并依次检查卡带阶位。

求解器按历史边际收益分批筛选下一步，用当前队伍实测候选，并比较直接升级与投入几步后解锁新形态的收益。宝石积累速度按当前地下碎片期望相对开局的比例估算，进阶后按练回满级评估战力。页面展示这组假设下的推荐顺序。

解锁收益使用相同的队员等级、进阶和口味配置对照。地下通道同时优化 12 支队伍，比较允许和禁用新形态时的总碎片差。页面只列出首通时能提升收益且用到新形态的阵容。

## 部署到 GitHub Pages

仓库已内置 `.github/workflows/deploy.yml`：

1. 推送本目录到 GitHub 公开仓库的 `main` 分支。
2. 在仓库 Settings → Pages 中将 Source 设为 **GitHub Actions**。
3. 每次推送到 `main` 后会自动按仓库名计算 `SITE_BASE` 并发布上线。
