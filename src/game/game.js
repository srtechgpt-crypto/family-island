// 게임 화면: 섬·집 그리기, 걷기, 행동(흔들기·줍기·낚시·문), 꾸미기
import { tsFor, shapeOf, zoomInfo } from "../domain/zoom.js";
import { T, WATER } from "./world.js";
import { SPR, DROP_SPR, FORAGE_SPR, TWIG_SPR, OBJ_ART, renderGround } from "./sprites.js";
import { furnArt } from "./furnArt.js";
import { drawPixelPerson } from "./pixelPerson.js";
import { WinterLayer, winterOn, drawWinterTree, ART as WART } from "./winter.js";
import { sfx } from "../audio/bgm.js";
import { renderMapBase, drawMap } from "./minimap.js";
import * as EM from "../services/emoteStore.js";
import { appearanceOf } from "../domain/appearance.js";
import { emoteActive } from "../domain/emotes.js";
import { mapMarkers } from "../domain/mapMarkers.js";
import { gatherSupply, fruitTreesFor } from "../domain/gather.js";
import { state, onState } from "../state.js";
import { FAMILY, familyOf, nameOf, FISH_WINDOW } from "../config/gameConfig.js";
import { isConnected, serverNow } from "../services/fb.js";
import * as W from "../services/worldStore.js";
import * as P from "../services/playerStore.js";
import * as S from "../services/sweepStore.js";
import { bump } from "../services/starStore.js";
import { SWEEP, sweepList, tally } from "../domain/sweep.js";
import { StarLayer } from "./v14stars.js";
import { pickFish, judge } from "../domain/fishing.js";
import { canPlace } from "../domain/placement.js";
import { zoneOf } from "../domain/rounds.js";
import { treeDropSpots } from "../domain/housing.js";
import { HouseLayer } from "./v3house.js";
import { CampLayer } from "./v3camp.js";
import { BugLayer } from "./v3bugs.js";
import { LakeLayer } from "./v4lake.js";
import { RanchLayer } from "./ranch.js";
import { BoardLayer } from "./v8board.js";
import { EventLayer } from "./v10events.js";
import { IsleLayer } from "./v11isle.js";
import { DecoLayer } from "./v12deco.js";
import { layerOf } from "../domain/placement.js";
import { applyPond } from "../domain/isle.js";
import * as SP from "../audio/songPlayer.js";

const SWEEP_K = new Set(["drop", "pick", "gather"]), LATE = "인터넷이 느려요. 연결되면 가방에 넣어 줄게요";
const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]];

// v9 집 그림: 계단(올라가기 = 위 벽에 난 계단 / 내려가기 = 아래 줄 계단), 2층 창문, 다락방 경사 지붕
function drawStairs(g, sx, sy, TS, goingUp) {
  g.fillStyle = "#5a3f27"; g.fillRect(sx, sy, TS + 1, TS + 1);
  for (let i = 0; i < 4; i++) {
    const k = goingUp ? i : 3 - i, y = sy + (TS / 4) * i;
    g.fillStyle = ["#8a6240", "#9c7049", "#b08155", "#c4935f"][k]; g.fillRect(sx + TS * 0.08, y + 1, TS * 0.84, TS / 4 - 1);
    g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(sx + TS * 0.08, y + TS / 4 - 2, TS * 0.84, 1.5);
  }
  g.fillStyle = "#6e4325"; g.fillRect(sx, sy, TS * 0.08, TS + 1); g.fillRect(sx + TS * 0.92, sy, TS * 0.08, TS + 1);
}
function drawWindow(g, sx, sy, TS) {
  g.fillStyle = "#8a6240"; g.fillRect(sx + TS * 0.18, sy + TS * 0.08, TS * 0.64, TS * 0.48);
  g.fillStyle = "#bfe3ff"; g.fillRect(sx + TS * 0.24, sy + TS * 0.13, TS * 0.52, TS * 0.38);
  g.fillStyle = "#8a6240"; g.fillRect(sx + TS * 0.48, sy + TS * 0.13, TS * 0.04, TS * 0.38); g.fillRect(sx + TS * 0.24, sy + TS * 0.3, TS * 0.52, TS * 0.04);
  g.fillStyle = "rgba(255,255,255,.6)"; g.fillRect(sx + TS * 0.28, sy + TS * 0.16, TS * 0.12, TS * 0.05);
}
function drawAtticRoof(g, ox, oy, room, TS) {
  // 위 벽 양쪽 끝을 비스듬한 서까래로 덮어 다락 느낌(칸 판정은 그대로) + 가운데 둥근 창
  g.fillStyle = "#7a5233";
  for (const side of [0, 1]) {
    const x0 = side ? ox + room.w * TS : ox, dir = side ? -1 : 1;
    g.beginPath(); g.moveTo(x0, oy); g.lineTo(x0 + dir * TS * 2.2, oy); g.lineTo(x0 + dir * TS, oy + TS); g.lineTo(x0, oy + TS * 1.6); g.closePath(); g.fill();
  }
  const cx = ox + room.w * TS / 2, cy = oy + TS * 0.45, r = TS * 0.28;
  g.fillStyle = "#bfe3ff"; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  g.strokeStyle = "#7a5233"; g.lineWidth = Math.max(2, TS * 0.07); g.stroke();
  g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx + r, cy); g.moveTo(cx, cy - r); g.lineTo(cx, cy + r); g.stroke();
}

export class Game {
  constructor(canvas, world, data, ui) {
    this.cv = canvas; this.g = canvas.getContext("2d");
    this.world = world; this.data = data; this.ui = ui;
    applyPond(world.tiles, world.w, data.isle, false);   // v11: 숲섬 연못 고리(다리는 공사가 끝나면 IsleLayer가 놓음)
    this.ground = renderGround(world);
    this.houseL = new HouseLayer(this);   // v3: 공유 집 위치를 먼저 반영
    this.camp = new CampLayer(this);
    this.bugs = new BugLayer(this);
    this.lakeL = new LakeLayer(this);     // v4: 밭·목장·나루터·뱃놀이·캠프 저녁 하늘
    this.ranch = new RanchLayer(this);    // v7: 텃밭·닭·애완동물
    this.board = new BoardLayer(this);    // v8: 오늘의 부탁 게시판
    this.events = new EventLayer(this);   // v10: 캠프 보물찾기·생일 잔치
    this.isle = new IsleLayer(this);      // v11: 섬 발전(숲섬·다리·놀이터·전망대)
    this.d12 = new DecoLayer(this);       // v12: 벽지·바닥·러그·벽걸이·소품·조명·마당·꽃
    this.winter = new WinterLayer(this);  // v13: 겨울 광장·오늘의 손님
    this.star = new StarLayer(this);      // v14: 섬 별로 자라는 장식
    S.onLate(got => { const l = got.filter(c => c.qty > 0); if (!l.length) return; this.ui.toast(this.gotText(l)); bump("pick", l.filter(c => c.item !== "wool" && !c.item.startsWith("seed")).reduce((a, c) => a + c.qty, 0)); });
    this.sneak = false; this.rushOn = false;
    const h = world.houseOf(state.mid) || world.houses[0];
    this.me = { x: h.door.x + 0.5, y: h.door.y + 1.5, dir: 0, walk: 0 };
    if (this.winter.arrive) Object.assign(this.me, this.winter.arrive);
    this.mode = "island"; this.houseMid = null; this.room = "living"; this.housePlayer = null; this.houseUnsub = null;
    this.keys = {}; this.joy = null; this.fishing = null; this.busy = false; this.deco = null;
    this.lastZone = null;
    this.mapBase = renderMapBase(world);
    // v4: 30분마다 다시 나는 채집물(밭·버섯·약초·꽃·잡초)과 열매 나무 — 지도 고정 데이터로 모든 폰이 같게
    this.fixed = { forage: data.forage, insects: data.insects, fields: data.gatheringFields.fields, docks: world.map.docks };
    this.supplyKey = null; this.supplyList = []; this.fruitSet = new Set();
    this.MM = { x: 12, y: 58, w: 150, h: 112 };   // 미니맵 자리(화면 왼쪽 위, 시계 아래)
    this.zooms = {}; this.resize(); addEventListener("resize", () => this.resize());
    this.bindInput();
    W.enterPlace("island"); EM.enterEmotePlace("island");
    W.watchAround(Math.floor(this.me.x), Math.floor(this.me.y));
    this.last = performance.now();
    requestAnimationFrame(t => this.loop(t));
    onState(w => { if (w === "player" && this.mode === "house" && this.houseMid === state.mid) this.housePlayer = state.player; });
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = innerWidth; this.H = innerHeight;
    this.cv.width = this.W * dpr; this.cv.height = this.H * dpr;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.islandTS = tsFor(this.W, this.H, this.savedZoom());
    this.fitTS();
  }
  // 화면 배율: 이 폰에만 저장(접은 화면·펼친 화면 따로). 저장이 막힌 폰은 켜 둔 동안만
  savedZoom() {
    const k = shapeOf(this.W, this.H);
    if (!(k in this.zooms)) { let v = null; try { v = localStorage.getItem("familyIsland.zoom." + k); } catch { /* 무시 */ } this.zooms[k] = v === null ? null : Number(v); }
    return this.zooms[k];
  }
  zoomInfo() { return zoomInfo(this.W, this.H, this.savedZoom()); }
  setZoom(z) {
    const k = shapeOf(this.W, this.H); this.zooms[k] = z;
    try { localStorage.setItem("familyIsland.zoom." + k, String(z)); } catch { /* 무시 */ }
    this.islandTS = tsFor(this.W, this.H, z); this.fitTS();
  }
  // 섬은 고른 배율(domain/zoom.js), 집 안은 방이 화면에 꽉 차게
  fitTS() {
    if (this.mode === "house" && this.data.rooms[this.room]) {
      const r = this.data.rooms[this.room];
      const free = this.deco ? this.W - this.decoReserve() - 16 : this.W - 260;   // 꾸미기 중엔 오른쪽 꾸미기 창을 피해서
      const fit = Math.floor(Math.min((this.H - 70) / (r.h + 0.6), free / r.w));
      // v9: 방이 커져도 캐릭터가 너무 작지 않게 — 평소엔 최소 크기를 두고 넘치면 카메라가 나를 따라감(houseOrigin)
      this.TS = this.deco ? Math.max(18, fit) : Math.max(fit, Math.min(34, Math.floor(this.H / 9)));
    } else this.TS = this.islandTS;
  }

  // ---------- 입력 ----------
  bindInput() {
    addEventListener("keydown", e => { this.keys[e.key] = true; if (e.key === " " || e.key === "Enter") { e.preventDefault(); this.act(); } });
    addEventListener("keyup", e => { this.keys[e.key] = false; });
    this.cv.addEventListener("pointerdown", e => {
      SP.unlock();
      if (this.isle && this.isle.view) { this.isle.view = null; return; }   // v11 전망대 보기 끝
      if (this.deco) { this.decoTap(e.clientX, e.clientY); return; }
      const M = this.MM;
      if (this.mode === "island" && e.clientX >= M.x && e.clientX <= M.x + M.w && e.clientY >= M.y && e.clientY <= M.y + M.h) { this.ui.openMap(); return; }
      if (this.fishing) { this.act(); return; }
      if (e.clientX < this.W * 0.6) this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
    });
    this.cv.addEventListener("pointermove", e => { if (this.joy && e.pointerId === this.joy.id) { this.joy.dx = e.clientX - this.joy.ox; this.joy.dy = e.clientY - this.joy.oy; } });
    const end = e => { if (this.joy && e.pointerId === this.joy.id) this.joy = null; };
    this.cv.addEventListener("pointerup", end); this.cv.addEventListener("pointercancel", end);
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.fishing) { this.fishing = null; } });
  }

  // ---------- 충돌 ----------
  blocked(x, y) {
    if (this.mode === "island") return !this.world.walkable(x, y);
    const room = this.data.rooms[this.room], tx = Math.floor(x), ty = Math.floor(y);
    if ((room.links || []).some(l => l.x === tx && l.y === ty)) return false;
    if (room.door.some(([dx, dy]) => dx === tx && dy === ty)) return false;
    if (tx <= 0 || ty <= 0 || tx >= room.w - 1 || ty >= room.h - 1) return true;
    if (room.blocked.some(([bx, by]) => bx === tx && by === ty)) return true;
    return this.furnCells().has(tx + "," + ty);
  }
  furnCells() {
    const set = new Set(), p = this.housePlayer; if (!p) return set;
    for (const f of Object.values(p.furn)) {
      if (f.state !== "placed" || f.room !== this.room || layerOf(this.data.furniture, f.type) !== "floor") continue;   // v12 러그·벽걸이·소품은 걸음을 막지 않음
      const d = this.data.furniture[f.type]; if (!d) continue;
      const [w, h] = (f.rot || 0) % 2 ? [d.h, d.w] : [d.w, d.h];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set.add((f.x + x) + "," + (f.y + y));
    }
    return set;
  }
  furnAt(tx, ty) {
    const p = this.housePlayer; if (!p) return null;
    for (const f of Object.values(p.furn)) {
      if (f.state !== "placed" || f.room !== this.room || layerOf(this.data.furniture, f.type) !== "floor") continue;
      const d = this.data.furniture[f.type]; if (!d) continue;
      const [w, h] = (f.rot || 0) % 2 ? [d.h, d.w] : [d.w, d.h];
      if (tx >= f.x && tx < f.x + w && ty >= f.y && ty < f.y + h) return f.type;
    }
    return null;
  }
  // 요리할 수 있는 곳: 내 집 조리대 앞(둘레 1칸) 또는 불 붙은 캠프파이어 가까이 → "stove" | "camp" | null
  cookSpot() {
    if (this.houseL && this.houseL.move) return null;
    if (this.mode === "house") {
      if (this.houseMid !== state.mid) return null;
      const mx = Math.floor(this.me.x), my = Math.floor(this.me.y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.furnAt(mx + dx, my + dy) === "stove_wood") return "stove";
      return null;
    }
    return this.camp && this.camp.canUse() && this.camp.near(this.me.x, this.me.y, 2.4) ? "camp" : null;
  }
  move(dx, dy) {
    const m = this.me, r = 0.28;
    const ok = (x, y) => !this.blocked(x - r, y) && !this.blocked(x + r, y) && !this.blocked(x - r, y + 0.2) && !this.blocked(x + r, y + 0.2);
    if (ok(m.x + dx, m.y)) m.x += dx;
    if (ok(m.x, m.y + dy)) m.y += dy;
  }

  // ---------- 앞에 있는 것 ----------
  front() { const d = DIRS[this.me.dir]; return { x: Math.floor(this.me.x + d[0] * 0.8), y: Math.floor(this.me.y + d[1] * 0.8) }; }
  target() {
    const m = this.me, round = W.today();
    if (this.houseL.move) return { k: "houseMove", label: this.houseL.move.res && this.houseL.move.res.ok ? "여기로 옮기기" : "여긴 안 돼요" };
    if (this.camp.roast) return { k: "roast", label: "꺼내기!" };
    if (this.mode === "island" && this.isle.ride) return { k: "rideBusy", label: "신나요!" };
    if (this.mode === "island") { const et = this.events.target(); if (et) return et; }   // v10 보물 열기가 가장 앞
    if (this.mode === "island") { const lt = this.lakeL.target(); if (lt || this.lakeL.boating) return lt; }
    if (this.mode === "house") {
      const room = this.data.rooms[this.room], f = this.front(), tx = Math.floor(m.x), ty = Math.floor(m.y);
      if (this.room === "living" && this.houseMid === state.mid && room.blocked.some(([x, y]) => x === f.x && y === f.y)) return { k: "bench", label: "만들기" };
      if (this.houseMid === state.mid && this.furnAt(f.x, f.y) === "stove_wood") return { k: "stove", label: "요리하기" };
      if (this.houseMid === state.mid && this.furnAt(f.x, f.y) === "wardrobe_wood") return { k: "wardrobe", label: "옷 갈아입기" };
      if (this.houseMid === state.mid && ["mirror_stand", "vanity"].includes(this.furnAt(f.x, f.y))) return { k: "mirror", label: "거울 보기 🪞" };
      if (room.door.some(([x, y]) => x === tx && y === ty)) return { k: "exit", label: this.room === "living" ? "밖으로" : (room.exitLabel || "거실로") };
      const link = (room.links || []).find(l => l.x === tx && l.y === ty);
      if (link) return { k: "link", to: link.to, label: link.label || this.data.rooms[link.to].name };
      return this.ranch.petTarget();
    }
    const ml = this.winter.mailTarget(); if (ml) return ml;   // v16 편지 배달
    for (const h of this.world.houses) if (Math.abs(m.x - (h.door.x + 0.5)) < 0.9 && Math.abs(m.y - (h.door.y + 1)) < 1.1)
      return { k: "door", h, label: h.mid === state.mid ? "우리 집" : nameOf(h.mid) + "네" };
    const wt = this.winter.target(); if (wt) return wt;   // v13 손님·눈더미·낚시 대회 가게
    if (this.camp.near(m.x, m.y, 1.8)) return { k: "camp", label: "캠프파이어" };
    const bt = this.board.target(); if (bt) return bt;
    const it = this.isle.target(); if (it) return it;   // v11 발전 게시판·공사 안내·타기·전망대
    const bl = this.d12.bloomTarget(); if (bl) return bl;   // v12 마당에 새로 핀 꽃
    const bug = this.bugs.target(); if (bug) return bug;
    const rt = this.ranch.target(); if (rt) return rt;
    // 가까운 것(떨어진 과일 > 꽃·조개·잡초 > 나무·돌)
    let best = null, bd = 1.35;
    const consider = (o, kind, label) => { const d = Math.hypot(o.x + 0.5 - m.x, o.y + 0.5 - m.y); if (d < bd) { bd = d; best = { k: kind, o, label }; } };
    for (const d of this.fruitDrops()) consider(d, "drop", "줍기");
    if (!best) {
      for (const o of this.nearObjects()) if (o.k === "shell" && !W.isTaken(o.zone, o.id)) consider(o, "pick", "줍기");
      const key = this.supplyKey;
      for (const o of this.supply()) if (Math.abs(o.x - m.x) < 2 && Math.abs(o.y - m.y) < 2 && !W.isGTaken(o.zone, o.id) && !this.world.inHouse(o.x, o.y))
        consider({ ...o, key }, "gather", o.item === "weed" ? "뽑기" : o.item.startsWith("herb") ? "뜯기" : o.item.startsWith("mushroom") ? "캐기" : "줍기");
    }
    if (!best) for (const o of this.nearObjects()) {
      if (o.k === "tree") consider(o, "tree", W.isTaken(o.zone, `${o.id}_b_${state.mid}`) ? "흔들기" : "흔들기 🌿");
      else if (o.k === "rock" || o.k === "stone") consider(o, "rock", "두드리기");
    }
    if (best) return best;
    const f = this.front(), t = this.world.tile(f.x, f.y);
    if (WATER[t]) return { k: "fish", water: WATER[t], fx: f.x, fy: f.y, label: "낚시" };
    return this.ranch.petTarget();   // 애완동물 쓰다듬기는 가장 마지막
  }
  // 이번 30분 회차의 채집물 목록(회차가 바뀌면 다시 계산)
  supply() {
    const key = W.gnow();
    if (key !== this.supplyKey) {
      this.supplyKey = key;
      this.supplyList = gatherSupply(this.world.map, this.data.gatheringFields, { ...this.data.forage, gathering: this.data.gathering }, key);
      this.fruitSet = new Set(fruitTreesFor(this.world.map, key, this.data.gathering));
    }
    // v7: 오늘 모이를 줬으면 둥지 달걀(목장 근처에서만 계산)
    const eggs = this.ranch ? this.ranch.eggs() : [];
    // v11: 숲섬 채집 칸은 다리가 놓이기 전엔 없는 것처럼(그리기·행동 모두 이 목록을 씀)
    const list = this.isle && !this.isle.forestOpen() ? this.supplyList.filter(o => !o.id.startsWith("v11_forest_")) : this.supplyList;
    return eggs.length ? list.concat(eggs) : list;
  }
  nearZones() { const zx = Math.floor(this.me.x / 16), zy = Math.floor(this.me.y / 16), out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.push(`z${zx + dx}_${zy + dy}`); return out; }
  nearObjects(r = 2) {
    const out = [], mx = Math.floor(this.me.x), my = Math.floor(this.me.y);
    for (let y = my - r; y <= my + r; y++) for (let x = mx - r; x <= mx + r; x++) { const o = this.world.objAt.get(x + "," + y); if (o) out.push(o); }
    return out;
  }

  // ---------- 행동 ----------
  async act() {
    if (state.kicked || this.rushOn) return;
    if (this.fishing) return this.fishPress();
    if (this.busy) return;
    const t = this.target(); if (!t) return;
    if (t.k === "roast") return this.camp.pull();
    if (t.k === "houseMove") { const r = await this.houseL.confirm(); this.ui.houseMoveDone(r); return; }
    if (t.k === "boatOn") return this.lakeL.board(t.dock);
    if (t.k === "boatOff") return this.lakeL.leave(t.dock);
    if (t.k.startsWith("r_")) return this.ranch.act(t);
    if (["guest", "snowroll", "rush", "mail", "seek"].includes(t.k)) return this.winter.act(t);
    if (t.k === "board") return this.ui.openBoard();
    if (t.k === "rideBusy") return;
    if (["isle", "isleSign", "ride", "tower"].includes(t.k)) return this.isle.act(t);
    if (t.k === "treasure") return this.events.open(t.i);
    if (t.k === "bloom") { this.busy = true; try { await this.d12.pickBloom(t.b); } finally { this.busy = false; } return; }
    if (t.k === "fishAim") { this.ui.toast("찌가 물에 닿게 배 방향을 돌려요 🎣"); return; }
    const needNet = ["drop", "pick", "tree", "rock", "fish", "bench", "gather", "camp", "bug"].includes(t.k);
    if (needNet && !isConnected()) { this.ui.toast("인터넷 연결을 기다리는 중이에요"); return; }
    if (t.k === "door") return this.enterHouse(t.h.mid);
    if (t.k === "exit") { if (this.room === "living") return this.leaveHouse(); this.goRoom(this.data.rooms[this.room].back.room, this.data.rooms[this.room].back); return this.sendPosNow().catch(() => {}); }
    if (t.k === "link") { this.goRoom(t.to); return this.sendPosNow().catch(() => {}); }
    if (t.k === "bench") return this.ui.openCraft();
    if (t.k === "camp") return this.ui.openCamp();
    if (t.k === "stove") return this.ui.openCook("stove");
    if (t.k === "wardrobe" || t.k === "mirror") return this.ui.openCloset(false);
    if (t.k === "bug") return this.bugs.catchIt(t.o);
    if (t.k === "fish") { this.fishing = { st: "wait", water: t.water, bx: t.fx + 0.5, by: t.fy + 0.5, until: performance.now() + 2000 + Math.random() * 4500 }; return; }
    this.busy = true;
    try {
      if (t.k === "tree") await this.shakeTrees(t);
      else if (t.k === "rock") await this.knockRocks(t);
      else await this.pickAll(t);   // drop·gather·pick: 둘레 것까지 한꺼번에
    } finally { this.busy = false; }
  }
  // v14: 모든 줍기는 takeMany(자리는 따로, 가방은 한 번)를 지난다
  async gain(zone, pid, item, qty, takenMsg) {
    const r = await this.take([{ kind: "c", zone, id: pid, item, qty }]);
    if (!r.got.length) { if (r.wait) this.ui.toast(LATE); else this.ui.toast(r.first ? "앗, 가족이 먼저 가져갔어요" : (takenMsg || "지금은 가져갈 수 없어요")); return false; }
    if (qty > 0) { sfx("pick"); this.ui.toast(this.gotText(r.got)); }
    return true;
  }
  async take(list) { this.ui.busy(true); try { return await S.takeMany(list); } finally { this.ui.busy(false); } }
  gotText(got) {
    const t = tally(got), names = t.slice(0, 4).map(([id, n]) => { const it = this.data.items[id]; return `${it.icon} ${it.name}${n > 1 ? " ×" + n : ""}`; }).join(" · ");
    return names + (t.length > 4 ? ` 외 ${t.length - 4}가지` : "") + "\n가방에 넣었어요";
  }
  // 둘레의 바닥 물건(떨어진 열매·벌집·조개·채집물). 고른 순간의 30분 회차 키 그대로
  groundItems() {
    const drop = this.fruitDrops().map(o => ({ ...o, kind: o.honey ? "c" : "g", qty: 1 }));
    const shell = this.nearObjects(4).filter(o => o.k === "shell" && !W.isTaken(o.zone, o.id) && !this.world.inHouse(o.x, o.y)).map(o => ({ kind: "c", zone: o.zone, id: o.id, x: o.x, y: o.y, item: "shell", qty: 1 }));
    const key = this.supplyKey, m = this.me;
    const sup = this.supply().filter(o => Math.abs(o.x - m.x) < 5 && Math.abs(o.y - m.y) < 5 && !W.isGTaken(o.zone, o.id) && !this.world.inHouse(o.x, o.y)).map(o => ({ kind: "g", key, zone: o.zone, id: o.id, x: o.x, y: o.y, item: o.item, qty: 1 }));
    return [...drop, ...shell, ...sup];
  }
  treeHas(o) { return !W.isTaken(o.zone, `${o.id}_b_${state.mid}`) || (this.fruitSet.has(o.id) && !W.isGTaken(o.zone, o.id)) || (this.bugs.isHoneyTree(o.id, W.today()) && !W.isTaken(o.zone, o.id)); }
  // 버튼 한 번에 함께 할 것들(맨 앞이 버튼이 가리킨 것)
  sweepOf(t) {
    const walk = (x, y) => this.world.walkable(x, y);
    if (SWEEP_K.has(t.k)) {
      const all = this.groundItems(), first = all.find(o => o.id === t.o.id && o.zone === t.o.zone);
      return first ? sweepList(first, all, this.me, walk, SWEEP.ground) : [];
    }
    const tree = t.k === "tree", more = this.nearObjects(4).filter(o => tree ? o.k === "tree" && this.treeHas(o) : (o.k === "rock" || o.k === "stone") && !W.isTaken(o.zone, `${o.id}_s_${state.mid}`));
    return sweepList(t.o, more, this.me, walk, SWEEP.solid);
  }
  async pickAll(t) {
    const list = this.sweepOf(t); if (!list.length) return;
    if (list.some(o => o.key && o.key !== W.gnow())) { this.ui.toast("🌱 새로 났어요! 다시 둘러봐요"); return; }
    this.gotMany(list, await this.take(list));
  }
  gotMany(list, r, none) {
    if (r.got.length) { sfx("pick"); this.star.fly(list.filter(o => r.got.some(c => c.id.endsWith(`_${o.zone}_${o.id}`)))); bump("pick", r.got.reduce((a, c) => a + c.qty, 0)); this.ui.toast(this.gotText(r.got)); return; }
    this.ui.toast(r.wait ? LATE : r.first ? "앗, 가족이 먼저 가져갔어요" : r.fresh ? "🌱 새로 났어요! 다시 둘러봐요" : none || "지금은 가져갈 수 없어요");
  }
  async knockRocks(t) {
    const list = this.sweepOf(t).map(o => ({ kind: "c", zone: o.zone, id: `${o.id}_s_${state.mid}`, x: o.x, y: o.y, item: "stone", qty: 1 }));
    this.gotMany(list, await this.take(list), "오늘은 이 돌에서 더 안 나와요");
  }
  async shakeTrees(t) {
    const list = this.sweepOf(t); for (const o of list) o.shake = 14; sfx("shake");
    this.supply(); const key = this.supplyKey;
    // 나뭇가지: 사람마다 나무마다 하루 1번 → 가방으로
    const br = list.filter(o => !W.isTaken(o.zone, `${o.id}_b_${state.mid}`)).map(o => ({ kind: "c", zone: o.zone, id: `${o.id}_b_${state.mid}`, x: o.x, y: o.y, item: "branch", qty: 1 }));
    const r = br.length ? await this.take(br) : { got: [], first: 0, wait: 0 };
    // 열매(30분)·벌집(하루): 흔들었다는 표시만 남기고 바닥에 떨어짐 → 가족 누구나 줍기. 가방 지급이 아니므로 따로 처리
    const fruits = list.filter(o => this.fruitSet.has(o.id) && !W.isGTaken(o.zone, o.id)), bees = list.filter(o => this.bugs.isHoneyTree(o.id, W.today()) && !W.isTaken(o.zone, o.id));
    const fr = await Promise.all(fruits.map(o => W.claimGather({ key, zone: o.zone, id: o.id }, this.fruitOf(o), 0).catch(() => ({ ok: false }))));
    const hr = await Promise.all(bees.map(o => W.claim(o.zone, o.id, "honeycomb", 0).catch(() => ({ ok: false }))));
    for (const x of fr) if (x.ok) W.dropMine(x.claim.id);
    const say = [];
    if (r.got.length) { sfx("pick"); this.star.fly(br); bump("pick", r.got.length); say.push(this.gotText(r.got).replace("\n", " ")); } else if (r.wait) say.push(LATE);
    if (fr.some(x => x.ok)) { const id = this.fruitOf(fruits[fr.findIndex(x => x.ok)]); say.push(`${this.data.items[id].icon} 열매가 떨어졌어요!`); }
    if (hr.some(x => x.ok)) say.push("🍯 벌집이 떨어졌어요!");
    this.ui.toast(say.length ? say.join("\n") : "지금은 이 나무에서 더 안 떨어져요");
  }
  fruitOf(o) { return (parseInt(o.id.slice(1), 10) || 0) % 3 === 0 ? "orange" : "apple"; }
  // 이번 30분 회차에 흔들린 나무 둘레의 열매(주운 것 빼고). ID는 나무ID_f0, 기록은 나무의 구역에.
  fruitDrops() {
    const out = [], mx = Math.floor(this.me.x), my = Math.floor(this.me.y), key = (this.supply(), this.supplyKey), n = this.data.gathering.fruitPerTree || 1;
    for (let y = my - 4; y <= my + 4; y++) for (let x = mx - 4; x <= mx + 4; x++) {
      const o = this.world.objAt.get(x + "," + y);
      if (!o || o.k !== "tree" || !this.fruitSet.has(o.id) || !W.isGTaken(o.zone, o.id)) continue;
      // 떨어지는 칸은 지도 고정 데이터로(집을 옮겨도 모든 폰이 같은 자리), 집에 가린 것만 숨김
      treeDropSpots(this.world.map, o, n, this.fixed).forEach((s, i) => { const id = `${o.id}_f${i}`; if (!W.isGTaken(o.zone, id) && !this.world.inHouse(s.x, s.y)) out.push({ id, key, zone: o.zone, x: s.x, y: s.y, item: this.fruitOf(o) }); });
    }
    return out.concat(this.bugs.honeyDrops(W.today(), mx, my).map(h => ({ ...h, honey: true })));
  }
  fishPress() {
    const f = this.fishing, now = performance.now();
    if (f.st === "wait") { this.fishing = null; this.ui.toast("너무 빨랐어요. 찌가 쏙 들어갈 때 눌러요"); return; }
    if (f.st !== "bite") return;
    const win = FISH_WINDOW[state.mid] || FISH_WINDOW.default;
    const res = judge(Math.round(f.biteAt), Math.round(now), win);
    this.fishing = null;
    if (res !== "hit") { this.ui.toast("앗, 놓쳤어요!"); return; }
    const fish = pickFish(this.data.fish, f.water, Math.random);
    this.ui.busy(true);
    P.addFish(fish, Date.now()).then(r => {
      this.ui.busy(false);
      if (!r.ok) { this.ui.toast("저장이 안 됐어요. 연결을 확인해 주세요"); return; }
      sfx("bank"); this.ui.fishCaught(fish, r.first); bump("fish");
    }).catch(() => { this.ui.busy(false); this.ui.toast("저장이 안 됐어요"); });
  }

  // ---------- 집 ----------
  enterHouse(mid) {
    this.mode = "house"; this.houseMid = mid; this.islandPos = { x: this.me.x, y: this.me.y };
    this.goRoom("living");
    if (this.houseUnsub) this.houseUnsub();
    if (mid === state.mid) { this.housePlayer = state.player; this.houseUnsub = null; }
    else { this.housePlayer = null; this.houseUnsub = P.watchPlayer(mid, p => { this.housePlayer = p; }); }
    W.enterPlace("house_" + mid); EM.enterEmotePlace("house_" + mid);
    this.ui.inHouse(mid === state.mid, nameOf(mid));
  }
  goRoom(id, at) {
    const room = this.data.rooms[id]; this.room = id; this.fitTS(); W.setRoom(id);
    if (at) { this.me.x = at.x + 0.5; this.me.y = at.y + 1.5; this.me.dir = 0; }
    else { const [dx, dy] = room.door[0]; this.me.x = dx + 0.5; this.me.y = dy - 0.5; this.me.dir = 3; }
    if (this.deco) this.ui.decoRefresh();
  }
  leaveHouse() {
    if (this.houseUnsub) this.houseUnsub(); this.houseUnsub = null;
    this.mode = "island"; this.deco = null; this.ui.decoClose(); this.fitTS(); W.setRoom(null);
    // 그사이 집이 옮겨졌을 수 있으니 지금 집의 문 앞으로
    const hs = this.world.houseOf(this.houseMid);
    if (hs) { this.me.x = hs.door.x + 0.5; this.me.y = hs.door.y + 1.5; } else { this.me.x = this.islandPos.x; this.me.y = this.islandPos.y + 0.4; }
    this.me.dir = 0;
    W.enterPlace("island"); EM.enterEmotePlace("island"); this.ui.inHouse(false, null, true);
  }
  // v12 대회 구경: 그 가족 집의 그 방으로 바로(나가면 그 집 문 앞)
  visitRoom(mid, roomId) {
    if (this.lakeL.boating) { this.ui.toast("배에서 내린 뒤에 가요"); return; }
    if (this.deco) this.ui.decoClose();
    if (this.mode === "house") this.leaveHouse();
    this.enterHouse(mid);
    if (roomId !== "living" && this.data.rooms[roomId]) this.goRoom(roomId);
    this.sendPosNow().catch(() => {});
  }
  // 꾸미기 창(index.html #pDeco: 너비 min(46vw,340px), 오른쪽 12px)이 차지하는 폭
  decoReserve() { return Math.min(this.W * 0.46, 340) + 24; }
  // 방 원점(화면 좌표). 방이 화면보다 크면 나를 가운데 두고 방 가장자리에서 멈춤 — 그리기·꾸미기 탭 모두 이것만 씀
  houseOrigin() {
    const room = this.data.rooms[this.room], TS = this.TS, left = this.deco ? this.W - this.decoReserve() : this.W;
    const rw = room.w * TS, rh = room.h * TS, top = TS * 0.75;   // 위쪽은 방 이름 자리
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const ox = rw <= left ? (left - rw) / 2 : clamp(left / 2 - this.me.x * TS, left - rw, 0);
    const oy = rh <= this.H - top ? (this.H - rh) / 2 + TS * 0.3 : clamp(this.H / 2 - this.me.y * TS, this.H - rh, top);
    return { ox, oy };
  }
  // 가구(type, 놓을 자리·방향)가 내 캐릭터 칸을 덮는지
  coversMe(type, x, y, rot) {
    const d = this.data.furniture[type]; if (!d) return false;
    const [w, h] = (rot || 0) % 2 ? [d.h, d.w] : [d.w, d.h], mx = Math.floor(this.me.x), my = Math.floor(this.me.y);
    return mx >= x && mx < x + w && my >= y && my < y + h;
  }

  // 꾸미기: 고른 가구를 바닥에 놓기 / 놓인 가구 누르기 → 선택
  startDeco() { if (this.mode === "house" && this.houseMid === state.mid) { this.deco = { sel: null }; this.fitTS(); return true; } return false; }
  startYardDeco() { if (this.mode === "island" && this.d12.nearMyYard() && !this.lakeL.boating) { this.deco = { sel: null, yard: true }; return true; } return false; }
  stopDeco() { this.deco = null; this.fitTS(); }
  decoSelect(furnId) { if (this.deco) this.deco.sel = furnId; }
  async decoTap(sx, sy) {
    if (this.deco.yard) return this.d12.yardTap(sx, sy);   // v12 마당
    const { ox, oy } = this.houseOrigin(), tx = Math.floor((sx - ox) / this.TS), ty = Math.floor((sy - oy) / this.TS);
    const p = state.player, room = this.data.rooms[this.room];
    // v12: 겹친 층은 소품 > 바닥 가구 > 벽걸이 > 러그 순서로 고름
    const ORDER = { top: 0, floor: 1, wall: 2, rug: 3 };
    const hit = Object.entries(p.furn).filter(([, f]) => {
      if (f.state !== "placed" || f.room !== this.room) return false;
      const d = this.data.furniture[f.type]; if (!d) return false;
      const [w, h] = (f.rot || 0) % 2 ? [d.h, d.w] : [d.w, d.h];
      return tx >= f.x && tx < f.x + w && ty >= f.y && ty < f.y + h;
    }).sort((a, b) => (ORDER[layerOf(this.data.furniture, a[1].type)] ?? 9) - (ORDER[layerOf(this.data.furniture, b[1].type)] ?? 9))[0];
    if (hit && !this.deco.sel) { this.ui.decoPicked(hit[0]); return; }
    if (!this.deco.sel) return;
    const f = p.furn[this.deco.sel];
    if (layerOf(this.data.furniture, f.type) === "floor" && this.coversMe(f.type, tx, ty, f.rot || 0)) { this.ui.toast("캐릭터가 서 있는 자리예요"); return; }
    const chk = canPlace(room, this.data.furniture, p, this.deco.sel, tx, ty, f.rot || 0);
    if (!chk.ok) { this.ui.toast("여기엔 놓을 수 없어요 (" + chk.reason + ")"); return; }
    const deco = this.deco, roomId = this.room, selId = deco.sel;   // 저장하는 사이 꾸미기를 끄거나 방을 옮기거나 다른 가구를 골라도 엉뚱한 선택을 지우지 않게
    this.ui.busy(true);
    const r = await P.placeFurniture(room, this.data.furniture, deco.sel, tx, ty, f.rot || 0).catch(() => ({ ok: false }));
    this.ui.busy(false);
    if (!r.ok) { this.ui.toast("놓지 못했어요 (" + (r.reason || "저장 실패") + ")"); return; }
    if (this.deco !== deco || this.room !== roomId || deco.sel !== selId) return;
    deco.sel = null; this.ui.decoRefresh();
  }

  // ---------- 반복 ----------
  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    let mx = 0, my = 0;
    if (this.joy) { const d = Math.hypot(this.joy.dx, this.joy.dy); if (d > 8) { const s = Math.max(d, 45); mx = this.joy.dx / s; my = this.joy.dy / s; } }
    if (this.keys.ArrowLeft) mx = -1; if (this.keys.ArrowRight) mx = 1; if (this.keys.ArrowUp) my = -1; if (this.keys.ArrowDown) my = 1;
    if (this.fishing || this.rushOn || this.deco || state.kicked || this.ui.modalOpen() || this.camp.roast || (this.isle && this.isle.busy())) mx = my = 0;
    if (this.fishing) {
      if (this.fishing.st === "wait" && now > this.fishing.until) { this.fishing.st = "bite"; this.fishing.biteAt = now; this.ui.bite(); }
      else if (this.fishing.st === "bite" && now - this.fishing.biteAt > (FISH_WINDOW[state.mid] || FISH_WINDOW.default) + 150) { this.fishing = null; this.ui.toast("앗, 놓쳤어요. 쏙! 할 때 눌러요"); }
    }
    this.me.moving = !!(mx || my);
    if (mx || my) {
      if (this.lakeL.boating) this.lakeL.move(mx, my, dt);
      else { const sp = (this.sneak ? 2.1 : 4.2) * dt; this.move(mx * sp, my * sp); this.me.walk += dt / 1.2; }
      this.me.dir = Math.abs(mx) > Math.abs(my) ? (mx < 0 ? 1 : 2) : (my < 0 ? 3 : 0);
    }
    // 연결이 끊겼다 다시 붙으면 배에서 내려 나루터에서 다시 시작(물 위 좌표가 남지 않게)
    const conn = isConnected(); if (conn && this.wasConn === false) { this.lakeL.reset(); this.sendPosNow().catch(() => {}); } this.wasConn = conn;
    this.isle.tick(); this.winter.tick(dt); this.star.tick(dt);
    W.sendPos(this.me.x, this.me.y, this.me.dir, false, this.camp.heartbeatMs(), this.posMode())?.catch(() => {});
    this.houseL.update(); this.camp.tick(); this.events.tick(); this.bugs.tick(dt);
    this.ranch.tick(dt, [{ mid: state.mid, x: this.me.x, y: this.me.y, dir: this.me.dir, boat: this.lakeL.boating },
      ...[...W.othersHere().values()].map(o => ({ mid: o.m, x: o.x, y: o.y, dir: typeof o.d === "number" ? o.d : 0, boat: o.mode === "boat" }))]);
    if (this.mode === "island") {
      const z = zoneOf(Math.floor(this.me.x), Math.floor(this.me.y));
      // 구역이 바뀌거나 오전 5시가 지나 회차가 바뀌면 다시 구독
      if (z !== this.lastZone || (now - (this.lastRoundCheck || 0) > 5000 && (this.lastRoundCheck = now) && (W.today() !== W.watchedRound() || W.gnow() !== W.watchedGKey()))) { this.lastZone = z; W.watchAround(Math.floor(this.me.x), Math.floor(this.me.y)); }
    }
    for (const o of W.othersHere().values()) {
      const dx = o.tx - o.x, dy = o.ty - o.y, d = Math.hypot(dx, dy);
      o.moving = d > 0.03;
      if (d > 6) { o.x = o.tx; o.y = o.ty; } else if (d > 0.01) { const k = Math.min(1, dt * 8); o.x += dx * k; o.y += dy * k; o.walk += dt / 1.2; }
    }
    if (this.rushOn) { requestAnimationFrame(t2 => this.loop(t2)); return; }   // v13 낚시 대회 화면이 덮고 있음(위치 보내기는 위에서 계속)
    if (this.mode === "island") { this.drawIsland(now, dt); this.drawMini(); } else this.drawHouse();
    this.camp.drawOverlay(this.g, dt);
    this.events.drawOverlay(this.g);
    if (this.mode === "island") this.isle.drawOverlay(this.g);
    this.drawJoy();
    const t = this.fishing ? { label: this.fishing.st === "bite" ? "지금!" : "기다려요" } : this.target();
    // v14: 함께 주울 개수를 버튼에(0.2초마다 다시 셈)
    let label = t ? t.label : null;
    if (t && t.o && !this.busy && (SWEEP_K.has(t.k) || t.k === "tree" || t.k === "rock")) { const id = t.k + t.o.id; if (!this._sw || this._sw.id !== id || now - this._sw.at > 200) this._sw = { id, at: now, n: this.sweepOf(t).length }; if (this._sw.n > 1) label += ` ×${this._sw.n}`; }
    this.ui.setAction(label);
    // 행동 버튼이 이미 '요리하기'(조리대 앞)면 따로 띄우지 않음
    this.ui.setCook(this.camp.roast || this.fishing || this.deco || (t && t.k === "stove") ? null : this.cookSpot());
    requestAnimationFrame(t2 => this.loop(t2));
  }

  posMode() { return this.mode === "island" && this.lakeL && this.lakeL.boating ? "boat" : "walk"; }   // 집 안은 늘 걷기(규칙: 집에서 배 금지)
  sendPosNow() { return W.sendPos(this.me.x, this.me.y, this.me.dir, true, this.camp.heartbeatMs(), this.posMode()) || Promise.resolve(); }
  othersHereList() { return [...W.othersHere().values()]; }

  // 감정: 내 것은 내 세션 기록, 다른 가족은 그 사람의 현재 세션 기록만
  // w = 그 사람의 위치 {x, y, boat}: 표현을 시작한 뒤 0.3칸 넘게 움직였으면 앉기·동작·춤은 끝(표정은 계속), 배 위면 표정만
  emoteOf(mid, w) {
    if (mid === state.mid && this.fishing) return { kind: "fishing", p: 0, t: performance.now() / 1000, dir: this.me.dir, bite: this.fishing.st === "bite" };
    const cur = mid === state.mid ? state.ses : state.members[mid] && state.members[mid].ses;
    const e = cur && EM.emotesHere()[cur];
    if (!e || e.m !== mid) return null;
    if (!this.emoStart) this.emoStart = new Map();
    let st = this.emoStart.get(e.id);
    if (!st && w) { st = { x: w.x, y: w.y }; this.emoStart.set(e.id, st); if (this.emoStart.size > 40) this.emoStart.delete(this.emoStart.keys().next().value); }
    // 한 번 0.3칸 넘게 움직였거나 배에 탔으면 끝난 것으로 기억(제자리로 돌아오거나 내려도 다시 시작하지 않음)
    if (st && w && !st.done && (w.boat || Math.hypot(w.x - st.x, w.y - st.y) > 0.3)) st.done = true;
    const a = emoteActive(e, serverNow(), { movedSince: !!(st && st.done), boat: !!(w && w.boat) });
    return a ? { kind: a.kind, p: a.p, t: a.t / 1000 } : null;
  }
  scarfOf(mid) { return winterOn() && this.mode === "island" ? (familyOf(mid) || FAMILY[0]).color : null; }
  drawRushMe(g, x, y, s, bite, t) { drawPixelPerson(g, appearanceOf(state.members[state.mid] && state.members[state.mid].appearance, state.mid), this.data.appearance, x, y, s, 2, 0, false, { kind: "fishing", p: 0, t, dir: 2, bite }, winterOn() ? familyOf(state.mid).color : null); }
  drawPerson(mid, x, y, dir, walk, moving, w) {
    const g = this.g, TS = this.TS, f = familyOf(mid) || FAMILY[0], name = nameOf(mid);
    const look = appearanceOf(state.members[mid] && state.members[mid].appearance, mid);
    const s = TS * 1.6;
    const sway = this.mode === "island" ? this.camp.swayOf(mid, (x + this.camX) / TS, (y + this.camY) / TS) : 0;
    if (sway) { g.save(); g.translate(x, y + TS * 0.25); g.rotate(sway); g.translate(-x, -(y + TS * 0.25)); }
    const { headTop } = drawPixelPerson(g, look, this.data.appearance, x, y + TS * 0.25, s, dir, walk, moving, this.emoteOf(mid, w), this.scarfOf(mid));
    if (sway) g.restore();
    const hat = this.events && this.events.hatOn(mid) ? this.events.drawHat(g, x, headTop, TS, mid) : 0;   // v10 생일 고깔모자
    if (mid === state.mid && this.mode === "island" && this.winter.byGuest()) return;   // v13 손님 얼굴을 내 이름표가 가리지 않게
    g.font = `${Math.round(TS * 0.36)}px Jua, sans-serif`; g.textAlign = "center";
    const tw = g.measureText(name).width + 10, ty = headTop - TS * 0.12 - hat * 0.8;
    g.fillStyle = "rgba(255,253,246,.92)"; g.beginPath(); g.roundRect(x - tw / 2, ty - TS * 0.42, tw, TS * 0.42, 8); g.fill();
    g.fillStyle = f.color; g.fillText(name, x, ty - TS * 0.1);
  }

  drawMini() {
    const g = this.g, M = this.MM;
    g.fillStyle = "rgba(255,253,246,.92)"; g.strokeStyle = "#2f5d3a"; g.lineWidth = 3;
    g.beginPath(); g.roundRect(M.x - 3, M.y - 3, M.w + 6, M.h + 6, 12); g.fill(); g.stroke();
    const marks = mapMarkers(W.allPresence(), state.members, this.world.houses, state.mid, serverNow());
    drawMap(g, this.mapBase, this.world, M.x, M.y, M.w, M.h, marks, { x: this.me.x, y: this.me.y }, state.mid, m => familyOf(m).color, nameOf, false, { camp: this.data.campfire });
    this.events.drawMapHints(g, M.x, M.y, M.w, M.h, false);
  }
  // 큰 지도 글자: 도움말 글자(data/help.json mapLabels) — v3 때 '숲' 글자 중 v4 호수에 잠긴 것만 뺌
  mapLabels() {
    if (this._labels) return this._labels;
    const water = (x, y) => !!WATER[this.world.tile(Math.round(x), Math.round(y))];
    // 지도가 작아 글자가 겹치면 뒤에 놓인 것이 빠지므로 v4 장소(호수·목장·밭)를 먼저, 나루터 글자는 뺌(그림으로 보임)
    const first = l => /호수|목장/.test(l.text) ? 0 : /밭/.test(l.text) ? 1 : 2;
    return (this._labels = (this.data.help.mapLabels || []).filter(l => !(l.text.includes("숲") && water(l.x, l.y)) && !l.text.includes("나루터")).sort((a, b) => first(a) - first(b)));
  }
  drawBigMap(cv) {
    const g = cv.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#4aa9c9"; g.fillRect(0, 0, w, h);
    const marks = mapMarkers(W.allPresence(), state.members, this.world.houses, state.mid, serverNow());
    let me = { x: this.me.x, y: this.me.y };
    if (this.mode === "house") { const hs = this.world.houseOf(this.houseMid); me = { x: hs.door.x + 0.5, y: hs.door.y + 0.5 }; }
    drawMap(g, this.mapBase, this.world, 6, 6, w - 12, h - 12, marks, me, state.mid, m => familyOf(m).color, nameOf, true, { camp: this.data.campfire, labels: this.mapLabels() });
    this.events.drawMapHints(g, 6, 6, w - 12, h - 12, true);
  }

  drawIsland(now, dt = 0) {
    const g = this.g, TS = this.TS, S = TS / 16, m = this.me, round = W.today();
    const camX = m.x * TS - this.W / 2 + (this.deco && this.deco.yard ? this.decoReserve() / 2 : 0), camY = m.y * TS - this.H / 2;
    this.camX = camX; this.camY = camY;
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#4aa9c9"; g.fillRect(0, 0, this.W, this.H);
    const sx = camX / S, sy = camY / S, sw = this.W / S, sh = this.H / S;
    g.drawImage(this.ground, sx, sy, sw, sh, 0, 0, this.W, this.H);
    const x0 = Math.floor(camX / TS) - 2, y0 = Math.floor(camY / TS) - 2, x1 = x0 + Math.ceil(this.W / TS) + 4, y1 = y0 + Math.ceil(this.H / TS) + 4;
    const list = [];
    this.houseL.addHouses(list, g, TS, camX, camY, x0, y0, x1, y1);
    this.camp.addToList(list, g, TS, camX, camY, x0, y0, x1, y1, dt, now / 1000);
    this.bugs.addToList(list, g, TS, camX, camY, x0, y0, x1, y1);
    this.lakeL.addGround(list, g, TS, camX, camY, x0, y0, x1, y1);
    this.ranch.addToList(list, g, TS, camX, camY, x0, y0, x1, y1, now / 1000);
    this.ranch.addPets(list, g, TS, -camX, -camY, now / 1000);
    this.board.addToList(list, g, TS, camX, camY, x0, y0, x1, y1);
    this.isle.addToList(list, g, TS, camX, camY, x0, y0, x1, y1);
    this.events.addToList(list, g, TS, camX, camY, x0, y0, x1, y1, now / 1000);
    this.d12.addToList(list, g, TS, camX, camY, x0, y0, x1, y1, now / 1000);
    this.winter.addToList(list, g, TS, camX, camY, now / 1000);
    this.star.addToList(list, g, TS, camX, camY, now / 1000);
    const snow = winterOn();
    for (let y = Math.max(0, y0); y < y1 + 1; y++) for (let x = Math.max(0, x0); x < x1; x++) {
      const o = this.world.objAt.get(x + "," + y); if (!o) continue;
      const px = x * TS - camX, py = y * TS - camY;
      if (o.k === "tree") list.push({ y: y + 0.95, f: () => {
        const s = o.shake ? Math.sin(o.shake-- * 1.4) * TS * 0.06 : 0;
        if (snow) drawWinterTree(g, o, px, py, TS, s); else g.drawImage(SPR.tree, px + s, py - TS * 0.5, TS, TS * 1.5);
        if (!W.isTaken(o.zone, `${o.id}_b_${state.mid}`)) g.drawImage(TWIG_SPR, px + TS * 0.45, py + TS * 0.35, TS * 0.8, TS * 0.8);   // 오늘 받을 나뭇가지
        if (this.fruitSet.has(o.id) && !W.isGTaken(o.zone, o.id)) g.drawImage((parseInt(o.id.slice(1), 10) || 0) % 3 === 0 ? SPR.fruitOrange : SPR.fruitApple, px + s - (snow ? TS * 0.3 : 0), py - TS * (snow ? 1 : 0.5), TS * (snow ? 1.6 : 1), TS * (snow ? 2 : 1.5));
      } });
      else if (o.k === "rock" || o.k === "stone") list.push({ y: y + 0.5, f: () => g.drawImage(snow ? WART.rock : SPR.rock, px, py, TS, TS) });
      else if (o.k === "shell" && !W.isTaken(o.zone, o.id)) list.push({ y: y + 0.3, f: () => g.drawImage(SPR.shell, px, py, TS, TS) });
    }
    for (const o of this.supply()) if (o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1 && !W.isGTaken(o.zone, o.id) && !this.world.inHouse(o.x, o.y)) {
      if (o.item === "egg") { list.push({ y: o.y + 0.35, f: () => this.ranch.drawEggItem(g, o.x * TS - camX, o.y * TS - camY, TS) }); continue; }
      const img = o.item === "weed" ? SPR.weed : o.item.startsWith("flower_") ? (SPR.flower[o.item.slice(7)] || SPR.flower.red) : (FORAGE_SPR[o.item] || FORAGE_SPR.mushroom_red);
      list.push({ y: o.y + 0.3, f: () => g.drawImage(img, o.x * TS - camX, o.y * TS - camY, TS, TS) });
    }
    for (const d of this.fruitDrops())
      list.push({ y: d.y + 0.4, f: () => { g.imageSmoothingEnabled = d.item === "honeycomb" && !OBJ_ART; g.drawImage(DROP_SPR[d.item] || DROP_SPR.apple, d.x * TS - camX, d.y * TS - camY, TS, TS); g.imageSmoothingEnabled = false; } });
    const t = now / 1000;
    for (const o of W.othersHere().values()) list.push({ y: o.y, f: () => { if (o.mode === "boat") this.lakeL.drawBoatShape(g, o.x * TS - camX, o.y * TS - camY, TS, o.d || 0, t); this.drawPerson(o.m, o.x * TS - camX, o.y * TS - camY, o.d || 0, o.walk, o.moving && o.mode !== "boat", { x: o.tx, y: o.ty, boat: o.mode === "boat" }); } });
    list.push({ y: m.y, f: () => { if (this.lakeL.boating) this.lakeL.drawBoatShape(g, m.x * TS - camX, m.y * TS - camY, TS, m.dir, t); this.drawPerson(state.mid, m.x * TS - camX, m.y * TS - camY, m.dir, m.walk, m.moving && !this.lakeL.boating, { x: m.x, y: m.y, boat: this.lakeL.boating }); } });
    list.sort((a, b) => a.y - b.y).forEach(i => i.f());
    if (this.fishing) {
      const bx = this.fishing.bx * TS - camX, by = this.fishing.by * TS - camY, bite = this.fishing.st === "bite";
      // 낚싯대: 손 → 대 끝(물 쪽으로 들어 올림), 물면 대가 휘고 줄이 팽팽
      const s = TS * 1.6, fx = m.x * TS - camX, fy = m.y * TS - camY + TS * 0.25, d = m.dir;
      const hx = fx + (d === 2 ? s * .27 : d === 1 ? -s * .27 : d === 3 ? s * .22 : 0), hy = fy - s * (d === 0 ? .26 : .34);
      const vx = bx - hx, vy = by - hy, L = Math.hypot(vx, vy) || 1, wob = Math.sin(now / 420) * TS * 0.04;
      const tx = hx + vx / L * TS * 1.05, ty = hy + vy / L * TS * 0.55 - TS * (bite ? 0.25 : 0.7) + wob;
      g.lineCap = "round";
      g.strokeStyle = "#6e4325"; g.lineWidth = Math.max(2, TS * 0.07); g.beginPath(); g.moveTo(hx, hy);
      g.quadraticCurveTo(hx + (tx - hx) * 0.6, hy + (ty - hy) * 0.6 - TS * (bite ? 0.35 : 0.08), tx, ty); g.stroke();
      g.strokeStyle = "#c58b55"; g.lineWidth = Math.max(1, TS * 0.03); g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + (tx - hx) * 0.25, hy + (ty - hy) * 0.25); g.stroke();   // 손잡이
      const dip = bite ? TS * 0.15 : Math.sin(now / 300) * 2;
      g.strokeStyle = "rgba(240,240,240,.85)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(tx, ty);
      if (bite) g.lineTo(bx, by + dip); else g.quadraticCurveTo((tx + bx) / 2, Math.max(ty, by) + TS * 0.25, bx, by + dip);
      g.stroke();
      g.fillStyle = "#e8493c"; g.beginPath(); g.arc(bx, by + dip, TS * 0.12, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(bx, by + dip - TS * 0.06, TS * 0.07, Math.PI, 0); g.fill();
      if (bite) { g.font = `${Math.round(TS * 0.7)}px Jua, sans-serif`; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "#24352a"; g.strokeText("쏙! 지금!", bx, by - TS * 0.5); g.fillStyle = "#fff"; g.fillText("쏙! 지금!", bx, by - TS * 0.5); }
    }
    const hr = new Date().getHours() + new Date().getMinutes() / 60;
    const dark = hr < 5 || hr >= 20 ? 0.25 : hr < 6.5 || hr >= 18.5 ? 0.12 : 0;
    if (dark) { g.fillStyle = `rgba(20,30,70,${dark})`; g.fillRect(0, 0, this.W, this.H); }
    // v4: 캠프에 가족 2명 이상 + 나도 그 안이면 시간과 상관없이 저녁 하늘
    this.winter.drawGlow(g, TS, camX, camY, dark, now / 1000);
    this.star.drawGlow(g, TS, camX, camY, dark, now / 1000);
    this.d12.drawIslandLights(g, TS, camX, camY);
    this.lakeL.drawEvening(g, this.W, this.H, this.camp.eveningOn(), dt, now / 1000);
    if (!this.deco) this.winter.drawSky(g, this.W, this.H, camX, camY, dt);
    this.star.drawTop(g, TS, camX, camY);
  }

  drawHouse() {
    const g = this.g, TS = this.TS, room = this.data.rooms[this.room], { ox, oy } = this.houseOrigin();
    const color = familyOf(this.houseMid).color, up = room.floor === 2;
    const hp = this.housePlayer, style = hp ? this.d12.styleOf(hp, this.room) : null;   // v12 벽지·바닥
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#3a2d22"; g.fillRect(0, 0, this.W, this.H);
    for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) {
      const sx = ox + x * TS, sy = oy + y * TS;
      const isDoor = room.door.some(([a, b]) => a === x && b === y), isLink = (room.links || []).some(l => l.x === x && l.y === y);
      const link = isLink && room.links.find(l => l.x === x && l.y === y);
      if (link && link.stairs) { drawStairs(g, sx, sy, TS, true); continue; }
      if (isLink) { g.fillStyle = "#6d4c30"; g.fillRect(sx, sy, TS + 1, TS + 1); g.fillStyle = "#a77b4f"; g.fillRect(sx + TS * 0.15, sy + TS * 0.1, TS * 0.7, TS * 0.9); continue; }
      if ((y === 0 || x === 0 || x === room.w - 1 || (y === room.h - 1 && !isDoor)) && hp && this.d12.wallFill(g, sx, sy, TS, x, y, style, up)) {
        if (y === 0 && up && !room.attic && x % 4 === 2 && x < room.w - 1) drawWindow(g, sx, sy, TS);
      } else if (y === 0 || x === 0 || x === room.w - 1 || (y === room.h - 1 && !isDoor)) {
        g.fillStyle = y === 0 ? (up ? "#f4ead6" : "#efe2c6") : (up ? "#dcc9a6" : "#d6c19d"); g.fillRect(sx, sy, TS + 1, TS + 1);
        if (y === 0) { g.fillStyle = color; g.globalAlpha = 0.3; g.fillRect(sx, sy + TS * 0.62, TS + 1, TS * 0.12); g.globalAlpha = 1; }
        if (y === 0 && up && !room.attic && x % 4 === 2 && x < room.w - 1) drawWindow(g, sx, sy, TS);
      } else if (isDoor && room.stairsDown) drawStairs(g, sx, sy, TS, false);
      else if (isDoor) { g.fillStyle = "#2a2018"; g.fillRect(sx, sy, TS + 1, TS + 1); }
      else if (hp && this.d12.floorFill(g, sx, sy, TS, x, y, style)) { /* v12 바닥 */ }
      else { g.fillStyle = up ? ((x + y) % 2 ? "#e0bd8a" : "#e9c897") : ((x + y) % 2 ? "#c99e6e" : "#d4aa79"); g.fillRect(sx, sy, TS + 1, TS + 1); }
    }
    if (room.attic) drawAtticRoof(g, ox, oy, room, TS);
    if (this.deco) { g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1; for (let y = 1; y < room.h - 1; y++) for (let x = 1; x < room.w - 1; x++) g.strokeRect(ox + x * TS, oy + y * TS, TS, TS); }
    const list = [];
    if (this.room === "living") for (const [bx, by] of room.blocked) list.push({ y: by + 1, f: () => g.drawImage(SPR.bench, ox + bx * TS, oy + by * TS, TS, TS) });
    const p = this.housePlayer;
    // v12: 러그는 바닥 바로 위, 벽걸이·소품·바닥 가구는 앞뒤 순서 목록(색칠·전시 포함)
    if (p) for (const fl of this.d12.addHouseItems(list, g, p, this.room, ox, oy, TS, this.deco)) fl();
    for (const o of W.othersHere().values()) list.push({ y: o.y, f: () => this.drawPerson(o.m, ox + o.x * TS, oy + o.y * TS, o.d || 0, o.walk, o.moving, { x: o.tx, y: o.ty, boat: false }) });
    list.push({ y: this.me.y, f: () => this.drawPerson(state.mid, ox + this.me.x * TS, oy + this.me.y * TS, this.me.dir, this.me.walk, this.me.moving, { x: this.me.x, y: this.me.y, boat: false }) });
    this.ranch.addPets(list, g, TS, ox, oy, performance.now() / 1000);
    list.sort((a, b) => a.y - b.y).forEach(i => i.f());
    if (p) this.d12.drawNight(g, p, this.room, ox, oy, TS, this.W, this.H);   // v12 밤엔 어둡고 등 둘레만 밝게
    g.font = `${Math.round(TS * 0.45)}px Jua, sans-serif`; g.textAlign = "center"; g.fillStyle = "#fffdf6";
    const owner = nameOf(this.houseMid);
    const title = `${this.houseMid === state.mid ? "우리 집" : owner + "네 집"} · ${room.name}${this.houseMid === state.mid ? "" : " (구경 중)"}`;
    // 방 이름은 시계와 위 버튼 사이 빈자리 가운데(좁으면 글자를 줄임)
    let cx = this.W / 2, gap = this.W;
    const cl = document.getElementById("clock"), bb = document.getElementById("bBag");
    if (cl && bb) { const a = cl.getBoundingClientRect().right, b = bb.getBoundingClientRect().left; if (b - a > 60) { cx = (a + b) / 2; gap = b - a - 12; } }
    const tw0 = g.measureText(title).width; if (tw0 > gap) g.font = `${Math.floor(TS * 0.45 * gap / tw0)}px Jua, sans-serif`;
    if (oy - TS * 0.35 < TS * 0.6) { const tw = Math.min(tw0, gap) + 20; g.fillStyle = "rgba(42,32,24,.75)"; g.beginPath(); g.roundRect(cx - tw / 2, TS * 0.12, tw, TS * 0.6, 10); g.fill(); g.fillStyle = "#fffdf6"; }
    g.fillText(title, cx, Math.max(oy - TS * 0.35, TS * 0.58));
  }

  drawJoy() {
    if (!this.joy) {
      // 조작 안내: 왼쪽 아래에 흐린 조이스틱 자리
      if (this.deco || this.fishing) return;
      const g = this.g, x = 90, y = this.H - 90;
      g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.arc(x, y, 46, 0, 7); g.fill();
      g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.arc(x, y, 20, 0, 7); g.fill();
      g.font = "14px Jua, sans-serif"; g.textAlign = "center"; g.fillStyle = "rgba(255,255,255,.9)"; g.fillText("누르고 밀면 걸어요", x, y - 56);
      return;
    }
    const g = this.g, j = this.joy;
    g.fillStyle = "rgba(255,255,255,.25)"; g.beginPath(); g.arc(j.ox, j.oy, 46, 0, 7); g.fill();
    const d = Math.min(46, Math.hypot(j.dx, j.dy)), a = Math.atan2(j.dy, j.dx);
    g.fillStyle = "rgba(255,255,255,.65)"; g.beginPath(); g.arc(j.ox + Math.cos(a) * d, j.oy + Math.sin(a) * d, 20, 0, 7); g.fill();
  }
}
