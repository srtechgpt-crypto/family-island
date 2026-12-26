// 버전 13 화면: 메뉴 한 곳에 모으기, 오늘의 손님 창, 90초 낚시 대회
import { state } from "../state.js";
import { nameOf, familyOf, josa } from "../config/gameConfig.js";
import { iconHtml } from "../game/sprites.js";
import { isConnected, onConnection } from "../services/fb.js";
import * as PS from "../services/playStore.js";
import { earn } from "../services/starStore.js";
import * as SP from "../audio/songPlayer.js";
import { sfx, setBgm, startBgm } from "../audio/bgm.js";
import { ART } from "../game/winter.js";
import { RUSH, KIND, newRush, step, fy, ranking } from "../domain/fishrush.js";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function installV13(UI) {
  const p = UI.prototype;
  p.bindV13 = function () {
    $("bMenu").onclick = () => { const o = $("pMenu").hidden; this.closeAll(); $("pMenu").hidden = !o; this.muteLabel(); this.zoomLabel(); };
    const zoom = k => () => { const g = this.game; if (!g || g.mode !== "island") return this.zoomLabel(); const z = g.zoomInfo()[k]; if (z !== null) g.setZoom(z); this.zoomLabel(); };
    $("bWide").onclick = zoom("wider"); $("bNear").onclick = zoom("closer");
    $("menuGrid").addEventListener("click", e => { if (e.target.closest("button") && e.target.closest("button").id !== "bMute") $("pMenu").hidden = true; }, true);
    $("bMute").onclick = () => { SP.unlock(); SP.setMuted(!SP.isMuted()); this.muteLabel(); };
    $("bRush").onclick = () => this.openRush();
    $("today").onclick = () => { const w = this.game && this.game.winter; if (!w || !w.on) return; if (w.done()) return this.openRush(); this.toast(w.ready() ? `광장에 있는 ${josa(w.guest.name, "을", "를")} 찾아가요` : "주황 화살표를 따라가요", 1800); };
    $("guestGo").onclick = () => this.guestGo(); $("guestX").onclick = () => { $("pGuest").hidden = true; };
    $("rushGo").onclick = () => this.rushStart(); $("rushEnd").onclick = () => this.rushClose(); $("rushQuit").onclick = () => this.rushClose();
    const c = $("rushCv"), hold = v => e => { e.preventDefault(); SP.unlock(); if (this.rush && this.rush.s) this.rush.s.hold = v; };
    c.addEventListener("pointerdown", hold(true)); for (const n of ["pointerup", "pointercancel", "pointerleave"]) c.addEventListener(n, hold(false));
    addEventListener("keydown", e => { if (this.rush && this.rush.s && e.key === " ") this.rush.s.hold = true; }); addEventListener("keyup", e => { if (this.rush && this.rush.s && e.key === " ") this.rush.s.hold = false; });
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.rush && this.rush.s) { this.rush.s.hold = false; } if (this.rush) this.rush.last = 0; });
    addEventListener("pointerdown", () => SP.unlock(), { capture: true });
    setInterval(() => { this.todayChip(); if (!$("pMenu").hidden) this.zoomLabel(); }, 500); startBgm();
    onConnection(ok => { if (ok && state.fid && state.mid) PS.flushScore(); });   // 끊겨서 못 보낸 대회 점수
  };
  p.muteLabel = function () { $("bMute").textContent = SP.isMuted() ? "🔇 소리 켜기" : "🔈 소리 끄기"; };
  // 집 안은 방 전체가 보이게 맞추므로 섬에서만 바꾼다
  p.zoomLabel = function () {
    const g = this.game, on = !!g && g.mode === "island", f = on ? g.zoomInfo() : null, t = on ? `화면 ${f.n}/${f.of}` : "섬에서 바꿔요";
    $("bWide").disabled = !on || f.wider === null; $("bNear").disabled = !on || f.closer === null; if ($("zoomN").textContent !== t) $("zoomN").textContent = t;
  };
  p.todayChip = function () { if (!this._flushed && this.game && state.mid && isConnected()) { this._flushed = true; PS.flushScore(); } const w = this.game && this.game.winter, t = w && w.on && this.game.mode === "island" && !this.game.deco && !this.game.houseL.move ? w.chip() : null, el = $("today"); el.hidden = !t; if (t && el.textContent !== t) el.textContent = t; $("bMenu").classList.toggle("dot", !$("bBday").hidden); el.classList.toggle("ok", !!(w && w.on && w.ready() && !w.done())); };

  // ---- 손님 ----
  p.openGuest = function () {
    const w = this.game.winter, g = w.guest, done = w.done(), ready = w.ready();
    this.closeAll(); $("guestImg").src = `art/v13/${g.img}.png`; $("guestName").textContent = g.name;
    $("guestSay").textContent = done ? g.bye : ready ? g.thanks : w.told ? g.wait : g.hello; w.told = true;
    $("guestGo").textContent = done ? "🎣 낚시 대회 하기" : ready ? "🎁 선물 받기" : g.task === "fish" ? "🎣 한 판 해 볼게!" : "⛄ 눈덩이 굴리러 가기";
    $("guestGo").disabled = false; $("pGuest").hidden = false; sfx("pop");
  };
  p.guestGo = async function () {
    const w = this.game.winter, g = w.guest;
    if (w.done() || (!w.ready() && g.task === "fish")) { $("pGuest").hidden = true; return this.openRush(); }
    if (!w.ready()) { $("pGuest").hidden = true; return; }
    if (!isConnected()) return this.toast("인터넷 연결을 기다리는 중이에요");
    $("guestGo").disabled = true; const gift = w.gift(), it = this.data.items[gift.item];
    const r = await PS.takeGift(w.day, gift, this.data.items).catch(() => ({ ok: false }));
    $("guestGo").disabled = false;
    if (!r.ok) return this.toast("선물을 아직 못 받았어요. 한 번 더 눌러 주세요");
    earn("guest"); $("pGuest").hidden = true; if (r.changed === false) return this.toast("오늘 선물은 벌써 받았어요");
    sfx("fanfare"); w.burst(this.game.me.x, this.game.me.y - 1); this.emote("jump"); this.toast(`🎁 ${it.icon} ${it.name} ×${gift.qty}\n가방에 넣었어요!`, 3000);
  };

  // ---- 낚시 대회 ----
  const week = () => PS.weekState() === "ok" ? board(PS.weekRows()) : `<p class="note">${PS.weekState() === "err" ? "기록을 불러오지 못했어요. 창을 닫았다가 다시 열어 주세요" : "기록을 불러오는 중…"}</p>`;
  const board = rows => { const l = ranking(rows); return l.length ? l.map((r, i) => `<div class="hres${r.mid === state.mid ? " me" : ""}"><span class="crown">${["🥇", "🥈", "🥉"][i] || "🐟"}</span><i style="background:${familyOf(r.mid).color}"></i><span style="flex:1">${esc(nameOf(r.mid))}</span><b>${r.score}점</b></div>`).join("") : `<p class="note">이번 주 기록이 아직 없어요. 첫 기록을 남겨 봐요!</p>`; };
  p.openRush = function () {
    this.closeAll(); PS.watchPlay(true); PS.flushScore(); this.game.joy = null; this.game.keys = {}; this.game.rushOn = true; this.rush = { s: null, last: 0, fx: [], raf: 0, mode: "ready" };
    $("rush").hidden = false; $("rushCard").hidden = false; $("rushTitle").textContent = "🎣 90초 낚시 대회";
    $("rushSay").innerHTML = "<b>꾹 누르면</b> 바늘이 내려가고, <b>떼면</b> 올라와요.<br>물고기를 달고 <b>물 위로</b> 올리면 점수! 3마리를 한 번에 올리면 덤 3점.<br>분홍 해파리는 피해요! 시간이 끝날 때 달고 있던 물고기도 점수예요.";
    this._unPlay && this._unPlay(); const draw = () => { if (this.rush && this.rush.mode === "ready") $("rushRank").innerHTML = "<b>이번 주 우리 가족 기록</b>" + week(); }; this._unPlay = PS.onPlay(draw); draw();
    $("rushGo").textContent = "시작!"; $("rushGo").disabled = false; setBgm("rush"); this.rushSize(); cancelAnimationFrame(this.rush.raf); const me = this.rush; const loop = t => { if (this.rush !== me) return; this.rushFrame(t); me.raf = requestAnimationFrame(loop); }; me.raf = requestAnimationFrame(loop);
  };
  p.rushSize = function () { const c = $("rushCv"), d = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * d; c.height = innerHeight * d; c.getContext("2d").setTransform(d, 0, 0, d, 0, 0); this.rush.W = innerWidth; this.rush.H = innerHeight; };
  p.rushStart = function () { SP.unlock(); const r = this.rush; r.s = newRush((Math.random() * 2 ** 32) >>> 0); r.last = 0; r.fx = []; r.mode = "play"; r.sec = 99; $("rushCard").hidden = true; sfx("pop"); };
  p.rushClose = function () { if (this.rush) cancelAnimationFrame(this.rush.raf); this.rush = null; this.game.rushOn = false; this.game.last = performance.now(); $("rush").hidden = true; setBgm("island"); if (this._unPlay) { this._unPlay(); this._unPlay = null; }
    const w = this.game.winter; if (w && w.on && w.ready() && !w.done()) this.toast(`${w.guest.name}에게 선물을 받으러 가요 🎁`, 2600); };
  p.rushOver = async function () {
    const r = this.rush, s = r.s; r.mode = "end"; sfx("fanfare");
    const w = this.game.winter; if (w && w.on && w.guest.task === "fish") w.mark(0); earn("rush");
    const bestEver = s.score >= 150 ? "낚시왕이에요!" : s.score >= 80 ? "정말 잘했어요!" : s.score >= 30 ? "좋아요, 감이 왔어요!" : "잘했어요! 한 판 더 해 볼까요?";
    $("rushTitle").textContent = `${s.score}점!`; $("rushSay").innerHTML = `물고기 ${s.count}마리를 잡았어요. ${bestEver}`; $("rushRank").innerHTML = `<p class="note">기록을 적는 중…</p>`; $("rushGo").textContent = "한 판 더!"; $("rushCard").hidden = false; $("rushGo").disabled = true; setTimeout(() => { $("rushGo").disabled = false; }, 700);
    const mine = () => this.rush === r && r.s === s && r.mode === "end";   // 늦게 온 답이 다음 판 결과를 덮지 않게
    const later = () => { if (mine()) $("rushRank").innerHTML = `<p class="note">인터넷이 끊겼어요. 점수는 적어 뒀다가 연결되면 저절로 기록해요.</p>`; };
    const slow = setTimeout(later, isConnected() ? 6000 : 0);
    try { const out = await PS.submitScore(s.score); clearTimeout(slow); if (!mine()) return; const top = ranking(out.rows)[0];
      $("rushRank").innerHTML = `<b>${out.best ? (top && top.mid === state.mid ? "🎉 이번 주 1등!" : "🎉 내 새 기록!") : "이번 주 우리 가족 기록"}</b>` + board(out.rows); }
    catch { clearTimeout(slow); later(); }
  };
  p.rushFrame = function (now) {
    if (state.kicked) return this.rushClose();
    const r = this.rush; if (r.mode !== "play") PS.watchPlay();   // 창을 열어 둔 채 월요일이 되면 새 주로
    if (innerWidth !== r.W || innerHeight !== r.H) this.rushSize();
    const { W, H } = r, g = $("rushCv").getContext("2d"), s = r.s, dt = r.last ? Math.min(1000, now - r.last) : 0; r.last = now;
    if (s && r.mode === "play" && !document.hidden) { step(s, dt); for (const e of s.ev) this.rushFx(e); if (s.over) { this.rushOver(); } }
    const top = H * .2, sc = (H - top) / RUSH.H, X = x => W / 2 + (x - RUSH.hookX) * W / RUSH.W, Y = y => top + y * sc;
    g.imageSmoothingEnabled = false; const bg = ART.underwater; g.fillStyle = "#cfe6f5"; g.fillRect(0, 0, W, top); if (bg) g.drawImage(bg, 0, top - 2, W, H - top + 2);
    g.fillStyle = "#f4f9ff"; g.beginPath(); g.moveTo(0, top * .82); for (let i = 0; i <= 12; i++) g.lineTo(W * i / 12, top * (.72 + .08 * Math.sin(i * 1.7))); g.lineTo(W, top + 3); g.lineTo(0, top + 3); g.fill(); g.fillStyle = "#bcd9ee"; g.fillRect(0, top - 2, W, 6);
    const hy = Y(s ? s.y : 6), hx = X(RUSH.hookX), u = H * .115; g.fillStyle = "#1c5f9c"; g.fillRect(hx - u * .9, top - 5, u * 1.8, 11);
    // 얼음 위의 나
    const gm = this.game; gm.drawRushMe(g, hx - u * 1.25, top - 4, H * .24, !!(s && s.bag.length), now / 1000);
    g.strokeStyle = "#6e4325"; g.lineWidth = 4; g.beginPath(); g.moveTo(hx - u * .85, top - H * .075); g.lineTo(hx, top - H * .13); g.stroke();
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(hx, top - H * .13); g.lineTo(hx, hy - u * .3); g.stroke();
    const spr = (k, x, y, sz, flip, rot = 0) => { const im = ART[k]; if (!im) { g.fillStyle = k === "f_jelly" ? "#ff9ec4" : k === "hook" ? "#dfe6ea" : "#ffd35c"; g.beginPath(); g.ellipse(x, y, sz * .5, sz * .3, 0, 0, 7); g.fill(); return; } g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); g.rotate(rot); const w = sz * im.width / 40, h = sz * im.height / 40; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); };
    if (s) { for (const f of s.fish) { const x = X(f.x), y = Y(fy(f, s.t)); if (f.k === "gold") { g.fillStyle = `rgba(255,225,110,${.25 + .15 * Math.sin(now / 120)})`; g.beginPath(); g.arc(x, y, u * .75, 0, 7); g.fill(); } spr("f_" + f.k, x, y + (f.k === "jelly" ? Math.sin(now / 250) * 3 : 0), u * (KIND[f.k].r / 6.4), f.dir < 0, Math.sin(now / 130 + f.ph) * .06); }
      if (!s.stun || Math.floor(now / 90) % 2) spr("hook", hx, hy, u * .8); s.bag.forEach((k, i) => spr("f_" + k, hx + (i - 1) * u * .35, hy + u * (.45 + (i % 2) * .2), u * .85, false, Math.PI / -2 + Math.sin(now / 90 + i) * .15)); } else spr("hook", hx, hy, u * .8);
    for (const f of r.fx) { f.t += dt / 1000; g.globalAlpha = Math.max(0, 1 - f.t / f.d); g.font = `${Math.round(H * f.sz)}px Jua, sans-serif`; g.textAlign = "center"; g.lineWidth = 6; g.strokeStyle = "#24352a"; g.strokeText(f.s, f.x, f.y - f.t * 45); g.fillStyle = f.c; g.fillText(f.s, f.x, f.y - f.t * 45); g.globalAlpha = 1; } r.fx = r.fx.filter(f => f.t < f.d);
    if (s) { const left = Math.ceil((RUSH.ms - s.t) / 1000), gold = left <= 15; $("rushTime").textContent = `⏱ ${left}초`; $("rushTime").classList.toggle("hot", gold); $("rushScore").textContent = `⭐ ${s.score}점`;
      if (left !== r.sec) { if (left === 15) r.fx.push({ s: "✨ 황금 물고기 시간! ✨", x: W / 2, y: H * .45, t: 0, d: 2.2, c: "#ffe06a", sz: .1 }); if (left <= 5 && left > 0 && r.mode === "play") sfx("tick"); r.sec = left; }
    } else { $("rushTime").textContent = "⏱ 90초"; $("rushScore").textContent = "⭐ 0점"; $("rushTime").classList.remove("hot"); }
  };
  p.rushFx = function (e) {
    const r = this.rush, { W, H } = r, add = (s, c, sz = .085, y = H * .3) => r.fx.push({ s, c, sz, x: W / 2 + 60, y, t: 0, d: 1.1 });
    if (e.e === "hook") { sfx("hook"); if (e.k === "boot") add("장화다! 하하", "#fff", .07, H * .5); if (e.k === "gold") add("황금 물고기!", "#ffe06a", .09, H * .5); }
    else if (e.e === "zap") { sfx("zap"); add(e.lost ? "찌릿! 놓쳤어요" : "찌릿!", "#ff9ec4", .08, H * .5); try { navigator.vibrate && navigator.vibrate(80); } catch { /* 진동 없음 */ } }
    else if (e.e === "bank") { sfx(e.pt ? "bank" : "splash"); if (e.pt) add(`+${e.pt}${e.bonus ? " 가득!" : ""}`, "#fff3a0", .11); }
  };
}
