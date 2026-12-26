// 버전 15 놀이 화면: 펭귄 줄 세우기·눈사람 쌓기 그리기와 효과. 계산은 domain/skate.js·stack.js, 창·시간·기록은 ui13(공통 틀)
import { state } from "../state.js";
import { familyOf } from "../config/gameConfig.js";
import { appearanceOf } from "../domain/appearance.js";
import { drawPixelPerson } from "./pixelPerson.js";
import { ART } from "./winter.js";
import { sfx } from "../audio/bgm.js";
import { SKATE, newSkate, stepSkate, tailAt, linePt } from "../domain/skate.js";
import { STACK, newStack, stepStack, tapStack } from "../domain/stack.js";

export const GART = {};
const NAMES = ["chick", "chick2", "goldchick", "ball", "body", "head1", "head2", "head3", "hand", "heart", "cloud"];
let loading = null;
export const loadGames = () => loading || (loading = Promise.all(NAMES.map(n => new Promise(ok => { const i = new Image(); i.onload = () => { GART[n] = i; ok(); }; i.onerror = () => ok(); i.src = `art/v15/${n}.png`; }))));
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* 진동 없음 */ } };
// 그림을 가운데(또는 발밑)에. 그림을 못 받으면 동그라미
function pic(g, im, x, y, w, { foot = false, rot = 0, flip = false, c = "#eef6ff" } = {}) {
  g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); if (rot) g.rotate(rot);
  if (im) { const h = w * im.height / im.width; g.drawImage(im, -w / 2, foot ? -h : -h / 2, w, h); } else { g.fillStyle = c; g.strokeStyle = "#4a6b86"; g.lineWidth = 2; g.beginPath(); g.arc(0, foot ? -w / 2 : 0, w / 2, 0, 7); g.fill(); g.stroke(); }
  g.restore();
}
// 자주 그리는 작은 그림은 화면 크기에 맞춰 한 번만 줄여 둔다(느린 폰)
const small = new Map();
function fit(im, w) {
  if (!im) return im; const k = Math.round(w), key = im.src + k; let c = small.get(key);
  if (!c) { if (small.size > 60) small.clear(); c = document.createElement("canvas"); c.width = k; c.height = Math.round(k * im.height / im.width); const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, c.width, c.height); small.set(key, c); }
  return c;
}
const shade = (g, x, y, r) => { g.fillStyle = "rgba(40,80,120,.2)"; g.beginPath(); g.ellipse(x, y, r, r * .35, 0, 0, 7); g.fill(); };
function handHint(g, x, y, u, now, down) { const k = down ? 0 : Math.abs(Math.sin(now / 300)); g.save(); g.globalAlpha = .95; pic(g, GART.hand, x + u * .25, y + u * .5 + k * u * .25, u, { c: "#fff" }); g.restore(); if (!k || k < .3) { g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.arc(x, y, u * .4, 0, 7); g.stroke(); } }

// ---- 펭귄 줄 세우기 ----
function skateView(r) { const top = Math.max(46, r.H * .11), sc = Math.min(r.W / (SKATE.W + 8), (r.H - top - 6) / SKATE.H); return { sc, ox: (r.W - SKATE.W * sc) / 2, oy: top + (r.H - top - SKATE.H * sc) / 2 }; }
let iceKey = "", ice = null;
function iceSheet(r, v) {   // 바닥은 화면 크기가 바뀔 때만 한 번 그린다
  const key = r.W + "x" + r.H + (ART.pine ? 1 : 0) + (ART.igloo ? 1 : 0); if (key === iceKey) return ice; iceKey = key;
  ice = document.createElement("canvas"); ice.width = r.W; ice.height = r.H; const g = ice.getContext("2d"), { sc, ox, oy } = v, w = SKATE.W * sc, h = SKATE.H * sc; g.imageSmoothingEnabled = false;
  g.fillStyle = "#eaf3fb"; g.fillRect(0, 0, r.W, r.H); for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? "#dbe8f4" : "#fff"; g.fillRect((i * 97.3) % r.W, (i * 53.9) % r.H, 6, 3); }
  const rr = (a, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(ox - a, oy - a, w + a * 2, h + a * 2, 26 + a); g.fill(); }; rr(9, "#c3d9ea"); rr(5, "#fff"); rr(0, "#8fc4e4"); rr(-4, "#b9e2f5");
  g.save(); g.beginPath(); g.roundRect(ox + 4, oy + 4, w - 8, h - 8, 22); g.clip(); g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 2;
  for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(ox + w * ((i * .37) % 1), oy + h * ((i * .61 + .1) % 1), 20 + (i * 13) % 50, i, i + 1.4); g.stroke(); }
  g.fillStyle = "rgba(255,255,255,.22)"; for (const k of [.12, .5, .78]) { g.beginPath(); g.moveTo(ox + w * k, oy); g.lineTo(ox + w * (k + .06), oy); g.lineTo(ox + w * (k - .06), oy + h); g.lineTo(ox + w * (k - .12), oy + h); g.fill(); }
  g.fillStyle = "rgba(255,190,90,.35)"; g.beginPath(); g.arc(ox + SKATE.door[0] * sc, oy + SKATE.door[1] * sc, SKATE.doorR * sc, 0, Math.PI); g.fill(); g.restore();
  if (ox > 24) for (let i = 0; i < 5; i++) for (const s of [0, 1]) { const z = Math.min(ox * .85, 60); pic(g, ART.pine, s ? r.W - ox * .45 : ox * .45, oy + h * (.2 + i * .2), z, { foot: true, c: "#5a8f6a" }); }
  return ice;
}
const skate = {
  id: "skate", name: "펭귄 줄 세우기", cover: "chick", title: "🐧 펭귄 줄 세우기", ms: SKATE.ms, bg: "#eaf3fb",
  say: "<b>누른 쪽으로</b> 미끄러져요. 아기 펭귄에 닿으면 뒤에 줄을 서요.<br><b>이글루</b>로 데려다주면 점수! 줄이 길수록 점수가 확 커져요.<br>구르는 눈덩이가 닿으면 그 뒤가 끊어져요. 끝날 때 남은 줄은 1점씩!",
  make: newSkate, step: stepSkate,
  point(r, x, y) { const v = skateView(r), s = r.s; s.px = (x - v.ox) / v.sc; s.py = (y - v.oy) / v.sc; },
  result: s => `펭귄 ${s.count}마리를 데려다줬어요. 가장 긴 줄은 ${s.best}마리! ` + (s.left ? `함께 있던 ${s.left}마리도 1점씩! ` : "") + (s.score >= 110 ? "펭귄 대장이에요!" : s.score >= 60 ? "정말 잘했어요!" : "한 판 더 해 볼까요?"),
  draw(g, r, now) {
    const v = skateView(r), { sc, ox, oy } = v, X = x => ox + x * sc, Y = y => oy + y * sc, s = r.s; g.imageSmoothingEnabled = false; g.drawImage(iceSheet(r, v), 0, 0);
    pic(g, fit(ART.igloo, 25 * sc), X(100), Y(10), 25 * sc, { foot: true });
    const chick = (x, y, gold, i, blink) => { const f = Math.floor(now / 160 + i) % 2; shade(g, X(x), Y(y + 3), 3.4 * sc); if (gold) { g.fillStyle = `rgba(255,225,110,${.35 + .2 * Math.sin(now / 120)})`; g.beginPath(); g.arc(X(x), Y(y - 1), 6.5 * sc, 0, 7); g.fill(); } if (!blink || Math.floor(now / 80) % 2) pic(g, fit(gold ? GART.goldchick : f ? GART.chick2 : GART.chick, 9.5 * sc), X(x), Y(y + 4) - f * sc * .6, 9.5 * sc, { foot: true, flip: i % 2 === 1, c: gold ? "#ffd35c" : "#9fb4c6" }); };
    if (!s) { for (let i = 0; i < 5; i++) chick(60 + i * 20, 55 + (i % 2) * 14, i === 4, i); return; }
    // 지나온 얼음 자국
    g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = Math.max(2, sc * .5); g.beginPath(); for (let i = s.trail.length - 1; i >= 0; i -= 4) g.lineTo(X(s.trail[i][0]), Y(s.trail[i][1] + 3)); g.stroke();
    const list = []; for (const p of s.ps) list.push([p.y, () => chick(p.x, p.y, p.gold, p.id, p.w > 0)]);
    s.line.forEach((p, i) => { const [x, y] = tailAt(s, i); list.push([y, () => chick(x, y, p.gold, i)]); });
    for (const b of s.balls) list.push([b.y, () => { if (b.warn > 0) { if (Math.floor(now / 120) % 2) { g.fillStyle = "#e0523f"; g.font = `${Math.round(sc * 14)}px Jua, sans-serif`; g.textAlign = "center"; g.fillText("!", X(b.x < 100 ? 9 : 191), Y(b.y + 4)); } return; } shade(g, X(b.x), Y(b.y + 6), 6 * sc); pic(g, fit(GART.ball || ART.snowball, 14 * sc), X(b.x), Y(b.y), 14 * sc); const a = b.roll / 7 * Math.sign(b.vx || 1); g.fillStyle = "rgba(110,160,200,.75)"; for (const [d, q] of [[0, 4.2], [2.2, 3.4], [4.1, 4.6]]) { g.beginPath(); g.arc(X(b.x + Math.cos(a + d) * q), Y(b.y + Math.sin(a + d) * q), sc * .8, 0, 7); g.fill(); } }]);
    const v2 = Math.hypot(s.vx, s.vy), dir = v2 < 3 ? 0 : Math.abs(s.vx) > Math.abs(s.vy) ? (s.vx < 0 ? 1 : 2) : s.vy < 0 ? 3 : 0;
    list.push([s.y, () => { const mid = state.mid, x = X(s.x), y = Y(s.y + 4); g.save(); g.translate(x, y); g.rotate(s.stun ? Math.sin(now / 60) * .5 : s.vx / SKATE.vmax * .22); if (!s.safe || s.stun || Math.floor(now / 90) % 2) drawPixelPerson(g, appearanceOf(state.members[mid] && state.members[mid].appearance, mid), r.pal, 0, 0, 19 * sc, dir, 0, false, null, familyOf(mid).color); g.restore(); if (s.stun) { g.font = `${Math.round(sc * 7)}px sans-serif`; g.textAlign = "center"; g.fillText("💫", x, y - 19 * sc); } }]);
    list.sort((a, b) => a[0] - b[0]).forEach(l => l[1]());
    if (s.line.length) { g.font = `${Math.round(sc * 6.5)}px Jua, sans-serif`; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "#24352a"; const t = `×${s.line.length} → ${linePt(s.line.length)}점`, y = Y(s.y - 18); g.strokeText(t, X(s.x), y); g.fillStyle = s.line.length >= 6 ? "#ffd35c" : "#fff"; g.fillText(t, X(s.x), y); }
    if (s.hold && !s.stun) { g.strokeStyle = "rgba(255,120,60,.75)"; g.lineWidth = 3; g.beginPath(); g.arc(X(s.px), Y(s.py), 5 * sc + Math.sin(now / 90) * 2, 0, 7); g.stroke(); }
    if (!s.count && !s.line.length && !s.hold && s.ps[0]) handHint(g, X(s.ps[0].x), Y(s.ps[0].y), 12 * sc, now);   // 첫 펭귄을 가리키는 손가락
    else if (!s.count && s.line.length >= 2) { g.fillStyle = "#ff7a3c"; const y = Y(24) + Math.sin(now / 150) * 5; g.beginPath(); g.moveTo(X(100), y - 5 * sc); g.lineTo(X(95), y + 2 * sc); g.lineTo(X(105), y + 2 * sc); g.fill(); }
  },
  fx(e, add, r) {
    if (e.e === "join") { sfx("hook"); if (e.gold) add("황금 펭귄!", "#ffe06a", .09); }
    else if (e.e === "home") { sfx("bank"); add(`+${e.pt}${e.n >= 6 ? " 긴 줄!" : ""}`, "#fff3a0", e.n >= 6 ? .15 : .11); if (e.n >= 6) sfx("fanfare"); }
    else if (e.e === "cut" || e.e === "hit") { sfx("zap"); buzz(60); add(e.lost ? `앗! ${e.lost}마리가 떨어졌어요` : "어질어질!", "#ff9ec4", .075); }
    else if (e.e === "gold") add("✨ 황금 펭귄이 나왔어요! ✨", "#ffe06a", .1);
  },
};

// ---- 눈사람 쌓기 ----
// k번째 덩이 발밑 높이: 한 단 21, 머리는 모자만큼 더 높다(다음 덩이가 모자를 가리지 않게)
const RH = 21, HAT = 13, foot = k => RH * k + HAT * Math.floor(Math.max(0, k - 1) / 3);
const SKY = [[0, [190, 224, 245]], [12, [140, 190, 235]], [26, [88, 128, 205]], [42, [44, 52, 120]], [60, [22, 22, 62]]];
function sky(n) { for (let i = 1; i < SKY.length; i++) if (n <= SKY[i][0]) { const a = SKY[i - 1], b = SKY[i], k = (n - a[0]) / (b[0] - a[0]); return a[1].map((c, j) => Math.round(c + (b[1][j] - c) * k)); } return SKY[SKY.length - 1][1]; }
const stack = {
  id: "stack", name: "눈사람 쌓기", cover: "head1", title: "⛄ 눈사람 쌓기", ms: STACK.ms, bg: "#bee0f5",
  say: "눈덩이가 가운데 왔을 때 <b>화면을 톡!</b> 치면 떨어져요.<br>딱 맞추면 점수가 커지고, 이어서 맞추면 더 커져요. 3단마다 눈사람 완성!<br>하트가 2개예요. 두 번 놓치면 끝나요.",
  make: newStack, step: stepStack, tap: tapStack,
  result: s => `눈덩이 ${s.n}개를 쌓아 눈사람 ${Math.floor(s.n / 3)}개를 만들었어요. ` + (s.n >= 42 ? "별까지 닿았어요!" : s.n >= 24 ? "구름보다 높아요!" : s.n >= 9 ? "정말 잘했어요!" : "한 판 더 해 볼까요?"),
  draw(g, r, now, dt) {
    const { W, H } = r, s = r.s, sc = H / 142, n = s ? s.n : 3; g.imageSmoothingEnabled = false;
    const goal = s ? s.n : 2, next = foot(s ? s.tower.length : 4), tx = s ? s.tower[s.tower.length - 1].x : 0; if (r.cam === undefined || !s) { r.cam = goal; r.camh = next; r.camx = 0; } r.camh += (next - r.camh) * Math.min(1, dt / 220); r.cam += (goal - r.cam) * Math.min(1, dt / 220); r.camx += (tx - r.camx) * Math.min(1, dt / 220);
    const c = sky(r.cam), gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgb(${c.map(v => Math.round(v * .82))})`); gr.addColorStop(1, `rgb(${c})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // 쌓을수록 화면이 위로: 바닥 줄(0단)의 y
    const base = Math.max(H * .9, (84 + r.camh) * sc), X = x => W / 2 + (x - r.camx) * sc, Yk = k => base - foot(k) * sc;
    if (r.cam > 24) for (let i = 0; i < 40; i++) { g.globalAlpha = Math.min(1, (r.cam - 24) / 14) * (.5 + .5 * Math.sin(now / 400 + i)); g.fillStyle = "#fff"; g.fillRect((i * 137.5) % W, (i * 71.3) % H, 3, 3); } g.globalAlpha = 1;
    for (let i = 0; i < 14; i++) { const y = base - (8 + i * 4.2) * RH * sc * .9, x = ((i * 211 + now * .012 * (i % 3 + 1)) % (W + 200)) - 100; if (y > -80 && y < H + 80) { g.globalAlpha = .9; pic(g, GART.cloud, x, y, H * .28, { c: "#fff" }); } } g.globalAlpha = 1;
    if (base < H + 120) { g.fillStyle = "#f4f9ff"; g.fillRect(0, base, W, H); for (let i = 0; i < 9; i++) pic(g, ART.pine, W * (i + .3) / 9 + ((i * 37) % 20), base + 6 + (i % 3) * 6, H * .2, { foot: true, c: "#5a8f6a" }); g.fillStyle = "#dbe8f4"; g.fillRect(0, base + 10, W, H); g.fillStyle = "#fff"; g.beginPath(); g.ellipse(X(0), base + 10, 34 * sc, 7 * sc, 0, 0, 7); g.fill(); }
    const D = STACK.edge * 2 * .9 * sc, tower = s ? s.tower : [{ x: 0 }, { x: 0 }, { x: 0 }, { x: 0 }], sway = (k) => s ? Math.sin(now / 500) * Math.min(1, s.n / 30) * Math.max(0, k - r.cam + 6) * .25 * sc : 0;
    // k번째 덩이: 0은 바닥 받침, 그 뒤로 몸통·몸통·머리 순서로 눈사람
    const one = (k, x, y, rot = 0, kind = (k - 1) % 3) => { const im = k === 0 ? GART.ball : kind === 2 ? GART["head" + (1 + Math.floor((k - 1) / 3) % 3)] : kind === 1 ? GART.body : GART.ball, w = D * (k === 0 ? 1.15 : kind === 2 ? 1.02 : kind === 1 ? 1.06 : 1.1); pic(g, im || ART.snowball, x, y, w, { foot: !rot, rot }); };
    for (let k = Math.max(0, Math.floor(r.cam) - 6); k < tower.length; k++) { const y = Yk(k) + 5 * sc; if (y < -D || y - D * 1.6 > H) continue; one(k, X(tower[k].x) + sway(k), y); }
    if (!s) return handHint(g, W / 2, H * .3, H * .16, now);
    const k = s.tower.length, topY = Yk(k) - 34 * sc, land = Yk(k) + 5 * sc;
    if (s.mode === "swing") { const x = X(s.x); g.strokeStyle = "rgba(255,255,255,.35)"; g.setLineDash([6, 8]); g.lineWidth = 2; g.beginPath(); g.moveTo(x, topY); g.lineTo(x, land); g.stroke(); g.setLineDash([]); one(k, x, topY); if (s.idle > STACK.hint || (!s.n && s.hearts === 2)) handHint(g, W * .5, H * .62, H * .16, now); }
    else if (s.mode === "fall") { const q = Math.min(1, s.at / STACK.fall); one(k, X(s.x), topY + (land - topY) * q * q); }
    else if (s.miss) { const q = s.at / 900; if (q < 1) one(k, X(s.miss.x + s.miss.side * 40 * q), land + H * q * q, s.miss.side * q * 5 || .01); }
    for (let i = 0; i < STACK.hearts; i++) { g.globalAlpha = i < s.hearts ? 1 : .25; pic(g, GART.heart, W / 2 + (i - .5) * 38, 30, 32, { c: "#e0523f" }); } g.globalAlpha = 1;
  },
  fx(e, add, r) {
    if (e.e === "drop") sfx("pop");
    else if (e.e === "land") { sfx(e.perfect ? "bank" : "pick"); if (e.perfect) { buzz(20); add(`딱! +${e.pt}${e.combo > 1 ? `  ${e.combo}번 연속` : ""}`, "#fff3a0", e.combo > 2 ? .12 : .1); } else add(`+${e.pt}`, "#fff", .08); }
    else if (e.e === "full") { sfx("fanfare"); r.fx.push({ s: `⛄ 눈사람 ${e.k}개 완성! +${STACK.full}`, c: "#ffe06a", sz: .075, x: r.W * .78, y: r.H * .74, t: 0, d: 1.4 }); }
    else if (e.e === "miss") { sfx("zap"); buzz(80); add(e.hearts ? "데구르르… 한 번 더!" : "데구르르…", "#ff9ec4", .085); }
  },
};
export const GAMES = { skate, stack };
