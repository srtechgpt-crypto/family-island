// 버전 14 화면: 가족 별로 자라는 겨울 장식(단계는 저장하지 않고 합계로 계산), 주운 물건·별이 날아오는 연출
import { state } from "../state.js";
import * as ST from "../services/starStore.js";
import { sfx } from "../audio/bgm.js";
import { winterOn } from "./winter.js";
import { SPR, FORAGE_SPR, DROP_SPR, TWIG_SPR } from "./sprites.js";

export const SART = {};
const load = names => Promise.all(names.map(n => new Promise(ok => { if (SART[n]) return ok(); const i = new Image(); i.onload = () => { SART[n] = i; ok(); }; i.onerror = () => ok(); i.src = `art/v14/${n}.png`; })));
const itemPic = id => id === "branch" ? TWIG_SPR : id === "shell" ? SPR.shell : id === "weed" ? SPR.weed : id.startsWith("flower_") ? SPR.flower[id.slice(7)] || SPR.flower.red : DROP_SPR[id] || FORAGE_SPR[id] || null;
const BULB = ["#ff6b6b", "#ffd35c", "#6fd3ff", "#8be28b", "#ff9ee0"];

export class StarLayer {
  constructor(game) {
    this.game = game; this.shown = 0; this.props = []; this.strings = []; this.rink = null; this.flies = []; this.stars = [];
    const w = game.world, prev = w.extraSolidFn, steps = this.steps = game.data.winter.steps;
    w.extraSolidFn = hs => {
      const out = prev ? [...prev(hs)] : [];
      // 집 둘레 두 칸(마당)과 겹치는 장식은 그림도 막힘도 뺀다
      const free = (x, y) => !hs.some(h => x >= h.x - 2 && x < h.x + h.w + 2 && y >= h.y - 2 && y < h.y + h.h + 2);
      const on = steps.slice(0, this.shown), base = (game.winter && game.winter.props) || [], has = ([x, y]) => base.some(p => p.x === x && p.y === y);
      this.props = on.flatMap(s => s.props).filter(p => SART[p.img] && p.solid.every(([a, b]) => free(p.x + a, p.y + b)));
      this.strings = on.flatMap(s => s.strings || []).filter(s => has(s.from) && has(s.to));
      this.rink = on.map(s => s.rink).find(r => r && [0, r.w - 1].every(a => [0, r.h - 1].every(b => free(r.x + a, r.y + b)))) || null;
      for (const p of this.props) for (const [a, b] of p.solid) out.push((p.y + b) * w.w + p.x + a);
      return out;
    };
    ST.onEarn(() => { this.stars.push({ t: 0 }); setTimeout(() => sfx("fanfare"), 120); });
    ST.startStars(game.data.winter, game.data.items);
    load(["star", ...new Set(steps.flatMap(s => s.props.map(p => p.img)))]).then(() => { this.art = true; });
  }
  // 새 장식은 내가 그 자리 가까이 서 있지 않을 때 그림과 막힘을 함께 켠다
  tick(dt) {
    for (const f of this.flies) f.t += dt; this.flies = this.flies.filter(f => f.t < f.d);
    for (const s of this.stars) s.t += dt; this.stars = this.stars.filter(s => s.t < 1.5);
    if (!winterOn() || !this.art) return;
    const lv = ST.level(); if (lv === this.shown || !ST.isReady()) return;
    const m = this.game.me, near = this.game.mode === "island" && this.steps.slice(this.shown, lv).some(s => s.props.some(p => p.solid.some(([a, b]) => Math.hypot(p.x + a + .5 - m.x, p.y + b + .5 - m.y) < 1.7)));
    if (near) return;
    this.shown = lv; this.game.world.setHouses(this.game.world.houses);
  }
  // 아직 못 본 새 단계(이 폰 기준). 축하 창은 ui14가 띄운다
  seenKey() { const s = ST.seasonNow(); return s ? `familyIsland.starSeen.${state.fid}.${state.mid}.${s.id}` : null; }
  newStep() {
    const k = this.seenKey(); if (!k || !this.shown) return null;
    if (this.seen === undefined) { try { this.seen = Number(localStorage.getItem(k)) || 0; } catch { this.seen = 0; } }
    return this.shown > this.seen ? this.steps[this.shown - 1] : null;
  }
  markSeen() { this.seen = this.shown; try { localStorage.setItem(this.seenKey(), String(this.shown)); } catch { /* 이번 접속 동안만 */ } }

  fly(list) { list.slice(0, 10).forEach((o, i) => { const im = itemPic(o.item); if (im) this.flies.push({ im, x: o.x + .5, y: o.y + .5, t: -i * .06, d: .42 }); }); }

  addToList(list, g, TS, camX, camY, now) {
    if (!winterOn()) return; const W = this.game.W, H = this.game.H;
    if (this.rink) { const r = this.rink; list.push({ y: -2, f: () => this.drawRink(g, r.x * TS - camX, r.y * TS - camY, r.w * TS, r.h * TS, TS, now) }); }
    for (const p of this.props) {
      const im = SART[p.img], pw = p.w * TS, ph = pw * im.height / im.width, px = (p.x + .5) * TS - camX - pw / 2, py = (p.y + 1) * TS - camY - ph;
      if (px > W || px + pw < 0 || py > H || py + ph < 0) continue;
      list.push({ y: p.y + .9, f: () => { g.fillStyle = "rgba(60,90,130,.2)"; g.beginPath(); g.ellipse(px + pw / 2, py + ph - TS * .06, pw * .42, Math.min(TS * .3, pw * .13), 0, 0, 7); g.fill(); g.drawImage(im, px, py, pw, ph); } });
      if (p.img === "swan" || p.img === "castle" || p.img === "dolphin") for (let i = 0; i < 3; i++) { const k = (now * .5 + i / 3 + p.x * .17) % 1, s = TS * .13 * Math.sin(k * Math.PI);
        list.push({ y: p.y + 1, f: () => { g.fillStyle = "#fff"; const a = px + pw * (.25 + .27 * i), b = py + ph * (.2 + .22 * ((i * 2) % 3)); g.fillRect(a - s, b - 1, s * 2, 2); g.fillRect(a - 1, b - s, 2, s * 2); } }); }
    }
    for (const s of this.strings) list.push({ y: 9000, f: () => this.eachBulb(s, TS, camX, camY, (x, y, i, prev) => {
      if (prev) { g.strokeStyle = "#3f5b46"; g.lineWidth = Math.max(1, TS * .04); g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(x, y); g.stroke(); }
      const on = Math.floor(now * 2 + i) % 3 !== 0, r = Math.max(2, Math.round(TS * .085)); g.fillStyle = BULB[i % 5]; g.globalAlpha = on ? 1 : .6; g.fillRect(Math.round(x) - r, Math.round(y), r * 2, r * 2); g.globalAlpha = 1; if (on) { g.fillStyle = "#fff"; g.fillRect(Math.round(x) - r + 1, Math.round(y) + 1, 2, 2); } }) });
  }
  eachBulb(s, TS, camX, camY, f) {
    const A = [(s.from[0] + .5) * TS - camX, (s.from[1] + 1 - s.lift[0]) * TS - camY], B = [(s.to[0] + .5) * TS - camX, (s.to[1] + 1 - s.lift[1]) * TS - camY], n = Math.max(6, Math.round(Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) * 2)); let prev = null;
    for (let i = 0; i <= n; i++) { const k = i / n, x = A[0] + (B[0] - A[0]) * k, y = A[1] + (B[1] - A[1]) * k + (A[0] === B[0] ? 0 : Math.sin(k * Math.PI) * TS * .55); f(x, y, i, prev); prev = [x, y]; }
  }
  drawRink(g, x, y, w, h, TS, now) {
    const rr = (a, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x + a, y + a, w - a * 2, h - a * 2, TS * .8); g.fill(); };
    rr(-TS * .18, "#f6fbff"); rr(0, "#8fc4e4"); rr(TS * .1, "#b9e2f5");
    g.save(); g.beginPath(); g.roundRect(x + TS * .1, y + TS * .1, w - TS * .2, h - TS * .2, TS * .7); g.clip();
    g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = Math.max(1, TS * .05);
    for (const [a, b, r, s] of [[.25, .4, .9, .3], [.62, .62, 1.1, 3.4], [.72, .28, .6, 1.2], [.42, .75, .7, 5]]) { g.beginPath(); g.arc(x + w * a, y + h * b, TS * r, s, s + 2.4); g.stroke(); }
    const k = (now * .12) % 1.6 - .3; g.fillStyle = "rgba(255,255,255,.28)"; g.beginPath(); g.moveTo(x + w * k, y); g.lineTo(x + w * (k + .12), y); g.lineTo(x + w * (k - .02), y + h); g.lineTo(x + w * (k - .14), y + h); g.fill(); g.restore();
  }
  drawGlow(g, TS, camX, camY, dark, now) {
    if (!winterOn() || !dark) return; g.save(); g.globalCompositeOperation = "lighter";
    const glow = (x, y, r, c) => { if (x < -r || y < -r || x > this.game.W + r || y > this.game.H + r) return; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const p of this.props) if (p.glow) glow((p.x + .5) * TS - camX, (p.y + .3) * TS - camY, p.glow * TS * (1 + Math.sin(now * 7) * .04), "rgba(255,150,70,.5)");
    for (const s of this.strings) this.eachBulb(s, TS, camX, camY, (x, y, i) => { if (i % 2 === 0) glow(x, y, TS * .5, "rgba(255,215,130,.28)"); });
    g.restore();
  }
  // 맨 위: 날아오는 물건, 새로 받은 별
  drawTop(g, TS, camX, camY) {
    const m = this.game.me, tx = m.x * TS - camX, ty = (m.y - .7) * TS - camY;
    for (const f of this.flies) { const k = Math.max(0, f.t / f.d), e = k * k, x = f.x * TS - camX + (tx - f.x * TS + camX) * e, y = f.y * TS - camY + (ty - f.y * TS + camY) * e - Math.sin(k * Math.PI) * TS * .7, s = TS * (1 - .45 * e); g.drawImage(f.im, x - s / 2, y - s / 2, s, s); }
    for (const s of this.stars) { const im = SART.star; if (!im) continue; const k = s.t / 1.5, z = TS * 1.1 * Math.min(1, s.t * 6) * (1 + Math.sin(s.t * 12) * .05); g.globalAlpha = k > .75 ? (1 - k) * 4 : 1; g.drawImage(im, tx - z / 2, ty - TS * (.9 + k * .9) - z / 2, z, z); g.globalAlpha = 1; }
  }
}
