// 버전 13 겨울 섬과 오늘의 손님: 눈 땅, 눈 나무, 광장 장식, 눈송이·발자국, 손님 부탁
import { state } from "../state.js";
import { serverNow } from "../services/fb.js";
import { guestDay, guestOf, giftOf, gotGift, isWinter, progressOf, taskDone, pilesLeft } from "../domain/guest.js";
import { T } from "./world.js";
import { sfx } from "../audio/bgm.js";

export const ART = {};
const PLAZA = ["tree", "pine", "pine_small", "rock", "snowman", "snowball", "pile", "lamp", "bench", "gifts", "sled", "bush", "penguin", "rabbit", "bigtree", "hut", "igloo"];
const RUSH_ART = ["f_blue", "f_clown", "f_green", "f_puffer", "f_red", "f_gold", "f_tuna", "f_jelly", "f_boot", "hook", "underwater"];
const WAIT_MS = 5000;
let cfg = null, on = false;
export const winterOn = () => on;
const pic = n => new Promise(ok => { const i = new Image(); let again = true; i.onload = () => { ART[n] = i; ok(); }; i.onerror = () => { if (again) { again = false; setTimeout(() => { i.src = "art/v13/" + n + ".png?r"; }, 400); } else ok(); }; i.src = "art/v13/" + n + ".png"; });
export async function loadWinter(data) {
  cfg = data;
  const forced = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).get("season");
  // 광장 그림만 기다린다(길어도 5초). 하나라도 빠지면 예전 그림 그대로(반만 겨울인 화면이 되지 않게)
  if (forced ? forced === "winter" : isWinter(serverNow(), cfg.months)) {
    await Promise.race([Promise.all(PLAZA.map(pic)), new Promise(ok => setTimeout(ok, WAIT_MS))]);
    on = PLAZA.every(n => ART[n]);
  }
  Promise.all(RUSH_ART.map(pic));   // 대회 그림은 뒤에서(못 받으면 간단한 모양으로 그림)
}
// 바닥 타일 한 장을 눈으로: 풀색 점만 눈색으로 바꿔 길·물가 모양은 그대로
export function snowTile(img) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const r = d[i], gg = d[i + 1], b = d[i + 2]; if (!(gg > r * 1.12 && gg > b * 1.12)) continue;
    const l = Math.min(1, (r * .3 + gg * .59 + b * .11) / 135), k = l < .45 ? 0 : l < .8 ? .45 : 1;
    d[i] = 132 + 100 * k; d[i + 1] = 160 + 82 * k; d[i + 2] = 198 + 54 * k; }
  g.putImageData(im, 0, 0); return c;
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
// 눈밭의 얕은 그늘·반짝임·눈 덮인 풀(걷는 데 상관없는 바닥 그림)
export function paintSnow(g, world, S) {
  const soft = (x, y) => { const v = (a, b) => (hash(a, b) % 1000) / 1000, xi = Math.floor(x / 5), yi = Math.floor(y / 5), u = x / 5 - xi, w = y / 5 - yi, L = (p, q, t) => p + (q - p) * t * t * (3 - 2 * t); return L(L(v(xi, yi), v(xi + 1, yi), u), L(v(xi, yi + 1), v(xi + 1, yi + 1), u), w); };
  for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
    const t = world.tile(x, y), h = hash(x, y);
    if (t === T.PATH) { if (h % 3 === 0) { g.fillStyle = "rgba(244,249,255,.55)"; g.fillRect(x * S + h % 12, y * S + (h >> 5) % 13, 2 + h % 3, 1); } continue; }
    if (t !== T.GRASS || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => world.tile(x + a, y + b) !== T.GRASS)) continue;
    for (let py = 0; py < S; py += 2) for (let px = 0; px < S; px += 2) { const n = soft(x + px / S, y + py / S) + ((px + py) / 2 % 2 ? .02 : -.02); if (n > .58) { g.fillStyle = n > .7 ? "#d3e2f3" : "#dfeaf7"; g.fillRect(x * S + px, y * S + py, 2, 2); } }
    if (h % 9 === 0) { g.fillStyle = "#fff"; g.fillRect(x * S + h % 13 + 1, y * S + (h >> 6) % 13 + 1, 1, 1); g.fillRect(x * S + h % 13, y * S + (h >> 6) % 13 + 2, 3, 1); }
    if (h % 23 === 3) { g.fillStyle = "#8fa9a0"; const a = x * S + 4 + h % 6, b = y * S + 6 + (h >> 7) % 5; g.fillRect(a, b, 1, 3); g.fillRect(a + 2, b - 1, 1, 4); g.fillRect(a + 4, b, 1, 3); }
  }
}
// 나무: 자리마다 정해진 모양(모든 폰이 같음)
export function drawWinterTree(g, o, px, py, TS, sway) {
  const im = [ART.tree, ART.pine, ART.tree][hash(o.x, o.y) % 3], w = TS * 1.95, h = w * im.height / im.width;
  g.fillStyle = "rgba(60,90,130,.18)"; g.beginPath(); g.ellipse(px + TS * .5, py + TS * .9, TS * .7, TS * .22, 0, 0, 7); g.fill();
  g.drawImage(im, px + TS * .5 - w / 2 + sway, py + TS - h, w, h);
}

export class WinterLayer {
  constructor(game) {
    this.game = game; this.cfg = cfg; this.on = on; this.feet = []; this.flakes = []; this.puffs = []; this.footAt = null; this.stepT = 0;
    if (!on) return;
    const w = game.world, prev = w.extraSolidFn;
    // 가족이 광장 쪽에 집을 지었으면 겹치는 장식은 치운다
    w.extraSolidFn = hs => { const out = prev ? [...prev(hs)] : [];
      const free = (x, y) => !hs.some(h => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h + 1);
      this.props = cfg.props.filter(p => p.solid.every(([a, b]) => free(p.x + a, p.y + b)));
      this.guestAt = cfg.guestSpots.find(p => free(p.x, p.y)) || null;
      this.free = free;
      for (const p of this.props) for (const [a, b] of p.solid) out.push((p.y + b) * w.w + p.x + a);
      if (this.guestAt) out.push(this.guestAt.y * w.w + this.guestAt.x);
      return out; };
    w.setHouses(w.houses); this.load();
    if (!this.done() && w.walkable(cfg.arrive.x, cfg.arrive.y)) this.arrive = cfg.arrive;   // 오늘 손님을 아직 안 만났으면 광장에 도착
  }
  storeKey() { return `familyIsland.guest.${state.fid}.${state.mid}`; }
  load() {
    this.day = guestDay(serverNow()); this.guest = guestOf(this.day, cfg.guests);
    let raw = null; try { raw = JSON.parse(localStorage.getItem(this.storeKey())); } catch { /* 처음부터 */ }
    this.prog = progressOf(raw, this.day, this.guest);
  }
  save() { try { localStorage.setItem(this.storeKey(), JSON.stringify(this.prog)); } catch { /* 저장 못 해도 이번 접속 동안은 유지 */ } }
  done() { return gotGift(state.player, this.day); }
  // 집들이 광장을 다 덮어 굴릴 눈더미가 없으면 부탁을 마친 것으로(선물을 못 받는 날이 없게)
  ready() { return taskDone(this.prog, this.guest) || (this.guest.task === "snow" && !this.left().length); }
  left() { return pilesLeft(cfg.piles, this.prog.got, this.guest.need, this.free); }
  gift() { return giftOf(this.day, state.mid, this.guest); }
  mark(n) { if (!this.on || this.done() || this.prog.got.includes(n) || this.prog.got.length >= this.guest.need) return; this.prog.got.push(n); this.save(); }
  chip() {
    if (!this.on) return null; const g = this.guest, e = g.id === "penguin" ? "🐧" : "🐰";
    if (this.done()) return `${e} 오늘 부탁 끝! 🎣 대회에 도전해요`;
    if (this.ready()) return `🎁 ${g.name}에게 선물 받기`;
    return g.task === "snow" ? `${e} 눈더미 굴리기 ${this.prog.got.length}/${g.need}` : `${e} ${g.name} 만나기`;
  }
  openPiles() { return this.on && this.guest.task === "snow" && !this.done() ? this.left() : []; }
  goal() {
    if (!this.on || this.done()) return null;
    const m = this.game.me, ps = this.openPiles();
    if (!this.ready() && ps.length && this.met) return ps.sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0];
    return this.guestAt;
  }
  target() {
    if (!this.on) return null; const m = this.game.me, d = (x, y) => Math.hypot(x + .5 - m.x, y + .5 - m.y);
    const p = this.openPiles().find(p => d(p.x, p.y) < 1.4), a = this.guestAt; if (p && !(a && d(a.x, a.y) < d(p.x, p.y))) return { k: "snowroll", i: p.i, label: "눈 굴리기" };
    if (a && d(a.x, a.y) < 1.8) return { k: "guest", label: !this.done() && this.ready() ? "선물 받기" : "말 걸기" };
    if (this.props.some(p => p.img === "hut") && Math.abs(cfg.hutAt.x + .5 - m.x) < 2 && m.y > cfg.hutAt.y && m.y < cfg.hutAt.y + 2.3) return { k: "rush", label: "낚시 대회" };
    return null;
  }
  byGuest() { const a = this.on && this.guestAt, m = this.game.me; return !!a && Math.abs(a.x + .5 - m.x) < 1.2 && m.y > a.y && m.y < a.y + 2.4; }
  act(t) {
    const ui = this.game.ui;
    if (t.k === "guest") { this.met = true; return ui.openGuest(); }
    if (t.k === "rush") return ui.openRush();
    const p = cfg.piles[t.i]; if (!p) return; this.met = true; this.mark(t.i); sfx("roll"); this.burst(p.x + .5, p.y + .5);
    const n = this.prog.got.length;
    if (this.ready()) { sfx("fanfare"); this.burst(cfg.snowman.x + .5, cfg.snowman.y); ui.toast("⛄ 눈사람 완성!\n송이에게 가 봐요", 2600); } else ui.toast(`눈덩이 ${n}개! ${this.guest.need - n}개 더`, 1400);
  }
  burst(x, y) { for (let i = 0; i < 16; i++) this.puffs.push({ x, y, vx: (Math.random() - .5) * 5, vy: -Math.random() * 4, t: 0 }); }
  tick(dt) {
    if (!this.on) return;
    if (guestDay(serverNow()) !== this.day) { this.load(); this.met = this.told = false; }
    const m = this.game.me;
    if (this.game.mode === "island" && m.moving && !this.game.lakeL.boating) {
      this.stepT += dt; if (this.stepT > .27) { this.stepT = 0; sfx("step"); const t = this.game.world.tile(Math.floor(m.x), Math.floor(m.y)); this.side = -(this.side || 1);
        if (t === T.GRASS) { const v = m.dir === 0 || m.dir === 3; this.feet.push({ x: m.x + (v ? .13 * this.side : 0), y: m.y + .24 + (v ? 0 : .06 * this.side), t: 0 }); if (this.feet.length > 40) this.feet.shift(); } } }
    for (const f of this.feet) f.t += dt; this.feet = this.feet.filter(f => f.t < 9);
    for (const p of this.puffs) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 9 * dt; } this.puffs = this.puffs.filter(p => p.t < .7);
  }
  addToList(list, g, TS, camX, camY, now) {
    if (!this.on) return; const W = this.game.W, H = this.game.H;
    const put = (im, x, y, w, sy, bob = 0) => { const pw = w * TS, ph = pw * im.height / im.width, px = (x + .5) * TS - camX - pw / 2, py = (y + 1) * TS - camY - ph; if (px > W || px + pw < 0 || py > H || py + ph < 0) return;
      list.push({ y: sy, f: () => { g.fillStyle = "rgba(60,90,130,.2)"; g.beginPath(); g.ellipse(px + pw / 2, py + ph - TS * .06, pw * .42, Math.min(TS * .3, pw * .13), 0, 0, 7); g.fill(); g.drawImage(im, px, py - bob, pw, ph); } }); };
    for (const f of this.feet) list.push({ y: -1, f: () => { g.fillStyle = `rgba(120,150,190,${.5 * Math.min(1, (9 - f.t) / 4)})`; g.beginPath(); g.ellipse(f.x * TS - camX, f.y * TS - camY, TS * .08, TS * .055, 0, 0, 7); g.fill(); } });
    for (const p of this.props) put(ART[p.img], p.x, p.y, p.w, p.y + .9);
    for (const p of this.openPiles()) { put(ART.pile, p.x, p.y, 1.25, p.y + .6); const k = (now * 1.3 + p.i * .3) % 1; list.push({ y: p.y + .7, f: () => star(g, (p.x + .5 + Math.sin(p.i * 9) * .3) * TS - camX, (p.y + .1 - k * .5) * TS - camY, TS * .16 * Math.sin(k * Math.PI)) }); }
    if (this.guest.task === "snow" && (this.done() || this.ready()) && !this.game.world.inHouse(cfg.snowman.x, cfg.snowman.y)) put(ART.snowman, cfg.snowman.x, cfg.snowman.y, 1.5, cfg.snowman.y + .5);
    if (this.guestAt) {
      const a = this.guestAt, hop = Math.abs(Math.sin(now * (this.done() ? 2 : 3.2))) * TS * .09; put(ART[this.guest.img], a.x, a.y, 1.45, a.y + .9, hop);
      const x = (a.x + .5) * TS - camX, y = (a.y - .95) * TS - camY;
      list.push({ y: a.y + 1, f: () => { const s = Math.round(TS * .38); g.font = `${s}px Jua, sans-serif`; g.textAlign = "center"; const n = this.guest.name, w = g.measureText(n).width + 14; g.fillStyle = "#2f5d3a"; g.beginPath(); g.roundRect(x - w / 2, y - s, w, s * 1.35, 8); g.fill(); g.fillStyle = "#fff"; g.fillText(n, x, y);
        if (!this.done()) { const b = Math.sin(now * 5) * TS * .06, r = TS * .36, by = y - TS * .82 + b; g.fillStyle = this.ready() ? "#ff6f8e" : "#ffd35c"; g.strokeStyle = "#5a3a1e"; g.lineWidth = 2; g.beginPath(); g.arc(x, by, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = "#3a2820"; g.font = `${Math.round(TS * .5)}px Jua, sans-serif`; g.fillText(this.ready() ? "🎁" : "!", x, by + TS * .18); } } });
    }
    for (const p of this.puffs) list.push({ y: 9999, f: () => { g.fillStyle = `rgba(255,255,255,${1 - p.t / .7})`; const s = TS * .14; g.fillRect(p.x * TS - camX, p.y * TS - camY, s, s); } });
  }
  // 밤에는 트리와 가로등 둘레만 따뜻하게
  drawGlow(g, TS, camX, camY, dark, now) {
    if (!this.on || !dark) return; g.save(); g.globalCompositeOperation = "lighter";
    for (const p of this.props) if (p.glow) { const x = (p.x + .5) * TS - camX, y = (p.y + .2 - (p.img === "lamp" ? 1.1 : 2)) * TS - camY, r = p.glow * TS * (1 + Math.sin(now * 2 + p.x) * .03); if (x < -r || y < -r || x > this.game.W + r || y > this.game.H + r) continue; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,190,90,${dark * 1.7})`); q.addColorStop(1, "rgba(255,170,70,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.restore();
  }
  drawSky(g, W, H, camX, camY, dt) {
    if (!this.on) return;
    while (this.flakes.length < 70) this.flakes.push({ x: Math.random(), y: Math.random(), s: 1 + Math.floor(Math.random() * 3), v: .05 + Math.random() * .07, p: Math.random() * 7 });
    g.fillStyle = "rgba(255,255,255,.88)";
    for (const f of this.flakes) { f.y = (f.y + f.v * dt) % 1; f.p += dt; const k = .3 + f.s * .22, x = ((f.x * W + Math.sin(f.p) * 14 - camX * k) % W + W) % W, y = ((f.y * H - camY * k) % H + H) % H; g.fillRect(Math.round(x), Math.round(y), f.s + 1, f.s + 1); }
    // 해야 할 곳이 화면 밖이면 가장자리에 화살표
    const a = this.goal(); if (!a) return; const TS = this.game.TS, x = (a.x + .5) * TS - camX, y = (a.y + .5) * TS - camY; if (x > 30 && x < W - 30 && y > 60 && y < H - 20) return;
    const cx = W / 2, cy = H / 2, ang = Math.atan2(y - cy, x - cx), R = Math.min((W / 2 - 150) / Math.max(.01, Math.abs(Math.cos(ang))), (H / 2 - 74) / Math.max(.01, Math.abs(Math.sin(ang))));
    g.save(); g.translate(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R); g.rotate(ang); g.fillStyle = "#ff7a45"; g.strokeStyle = "#fff"; g.lineWidth = 4; g.lineJoin = "round"; g.beginPath(); g.moveTo(20, 0); g.lineTo(-10, -16); g.lineTo(-3, 0); g.lineTo(-10, 16); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
}
function star(g, x, y, r) { if (r < 1) return; g.fillStyle = "#ffd35c"; g.fillRect(x - r, y - 1.5, r * 2, 3); g.fillRect(x - 1.5, y - r, 3, r * 2); }
