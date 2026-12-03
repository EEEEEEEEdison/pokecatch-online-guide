if (process.argv.includes('--fix-sub80')) {
  throw new Error('--fix-sub80 已停用。请直接运行 refine-taste-17.mjs 精修首通梯度。');
}
await import('./prune-legend-challenges.mjs');
