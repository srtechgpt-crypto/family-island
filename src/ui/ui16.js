// 버전 16 화면: 종소리 따라 치기, 손님 수첩, 오늘 손님을 도운 가족
import { state } from "../state.js";
import * as ST from "../services/starStore.js";
import { isConnected } from "../services/fb.js";
import { takeBook } from "../services/playStore.js";
import { nameOf } from "../config/gameConfig.js";
import { album, bellSeq, fullBook, BOOK, BOOK_GEMS, BEST } from "../domain/guest.js";
import { sfx } from "../audio/bgm.js";
const $ = id => document.getElementById(id), wait = ms => new Promise(ok => setTimeout(ok, ms));
const src = g => `art/${g.dir || "v13"}/${g.img}.png`, SHAPE = ["●", "▲", "■", "★"];
export function installV16(UI) {
  const p = UI.prototype;
  p.bindV16 = function () {
    $("bellRow").innerHTML = SHAPE.map((s, i) => `<button type="button" data-b="${i}" aria-label="${i + 1}번 종"><img src="art/v16/bell${i}.png" alt=""><i>${s}</i></button>`).join("");
    $("bellRow").querySelectorAll("button").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); this.bellHit(Number(b.dataset.b)); }));
    $("bellAgain").onclick = () => this.bellPlay(); $("bellX").onclick = () => { $("pBell").hidden = true; };
    $("guestBook").onclick = $("dexBook").onclick = () => this.openBook(); $("bookGem").onclick = () => this.bookGem();
  };
  // 날이 바뀌면 옛 손님 창을 닫는다
  p.newGuest = function () { if (!$("pGuest").hidden || !$("pBell").hidden) { $("pGuest").hidden = $("pBell").hidden = true; this.toast("새 아침이 됐어요!\n새 손님이 왔어요", 2600); } };
  p.visits = function () { return album(state.player && state.player.done, this.data.winter, ST.today()); };
  p.isBest = function (id) { return this.visits()[id] >= BEST; };
  p.guestHelpers = function () { const l = ST.helpers().map(nameOf); $("guestHelp").textContent = l.length ? `오늘 도와준 가족: ${l.join("·")}` : ""; };
  p.afterGift = function (g) {
    setTimeout(() => {
      if (this.modalOpen()) return; const n = this.visits(), met = Object.values(n).filter(Boolean).length;
      if (this.bookReady()) return this.openBook();
      if (n[g.id] === BEST) return this.toast(`🎀 ${g.name}와 단짝이 됐어요!`, 3000);
      if (n[g.id] === 1) this.toast(`📒 손님 수첩에 ${g.name}가 들어왔어요\n${met} / ${this.data.winter.guests.length}`, 3000);
    }, 3200);
  };

  // ---- 종소리 따라 치기 ----
  p.openBell = function () {
    const w = this.game.winter, r = [0, 1, 2].find(i => !w.prog.got.includes(i)); if (r === undefined) return this.openGuest();
    this.closeAll(); this.game.joy = null; this.game.keys = {}; $("pBell").hidden = false; this.bell = { r, seq: bellSeq(w.day, r), at: 0, miss: 0, run: 0, listen: true }; this.bellPlay();
  };
  p.bellRing = function (i, ms = 380) { const b = $("bellRow").children[i]; sfx("bell" + i); clearTimeout(b._off); b.classList.remove("on"); void b.offsetWidth; b.classList.add("on"); b._off = setTimeout(() => b.classList.remove("on"), ms); };
  p.bellPlay = async function (help = false) {
    const B = this.bell, run = ++B.run, slow = B.miss >= 2, live = () => this.bell === B && B.run === run && !$("pBell").hidden;
    B.at = 0; B.listen = true; $("bellRow").classList.add("wait"); $("bellAgain").disabled = true;
    $("bellTitle").textContent = `종소리 따라 치기 ${B.r + 1} / 3`; $("bellSay").textContent = help ? "🦉 내가 도와줄게! 같이 울리자" : B.miss ? "괜찮아! 다시 들어 봐" : "잘 듣고 봐 줘…"; this.bellDots();
    await wait(800);
    for (const i of B.seq) { if (!live()) return; this.bellRing(i, slow ? 640 : 420); if (help) { B.at++; this.bellDots(); } await wait(slow ? 900 : 640); }
    if (!live()) return; if (help) return this.bellWin();
    B.listen = false; $("bellRow").classList.remove("wait"); $("bellAgain").disabled = false; $("bellSay").textContent = "이제 똑같이 눌러 봐!";
  };
  p.bellDots = function () { const B = this.bell; $("bellDots").innerHTML = B.seq.map((_, i) => `<i class="${i < B.at ? "on" : ""}"></i>`).join(""); };
  p.bellHit = function (i) {
    const B = this.bell; if (!B || B.listen || $("pBell").hidden) return; this.bellRing(i, 260);
    if (B.seq[B.at] !== i) { B.miss++; B.listen = true; $("bellSay").textContent = "앗, 다른 종이야!"; const run = B.run; setTimeout(() => this.bell === B && B.run === run && !$("pBell").hidden && this.bellPlay(B.miss >= 4), 900); return; }
    B.at++; this.bellDots(); if (B.at === B.seq.length) this.bellWin();
  };
  p.bellWin = function () {
    const B = this.bell, w = this.game.winter; B.listen = true; w.mark(B.r); $("bellRow").classList.add("wait"); $("bellAgain").disabled = true; $("bellSay").textContent = "🎵 딩동댕! 잘했어!"; setTimeout(() => sfx("found"), 350);
    setTimeout(() => { if (this.bell === B && !$("pBell").hidden) w.ready() ? this.openGuest() : this.openBell(); }, 1500);
  };

  // ---- 손님 수첩 ----
  p.bookReady = function () { const P = state.player; return !!P && P.done && P.done[BOOK] !== true && fullBook(P.done, this.data.winter, ST.today()); };
  p.openBook = function () {
    const W = this.data.winter, n = this.visits(), w = this.game && this.game.winter, met = Object.values(n).filter(Boolean).length;
    this.closeAll(); const next = w && w.on ? w.tomorrow() : null;
    $("bookSub").textContent = `${met} / ${W.guests.length} 만났어요 · ${next ? `내일은 ${next.hint}` : "다음 겨울에 또 만나요!"}`;
    $("bookGrid").innerHTML = W.guests.map(g => `<div class="cell${n[g.id] ? "" : " dim"}"><img src="${src(g)}" alt="">${n[g.id] ? g.name : "?"}<small>${n[g.id] ? `선물 ${n[g.id]}번` : "아직이에요"}</small>${n[g.id] >= BEST ? `<img class="rib" src="art/v16/ribbon.png" alt="단짝">` : ""}</div>`).join("");
    const got = state.player && state.player.done && state.player.done[BOOK] === true;
    $("bookGem").hidden = !this.bookReady(); $("bookGem").disabled = false; $("bookNote").textContent = got ? "💎 7종을 모두 만난 선물을 받았어요!" : `7종을 모두 만나면 보석 ${BOOK_GEMS}개! 3번 만나면 단짝이 돼요`;
    $("pBook").hidden = false; sfx("pop");
  };
  p.bookGem = async function () {
    if (!isConnected()) return this.toast("인터넷 연결을 기다리는 중이에요");
    $("bookGem").disabled = true; const r = await takeBook(this.data.winter, ST.today(), this.data.items).catch(() => ({ ok: false })); $("bookGem").disabled = false;
    if (!r.ok) return this.toast("아직 못 받았어요. 한 번 더 눌러 주세요");
    $("pBook").hidden = true; if (r.changed) { sfx("fanfare"); this.emote("jump"); this.toast(`💎 보석 ${BOOK_GEMS}개를 받았어요!\n손님을 모두 만났어요`, 3200); }
  };
}
