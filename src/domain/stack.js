// 버전 15 눈사람 쌓기(순수 계산): 좌우로 움직이는 눈덩이를 톡 쳐서 떨어뜨려 쌓는다. 하트 2개, 90초. 10ms 고정 걸음.
import { rng } from "./fishrush.js";
export const STACK = { ms: 90000, half: 60, v: 45, up: 1.03, cap: 2.2, perfect: 3, good: 8, edge: 16.5, fall: 450, wait: 450, hearts: 2, full: 5, hint: 8000, auto: 20000, end: 900, tick: 10 };
const K = STACK;
export const stackV = n => K.v * Math.min(K.cap, Math.pow(K.up, n));

export function newStack(seed) {
  const s = { t: 0, acc: 0, hold: false, tap: false, mode: "swing", x: 0, dir: 1, at: 0, idle: 0, tower: [{ x: 0 }], n: 0, hearts: K.hearts, combo: 0, score: 0, count: 0, best: 0, miss: null, over: false, rnd: rng(seed), ev: [] };
  ready(s); return s;
}
function ready(s) { const top = s.tower[s.tower.length - 1]; s.dir = s.rnd() < .5 ? 1 : -1; s.cx = top.x; s.x = s.cx - s.dir * K.half; s.mode = "swing"; s.at = 0; s.idle = 0; s.tap = false; }
// 덩이가 움직이는 동안의 누름만 받는다(떨어지는 중·다음 덩이 나오는 중은 무시)
export function tapStack(s) { if (!s.over && s.mode === "swing") s.tap = true; }

export function stepStack(s, ms) {
  s.ev = []; s.acc += Math.max(0, Math.min(1000, ms));
  while (s.acc >= K.tick && !s.over) { s.acc -= K.tick; tick(s); }
  return s;
}
function tick(s) {
  s.t += K.tick; s.at += K.tick;
  if (s.mode === "end") { if (s.at >= K.end) { s.over = true; s.ev.push({ e: "over" }); } return; }
  if (s.t >= K.ms && s.mode !== "fall") { s.t = K.ms; s.over = true; s.ev.push({ e: "over", time: true }); return; }   // 떨어지던 덩이는 끝까지 본다
  if (s.mode === "swing") {
    s.x += s.dir * stackV(s.n) * K.tick / 1000; const d = s.x - s.cx; if (Math.abs(d) >= K.half) { s.x = s.cx + Math.sign(d) * K.half; s.dir = -Math.sign(d); }
    s.idle += K.tick; if (s.tap || s.idle >= K.auto) { s.tap = false; s.mode = "fall"; s.at = 0; s.ev.push({ e: "drop" }); }
  } else if (s.mode === "fall") { if (s.at >= K.fall) land(s); }
  else if (s.mode === "wait") { if (s.at >= K.wait) ready(s); }
}
function land(s) {
  const top = s.tower[s.tower.length - 1], d = Math.abs(s.x - top.x); s.at = 0;
  if (d > K.edge) {
    s.hearts--; s.combo = 0; s.miss = { x: s.x, side: Math.sign(s.x - top.x) }; s.mode = s.hearts > 0 ? "wait" : "end"; s.ev.push({ e: "miss", hearts: s.hearts }); return;
  }
  let pt = d <= K.good ? 2 : 1; const perfect = d <= K.perfect;
  if (perfect) { s.combo++; pt = Math.min(6, 2 + s.combo); s.x = top.x; } else s.combo = 0;   // 딱 맞으면 자리도 똑바로
  s.miss = null; s.tower.push({ x: s.x }); s.n++; s.count = s.n; s.best = Math.max(s.best, s.combo); s.score += pt; s.ev.push({ e: "land", pt, perfect, combo: s.combo });
  if (s.n % 3 === 0) { s.score += K.full; s.ev.push({ e: "full", k: s.n / 3 }); }
  s.mode = "wait";
}
