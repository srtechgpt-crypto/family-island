// 버전 8 오늘의 부탁 게시판(캠프 광장 옆, 지도 고정 1칸): 행동 버튼·그리기, 받은 물건 알림
import { state } from "../state.js";
import { nameOf, josa } from "../config/gameConfig.js";
import * as RQ from "../services/requestStore.js";
import { drawBoard } from "./ranchArt.js";
import { pixelize } from "./pixelPerson.js";
import { winterOn } from "./winter.js";

export class BoardLayer {
  constructor(game) {
    this.game = game;
    const b = this.cfg = game.data.board, w = game.world;
    w.solidStatic[b.y * w.w + b.x] = 1;      // 게시판 칸은 못 지나감
    w.setHouses(w.houses);
    RQ.startRequests(b, game.data.items);
    RQ.onRequests(e => {
      if (!e || !e.got) return;
      const it = game.data.items[e.got.item] || { icon: "🎁", name: e.got.item };
      game.ui.toast(`💌 ${josa(nameOf(e.got.from), "이", "가")} ${it.icon} ${it.name} ×${e.got.qty}를 갖다줬어요!\n가방에 들어왔어요`, 3200);
      if (game.ui.boardOpen && game.ui.boardOpen()) game.ui.openBoard();
    });
  }
  near(r = 1.6) { const m = this.game.me, b = this.cfg; return this.game.mode === "island" && Math.hypot(b.x + 0.5 - m.x, b.y + 0.5 - m.y) < r; }
  target() { return this.near() ? { k: "board", label: "게시판 📋" } : null; }
  // v13: 도트 그림체로(붙은 쪽지 수마다 한 번만 그려 둠)
  draw(g, x, y, TS, n, glow) {
    this.pics ||= {}; let c = this.pics[n];
    if (!c) { c = this.pics[n] = document.createElement("canvas"); c.width = 36; c.height = 52; const l = c.getContext("2d", { willReadFrequently: true }); drawBoard(l, 6, 24, 24, n, false); if (winterOn()) { l.fillStyle = "#f3f8ff"; l.fillRect(3, 2, 30, 4); l.fillRect(5, 6, 8, 2); l.fillRect(22, 6, 9, 1); } l.putImageData(pixelize(l, 36, 52), 0, 0); }
    const k = TS / 24; g.imageSmoothingEnabled = false; g.drawImage(c, x - 6 * k, y - 24 * k, 36 * k, 52 * k);
    if (glow) { g.fillStyle = "#ffd35c"; g.beginPath(); g.arc(x + TS * 0.95, y - TS * 0.85, TS * 0.18, 0, 7); g.fill(); g.fillStyle = "#4f2f19"; g.font = `${Math.round(TS * 0.3)}px Jua, sans-serif`; g.textAlign = "center"; g.fillText("!", x + TS * 0.95, y - TS * 0.75); }
  }
  // 열린 부탁(아직 아무도 안 들어준 것) 수 / 내가 들어줄 수 있는 남의 부탁이 있으면 반짝
  openCount() { return RQ.list().filter(r => !r.done).length; }
  addToList(list, g, TS, camX, camY, x0, y0, x1, y1) {
    const b = this.cfg; if (b.x < x0 - 1 || b.x > x1 + 1 || b.y < y0 - 1 || b.y > y1 + 2) return;
    const n = this.openCount(), glow = RQ.list().some(r => !r.done && r.by !== state.mid);
    list.push({ y: b.y + 0.9, f: () => this.draw(g, b.x * TS - camX, b.y * TS - camY + TS * 0.9, TS, Math.min(4, n), glow) });
  }
}
