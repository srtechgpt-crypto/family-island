// 버전 14 화면: 섬 별 창, 새 단계 축하 창, 별 받은 알림
import { state } from "../state.js";
import * as ST from "../services/starStore.js";
import { ACTS, levelOf, nextStep } from "../domain/stars.js";
import { sfx } from "../audio/bgm.js";
const $ = id => document.getElementById(id);
const TXT = {
  guest: ["🎁", "손님 부탁 들어주기", "손님 만나러 가기", "광장에서 손님을 찾아 말을 걸어요"],
  rush: ["🎣", "낚시 대회 한 판", "낚시 대회 하기", ""],
  pick: ["🌼", "물건 20개 줍기", "주우러 가기", "꽃이나 나무 옆에서 오른쪽 큰 버튼을 눌러요"],
  fish: ["🐟", "물고기 2마리 낚기", "낚시하러 가기", "물가에 서서 오른쪽 큰 버튼을 눌러요"],
  farm: ["🌱", "밭 돌보기 (심기·물·수확)", "밭에 가기", "큰 지도에서 텃밭을 찾아가 심거나 물을 줘요"],
};
export function installV14(UI) {
  const p = UI.prototype, chip = p.todayChip;
  p.bindV14 = function () {
    $("bStars").onclick = () => this.openStars(); $("today").onclick = () => this.openStars();
    $("starGo").onclick = () => this.starGo(); $("stepGo").onclick = () => { $("pStep").hidden = true; };
    ST.onStars(() => { if (!$("pStars").hidden) this.drawStars(); });
    // 다른 안내(물건 줍기 등)가 지나간 뒤에 별 알림
    ST.onEarn(a => setTimeout(() => this.modalOpen() || this.toast(`⭐ 섬 별 하나!\n${TXT[a][1]}`, 2200), 1900));
    ST.onGems(n => setTimeout(() => this.toast(`💎 보석 ${n}개를 받았어요!\n우리 가족 별이 모인 선물이에요`, 3000), 600));
    setInterval(() => this.checkStep(), 700);
  };
  p.todayChip = function () {
    chip.call(this); const el = $("today"), w = this.game && this.game.winter; $("bStars").hidden = !ST.seasonNow();
    if (el.hidden || !w || !ST.seasonNow()) return;
    const t = `${w.done() ? "오늘 부탁 끝!" : w.chip()} · ⭐ ${this.starCount()}/5`; if (el.textContent !== t) el.textContent = t;
  };
  p.starCount = () => Object.values(ST.todayActs()).filter(a => a.done).length;
  p.openStars = function () { this.closeAll(); this.drawStars(); $("pStars").hidden = false; };
  p.firstTodo = function () { const t = ST.todayActs(); return ACTS.find(a => !t[a].done && !(a === "guest" && !(this.game.winter && this.game.winter.on && this.game.winter.guestAt))) || null; };
  p.drawStars = function () {
    const steps = this.data.winter.steps, sum = ST.total(), nx = nextStep(sum, steps), lv = levelOf(sum, steps), t = ST.todayActs(), prev = lv ? steps[lv - 1].need : 0;
    $("starSum").textContent = !ST.isReady() ? "별을 세는 중…" : `우리 가족 별 ${sum}개`;
    $("starNext").innerHTML = !ST.isReady() ? "" : nx ? `<b>${nx.name}</b>까지 ${nx.need - sum}개!` : "겨울 장식을 모두 모았어요! 🎉";
    $("starBar").style.width = (nx ? Math.max(4, Math.round((sum - prev) / (nx.need - prev) * 100)) : 100) + "%";
    $("starSteps").innerHTML = steps.map((s, i) => `<span class="${i < lv ? "on" : ""}">${i < lv ? "✓ " : ""}${s.name}</span>`).join("");
    $("starList").innerHTML = ACTS.map(a => `<div class="${t[a].done ? "ok" : ""}"><span>${TXT[a][0]}</span><i>${TXT[a][1]}</i><b>${t[a].done ? "⭐" : t[a].need > 1 ? `${t[a].n}/${t[a].need}` : "☆"}</b></div>`).join("");
    const f = this.firstTodo(); $("starGo").textContent = f ? TXT[f][2] : "낚시 대회 한 판 더";
  };
  p.starGo = function () { const f = this.firstTodo(); $("pStars").hidden = true; if (!f || f === "rush") return this.openRush(); this.toast(TXT[f][3], 3200); };
  // 새 장식이 생겼으면 한가할 때 한 번 축하
  p.checkStep = function () {
    const g = this.game; if (!g || !g.star || g.mode !== "island" || g.rushOn || g.busy || g.fishing || g.deco || state.kicked || this.modalOpen() || (g.lakeL && g.lakeL.boating) || (g.houseL && g.houseL.move)) return;
    const s = g.star.newStep(); if (!s) return;
    g.star.markSeen(); $("stepName").textContent = `🎉 ${s.name}!`; $("stepSay").textContent = s.say;
    $("stepArt").innerHTML = (s.props.length ? [...new Set(s.props.map(x => x.img))].slice(0, 3) : ["star"]).map(n => `<img src="art/v14/${n}.png" alt="">`).join("");
    this.closeAll(); $("pStep").hidden = false; const to = $("toast"); if (to) to.hidden = true; sfx("fanfare"); g.winter.burst(g.me.x, g.me.y - 1);
  };
}
