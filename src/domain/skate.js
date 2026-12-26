// 버전 15 펭귄 줄 세우기(60초, 순수 계산): 누른 쪽으로 미끄러지며 아기 펭귄을 줄줄이 달고 이글루에 데려다준다.
// 줄이 길수록 점수가 크게 늘지만, 구르는 눈덩이가 닿은 자리부터 뒤를 끊는다. 10ms 고정 걸음이라 같은 seed·같은 조작이면 결과가 같다.
import { rng } from "./fishrush.js";
export const SKATE = { ms: 60000, W: 200, H: 100, door: [100, 4], doorR: 14, calm: 25, pull: 24, acc: 90, vmax: 46, keep: .55, bounce: .6, reach: 8, gap: 6, max: 8, start: 5, every: 1200, few: 6,
  ballMs: 15000, balls: 4, ballV: 28, ballR: 9, tailR: 7, stunMs: 800, safeMs: 1200, dropMs: 800, goldAt: 50000, gold: 5, tick: 10 };
const S = SKATE, hyp = (a, b) => Math.sqrt(a * a + b * b);   // Math.hypot은 폰에서 느림

export function newSkate(seed) {
  const s = { t: 0, acc: 0, x: 100, y: 45, vx: 0, vy: 0, hold: false, px: 100, py: 45, line: [], trail: [], ps: [], balls: [], stun: 0, safe: 0, next: S.every, id: 0, score: 0, count: 0, best: 0, goldDone: false, over: false, rnd: rng(seed), ev: [] };
  for (let i = 60; i >= 0; i--) s.trail.push([100, 45 - i * .5]);
  for (let i = 0; i < S.start; i++) born(s, false);
  addBall(s); return s;
}
function born(s, gold) {
  let x, y, n = 0; do { x = 8 + s.rnd() * (S.W - 16); y = 10 + s.rnd() * (S.H - 18); } while (++n < 40 && (hyp(x - S.door[0], y - S.door[1]) < S.calm || hyp(x - s.x, y - s.y) < 16));
  s.ps.push({ id: ++s.id, x, y, gold, w: 0 });
}
function addBall(s) {
  const left = s.x > S.W / 2, a = (s.rnd() - .5) * 1.6;   // 나에게서 먼 쪽에서 굴러 들어온다
  s.balls.push({ x: left ? 6 : S.W - 6, y: 40 + s.rnd() * 45, vx: Math.cos(a) * S.ballV * (left ? 1 : -1), vy: Math.sin(a) * S.ballV, roll: 0, warn: 900 });
  s.ev.push({ e: "ball" });
}
// 내 뒤 i번째 펭귄 자리: 내가 지나온 길을 gap 간격으로 따라온다
export function tailAt(s, i) {
  const T = s.trail; let need = S.gap * (i + 1), ax = s.x, ay = s.y;
  for (let j = T.length - 1; j >= 0; j--) { const d = hyp(T[j][0] - ax, T[j][1] - ay); if (d >= need && d > 0) return [ax + (T[j][0] - ax) * need / d, ay + (T[j][1] - ay) * need / d]; need -= d; ax = T[j][0]; ay = T[j][1]; }
  return [ax, ay];
}
export const linePt = n => n * (n + 1) / 2;

export function stepSkate(s, ms) {
  s.ev = []; s.acc += Math.max(0, Math.min(1000, ms));
  while (s.acc >= S.tick && !s.over) { s.acc -= S.tick; tick(s); }
  return s;
}
function lose(s, from) {   // from번째부터 뒤가 떨어져 그 자리에 남는다
  const gone = s.line.slice(from);
  gone.forEach((p, k) => { const [x, y] = tailAt(s, from + k); s.ps.push({ ...p, x: Math.max(6, Math.min(S.W - 6, x)), y: Math.max(8, Math.min(S.H - 6, y)), w: S.dropMs }); });
  s.line = s.line.slice(0, from); return gone.length;
}
function tick(s) {
  const dt = S.tick / 1000; s.t += S.tick;
  if (s.t >= S.ms) { s.score += s.line.length; s.left = s.line.length; s.over = true; s.ev.push({ e: "over", left: s.line.length }); return; }
  s.stun = Math.max(0, s.stun - S.tick); s.safe = Math.max(0, s.safe - S.tick);
  // 미끄러지기
  if (s.hold && !s.stun) { const dx = s.px - s.x, dy = s.py - s.y, d = hyp(dx, dy); if (d > 1.5) { s.vx += dx / d * S.acc * dt; s.vy += dy / d * S.acc * dt; } }
  const [gx, gy] = S.door, gd = hyp(gx - s.x, gy - s.y);
  if (s.line.length && gd < S.pull && gd > 1) { s.vx += (gx - s.x) / gd * 40 * dt; s.vy += (gy - s.y) / gd * 40 * dt; }
  const k = Math.pow(S.keep, dt); s.vx *= k; s.vy *= k; const v = hyp(s.vx, s.vy); if (v > S.vmax) { s.vx *= S.vmax / v; s.vy *= S.vmax / v; }
  s.x += s.vx * dt; s.y += s.vy * dt;
  if (s.x < 5 || s.x > S.W - 5) { s.vx *= -S.bounce; s.x = Math.max(5, Math.min(S.W - 5, s.x)); }
  if (s.y < 6 || s.y > S.H - 4) { s.vy *= -S.bounce; s.y = Math.max(6, Math.min(S.H - 4, s.y)); }
  const L = s.trail[s.trail.length - 1]; if (hyp(L[0] - s.x, L[1] - s.y) >= .5) { s.trail.push([s.x, s.y]); if (s.trail.length > 140) s.trail.shift(); }
  // 펭귄
  s.next -= S.tick; if (s.next <= 0) { s.next = S.every; if (s.ps.length < S.few) born(s, false); }
  if (!s.goldDone && s.t >= S.goldAt) { s.goldDone = true; born(s, true); s.ev.push({ e: "gold" }); }
  for (const p of s.ps) p.w = Math.max(0, p.w - S.tick);
  if (!s.stun) for (const p of s.ps) if (!p.w && s.line.length < S.max && hyp(p.x - s.x, p.y - s.y) < S.reach) { p.got = true; s.line.push({ id: p.id, gold: p.gold }); s.ev.push({ e: "join", n: s.line.length, gold: p.gold }); }
  s.ps = s.ps.filter(p => !p.got);
  // 눈덩이
  if (s.balls.length < S.balls && s.t >= S.ballMs * s.balls.length) addBall(s);
  for (const b of s.balls) {
    if (b.warn > 0) { b.warn -= S.tick; continue; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.roll += S.ballV * dt;
    if (b.x < 5 || b.x > S.W - 5) { b.vx = Math.abs(b.vx) * (b.x < 5 ? 1 : -1); } if (b.y < 16 || b.y > S.H - 5) { b.vy = Math.abs(b.vy) * (b.y < 16 ? 1 : -1); }
    if (s.safe) continue;
    if (hyp(b.x - s.x, b.y - s.y) < S.ballR) { const lost = lose(s, Math.floor(s.line.length / 2)); s.stun = S.stunMs; s.safe = S.stunMs + S.safeMs; const d = hyp(s.x - b.x, s.y - b.y) || 1; s.vx = (s.x - b.x) / d * 22; s.vy = (s.y - b.y) / d * 22; s.ev.push({ e: "hit", lost }); continue; }
    for (let i = 0; i < s.line.length; i++) { const [x, y] = tailAt(s, i); if (hyp(b.x - x, b.y - y) < S.tailR) { const lost = lose(s, i); s.safe = S.safeMs; s.ev.push({ e: "cut", lost }); break; } }
  }
  // 이글루 도착
  if (s.line.length && hyp(s.x - gx, s.y - gy) < S.doorR) {
    const n = s.line.length, g = s.line.filter(p => p.gold).length, pt = linePt(n) + g * S.gold;
    s.score += pt; s.count += n; s.best = Math.max(s.best, n); s.line = []; s.ev.push({ e: "home", n, pt, gold: g > 0 });
  }
}
