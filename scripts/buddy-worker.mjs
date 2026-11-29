/**
 * 开荒配队「设为伙伴」推图效率实测 Worker
 *
 * 按原版伙伴公式（BUDDY_XP_MULT = 1.3 + 稀有度 BUDDY_KOS 周期额外经验 + 自动等级进化）
 * 计算将第 i 只设为伙伴获得的真实等级/进化领先，并用原版战斗引擎实测该伙伴能把整支队伍
 * 在「本章突破 + 下章推进 + 下下章穿透」上推得有多远。
 */

import { parentPort } from 'node:worker_threads';
import { createEngine } from '../../sim/core/engine.mjs';

const eng = await createEngine({ autoUpdate: false });
const g = eng.g;
g.Game.load();

function simulateBuddyAdvantage(monId, baseLv, targetLv, cap) {
  const G = g.Game;
  const startLv = Math.max(5, Math.round(targetLv * 0.72));
  const nonBuddyEndLv = Math.max(startLv, Math.min(cap, baseLv));

  // 计算非伙伴从 startLv 升到 nonBuddyEndLv 所需的真实累计经验
  let refXp = 0;
  for (let lv = startLv; lv < nonBuddyEndLv; lv++) {
    refXp += G.xpForNext({ id: monId, level: lv });
  }
  // 即使 startLv === nonBuddyEndLv，也给一小段推进期的基准经验（约 2 级）
  if (refXp <= 0) {
    refXp = G.xpForNext({ id: monId, level: nonBuddyEndLv }) * 1.5;
  }

  // 估算达成这段经验所需的战斗击倒数（按同级单场平均经验近似）
  const avgBattleXp = Math.max(25, G.candyXp({ id: monId, level: Math.max(5, Math.round((startLv + nonBuddyEndLv) / 2)) }) / 3);
  const estKOs = Math.max(12, Math.min(180, Math.round(refXp / avgBattleXp)));

  // 模拟伙伴在同等刷怪量下获得的 1.3x 战斗经验 + 周期 buddyCandy 经验与自动进化
  const mon = G.makeMon(monId, startLv, { shiny: false });
  const koGoalAtCur = G.buddyGoal({ id: monId, level: targetLv });
  let totalBuddyXp = Math.round(refXp * (g.CONFIG.BUDDY_XP_MULT || 1.3));
  let koAcc = 0;
  let curId = monId;
  let curLv = startLv;
  let evolvedTo = null;

  // 分步模拟击倒触发 buddyCandy
  for (let k = 0; k < estKOs; k++) {
    koAcc++;
    const goal = G.buddyGoal({ id: curId, level: curLv });
    if (koAcc >= goal) {
      koAcc = 0;
      totalBuddyXp += G.candyXp({ id: curId, level: curLv });
    }
  }

  // 将 totalBuddyXp 折算成最终伙伴等级与提前进化
  let remXp = totalBuddyXp;
  while (curLv < cap) {
    const need = G.xpForNext({ id: curId, level: curLv });
    if (remXp < need) break;
    remXp -= need;
    curLv++;
    const evo = G.levelEvolution({ id: curId, level: curLv });
    if (evo?.to && G.DEX[evo.to]) {
      curId = evo.to;
      evolvedTo = evo.to;
    }
  }

  const deltaLv = Math.max(1, curLv - nonBuddyEndLv);
  return {
    curId,
    curLv: Math.min(cap, curLv),
    deltaLv,
    evolvedTo,
    koGoal: koGoalAtCur,
  };
}

function advanceMonByLevels(monId, fromLv, deltaLv, cap) {
  const G = g.Game;
  let curId = monId;
  let curLv = Math.min(cap, fromLv);
  const target = Math.min(cap, fromLv + deltaLv);
  let evolvedTo = null;
  while (curLv < target) {
    curLv++;
    const evo = G.levelEvolution({ id: curId, level: curLv });
    if (evo?.to && G.DEX[evo.to]) {
      curId = evo.to;
      evolvedTo = evo.to;
    }
  }
  return { id: curId, lv: curLv, evolvedTo };
}

async function evalBossStrength(chNo, teamPairs, runs, seed) {
  let wins = 0;
  let totalTurns = 0;
  let totalHpRatio = 0;
  for (let i = 0; i < runs; i++) {
    const r = await eng.runOnce(
      {
        mode: 'chapter',
        target: chNo,
        team: teamPairs,
        env: { bossOnly: true },
      },
      seed + i,
      false
    );
    if (r.cleared) wins++;
    totalTurns += r.totalTurns || 0;
    const surv = r.survivors || [];
    const hpSum = surv.reduce((a, s) => a + Math.max(0, s.hp || 0), 0);
    const maxSum = Math.max(1, surv.reduce((a, s) => a + Math.max(1, s.maxHp || 1), 0));
    totalHpRatio += hpSum / maxSum;
  }
  return {
    winRate: +(wins / runs * 100).toFixed(1),
    avgTurns: +(totalTurns / runs).toFixed(1),
    avgHpPct: +(totalHpRatio / runs * 100).toFixed(1),
  };
}

async function evalTeamTask(task) {
  const { key, chNo, chapterCap, nextCh1, nextCap1, nextCh2, nextCap2, ids, levels, runs } = task;
  const ranks = ids.map(() => null);
  const tips = ids.map(() => '');

  const eligible = [];
  for (let i = 0; i < ids.length; i++) {
    const lv = levels[i] ?? chapterCap;
    if (lv <= 5) {
      tips[i] = 'Lv.5 挂件位，无需设伙伴';
      continue;
    }
    eligible.push(i);
  }

  if (!eligible.length) return { id: task.id, key, ranks, tips };

  // 基准：推进期略低等级（86%）用于区分本章突破贡献
  const baseLevels = levels.map((lv) => (lv <= 5 ? 5 : Math.max(5, Math.round(lv * 0.86))));

  const slotResults = [];
  for (const idx of eligible) {
    const targetLv = levels[idx] ?? chapterCap;
    const adv = simulateBuddyAdvantage(ids[idx], baseLevels[idx], targetLv, chapterCap);

    // 1. 测试「本章推进突破」：把伙伴领先加到 idx 上，其余人保持推进期 86% 等级
    const curTeam = ids.map((pid, j) =>
      j === idx ? [adv.curId, adv.curLv] : [pid, baseLevels[j]]
    );
    const curRes = await evalBossStrength(chNo, curTeam, runs, 31000 + chNo * 131);

    // 2. 测试「下一章穿透推进（走得更远）」：全队达到本章目标等级，idx 带着伙伴领先冲击下章！
    let next1Res = { winRate: 0, avgTurns: 0, avgHpPct: 0 };
    let nextEvo = adv.evolvedTo;
    if (nextCh1) {
      const cap1 = nextCap1 || 100;
      const fwd1 = advanceMonByLevels(ids[idx], targetLv, adv.deltaLv, cap1);
      if (fwd1.evolvedTo) nextEvo = fwd1.evolvedTo;
      const nextTeam1 = ids.map((pid, j) =>
        j === idx ? [fwd1.id, fwd1.lv] : [pid, levels[j]]
      );
      next1Res = await evalBossStrength(nextCh1, nextTeam1, runs, 51000 + nextCh1 * 137);
    }

    // 3. 若下章已较高胜率推进，继续测下下章穿透（进一步拉大“走得更远”的差距）
    let next2Res = { winRate: 0, avgTurns: 0, avgHpPct: 0 };
    if (nextCh2 && next1Res.winRate >= 50) {
      const cap2 = nextCap2 || 100;
      const fwd2 = advanceMonByLevels(ids[idx], targetLv, adv.deltaLv + 2, cap2);
      if (fwd2.evolvedTo && !nextEvo) nextEvo = fwd2.evolvedTo;
      const nextTeam2 = ids.map((pid, j) =>
        j === idx ? [fwd2.id, fwd2.lv] : [pid, levels[j]]
      );
      next2Res = await evalBossStrength(nextCh2, nextTeam2, Math.max(4, Math.floor(runs * 0.6)), 71000 + nextCh2 * 149);
    }

    // 综合「推图推进深度」得分：下章穿透（权重最高）+ 下下章穿透 + 本章突破 + 残血效率 + 速度
    const pushScore =
      next1Res.winRate * 1.45 +
      next1Res.avgHpPct * 0.35 +
      next2Res.winRate * 1.15 +
      next2Res.avgHpPct * 0.25 +
      curRes.winRate * 1.0 +
      curRes.avgHpPct * 0.3 -
      curRes.avgTurns * 0.15 +
      (nextEvo ? 4 : 0);

    slotResults.push({
      idx,
      pushScore,
      curWr: curRes.winRate,
      next1Wr: next1Res.winRate,
      next2Wr: next2Res.winRate,
      koGoal: adv.koGoal,
      deltaLv: adv.deltaLv,
      evoName: nextEvo ? eng.getMonName(nextEvo) : null,
      hasNext1: Boolean(nextCh1),
    });
  }

  slotResults.sort((a, b) => b.pushScore - a.pushScore || a.idx - b.idx);
  slotResults.forEach((sr, orderIdx) => {
    const rank = orderIdx + 1;
    ranks[sr.idx] = rank;
    const parts = [];
    if (sr.evoName) parts.push(`可提前进化${sr.evoName}`);
    if (sr.hasNext1) parts.push(`冲下章胜率 ${Math.round(sr.next1Wr)}%`);
    parts.push(`推进期本章胜率 ${Math.round(sr.curWr)}%`);
    parts.push(`每 ${sr.koGoal} 胜触发额外经验`);
    tips[sr.idx] = `第 ${rank} 顺位设伙伴（实测推图效率：${parts.join(' · ')}）`;
  });

  return { id: task.id, key, ranks, tips };
}

parentPort.on('message', async (task) => {
  try {
    const result = await evalTeamTask(task);
    parentPort.postMessage({ id: task.id, ok: true, result });
  } catch (err) {
    parentPort.postMessage({ id: task.id, ok: false, error: err?.message || String(err) });
  }
});
