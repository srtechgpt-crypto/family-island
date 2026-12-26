// 버전 13 저장: 놀이 기록 play/w{주}/{놀이}/{mid} = {wk, score, at}(본인 최고 점수만), 손님 선물. 버전 15: 놀이 셋(fish·skate·stack), 순위는 놀이마다 따로
import { db, ref, get, onValue, runTransaction, fpath, serverNow, serverTimestamp } from "./fb.js";
import { state } from "../state.js";
import { kstWeek, weekKey } from "../domain/decor.js";
import { bestNext, pendingMerge } from "../domain/fishrush.js";
import { payGuest, payBook } from "../domain/guest.js";
import { decorTx } from "./playerStore.js";

let wkNow = null, un = null, rows = {}, st = "wait"; const subs = new Set();
const tell = () => { for (const f of subs) f(); };
export const onPlay = f => { subs.add(f); return () => subs.delete(f); };
// 이번 주 기록 보기. 주가 바뀌면 새 주로 갈아탄다(retry: 읽기 실패 뒤 다시)
export function watchPlay(retry = false) {
  const wk = kstWeek(serverNow()); if (wk === wkNow && !(retry && st === "err")) return;
  if (un) un(); wkNow = wk; rows = {}; st = "wait"; tell();
  un = onValue(ref(db, fpath(state.fid, "play", weekKey(wk))), s => { rows = s.val() || {}; st = "ok"; tell(); }, () => { st = "err"; tell(); });
}
export const PLAYS = ["fish", "skate", "stack"];
export const weekRows = (game = "fish") => rows[game] || {};
export const weekState = () => st;   // wait 읽는 중 · ok · err 못 읽음

// 못 보낸 점수는 폰에 적어 두고, 다시 연결되거나 게임을 다시 켜면 저절로 보낸다
// 열쇠에 가족·사람·놀이가 모두 들어가 서로 섞이지 않는다(낚시는 버전 13 열쇠 그대로)
const pKey = (fid, mid, game) => `familyIsland.rush.${fid}.${mid}${game === "fish" ? "" : "." + game}`;
const mem = new Map();   // 폰 저장이 막혀 있으면 이번 접속 동안만이라도 들고 있는다
const readP = k => { if (mem.has(k)) return mem.get(k); try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeP = (k, v) => { mem.delete(k); try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch { if (v) mem.set(k, v); } };
// 더 높은 점수만 남고, 두 폰에서 동시에 내도 낮은 점수가 덮지 못한다(트랜잭션 + 규칙). 같은 점수를 두 번 보내도 안전
export async function submitScore(score, game = "fish") {
  watchPlay();
  const { fid, mid } = state, k = pKey(fid, mid, game), wk = kstWeek(serverNow()), at = fpath(fid, "play", weekKey(wk), game);   // 시작할 때 고정
  writeP(k, pendingMerge(readP(k), score, wk));
  // 같은 놀이 점수는 앞의 것이 서버에 확정된 뒤에 보낸다(겹치면 뒤의 것이 "이미 있음"으로 보고 적어 둔 점수를 먼저 지운다)
  const run = (busy.get(k) || Promise.resolve()).catch(() => {}).then(() => send(k, at, mid, wk)); busy.set(k, run);
  try { return await run; } finally { if (busy.get(k) === run) busy.delete(k); }
}
const busy = new Map();
async function send(k, at, mid, wk) {
  const p = readP(k); if (!p || p.wk !== wk) return { best: false, rows: (await get(ref(db, at))).val() || {} };
  let up = false;
  const res = await runTransaction(ref(db, at + "/" + mid), cur => { const n = bestNext(cur, p.score, wk, serverTimestamp()); up = !!n; return n || undefined; }, { applyLocally: false });
  if (up && !res.committed) throw new Error("저장 실패");
  const now = readP(k); if (now && now.wk === wk && now.score <= p.score) writeP(k, null);   // 그사이 더 높은 점수가 적혔으면 남겨 둠
  return { best: up, rows: (await get(ref(db, at))).val() || {} };
}
export const flushScore = () => Promise.all(PLAYS.map(n => readP(pKey(state.fid, state.mid, n)) && !busy.has(pKey(state.fid, state.mid, n)) ? submitScore(0, n).catch(() => null) : null));
export const takeBook = (W, day, items) => decorTx(p => payBook(p, W, day, items));
export const takeGift = (day, gift, items) => decorTx(p => payGuest(p, day, gift, items));
