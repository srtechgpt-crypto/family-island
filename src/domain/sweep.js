// 버전 14 한꺼번에 줍기(순수 계산): 버튼이 가리킨 것 먼저, 나머지는 가까운 순(같으면 id 순). 걸어서 닿는 것만
export const SWEEP = { r: 3.5, ground: 8, solid: 5 };
const key = (x, y) => x + "," + y;
// 나에게서 r+1칸 안에서 걸어서 갈 수 있는 칸
export function reachCells(walkable, x, y, r = SWEEP.r) {
  const sx = Math.floor(x), sy = Math.floor(y), seen = new Set([key(sx, sy)]), q = [[sx, sy]];
  while (q.length) {
    const [cx, cy] = q.shift();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + a, ny = cy + b, k = key(nx, ny);
      if (seen.has(k) || Math.hypot(nx + .5 - x, ny + .5 - y) > r + 1 || !walkable(nx + .5, ny + .5)) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return seen;
}
export function sweepList(first, others, me, walkable, max, r = SWEEP.r) {
  const cells = reachCells(walkable, me.x, me.y, r), dist = o => Math.hypot(o.x + .5 - me.x, o.y + .5 - me.y);
  const near = o => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => cells.has(key(o.x + a, o.y + b)));
  const out = [first], ids = new Set([first.zone + "/" + first.id]);
  for (const o of others.filter(o => dist(o) <= r && near(o)).sort((a, b) => dist(a) - dist(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (out.length >= max) break;
    const id = o.zone + "/" + o.id; if (ids.has(id)) continue; ids.add(id); out.push(o);
  }
  return out;
}
export function tally(list) { const m = new Map(); for (const { item, qty } of list) if (qty > 0) m.set(item, (m.get(item) || 0) + qty); return [...m]; }
