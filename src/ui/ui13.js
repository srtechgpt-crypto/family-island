// 버전 13 화면: 메뉴 한 곳에 모으기, 오늘의 손님 창, 90초 낚시 대회
import { state } from "../state.js";
import { nameOf, familyOf, josa } from "../config/gameConfig.js";
import { iconHtml } from "../game/sprites.js";
import { isConnected, onConnection } from "../services/fb.js";
import * as PS from "../services/playStore.js";
import { earn } from "../services/starStore.js";
import * as SP from "../audio/songPlayer.js";
import { sfx, setBgm, startBgm } from "../audio/bgm.js";
import { ART, TASKS } from "../game/winter.js";
import { GAMES, GART, loadGames } from "../game/v15games.js";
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
    $("bRush").onclick = () => this.openGames(); $("rushOther").onclick = () => { this.rushClose(true); this.openGames(); };
    $("today").onclick = () => { const w = this.game && this.game.winter; if (!w || !w.on) return; if (w.done()) return this.openGames(); if (!w.guestAt) { w.meet(); return this.openGuest(); } if (w.met && !w.ready()) { const k = w.guest.task; if (TASKS[k].game) return this.openRush(TASKS[k].game); if (k === "bell") return this.openBell(); if (k === "hide") return this.toast("🦊 나무 뒤에서 살랑거리는 꼬리를 찾아요", 2400); if (k === "mail") return this.toast("✉️ 편지 표시가 있는 집 문 앞으로 가요", 2400); } this.toast(w.ready() ? `광장에 있는 ${josa(w.guest.name, "을", "를")} 찾아가요` : "주황 화살표를 따라가요", 1800); };
    $("guestGo").onclick = () => this.guestGo(); $("guestX").onclick = () => { $("pGuest").hidden = true; };
    $("rushGo").onclick = () => this.rushStart(); $("rushEnd").onclick = () => this.rushClose(); $("rushQuit").onclick = () => this.rushClose();
    // 처음 닿은 손가락 하나만 듣는다(두 번째 손가락을 떼도 멈추지 않게)
    const c = $("rushCv"), at = e => { const r = this.rush; r.at = [e.clientX, e.clientY]; if (r.def && r.def.point) r.def.point(r, e.clientX, e.clientY); };
    c.addEventListener("pointerdown", e => { e.preventDefault(); SP.unlock(); const r = this.rush; if (!r || !r.s || r.finger != null) return; r.finger = e.pointerId; try { c.setPointerCapture(e.pointerId); } catch { /* 이미 뗌 */ } at(e); r.s.hold = true; if (r.def && r.def.tap) r.def.tap(r.s); });
    c.addEventListener("pointermove", e => { const r = this.rush; if (r && r.s && r.finger === e.pointerId) at(e); });
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) c.addEventListener(n, e => { const r = this.rush; if (!r || r.finger !== e.pointerId) return; r.finger = null; if (r.s) r.s.hold = false; });
    addEventListener("keydown", e => { if (this.rush && this.rush.s && e.key === " " && !e.repeat) { this.rush.s.hold = true; if (this.rush.def && this.rush.def.tap) this.rush.def.tap(this.rush.s); } }); addEventListener("keyup", e => { if (this.rush && this.rush.s && e.key === " ") this.rush.s.hold = false; });
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.rush && this.rush.s) { this.rush.s.hold = false; this.rush.finger = null; } if (this.rush) this.rush.last = 0; });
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
    this.closeAll(); $("guestImg").src = `art/${g.dir || "v13"}/${g.img}.png`; this.guestHelpers(); $("guestName").textContent = g.name;
    $("guestSay").textContent = done ? g.bye : ready ? g.thanks : w.told || w.prog.got.length ? g.wait : this.isBest(g.id) ? g.best : g.hello; w.told = true;
    $("guestGo").textContent = done ? "🎮 놀이 하러 가기" : ready ? "🎁 선물 받기" : TASKS[g.task].go;
    $("guestGo").disabled = false; $("pGuest").hidden = false; sfx("pop");
  };
  p.guestGo = async function () {
    if (this.game.winter.newDay()) return;   // 폰이 잠든 사이 새벽 5시가 지났으면 새 손님부터
    const w = this.game.winter, g = w.guest;
    const T = TASKS[g.task];
    if (w.done()) return this.openGames();
    if (!w.ready()) { $("pGuest").hidden = true; return T.game ? this.openRush(T.game) : g.task === "bell" ? this.openBell() : undefined; }
    if (!isConnected()) return this.toast("인터넷 연결을 기다리는 중이에요");
    $("guestGo").disabled = true; const gift = w.gift(), it = this.data.items[gift.item];
    const r = await PS.takeGift(w.day, gift, this.data.items).catch(() => ({ ok: false }));
    $("guestGo").disabled = false;
    if (!r.ok) return this.toast("선물을 아직 못 받았어요. 한 번 더 눌러 주세요");
    earn("guest"); $("pGuest").hidden = true; if (r.changed === false) return this.toast("오늘 선물은 벌써 받았어요");
    sfx("fanfare"); w.burst(this.game.me.x, this.game.me.y - 1); this.emote("jump"); this.toast(`🎁 ${it.icon} ${it.name} ×${gift.qty}\n가방에 넣었어요!`, 3000); this.afterGift(g);
  };

  // ---- 낚시 대회 ----
  const week = id => PS.weekState() === "ok" ? board(PS.weekRows(id)) : `<p class="note">${PS.weekState() === "err" ? "기록을 불러오지 못했어요. 창을 닫았다가 다시 열어 주세요" : "기록을 불러오는 중…"}</p>`;
  const board = rows => { const l = ranking(rows); return l.length ? l.map((r, i) => `<div class="hres${r.mid === state.mid ? " me" : ""}"><span class="crown">${["🥇", "🥈", "🥉"][i] || "·"}</span><i style="background:${familyOf(r.mid).color}"></i><span style="flex:1">${esc(nameOf(r.mid))}</span><b>${r.score}점</b></div>`).join("") : `<p class="note">이번 주 기록이 아직 없어요. 첫 기록을 남겨 봐요!</p>`; };
  // [놀이] 고르기: 큰 그림 3개, 놀이마다 이번 주 1등과 내 점수
  const FISH = { id: "fish", name: "낚시 대회", cover: null };
  p.openGames = function () {
    this.closeAll(); loadGames(); PS.watchPlay(true); PS.flushScore();
    $("gameGrid").innerHTML = [FISH, GAMES.skate, GAMES.stack].map(d => `<button type="button" class="gameCard" data-g="${d.id}"><img src="${d.cover ? `art/v15/${d.cover}.png` : "art/v13/f_gold.png"}" alt=""><b>${d.name}</b><span></span></button>`).join("");
    for (const b of $("gameGrid").children) b.onclick = () => this.openRush(b.dataset.g);
    const draw = () => { for (const b of $("gameGrid").children) { const l = ranking(PS.weekRows(b.dataset.g)), me = l.find(r => r.mid === state.mid); b.lastElementChild.innerHTML = PS.weekState() !== "ok" ? "…" : l.length ? `👑 ${esc(nameOf(l[0].mid))} ${l[0].score}점<br>${me ? `나 ${me.score}점` : "나는 아직!"}` : "첫 기록을<br>남겨 봐요!"; } };
    this._unPlay && this._unPlay(); this._unPlay = PS.onPlay(draw); draw(); $("pGames").hidden = false;
  };
  p.openRush = function (id = "fish") {
    const def = GAMES[id] || null; loadGames();
    this.closeAll(); PS.watchPlay(true); PS.flushScore(); this.game.joy = null; this.game.keys = {}; this.game.rushOn = true; this.rush = { s: null, last: 0, fx: [], raf: 0, mode: "ready", def, id: def ? def.id : "fish", finger: null, pal: this.data.appearance };
    $("rush").hidden = false; $("rushCard").hidden = false; $("rushTitle").textContent = def ? def.title : "🎣 90초 낚시 대회"; $("rushEnd").textContent = "섬으로 가기"; $("rush").style.background = def ? def.bg : "";
    $("rushSay").innerHTML = def ? def.say : "<b>꾹 누르면</b> 바늘이 내려가고, <b>떼면</b> 올라와요.<br>물고기를 달고 <b>물 위로</b> 올리면 점수! 3마리를 한 번에 올리면 덤 3점.<br>분홍 해파리는 피해요! 시간이 끝날 때 달고 있던 물고기도 점수예요.";
    this._unPlay && this._unPlay(); const draw = () => { if (this.rush && this.rush.mode === "ready") $("rushRank").innerHTML = "<b>이번 주 우리 가족 기록</b>" + week(this.rush.id); }; this._unPlay = PS.onPlay(draw); draw();
    $("rushGo").textContent = "시작!"; $("rushGo").disabled = false; setBgm("rush"); this.rushSize(); cancelAnimationFrame(this.rush.raf); const me = this.rush; const loop = t => { if (this.rush !== me) return; this.rushFrame(t); me.raf = requestAnimationFrame(loop); }; me.raf = requestAnimationFrame(loop);
  };
  p.rushSize = function () { const c = $("rushCv"), d = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * d; c.height = innerHeight * d; c.getContext("2d").setTransform(d, 0, 0, d, 0, 0); const r = this.rush; r.W = innerWidth; r.H = innerHeight; if (r.s && r.finger != null && r.def && r.def.point) r.def.point(r, ...r.at); };
  p.rushStart = function () { SP.unlock(); const r = this.rush; r.finger = null; r.s = (r.def ? r.def.make : newRush)((Math.random() * 2 ** 32) >>> 0); if (r.def) r.cam = undefined; r.last = 0; r.fx = []; r.mode = "play"; r.sec = 99; $("rushCard").hidden = true; sfx("pop"); };
  p.rushClose = function (stay) { if (this.rush) cancelAnimationFrame(this.rush.raf); this.rush = null; this.game.rushOn = false; this.game.last = performance.now(); $("rush").hidden = true; setBgm("island"); if (this._unPlay) { this._unPlay(); this._unPlay = null; }
    const w = this.game.winter; if (stay !== true && w && w.on && w.ready() && !w.done()) this.toast(`${w.guest.name}에게 선물을 받으러 가요 🎁`, 2600); };
  p.rushOver = async function () {
    const r = this.rush, s = r.s; r.mode = "end"; sfx("fanfare");
    const w = this.game.winter; if (w && w.on && TASKS[w.guest.task].game === r.id) w.mark(0); earn("rush");
    const bestEver = s.score >= 150 ? "낚시왕이에요!" : s.score >= 80 ? "정말 잘했어요!" : s.score >= 30 ? "좋아요, 감이 왔어요!" : "잘했어요! 한 판 더 해 볼까요?";
    $("rushTitle").textContent = `${s.score}점!`; $("rushSay").innerHTML = r.def ? r.def.result(s) : `물고기 ${s.count}마리를 잡았어요. ${bestEver}`; $("rushRank").innerHTML = `<p class="note">기록을 적는 중…</p>`; $("rushGo").textContent = "한 판 더!"; $("rushCard").hidden = false; $("rushGo").disabled = true; setTimeout(() => { $("rushGo").disabled = false; }, 700);
    const mine = () => this.rush === r && r.s === s && r.mode === "end";   // 늦게 온 답이 다음 판 결과를 덮지 않게
    const later = () => { if (mine()) $("rushRank").innerHTML = `<p class="note">인터넷이 끊겼어요. 점수는 적어 뒀다가 이번 주 안에 연결되면 저절로 기록해요.</p>`; };
    const slow = setTimeout(later, isConnected() ? 6000 : 0);
    try { const out = await PS.submitScore(s.score, r.id); clearTimeout(slow); if (!mine()) return; const top = ranking(out.rows)[0];
      $("rushRank").innerHTML = `<b>${out.best ? (top && top.mid === state.mid ? "🎉 이번 주 1등!" : "🎉 내 새 기록!") : "이번 주 우리 가족 기록"}</b>` + board(out.rows); }
    catch { clearTimeout(slow); later(); }
  };
  p.rushFrame = function (now) {
    if (state.kicked) return this.rushClose();
    const r = this.rush; if (r.mode !== "play") PS.watchPlay();   // 창을 열어 둔 채 월요일이 되면 새 주로
    if (innerWidth !== r.W || innerHeight !== r.H) this.rushSize();
    const { W, H } = r, g = $("rushCv").getContext("2d"), s = r.s, dt = r.last ? Math.min(1000, now - r.last) : 0; r.last = now;
    if (s && r.mode === "play" && !document.hidden) { (r.def ? r.def.step : step)(s, dt); for (const e of s.ev) this.rushFx(e); if (s.over) { this.rushOver(); } }
    if (r.def) { r.def.draw(g, r, now, dt); return this.rushHud(g, r, now, dt); }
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
    this.rushHud(g, r, now, dt);
  };
  // 놀이 셋 공통: 떠오르는 글자, 남은 시간, 점수
  p.rushHud = function (g, r, now, dt) {
    const { W, H, s } = r, ms = r.def ? r.def.ms : RUSH.ms, hot = r.def ? 10 : 15;
    for (const f of r.fx) { f.t += dt / 1000; g.globalAlpha = Math.max(0, 1 - f.t / f.d); g.font = `${Math.round(Math.min(H, W * .5) * f.sz)}px Jua, sans-serif`; g.textAlign = "center"; g.lineWidth = 6; g.strokeStyle = "#24352a"; g.strokeText(f.s, f.x, f.y - f.t * 45); g.fillStyle = f.c; g.fillText(f.s, f.x, f.y - f.t * 45); g.globalAlpha = 1; } r.fx = r.fx.filter(f => f.t < f.d);
    if (s) { const left = Math.max(0, Math.ceil((ms - s.t) / 1000)), gold = left <= hot; $("rushTime").textContent = `⏱ ${left}초`; $("rushTime").classList.toggle("hot", gold); $("rushScore").textContent = `⭐ ${s.score}점`;
      if (left !== r.sec) { if (left === 15 && !r.def) r.fx.push({ s: "✨ 황금 물고기 시간! ✨", x: W / 2, y: H * .45, t: 0, d: 2.2, c: "#ffe06a", sz: .1 }); if (left <= 5 && left > 0 && r.mode === "play") sfx("tick"); r.sec = left; }
    } else { $("rushTime").textContent = `⏱ ${ms / 1000}초`; $("rushScore").textContent = "⭐ 0점"; $("rushTime").classList.remove("hot"); }
  };
  p.rushFx = function (e) {
    const r = this.rush, { W, H } = r, add = (s, c, sz = .085, y = H * .3) => r.fx.push({ s, c, sz: r.id === "stack" ? sz * .85 : sz, x: r.id === "stack" ? W * .2 : W / 2 + 60, y: r.id === "stack" ? H * .74 : y, t: 0, d: 1.1 });
    if (r.def) return r.def.fx(e, add, r);
    if (e.e === "hook") { sfx("hook"); if (e.k === "boot") add("장화다! 하하", "#fff", .07, H * .5); if (e.k === "gold") add("황금 물고기!", "#ffe06a", .09, H * .5); }
    else if (e.e === "zap") { sfx("zap"); add(e.lost ? "찌릿! 놓쳤어요" : "찌릿!", "#ff9ec4", .08, H * .5); try { navigator.vibrate && navigator.vibrate(80); } catch { /* 진동 없음 */ } }
    else if (e.e === "bank") { sfx(e.pt ? "bank" : "splash"); if (e.pt) add(`+${e.pt}${e.bonus ? " 가득!" : ""}`, "#fff3a0", .11); }
  };
}
