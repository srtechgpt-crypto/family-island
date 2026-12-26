// 버전 14 섬 별 저장: stars/d{일번호}/{mid}/{일} = 서버 시각(만들기만). 완료한 날을 고정해 폰에 먼저 적고, 서버에 있는 것을 확인한 뒤 지운다.
import { db, ref, get, set, onValue, query, orderByKey, startAt, endAt, serverTimestamp, fpath, serverNow, onConnection, isConnected } from "./fb.js";
import { state } from "../state.js";
import { guestDay, gotGift } from "../domain/guest.js";
import { NEED, dayKey, paySeason, totalStars, mine, levelOf, payStars, readNote, queued, enqueue, dequeue } from "../domain/stars.js";
import { decorTx } from "./playerStore.js";

let days = {}, ready = false, un = null, season = null, cfg = null, items = null, memo = null, paying = false, started = false, dead = false;
const sending = new Set(), subs = new Set();
const tell = () => { for (const f of subs) f(); };
export const onStars = f => { subs.add(f); return () => subs.delete(f); };
export const today = () => guestDay(serverNow());
const nKey = () => `familyIsland.star.${state.fid}.${state.mid}`;
function note() { const d = today(); let raw = memo; if (!raw) { try { raw = JSON.parse(localStorage.getItem(nKey())); } catch { /* 처음부터 */ } } return (memo = readNote(raw, d)); }
function save(n) { memo = n; try { localStorage.setItem(nKey(), JSON.stringify(n)); } catch { /* 폰 저장이 막혀 있으면 켜 둔 동안만 */ } }

export const seasonNow = () => season;
export const total = () => totalStars(days, season);
export const level = () => ready && cfg ? levelOf(total(), cfg.steps) : 0;
export const helpers = () => Object.entries(days[dayKey(today())] || {}).filter(([, v]) => v && v.guest).map(([m]) => m);   // 오늘 손님을 도운 가족
export const isReady = () => ready;
// 오늘 할 일: { act: { done, n, need } }. 보내는 중인 별도 받은 것으로 보여 준다
export function todayActs() {
  const d = today(), n = note(), got = mine(days, d, state.mid), out = {};
  for (const a of Object.keys(NEED)) { const done = got.includes(a) || queued(n, d, a); out[a] = { done, need: NEED[a], n: done ? NEED[a] : n[a] || 0 }; }
  return out;
}
export function startStars(winterCfg, allItems) {
  if (started) return; started = true; cfg = winterCfg; items = allItems; watch();
  onConnection(ok => { if (ok) flush(); });
  setInterval(() => { watch(); flush(); }, 20000);
}
function watch() {
  const s = paySeason(today()); if ((s && s.id) === (season && season.id) && !dead) return;
  if (un) un(); un = null; dead = false; season = s; days = {}; ready = false; if (!s) return tell();
  un = onValue(query(ref(db, fpath(state.fid, "stars")), orderByKey(), startAt(dayKey(s.from)), endAt(dayKey(s.to))), v => {
    days = v.val() || {}; ready = true;
    if (gotGift(state.player, today())) earn("guest");   // 선물을 받자마자 꺼졌던 별 되살리기
    tell(); paySteps();
  }, () => { un = null; dead = true; });               // 못 읽으면 20초 뒤 다시
}
// 일을 마쳤을 때. 이미 받았으면 아무 일 없음 → 새로 받으면 true
export function earn(act) {
  const d = today(); if (!season || d > season.to || (ready && mine(days, d, state.mid).includes(act)) || queued(note(), d, act)) return false;
  save(enqueue(note(), d, act)); tell(); for (const f of earned) f(act); flush(); return true;
}
const earned = new Set(); export const onEarn = f => { earned.add(f); return () => earned.delete(f); };
// 여러 번 해야 하는 일(줍기 20·물고기 2)
export function bump(act, by = 1) {
  if (!season || by < 1) return; const n = note(), t = todayActs()[act]; if (t.done) return;
  const v = Math.min(NEED[act], (n[act] || 0) + by); save({ ...n, [act]: v }); if (v >= NEED[act]) earn(act); else tell();
}
export async function flush() {
  if (!state.mid || !isConnected()) return;
  await Promise.all(note().q.map(async ([d, act]) => {
    const k = d + act; if (sending.has(k)) return; sending.add(k);
    const at = ref(db, fpath(state.fid, "stars", dayKey(d), state.mid, act));
    try {
      let ok = true; try { await set(at, serverTimestamp()); } catch { ok = (await get(at)).exists(); }   // 거절 = 이미 있거나 날이 지남
      if (ok) save(dequeue(note(), d, act));
    } catch { /* 다음에 다시 */ } finally { sending.delete(k); }
  }));
  tell(); paySteps();
}
// 열린 단계의 보석. 보내는 중인 별이 없을 때(서버가 확정한 합계)만
async function paySteps() {
  if (paying || !ready || sending.size || !isConnected() || state.kicked) return;
  const s = season, l = level(); if (!l) return; paying = true;
  try { const r = await decorTx(p => payStars(p, s, l, items)); if (r.ok && r.changed) for (const f of gems) f(r.n); } catch { /* 다음에 다시 */ } finally { paying = false; }
}
const gems = new Set(); export const onGems = f => { gems.add(f); return () => gems.delete(f); };
