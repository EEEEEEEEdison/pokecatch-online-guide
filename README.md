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

## 部署到 GitHub Pages

仓库已内置 `.github/workflows/deploy.yml`：

1. 推送本目录到 GitHub 公开仓库的 `main` 分支。
2. 在仓库 Settings → Pages 中将 Source 设为 **GitHub Actions**。
3. 每次推送到 `main` 后会自动按仓库名计算 `SITE_BASE` 并发布上线。
