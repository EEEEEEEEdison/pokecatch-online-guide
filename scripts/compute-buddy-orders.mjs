/**
 * 多核计算全 84 章开荒推荐配队的「设为伙伴」真实推图效率顺位
 * 输出：site/docs/.vitepress/data/buddy-orders.json（供 sync-data.mjs 嵌入 chapters.json）
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');
const WORKER_PATH = path.resolve(__dirname, 'buddy-worker.mjs');
const CHAPTERS_PATH = path.join(SITE_DIR, 'docs', '.vitepress', 'data', 'chapters.json');
const OUT_PATH = path.join(SITE_DIR, 'docs', '.vitepress', 'data', 'buddy-orders.json');

const NUM_WORKERS = Math.min(18, Math.max(4, os.cpus().length - 2));

class WorkerPool {
  constructor(size) {
    this.workers = [];
    this.queue = [];
    this.inflight = new Map();
    this.nextId = 1;
    for (let i = 0; i < size; i++) {
      const w = new Worker(WORKER_PATH);
      w.busy = false;
      w.on('message', (msg) => {
        w.busy = false;
        const p = this.inflight.get(msg.id);
        this.inflight.delete(msg.id);
        if (p) {
          if (msg.ok) p.resolve(msg.result);
          else p.reject(new Error(msg.error));
        }
        this._drain();
      });
      w.on('error', (err) => console.error('Buddy worker error:', err));
      this.workers.push(w);
    }
  }
  run(task) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.queue.push({ task: { ...task, id }, resolve, reject });
      this._drain();
    });
  }
  _drain() {
    for (const w of this.workers) {
      if (!w.busy && this.queue.length) {
        const item = this.queue.shift();
        w.busy = true;
        this.inflight.set(item.task.id, { resolve: item.resolve, reject: item.reject });
        w.postMessage(item.task);
      }
    }
  }
  async close() {
    await Promise.all(this.workers.map((w) => w.terminate()));
  }
}

async function main() {
  const t0 = Date.now();
  const chData = JSON.parse(fs.readFileSync(CHAPTERS_PATH, 'utf8'));
  const chapters = chData.chapters || [];
  const byNo = new Map(chapters.map((c) => [c.chapterNo, c]));

  // 收集全部去重后的 (chNo, ids, levels) 组合（Top 1 / 联盟默认用 10 次模拟，其余 Top 2-10 用 6 次模拟）
  const taskMap = new Map();
  for (const ch of chapters) {
    const n1 = byNo.get(ch.chapterNo + 1);
    const n2 = byNo.get(ch.chapterNo + 2);
    const nextCh1 = n1 && n1.region === ch.region ? n1.chapterNo : null;
    const nextCap1 = nextCh1 ? n1.chapterCap : null;
    const nextCh2 = n2 && n2.region === ch.region ? n2.chapterNo : null;
    const nextCap2 = nextCh2 ? n2.chapterCap : null;

    for (const br of ch.branchPool || []) {
      const list = [
        ...(br.leagueDefaultTeam ? [{ t: br.leagueDefaultTeam, isTop: true }] : []),
        ...(br.teams || []).map((t, idx) => ({ t, isTop: idx === 0 })),
      ];
      for (const { t, isTop } of list) {
        const lvArr = t.levels?.length ? t.levels : t.ids.map(() => t.level);
        const key = `${ch.chapterNo}|${t.ids.join(',')}|${lvArr.join(',')}`;
        const prev = taskMap.get(key);
        if (!prev || (isTop && !prev.isTop)) {
          taskMap.set(key, {
            key,
            chNo: ch.chapterNo,
            chapterCap: br.chapterCap ?? ch.chapterCap ?? 100,
            nextCh1,
            nextCap1,
            nextCh2,
            nextCap2,
            ids: t.ids,
            levels: lvArr,
            runs: isTop ? 10 : 6,
            isTop,
          });
        }
      }
    }
  }

  const existingMap = fs.existsSync(OUT_PATH)
    ? JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'))
    : {};
  const allTasks = [...taskMap.values()];
  const outMap = {};
  const tasks = [];
  for (const tk of allTasks) {
    if (existingMap[tk.key]) {
      outMap[tk.key] = existingMap[tk.key];
    } else {
      tasks.push(tk);
    }
  }
  console.log(`启动 ${NUM_WORKERS} 核实测全 84 章伙伴推图顺位：总计 ${allTasks.length} 组，复用缓存 ${Object.keys(outMap).length} 组，新增实测 ${tasks.length} 组...`);

  if (tasks.length) {
    const pool = new WorkerPool(NUM_WORKERS);
    let done = 0;
    try {
      await Promise.all(
        tasks.map(async (tk) => {
          const res = await pool.run(tk);
          outMap[res.key] = { r: res.ranks, t: res.tips };
          done++;
          if (done % 250 === 0 || done === tasks.length) {
            console.log(`  进度 ${done}/${tasks.length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
          }
        })
      );
    } finally {
      await pool.close();
    }
  }

  fs.writeFileSync(OUT_PATH, JSON.stringify(outMap), 'utf8');
  console.log(`✓ 已生成 ${OUT_PATH}（${Object.keys(outMap).length} 组，耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s）`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
