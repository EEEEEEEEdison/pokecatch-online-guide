export interface ScatterPointInput {
  rawX: number;
  rawY: number;
}

export interface RelaxOptions {
  minDist: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  iterations?: number;
  maxDrift?: number;
}

/**
 * 轻量确定性圆形避让：保留真实散点分布趋势，同时拉开重叠头像便于逐个识别与点击。
 */
export function relaxScatterPoints<T extends ScatterPointInput>(
  items: T[],
  opts: RelaxOptions
): (T & { x: number; y: number; drifted: boolean })[] {
  const { minDist, minX, maxX, minY, maxY, iterations = 22, maxDrift = minDist * 1.45 } = opts;
  const pts = items.map((it) => ({
    ...it,
    x: it.rawX,
    y: it.rawY
  }));

  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i];
        const b = pts[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        if (dist < 0.001) {
          const angle = (i * 2.39996 + j * 0.7) % (Math.PI * 2);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          dist = 1;
        }
        if (dist < minDist) {
          const push = (minDist - dist) * 0.48;
          const ux = dx / dist;
          const uy = dy / dist;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
    }

    for (const p of pts) {
      p.x += (p.rawX - p.x) * 0.1;
      p.y += (p.rawY - p.y) * 0.1;

      const ddx = p.x - p.rawX;
      const ddy = p.y - p.rawY;
      const d = Math.hypot(ddx, ddy);
      if (d > maxDrift) {
        p.x = p.rawX + (ddx / d) * maxDrift;
        p.y = p.rawY + (ddy / d) * maxDrift;
      }

      p.x = Math.max(minX, Math.min(maxX, p.x));
      p.y = Math.max(minY, Math.min(maxY, p.y));
    }
  }

  return pts.map((p) => ({
    ...p,
    drifted: Math.hypot(p.x - p.rawX, p.y - p.rawY) > 6
  }));
}
