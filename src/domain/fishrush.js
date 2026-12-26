// 버전 13 낚시 대회(90초, 순수 계산): 꾹 누르면 바늘이 내려가고 떼면 올라온다. 닿은 물고기를 최대 3마리 달고 물 위로 올리면 점수.
// 3마리가 차면 누르고 있어도 저절로 올라온다(어린아이도 점수를 얻게).
// 시간이 끝나는 순간 달고 있던 물고기도 점수로 친다(아쉬워하지 않게, 안내 문구에도 적음).
// 화면·소리는 ev 목록만 보고 그린다. 난수는 seed로 정해져 같은 seed·같은 조작이면 결과가 같다.
export const RUSH = { ms: 90000, W: 200, H: 100, hookX: 100, sink: 66, rise: 58, heavy: 5, max: 3, stunMs: 1100, goldMs: 15000, cap: 999 };
// 물고기: 점수, 헤엄치는 깊이, 빠르기, 닿는 크기, 나올 비율
export const KIND = {
  blue:   { pt: 1, y: [16, 42], v: [16, 26], r: 6, w: 26 },
  clown:  { pt: 2, y: [22, 56], v: [20, 32], r: 6, w: 20 },
  green:  { pt: 3, y: [36, 70], v: [18, 30], r: 7, w: 16 },
  puffer: { pt: 4, y: [44, 78], v: [12, 20], r: 8, w: 10 },
  red:    { pt: 5, y: [58, 88], v: [26, 40], r: 8, w: 9 },
  tuna:   { pt: 8, y: [72, 94], v: [38, 54], r: 9, w: 6 },
  gold:   { pt: 15, y: [66, 94], v: [46, 62], r: 7, w: 2 },
  boot:   { pt: 0, y: [40, 86], v: [8, 14], r: 7, w: 5 },
  jelly:  { pt: 0, y: [26, 76], v: [8, 16], r: 7, w: 9, bad: true },
};
const NAMES = Object.keys(KIND);

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function newRush(seed) {
  const s = { t: 0, y: 6, hold: false, bag: [], fish: [], score: 0, count: 0, best: 0, stun: 0, next: 0, id: 0, over: false, rnd: rng(seed), ev: [] };
  for (let i = 0; i < 6; i++) spawn(s, true);
  return s;
}
function spawn(s, anywhere) {
  const golden = RUSH.ms - s.t <= RUSH.goldMs, w = n => n === "gold" && golden ? 14 : KIND[n].w;
  let r = s.rnd() * NAMES.reduce((a, n) => a + w(n), 0), k = NAMES[0];
  for (const n of NAMES) { r -= w(n); if (r < 0) { k = n; break; } }
  const K = KIND[k], dir = s.rnd() < .5 ? 1 : -1, x = dir > 0 ? -14 : RUSH.W + 14;
  let fx = x; if (anywhere) { fx = s.rnd() * RUSH.W; if (Math.abs(fx - RUSH.hookX) < 24) fx += 48; }
  s.fish.push({ id: ++s.id, k, x: fx, y: K.y[0] + s.rnd() * (K.y[1] - K.y[0]), v: K.v[0] + s.rnd() * (K.v[1] - K.v[0]), dir, ph: s.rnd() * 7 });
}

// ms만큼 진행(한 번에 최대 50ms씩 잘라 계산 — 느린 폰에서도 물고기를 뚫고 지나가지 않음)
export function step(s, ms) {
  s.ev = [];
  let left = Math.max(0, Math.min(1000, ms));
  while (left > 0 && !s.over) { const d = Math.min(20, left); tick(s, d); left -= d; }
  return s;
}
function tick(s, ms) {
  const dt = ms / 1000; s.t += ms;
  if (s.t >= RUSH.ms) { s.t = RUSH.ms; if (s.bag.length) bank(s); s.over = true; s.ev.push({ e: "over" }); return; }
  s.stun = Math.max(0, s.stun - ms);
  if (s.hold && !s.stun && s.bag.length < RUSH.max) s.y += RUSH.sink * dt; else s.y -= (RUSH.rise - s.bag.length * RUSH.heavy) * dt;
  s.y = Math.max(0, Math.min(94, s.y));
  s.next -= ms;
  if (s.next <= 0) { if (s.fish.length < 11) spawn(s, false); s.next = 520 + s.rnd() * 520; }
  for (const f of s.fish) f.x += f.v * f.dir * dt;
  s.fish = s.fish.filter(f => f.x > -20 && f.x < RUSH.W + 20);
  if (!s.stun) for (const f of s.fish) {
    const K = KIND[f.k];
    if (Math.abs(f.x - RUSH.hookX) > K.r + 2 || Math.abs(fy(f, s.t) - s.y) > K.r * .75 + 2) continue;
    if (K.bad) { s.stun = RUSH.stunMs; s.ev.push({ e: "zap", lost: s.bag.length }); s.bag = []; f.x = 9999; break; }
    if (s.bag.length >= RUSH.max) continue;
    s.bag.push(f.k); s.ev.push({ e: "hook", k: f.k, y: s.y }); f.x = 9999;
  }
  s.fish = s.fish.filter(f => f.x < 9000);
  if (s.y <= 1 && s.bag.length) bank(s);
}
export const fy = (f, t) => f.y + Math.sin(t / 600 + f.ph) * 2.2;
function bank(s) {
  const real = s.bag.filter(k => KIND[k].pt > 0), base = real.reduce((a, k) => a + KIND[k].pt, 0), bonus = real.length >= RUSH.max ? 3 : 0, pt = base + bonus;
  s.score = Math.min(RUSH.cap, s.score + pt); s.count += real.length; s.best = Math.max(s.best, pt);
  s.ev.push({ e: "bank", pt, bonus, kinds: s.bag }); s.bag = [];
}

// 이번 주 가족 기록 {mid: {score}} → 높은 순
export function ranking(rows) {
  return Object.entries(rows || {}).filter(([m, r]) => /^m[0-5]$/.test(m) && r && Number.isSafeInteger(r.score) && r.score > 0)
    .map(([mid, r]) => ({ mid, score: r.score })).sort((a, b) => b.score - a.score || (a.mid < b.mid ? -1 : 1));
}
// 아직 못 보낸 점수: 같은 주면 높은 쪽만 남기고, 지난주 것은 버린다(규칙이 이번 주만 받음)
export function pendingMerge(old, score, wk) {
  const ok = v => v && v.wk === wk && Number.isSafeInteger(v.score) && v.score >= 1 && v.score <= RUSH.cap, a = ok(old) ? old.score : 0, b = ok({ wk, score }) ? score : 0;
  return a || b ? { wk, score: Math.max(a, b) } : null;
}
// 저장할 값(더 높을 때만). 아니면 null
export const bestNext = (cur, score, wk, at) => Number.isSafeInteger(score) && score >= 1 && score <= RUSH.cap && !(cur && cur.score >= score) ? { wk, score, at } : null;
